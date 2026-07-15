import * as React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFonts, PlayfairDisplay_700Bold } from '@expo-google-fonts/playfair-display';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold } from '@expo-google-fonts/inter';
import { ActivityIndicator, StatusBar, Text, View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import DashboardScreen from './src/screens/DashboardScreen';
import OnboardingScreen from './src/screens/OnboardingScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import AuthScreen from './src/screens/AuthScreen';
import OtpVerificationScreen from './src/screens/OtpVerificationScreen';
import MapScreen from './src/screens/MapScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import WelcomeScreen from './src/screens/WelcomeScreen';

import { AuthProvider } from './src/context/AuthContext';
import { AppStateProvider } from './src/state/AppStateContext';

import { userService } from './src/modules/user/userService';
import EmergencyOverlay from './src/components/EmergencyOverlay';
import { sensorEngine } from './src/services/sensorEngine';
import { escalationService } from './src/services/escalationService';
import sosService from './src/services/sosService';
import {
  registerEscalationService,
  registerSOSService,
} from './src/services/serviceRegistry';

registerEscalationService(escalationService);
registerSOSService(sosService);
import { registerPushToken } from './src/services/notificationService';
import { supabase } from './src/lib/supabase';

const Stack = createNativeStackNavigator();

// ───────────────────────── LINKING ─────────────────────────
const linking = {
  prefixes: ['lumiiring://', 'exp+lumiiring://', 'exp://lumiiring'],
  config: {
    screens: {
      Dashboard: 'dashboard',
      Profile: 'profile',
      Onboarding: 'onboarding',
      Auth: 'auth',
    },
  },
};

// ───────────────────────── APP ─────────────────────────
export default function App() {
  const [fontsLoaded] = useFonts({
    PlayfairDisplay_700Bold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
  });

  // 🔥 SINGLE SOURCE OF TRUTH
  const [booting, setBooting] = React.useState(true);
  const [authToken, setAuthToken] = React.useState(null);
  const [onboarded, setOnboarded] = React.useState(false);
  const [sosState, setSosState] = React.useState({ status: 'IDLE', countdownMs: 0 });

  React.useEffect(() => {
    const unsubscribe = escalationService.subscribe((state) => {
      console.log("📡 UI STATE UPDATE:", state.status);
      setSosState({ ...state });
    });

    return unsubscribe;
  }, []);

  // ───────────────────────── PROFILE HYDRATION ─────────────────────────
  // Shared helper: fetch profile from Supabase and cache it locally.
  // Called both on app startup AND whenever authToken becomes non-null after login/signup.
  const hydrateProfile = React.useCallback(async () => {
    try {
      let userId = null;
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user?.id) {
        userId = session.user.id;
      } else {
        const localProf = await userService.loadLocalProfile();
        if (localProf?.userId) {
          userId = localProf.userId;
        } else if (typeof authToken === 'string' && authToken.startsWith('sherings.authToken.')) {
          userId = authToken.replace('sherings.authToken.', '');
        }
      }

      if (!userId) return;

      // Fetch fresh profile row from DB
      const { data: dbProfile } = await supabase
        .from('profiles')
        .select('username, phone, is_verified')
        .eq('id', userId)
        .single();

      // Fetch contacts too so the dashboard isn't empty
      const { data: dbContacts } = await supabase
        .from('trusted_contacts')
        .select('name, phone, telegram_id')
        .eq('user_id', userId);

      // Build cache object matching the shape DashboardScreen expects
      const profileToCache = {
        userId,
        userName: dbProfile?.username || session?.user?.user_metadata?.username || '',
        userPhone: dbProfile?.phone || '',
        phoneVerified: Boolean(dbProfile?.is_verified),
        contacts: dbContacts || [],
        authFlowVersion: 3,
      };

      // Write to AsyncStorage — DashboardScreen reads from 'sherings.profile' on focus
      await AsyncStorage.setItem('sherings.profile', JSON.stringify(profileToCache));

      // Also persist via userService for compatibility with other screens
      await userService.saveLocalProfile(profileToCache);

      // Trigger push token registration in background now that profile exists & is verified
      registerPushToken(userId).catch(e => console.warn('Push token registration error during hydration:', e));
    } catch (e) {
      console.warn('hydrateProfile error:', e);
    }
  }, [authToken]);

  // ───────────────────────── INIT (bootstrap on launch) ─────────────────────────
  React.useEffect(() => {
    console.log("App Started");
    console.log("Waiting for authentication...");
    setBooting(false);
  }, []);

  // ───────────────────────── PROFILE HYDRATION ON LOGIN ─────────────────────────
  // Runs every time authToken changes from null → a real token.
  // This covers BOTH the startup case and the post-login case.
  React.useEffect(() => {
    if (authToken) {
      hydrateProfile();
    }
  }, [authToken, hydrateProfile]);

  React.useEffect(() => {
    if (authToken) {
      console.log("User authenticated");
      console.log("Starting sensor engine...");
      sensorEngine.startMonitoring();

      return () => {
        console.log("Stopping sensor engine...");
        sensorEngine.stopMonitoring();
      };
    }
  }, [authToken]);

  // ───────────────────────── LOADING SCREEN ─────────────────────────
  if (booting || !fontsLoaded) {
    return (
      <View style={styles.loader}>
        <StatusBar barStyle="dark-content" />

        <View style={styles.logo}>
          <Text style={styles.logoText}>LR</Text>
        </View>

        <ActivityIndicator size="large" color="#FF5E5E" />

        <Text style={styles.loadingText}>
          Preparing LumiiRing
        </Text>
      </View>
    );
  }

  // ───────────────────────── NAVIGATION FLOW ─────────────────────────
  const showAuth = !authToken;
  const showOnboarding = authToken && !onboarded;

  return (
    <AppStateProvider>
      <EmergencyOverlay state={sosState}>
        <NavigationContainer linking={linking}>
          <StatusBar barStyle="dark-content" />

          <AuthProvider
            authToken={authToken}
            setIsAuthenticated={(token) => setAuthToken(token)}
          >
            <Stack.Navigator
              screenOptions={{
                headerStyle: {
                  backgroundColor: '#FFFFFF',
                  shadowColor: 'transparent',
                  elevation: 0,
                },
                headerTintColor: '#5B2A8C',
                headerTitleStyle: {
                  fontFamily: 'Inter_600SemiBold',
                },
                contentStyle: {
                  backgroundColor: '#FFFFFF',
                },
              }}
            >

              {/* ───── AUTH & WELCOME ───── */}
              {showAuth && (
                <>
                  <Stack.Screen
                    name="Welcome"
                    component={WelcomeScreen}
                    options={{ headerShown: false }}
                  />
                  <Stack.Screen
                    name="Auth"
                    component={AuthScreen}
                    options={{ headerShown: false }}
                  />
                  <Stack.Screen 
                    name="OtpVerification" 
                    component={OtpVerificationScreen} 
                    options={{ headerShown: true, title: 'Verify OTP' }} 
                  />
                </>
              )}

              {/* ───── APP (Authenticated) ───── */}
              {!showAuth && (
                <>
                  <Stack.Screen
                    name="Dashboard"
                    component={DashboardScreen}
                    options={{ headerShown: false }}
                  />

                  <Stack.Screen name="Profile" options={{ title: 'Profile & Contacts' }}>
                    {() => (
                      <ProfileScreen
                        onLogout={async () => {
                          await userService.clearAuthToken();
                          setAuthToken(null);
                          setOnboarded(false);
                        }}
                      />
                    )}
                  </Stack.Screen>

                  <Stack.Screen name="Onboarding" options={{ headerShown: false }}>
                    {() => (
                      <OnboardingScreen
                        onComplete={() => {
                          setOnboarded(true);
                        }}
                      />
                    )}
                  </Stack.Screen>

                  <Stack.Screen
                    name="MapScreen"
                    component={MapScreen}
                    options={{ headerShown: false }}
                  />

                  <Stack.Screen
                    name="Settings"
                    component={SettingsScreen}
                    options={{ title: 'Settings' }}
                  />
                </>
              )}

            </Stack.Navigator>
          </AuthProvider>

        </NavigationContainer>
      </EmergencyOverlay>
    </AppStateProvider>
  );
}

// ───────────────────────── STYLES ─────────────────────────
const styles = {
  loader: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FAF8FB',
    gap: 14,
  },

  logo: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: '#5B2A8C',
    alignItems: 'center',
    justifyContent: 'center',
  },

  logoText: {
    color: '#FF5E5E',
    fontSize: 18,
    fontFamily: 'Inter_600SemiBold',
  },

  loadingText: {
    color: '#1E1A2B',
    fontSize: 15,
    fontFamily: 'Inter_500Medium',
  },
};
