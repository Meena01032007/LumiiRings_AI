import React, { useRef, useState } from 'react';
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

// ─── Tokens ───────────────────────────────────────────────────────────────────
const T = {
  bg: ['#090720', '#16104A', '#271060', '#1A0A3A'],
  card: 'rgba(255,255,255,0.065)',
  cardBorder: 'rgba(255,255,255,0.13)',
  inputBg: 'rgba(255,255,255,0.07)',
  inputBorder: 'rgba(255,255,255,0.15)',
  teal: '#2DD4BF',
  coral: '#FF6B6B',
  purple: '#9B72CF',
  white: '#FFFFFF',
  silver: 'rgba(255,255,255,0.55)',
  dim: 'rgba(255,255,255,0.32)',
  btnA: '#4F2A9A',
  btnB: '#1A1060',
};

// ─── Decorative background blobs ──────────────────────────────────────────────
const Blobs = () => (
  <View style={StyleSheet.absoluteFillObject} pointerEvents="none">
    <View style={[blob, { top: -90, right: -90, width: 280, height: 280, backgroundColor: 'rgba(157,99,255,0.10)' }]} />
    <View style={[blob, { top: 200, left: -100, width: 240, height: 240, backgroundColor: 'rgba(45,212,191,0.07)' }]} />
    <View style={[blob, { bottom: -60, right: -60, width: 220, height: 220, backgroundColor: 'rgba(255,107,107,0.07)' }]} />
    {/* Thin neon rings */}
    <View style={[ring, { top: 120, right: 28, width: 64, height: 64, borderColor: 'rgba(45,212,191,0.22)' }]} />
    <View style={[ring, { bottom: 180, left: 24, width: 44, height: 44, borderColor: 'rgba(255,107,107,0.20)' }]} />
  </View>
);
const blob = { position: 'absolute', borderRadius: 999 };
const ring = { position: 'absolute', borderRadius: 999, borderWidth: 1.5 };

// ─── Brand Logo ───────────────────────────────────────────────────────────────
const Logo = () => (
  <View style={s.logoWrap}>
    <Text style={s.logoText}>
      Lumii<Text style={s.logoAccent}>Ring</Text>
    </Text>
    <LinearGradient
      colors={['transparent', T.teal, T.coral, 'transparent']}
      start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }}
      style={s.logoDivider}
    />
    <Text style={s.logoTagline}>YOUR SAFETY · OUR PRIORITY</Text>
  </View>
);

// ─── Glowing Input ────────────────────────────────────────────────────────────
const GlowInput = ({ icon, label, placeholder, secure, helper, glowColor = T.teal }) => {
  const [focused, setFocused] = useState(false);
  const prog = useRef(new Animated.Value(0)).current;

  const focus = () => {
    setFocused(true);
    Animated.timing(prog, { toValue: 1, duration: 250, useNativeDriver: false }).start();
  };
  const blur = () => {
    setFocused(false);
    Animated.timing(prog, { toValue: 0, duration: 250, useNativeDriver: false }).start();
  };

  const borderColor = prog.interpolate({ inputRange: [0, 1], outputRange: [T.inputBorder, glowColor] });
  const iconColor = focused ? glowColor : T.dim;

  return (
    <View style={s.fieldWrap}>
      <Text style={s.fieldLabel}>{label}</Text>
      <Animated.View style={[s.fieldBox, { borderColor }]}>
        <Ionicons name={icon} size={16} color={iconColor} style={s.fieldIcon} />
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
      {helper ? <Text style={s.fieldHelper}>{helper}</Text> : null}
    </View>
  );
};

// ─── Primary Gradient Button ──────────────────────────────────────────────────
const GradientButton = ({ label, onPress, loading }) => {
  const scale = useRef(new Animated.Value(1)).current;
  const press = () => Animated.sequence([
    Animated.timing(scale, { toValue: 0.96, duration: 80, useNativeDriver: true }),
    Animated.timing(scale, { toValue: 1, duration: 120, useNativeDriver: true }),
  ]).start();

  return (
    <Pressable onPress={() => { press(); onPress?.(); }} disabled={loading}>
      <Animated.View style={{ transform: [{ scale }] }}>
        <LinearGradient colors={[T.btnA, T.btnB]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.btn}>
          {loading
            ? <ActivityIndicator color={T.white} />
            : <Text style={s.btnText}>{label}</Text>}
        </LinearGradient>
      </Animated.View>
    </Pressable>
  );
};

