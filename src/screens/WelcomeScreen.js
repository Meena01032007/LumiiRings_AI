/**
 * LumiiRing WelcomeScreen.js
 * Premium, full-screen cinematic Welcome Screen appearing before Authentication.
 * Features an ultra-smooth 4-stage diagonal gradient background, volumetric ambient lighting,
 * subtle futuristic skyline silhouette, floating particles, centered hero animation video,
 * and Apple/Google Pixel-inspired glassmorphism UI.
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  Dimensions,
  Animated,
  Easing,
  StatusBar,
  Platform,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

// Path to the hero onboarding animation video
const VIDEO_ASSET = require('../../assets/animation-video.mp4');

// Generate deterministic particle data for delicate floating dust / stars
const PARTICLE_COUNT = 16;
const PARTICLES = Array.from({ length: PARTICLE_COUNT }).map((_, i) => ({
  id: i,
  size: (i % 3) + 2,
  left: (i * 23 + 11) % 92, // Percentage 0-92%
  top: (i * 37 + 7) % 75,   // Percentage 0-75%
  delay: (i % 4) * 800,
  duration: 3500 + (i % 3) * 1200,
}));

export default function WelcomeScreen({ navigation }) {
  const [isVideoEnded, setIsVideoEnded] = useState(false);

  // Animations using React Native Animated for ultra-smooth 60 FPS transitions
  const screenOpacity = useRef(new Animated.Value(1)).current;
  const buttonOpacity = useRef(new Animated.Value(0)).current;
  const buttonTranslateY = useRef(new Animated.Value(32)).current;
  const buttonScale = useRef(new Animated.Value(0.88)).current;
  const pressScale = useRef(new Animated.Value(1)).current;
  
  // Ambient breathing glow animations
  const glowAnim = useRef(new Animated.Value(0)).current;
  const particleAnim = useRef(new Animated.Value(0)).current;

  // Initialize Hero Video Player
  const heroPlayer = useVideoPlayer(VIDEO_ASSET, (player) => {
    player.loop = false;
    player.muted = false;
    player.play();
  });

  // Start background subtle atmospheric animations on mount
  useEffect(() => {
    // Continuous ambient breathing glow
    Animated.loop(
      Animated.sequence([
        Animated.timing(glowAnim, {
          toValue: 1,
          duration: 4500,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(glowAnim, {
          toValue: 0,
          duration: 4500,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    ).start();

    // Continuous subtle particle shimmer
    Animated.loop(
      Animated.sequence([
        Animated.timing(particleAnim, {
          toValue: 1,
          duration: 3000,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(particleAnim, {
          toValue: 0,
          duration: 3000,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    ).start();
  }, [glowAnim, particleAnim]);

  // Listen for video completion
  useEffect(() => {
    if (!heroPlayer) return;

    const subscription = heroPlayer.addListener('playToEnd', () => {
      triggerButtonReveal();
    });

    return () => {
      subscription.remove();
    };
  }, [heroPlayer]);

  // Reveal Next button smoothly when video finishes
  const triggerButtonReveal = () => {
    if (isVideoEnded) return;
    setIsVideoEnded(true);

    Animated.parallel([
      Animated.timing(buttonOpacity, {
        toValue: 1,
        duration: 500,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(buttonTranslateY, {
        toValue: 0,
        duration: 500,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(buttonScale, {
        toValue: 1,
        duration: 550,
        easing: Easing.out(Easing.back(1.4)),
        useNativeDriver: true,
      }),
    ]).start();
  };

  // Handle Next Button Tap
  const handleNextPress = () => {
    if (!isVideoEnded) return;

    // Play subtle button ripple/scale feedback
    Animated.sequence([
      Animated.timing(pressScale, {
        toValue: 0.94,
        duration: 120,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(pressScale, {
        toValue: 1.02,
        duration: 140,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    ]).start();

    // Fade out Welcome Screen and transition gracefully to Authentication
    Animated.timing(screenOpacity, {
      toValue: 0,
      duration: 400,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: true,
    }).start(() => {
      navigation.replace('Auth');
    });
  };

  // Interpolations for background ambient glow
  const topGlowScale = glowAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.15],
  });
  const bottomGlowOpacity = glowAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.18, 0.32],
  });
  const sparkleOpacity = particleAnim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0.15, 0.45, 0.15],
  });

  return (
    <Animated.View style={[styles.mainContainer, { opacity: screenOpacity }]}>
      <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />

      {/* ────────────────── LAYER 1: PREMIUM BACKGROUND ────────────────── */}
      <LinearGradient
        colors={['#223B63', '#344E7E', '#4F4A7D', '#6F6397']}
        locations={[0.0, 0.35, 0.65, 1.0]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFillObject}
      />

      {/* Volumetric Ambient Lighting / Soft Bokeh Orbs */}
      <Animated.View
        style={[
          styles.bokehOrbTopLeft,
          { transform: [{ scale: topGlowScale }] },
        ]}
      />
      <Animated.View
        style={[
          styles.bokehOrbBottomRight,
          { opacity: bottomGlowOpacity },
        ]}
      />

      {/* Delicate Floating Dust & Sparkles */}
      <View style={StyleSheet.absoluteFillObject} pointerEvents="none">
        {PARTICLES.map((item) => (
          <Animated.View
            key={item.id}
            style={[
              styles.particle,
              {
                width: item.size,
                height: item.size,
                borderRadius: item.size / 2,
                left: `${item.left}%`,
                top: `${item.top}%`,
                opacity: sparkleOpacity,
              },
            ]}
          />
        ))}
      </View>

      {/* Subtle Distant Futuristic Skyline Silhouette at Bottom */}
      <View style={styles.skylineContainer} pointerEvents="none">
        <View style={styles.skylineLayer}>
          <View style={[styles.buildingSpire, { left: '8%', width: 22, height: 85 }]} />
          <View style={[styles.buildingSpire, { left: '16%', width: 34, height: 110 }]} />
          <View style={[styles.buildingSpire, { left: '26%', width: 18, height: 135 }]} />
          <View style={[styles.buildingSpire, { left: '33%', width: 42, height: 95 }]} />
          <View style={[styles.buildingSpire, { left: '46%', width: 28, height: 145 }]} />
          <View style={[styles.buildingSpire, { left: '56%', width: 38, height: 120 }]} />
          <View style={[styles.buildingSpire, { left: '68%', width: 24, height: 130 }]} />
          <View style={[styles.buildingSpire, { left: '77%', width: 45, height: 90 }]} />
          <View style={[styles.buildingSpire, { left: '89%', width: 30, height: 105 }]} />
        </View>
        {/* Soft atmospheric fog gradient over skyline */}
        <LinearGradient
          colors={['rgba(79, 74, 125, 0.0)', '#6F6397']}
          locations={[0.0, 0.9]}
          style={StyleSheet.absoluteFillObject}
        />
      </View>

      {/* Soft Vignette framing the edges */}
      <View style={styles.vignetteOverlay} pointerEvents="none" />

      {/* ────────────────── LAYER 2: HERO ONBOARDING VIDEO ────────────────── */}
      <SafeAreaView style={styles.contentContainer} edges={['top', 'bottom']}>
        <View style={styles.heroSection}>
          {/* Soft Blue-Purple Luminous Glow Behind Video */}
          <View style={styles.videoGlowBackdrop} />

          <View style={styles.videoWrapper}>
            <VideoView
              style={styles.heroVideo}
              player={heroPlayer}
              allowsFullscreen={false}
              allowsPictureInPicture={false}
              contentFit="contain"
              nativeControls={false}
            />
          </View>
        </View>

        {/* ────────────────── LAYER 3: WELCOME UI & NEXT BUTTON ────────────────── */}
        <View style={styles.uiSection}>
          {/* Header Branding */}
          <View style={styles.textContainer}>
            <Text style={styles.appTitle}>
              Lumii<Text style={styles.appTitleAccent}>Ring</Text>
            </Text>
            <Text style={styles.appSubtitle}>
              Intelligent AI Protection & Safety Network
            </Text>
          </View>

          {/* Next Button — Revealed ONLY after Video Ends */}
          <View style={styles.buttonContainer}>
            <Animated.View
              style={[
                styles.animatedButtonWrapper,
                {
                  opacity: buttonOpacity,
                  transform: [
                    { translateY: buttonTranslateY },
                    { scale: Animated.multiply(buttonScale, pressScale) },
                  ],
                },
              ]}
              pointerEvents={isVideoEnded ? 'auto' : 'none'}
            >
              <TouchableOpacity
                activeOpacity={0.88}
                onPress={handleNextPress}
                disabled={!isVideoEnded}
                style={styles.touchableArea}
              >
                <LinearGradient
                  colors={['#4F8FFF', '#6A5ACD', '#9E68FF']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.nextButtonGradient}
                >
                  <View style={styles.glassHighlight} />
                  <Text style={styles.nextButtonText}>Next</Text>
                  <Ionicons name="arrow-forward" size={20} color="#FFFFFF" style={styles.arrowIcon} />
                </LinearGradient>
              </TouchableOpacity>
            </Animated.View>
          </View>
        </View>
      </SafeAreaView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  mainContainer: {
    flex: 1,
    backgroundColor: '#223B63',
  },

  /* Layer 1 Styles: Background Glows & Effects */
  bokehOrbTopLeft: {
    position: 'absolute',
    top: -80,
    left: -60,
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: '#4A90E2',
    opacity: 0.18,
  },
  bokehOrbBottomRight: {
    position: 'absolute',
    bottom: 40,
    right: -70,
    width: 320,
    height: 320,
    borderRadius: 160,
    backgroundColor: '#9E68FF',
  },
  particle: {
    position: 'absolute',
    backgroundColor: '#FFFFFF',
    shadowColor: '#FFFFFF',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 4,
  },
  skylineContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 170,
    overflow: 'hidden',
  },
  skylineLayer: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0.08,
  },
  buildingSpire: {
    position: 'absolute',
    bottom: 0,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
  },
  vignetteOverlay: {
    ...StyleSheet.absoluteFillObject,
    borderWidth: 16,
    borderColor: 'rgba(15, 23, 42, 0.18)',
  },

  /* Layer 2 Styles: Video & Glow */
  contentContainer: {
    flex: 1,
    justifyContent: 'space-between',
  },
  heroSection: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingBottom: 20,
  },
  videoGlowBackdrop: {
    position: 'absolute',
    width: SCREEN_WIDTH * 0.75 + 30,
    height: (SCREEN_WIDTH * 0.75 * 1.3) + 30,
    borderRadius: 40,
    backgroundColor: '#6A5ACD',
    opacity: 0.22,
    shadowColor: '#8C7AFF',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.5,
    shadowRadius: 30,
    elevation: 8,
  },
  videoWrapper: {
    width: SCREEN_WIDTH * 0.75,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroVideo: {
    width: SCREEN_WIDTH * 0.75,
    height: SCREEN_WIDTH * 0.75 * (16 / 9) * 0.85,
  },

  /* Layer 3 Styles: UI & Button */
  uiSection: {
    paddingHorizontal: 28,
    paddingBottom: Platform.OS === 'ios' ? 16 : 28,
  },
  textContainer: {
    alignItems: 'center',
    marginBottom: 32,
  },
  appTitle: {
    fontSize: 38,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.5,
    fontFamily: Platform.OS === 'ios' ? 'System' : 'sans-serif-medium',
    textShadowColor: 'rgba(0, 0, 0, 0.35)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 6,
  },
  appTitleAccent: {
    color: '#80B3FF',
  },
  appSubtitle: {
    fontSize: 14,
    color: 'rgba(235, 240, 255, 0.82)',
    textAlign: 'center',
    marginTop: 6,
    letterSpacing: 0.3,
    lineHeight: 20,
  },
  buttonContainer: {
    height: 64,
    justifyContent: 'center',
    alignItems: 'center',
  },
  animatedButtonWrapper: {
    width: '100%',
    maxWidth: 290,
  },
  touchableArea: {
    borderRadius: 50,
    shadowColor: '#6A5ACD',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.45,
    shadowRadius: 16,
    elevation: 10,
  },
  nextButtonGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    paddingHorizontal: 36,
    borderRadius: 50,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    overflow: 'hidden',
  },
  glassHighlight: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '50%',
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
  },
  nextButtonText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '600',
    letterSpacing: 0.6,
  },
  arrowIcon: {
    marginLeft: 10,
    textShadowColor: 'rgba(255, 255, 255, 0.6)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 6,
  },
});
