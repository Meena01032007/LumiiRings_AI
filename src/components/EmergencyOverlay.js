/**
 * EmergencyOverlay – Full-screen escalation overlay component.
 * Now includes the incoming call screen for verification calls.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  Vibration,
  Animated,
  Easing,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import * as ExpoKeepAwake from 'expo-keep-awake';
import { escalationService } from '../services/escalationService';
import { sosService } from '../services/sosService';

let WARNING_SOUND = null;
let EMERGENCY_RINGTONE = null;

try {
  WARNING_SOUND = require('../../assets/warning_sound.mp3');
} catch { }

try {
  EMERGENCY_RINGTONE = require('../../assets/emergency_ringtone.mp3');
} catch { }

async function activateKeepAwake() {
  try {
    await ExpoKeepAwake.activateKeepAwakeAsync('emergency_overlay');
  } catch { }
}

async function deactivateKeepAwake() {
  try {
    await ExpoKeepAwake.deactivateKeepAwake('emergency_overlay');
  } catch { }
}

async function createAndPlayAudio(asset, loop = false) {
  if (!asset) return null;
  try {
    await setAudioModeAsync({
      allowsRecording: false,
      playsInSilentMode: true,
      shouldRouteThroughEarpiece: false,
    });

    const player = createAudioPlayer(asset);
    player.loop = loop;
    player.play();
    return player;
  } catch {
    return null;
  }
}

async function stopAndReleaseAudio(player) {
  if (!player) return;
  try {
    player.pause();
    player.remove();
  } catch { }
}

export default function EmergencyOverlay({ children }) {
  // ---- Escalation state (Stage 1 / Stage 2) ----
  const [state, setState] = useState({
    status: 'IDLE',
    countdownMs: 0,
  });

  // ---- Call state (from sosService) ----
  const [callState, setCallState] = useState({
    type: 'IDLE', // 'IDLE' | 'INCOMING_CALL' | 'CALL_ANSWERED' | 'CALLS_FAILED'
    attempt: 0,
    countdown: 30,
  });

  const audioPlayerRef = useRef(null);
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const pulseLoop = useRef(null);

  // ---- Subscribe to escalation service ----
  useEffect(() => {
    const unsubscribe = escalationService.subscribe(setState);
    return () => unsubscribe();
  }, []);

  // ---- NEW: Subscribe to sosService for call updates ----
  useEffect(() => {
    const unsubscribe = sosService.subscribe((data) => {
      console.log('📞 Call State Update:', data);
      setCallState(data);
    });
    return () => unsubscribe();
  }, []);

  // ---- Manage sound/vibration based on escalation status ----
  useEffect(() => {
    async function manageAlerts() {
      const status = state.status;

      if (status === 'IDLE' || status === 'RECORDING') {
        // IDLE = nothing active. RECORDING = sosService manages audio.
        Vibration.cancel();
        await stopAndReleaseAudio(audioPlayerRef.current);
        audioPlayerRef.current = null;
        await deactivateKeepAwake();
        stopPulse();
        return;
      }

      if (status === 'SAFE_CHECK') {
        Vibration.vibrate([0, 700, 1500], true);

        await stopAndReleaseAudio(audioPlayerRef.current);
        audioPlayerRef.current = await createAndPlayAudio(WARNING_SOUND, true);

        startPulse();
      }

      if (status === 'CALLING') {
        Vibration.vibrate([0, 400, 400], true);

        await stopAndReleaseAudio(audioPlayerRef.current);
        audioPlayerRef.current = await createAndPlayAudio(EMERGENCY_RINGTONE, true);

        await activateKeepAwake();
        startPulse();
      }
    }

    manageAlerts();
  }, [state.status]);

  // ---- Cleanup on unmount ----
  useEffect(() => {
    return () => {
      Vibration.cancel();
      stopAndReleaseAudio(audioPlayerRef.current);
      deactivateKeepAwake();
      stopPulse();
    };
  }, []);

  // ---- Pulse animation helpers ----
  function startPulse() {
    stopPulse();
    pulseLoop.current = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.18,
          duration: 600,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 600,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    pulseLoop.current.start();
  }

  function stopPulse() {
    if (pulseLoop.current) {
      pulseLoop.current.stop();
      pulseLoop.current = null;
      pulseAnim.setValue(1);
    }
  }

  // ---- Determine which screens to show ----
  // SAFE_CHECK = "Are you safe?" overlay with countdown
  // CALLING    = incoming call screen (handled by callState from sosService)
  // RECORDING  = silent — sosService handles everything
  const showEscalation = state.status === 'SAFE_CHECK';
  const showCallScreen = callState.type === 'INCOMING_CALL';
  const remainingSeconds = Math.ceil(state.countdownMs / 1000);

  // ---- "I'm Safe" handler (cancels SOS immediately without biometric verification) ----
  const handleImSafe = useCallback(() => {
    console.log('[EmergencyOverlay] ═══ "I\'m Safe" button pressed ════════════');
    console.log('[EmergencyOverlay] ✅ ACCEPTED — cancelling SOS immediately.');
    console.log('[EmergencyOverlay] ══════════════════════════════════════════════');
    escalationService.resolveEmergency();
  }, []);

  // ============================================================
  // RENDER: Incoming Call Screen (full-screen overlay)
  // ============================================================
  if (showCallScreen) {
    return (
      <View style={styles.root}>
        {children}
        <Modal visible transparent={false} animationType="slide">
          <View style={styles.callContainer}>
            <View style={styles.callHeader}>
              <Ionicons name="phone-portrait" size={60} color="#fff" />
              <Text style={styles.callTitle}>Emergency Alert</Text>
              <Text style={styles.callSubtitle}>Incoming verification call</Text>
            </View>

            <View style={styles.callBody}>
              <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
                <Text style={styles.callTimer}>{callState.countdown}s</Text>
              </Animated.View>
              <Text style={styles.callAttempt}>
                Attempt {callState.attempt} of 2
              </Text>
            </View>

            <View style={styles.callActions}>
              <TouchableOpacity
                style={[styles.callButton, styles.declineButton]}
                onPress={() => escalationService.userIndicatedNeedHelp()}
              >
                <Ionicons name="close" size={40} color="#fff" />
                <Text style={styles.callButtonText}>I need help</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.callButton, styles.answerButton]}
                onPress={() => sosService.answerCall()}
              >
                <Ionicons name="checkmark" size={40} color="#fff" />
                <Text style={styles.callButtonText}>I am safe</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.callHint}>
              Press "Answer" to confirm you are safe
            </Text>
          </View>
        </Modal>
      </View>
    );
  }

  // ============================================================
  // RENDER: Escalation Overlay (SAFE_CHECK stage only)
  // Shows "Are you safe?" with countdown.
  //   "I'm Safe"    → handleImSafe() → immediately resolves emergency
  //   "I need Help" → userIndicatedNeedHelp() → immediately go to CALLING
  // ============================================================
  return (
    <View style={styles.root}>
      {children}

      {showEscalation && (
        <Modal visible transparent={false} animationType="fade">
          <View style={[styles.modalBg]}>
            <Ionicons
              name="warning"
              size={72}
              color="#fff"
            />

            <Text style={styles.title}>
              Possible Emergency Detected
            </Text>

            <Text style={styles.message}>
              Are you safe?
            </Text>

            <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
              <Text style={styles.countdownNumber}>
                {remainingSeconds}
              </Text>
            </Animated.View>

            {/* I'm Safe button */}
            <TouchableOpacity
              style={styles.safeBtn}
              onPress={handleImSafe}
            >
              <Text style={styles.safeBtnText}>I'm Safe</Text>
            </TouchableOpacity>
            
            {/* I need Help — skip countdown, go immediately to CALLING (unchanged) */}
            <TouchableOpacity
              style={styles.sosBtn}
              onPress={() => escalationService.userIndicatedNeedHelp()}
            >
              <Text style={styles.sosBtnText}>I need Help</Text>
            </TouchableOpacity>
          </View>
        </Modal>
      )}
    </View>
  );
}

