/**
 * LumiiRing AuthScreen.js
 * Multi-layered cinematic morph transition (SignUp ⇄ Login)
 */

import React, { useRef, useState, useEffect } from 'react';
import {
  Alert,
  StyleSheet,
  View,
  Text,
  TextInput,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
  Animated,
  Easing,
  StatusBar,
  Dimensions,
} from 'react-native';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { useNavigation } from '@react-navigation/native';
import { supabase } from '../lib/supabase';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';

const { height: H } = Dimensions.get('window');

// ───── DESIGN TOKENS ─────
const T = {
  bg: ['#EAF3FF', '#CFE4FF', '#A9D0FF', '#7FB8FF'],
  teal: '#4A90E2',
  coral: '#1E3A8A', // Deep navy
  purple: '#60A5FA',
  white: '#1E3A8A', // Mapped white text to navy for contrast
  silver: '#64748B', // Muted steel blue
  dim: 'rgba(30,58,138,0.3)',
  card: 'rgba(255,255,255,0.4)',
  cardBorder: 'rgba(120,180,255,0.25)',
  inputBg: 'rgba(255,255,255,0.5)',
  inputBorder: 'rgba(255,255,255,0.5)',
  btnA: '#6FB1FF',
  btnB: '#3D8BFF',
  btnC: '#2F6FFF',
};

const EASE = Easing.bezier(0.22, 1, 0.36, 1);
const DURATION = 900;

// ───── BACKGROUND ─────
const AnimatedWaves = () => {
  const v = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.loop(
      Animated.timing(v, {
        toValue: 1,
        duration: 8000,
        easing: Easing.inOut(Easing.sin),
        useNativeDriver: true,
      })
    ).start();
  }, []);

  const x = v.interpolate({ inputRange: [0, 1], outputRange: [-25, 25] });

  return (
    <View style={StyleSheet.absoluteFillObject}>
      <Animated.View style={[styles.blob, {
        width: 320,
        height: 320,
        top: -90,
        right: -70,
        backgroundColor: 'rgba(255,255,255,0.5)',
        transform: [{ translateX: x }],
      }]} />
      <Animated.View style={[styles.blob, {
        width: 260,
        height: 260,
        bottom: -80,
        left: -60,
        backgroundColor: 'rgba(255,255,255,0.45)',
        transform: [{ translateX: x }],
      }]} />
    </View>
  );
};

// ───── INPUT ─────
const GlowInput = ({ icon, label, placeholder, secure, helper, value, onChangeText, autoCapitalize = 'none', keyboardType = 'default' }) => {
  const anim = useRef(new Animated.Value(0)).current;
  const [focus, setFocus] = useState(false);

  const border = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [T.inputBorder, T.teal],
  });

  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={styles.label}>{label}</Text>

      <Animated.View style={[styles.inputBox, { borderColor: border }]}>
        <Ionicons name={icon} size={16} color={focus ? T.teal : T.dim} />
        <TextInput
          style={styles.input}
          placeholder={placeholder}
          placeholderTextColor="rgba(30,58,138,0.4)"
          secureTextEntry={secure}
          value={value}
          onChangeText={onChangeText}
          autoCapitalize={autoCapitalize}
          keyboardType={keyboardType}
          onFocus={() => {
            setFocus(true);
            Animated.timing(anim, {
              toValue: 1,
              duration: 250,
              useNativeDriver: false,
            }).start();
          }}
          onBlur={() => {
            setFocus(false);
            Animated.timing(anim, {
              toValue: 0,
              duration: 250,
              useNativeDriver: false,
            }).start();
          }}
        />
      </Animated.View>

      {helper && <Text style={styles.helper}>{helper}</Text>}
    </View>
  );
};

// ───── EMAIL INPUT (with validation) ─────
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const EmailInput = () => {
  const anim = useRef(new Animated.Value(0)).current;
  const [focus, setFocus] = useState(false);
  const [value, setValue] = useState('');
  const [error, setError] = useState('');

  const border = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [error ? '#FF6B6B' : T.inputBorder, error ? '#FF6B6B' : T.teal],
  });

  const validate = (text) => {
    if (text.length > 0 && !EMAIL_REGEX.test(text)) {
      setError('Enter a valid email (e.g. user@example.com)');
    } else {
      setError('');
    }
  };

  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={styles.label}>Email Address</Text>

      <Animated.View style={[styles.inputBox, { borderColor: border }]}>
        <Ionicons name="mail-outline" size={16} color={focus ? T.teal : T.dim} />
        <TextInput
          style={styles.input}
          placeholder="user@example.com"
          placeholderTextColor="rgba(30,58,138,0.4)"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          value={value}
          onChangeText={(text) => {
            setValue(text);
            if (error) validate(text);
          }}
          onFocus={() => {
            setFocus(true);
            Animated.timing(anim, { toValue: 1, duration: 250, useNativeDriver: false }).start();
          }}
          onBlur={() => {
            setFocus(false);
            validate(value);
            Animated.timing(anim, { toValue: 0, duration: 250, useNativeDriver: false }).start();
          }}
        />
      </Animated.View>

      {error ? (
        <Text style={styles.errorText}>{error}</Text>
      ) : null}
    </View>
  );
};

