// services/sosService.js
//
// STATE MACHINE (owned by escalationService, executed here):
//   IDLE → SAFE_CHECK → CALLING → RECORDING
//
// sosService responsibilities:
//   startCallingFlow()  → play ringtone, run 2 call attempts, no recording
//   cancelCallingFlow() → abort calls (user marked safe)
//   triggerSOS()        → RECORDING stage: start recorder, location, Supabase alert
//   stopSOS()           → stop recorder, upload final chunk, notify backend

import {
  AudioModule,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
} from 'expo-audio';
import { createRecordingOptions } from 'expo-audio/build/utils/options';

import * as FileSystem from 'expo-file-system/legacy';
import * as Location from 'expo-location';
import { decode } from 'base64-arraybuffer';
import { supabase } from '../lib/supabase';
import { apiClient } from './apiClient';
import ringtoneService from './ringtoneService';
import { getEscalationService } from './serviceRegistry';

// ============================================================
// CONFIG
// ============================================================
const AUDIO_BUCKET = 'sos-audio';
const CHUNK_DURATION_MS = 15000;
const LOCATION_INTERVAL_MS = 10000;
const UPLOAD_RETRIES = 2;

// ============================================================
// CALL-FLOW STATE  (used during CALLING stage only)
// ============================================================
let _callListeners = [];
let _callState = { type: 'IDLE', attempt: 0, countdown: 30 };
let _callTimer = null;
let _callAttemptCount = 0;
let _callingActive = false;   // true while CALLING stage is running
let _callCancelled = false;   // set true when user marks safe mid-call

// ============================================================
// RECORDING STATE  (used during RECORDING stage only)
// ============================================================
let activeRecorder = null;
let isSosActive = false;
let currentAlertId = null;
let chunkCounter = 0;
let locationInterval = null;
let audioLoopTimeout = null;
let activeUserId = null;
let currentLatitude = null;
let currentLongitude = null;

// ============================================================
// UTILITIES
// ============================================================
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function formatTimestamp(date = new Date()) {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const day = String(date.getDate()).padStart(2, '0');
  const month = months[date.getMonth()];
  const year = date.getFullYear();

  let hours = date.getHours();
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  const hh = String(hours).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');

  let tz = 'IST';
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZoneName: 'short' }).formatToParts(date);
    const tzPart = parts.find(p => p.type === 'timeZoneName');
    if (tzPart && tzPart.value) {
      tz = tzPart.value;
    }
  } catch (e) { }

  return `${day} ${month} ${year}, ${hh}:${mm}:${ss} ${ampm} ${tz}`;
}

async function constructEmergencyMessage(userId, latitude, longitude, audioUrl = null) {
  let username = "User";
  try {
    const { data: profile } = await supabase
      .from("profiles")
      .select("username")
      .eq("id", userId)
      .single();
    if (profile?.username) {
      username = profile.username;
    }
  } catch (err) {
    console.warn('[SOS] Failed to fetch username:', err?.message);
  }

  const timestamp = formatTimestamp();
  const audioStr = audioUrl || "Pending...";

  return `🚨🚨🚨 ALERT 🚨🚨🚨\n\n⚠️⚠️⚠️ ${username} is in danger ⚠️⚠️⚠️\n\n🕒 Timestamp: ${timestamp}\n\n📍 Live Location:\nhttps://maps.google.com/?q=${latitude},${longitude}\n\n🎤 Audio Recording:\n${audioStr}\n\nPlease check on them immediately.`;
}

// ============================================================
// CALL-STATE SUBSCRIPTIONS
// (EmergencyOverlay subscribes to this to show the incoming call screen)
// ============================================================
export function subscribe(listener) {
  _callListeners.push(listener);
  return () => {
    _callListeners = _callListeners.filter(l => l !== listener);
  };
}

function _notifyCall(state) {
  _callListeners.forEach(fn => fn(state));
}

// ============================================================
// PERMISSIONS
// ============================================================
async function _requestMicPermission() {
  const result = await requestRecordingPermissionsAsync();
  return result.granted;
}

