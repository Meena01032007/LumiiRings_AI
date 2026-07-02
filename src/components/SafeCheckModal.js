import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Dimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { escalationService } from '../services/escalationService';

const { width, height } = Dimensions.get('window');

export default function SafeCheckModal({ countdownMs }) {
  const secondsLeft = Math.ceil(countdownMs / 1000);

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <View style={styles.warningIcon}>
          <Text style={styles.warningText}>⚠️</Text>
        </View>
        
        <Text style={styles.title}>Are you safe?</Text>
        <Text style={styles.subtitle}>We detected unusual activity.</Text>
        
        <Text style={styles.timer}>{secondsLeft}</Text>
        <Text style={styles.timerSub}>seconds remaining</Text>

        <View style={styles.buttonContainer}>
          <TouchableOpacity 
            style={[styles.button, styles.safeButton]} 
            onPress={() => escalationService.resolveEmergency()}
          >
            <Text style={styles.buttonText}>I'm Safe</Text>
          </TouchableOpacity>

          <TouchableOpacity 
            style={[styles.button, styles.helpButton]} 
            onPress={() => escalationService.userIndicatedNeedHelp()}
          >
            <Text style={styles.buttonText}>Need Help</Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.9)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 9999,
  },
  content: {
    width: width * 0.9,
    backgroundColor: '#fffaf2',
    borderRadius: 24,
    padding: 32,
    alignItems: 'center',
  },
  warningIcon: {
    width: 80, height: 80,
    borderRadius: 40,
    backgroundColor: '#ffdbd2',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
  },
  warningText: {
    fontSize: 40,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    color: '#1e2749',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: '#3b4f63',
    marginBottom: 32,
    textAlign: 'center',
  },
  timer: {
    fontSize: 64,
    fontWeight: '900',
    color: '#d95f43',
    marginBottom: 4,
  },
  timerSub: {
    fontSize: 14,
    color: '#3b4f63',
    marginBottom: 40,
  },
  buttonContainer: {
    width: '100%',
    gap: 16,
  },
  button: {
    width: '100%',
    paddingVertical: 18,
    borderRadius: 12,
    alignItems: 'center',
  },
  safeButton: {
    backgroundColor: '#17324d',
  },
  helpButton: {
    backgroundColor: '#d95f43',
  },
  buttonText: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '700',
  },
});
