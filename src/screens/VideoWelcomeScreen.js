import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, TouchableOpacity, Text, Dimensions } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import { BlurView } from 'expo-blur';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { MaterialIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';

const { width, height } = Dimensions.get('window');

// Path to the video asset
const videoAsset = require('../../assets/animation-video.mp4');

export default function VideoWelcomeScreen({ onComplete }) {
  // We use two players so we can control them independently if needed, 
  // but they both load the exact same asset.
  const backgroundPlayer = useVideoPlayer(videoAsset, player => {
    player.loop = true;
    player.muted = true; // Background must be muted
    player.play();
  });

  const mainPlayer = useVideoPlayer(videoAsset, player => {
    player.loop = false; // Main video shouldn't loop if we want to auto-continue
    player.play();
  });

  // Listen to the main player to automatically complete when finished
  useEffect(() => {
    const subscription = mainPlayer.addListener('playToEnd', () => {
      onComplete();
    });
    return () => {
      subscription.remove();
    };
  }, [mainPlayer, onComplete]);

  return (
    <View style={styles.container}>
      {/* 1. Background Video (Zoomed in & Muted) */}
      <VideoView 
        style={styles.backgroundVideo} 
        player={backgroundPlayer} 
        allowsFullscreen={false} 
        allowsPictureInPicture={false}
        contentFit="cover" // This makes it fill the screen
        nativeControls={false}
      />
      
      {/* 2. Heavy Blur Overlay */}
      <BlurView intensity={100} style={StyleSheet.absoluteFill} tint="dark" />
      <BlurView intensity={100} style={StyleSheet.absoluteFill} tint="dark" />

      {/* 3. Main Foreground Video */}
      <View style={styles.mainVideoContainer}>
        <VideoView 
          style={styles.mainVideo} 
          player={mainPlayer} 
          allowsFullscreen={false}
          allowsPictureInPicture={false}
          contentFit="contain" // Keeps original landscape aspect ratio
          nativeControls={false}
        />
      </View>

      {/* Skip Button */}
      <SafeAreaView style={styles.skipContainer} edges={['top']}>
        <Animated.View entering={FadeIn.delay(2000)} exiting={FadeOut}>
          <TouchableOpacity style={styles.skipButton} onPress={onComplete}>
            <Text style={styles.skipText}>Skip</Text>
            <MaterialIcons name="chevron-right" size={24} color="#fff" />
          </TouchableOpacity>
        </Animated.View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000', // Base fallback
  },
  backgroundVideo: {
    ...StyleSheet.absoluteFillObject,
  },
  mainVideoContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  mainVideo: {
    width: width,
    height: width * (9 / 16), // Assuming 16:9 aspect ratio
  },
  skipContainer: {
    position: 'absolute',
    top: 20,
    right: 20,
    zIndex: 10,
  },
  skipButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  skipText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
});