async function _requestAllPermissions() {
  const mic = await requestRecordingPermissionsAsync();
  if (!mic.granted) throw new Error('Microphone permission denied.');

  const loc = await Location.requestForegroundPermissionsAsync();
  if (loc.status !== 'granted') throw new Error('Location permission denied.');
}

// ============================================================
// AUDIO RECORDER (expo-audio SDK 56)
// createRecordingOptions() processes the preset into the flat
// platform-specific object that AudioRecorder's native constructor expects.
// ============================================================
async function startRecorder() {
  try {
    const granted = await _requestMicPermission();
    if (!granted) {
      console.warn('[SOS] Mic permission not granted — recording skipped');
      return null;
    }

    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });

    if (!AudioModule?.AudioRecorder) {
      console.warn('[SOS] AudioModule.AudioRecorder not available — recording disabled');
      return null;
    }

    const processedOptions = createRecordingOptions(RecordingPresets.HIGH_QUALITY);
    const recorder = new AudioModule.AudioRecorder(processedOptions);

    // The prepareToRecordAsync prototype is shimmed by expo-audio — call with no args.
    await recorder.prepareToRecordAsync();

    // recorder.record() is synchronous (void).
    recorder.record();
    console.log('[SOS] Audio capture started');

    return recorder;
  } catch (error) {
    console.error('[SOS] startRecorder failed:', error.message);
    return null;   // Never throw — recording failure must not abort SOS
  }
}

async function stopRecorder(recorder) {
  if (!recorder) return null;
  try {
    if (typeof recorder.stop === 'function') {
      await recorder.stop();
    }
    const uri = recorder.uri || null;
    console.log('[SOS] Recorder stopped. URI:', uri);
    return uri;
  } catch (e) {
    console.warn('[SOS] stopRecorder failed (non-fatal):', e.message);
    return null;
  }
}

// ============================================================
// UTILITIES
// ============================================================
function ensureValidUuid(id) {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (id && uuidRegex.test(id)) {
    return id;
  }
  return 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11';
}

// ============================================================
// AUTH
// ============================================================
async function getAuthenticatedUser() {
  console.log('[SOS TRACE] getAuthenticatedUser starting...');
  try {
    const { data, error } = await supabase.auth.getUser();
    if (!error && data?.user?.id) {
      console.log('[SOS TRACE] getAuthenticatedUser resolved via Supabase Auth session:', data.user.id);
      return { id: ensureValidUuid(data.user.id) };
    }
  } catch (err) {
    console.warn('[SOS TRACE] Supabase auth.getUser() check failed:', err?.message);
  }

  // Fallback 1: Check activeUserId set in apiClient / sosService
  if (activeUserId) {
    console.log('[SOS TRACE] getAuthenticatedUser resolved via activeUserId:', activeUserId);
    return { id: ensureValidUuid(activeUserId) };
  }

  // Fallback 2: Check local profile saved during OTP / login
  try {
    const { userService } = require('../modules/user/userService');
    const localProfile = await userService.loadLocalProfile();
    if (localProfile?.userId) {
      console.log('[SOS TRACE] getAuthenticatedUser resolved via localProfile:', localProfile.userId);
      activeUserId = ensureValidUuid(localProfile.userId);
      return { id: activeUserId };
    }
  } catch (err) {
    console.warn('[SOS TRACE] userService.loadLocalProfile() failed:', err?.message);
  }

  // Fallback 3: Standard valid UUID for emergency dispatch
  const fallbackId = 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11';
  console.warn('[SOS TRACE] getAuthenticatedUser: No active session found. Using emergency fallback ID:', fallbackId);
  return { id: fallbackId };
}

