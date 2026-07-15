import { useState, useRef, useEffect, useCallback } from 'react';
import { Alert } from 'react-native';
import {
  fetchCurrentGpsLocation,
  startContinuousTracking,
  LocationData,
  LocationServiceError,
} from '../services/locationService';
import { injectFlyToScript, injectUpdateMyLocationScript } from '../utils/leafletLocation';

export interface UseCurrentLocationOptions {
  mapRef: React.RefObject<any>;
  onLocationError?: (message: string) => void;
}

export const useCurrentLocation = ({ mapRef, onLocationError }: UseCurrentLocationOptions) => {
  const [currentLocation, setCurrentLocation] = useState<LocationData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isTracking, setIsTracking] = useState<boolean>(false);

  const isRequestingRef = useRef<boolean>(false);
  const subscriptionRef = useRef<any>(null);
  const lastPressTimeRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      if (subscriptionRef.current) {
        subscriptionRef.current.remove();
        subscriptionRef.current = null;
      }
    };
  }, []);

  const injectScriptToMap = useCallback((script: string) => {
    if (!mapRef.current) return;
    if (typeof mapRef.current.injectJavaScript === 'function') {
      mapRef.current.injectJavaScript(script);
    } else if (mapRef.current.webViewRef?.current?.injectJavaScript) {
      mapRef.current.webViewRef.current.injectJavaScript(script);
    }
  }, [mapRef]);

  const handleUpdateMapMarker = useCallback((loc: LocationData) => {
    injectScriptToMap(injectUpdateMyLocationScript(loc));
  }, [injectScriptToMap]);

  const handleFlyTo = useCallback((loc: LocationData) => {
    if (mapRef.current) {
      injectScriptToMap(injectFlyToScript(loc.latitude, loc.longitude, 18, 1.5));
    }
  }, [injectScriptToMap, mapRef]);

  const locateUser = useCallback(async () => {
    // Debounce rapid taps (500ms)
    const now = Date.now();
    if (now - lastPressTimeRef.current < 500) {
      return;
    }
    lastPressTimeRef.current = now;

    // Prevent multiple simultaneous GPS requests
    if (isRequestingRef.current || isLoading) {
      return;
    }

    isRequestingRef.current = true;
    setIsLoading(true);

    try {
      const loc = await fetchCurrentGpsLocation();
      setCurrentLocation(loc);

      // Update marker and accuracy circle
      handleUpdateMapMarker(loc);

      // Smoothly animate map (flyTo)
      handleFlyTo(loc);

      // Start continuous tracking after first press if not already watching
      if (!subscriptionRef.current) {
        const sub = await startContinuousTracking(
          (updatedLoc) => {
            setCurrentLocation(updatedLoc);
            // Only update marker/circle; do NOT automatically move map while exploring
            handleUpdateMapMarker(updatedLoc);
          },
          (err) => {
            console.warn('[useCurrentLocation] Continuous tracking warning:', err.message);
          }
        );
        if (sub) {
          subscriptionRef.current = sub;
          setIsTracking(true);
        }
      }
    } catch (error: any) {
      const errMsg =
        error instanceof LocationServiceError
          ? error.message
          : error?.message || 'Failed to get current location.';
      if (onLocationError) {
        onLocationError(errMsg);
      } else {
        Alert.alert('Location Alert', errMsg);
      }
    } finally {
      setIsLoading(false);
      isRequestingRef.current = false;
    }
  }, [isLoading, handleUpdateMapMarker, handleFlyTo, onLocationError]);

  return {
    currentLocation,
    isLoading,
    isTracking,
    locateUser,
  };
};
