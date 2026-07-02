import { supabase } from '../../lib/supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const monitoringService = {
  activeSessionId: null,

  /**
   * Creates a new ACTIVE monitoring session row in Supabase.
   * Returns the newly created session object (with `id`).
   */
  async startSession({ userId, destination_text, destination_lat, destination_long, start_lat, start_long }) {
    const { data: { session: authSession } } = await supabase.auth.getSession();
    const resolvedUserId = userId || authSession?.user?.id;

    const { data, error } = await supabase
      .from('monitoring_sessions')
      .insert({
        user_id: resolvedUserId,
        start_time: new Date().toISOString(),
        status: 'ACTIVE',
        current_lat: start_lat ?? null,
        current_long: start_long ?? null,
        destination_lat: destination_lat ?? null,
        destination_long: destination_long ?? null,
      })
      .select().maybeSingle();
      

    if (error) {
      console.error('monitoringService.startSession error:', error);
      throw error;
    }

    console.log("MONITORING SESSION CREATED", data);
    const session = Array.isArray(data) ? data[0] : data;
    this.activeSessionId = session?.id;
    if (session?.id) {
      await AsyncStorage.setItem('sessionId', session.id);
    }
    return session;
  },

  /**
   * Updates current_lat / current_long on an active monitoring session.
   * Called periodically from the location watch callback in DashboardScreen.
   */
  async sendPing(sessionId, { latitude, longitude }) {
    if (!sessionId) return;

    const { error } = await supabase
      .from('monitoring_sessions')
      .update({
        current_lat: latitude,
        current_long: longitude,
      })
      .eq('id', sessionId);

    if (error) {
      console.warn('monitoringService.sendPing error:', error);
    }
  },

  /**
   * Marks a monitoring session as STOPPED and records the end_time.
   */
  async stopSession(sessionId) {
    if (!sessionId) return;

    const { error } = await supabase
      .from('monitoring_sessions')
      .update({
        status: 'STOPPED',
        end_time: new Date().toISOString(),
      })
      .eq('id', sessionId);

    if (error) {
      console.warn('monitoringService.stopSession error:', error);
      throw error;
    }

    this.activeSessionId = null;
    await AsyncStorage.removeItem('sessionId');
  },
};