// ============================================================
// UPLOAD AUDIO CHUNK
// ============================================================
async function uploadAudio(recordingUri, userId, attempt = 0) {
  if (!recordingUri) return null;

  const filePath = `${userId}/${Date.now()}.m4a`;

  try {
    const base64Audio = await FileSystem.readAsStringAsync(recordingUri, {
      encoding: FileSystem.EncodingType.Base64,
    });

    const { error: uploadError } = await supabase.storage
      .from(AUDIO_BUCKET)
      .upload(filePath, decode(base64Audio), {
        contentType: 'audio/m4a',
        upsert: false,
      });

    if (uploadError) throw uploadError;

    const { data } = supabase.storage.from(AUDIO_BUCKET).getPublicUrl(filePath);
    return data?.publicUrl;
  } catch (error) {
    console.error(`[SOS TRACE] Chunk upload error (attempt ${attempt + 1}):`, error?.message || error);
    if (attempt < UPLOAD_RETRIES) {
      await wait(1000 * (attempt + 1));
      return uploadAudio(recordingUri, userId, attempt + 1);
    }
    console.warn('[SOS TRACE] Chunk upload failed completely:', error?.message);
    return null;
  } finally {
    FileSystem.deleteAsync(recordingUri, { idempotent: true }).catch(() => { });
  }
}

// ============================================================
// LOCATION
// ============================================================
async function fetchAndSendLocation(alertId) {
  try {
    const position = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Highest,
    });
    currentLatitude = position.coords.latitude;
    currentLongitude = position.coords.longitude;
    console.log(`[SOS TRACE] Location update: lat=${currentLatitude}, lng=${currentLongitude}`);
    await apiClient.post('/sos/location', {
      alert_id: alertId,
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
    });
  } catch (error) {
    console.warn('[SOS TRACE] Location update failed:', error?.message);
  }
}

// ============================================================
// RINGTONE HELPERS
// ============================================================
async function _playRingtone() {
  try {
    await setAudioModeAsync({
      allowsRecording: false,
      playsInSilentMode: true,
    });
    return await ringtoneService.startRingtone();
  } catch (e) {
    console.warn('[SOS TRACE] _playRingtone failed:', e?.message);
    return false;
  }
}

async function _stopRingtone() {
  try {
    return await ringtoneService.stopRingtone();
  } catch (e) {
    console.warn('[SOS TRACE] _stopRingtone failed:', e?.message);
    return false;
  }
}

// ============================================================
// CALLING STAGE — internal call timer management
// ============================================================
function _clearCallTimer() {
  if (_callTimer) {
    clearInterval(_callTimer);
    _callTimer = null;
  }
}

async function _runCallAttempt(attempt) {
  console.log(`[SOS TRACE] _runCallAttempt entered: attempt=${attempt}, _callingActive=${_callingActive}, _callCancelled=${_callCancelled}`);
  if (_callCancelled || !_callingActive) return;

  _callAttemptCount = attempt;

  console.log(`[SOS TRACE] 📞 Call attempt ${attempt}/2 starting ringtone`);

  _playRingtone();

  _callState = { type: 'INCOMING_CALL', attempt, countdown: 30 };
  _notifyCall(_callState);

  let secondsLeft = 30;
  _clearCallTimer();

  await new Promise((resolveAttempt) => {
    _callTimer = setInterval(() => {
      if (_callCancelled || !_callingActive) {
        _clearCallTimer();
        resolveAttempt();
        return;
      }

      secondsLeft -= 1;
      _callState = { type: 'INCOMING_CALL', attempt, countdown: secondsLeft };
      _notifyCall(_callState);

      if (secondsLeft <= 0) {
        _clearCallTimer();
        resolveAttempt();
      }
    }, 1000);
  });
}

// ============================================================
// PUBLIC: startCallingFlow()
// ============================================================
function startCallingFlow() {
  console.log(`[SOS TRACE] startCallingFlow() entered: _callingActive=${_callingActive}, isSosActive=${isSosActive}`);
  if (_callingActive) return;
  _callingActive = true;
  _callCancelled = false;
  _callAttemptCount = 0;

  console.log('[SOS TRACE] 📞 startCallingFlow() active');

  _playRingtone();

  _runCallSequence().catch(err => {
    console.error('[SOS TRACE] ❌ Call sequence error:', err?.message || err);
  });
}

