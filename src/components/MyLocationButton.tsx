import React, { useRef } from 'react';
import {
  Pressable,
  StyleSheet,
  ActivityIndicator,
  Animated,
  Platform,
  ViewStyle,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

export interface MyLocationButtonProps {
  onPress: () => void;
  isLoading?: boolean;
  isTracking?: boolean;
  style?: ViewStyle;
}

export const MyLocationButton: React.FC<MyLocationButtonProps> = ({
  onPress,
  isLoading = false,
  isTracking = false,
  style,
}) => {
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const handlePress = () => {
    if (isLoading) return;

    // Scale animation: 1.0 -> 0.9 -> 1.0 in 150ms total
    Animated.sequence([
      Animated.timing(scaleAnim, {
        toValue: 0.9,
        duration: 75,
        useNativeDriver: true,
      }),
      Animated.timing(scaleAnim, {
        toValue: 1.0,
        duration: 75,
        useNativeDriver: true,
      }),
    ]).start();

    onPress();
  };

  return (
    <Animated.View
      style={[
        styles.container,
        style,
        { transform: [{ scale: scaleAnim }] },
      ]}
    >
      <Pressable
        onPress={handlePress}
        disabled={isLoading}
        style={({ pressed }) => [
          styles.button,
          pressed && !isLoading && styles.pressed,
        ]}
        accessibilityLabel="My Location"
        accessibilityHint="Centers the map on your current location"
        accessibilityRole="button"
      >
        {isLoading ? (
          <ActivityIndicator size="small" color="#4285F4" />
        ) : (
          <MaterialCommunityIcons
            name={isTracking ? 'crosshairs-gps' : 'crosshairs'}
            size={24}
            color="#4285F4"
          />
        )}
      </Pressable>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    right: 20,
    bottom: 120,
    width: 56,
    height: 56,
    zIndex: 100,
    // iOS shadow
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    // Android elevation
    elevation: 6,
  },
  button: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  pressed: {
    backgroundColor: '#F8FAFC',
  },
});

export default MyLocationButton;
