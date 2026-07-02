import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { userService } from '../modules/user/userService';
import { useAuth } from '../context/AuthContext';

export default function OtpVerificationScreen({ route, navigation }) {
  const { setIsAuthenticated } = useAuth();
  const { phone, username } = route?.params || {};
  const [otp, setOtp] = useState('');
  const [timer, setTimer] = useState(60);
  const [isLoading, setIsLoading] = useState(false);
  const [debugOtp, setDebugOtp] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    // Start resend countdown
    const interval = setInterval(() => {
      setTimer((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  const handleVerify = async () => {
    const cleanOtp = otp.trim();
    
    // MOCK MODE: Hardcoded "123456" for testing
    if (cleanOtp === "123456") {
      setIsLoading(true);
      try {
        const token = "sherings.authToken.mock"; // Dummy token for persistence
        await userService.saveAuthToken(token);
        
        // This global state update will automatically trigger App.js to switch to the Dashboard stack
        setIsAuthenticated(token);
      } catch (err) {
        Alert.alert('Error', 'Failed to save session');
      } finally {
        setIsLoading(false);
      }
    } else {
      Alert.alert("Invalid OTP", "Please use 123456 for testing.");
    }
  };

  const handleResend = async () => {
    if (timer > 0) return;

    setIsLoading(true);
    try {
      let data;
      if (isSignup) {
        data = await userService.signUp({ username, phone, password: '' }); // Uses cached/dummy info or triggers resend
      } else {
        data = await userService.signIn({ phone, password: '' });
      }
      setDebugOtp(data?.debugOtp);
      setTimer(60);
      Alert.alert('OTP Sent', 'A new verification code was sent to your Telegram.');
    } catch (err) {
      console.warn('Resend OTP error:', err);
      Alert.alert('Error', err.message || 'Could not resend OTP.');
    } finally {
      setIsLoading(false);
    }
  };

  const renderOtpBoxes = () => {
    const boxes = [];
    for (let i = 0; i < 6; i++) {
      const char = otp[i] || '';
      const isFocused = i === otp.length;
      boxes.push(
        <View
          key={`otp-box-${i}`}
          style={[
            styles.otpBox,
            isFocused && styles.otpBoxFocused,
            char !== '' && styles.otpBoxFilled,
          ]}
        >
          <Text style={styles.otpText}>{char}</Text>
        </View>
      );
    }
    return boxes;
  };

  return (
    <Pressable style={styles.container} onPress={Keyboard.dismiss}>
      <View style={styles.heroCard}>
        <View style={styles.heroBadge}>
          <Text style={styles.heroBadgeText}>VERIFICATION</Text>
        </View>
        <Text style={styles.heroTitle}>Enter OTP</Text>
        <Text style={styles.heroSubtitle}>
          Enter the 6-digit code sent to your Telegram account linked to {phone}.
        </Text>
      </View>

      <View style={styles.formCard}>
        <Text style={styles.sectionTitle}>Verification Code</Text>

        <Pressable style={styles.otpContainer} onPress={() => inputRef.current?.focus()}>
          {renderOtpBoxes()}
        </Pressable>

        <TextInput
          ref={inputRef}
          value={otp}
          onChangeText={(val) => setOtp(val.replace(/[^\d]/g, '').slice(0, 6))}
          keyboardType="number-pad"
          style={styles.hiddenInput}
          maxLength={6}
          autoFocus
        />

        <Pressable onPress={handleVerify} style={styles.primaryButton} disabled={isLoading}>
          <Text style={styles.primaryText}>{isLoading ? 'Verifying...' : 'Verify OTP'}</Text>
        </Pressable>

        <View style={styles.footerRow}>
          {timer > 0 ? (
            <Text style={styles.timerText}>Resend code in {timer}s</Text>
          ) : (
            <Pressable onPress={handleResend} disabled={isLoading}>
              <Text style={styles.resendText}>Resend code via Telegram</Text>
            </Pressable>
          )}
        </View>

        <Pressable onPress={() => navigation.goBack()} style={styles.backButton}>
          <Text style={styles.backButtonText}>Back to account screen</Text>
        </Pressable>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 16,
    flex: 1,
  },
  heroCard: {
    borderRadius: 28,
    padding: 22,
    backgroundColor: '#17324d',
  },
  heroBadge: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    backgroundColor: '#f4b942',
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginBottom: 14,
  },
  heroBadgeText: {
    color: '#17324d',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
  },
  heroTitle: {
    color: '#fff9f2',
    fontSize: 31,
    fontWeight: '800',
  },
  heroSubtitle: {
    color: '#cfdae6',
    fontSize: 15,
    lineHeight: 22,
    marginTop: 10,
  },
  formCard: {
    borderRadius: 28,
    padding: 20,
    backgroundColor: '#fffdf9',
    borderWidth: 1,
    borderColor: '#e8dccd',
    gap: 12,
  },
  sectionTitle: {
    color: '#1f3448',
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 10,
  },
  otpContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    marginVertical: 14,
  },
  otpBox: {
    flex: 1,
    height: 52,
    borderWidth: 1.5,
    borderColor: '#d6c8b8',
    borderRadius: 12,
    backgroundColor: '#fffaf4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  otpBoxFocused: {
    borderColor: '#d95f43',
    backgroundColor: '#fffcf7',
  },
  otpBoxFilled: {
    borderColor: '#17324d',
  },
  otpText: {
    fontSize: 22,
    fontWeight: '800',
    color: '#14212f',
  },
  hiddenInput: {
    position: 'absolute',
    width: 0,
    height: 0,
    opacity: 0,
  },
  debugCard: {
    padding: 10,
    backgroundColor: '#e8f4fd',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#b3dbf8',
    alignItems: 'center',
  },
  debugText: {
    color: '#1d6fa5',
    fontWeight: '800',
    fontSize: 14,
  },
  primaryButton: {
    marginTop: 12,
    borderRadius: 18,
    alignItems: 'center',
    paddingVertical: 16,
    backgroundColor: '#d95f43',
  },
  primaryText: {
    color: '#fff8f1',
    fontWeight: '800',
    fontSize: 15,
  },
  footerRow: {
    alignItems: 'center',
    marginTop: 8,
  },
  timerText: {
    color: '#7a8aa0',
    fontWeight: '700',
  },
  resendText: {
    color: '#d95f43',
    fontWeight: '800',
  },
  backButton: {
    alignItems: 'center',
    paddingVertical: 10,
    marginTop: 6,
  },
  backButtonText: {
    color: '#1f5f8f',
    fontWeight: '800',
  },
});