// ============================================================
// STYLES (including new call screen styles)
// ============================================================
const styles = StyleSheet.create({
  root: {
    flex: 1,
  },

  // ---- Escalation overlay styles (existing) ----
  modalBg: {
    flex: 1,
    backgroundColor: '#E07B00',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 28,
    paddingVertical: 40,
  },
  modalBgDanger: {
    backgroundColor: '#C0392B',
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    color: '#fff',
    textAlign: 'center',
    marginBottom: 12,
  },
  message: {
    fontSize: 18,
    fontWeight: '600',
    color: '#fff',
    textAlign: 'center',
    marginBottom: 20,
  },
  countdownNumber: {
    fontSize: 52,
    fontWeight: '900',
    color: '#fff',
    marginVertical: 20,
  },
  safeBtn: {
    backgroundColor: '#27AE60',
    paddingVertical: 16,
    paddingHorizontal: 30,
    borderRadius: 12,
    marginTop: 10,
  },
  safeBtnText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '700',
  },
  sosBtn: {
    backgroundColor: '#1A1A1A',
    paddingVertical: 16,
    paddingHorizontal: 30,
    borderRadius: 12,
    marginTop: 12,
  },
  sosBtnText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '700',
  },

  // ---- NEW: Incoming Call Screen Styles ----
  callContainer: {
    flex: 1,
    backgroundColor: '#1A1A2E',
    justifyContent: 'space-between',
    paddingVertical: 60,
    paddingHorizontal: 30,
  },
  callHeader: {
    alignItems: 'center',
    marginTop: 20,
  },
  callTitle: {
    fontSize: 28,
    fontWeight: '800',
    color: '#fff',
    marginTop: 20,
  },
  callSubtitle: {
    fontSize: 18,
    color: '#aaa',
    marginTop: 8,
  },
  callBody: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  callTimer: {
    fontSize: 72,
    fontWeight: '900',
    color: '#FF6B6B',
  },
  callAttempt: {
    fontSize: 18,
    color: '#aaa',
    marginTop: 10,
  },
  callActions: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 20,
  },
  callButton: {
    width: 100,
    height: 100,
    borderRadius: 50,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#fff',
  },
  declineButton: {
    backgroundColor: '#E74C3C',
  },
  answerButton: {
    backgroundColor: '#27AE60',
  },
  callButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
    marginTop: 4,
  },
  callHint: {
    color: '#888',
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 20,
  },
});