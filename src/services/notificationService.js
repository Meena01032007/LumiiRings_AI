import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { AppState, Platform } from 'react-native';
import { supabase } from '../lib/supabase';

// Global flag to prevent concurrent calls during app mount or re-renders
let isRegistering = false;

// Memory cache to avoid repeated API calls during the session
let cachedToken = null;

export async function registerPushToken(profileId, retryCount = 0) {
  // Prevent multiple simultaneous token requests
  if (isRegistering) {
    console.log("Token registration already in progress, skipping...");
    return null;
  }
  
  if (cachedToken) {
    console.log("Token already cached, skipping registration.");
    return cachedToken;
  }

  // Ensure the app is fully loaded and in the foreground
  if (AppState.currentState !== 'active') {
    console.log("App is not active, skipping token registration.");
    return null;
  }

  // Must be a physical device for push tokens to work reliably
  if (!Device.isDevice) {
    console.warn("Physical device required for Push Notifications. Token generation skipped.");
    return null;
  }

  try {
    isRegistering = true;

    // 1. Check existing permission status
    console.log("Checking notification permissions...");
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
      console.log("Permission not granted yet, requesting...");
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      console.warn("Notification permission denied by user. Cannot generate token.");
      isRegistering = false;
      return null;
    }

    console.log("Notification permission granted. Setting up channel...");

    // Important for Android: set up notification channels
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'default',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#FF231F7C',
      });
    }

    console.log("Fetching token from Expo servers...");
    
    // 2. Get token (Requires internet connection, can fail if network drops or is canceled)
    const tokenData = await Notifications.getExpoPushTokenAsync({
      projectId: 'db302801-409f-4b32-82e4-9f21c40e2790' // The projectId from your app.json/app.config.js
    });

    const token = tokenData?.data;
    
    if (!token) {
      throw new Error("Received empty token from Expo");
    }

    console.log("🔥 GENERATED TOKEN:", token);
    cachedToken = token;

    // 3. Save to Supabase
    if (profileId) {
      console.log("Saving token to Supabase for profile ID:", profileId);
      const { error } = await supabase
        .from('profiles')
        .update({ expo_push_token: token })
        .eq('id', profileId);

      if (error) {
        console.error("DB UPDATE ERROR:", error);
      } else {
        console.log("✅ TOKEN SAVED TO SUPABASE SUCCESSFULLY");
      }
    }

    isRegistering = false;
    return token;

  } catch (err) {
    isRegistering = false;
    console.error("TOKEN ERROR:", err.message || err);
    
    // Handle the specific "fetch failed / request canceled" error by retrying
    if (retryCount < 3) {
      console.log(`Network or fetch issue detected. Retrying token generation in 3 seconds... (Attempt ${retryCount + 1}/3)`);
      await new Promise(resolve => setTimeout(resolve, 3000));
      // Try again
      return registerPushToken(profileId, retryCount + 1);
    } else {
      console.error("Max retries reached. Could not generate push token.");
      return null;
    }
  }
}