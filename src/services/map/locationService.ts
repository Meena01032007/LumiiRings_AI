import * as Location from 'expo-location';
import { Coordinates } from '../../utils/map/types';

export const requestLocationPermissions = async () => {
  const { status: foregroundStatus } = await Location.requestForegroundPermissionsAsync();
  if (foregroundStatus !== 'granted') {
    throw new Error('Foreground location permission denied');
  }
  return true;
};

export const getCurrentLocation = async (): Promise<Coordinates> => {
  await requestLocationPermissions();
  
  let location;
  try {
    location = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.BestForNavigation,
    });
  } catch (error) {
    console.warn("BestForNavigation failed, falling back to LastKnownPosition:", error);
    location = await Location.getLastKnownPositionAsync();
    
    if (!location) {
      console.warn("LastKnownPosition failed, falling back to Balanced accuracy");
      location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
    }
  }

  if (!location) {
    throw new Error('Could not fetch location');
  }

  return {
    latitude: location.coords.latitude,
    longitude: location.coords.longitude,
    accuracy: location.coords.accuracy !== null ? location.coords.accuracy : undefined,
    heading: location.coords.heading !== null && location.coords.heading >= 0 ? location.coords.heading : undefined,
  };
};

export const watchLocation = async (callback: (coords: Coordinates) => void) => {
  await requestLocationPermissions();
  return await Location.watchPositionAsync(
    {
      accuracy: Location.Accuracy.Highest,
      timeInterval: 2000,
      distanceInterval: 1, // Reduced to 1m for smoother updates
    },
    (location) => {
      callback({
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        accuracy: location.coords.accuracy !== null ? location.coords.accuracy : undefined,
        heading: location.coords.heading !== null && location.coords.heading >= 0 ? location.coords.heading : undefined,
      });
    }
  );
};

export const watchCompassHeading = async (callback: (heading: number) => void) => {
  await requestLocationPermissions();
  return await Location.watchHeadingAsync((headingData) => {
    // trueHeading is preferred as it accounts for geographic North
    callback(headingData.trueHeading > 0 ? headingData.trueHeading : headingData.magHeading);
  });
};