// ───── BUTTON ─────
const Button = ({ label, onPress, loading }) => (
  <Pressable onPress={onPress} disabled={loading}>
    <LinearGradient
      colors={[T.btnA, T.btnB, T.btnC]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 0 }}
      style={styles.btn}
    >
      {loading ? (
        <ActivityIndicator color="#FFFFFF" />
      ) : (
        <Text style={styles.btnText}>{label}</Text>
      )}
    </LinearGradient>
  </Pressable>
);

// ───── PUSH NOTIFICATIONS ─────
async function registerForPushTokenAsync() {
  if (!Device.isDevice) {
    console.log('Must use physical device for Push Notifications');
    return null;
  }
  
  try {
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') {
      console.log('Failed to get push token for push notification!');
      return null;
    }
    
    if (Platform.OS === 'android') {
      Notifications.setNotificationChannelAsync('default', {
        name: 'default',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#FF231F7C',
      });
    }

    const projectId = 'db302801-409f-4b32-82e4-9f21c40e2790';
    const tokenData = await Notifications.getExpoPushTokenAsync({ projectId });
    console.log("🔥 GENERATED EXPO PUSH TOKEN:", tokenData.data);
    return tokenData.data;
  } catch (e) {
    console.error("Error generating push token:", e);
    return null;
  }
}

async function saveTokenToProfile(userId, token) {
  if (!userId || !token) return;
  console.log("Saving token to profile for user:", userId);
  const { error } = await supabase
    .from('profiles')
    .update({ expo_push_token: token })
    .eq('id', userId);
    
  if (error) {
    console.error("Error saving token to profile:", error.message);
  } else {
    console.log("✅ Successfully saved expo_push_token to Supabase");
  }
}

