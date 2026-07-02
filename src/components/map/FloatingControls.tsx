import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { MaterialIcons, FontAwesome5 } from '@expo/vector-icons';
import Animated, { FadeInRight, FadeOutRight } from 'react-native-reanimated';

interface FloatingControlsProps {
  onZoomIn: () => void;
  onZoomOut: () => void;
  onLocateUser: () => void;
  onToggleThemeSelector: () => void;
  isFollowingUser: boolean;
}

export default function FloatingControls({
  onZoomIn,
  onZoomOut,
  onLocateUser,
  onToggleThemeSelector,
  isFollowingUser,
}: FloatingControlsProps) {
  return (
    <Animated.View 
      entering={FadeInRight} 
      exiting={FadeOutRight} 
      style={styles.container}
    >
      <View style={styles.buttonGroup}>
        <TouchableOpacity style={[styles.button, styles.borderBottom]} onPress={onToggleThemeSelector}>
          <MaterialIcons name="layers" size={24} color="#333" />
        </TouchableOpacity>
      </View>

      <View style={styles.buttonGroup}>
        <TouchableOpacity style={[styles.button, styles.borderBottom]} onPress={onLocateUser}>
          <MaterialIcons 
            name={isFollowingUser ? "my-location" : "location-searching"} 
            size={24} 
            color={isFollowingUser ? "#4285F4" : "#666"} 
          />
        </TouchableOpacity>
      </View>


    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    right: 16,
    bottom: '25%',
    alignItems: 'center',
    gap: 16,
  },
  buttonGroup: {
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 4,
    overflow: 'hidden',
  },
  button: {
    width: 44,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  borderBottom: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#e0e0e0',
  },
});
