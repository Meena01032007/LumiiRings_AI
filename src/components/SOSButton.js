import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Pressable, Animated, Vibration } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

export default function SOSButton({ onPress, style, disabled = false }) {
  // Heartbeat animation for core button
  const heartbeatAnim = useRef(new Animated.Value(1)).current;
  
  // Ripple animations for glow effect
  const ripple1 = useRef(new Animated.Value(0)).current;
  const ripple2 = useRef(new Animated.Value(0)).current;
  const ripple3 = useRef(new Animated.Value(0)).current;

  // Press interaction animation
  const pressScale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    // 1. Continuous Heartbeat Sequence (1 -> 1.15 -> 1 -> delay -> repeat)
    Animated.loop(
      Animated.sequence([
        Animated.timing(heartbeatAnim, { toValue: 1.15, duration: 250, useNativeDriver: true }),
        Animated.timing(heartbeatAnim, { toValue: 1, duration: 250, useNativeDriver: true }),
        Animated.timing(heartbeatAnim, { toValue: 1.15, duration: 250, useNativeDriver: true }),
        Animated.timing(heartbeatAnim, { toValue: 1, duration: 800, useNativeDriver: true }),
      ])
    ).start();

    // 2. Continuous Expanding Glow Ripples
    const createRippleAnim = (anim, delay) => {
      return Animated.loop(
        Animated.sequence([
          // Initial delay phase where ripple is invisible and reset
          Animated.timing(anim, { toValue: 0, duration: delay, useNativeDriver: true }),
          // Expansion phase
          Animated.timing(anim, { toValue: 1, duration: 2000, useNativeDriver: true }),
        ])
      );
    };

    // Staggered ripples for layered effect
    createRippleAnim(ripple1, 0).start();
    createRippleAnim(ripple2, 600).start();
    createRippleAnim(ripple3, 1200).start();
  }, []);

  const handlePressIn = () => {
    Animated.spring(pressScale, {
      toValue: 0.95, // Slight shrink on press
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(pressScale, {
      toValue: 1,
      friction: 4,
      tension: 40,
      useNativeDriver: true,
    }).start();
  };

  const handlePress = () => {
    if (disabled) return;
    Vibration.vibrate(300); // Strong haptic feedback on emergency trigger
    if (onPress) {
      onPress();
    }
  };

  // Reusable ripple ring component
  const RippleRing = ({ animValue }) => {
    return (
      <Animated.View
        style={[
          styles.ripple,
          {
            transform: [
              {
                scale: animValue.interpolate({
                  inputRange: [0, 1],
                  outputRange: [1, 2.5] // Expands outward
                })
              }
            ],
            opacity: animValue.interpolate({
              inputRange: [0, 0.2, 1],
              outputRange: [0, 0.6, 0] // Fades out as it expands
            })
          }
        ]}
      />
    );
  };

  return (
    <View style={[styles.container, style]}>
      {/* Background Expanding Glow Layers */}
      <RippleRing animValue={ripple1} />
      <RippleRing animValue={ripple2} />
      <RippleRing animValue={ripple3} />

      {/* Core Button Layer */}
      <Animated.View
        style={{
          transform: [
            { scale: heartbeatAnim },
            { scale: pressScale }
          ]
        }}
      >
        <Pressable
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
          onPress={handlePress}
          disabled={disabled}
          style={styles.buttonShadow}
        >
          <LinearGradient
            colors={['#FF3B30', '#FF0000']}
            start={{ x: 0.2, y: 0.2 }}
            end={{ x: 1, y: 1 }}
            style={styles.buttonCore}
          >
            <Text style={styles.text}>SOS</Text>
          </LinearGradient>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    justifyContent: 'center',
    alignItems: 'center',
    width: 120,
    height: 120,
  },
  ripple: {
    position: 'absolute',
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(255, 0, 0, 0.5)',
  },
  buttonShadow: {
    // Soft blur glow shadow
    shadowColor: '#FF0000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.7,
    shadowRadius: 15,
    elevation: 12,
    borderRadius: 40,
  },
  buttonCore: {
    width: 80,
    height: 80,
    borderRadius: 40,
    justifyContent: 'center',
    alignItems: 'center',
    // Premium soft glass border reflection
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.4)',
  },
  text: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: 1.5,
    textShadowColor: 'rgba(0, 0, 0, 0.4)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  }
});