// ───── MAIN SCREEN ─────
export default function AuthScreen() {
  const { setIsAuthenticated } = useAuth();
  const navigation = useNavigation();
  const [mode, setMode] = useState('signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const anim = useRef(new Animated.Value(0)).current;
  const dissolve = useRef(new Animated.Value(0)).current;

  const transition = (to) => {
    const value = to === 'login' ? 1 : 0;

    Animated.parallel([
      Animated.timing(anim, {
        toValue: value,
        duration: DURATION,
        easing: EASE,
        useNativeDriver: true,
      }),

      Animated.sequence([
        Animated.timing(dissolve, {
          toValue: 1,
          duration: 400,
          useNativeDriver: true,
        }),
        Animated.timing(dissolve, {
          toValue: 0,
          duration: 500,
          useNativeDriver: true,
        }),
      ]),
    ]).start(() => setMode(to));
  };

  const handleLogin = async () => {
    if (!email || !password) {
      Alert.alert('Validation Error', 'Please enter your email and password.');
      return;
    }

    setLoading(true);
    try {
      // 1. Authenticate with Supabase
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) throw error;
      
      const session = data?.session;
      const user = data?.user;

      if (session && user) {
        // 2. Generate push notification token flow
        const token = await registerForPushTokenAsync();
        
        // 3. Save to Supabase
        if (token) {
          await saveTokenToProfile(user.id, token);
        }

        // 4. Update auth state directly, simple flow (no persistence logic on frontend)
        setIsAuthenticated(session.access_token);
      } else {
        Alert.alert('Login failed', 'Could not retrieve session after login.');
      }
    } catch (e) {
      console.error('handleLogin error:', e);
      Alert.alert('Login error', e.message || 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  };

  const handleSignup = () => {
    navigation.navigate('OtpVerification', {
      username: '', // pass actual state values here when form fields are wired
      phone: '',
      email: '',
      password: '',
    });
  };

  // ───── ANIMATIONS ─────
  const signupOpacity = anim.interpolate({
    inputRange: [0, 0.6, 1],
    outputRange: [1, 0.25, 0],
  });

  const signupScale = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0.92],
  });

  const loginOpacity = anim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0, 0.2, 1],
  });

  const loginScale = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.94, 1],
  });

  const footerSignup = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0],
  });

  const footerLogin = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 1],
  });

  return (
    <LinearGradient colors={T.bg} style={{ flex: 1 }}>
      <StatusBar barStyle="light-content" />
      <AnimatedWaves />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.container}>

          {/* LOGO */}
          <View style={{ alignItems: 'center', marginBottom: 25 }}>
            <Text style={styles.logo}>
              Lumii<Text style={styles.accent}>Ring</Text>
            </Text>
            <Text style={styles.tagline}>
              A SAFETY NETWORK BUILT AROUND YOU
            </Text>
          </View>

          {/* CARD */}
          <View style={styles.card}>

            {/* SIGNUP (GHOST LAYER) */}
            {mode === 'signup' && (
              <Animated.View style={{ opacity: signupOpacity, transform: [{ scale: signupScale }] }}>
                <Text style={styles.titleGhost}>Create Account</Text>

                <GlowInput icon="person-outline" label="Username" placeholder="Username" />
                <EmailInput />
                <GlowInput icon="call-outline" label="Phone Number" placeholder="+91 00000 00000" />
                <GlowInput icon="paper-plane-outline" label="Telegram Chat ID" placeholder="ID"
                  helper="Open @userinfobot → /start"
                />
                <GlowInput icon="lock-closed-outline" label="Password" placeholder="Password" secure />

                <Button label="Sign Up" onPress={handleSignup} />
              </Animated.View>
            )}

            {/* LOGIN (FOCUS LAYER) */}
            {mode === 'login' && (
              <Animated.View style={{ opacity: loginOpacity, transform: [{ scale: loginScale }] }}>
                <Text style={styles.title}>Welcome Back</Text>
                <Text style={styles.sub}>Log in to access your dashboard</Text>

                <GlowInput 
                  icon="mail-outline" 
                  label="Email" 
                  placeholder="Email Address"
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                />
                <GlowInput 
                  icon="lock-closed-outline" 
                  label="Password" 
                  placeholder="Password" 
                  secure 
                  value={password}
                  onChangeText={setPassword}
                />

                <Button label="Log In" onPress={handleLogin} loading={loading} />
              </Animated.View>
            )}

            {/* FOOTER */}
            <View style={{ marginTop: 18, alignItems: 'center' }}>
              {mode === 'signup' ? (
                <Pressable onPress={() => transition('login')}>
                  <Animated.Text style={[styles.footer, { opacity: footerSignup }]}>
                    Already have an account? <Text style={styles.link}>Log In</Text>
                  </Animated.Text>
                </Pressable>
              ) : (
                <Pressable onPress={() => transition('signup')}>
                  <Animated.Text style={[styles.footer, { opacity: footerLogin }]}>
                    Don’t have an account? <Text style={styles.link}>Sign Up</Text>
                  </Animated.Text>
                </Pressable>
              )}
            </View>

          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </LinearGradient>
  );
}

// ───── STYLES ─────
const styles = StyleSheet.create({
  container: {
    padding: 22,
    paddingTop: 60,
  },

  blob: {
    position: 'absolute',
    borderRadius: 999,
  },

  logo: {
    fontSize: 42,
    color: '#1E3A8A',
    fontWeight: '700',
  },

  accent: {
    color: '#4A90E2',
  },

  tagline: {
    color: '#64748B',
    fontSize: 10,
    letterSpacing: 2,
    marginTop: 6,
  },

  card: {
    backgroundColor: T.card,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: T.cardBorder,
    padding: 22,
  },

  title: {
    fontSize: 26,
    color: '#1E3A8A',
    fontWeight: '700',
    marginBottom: 6,
  },

  titleGhost: {
    fontSize: 26,
    color: 'rgba(30,58,138,0.35)',
    fontWeight: '700',
    marginBottom: 10,
  },

  sub: {
    color: T.silver,
    marginBottom: 18,
    fontSize: 13,
  },

  label: {
    color: T.silver,
    fontSize: 11,
    marginBottom: 6,
  },

  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: T.inputBg,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
  },

  input: {
    flex: 1,
    color: '#1E3A8A',
    padding: 12,
  },

  helper: {
    fontSize: 10,
    color: 'rgba(30,58,138,0.5)',
    marginTop: 4,
  },

  btn: {
    marginTop: 14,
    padding: 15,
    borderRadius: 50,
    alignItems: 'center',
  },

  btnText: {
    color: '#FFFFFF', // keep button text white for contrast on blue
    fontWeight: '700',
  },

  footer: {
    color: T.silver,
    fontSize: 13,
  },

  link: {
    color: T.coral,
    fontWeight: '700',
  },

  errorText: {
    color: '#FF6B6B',
    fontSize: 11,
    marginTop: 4,
    fontFamily: 'Inter_400Regular',
  },
});