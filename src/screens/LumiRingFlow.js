import React, { useRef, useEffect, useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TextInput,
  Pressable,
  Animated,
  Dimensions,
  Easing,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

/* ───────────────────────────────
   GIRL AVATAR PLACEHOLDER
─────────────────────────────── */
const GirlAvatar = () => (
  <View style={styles.girlPlaceholder}>
    <Text style={{ fontSize: 80 }}>👩🏽</Text>
  </View>
);

/* ───────────────────────────────
   MAIN COMPONENT
─────────────────────────────── */
export default function LumiRingFlow() {
  const [isLoading, setIsLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authMode, setAuthMode] = useState('signup'); // signup | login

  /* ───────── AUTH LAYER ANIMS ───────── */
  const authFade = useRef(new Animated.Value(0)).current;
  const authScale = useRef(new Animated.Value(0.95)).current;

  /* ───────── LOGO + GIRL TRANSITION ───────── */
  const logoScale = useRef(new Animated.Value(1)).current;
  const logoTranslateX = useRef(new Animated.Value(0)).current;
  const logoTranslateY = useRef(new Animated.Value(0)).current;

  const girlScale = useRef(new Animated.Value(1)).current;
  const girlTranslateX = useRef(new Animated.Value(0)).current;
  const girlTranslateY = useRef(new Animated.Value(0)).current;

  const taglineOpacity = useRef(new Animated.Value(1)).current;

  /* ───────── CORE TRANSITION (SIGNUP → LOGIN) ───────── */
  const morph = useRef(new Animated.Value(0)).current; // 0 signup → 1 login
  const blur = useRef(new Animated.Value(0)).current;

  /* ───────── LOAD CHECK ───────── */
  useEffect(() => {
    const init = async () => {
      const token = await AsyncStorage.getItem('userToken');

      if (token) {
        setIsAuthenticated(true);
      } else {
        startAuth();
      }

      setIsLoading(false);
    };

    init();
  }, []);

  const startAuth = () => {
    Animated.parallel([
      Animated.timing(authFade, {
        toValue: 1,
        duration: 900,
        useNativeDriver: true,
      }),
      Animated.timing(authScale, {
        toValue: 1,
        duration: 900,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }),
    ]).start();
  };

  /* ───────── SIGNUP ↔ LOGIN TRANSITION ───────── */
  const switchMode = (mode) => {
    const toValue = mode === 'login' ? 1 : 0;
    setAuthMode('transition');

    Animated.sequence([
      Animated.timing(blur, {
        toValue: 1,
        duration: 250,
        useNativeDriver: true,
      }),
      Animated.timing(morph, {
        toValue,
        duration: 650,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
        useNativeDriver: true,
      }),
      Animated.timing(blur, {
        toValue: 0,
        duration: 350,
        useNativeDriver: true,
      }),
    ]).start(() => setAuthMode(mode));
  };

  /* ───────── AUTH SUCCESS ───────── */
  const onAuthSuccess = async () => {
    await AsyncStorage.setItem('userToken', 'token');

    Animated.parallel([
      Animated.timing(logoScale, {
        toValue: 0.4,
        duration: 800,
        useNativeDriver: true,
      }),
      Animated.timing(logoTranslateX, {
        toValue: -120,
        duration: 800,
        useNativeDriver: true,
      }),
      Animated.timing(taglineOpacity, {
        toValue: 0,
        duration: 500,
        useNativeDriver: true,
      }),
    ]).start(() => setIsAuthenticated(true));
  };

  /* ───────── INTERPOLATIONS ───────── */
  const signupOpacity = morph.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [1, 0.2, 0],
  });

  const signupScale = morph.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0.92],
  });

  const loginOpacity = morph.interpolate({
    inputRange: [0, 0.4, 1],
    outputRange: [0, 0.2, 1],
  });

  const loginScale = morph.interpolate({
    inputRange: [0, 1],
    outputRange: [0.92, 1],
  });

  const blurOpacity = blur.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 0.25],
  });

  /* ───────── INPUT ───────── */
  const Input = ({ label, placeholder, secure, helper }) => (
    <View style={styles.inputContainer}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        placeholder={placeholder}
        placeholderTextColor="rgba(255,255,255,0.3)"
        secureTextEntry={secure}
        style={styles.input}
      />
      {helper && <Text style={styles.helper}>{helper}</Text>}
    </View>
  );

  /* ───────── LOADING ───────── */
  if (isLoading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color="#fff" size="large" />
        <Text style={{ color: '#fff', marginTop: 10 }}>Loading LumiiRing...</Text>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>

      {/* BACKGROUND */}
      <LinearGradient colors={['#0B0618', '#120A2A', '#1A0F3A']} style={StyleSheet.absoluteFill} />

      {/* BLUR FLASH */}
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, {
          backgroundColor: '#FF5E5E',
          opacity: blurOpacity,
        }]}
      />

      {/* AUTH SCREEN */}
      {!isAuthenticated && (
        <Animated.View style={[styles.authWrap, { opacity: authFade, transform: [{ scale: authScale }] }]}>

          <Animated.Text style={[styles.tagline, { opacity: taglineOpacity }]}>
            EMPOWER • PROTECT • CONNECT
          </Animated.Text>

          {/* CARD STACK */}
          <View style={styles.stack}>

            {/* GHOST SIGNUP */}
            <Animated.View style={[
              styles.card,
              {
                opacity: signupOpacity,
                transform: [{ scale: signupScale }],
                position: 'absolute',
              }
            ]}>
              <Text style={styles.title}>Create Account</Text>

              <Input label="Username" placeholder="Enter username" />
              <Input label="Email" placeholder="Enter email" />
              <Input label="Phone" placeholder="Phone number" />
              <Input
                label="Telegram ID"
                placeholder="Chat ID"
                helper="Open @userinfobot and send /start"
              />
              <Input label="Password" placeholder="Password" secure />

              <Pressable onPress={onAuthSuccess}>
                <LinearGradient colors={['#FF5E5E', '#7A2CF2']} style={styles.btn}>
                  <Text style={styles.btnText}>Sign Up</Text>
                </LinearGradient>
              </Pressable>

              <Pressable onPress={() => switchMode('login')}>
                <Text style={styles.switch}>Already have account? Log in</Text>
              </Pressable>
            </Animated.View>

            {/* SHARP LOGIN */}
            <Animated.View style={[
              styles.card,
              {
                opacity: loginOpacity,
                transform: [{ scale: loginScale }],
                position: 'absolute',
              }
            ]}>
              <Text style={styles.title}>Welcome Back</Text>

              <Input label="Email" placeholder="Enter email" />
              <Input label="Password" placeholder="Password" secure />

              <Pressable onPress={onAuthSuccess}>
                <LinearGradient colors={['#00C2FF', '#7A2CF2']} style={styles.btn}>
                  <Text style={styles.btnText}>Log In</Text>
                </LinearGradient>
              </Pressable>

              <Pressable onPress={() => switchMode('signup')}>
                <Text style={styles.switch}>Don't have account? Sign up</Text>
              </Pressable>
            </Animated.View>

          </View>
        </Animated.View>
      )}

      {/* LOGGED IN */}
      {isAuthenticated && (
        <View style={styles.home}>
          <Text style={{ color: '#fff' }}>LumiiRing Dashboard</Text>
        </View>
      )}

    </KeyboardAvoidingView>
  );
}

