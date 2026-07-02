import React, { useRef, useState, useEffect } from 'react';
import {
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
  StatusBar,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';

/* ───────────────────────── TOKENS (MATCH LUMIIRING SYSTEM) ───────────────────────── */
const T = {
  bg: ['#060514', '#10093C', '#1C0A50', '#130834'],
  card: 'rgba(255,255,255,0.06)',
  cardBorder: 'rgba(255,255,255,0.12)',
  inputBg: 'rgba(255,255,255,0.06)',
  inputBorder: 'rgba(255,255,255,0.14)',
  teal: '#2DD4BF',
  coral: '#FF6B6B',
  purple: '#9B72CF',
  white: '#FFFFFF',
  silver: 'rgba(255,255,255,0.55)',
  dim: 'rgba(255,255,255,0.32)',
  btnA: '#2D1B69',
  btnB: '#0F0730',
};

/* ───────────────────────── BACKGROUND EFFECTS ───────────────────────── */
const Blobs = () => (
  <View style={StyleSheet.absoluteFillObject} pointerEvents="none">
    <View style={[b, { top: -80, left: -80, width: 260, height: 260, backgroundColor: 'rgba(45,212,191,0.08)' }]} />
    <View style={[b, { bottom: -70, right: -70, width: 240, height: 240, backgroundColor: 'rgba(155,114,207,0.08)' }]} />
    <View style={[b, { top: '45%', right: -50, width: 160, height: 160, backgroundColor: 'rgba(255,107,107,0.06)' }]} />
    <View style={[r, { top: 100, right: 32, width: 56, height: 56, borderColor: 'rgba(45,212,191,0.20)' }]} />
    <View style={[r, { bottom: 200, left: 20, width: 40, height: 40, borderColor: 'rgba(255,107,107,0.18)' }]} />
  </View>
);

const b = { position: 'absolute', borderRadius: 999 };
const r = { position: 'absolute', borderRadius: 999, borderWidth: 1.5 };

/* ───────────────────────── LOGO ───────────────────────── */
const Logo = () => (
  <View style={s.logoWrap}>
    <Text style={s.logoText}>
      Lumii<Text style={s.logoAccent}>Ring</Text>
    </Text>
    <LinearGradient
      colors={['transparent', T.teal, T.coral, 'transparent']}
      start={{ x: 0, y: 0.5 }}
      end={{ x: 1, y: 0.5 }}
      style={s.logoDivider}
    />
  </View>
);

/* ───────────────────────── INPUT ───────────────────────── */
const GlowInput = ({ icon, label, placeholder, secure, glowColor = T.teal }) => {
  const [focused, setFocused] = useState(false);
  const prog = useRef(new Animated.Value(0)).current;

  const focus = () => {
    setFocused(true);
    Animated.timing(prog, { toValue: 1, duration: 220, useNativeDriver: false }).start();
  };

  const blur = () => {
    setFocused(false);
    Animated.timing(prog, { toValue: 0, duration: 220, useNativeDriver: false }).start();
  };

  const borderColor = prog.interpolate({
    inputRange: [0, 1],
    outputRange: [T.cardBorder, glowColor],
  });

  return (
    <View style={s.fieldWrap}>
      <Text style={s.fieldLabel}>{label}</Text>
      <Animated.View style={[s.fieldBox, { borderColor }]}>
        <Ionicons name={icon} size={16} color={focused ? glowColor : T.dim} style={s.fieldIcon} />
        <TextInput
          style={s.fieldInput}
          placeholder={placeholder}
          placeholderTextColor="rgba(255,255,255,0.22)"
          secureTextEntry={secure}
          autoCapitalize="none"
          onFocus={focus}
          onBlur={blur}
        />
      </Animated.View>
    </View>
  );
};

/* ───────────────────────── BUTTON ───────────────────────── */
const GradientButton = ({ label, onPress, loading }) => {
  const scale = useRef(new Animated.Value(1)).current;

  const press = () => {
    Animated.sequence([
      Animated.timing(scale, { toValue: 0.96, duration: 80, useNativeDriver: true }),
      Animated.timing(scale, { toValue: 1, duration: 120, useNativeDriver: true }),
    ]).start();
  };

  return (
    <Pressable onPress={() => { press(); onPress?.(); }} disabled={loading}>
      <Animated.View style={{ transform: [{ scale }] }}>
        <LinearGradient colors={[T.btnA, T.btnB]} style={s.btn}>
          {loading
            ? <ActivityIndicator color={T.white} />
            : <Text style={s.btnText}>{label}</Text>}
        </LinearGradient>
      </Animated.View>
    </Pressable>
  );
};

/* ───────────────────────── LOGIN SCREEN ───────────────────────── */
export default function LoginScreen() {
  const { setIsAuthenticated } = useAuth();
  const [loading, setLoading] = useState(false);

  const blurFlash = useRef(new Animated.Value(0)).current;

  const handleLogin = async () => {
    setLoading(true);

    // cinematic micro flash
    Animated.sequence([
      Animated.timing(blurFlash, { toValue: 1, duration: 120, useNativeDriver: true }),
      Animated.timing(blurFlash, { toValue: 0, duration: 250, useNativeDriver: true }),
    ]).start();

    try {
      await AsyncStorage.setItem('userToken', 'lumiiring-token');
      setIsAuthenticated(true);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  return (
    <LinearGradient colors={T.bg} style={s.screen}>
      <StatusBar barStyle="light-content" />
      <Blobs />

      {/* motion blur flash layer */}
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFillObject,
          {
            backgroundColor: T.coral,
            opacity: blurFlash.interpolate({
              inputRange: [0, 1],
              outputRange: [0, 0.18],
            }),
          },
        ]}
      />

      <KeyboardAvoidingView
        style={s.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>

          <Logo />

          {/* CARD */}
          <View style={s.card}>
            <Text style={s.cardTitle}>Welcome Back</Text>
            <Text style={s.cardSub}>Log in to access your safety dashboard</Text>

            <GlowInput icon="mail-outline" label="Email" placeholder="Enter your email" />
            <GlowInput icon="lock-closed-outline" label="Password" placeholder="Enter password" secure />

            <View style={{ marginTop: 12 }}>
              <GradientButton label="Log In" onPress={handleLogin} loading={loading} />
            </View>

            {/* heartbeat accent */}
            <LinearGradient
              colors={['transparent', T.teal, T.coral, 'transparent']}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={s.heartbeat}
            />
          </View>

          {/* FOOTER */}
          <View style={s.switchWrap}>
            <Text style={s.switchQ}>Don't have an account? </Text>
            <Pressable>
              <Text style={s.switchA}>Sign up</Text>
            </Pressable>
          </View>

        </ScrollView>
      </KeyboardAvoidingView>
    </LinearGradient>
  );
}

/* ───────────────────────── STYLES ───────────────────────── */
const s = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: 22,
    paddingTop: 80,
    paddingBottom: 44,
  },

  logoWrap: { alignItems: 'center', marginBottom: 40 },
  logoText: {
    fontFamily: 'PlayfairDisplay_700Bold',
    fontSize: 38,
    color: T.white,
  },
  logoAccent: { color: T.coral },
  logoDivider: { width: 160, height: 1.5, marginTop: 8 },

  card: {
    backgroundColor: T.card,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: T.cardBorder,
    padding: 24,
  },

  cardTitle: {
    fontFamily: 'PlayfairDisplay_700Bold',
    fontSize: 28,
    color: T.white,
  },

  cardSub: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    color: T.silver,
    marginBottom: 24,
  },

  fieldWrap: { marginBottom: 16 },
  fieldLabel: {
    fontFamily: 'Inter_500Medium',
    fontSize: 11,
    color: 'rgba(255,255,255,0.6)',
    marginBottom: 6,
    textTransform: 'uppercase',
  },

  fieldBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: T.inputBg,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
  },

  fieldIcon: { marginRight: 10 },

  fieldInput: {
    flex: 1,
    color: T.white,
    paddingVertical: 12,
  },

  btn: {
    borderRadius: 50,
    paddingVertical: 16,
    alignItems: 'center',
  },

  btnText: {
    color: T.white,
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
  },

  heartbeat: {
    height: 2,
    marginTop: 24,
  },

  switchWrap: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 18,
  },

  switchQ: {
    color: T.silver,
  },

  switchA: {
    color: T.coral,
    fontFamily: 'Inter_600SemiBold',
  },
});