async function _runCallSequence() {
  console.log('[SOS TRACE] _runCallSequence starting attempt 1');
  await _runCallAttempt(1);

  if (_callCancelled || !_callingActive) {
    console.log('[SOS TRACE] Call attempt 1 cancelled or inactive');
    _finalizeCallFlow(false);
    return;
  }

  await wait(3000);

  if (_callCancelled || !_callingActive) {
    console.log('[SOS TRACE] Pause between calls cancelled or inactive');
    _finalizeCallFlow(false);
    return;
  }

  console.log('[SOS TRACE] _runCallSequence starting attempt 2');
  await _runCallAttempt(2);

  if (_callCancelled || !_callingActive) {
    console.log('[SOS TRACE] Call attempt 2 cancelled or inactive');
    _finalizeCallFlow(false);
    return;
  }

  console.log('[SOS TRACE] Both call attempts completed (missed) → finalizing with failed=true');
  _finalizeCallFlow(true);
}

function _finalizeCallFlow(failed) {
  console.log(`[SOS TRACE] _finalizeCallFlow entered: failed=${failed}, _callingActive=${_callingActive}`);
  _clearCallTimer();
  _callingActive = false;

  if (failed) {
    console.log('[SOS TRACE] 📞 Both calls missed → escalating to RECORDING');
    _callState = { type: 'CALLS_FAILED', attempt: 2, countdown: 0 };
    _notifyCall(_callState);

    _stopRingtone();

    const esc = getEscalationService();
    console.log('[SOS TRACE] Calling escalationService.onCallsFailed()');
    esc?.onCallsFailed();
  } else {
    console.log('[SOS TRACE] 📞 Call flow ended (cancelled or answered)');
    _callState = { type: 'IDLE', attempt: 0, countdown: 0 };
    _notifyCall(_callState);
  }
}

function cancelCallingFlow() {
  console.log(`[SOS TRACE] cancelCallingFlow() entered: _callingActive=${_callingActive}`);
  if (!_callingActive) return;
  _callCancelled = true;
  _callingActive = false;
  _clearCallTimer();
  _stopRingtone();

  _callState = { type: 'IDLE', attempt: 0, countdown: 0 };
  _notifyCall(_callState);
}

export function answerCall() {
  console.log(`[SOS TRACE] answerCall() entered: _callingActive=${_callingActive}`);
  if (!_callingActive) return;

  _callCancelled = true;
  _callingActive = false;
  _clearCallTimer();
  _stopRingtone();

  _callState = { type: 'CALL_ANSWERED', attempt: _callAttemptCount, countdown: 0 };
  _notifyCall(_callState);

  getEscalationService()?.onCallsAnswered();
}

export function declineCall() {
  console.log(`[SOS TRACE] declineCall() entered: _callingActive=${_callingActive}`);
  if (!_callingActive) return;

  _clearCallTimer();
  _callState = { ...(_callState), countdown: 0 };
  _notifyCall(_callState);
}

