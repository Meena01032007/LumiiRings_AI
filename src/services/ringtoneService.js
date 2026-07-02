// src/services/ringtoneService.js

import { Vibration } from 'react-native';
import {
  createAudioPlayer,
  setAudioModeAsync,
} from 'expo-audio';

// Singleton player initialized once at module scope
const player = createAudioPlayer(require('../../assets/emergency_ringtone.wav'));
player.loop = true;

let lastLoggedState = null;
let _isPlayingRingtone = false;
let _isStarting = false;

// Monitor player status updates and log state transitions
player.addListener('playbackStatusUpdate', (status) => {
  let currentState;
  if (status.error) {
    currentState = 'error';
  } else if (!status.isLoaded || status.isBuffering) {
    currentState = 'loading';
  } else if (status.playing) {
    currentState = 'playing';
  } else {
    currentState = 'paused';
  }

  if (currentState !== lastLoggedState) {
    lastLoggedState = currentState;
    if (currentState === 'error') {
      console.log(`[RINGTONE] Error: ${status.error}`);
    } else if (currentState === 'loading') {
      console.log('[RINGTONE] Loading...');
    } else if (currentState === 'playing') {
      console.log('[RINGTONE] Playback started');
    } else if (currentState === 'paused') {
      console.log('[RINGTONE] Playback paused');
    }
  }
});

/**
 * startRingtone()
 * Starts the emergency ringtone using expo-audio with vibration.
 */
export async function startRingtone() {
  console.log('[RINGTONE] startRingtone called');
  if (_isStarting) return false;

  if (_isPlayingRingtone) {
    console.log('[RINGTONE] Ringtone already active');
    return true;
  }

  _isStarting = true;

  try {
    await setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
    });

    player.loop = true;

    try {
      await player.seekTo(0);
    } catch (_) {}

    player.play();
    Vibration.vibrate([0, 1000, 1500], true);
    _isPlayingRingtone = true;

    console.log('[RINGTONE] System ringtone started successfully');
    return true;
  } catch (err) {
    console.error('[RINGTONE] startRingtone failed:', err?.message || err);
    _isPlayingRingtone = false;
    return false;
  } finally {
    _isStarting = false;
  }
}

/**
 * stopRingtone()
 * Stops the emergency ringtone playback and cancels vibration.
 */
export async function stopRingtone() {
  console.log('[RINGTONE] stopRingtone called');
  try {
    try {
      player.pause();
    } catch (_) {}

    try {
      await player.seekTo(0);
    } catch (_) {}

    Vibration.cancel();
    _isPlayingRingtone = false;

    console.log('[RINGTONE] System ringtone stopped');
    return true;
  } catch (e) {
    console.warn('[RINGTONE] stopRingtone error:', e?.message || e);
    return false;
  }
}

export async function playDefaultRingtone() {
  console.log('[RINGTONE] playDefaultRingtone called');
  return await startRingtone();
}

export const ringtoneService = {
  startRingtone,
  stopRingtone,
  playDefaultRingtone,
};

export default ringtoneService;