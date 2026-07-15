import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { AppState, Platform } from 'react-native';
import Constants from 'expo-constants';
import { supabase } from '../lib/supabase';

// Global flag to prevent concurrent calls during app mount or re-renders
let isRegistering = false;
let activeRegisterPromise = null;

// Memory cache to avoid repeated API calls during the session
let cachedToken = null;
let cachedProfileId = null;
let tokenListenerSubscription = null;

/**
 * Updates `profiles.expo_push_token` in Supabase with exponential backoff retries
 * to prevent race conditions during user signup or delayed profile creation.
 */
async function updateProfileToken(profileId, token, attempt = 1) {
  if (!profileId || !token) {
    console.warn(`[NotificationService] updateProfileToken skipped: missing profileId (${profileId}) or token (${token ? 'present' : 'null'})`);
    return false;
  }

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const currentAuthUserId = sessionData?.session?.user?.id || null;

    console.log('\n----------------------------------------------------------');
    console.log(`[NotificationService] SUPABASE PROFILE TOKEN UPDATE (Attempt ${attempt}/5)`);
    console.log('----------------------------------------------------------');
    console.log(`• Target Profile ID          : ${profileId}`);
    console.log(`• Current Authenticated User : ${currentAuthUserId || 'NONE (Unauthenticated / Anon Session)'}`);
    console.log(`• Token to Write             : ${token}`);
    console.log(`• Profile Lookup Request     : SELECT id, expo_push_token FROM profiles WHERE id = '${profileId}'`);

    const { data: existingProfile, error: checkError } = await supabase
      .from('profiles')
      .select('id, expo_push_token')
      .eq('id', profileId)
      .maybeSingle();

    if (checkError) {
      console.error(`• Profile Lookup Error       : Code=${checkError.code}, Message=${checkError.message}`);
    } else {
      console.log(`• Profile Lookup Result      : ${existingProfile ? `Found Profile ID = '${existingProfile.id}' (Existing token: '${existingProfile.expo_push_token || 'none'}')` : 'Profile NOT found yet in table'}`);
    }

    if (!existingProfile) {
      if (attempt < 5) {
        const waitMs = attempt * 2000;
        console.warn(`• Diagnostic Note            : Profile '${profileId}' does not exist yet (race condition after signup). Retrying in ${waitMs}ms...`);
        console.log('----------------------------------------------------------\n');
        await new Promise(resolve => setTimeout(resolve, waitMs));
        return updateProfileToken(profileId, token, attempt + 1);
      } else {
        console.error(`• Final Error                : Profile '${profileId}' still not found after 5 retry attempts. Cannot write push token.`);
        console.log('----------------------------------------------------------\n');
        return false;
      }
    }

    if (existingProfile.expo_push_token === token) {
      console.log(`• Verification Note          : ✅ profiles.expo_push_token is already up to date matching '${token}'. No DB write needed.`);
      console.log('----------------------------------------------------------\n');
      return true;
    }

    console.log(`• Supabase Update Request    : PATCH profiles SET expo_push_token = '${token}' WHERE id = '${profileId}'`);
    const { data: updatedRows, error: updateError, status, statusText } = await supabase
      .from('profiles')
      .update({ expo_push_token: token })
      .eq('id', profileId)
      .select('id, expo_push_token');

    console.log(`• Supabase Update Response   : HTTP Status ${status || 'N/A'} (${statusText || ''}), Updated Rows Count = ${updatedRows ? updatedRows.length : 0}`);

    if (updateError) {
      console.error(`• Supabase Update Error      : Code=${updateError.code}, Message=${updateError.message}, Details=${JSON.stringify(updateError.details)}`);
      throw updateError;
    }

    // Check against silent RLS or zero rows updated
    if (!updatedRows || updatedRows.length === 0) {
      if (attempt < 5) {
        const waitMs = attempt * 2000;
        console.warn(`• Diagnostic Note            : 0 rows updated (RLS session pending or transaction lock). Retrying in ${waitMs}ms...`);
        console.log('----------------------------------------------------------\n');
        await new Promise(resolve => setTimeout(resolve, waitMs));
        return updateProfileToken(profileId, token, attempt + 1);
      } else {
        console.error(`• Final Error                : Supabase returned HTTP ${status} but updated 0 rows after 5 attempts. Verify RLS policy (auth.uid() = id).`);
        console.log('----------------------------------------------------------\n');
        return false;
      }
    }

    console.log(`• Final Confirmation         : ✅ profiles.expo_push_token for user '${updatedRows[0].id}' successfully verified containing '${updatedRows[0].expo_push_token}'`);
    console.log('----------------------------------------------------------\n');
    return true;
  } catch (err) {
    console.error(`[NotificationService] Exception in updateProfileToken (Attempt ${attempt}/5):`, err?.message || err);
    if (attempt < 5) {
      const waitMs = attempt * 2000;
      await new Promise(resolve => setTimeout(resolve, waitMs));
      return updateProfileToken(profileId, token, attempt + 1);
    }
    return false;
  }
}