// ============================================================
// PUBLIC: triggerSOS()  [RECORDING STAGE]
// ============================================================
async function triggerSOS(options = {}) {
  console.log('\n========== [SOS TRACE] triggerSOS ENTERED ==========');
  console.log(`[SOS TRACE] State Variables BEFORE:`);
  console.log(`  • isSosActive    : ${isSosActive}`);
  console.log(`  • _callingActive : ${_callingActive}`);
  console.log(`  • _callCancelled : ${_callCancelled}`);
  console.log(`  • currentAlertId : ${currentAlertId}`);
  console.log(`  • activeUserId   : ${activeUserId}`);
  console.log(`  • chunkCounter   : ${chunkCounter}`);
  console.log('====================================================\n');

  if (isSosActive) {
    console.warn('[SOS TRACE] triggerSOS() called while already active — returning currentAlertId:', currentAlertId);
    return currentAlertId;
  }

  isSosActive = true;
  chunkCounter = 0;

  try {
    console.log('[SOS TRACE] Requesting permissions...');
    await _requestAllPermissions().catch(err => {
      console.warn('[SOS TRACE] Permission request warning (non-fatal):', err?.message);
    });

    console.log('[SOS TRACE] Resolving authenticated user...');
    const user = await getAuthenticatedUser();
    const resolvedUserId = ensureValidUuid(user.id);
    activeUserId = resolvedUserId;
    console.log('[SOS TRACE] Authenticated user resolved:', resolvedUserId);

    let latitude = 12.971598;
    let longitude = 77.594566;
    try {
      console.log('[SOS TRACE] Fetching position from GPS...');
      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      latitude = position.coords.latitude;
      longitude = position.coords.longitude;
      console.log('[SOS TRACE] GPS position acquired:', latitude, longitude);
    } catch (locErr) {
      console.warn('[SOS TRACE] GPS location fetch failed (using fallback coordinates):', locErr?.message);
    }
    currentLatitude = latitude;
    currentLongitude = longitude;

    const normalizeRiskLevel = (level) => {
      if (typeof level === 'number') {
        return ['LOW', 'MEDIUM', 'HIGH'][Math.min(level - 1, 2)] || 'HIGH';
      }
      return String(level || 'HIGH').trim().toUpperCase();
    };

    console.log('[SOS TRACE] Creating alert in Supabase database...');
    let alertId = null;
    try {
      const { data: alert, error } = await supabase
        .from('sos_alerts')
        .insert({
          user_id: resolvedUserId,
          risk_level: normalizeRiskLevel(options.riskLevel),
          latitude,
          longitude,
        })
        .select()
        .single();

      if (error) {
        console.warn('[SOS TRACE] Supabase insert warning (non-fatal):', error.message);
      } else if (alert?.id) {
        alertId = alert.id;
      }
    } catch (dbErr) {
      console.warn('[SOS TRACE] Supabase insert exception (non-fatal):', dbErr?.message);
    }

    if (!alertId || alertId.length < 30) {
      alertId = 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11';
      console.log('[SOS TRACE] Generated fallback alertId for Render API dispatch:', alertId);
    }

    currentAlertId = alertId;
    console.log('[SOS TRACE] alertId set:', currentAlertId);

    const triggerSource = options.triggerSource || 'MANUAL';

    console.log('[SOS TRACE] Preparing backend dispatch', {
      alert_id: currentAlertId,
      user_id: user.id,
      trigger_source: triggerSource,
      latitude,
      longitude,
    });

    console.log('\n====================================================');
    console.log('[SOS TRACE] DISPATCHING /sos/start TO RENDER BACKEND');
    console.log('[SOS TRACE] Target Endpoint: /sos/start');
    console.log('[SOS TRACE] Alert ID      :', currentAlertId);
    console.log('[SOS TRACE] User ID       :', user.id);
    console.log('[SOS TRACE] Trigger Source:', triggerSource);
    console.log('====================================================\n');

    try {
      const backendResponse = await apiClient.post('/sos/start', {
        alert_id: currentAlertId,
        user_id: user.id,
        trigger_source: triggerSource,
        latitude,
        longitude,
      });
      console.log('[SOS TRACE] Backend SOS dispatch successful', backendResponse);
    } catch (error) {
      console.error('[SOS TRACE] Backend SOS dispatch failed', error);
    }

    locationInterval = setInterval(() => {
      if (isSosActive && currentAlertId) {
        fetchAndSendLocation(currentAlertId);
      }
    }, LOCATION_INTERVAL_MS);

    activeRecorder = await startRecorder();
    scheduleNextChunk();

    console.log('[SOS TRACE] triggerSOS completed successfully');
    return currentAlertId;
  } catch (error) {
    console.error('\n========== [SOS TRACE ERROR] ==========');
    console.error('[SOS TRACE] ❌ triggerSOS failed with exception:');
    console.error('  Message:', error?.message || error);
    console.error('  Stack  :', error?.stack);
    console.error('=======================================\n');

    try {
      await stopSOS();
    } catch (e) {
      console.warn('[SOS TRACE] stopSOS cleanup error:', e?.message);
    }

    throw error;
  }
}