/* ───────── STYLES ───────── */
const styles = StyleSheet.create({
  loading: {
    flex: 1,
    backgroundColor: '#0B0618',
    justifyContent: 'center',
    alignItems: 'center',
  },

  authWrap: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
  },

  tagline: {
    color: 'rgba(255,255,255,0.6)',
    textAlign: 'center',
    marginBottom: 20,
    letterSpacing: 3,
  },

  stack: {
    height: 520,
    justifyContent: 'center',
  },

  card: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 28,
    padding: 22,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    backdropFilter: 'blur(20px)',
  },

  title: {
    color: '#fff',
    fontSize: 24,
    marginBottom: 14,
    fontWeight: '700',
  },

  inputContainer: {
    marginBottom: 12,
  },

  label: {
    color: 'rgba(255,255,255,0.7)',
    marginBottom: 4,
    fontSize: 12,
  },

  input: {
    backgroundColor: 'rgba(0,0,0,0.3)',
    padding: 12,
    borderRadius: 12,
    color: '#fff',
  },

  helper: {
    fontSize: 10,
    color: 'rgba(255,255,255,0.4)',
    marginTop: 4,
  },

  btn: {
    padding: 14,
    borderRadius: 20,
    marginTop: 12,
    alignItems: 'center',
  },

  btnText: {
    color: '#fff',
    fontWeight: '700',
  },

  switch: {
    color: '#FF5E5E',
    marginTop: 14,
    textAlign: 'center',
  },

  home: {
    flex: 1,
    backgroundColor: '#000',
    justifyContent: 'center',
    alignItems: 'center',
  },
});