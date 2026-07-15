import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, StyleSheet, Alert, TouchableOpacity, Text } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { MaterialIcons } from '@expo/vector-icons';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import LeafletMap, { LeafletMapRef } from '../components/map/LeafletMap';
import FloatingControls from '../components/map/FloatingControls';
import SearchBar from '../components/map/SearchBar';
import BottomSheet from '../components/map/BottomSheet';
import MapThemeSelector from '../components/map/MapThemeSelector';
import { watchLocation, getCurrentLocation, watchCompassHeading } from '../services/map/locationService';
import { getRoute } from '../services/map/routeService';
import { reverseGeocode } from '../services/map/geocodeService';
import { Coordinates, MapMarkerData, RouteData, SearchResult } from '../utils/map/types';
import { useCurrentLocation } from '../hooks/useCurrentLocation';
import MyLocationButton from '../components/MyLocationButton';

export default function MapScreen({ route: navRoute }: any) {
  const mapRef = useRef<LeafletMapRef>(null);
  const navigation = useNavigation();
  const { isLoading: isLocating, isTracking, locateUser } = useCurrentLocation({
    mapRef,
    onLocationError: (msg) => Alert.alert('Location Alert', msg),
  });
  
  // State
  const [showHeaderTitle, setShowHeaderTitle] = useState(true);
  const [currentLocation, setCurrentLocation] = useState<Coordinates | undefined>();
  const [isFollowingUser, setIsFollowingUser] = useState(true);
  const isFollowingUserRef = useRef(isFollowingUser);
  const [currentTheme, setCurrentTheme] = useState('standard');
  const [isThemeSelectorVisible, setIsThemeSelectorVisible] = useState(false);
  const [markers, setMarkers] = useState<MapMarkerData[]>([]);
  const [activeRoutes, setActiveRoutes] = useState<RouteData[]>([]);
  const [selectedRouteIndex, setSelectedRouteIndex] = useState(0);
  const [transportMode, setTransportMode] = useState<'driving-car' | 'foot-walking' | 'cycling-regular'>('driving-car');
  const [deviceHeading, setDeviceHeading] = useState(0);
  const [gpsHeading, setGpsHeading] = useState(0);
  const [isNavigating, setIsNavigating] = useState(false);
  
  // Bottom Sheet State
  const [sheetVisible, setSheetVisible] = useState(false);
  const [sheetData, setSheetData] = useState<{
    title: string;
    subtitle?: string;
    distance?: string;
    eta?: string;
    targetCoords?: Coordinates;
  }>({ title: '' });

  // Hide Header Title After 3 Seconds
  useEffect(() => {
    const timer = setTimeout(() => {
      setShowHeaderTitle(false);
    }, 3000);
    return () => clearTimeout(timer);
  }, []);

  // Keep ref in sync
  useEffect(() => {
    isFollowingUserRef.current = isFollowingUser;
  }, [isFollowingUser]);

  // Auto-recalculate route when transport mode changes
  useEffect(() => {
    const recalculateRoute = async () => {
      if (currentLocation && sheetData.targetCoords && sheetVisible && !isNavigating) {
        try {
          const routesData = await getRoute(currentLocation, sheetData.targetCoords, transportMode);
          if (routesData && routesData.length > 0) {
            setActiveRoutes(routesData);
            setSelectedRouteIndex(0);
          }
        } catch (e) {
          console.warn('Auto-routing failed on mode change', e);
        }
      }
    };
    recalculateRoute();
  }, [transportMode]);

  // Init Location & Sensors - Run ONCE
  useEffect(() => {
    let locationSubscription: any;
    let compassSubscription: any;
    const initLocationAndSensors = async () => {
      try {
        const loc = await getCurrentLocation();
        setCurrentLocation(loc);
        if (isFollowingUserRef.current) {
          mapRef.current?.flyTo(loc, 16);
        }
        
        // Auto-load destination if provided
        if (navRoute?.params?.destination) {
          const dest = navRoute.params.destination;
          const destCoords = { latitude: dest.latitude, longitude: dest.longitude };
          
          setMarkers([{
            id: `dest-${Date.now()}`,
            coordinate: destCoords,
            title: dest.name,
            description: 'Destination',
            type: 'custom',
          }]);
          
          setSheetData({
            title: dest.name,
            subtitle: 'Destination',
            targetCoords: destCoords,
          });
          setSheetVisible(true);
          
          // Auto-calculate route
          try {
            const routesData = await getRoute(loc, destCoords, transportMode);
            if (routesData && routesData.length > 0) {
              setActiveRoutes(routesData);
              setSelectedRouteIndex(0);
              setIsFollowingUser(false); // Zoom out to show route
            }
          } catch (e) {
            console.warn('Auto-routing failed', e);
          }
        }
        
        locationSubscription = await watchLocation((newLoc) => {
          setCurrentLocation(newLoc);
          if (newLoc.heading !== undefined) {
            setGpsHeading(newLoc.heading);
          }
          if (isFollowingUserRef.current) {
             mapRef.current?.flyTo(newLoc);
          }
        });

        compassSubscription = await watchCompassHeading((heading) => {
          setDeviceHeading(heading);
        });

      } catch (e) {
        console.warn('Location/Sensor init failed', e);
      }
    };
    initLocationAndSensors();
    
    return () => {
      if (locationSubscription) locationSubscription.remove();
      if (compassSubscription) compassSubscription.remove();
    };
  }, []); // Empty dependency array prevents restarting the watcher!

  // Update bottom sheet when selected route changes
  useEffect(() => {
    if (activeRoutes.length > 0 && activeRoutes[selectedRouteIndex]) {
      const selectedRoute = activeRoutes[selectedRouteIndex];
      setSheetData(prev => ({
        ...prev,
        distance: `${(selectedRoute.distance / 1000).toFixed(1)} km`,
        eta: `${Math.ceil(selectedRoute.duration / 60)} min`
      }));
    }
  }, [selectedRouteIndex, activeRoutes]);

  // Handlers
  const handleZoomIn = () => {};
  const handleZoomOut = () => {};

  const handleLocateUser = () => {
    setIsFollowingUser(true);
    locateUser();
  };

  const handleRegionChange = () => {
    if (isFollowingUserRef.current) {
      setIsFollowingUser(false);
    }
  };

  const handleMapLongPress = async (coords: Coordinates) => {
    try {
      const address = await reverseGeocode(coords);
      const newMarker: MapMarkerData = {
        id: `pin-${Date.now()}`,
        coordinate: coords,
        title: 'Dropped Pin',
        description: address,
        type: 'custom',
      };
      setMarkers([newMarker]); 
      
      setSheetData({
        title: 'Dropped Pin',
        subtitle: address,
        targetCoords: coords,
      });
      setSheetVisible(true);
      mapRef.current?.flyTo(coords);
    } catch (e) {
      console.warn('Geocoding failed');
    }
  };

  const handleSearchResult = (result: SearchResult) => {
    const newMarker: MapMarkerData = {
      id: result.id,
      coordinate: result.coordinate,
      title: result.name,
      description: result.address,
      type: 'custom',
    };
    setMarkers([newMarker]);
    mapRef.current?.flyTo(result.coordinate, 16);
    
    setSheetData({
      title: result.name,
      subtitle: result.address,
      targetCoords: result.coordinate,
    });
    setSheetVisible(true);
  };

  const handleNavigate = async (mode: 'driving-car' | 'foot-walking' | 'cycling-regular' = 'driving-car') => {
    if (!currentLocation || !sheetData.targetCoords) return;
    try {
      const routesData = await getRoute(currentLocation, sheetData.targetCoords, mode);
      if (routesData && routesData.length > 0) {
        setActiveRoutes(routesData);
        setSelectedRouteIndex(0);
        setIsNavigating(true);
        setIsFollowingUser(true); // Lock map to user during navigation
        mapRef.current?.flyTo(currentLocation, 18); // Zoom in
      } else {
        Alert.alert('Route not found', 'Could not calculate directions.');
      }
    } catch (e) {
      Alert.alert('Error', 'Failed to calculate route.');
    }
  };

  const handleShare = () => {
    Alert.alert('Share', `Sharing location: ${sheetData.title}`);
  };

  return (
    <View style={styles.container}>
      {/* Custom Header */}
      <View style={styles.headerContainer}>
        <SafeAreaView edges={['top']} />
        <View style={styles.headerRow}>
          <TouchableOpacity 
            style={styles.backButton}
            onPress={() => navigation.goBack()}
          >
            <MaterialIcons name="arrow-back" size={24} color="#5B2A8C" />
          </TouchableOpacity>
          
          {showHeaderTitle && (
            <Animated.View entering={FadeInUp} exiting={FadeOutUp} style={styles.titleContainer}>
              <Text style={styles.headerTitle}>Safety Map</Text>
            </Animated.View>
          )}
        </View>
      </View>

      {!isNavigating && (
        <SearchBar 
          onSelectResult={handleSearchResult} 
          currentLocation={currentLocation} 
          headerHidden={!showHeaderTitle}
        />
      )}
      
      <LeafletMap
        ref={mapRef}
        currentLocation={currentLocation}
        theme={currentTheme}
        markers={markers}
        routes={activeRoutes}
        selectedRouteIndex={selectedRouteIndex}
        transportMode={transportMode}
        heading={gpsHeading}
        compassHeading={deviceHeading}
        onMapLongPress={handleMapLongPress}
        onRegionChange={handleRegionChange}
        onRoutePress={setSelectedRouteIndex}
      />

      {!isNavigating && (
        <FloatingControls
          isFollowingUser={isFollowingUser}
          onLocateUser={handleLocateUser}
          onZoomIn={handleZoomIn}
          onZoomOut={handleZoomOut}
          onToggleThemeSelector={() => setIsThemeSelectorVisible(true)}
        />
      )}

      <MyLocationButton
        onPress={handleLocateUser}
        isLoading={isLocating}
        isTracking={isTracking || isFollowingUser}
      />

      {!isNavigating && (
        <BottomSheet
          visible={sheetVisible}
          title={sheetData.title}
          subtitle={sheetData.subtitle}
          distance={sheetData.distance}
          eta={sheetData.eta}
          transportMode={transportMode}
          setTransportMode={setTransportMode}
          onClose={() => {
            setSheetVisible(false);
            setActiveRoutes([]);
            setMarkers([]);
          }}
          onNavigate={handleNavigate}
        />
      )}

      {isNavigating && (
        <Animated.View entering={FadeInUp} exiting={FadeOutUp} style={styles.navOverlay}>
          <View style={styles.navInfo}>
            <Text style={styles.navEta}>{sheetData.eta}</Text>
            <Text style={styles.navDistance}>{sheetData.distance}</Text>
          </View>
          <TouchableOpacity 
            style={styles.exitNavButton}
            onPress={() => {
              setIsNavigating(false);
              setActiveRoutes([]);
              setSheetVisible(false);
              mapRef.current?.flyTo(currentLocation || { latitude: 0, longitude: 0 }, 15);
            }}
          >
            <MaterialIcons name="close" size={28} color="#fff" />
            <Text style={styles.exitNavText}>Exit</Text>
          </TouchableOpacity>
        </Animated.View>
      )}

      <MapThemeSelector
        visible={isThemeSelectorVisible}
        currentTheme={currentTheme}
        onSelectTheme={(theme) => {
          setCurrentTheme(theme);
          setIsThemeSelectorVisible(false);
          mapRef.current?.setTheme(theme);
        }}
        onClose={() => setIsThemeSelectorVisible(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  headerContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 20,
    backgroundColor: 'transparent',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 56,
    paddingHorizontal: 8,
  },
  backButton: {
    padding: 8,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.8)',
    zIndex: 21,
  },
  titleContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 19,
  },
  headerTitle: {
    fontSize: 20,
    fontFamily: 'Inter_600SemiBold',
    color: '#5B2A8C',
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    paddingHorizontal: 16,
    paddingVertical: 4,
    borderRadius: 16,
    overflow: 'hidden',
  },
  navOverlay: {
    position: 'absolute',
    bottom: 24,
    left: 24,
    right: 24,
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 8,
    zIndex: 30,
  },
  navInfo: {
    flex: 1,
  },
  navEta: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#34A853',
    marginBottom: 4,
  },
  navDistance: {
    fontSize: 16,
    color: '#666',
  },
  exitNavButton: {
    backgroundColor: '#EF4444',
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 24,
  },
  exitNavText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
    marginLeft: 4,
  },
});
