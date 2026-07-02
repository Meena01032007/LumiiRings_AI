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
// AUTH
// ============================================================
async function getAuthenticatedUser() {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data?.user) throw new Error('User not authenticated.');
  return data.user;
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
    if (attempt < UPLOAD_RETRIES) {
      await wait(1000 * (attempt + 1));
      return uploadAudio(recordingUri, userId, attempt + 1);
    }
    console.warn('[SOS] Chunk upload failed:', error.message);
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
    await apiClient.post('/sos/location', {
      alert_id: alertId,
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
    });
  } catch (error) {
    console.warn('[SOS] Location update failed:', error.message);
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
    console.warn('[SOS] _playRingtone failed:', e?.message);
    return false;
  }
}

async function _stopRingtone() {
  try {
    return await ringtoneService.stopRingtone();
  } catch (e) {
    console.warn('[SOS] _stopRingtone failed:', e?.message);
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
  // Guard: stop if cancelled or flow ended
  if (_callCancelled || !_callingActive) return;

  _callAttemptCount = attempt;

  console.log(`[SOS] 📞 Call attempt ${attempt}/2`);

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
//   Called by escalationService when entering CALLING stage.
//   Runs 2 call attempts with ringtone.
//   On both missed → tells escalationService to move to RECORDING.
//   No recording happens here.
// ============================================================
function startCallingFlow() {
  if (_callingActive) return;
  _callingActive = true;
  _callCancelled = false;
  _callAttemptCount = 0;

  console.log('[SOS] 📞 startCallingFlow()');

  // Non-blocking immediate start of ringtone when CALLING stage begins
  _playRingtone();

  // Run the full call sequence asynchronously
  _runCallSequence().catch(err => {
    console.error('[SOS] Call sequence error:', err.message);
  });
}

async function _runCallSequence() {
  // Attempt 1
  await _runCallAttempt(1);

  if (_callCancelled || !_callingActive) {
    _finalizeCallFlow(false);
    return;
  }

  // 3-second pause between attempts (match original behaviour)
  await wait(3000);

  if (_callCancelled || !_callingActive) {
    _finalizeCallFlow(false);
    return;
  }

  // Attempt 2
  await _runCallAttempt(2);

  if (_callCancelled || !_callingActive) {
    _finalizeCallFlow(false);
    return;
  }

  // Both calls missed
  _finalizeCallFlow(true);
}

function _finalizeCallFlow(failed) {
  _clearCallTimer();
  _callingActive = false;

  if (failed) {
    console.log('[SOS] 📞 Both calls missed → escalating to RECORDING');
    _callState = { type: 'CALLS_FAILED', attempt: 2, countdown: 0 };
    _notifyCall(_callState);

    // Stop ringtone before recording starts
    _stopRingtone();

    getEscalationService()?.onCallsFailed();
  } else {
    console.log('[SOS] 📞 Call flow ended (cancelled or answered)');
    _callState = { type: 'IDLE', attempt: 0, countdown: 0 };
    _notifyCall(_callState);
  }
}

// ============================================================
// PUBLIC: cancelCallingFlow()
//   Called by escalationService when user marks safe mid-call.
// ============================================================
function cancelCallingFlow() {
  if (!_callingActive) return;
  console.log('[SOS] 📞 cancelCallingFlow()');
  _callCancelled = true;
  _callingActive = false;
  _clearCallTimer();
  _stopRingtone();

  _callState = { type: 'IDLE', attempt: 0, countdown: 0 };
  _notifyCall(_callState);
}

// ============================================================
// PUBLIC: answerCall() / declineCall()
//   UI buttons on the incoming call screen.
// ============================================================
export function answerCall() {
  if (!_callingActive) return;
  console.log('[SOS] 📞 answerCall() — user confirmed safe');

  _callCancelled = true;
  _callingActive = false;
  _clearCallTimer();
  _stopRingtone();

  _callState = { type: 'CALL_ANSWERED', attempt: _callAttemptCount, countdown: 0 };
  _notifyCall(_callState);

  // Tell escalationService user is safe
  getEscalationService()?.onCallsAnswered();
}

export function declineCall() {
  if (!_callingActive) return;
  console.log('[SOS] 📞 declineCall() — user declined, skipping to next attempt');

  // Stop timer and fast-forward (ringtone continues looping during call attempts)
  _clearCallTimer();

  // Force the countdown to zero so _runCallAttempt resolves immediately
  _callState = { ...(_callState), countdown: 0 };
  _notifyCall(_callState);
}

// ============================================================
// PUBLIC: triggerSOS()  [RECORDING STAGE]
//   Only called from escalationService._startRecordingStage()
//   after all call attempts have been missed.
//   Ringtone is ALREADY stopped by _finalizeCallFlow before this runs.
// ============================================================
async function triggerSOS(options = {}) {
  if (isSosActive) {
    console.warn('[SOS] triggerSOS() called while already active — ignoring');
    return currentAlertId;
  }

  // Pre-flight validation
  if (typeof apiClient?.post !== 'function') {
    throw new Error('[SOS] apiClient.post is not available');
  }
  if (typeof supabase?.from !== 'function') {
    throw new Error('[SOS] supabase.from is not available');
  }
  if (typeof Location?.getCurrentPositionAsync !== 'function') {
    throw new Error('[SOS] Location.getCurrentPositionAsync is not available');
  }

  isSosActive = true;
  chunkCounter = 0;

  try {
    console.log('[SOS] 🎙️ RECORDING stage — starting SOS flow');

    await _requestAllPermissions();

    const user = await getAuthenticatedUser();
    activeUserId = user.id;

    const position = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Highest,
    });
    const { latitude, longitude } = position.coords;
    currentLatitude = latitude;
    currentLongitude = longitude;

    const alertMessage = await constructEmergencyMessage(activeUserId, latitude, longitude, null);

    const normalizeRiskLevel = (level) => {
      if (typeof level === 'number') {
        return ['LOW', 'MEDIUM', 'HIGH'][Math.min(level - 1, 2)] || 'HIGH';
      }
      return String(level || 'HIGH').trim().toUpperCase();
    };

    const { data: alert, error } = await supabase
      .from('sos_alerts')
      .insert({
        user_id: activeUserId,
        risk_level: normalizeRiskLevel(options.riskLevel),
        latitude,
        longitude,
      })
      .select()
      .single();

    if (error) throw new Error(error.message);

    currentAlertId = alert.id;
    console.log('[SOS] Alert created:', currentAlertId);

    // Notify backend (non-fatal)
    await apiClient.post('/sos/start', {
      alert_id: currentAlertId,
      user_id: activeUserId,
      trigger_source: options.triggerSource || 'AUTOMATIC',
      latitude,
      longitude,
    }).catch(err => console.warn('[SOS] /sos/start notify failed (non-fatal):', err?.message));

    // Start live location tracking
    locationInterval = setInterval(() => {
      if (isSosActive && currentAlertId) {
        fetchAndSendLocation(currentAlertId);
      }
    }, LOCATION_INTERVAL_MS);

    // Start chunked audio recording (RECORDING stage only — no ringtone here)
    activeRecorder = await startRecorder();
    scheduleNextChunk();

    return currentAlertId;
  } catch (error) {
    console.error('[SOS] Trigger failed:', error);

    // Clean up on failure
    try {
      await stopSOS();
    } catch (e) {
      console.warn('[SOS] stopSOS cleanup failed:', e?.message);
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