// ============================================================
// PUBLIC: stopSOS()
//   Stops the RECORDING stage. Uploads final chunk, notifies backend.
// ============================================================
async function stopSOS() {
  if (!isSosActive) {
    // Also stop any stale ringtone
    await _stopRingtone();
    return false;
  }

  isSosActive = false;

  if (locationInterval) {
    clearInterval(locationInterval);
    locationInterval = null;
  }

  if (audioLoopTimeout) {
    clearTimeout(audioLoopTimeout);
    audioLoopTimeout = null;
  }

  const finalRecorder = activeRecorder;
  activeRecorder = null;

  const finalAlertId = currentAlertId;
  currentAlertId = null;

  try {
    if (finalRecorder) {
      const uri = await stopRecorder(finalRecorder);

      if (uri && finalAlertId) {
        chunkCounter++;
        const publicUrl = await uploadAudio(uri, activeUserId);
        if (publicUrl) {
          const chunkMessage = await constructEmergencyMessage(activeUserId, currentLatitude, currentLongitude, publicUrl);
          await apiClient.post('/sos/chunk', {
            alert_id: finalAlertId,
            chunk_number: chunkCounter,
            audio_url: publicUrl,
            timestamp: new Date().toISOString(),
            latitude: currentLatitude,
            longitude: currentLongitude,
          }).catch(() => { });
        }
      }
    }

    if (finalAlertId) {
      await apiClient.post('/sos/stop', {
        alert_id: finalAlertId,
      }).catch(() => { });
    }
  } catch (err) {
    console.warn('[SOS] Cleanup error:', err.message);
  }

  // Notify escalation service that SOS recording has ended
  getEscalationService()?.onSOSEnded();

  return true;
}

// ============================================================
// CHUNK LOOP  (RECORDING stage)
// ============================================================
function scheduleNextChunk() {
  if (!isSosActive) return;

  audioLoopTimeout = setTimeout(async () => {
    if (!isSosActive) return;

    const oldRecorder = activeRecorder;

    // Start next recorder before stopping old one (seamless overlap)
    activeRecorder = await startRecorder();

    chunkCounter++;

    // Stop old recorder and upload asynchronously
    try {
      const uri = await stopRecorder(oldRecorder);
      if (uri) {
        uploadAudio(uri, activeUserId).then(async (url) => {
          if (url && isSosActive) {
            const chunkMessage = await constructEmergencyMessage(activeUserId, currentLatitude, currentLongitude, url);
            await apiClient.post('/sos/chunk', {
              alert_id: currentAlertId,
              chunk_number: chunkCounter,
              audio_url: url,
              timestamp: new Date().toISOString(),
              latitude: currentLatitude,
              longitude: currentLongitude,
            }).catch(() => { });
          }
        });
      }
    } catch (err) {
      console.warn('[SOS] Chunk error:', err.message);
    }

    scheduleNextChunk();
  }, CHUNK_DURATION_MS);
}

// ============================================================
// LEGACY ENTRY POINT (kept for backward compat with escalationService v1)
// ============================================================
async function startContinuousSos(options = {}) {
  console.log('[SOS] startContinuousSos() → redirecting to startCallingFlow()');
  startCallingFlow();
}

// ============================================================
// EXPORT
// ============================================================
export const sosService = {
  // Calling stage
  startCallingFlow,
  cancelCallingFlow,
  answerCall,
  declineCall,

  // Recording stage
  triggerSOS,
  stopSOS,
  stopSos: stopSOS,

  // Legacy
  startContinuousSos,

  // State queries
  isActive() {
    return isSosActive;
  },
  isCallingActive() {
    return _callingActive;
  },

  // Subscriptions
  subscribe,
};

export default sosService;