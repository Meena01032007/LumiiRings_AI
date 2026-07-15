import { supabase } from '../../lib/supabase';
import {
  secureGetItem,
  secureRemoveItem,
  secureSetItem,
} from '../../services/security/secureStorage';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { setApiClientUserId } from '../../services/apiClient';

const LOCAL_PROFILE_KEY = 'profile.local.secure';
const LEGACY_PROFILE_KEY = 'sherings.profile';
const AUTH_TOKEN_KEY = 'auth.token';
const AUTH_FLOW_VERSION = 3;

export const userService = {
  async saveLocalProfile(profile) {
    const versionedProfile = {
      ...profile,
      authFlowVersion: AUTH_FLOW_VERSION,
    };
    await secureSetItem(LOCAL_PROFILE_KEY, JSON.stringify(versionedProfile));
    await AsyncStorage.setItem(LEGACY_PROFILE_KEY, JSON.stringify(versionedProfile));
  },

  async loadLocalProfile() {
    const raw = await secureGetItem(LOCAL_PROFILE_KEY);
    if (raw) return JSON.parse(raw);
    const legacyRaw = await AsyncStorage.getItem(LEGACY_PROFILE_KEY);
    return legacyRaw ? JSON.parse(legacyRaw) : null;
  },

  async saveTrustedContacts(contacts, userId) {
    if (!userId) {
      throw new Error('User ID is required to save trusted contacts.');
    }

    const cleanedContacts = (contacts || [])
      .map((contact) => ({
        user_id: userId,
        name: String(contact.name || '').trim(),
        phone: String(contact.phone || '').trim(),
        telegram_id: String(contact.telegram_id || contact.telegram_chat_id || contact.chat_id || '').trim(),
        relationship: contact.relationship ? String(contact.relationship).trim() : null,
      }))
      .filter((contact) => contact.name && contact.phone);

    if (!cleanedContacts.length) {
      throw new Error('Add at least one trusted contact.');
    }

    const { error: deleteError } = await supabase
      .from('trusted_contacts')
      .delete()
      .eq('user_id', userId);

    if (deleteError) {
      throw deleteError;
    }

    const { data, error } = await supabase
      .from('trusted_contacts')
      .insert(cleanedContacts)
      .select();

    if (error) {
      throw error;
    }

    return data;
  },

  async signUp({ username, email, phone, telegramId, password }) {
    const cleanTelegramId = (telegramId || '').replace(/\D/g, ''); 
    if (!cleanTelegramId || cleanTelegramId.length < 5) {
      throw new Error(
        'Invalid Telegram ID. Please enter your numeric Telegram chat ID (e.g. 5875159397).'
      );
    }

    // 1. Check if profile already exists for this email
    const { data: existingProfile } = await supabase
      .from('profiles')
      .select('id, is_verified, username, email')
      .eq('email', email)
      .maybeSingle();

    if (existingProfile && existingProfile.is_verified === true) {
      throw new Error('This email is already registered. Please log in instead.');
    }

    // 2. Check if username is already taken by a verified account
    const { data: existingUsername } = await supabase
      .from('profiles')
      .select('id, is_verified')
      .eq('username', username)
      .maybeSingle();

    if (existingUsername && existingUsername.id !== existingProfile?.id && existingUsername.is_verified === true) {
      throw new Error('Username is already taken. Please choose a different one.');
    }

    let userId = existingProfile?.id || null;

    // 3. If no existing userId yet, or if we need auth.users registration
    if (!userId) {
      const { data: signUpData, error: authError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: 'lumiiring://auth/confirm',
          data: { username, phone },
        },
      });

      if (authError) {
        if (authError.message?.toLowerCase().includes('already registered')) {
          // Check if we can sign in or get user id to verify status
          const { data: signInData } = await supabase.auth.signInWithPassword({ email, password });
          if (signInData?.user?.id) {
            userId = signInData.user.id;
            const { data: prof } = await supabase.from('profiles').select('is_verified').eq('id', userId).maybeSingle();
            if (prof && prof.is_verified === true) {
              throw new Error('This email is already registered. Please log in instead.');
            }
          } else {
            throw new Error('This email is already registered. Please log in instead.');
          }
        } else {
          throw authError;
        }
      } else if (!signUpData?.user) {
        throw new Error('Account creation failed. Please try again.');
      } else {
        userId = signUpData.user.id;
        if (signUpData.user.identities && signUpData.user.identities.length === 0) {
          // Email already in auth.users. Check verified status of profile if any
          const { data: prof } = await supabase.from('profiles').select('is_verified').eq('id', userId).maybeSingle();
          if (prof && prof.is_verified === true) {
            throw new Error('This email is already registered. Please log in instead.');
          }
        }
      }
    }

    if (!userId) {
      throw new Error('Account creation failed. Could not determine user ID.');
    }

    // 4. Upsert profile as incomplete (is_verified: false) and update latest info
    const { error: profileError } = await supabase
      .from('profiles')
      .upsert(
        {
          id: userId,
          username,
          email,
          phone,
          telegram_chat_id: cleanTelegramId,
          is_verified: false,
        },
        { onConflict: 'id' }
      );

    if (profileError) {
      if (profileError.message?.includes('unique') || profileError.code === '23505') {
        throw new Error('Username is already taken. Please choose a different one.');
      }
      throw profileError;
    }

    // 5. Generate OTP and send via send-telegram-otp Edge Function
    let debugOtp = '';
    try {
      const { data: edgeData, error: edgeError } = await supabase.functions.invoke(
        'send-telegram-otp',
        { body: { userId, telegramChatId: cleanTelegramId } }
      );

      if (edgeError) throw edgeError;
      debugOtp = edgeData?.debugOtp;
    } catch (err) {
      console.warn('Edge function send-telegram-otp failed, using local fallback:', err);
      const fallbackOtp = String(Math.floor(100000 + Math.random() * 900000));
      const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
      await supabase
        .from('otp_verifications')
        .insert({
          user_id: userId,
          otp_code: fallbackOtp,
          purpose: 'REGISTER',
          expires_at: expiresAt,
        });
      debugOtp = fallbackOtp;
    }

    return { userId, debugOtp };
  },

  async signIn({ usernameOrEmail, password }) {
    let email = usernameOrEmail.trim();

    if (!email.includes('@')) {
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('email')
        .eq('username', email);
      
      if (profileError || !profile?.email) {
        throw new Error('Username not found. Please register or sign in with your email.');
      }
      email = profile.email;
    }

    const { data: signInData, error: authError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (authError) throw authError;
    if (!signInData.user) throw new Error('Authentication failed.');

    const userId = signInData.user.id;

    let debugOtp = '';
    try {
      const { data: edgeData, error: edgeError } = await supabase.functions.invoke(
        'send-login-otp',
        { body: { userId } }
      );

      if (edgeError) throw edgeError;
      debugOtp = edgeData?.debugOtp;
    } catch (err) {
      console.warn('Edge function send-login-otp failed. Falling back to local generation:', err);
      const fallbackOtp = String(Math.floor(100000 + Math.random() * 900000));
      const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
      await supabase
        .from('otp_verifications')
        .insert({
          user_id: userId,
          otp_code: fallbackOtp,
          purpose: 'LOGIN',
          expires_at: expiresAt,
        });
      debugOtp = fallbackOtp;
    }

    return { userId, debugOtp };
  },

  async verifyOtp({ userId, otp, isSignup }) {
    let verified = false;
    try {
      const { data: edgeData, error: edgeError } = await supabase.functions.invoke(
        'verify-otp',
        { body: { userId, otp } }
      );

      if (edgeError) throw edgeError;
      if (!edgeData?.verified) throw new Error('OTP is invalid or expired.');
      verified = true;
    } catch (err) {
      console.warn('Edge function verify-otp failed. Falling back to local verification:', err);
      const { data: otps, error: selectError } = await supabase
        .from('otp_verifications')
        .select('id')
        .eq('user_id', userId)
        .eq('otp_code', otp)
        .gt('expires_at', new Date().toISOString())
        .order('created_at', { ascending: false })
        .limit(1);

      if (selectError) throw selectError;
      if (!otps || otps.length === 0) {
        throw new Error('OTP is invalid or expired.');
      }

      const activeOtp = otps[0];
      await supabase.from('otp_verifications').delete().eq('id', activeOtp.id);

      await supabase
        .from('profiles')
        .update({ is_verified: true })
        .eq('id', userId);

      verified = true;
    }

    const { data: profileData, error: profileError } = await supabase
      .from('profiles')
      .select('username, phone, email')
      .eq('id', userId);

    if (profileError || !profileData) {
      throw new Error('Failed to load profile details.');
    }

    let contacts = [];
    if (!isSignup) {
      const { data: dbContacts } = await supabase
        .from('trusted_contacts')
        .select('name, phone, telegram_id')
        .eq('user_id', userId);
      if (dbContacts) {
        contacts = dbContacts;
      }
    }

    const profile = {
      userId,
      userName: profileData.username,
      userPhone: profileData.phone,
      email: profileData.email,
      phoneVerified: true,
      contacts,
    };

    await this.saveLocalProfile(profile);
    setApiClientUserId(userId);

    return { verified: true, profile };
  },

  async saveAuthToken(token) {
    await secureSetItem(AUTH_TOKEN_KEY, token);
  },

  async loadAuthToken() {
    const { data } = await supabase.auth.getSession();
    if (data?.session?.access_token) {
      return data.session.access_token;
    }
    // Fallback to local secure token if session isn't immediately ready
    return await secureGetItem(AUTH_TOKEN_KEY);
  },

  getRequiredAuthFlowVersion() {
    return AUTH_FLOW_VERSION;
  },

  async clearAuthToken() {
    await secureRemoveItem(AUTH_TOKEN_KEY);
  },

  async clearLocalProfile() {
    await secureRemoveItem(LOCAL_PROFILE_KEY);
    await AsyncStorage.removeItem(LEGACY_PROFILE_KEY);
  },

  async logout() {
    await supabase.auth.signOut();
    await this.clearLocalProfile();
    await this.clearAuthToken();
  },
};
