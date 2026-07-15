import React, { useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { userService } from '../modules/user/userService';
import OtpVerificationScreen from './OtpVerificationScreen';
import TrustedContactsSetupScreen from './TrustedContactsSetupScreen';

export default function OnboardingScreen({ onComplete }) {
  const [authMode, setAuthMode] = useState('signup'); // 'signup' | 'login'
  const [step, setStep] = useState('account'); // 'account' | 'otp' | 'contacts'

  // SignUp Form fields
  const [userName, setUserName] = useState('');
  const [email, setEmail] = useState('');
  const [userPhone, setUserPhone] = useState('+91');
  const [telegramId, setTelegramId] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Login Form fields
  const [loginUsernameOrEmail, setLoginUsernameOrEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Password visibility states
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Session tracking states
  const [userId, setUserId] = useState('');
  const [debugOtp, setDebugOtp] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const isSignup = authMode === 'signup';

  const handleAuthSubmit = async () => {
    if (isSignup) {
      if (
        !userName.trim() ||
        !email.trim() ||
        !userPhone.trim() ||
        !telegramId.trim() ||
        !password.trim() ||
        !confirmPassword.trim()
      ) {
        Alert.alert('Missing fields', 'Please fill in all 6 fields including your Telegram ID.');
        return;
      }

      // Validate Telegram ID is numeric (not a phone number like +91...)
      const cleanTgId = telegramId.replace(/\D/g, '');
      if (cleanTgId.length < 5) {
        Alert.alert(
          'Invalid Telegram ID',
          'Your Telegram ID must be a numeric chat ID (e.g. 5875159397).\n\nOpen Telegram and message @userinfobot — it will reply with your numeric ID.'
        );
        return;
      }

      if (password !== confirmPassword) {
        Alert.alert('Passwords mismatch', 'Password and Confirm Password do not match.');
        return;

      }
      if (password.length < 6) {
        Alert.alert('Weak password', 'Password must be at least 6 characters.');
        return;
      }

      setIsLoading(true);
      try {
        const data = await userService.signUp({
          username: userName.trim(),
          email: email.trim(),
          phone: userPhone.trim(),
          telegramId: telegramId.trim(),
          password: password,
        });
        setUserId(data.userId);
        setDebugOtp(data.debugOtp);
        setStep('otp');
      } catch (error) {
        Alert.alert('Sign Up failed', error.message || 'Verification request failed.');
      } finally {
        setIsLoading(false);
      }
    } else {
      if (!loginUsernameOrEmail.trim() || !loginPassword.trim()) {
        Alert.alert('Missing fields', 'Please enter your username/email and password.');
        return;
      }

      setIsLoading(true);
      try {
        const data = await userService.signIn({
          usernameOrEmail: loginUsernameOrEmail.trim(),
          password: loginPassword,
        });
        setUserId(data.userId);
        setDebugOtp(data.debugOtp);
        setStep('otp');
      } catch (error) {
        Alert.alert('Login failed', error.message || 'Authentication failed.');
      } finally {
        setIsLoading(false);
      }
    }
  };

  const handleVerifySuccess = (profile) => {
    if (isSignup) {
      setStep('contacts');
    } else {
      onComplete?.(profile);
    }
  };

  const handleSetupComplete = () => {
    userService.loadLocalProfile().then((profile) => {
      onComplete?.(profile);
    });
  };

  const handleSkipSetup = () => {
    userService.loadLocalProfile().then((profile) => {
      onComplete?.(profile);
    });
  };

  const renderAccountStep = () => (
    <View style={styles.formCard}>
      <Text style={styles.sectionEyebrow}>Account</Text>
      <Text style={styles.sectionTitle}>{isSignup ? 'Create your account' : 'Log in to your account'}</Text>

      <View style={styles.modeRow}>
        <Pressable
          onPress={() => { setAuthMode('signup'); setDebugOtp(''); }}
          style={[styles.modeButton, isSignup && styles.modeButtonActive]}
        >
          <Text style={[styles.modeText, isSignup && styles.modeTextActive]}>Sign up</Text>
        </Pressable>
        <Pressable
          onPress={() => { setAuthMode('login'); setDebugOtp(''); }}
          style={[styles.modeButton, !isSignup && styles.modeButtonActive]}
        >
          <Text style={[styles.modeText, !isSignup && styles.modeTextActive]}>Log in</Text>
        </Pressable>
      </View>

      {isSignup ? (
        <>
          {/* ── Username ── */}
          <Text style={styles.label}>Username</Text>
          <TextInput
            style={styles.input}
            value={userName}
            onChangeText={setUserName}
            placeholder="Enter username"
            placeholderTextColor="#7a8aa0"
            autoCapitalize="none"
          />

          {/* ── Email ── */}
          <Text style={styles.label}>Email address</Text>
          <TextInput
            style={styles.input}
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            placeholder="name@example.com"
            placeholderTextColor="#7a8aa0"
          />

          {/* ── Phone ── */}
          <Text style={styles.label}>Phone number</Text>
          <TextInput
            style={styles.input}
            value={userPhone}
            onChangeText={setUserPhone}
            keyboardType="phone-pad"
            placeholder="+919876543210"
            placeholderTextColor="#7a8aa0"
          />

          {/* ── Telegram ID ── */}
          <Text style={styles.label}>Telegram ID</Text>
          <View style={styles.telegramRow}>
            <Text style={styles.telegramIcon}>✈️</Text>
            <TextInput
              style={styles.telegramInput}
              value={telegramId}
              onChangeText={setTelegramId}
              keyboardType="numeric"
              placeholder="Your Telegram chat ID (e.g. 5875159397)"
              placeholderTextColor="#7a8aa0"
            />
          </View>
          <Text style={styles.hint}>
            Open @userinfobot on Telegram and send /start to get your Chat ID.
          </Text>

          {/* ── Password ── */}
          <Text style={styles.label}>Password</Text>
          <View style={styles.passwordContainer}>
            <TextInput
              style={styles.passwordInput}
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              placeholder="Enter password"
              placeholderTextColor="#7a8aa0"
            />
            <Pressable onPress={() => setShowPassword(!showPassword)} style={styles.eyeButton}>
              <Text style={styles.eyeText}>{showPassword ? '🙈' : '👁️'}</Text>
            </Pressable>
          </View>

          {/* ── Confirm Password ── */}
          <Text style={styles.label}>Confirm Password</Text>
          <View style={styles.passwordContainer}>
            <TextInput
              style={styles.passwordInput}
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              secureTextEntry={!showConfirmPassword}
              placeholder="Confirm password"
              placeholderTextColor="#7a8aa0"
            />
            <Pressable onPress={() => setShowConfirmPassword(!showConfirmPassword)} style={styles.eyeButton}>
              <Text style={styles.eyeText}>{showConfirmPassword ? '🙈' : '👁️'}</Text>
            </Pressable>
          </View>
        </>
      ) : (
        <>
          <Text style={styles.label}>Username or Email</Text>
          <TextInput
            style={styles.input}
            value={loginUsernameOrEmail}
            onChangeText={setLoginUsernameOrEmail}
            autoCapitalize="none"
            placeholder="Enter username or email"
            placeholderTextColor="#7a8aa0"
          />

          <Text style={styles.label}>Password</Text>
          <View style={styles.passwordContainer}>
            <TextInput
              style={styles.passwordInput}
              value={loginPassword}
              onChangeText={setLoginPassword}
              secureTextEntry={!showLoginPassword}
              placeholder="Enter password"
              placeholderTextColor="#7a8aa0"
            />
            <Pressable onPress={() => setShowLoginPassword(!showLoginPassword)} style={styles.eyeButton}>
              <Text style={styles.eyeText}>{showLoginPassword ? '🙈' : '👁️'}</Text>
            </Pressable>
          </View>
        </>
      )}

      <Pressable onPress={handleAuthSubmit} style={styles.primaryButton} disabled={isLoading}>
        <Text style={styles.primaryText}>
          {isLoading ? 'Processing...' : isSignup ? 'Sign Up & Send OTP' : 'Log In & Send OTP'}
        </Text>
      </Pressable>

      <Pressable onPress={() => setAuthMode(isSignup ? 'login' : 'signup')} style={styles.inlineAction}>
        <Text style={styles.inlineText}>
          {isSignup ? 'Already have an account? Log in' : 'New to LumiiRing? Sign up'}
        </Text>
      </Pressable>
    </View>
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        {step === 'account' ? (
          <>
            <View style={styles.heroCard}>
              <View style={styles.heroHeaderRow}>
                <View style={styles.heroBadge}>
                  <Text style={styles.heroBadgeText}>LUMIIRING</Text>
                </View>
                <Pressable onPress={() => Alert.alert('Settings', 'Settings are not available during authentication.')}>
                  <Text style={styles.settingsIcon}>⚙️</Text>
                </Pressable>
              </View>
              <Text style={styles.heroTitle}>Secure your access.</Text>
              <Text style={styles.heroSubtitle}>
                Authenticate with your password and a second layer Telegram OTP before tracking begins.
              </Text>

              <View style={styles.heroMetrics}>
                <View style={[styles.metricCard, styles.metricCardActive]}>
                  <Text style={styles.metricLabel}>Step 1</Text>
                  <Text style={styles.metricValue}>Account</Text>
                </View>
                <View style={styles.metricCard}>
                  <Text style={styles.metricLabel}>Step 2</Text>
                  <Text style={styles.metricValue}>Verification</Text>
                </View>
              </View>
            </View>
            {renderAccountStep()}
          </>
        ) : step === 'otp' ? (
          <OtpVerificationScreen
            userId={userId}
            phone={isSignup ? userPhone : loginUsernameOrEmail}
            username={isSignup ? userName : ''}
            isSignup={isSignup}
            debugOtp={debugOtp}
            onVerifySuccess={handleVerifySuccess}
            onBack={() => setStep('account')}
          />
        ) : (
          <TrustedContactsSetupScreen
            onSetupComplete={handleSetupComplete}
            onSkip={handleSkipSetup}
            userId={userId}
          />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#f6efe6',
  },
  container: {
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 34,
    gap: 16,
  },
  heroCard: {
    borderRadius: 28,
    padding: 22,
    backgroundColor: '#17324d',
    overflow: 'hidden',
  },
  heroHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  settingsIcon: { fontSize: 22, color: '#fff9f2' },
  heroBadge: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    backgroundColor: '#f4b942',
    paddingHorizontal: 12,
    paddingVertical: 6,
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
    lineHeight: 38,
    fontWeight: '800',
  },
  heroSubtitle: {
    color: '#cfdae6',
    fontSize: 15,
    lineHeight: 22,
    marginTop: 10,
  },
  heroMetrics: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
  },
  metricCard: {
    flex: 1,
    borderRadius: 20,
    padding: 14,
    backgroundColor: 'rgba(255, 249, 242, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255, 249, 242, 0.14)',
  },
  metricCardActive: {
    borderColor: '#f4b942',
    backgroundColor: 'rgba(244, 185, 66, 0.18)',
  },
  metricLabel: {
    color: '#f4b942',
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  metricValue: {
    color: '#fff9f2',
    fontSize: 16,
    fontWeight: '700',
    marginTop: 5,
  },
  formCard: {
    borderRadius: 28,
    padding: 20,
    backgroundColor: '#fffdf9',
    borderWidth: 1,
    borderColor: '#e8dccd',
    gap: 10,
  },
  sectionEyebrow: {
    color: '#b46c33',
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  sectionTitle: {
    color: '#1f3448',
    fontSize: 24,
    fontWeight: '800',
    marginBottom: 6,
  },
  modeRow: {
    flexDirection: 'row',
    borderRadius: 16,
    padding: 4,
    backgroundColor: '#f7efe4',
    borderWidth: 1,
    borderColor: '#e3d4c3',
  },
  modeButton: {
    flex: 1,
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },
  modeButtonActive: { backgroundColor: '#17324d' },
  modeText: { color: '#56697c', fontWeight: '800' },
  modeTextActive: { color: '#fff8f1' },
  label: {
    marginTop: 4,
    color: '#3c4d61',
    fontWeight: '700',
  },
  input: {
    borderWidth: 1,
    borderColor: '#d6c8b8',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 13,
    backgroundColor: '#fffaf4',
    color: '#14212f',
  },
  telegramRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#2ca5e0',
    borderRadius: 16,
    backgroundColor: '#f0f8ff',
    paddingLeft: 12,
    paddingRight: 4,
  },
  telegramIcon: {
    fontSize: 18,
    marginRight: 6,
  },
  telegramInput: {
    flex: 1,
    paddingHorizontal: 8,
    paddingVertical: 13,
    color: '#14212f',
    fontSize: 14,
  },
  hint: {
    fontSize: 11,
    color: '#2ca5e0',
    fontWeight: '600',
    lineHeight: 16,
    marginTop: -4,
  },
  passwordContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#d6c8b8',
    borderRadius: 16,
    backgroundColor: '#fffaf4',
    paddingRight: 12,
  },
  passwordInput: {
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 13,
    color: '#14212f',
  },
  eyeButton: { padding: 6 },
  eyeText: { fontSize: 18 },
  primaryButton: {
    marginTop: 10,
    borderRadius: 18,
    alignItems: 'center',
    paddingVertical: 16,
    backgroundColor: '#f4b942',
    marginBottom: 4,
  },
  primaryText: {
    color: '#17324d',
    fontWeight: '800',
    fontSize: 15,
  },
  inlineAction: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  inlineText: {
    color: '#1f5f8f',
    fontWeight: '800',
  },
});
