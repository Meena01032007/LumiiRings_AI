import React, { useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Animated,
  Platform,
} from 'react-native';

const RippleButton = ({
  title,
  onPress,
  style,
  textStyle,
  children,
  rippleColor = 'rgba(255, 255, 255, 0.4)',
  primaryColor = '#2F6BFF',
  glowColor = '#2F6BFF',
}) => {
  const [ripples, setRipples] = useState([]);
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const glowAnim = useRef(new Animated.Value(0)).current;

  const handlePressIn = (event) => {
    // 1. Scale down the button and show glow
    Animated.parallel([
      Animated.spring(scaleAnim, {
        toValue: 0.96,
        useNativeDriver: true,
      }),
      Animated.timing(glowAnim, {
        toValue: 1,
        duration: 150,
        useNativeDriver: true,
      }),
    ]).start();

    // 2. Add new ripple
    const { locationX, locationY } = event.nativeEvent;
    
    // We create the ripple animations here
    const scale = new Animated.Value(0);
    const opacity = new Animated.Value(1);

    const newRipple = {
      id: Date.now(),
      x: locationX,
      y: locationY,
      scale,
      opacity,
    };

    setRipples((prev) => [...prev, newRipple]);

    // Start ripple animation
    Animated.parallel([
      Animated.timing(scale, {
        toValue: 1,
        duration: 450,
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 0,
        duration: 450,
        useNativeDriver: true,
      }),
    ]).start(() => {
      // Remove ripple after animation
      setRipples((prev) => prev.filter((r) => r.id !== newRipple.id));
    });
  };

  const handlePressOut = () => {
    // Return button to normal scale and hide extra glow
    Animated.parallel([
      Animated.spring(scaleAnim, {
        toValue: 1,
        useNativeDriver: true,
      }),
      Animated.timing(glowAnim, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start();
  };

  return (
    <View style={styles.outerContainer}>
      {/* Animated Glow Layer behind the button */}
      <Animated.View
        style={[
          styles.glowLayer,
          {
            backgroundColor: glowColor,
            opacity: glowAnim.interpolate({
              inputRange: [0, 1],
              outputRange: [0.15, 0.45], // Idle subtle glow to intense glow
            }),
            transform: [
              { scale: scaleAnim }, // Follows button scale
            ],
          },
        ]}
      />

      <Animated.View style={[{ transform: [{ scale: scaleAnim }], width: '100%' }, style]}>
        <Pressable
          onPress={onPress}
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
          style={[styles.button, { backgroundColor: primaryColor }]}
        >
          {/* RIPPLE CONTAINER */}
          <View style={styles.rippleContainer}>
            {ripples.map((ripple) => (
              <Animated.View
                key={ripple.id}
                style={[
                  styles.ripple,
                  {
                    backgroundColor: rippleColor,
                    left: ripple.x - 100, // Center the 200x200 ripple
                    top: ripple.y - 100,
                    opacity: ripple.opacity,
                    transform: [
                      {
                        scale: ripple.scale.interpolate({
                          inputRange: [0, 1],
                          outputRange: [0, 3], // Expand outward significantly
                        }),
                      },
                    ],
                  },
                ]}
              />
            ))}
          </View>

          {/* CONTENT */}
          <View style={styles.contentContainer}>
            {children ? (
              children
            ) : (
              <Text style={[styles.title, textStyle]}>{title}</Text>
            )}
          </View>
        </Pressable>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  outerContainer: {
    // Just a wrapper to hold the glow behind without clipping
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  glowLayer: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 16,
    // iOS Shadow for Glow
    shadowColor: '#2F6BFF',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 1,
    shadowRadius: 15,
    // Android Elevation
    elevation: 8,
  },
  button: {
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 24,
    width: '100%',
    overflow: 'hidden', // Essential for clipping ripples
    position: 'relative',
  },
  rippleContainer: {
    ...StyleSheet.absoluteFillObject,
    overflow: 'hidden',
    borderRadius: 16,
    pointerEvents: 'none', // Don't block touches
    zIndex: 1,
  },
  ripple: {
    position: 'absolute',
    width: 200,
    height: 200,
    borderRadius: 100,
  },
  contentContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10, // Stay above ripples
  },
  title: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});

export default RippleButton;
