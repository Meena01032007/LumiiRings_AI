import * as Location from 'expo-location';
import { Platform } from 'react-native';

export interface LocationData {
  latitude: number;
  longitude: number;
  accuracy?: number;
  heading?: number;
}

export type LocationErrorType =
  | 'PERMISSION_DENIED'
  | 'GPS_DISABLED'
  | 'TIMEOUT'
  | 'NETWORK_UNAVAILABLE'
  | 'UNKNOWN';

export class LocationServiceError extends Error {
  type: LocationErrorType;
  constructor(message: string, type: LocationErrorType) {
    super(message);
    this.name = 'LocationServiceError';
    this.type = type;
  }
}

/**
 * Check and request location permissions.
 */
export const ensureLocationPermission = async (): Promise<boolean> => {
  try {
    const { status: existingStatus } = await Location.getForegroundPermissionsAsync();
    if (existingStatus === 'granted') {
      return true;
    }
    const { status: requestedStatus } = await Location.requestForegroundPermissionsAsync();
    if (requestedStatus !== 'granted') {
      throw new LocationServiceError(
        'Location permission is required to center the map.',
        'PERMISSION_DENIED'
      );
    }
    return true;
  } catch (error: any) {
    if (error instanceof LocationServiceError) throw error;
    throw new LocationServiceError(
      'Location permission is required to center the map.',
      'PERMISSION_DENIED'
    );
  }
};

/**
 * Fetch latest GPS location in High Accuracy mode with a 10s timeout.
 */
export const fetchCurrentGpsLocation = async (): Promise<LocationData> => {
  await ensureLocationPermission();

  // Check if GPS/Location services are enabled
  const servicesEnabled = await Location.hasServicesEnabledAsync();
  if (!servicesEnabled) {
    throw new LocationServiceError(
      'GPS location services are disabled on your device.',
      'GPS_DISABLED'
    );
  }

  // 10 second timeout promise
  const timeoutPromise = new Promise<never>((_, reject) => {
    setTimeout(() => {
      reject(new LocationServiceError('Location request timed out after 10 seconds.', 'TIMEOUT'));
    }, 10000);
  });

  const locationPromise = Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.Highest,
  });

  try {
    const location = await Promise.race([locationPromise, timeoutPromise]);
    return {
      latitude: location.coords.latitude,
      longitude: location.coords.longitude,
      accuracy: location.coords.accuracy !== null ? location.coords.accuracy : undefined,
      heading: location.coords.heading !== null && location.coords.heading >= 0 ? location.coords.heading : undefined,
    };
  } catch (error: any) {
    if (error instanceof LocationServiceError) {
      throw error;
    }
    if (error?.message?.toLowerCase().includes('network')) {
      throw new LocationServiceError('Network unavailable while fetching GPS.', 'NETWORK_UNAVAILABLE');
    }
    throw new LocationServiceError(
      error?.message || 'Unknown error occurred while fetching GPS.',
      'UNKNOWN'
    );
  }
};

/**
 * Watch continuous location position updates with High Accuracy, 5m distance interval, 2000ms time interval.
 */
export const startContinuousTracking = async (
  onUpdate: (location: LocationData) => void,
  onError?: (error: LocationServiceError) => void
): Promise<Location.LocationSubscription | null> => {
  try {
    await ensureLocationPermission();
    const subscription = await Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.Highest,
        distanceInterval: 5,
        timeInterval: 2000,
      },
      (loc) => {
        onUpdate({
          latitude: loc.coords.latitude,
          longitude: loc.coords.longitude,
          accuracy: loc.coords.accuracy !== null ? loc.coords.accuracy : undefined,
          heading: loc.coords.heading !== null && loc.coords.heading >= 0 ? loc.coords.heading : undefined,
        });
      }
    );
    return subscription;
  } catch (error: any) {
    if (onError) {
      onError(
        error instanceof LocationServiceError
          ? error
          : new LocationServiceError(error?.message || 'Failed to watch location', 'UNKNOWN')
      );
    }
    return null;
  }
};
