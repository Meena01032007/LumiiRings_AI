import React, { useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Dimensions, Animated, Easing } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { escalationService } from '../services/escalationService';
import NativeRingtone from '../../modules/native-ringtone';

const { width, height } = Dimensions.get('window');

export default function VerificationCallScreen({ callNumber }) {
  const pulseAnim = new Animated.Value(1);

  useEffect(() => {
    console.log('[RINGTONE] playDefaultRingtone() called');
    const success = NativeRingtone.playDefaultRingtone();
    if (success) {
      console.log('[RINGTONE] Native ringtone started');
    } else {
      console.log('[RINGTONE] Failed to start native ringtone');
    }

    return () => {
      console.log('[RINGTONE] stopRingtone() called');
      const stopSuccess = NativeRingtone.stopRingtone();
      if (stopSuccess) {
        console.log('[RINGTONE] Native ringtone stopped');
      } else {
        console.log('[RINGTONE] Failed to stop native ringtone');
      }
      console.log('[RINGTONE] Native ringtone released');
    };
  }, [callNumber]);

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.2,
          duration: 800,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 800,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        })
      ])
    ).start();
  }, []);

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.callerInfo}>Emergency Services</Text>
        <Text style={styles.statusText}>Incoming Verification Call {callNumber}/2...</Text>
      </View>

      <View style={styles.avatarContainer}>
        <Animated.View style={[styles.avatarPulse, { transform: [{ scale: pulseAnim }] }]} />
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>📞</Text>
        </View>
      </View>

      <View style={styles.controls}>
        <TouchableOpacity 
          style={[styles.button, styles.declineButton]} 
          onPress={() => escalationService.userIndicatedNeedHelp()}
        >
          <Text style={styles.buttonText}>Need Help</Text>
        </TouchableOpacity>

        <TouchableOpacity 
          style={[styles.button, styles.acceptButton]} 
          onPress={() => escalationService.resolveEmergency()}
        >
          <Text style={styles.buttonText}>I'm Safe</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: '#FAF8FB', // Background
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 9999,
    padding: 20,
  },
  header: {
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.85)', // Surface
    width: '100%',
    paddingVertical: 40,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 4,
    marginBottom: 20,
  },
  callerInfo: {
    fontSize: 28,
    fontFamily: 'Inter_600SemiBold',
    color: '#FF5E5E', // Urgent Coral
    marginBottom: 8,
    textAlign: 'center',
  },
  statusText: {
    fontSize: 18,
    color: '#5B2A8C', // Deep Amethyst for subheadings
    fontFamily: 'Inter_500Medium',
  },
  avatarContainer: {
    justifyContent: 'center',
    alignItems: 'center',
    marginVertical: 40,
  },
  avatarPulse: {
    position: 'absolute',
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: 'rgba(255, 107, 107, 0.3)', // Coral pulse
  },
  avatar: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: '#FF5E5E', // Coral
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    fontSize: 50,
  },
  controls: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    width: '100%',
    paddingHorizontal: 20,
  },
  button: {
    width: '45%',
    height: 60,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 4,
  },
  declineButton: {
    backgroundColor: '#FF5E5E', // Coral Blush for "Escalate / Need Help"
  },
  acceptButton: {
    backgroundColor: '#0F7B6E', // Teal Safety for "I'm Safe"
  },
  buttonText: {
    color: '#ffffff',
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
  },
});