// ─── Footer Toggle Link ───────────────────────────────────────────────────────
const SwitchLink = ({ question, action, onPress }) => (
  <View style={s.switchWrap}>
    <Text style={s.switchQ}>{question} </Text>
    <Pressable onPress={onPress}>
      <Text style={s.switchA}>{action}</Text>
    </Pressable>
  </View>
);

// ─── Heartbeat accent ────────────────────────────────────────────────────────
const HeartbeatAccent = () => (
  <LinearGradient
    colors={['transparent', T.coral, '#FFB3B3', T.teal, 'transparent']}
    start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }}
    style={s.heartbeat}
  />
);

// ─────────────────────────────────────────────────────────────────────────────
export default function SignUpScreen({ navigation }) {
  const { setIsAuthenticated } = useAuth();
  const [loading, setLoading] = useState(false);

  const handleSignup = async () => {
    setLoading(true);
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
      <KeyboardAvoidingView style={s.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>

          <Logo />

          <View style={s.card}>
            <Text style={s.cardTitle}>Create Account</Text>
            <Text style={s.cardSub}>Sign up to continue with LumiiRing</Text>

            <GlowInput icon="person-outline" label="Username" placeholder="Choose a username" glowColor={T.teal} />
            <GlowInput icon="mail-outline" label="Email" placeholder="Enter your email" glowColor={T.teal} />
            <GlowInput icon="call-outline" label="Phone Number" placeholder="+91 00000 00000" glowColor={T.purple} />
            <GlowInput
              icon="paper-plane-outline"
              label="Telegram Chat ID"
              placeholder="e.g. 123456789"
              glowColor={T.teal}
              helper="Open @userinfobot on Telegram, send /start to get your Chat ID."
            />
            <GlowInput icon="lock-closed-outline" label="Password" placeholder="Create a strong password" secure glowColor={T.coral} />

            <View style={s.btnWrap}>
              <GradientButton label="Sign Up" onPress={handleSignup} loading={loading} />
            </View>

            <HeartbeatAccent />
          </View>

          <SwitchLink
            question="Already a user?"
            action="Log in"
            onPress={() => navigation.navigate('Login')}
          />

        </ScrollView>
      </KeyboardAvoidingView>
    </LinearGradient>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  scroll: { flexGrow: 1, paddingHorizontal: 22, paddingTop: 68, paddingBottom: 44 },

  logoWrap: { alignItems: 'center', marginBottom: 32 },
  logoText: {
    fontFamily: 'PlayfairDisplay_700Bold',
    fontSize: 42,
    color: T.white,
    letterSpacing: 1,
  },
  logoAccent: { color: T.coral },
  logoDivider: { width: 180, height: 1.5, marginVertical: 8 },
  logoTagline: {
    fontFamily: 'Inter_500Medium',
    fontSize: 10,
    color: T.silver,
    letterSpacing: 3,
  },

  card: {
    backgroundColor: T.card,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: T.cardBorder,
    padding: 24,
    shadowColor: T.purple,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.18,
    shadowRadius: 28,
    elevation: 10,
    marginBottom: 28,
  },
  cardTitle: {
    fontFamily: 'PlayfairDisplay_700Bold',
    fontSize: 26,
    color: T.white,
    marginBottom: 6,
  },
  cardSub: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    color: T.silver,
    marginBottom: 24,
    lineHeight: 18,
  },

  fieldWrap: { marginBottom: 14 },
  fieldLabel: {
    fontFamily: 'Inter_500Medium',
    fontSize: 11.5,
    color: 'rgba(255,255,255,0.6)',
    marginBottom: 6,
    letterSpacing: 0.4,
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
    fontFamily: 'Inter_400Regular',
    fontSize: 15,
    color: T.white,
    paddingVertical: 13,
  },
  fieldHelper: {
    fontFamily: 'Inter_400Regular',
    fontSize: 10.5,
    color: 'rgba(255,255,255,0.35)',
    marginTop: 5,
    lineHeight: 15,
  },

  btnWrap: { marginTop: 10 },
  btn: {
    borderRadius: 50,
    paddingVertical: 16,
    alignItems: 'center',
    shadowColor: T.btnA,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.45,
    shadowRadius: 14,
    elevation: 8,
  },
  btnText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 16,
    color: T.white,
    letterSpacing: 0.4,
  },

  heartbeat: { height: 2, marginTop: 24, marginHorizontal: -24 },

  switchWrap: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
  switchQ: { fontFamily: 'Inter_400Regular', fontSize: 14, color: T.silver },
  switchA: { fontFamily: 'Inter_600SemiBold', fontSize: 14, color: T.coral },
});
