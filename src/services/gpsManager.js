import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { APP_CONFIG } from '../config/appConfig';
import { supabase } from '../lib/supabase';

export const BACKGROUND_LOCATION_TASK = 'BACKGROUND_LOCATION_TASK';

class GPSManager {
  constructor() {
    this.lastKnownLocation = { latitude: 0, longitude: 0, timestamp: 0 };
    this.isActive = false;
    this.currentSessionId = null;
    this.streamInterval = null;
    this.offlineQueue = [];
    this.foregroundSubscription = null;
  }

  // 1. Core Start Function
  async startTracking(sessionId) {
    if (this.isActive) return;
    this.isActive = true;
    this.currentSessionId = sessionId;

    console.log('[GPSManager] Starting background tracking...');

    try {
      // Priority 1: Request Foreground
      const { status: fgStatus } = await Location.requestForegroundPermissionsAsync();
      if (fgStatus !== 'granted') {
        console.warn('[GPSManager] Foreground permission denied');
      } else {
        // Priority 2: Request Background
        try {
          const { status: bgStatus } = await Location.requestBackgroundPermissionsAsync();
          if (bgStatus === 'granted') {
            // Register background task
            await Location.startLocationUpdatesAsync(BACKGROUND_LOCATION_TASK, {
              accuracy: Location.Accuracy.Highest,
              timeInterval: 3000,
              distanceInterval: 1, // trigger every meter
              deferredUpdatesInterval: 3000,
              pausesUpdatesAutomatically: false,
              showsBackgroundLocationIndicator: true,
              foregroundService: {
                notificationTitle: "Active SOS Monitoring",
                notificationBody: "Location is being tracked for your safety.",
                notificationColor: "#d95f43",
              },
            });
          } else {
            console.warn('[GPSManager] Background permission denied, falling back to foreground');
            this._startForegroundFallback();
          }
        } catch (bgErr) {
          console.warn('[GPSManager] Background permission request failed, falling back to foreground tracking:', bgErr);
          this._startForegroundFallback();
        }
      }
    } catch (err) {
      console.error('[GPSManager] Failed to start background location:', err);
      // Degrade gracefully - do not crash
      this._startForegroundFallback();
    }

    // Try to get an immediate lock
    this._fetchImmediateLocation();

    // Start 4s stream loop
    this.streamInterval = setInterval(() => this._streamLocation(), 4000);
  }

  // 2. Core Stop Function
  async stopTracking() {
    this.isActive = false;
    this.currentSessionId = null;
    if (this.streamInterval) clearInterval(this.streamInterval);

    if (this.foregroundSubscription) {
      this.foregroundSubscription.remove();
      this.foregroundSubscription = null;
    }

    try {
      const hasTask = await TaskManager.isTaskRegisteredAsync(BACKGROUND_LOCATION_TASK);
      if (hasTask) {
        await Location.stopLocationUpdatesAsync(BACKGROUND_LOCATION_TASK);
      }
    } catch (err) {
      console.warn('[GPSManager] Failed to stop background task:', err);
    }
  }

  // 3. Fallback/Immediate Location Fetcher
  async _fetchImmediateLocation() {
    try {
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      this.updateLocation(loc.coords.latitude, loc.coords.longitude, loc.timestamp);
    } catch (err) {
      console.warn('[GPSManager] Immediate GPS lock failed, relying on last known/network', err);
    }
  }

  async _startForegroundFallback() {
    try {
      if (this.foregroundSubscription) return; // Already running
      console.log('[GPSManager] Starting foreground fallback tracking...');
      this.foregroundSubscription = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.BestForNavigation,
          timeInterval: 3000,
          distanceInterval: 1,
        },
        (loc) => {
          this.updateLocation(loc.coords.latitude, loc.coords.longitude, loc.timestamp);
        }
      );
    } catch (err) {
      console.warn('[GPSManager] Failed to start foreground fallback:', err);
    }
  }

  // 4. State Update (Called by TaskManager or Immediate Fetch)
  updateLocation(lat, lng, timestamp) {
    if (!lat || !lng) return;
    this.lastKnownLocation = { latitude: lat, longitude: lng, timestamp };
    console.log(`[GPSManager] Updated location: ${lat}, ${lng}`);
  }

  // 5. Getter for Audio Sync & Immediate Triggers
  getLastKnownLocation() {
    return this.lastKnownLocation;
  }

  // 6. Streaming Engine & Offline Handling
  async _streamLocation() {
    if (!this.isActive || !this.currentSessionId || this.lastKnownLocation.latitude === 0) return;

    // Use Postgres compatible timestamp
    const timeIso = new Date(this.lastKnownLocation.timestamp).toISOString();

    const payload = {
      session_id: this.currentSessionId,
      latitude: this.lastKnownLocation.latitude,
      longitude: this.lastKnownLocation.longitude,
      timestamp: timeIso
    };

    try {
      const { error } = await supabase.from('gps_logs').insert(payload);

      if (error) {
        throw error;
      }

      // If successful, process offline queue
      if (this.offlineQueue.length > 0) {
        console.log(`[GPSManager] Flushing ${this.offlineQueue.length} offline locations...`);
        const { error: offlineError } = await supabase.from('gps_logs').insert(this.offlineQueue);
        if (!offlineError) {
          this.offlineQueue = [];
        }
      }
    } catch (err) {
      console.warn('[GPSManager] Stream failed, queuing offline:', err.message);
      this.offlineQueue.push(payload);
    }
  }
}

export const gpsManager = new GPSManager();

// Register the global task for background execution
TaskManager.defineTask(BACKGROUND_LOCATION_TASK, async ({ data, error }) => {
  if (error) {
    console.error('[GPSManager] Background task error:', error);
    return;
  }
  if (data && data.locations) {
    const loc = data.locations[0];
    gpsManager.updateLocation(loc.coords.latitude, loc.coords.longitude, loc.timestamp);
  }
});