export function setupTokenRefreshListener(profileId) {
  if (tokenListenerSubscription || !profileId) return;

  try {
    console.log("[NotificationService] Setting up Expo push token rotation listener for user:", profileId);
    tokenListenerSubscription = Notifications.addPushTokenListener(async (tokenData) => {
      const newToken = tokenData?.data;
      if (newToken && typeof newToken === 'string' && newToken.trim() !== '' && newToken !== cachedToken) {
        console.log("🔄 [NotificationService] Push token rotated by Expo SDK:", newToken);
        cachedToken = newToken;
        await updateProfileToken(profileId, newToken);
      }
    });
  } catch (err) {
    console.error("[NotificationService] Error setting up push token rotation listener:", err?.message || err);
  }
}

export function cleanupTokenRefreshListener() {
  if (tokenListenerSubscription) {
    tokenListenerSubscription.remove();
    tokenListenerSubscription = null;
  }
}

export async function registerPushToken(profileId, retryCount = 0) {
  // If registration is already executing, return or wait on active promise
  if (isRegistering && activeRegisterPromise) {
    console.log("[NotificationService] Token registration already in progress, awaiting result...");
    try {
      return await activeRegisterPromise;
    } catch {
      return cachedToken;
    }
  }

  activeRegisterPromise = (async () => {
    isRegistering = true;
    try {
      console.log('\n==========================================================');
      console.log('[NotificationService] EXPO PUSH TOKEN REGISTRATION AUDIT');
      console.log('==========================================================');
      console.log(`• Target Profile ID          : ${profileId || 'None provided'}`);
      console.log(`• App Active State           : ${AppState.currentState}`);
      console.log(`• Device Type                : ${Device.isDevice ? 'Physical Device (Hardware)' : 'Emulator / Simulator (Virtual)'}`);
      console.log(`• Device Brand & Model       : ${Device.brand || 'Unknown'} ${Device.modelName || 'Unknown'}`);

      if (cachedToken) {
        console.log(`• Cached Token Note          : Using existing cached token '${cachedToken}'`);
        if (profileId && cachedProfileId !== profileId) {
          const updated = await updateProfileToken(profileId, cachedToken);
          if (updated) {
            cachedProfileId = profileId;
            setupTokenRefreshListener(profileId);
          }
        } else if (profileId && !tokenListenerSubscription) {
          setupTokenRefreshListener(profileId);
        }
        console.log('==========================================================\n');
        return cachedToken;
      }

      // Must be a physical device for push tokens to work reliably under APNS/FCM
      if (!Device.isDevice) {
        console.warn(`• Diagnostic Note            : Device is an emulator/simulator (${Device.brand || 'Virtual'} ${Device.modelName || 'Device'}). Expo Push Tokens require physical APNS/FCM hardware keys. Skipping push token registration.`);
        console.log('==========================================================\n');
        return null;
      }

      // 1. Check existing permission status
      console.log("• Notification Permission    : Checking status from Notifications.getPermissionsAsync()...");
      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;

      if (existingStatus !== 'granted') {
        console.log("• Notification Permission    : Not granted yet, requesting via requestPermissionsAsync()...");
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }

      console.log(`• Notification Permission    : Final Status = '${finalStatus}' (Existing = '${existingStatus}')`);

      if (finalStatus !== 'granted') {
        console.warn("• Diagnostic Note            : Notification permission denied by user. Cannot generate push token.");
        console.log('==========================================================\n');
        return null;
      }

      // Set up notification channels on Android
      if (Platform.OS === 'android') {
        console.log("• Android Channel Setup      : Creating 'default' notification channel with MAX importance...");
        await Notifications.setNotificationChannelAsync('default', {
          name: 'default',
          importance: Notifications.AndroidImportance.MAX,
          vibrationPattern: [0, 250, 250, 250],
          lightColor: '#FF231F7C',
        });
      }

      // 2. Resolve project ID from Expo Constants or fallback to app.json ID
      const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId ?? 'db302801-409f-4b32-82e4-9f21c40e2790';
      console.log(`• Expo Project ID            : ${projectId}`);
      console.log("• Token Generation           : Calling Notifications.getExpoPushTokenAsync({ projectId })...");

      const tokenData = await Notifications.getExpoPushTokenAsync({
        projectId: projectId
      });

      const token = tokenData?.data;

      if (!token || typeof token !== 'string' || token.trim() === '') {
        throw new Error(`Notifications.getExpoPushTokenAsync returned invalid or null token: ${JSON.stringify(tokenData)}`);
      }

      console.log(`• Generated Expo Push Token  : ${token}`);
      cachedToken = token;

      // 3. Save token to Supabase profile table with retry verification
      if (profileId) {
        const updated = await updateProfileToken(profileId, token);
        if (updated) {
          cachedProfileId = profileId;
          setupTokenRefreshListener(profileId);
        }
      }

      console.log('==========================================================\n');
      return token;
    } catch (err) {
      console.error(`• TOKEN REGISTRATION ERROR   : ${err?.message || err}`);
      if (err?.stack) {
        console.error(`• ERROR STACK                : ${err.stack}`);
      }
      console.log('==========================================================\n');

      // Handle transient network or fetch errors by retrying with backoff
      if (retryCount < 3) {
        console.log(`[NotificationService] Retrying registerPushToken in 3 seconds... (Attempt ${retryCount + 1}/3)`);
        await new Promise(resolve => setTimeout(resolve, 3000));
        return registerPushToken(profileId, retryCount + 1);
      } else {
        console.error("[NotificationService] Max retries reached. Could not generate push token.");
        return null;
      }
    } finally {
      isRegistering = false;
      activeRegisterPromise = null;
    }
  })();

  return activeRegisterPromise;
}