import React, { useEffect, useRef, forwardRef, useImperativeHandle } from 'react';
import { View, StyleSheet, Platform, Text } from 'react-native';
import { WebView } from 'react-native-webview';
import { MAP_THEMES } from '../../utils/map/constants';
import { ICONS } from '../../utils/map/icons';
import { Coordinates, MapMarkerData, RouteData } from '../../utils/map/types';

interface LeafletMapProps {
  currentLocation?: Coordinates;
  theme?: string;
  markers?: MapMarkerData[];
  routes?: RouteData[];
  selectedRouteIndex?: number;
  transportMode?: 'driving-car' | 'foot-walking' | 'cycling-regular';
  heading?: number;
  compassHeading?: number;
  onMapReady?: () => void;
  onMapPress?: (coords: Coordinates) => void;
  onMapLongPress?: (coords: Coordinates) => void;
  onMarkerPress?: (markerId: string) => void;
  onRegionChange?: (region: any) => void;
  onRoutePress?: (index: number) => void;
}

export interface LeafletMapRef {
  flyTo: (coords: Coordinates, zoom?: number, duration?: number) => void;
  injectJavaScript: (script: string) => void;
  setTheme: (themeKey: string) => void;
  drawRoutes: (routes: RouteData[], selectedIndex: number) => void;
  clearRoutes: () => void;
}

const escapeString = (str: string) => str.replace(/'/g, "\\'").replace(/\n/g, '\\n');

const generateHtml = (theme: string, initialLocation?: Coordinates) => `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" crossorigin=""/>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" crossorigin=""></script>
  <style>
    body { padding: 0; margin: 0; }
    html, body, #map { height: 100%; width: 100%; }
    .custom-icon { background: transparent; border: none; }
    /* Smooth CSS transition for marker movement and rotation */
    .user-marker-icon { 
      background: transparent; 
      border: none;
      transition: transform 1.5s linear; 
    }
    .leaflet-control-attribution { display: none; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script>
    var map = L.map('map', { zoomControl: false, tap: false });
    var currentTileLayer = null;
    var markersLayer = L.layerGroup().addTo(map);
    var routeLayer = L.layerGroup().addTo(map);
    var userMarker = null;

    var ICONS = {
      redPin: '${escapeString(ICONS.redPinSvg)}',
      greenPin: '${escapeString(ICONS.greenPinSvg)}',
      blueDot: '${escapeString(ICONS.blueDotSvg)}',
      car: '${escapeString(ICONS.carSvg)}',
      bike: '${escapeString(ICONS.bikeSvg)}',
      walk: '${escapeString(ICONS.walkSvg)}'
    };

    function setTheme(url) {
      if (currentTileLayer) map.removeLayer(currentTileLayer);
      currentTileLayer = L.tileLayer(url, { maxZoom: 19 }).addTo(map);
    }

    setTheme('${MAP_THEMES[theme as keyof typeof MAP_THEMES] || MAP_THEMES.standard}');
    
    map.setView([${initialLocation?.latitude || 0}, ${initialLocation?.longitude || 0}], ${initialLocation ? 15 : 2});

    function sendToRN(type, payload) {
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify({ type, payload }));
      }
    }

    map.on('click', function(e) { sendToRN('onMapPress', { latitude: e.latlng.lat, longitude: e.latlng.lng }); });
    map.on('contextmenu', function(e) { sendToRN('onMapLongPress', { latitude: e.latlng.lat, longitude: e.latlng.lng }); });
    map.on('moveend', function() { sendToRN('onRegionChange', map.getCenter()); });

    window.updateUserLocation = function(lat, lng, mode, heading, accuracy, isNavigatingRoute) {
      var iconHtml;
      if (isNavigatingRoute && mode === 'driving-car') iconHtml = ICONS.car;
      else if (isNavigatingRoute && mode === 'cycling-regular') iconHtml = ICONS.bike;
      else if (isNavigatingRoute && mode === 'foot-walking') iconHtml = ICONS.walk;
      else {
        iconHtml = '<div style="position: relative; width: 28px; height: 28px; display: flex; align-items: center; justify-content: center;"><div style="position: absolute; width: 28px; height: 28px; background: rgba(66, 133, 244, 0.25); border-radius: 50%; box-shadow: 0 0 10px rgba(66, 133, 244, 0.6);"></div><div style="position: absolute; width: 18px; height: 18px; background: #FFFFFF; border-radius: 50%; box-shadow: 0 1px 3px rgba(0,0,0,0.3);"></div><div style="position: absolute; width: 12px; height: 12px; background: #4285F4; border-radius: 50%;"></div>' + (typeof heading === 'number' && !isNaN(heading) && heading >= 0 ? '<div style="position: absolute; top: 0px; width: 0; height: 0; border-left: 4px solid transparent; border-right: 4px solid transparent; border-bottom: 6px solid #4285F4;"></div>' : '') + '</div>';
      }

      var rotatedHtml = '<div style="transform: rotate(' + (heading || 0) + 'deg); transition: transform 0.5s ease-out; width: 100%; height: 100%; display: flex; align-items: center; justify-content: center;">' + iconHtml + '</div>';

      var icon = L.divIcon({ 
        className: 'user-marker-icon', 
        html: rotatedHtml, 
        iconSize: [36, 36], 
        iconAnchor: [18, 18] 
      });

      if (userMarker) {
        userMarker.setLatLng([lat, lng]);
        userMarker.setIcon(icon);
      } else {
        userMarker = L.marker([lat, lng], { icon: icon, zIndexOffset: 2000 }).addTo(map);
      }

      if (typeof accuracy === 'number' && accuracy > 0) {
        if (window.myAccuracyCircle) {
          window.myAccuracyCircle.setLatLng([lat, lng]);
          window.myAccuracyCircle.setRadius(accuracy);
        } else {
          window.myAccuracyCircle = L.circle([lat, lng], {
            radius: accuracy,
            color: '#4285F4',
            weight: 1,
            opacity: 0.3,
            fillColor: '#4285F4',
            fillOpacity: 0.15
          }).addTo(map);
        }
      }
    };

    window.flyTo = function(lat, lng, zoom, duration) {
      map.flyTo([lat, lng], zoom || 15, { duration: duration || 1 });
    };

    window.setMarkers = function(markersJson) {
      markersLayer.clearLayers();
      var markers = JSON.parse(markersJson);
      markers.forEach(function(m) {
        var icon = L.divIcon({ className: 'custom-icon', html: ICONS.redPin, iconSize: [36, 36], iconAnchor: [18, 36] });
        var marker = L.marker([m.coordinate.latitude, m.coordinate.longitude], { icon: icon })
          .on('click', function() { sendToRN('onMarkerPress', m.id); });
        markersLayer.addLayer(marker);
      });
    };

    window.drawRoutes = function(routesJson, selectedIndex) {
      routeLayer.clearLayers();
      var routes = JSON.parse(routesJson);
      if (routes && routes.length > 0) {
        var allBounds = L.latLngBounds([]);
        
        // Draw alternatives first so they are under the primary route
        routes.forEach(function(route, index) {
          if (index !== selectedIndex && route.coordinates) {
            var latlngs = route.coordinates.map(function(c) { return [c.latitude, c.longitude]; });
            var poly = L.polyline(latlngs, { color: '#9AA0A6', weight: 5, opacity: 0.8 }).addTo(routeLayer);
            allBounds.extend(poly.getBounds());
            
            poly.on('click', function(e) {
              L.DomEvent.stopPropagation(e);
              sendToRN('onRoutePress', index);
            });
          }
        });
        
        // Draw primary route on top
        var primaryRoute = routes[selectedIndex];
        if (primaryRoute && primaryRoute.coordinates) {
          var latlngs = primaryRoute.coordinates.map(function(c) { return [c.latitude, c.longitude]; });
          var poly = L.polyline(latlngs, { color: '#4285F4', weight: 6, opacity: 1 }).addTo(routeLayer);
          allBounds.extend(poly.getBounds());
        }
        
        map.fitBounds(allBounds, { padding: [50, 50] });
      }
    };

    window.clearRoutes = function() {
      routeLayer.clearLayers();
    };

    sendToRN('onMapReady', {});
  </script>
</body>
</html>
`;

const LeafletMap = forwardRef<LeafletMapRef, LeafletMapProps>(({
  currentLocation, theme = 'standard', markers = [], routes = [], selectedRouteIndex = 0, transportMode = 'driving-car', heading = 0, compassHeading = 0, onMapReady, onMapPress, onMapLongPress, onMarkerPress, onRegionChange, onRoutePress
}, ref) => {
  const webViewRef = useRef<WebView>(null);
  const isReady = useRef(false);
  const initialLocation = useRef(currentLocation);
  const initialTheme = useRef(theme);

  useImperativeHandle(ref, () => ({
    flyTo: (coords, zoom, duration) => {
      webViewRef.current?.injectJavaScript(`window.flyTo(${coords.latitude}, ${coords.longitude}, ${zoom}, ${duration || 1.5}); true;`);
    },
    injectJavaScript: (script: string) => {
      webViewRef.current?.injectJavaScript(script);
    },
    setTheme: (themeKey) => {
      const url = MAP_THEMES[themeKey as keyof typeof MAP_THEMES];
      if (url) webViewRef.current?.injectJavaScript(`setTheme('${url}'); true;`);
    },
    drawRoutes: (routesData, selectedIndex) => {
      webViewRef.current?.injectJavaScript(`window.drawRoutes('${JSON.stringify(routesData)}', ${selectedIndex}); true;`);
    },
    clearRoutes: () => {
      webViewRef.current?.injectJavaScript(`window.clearRoutes(); true;`);
    }
  }));

  useEffect(() => {
    if (isReady.current && currentLocation) {
      const acc = currentLocation.accuracy || 0;
      const isNav = routes && routes.length > 0;
      webViewRef.current?.injectJavaScript(`window.updateUserLocation(${currentLocation.latitude}, ${currentLocation.longitude}, '${transportMode}', ${heading || 0}, ${acc}, ${isNav}); true;`);
    }
  }, [currentLocation, transportMode, heading, routes]);

  useEffect(() => {
    if (isReady.current) {
      webViewRef.current?.injectJavaScript(`window.setMarkers('${JSON.stringify(markers)}'); true;`);
    }
  }, [markers]);

  useEffect(() => {
    if (isReady.current) {
      if (routes && routes.length > 0) {
        webViewRef.current?.injectJavaScript(`window.drawRoutes('${JSON.stringify(routes)}', ${selectedRouteIndex}); true;`);
      } else {
        webViewRef.current?.injectJavaScript(`window.clearRoutes(); true;`);
      }
    }
  }, [routes, selectedRouteIndex]);

  const onMessage = (event: any) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      switch (data.type) {
        case 'onMapReady':
          isReady.current = true;
          if (currentLocation) {
            const acc = currentLocation.accuracy || 0;
            const isNav = routes && routes.length > 0;
            webViewRef.current?.injectJavaScript(`window.updateUserLocation(${currentLocation.latitude}, ${currentLocation.longitude}, '${transportMode}', ${heading || 0}, ${acc}, ${isNav}); true;`);
          }
          if (markers.length > 0) {
            webViewRef.current?.injectJavaScript(`window.setMarkers('${JSON.stringify(markers)}'); true;`);
          }
          if (routes && routes.length > 0) {
             webViewRef.current?.injectJavaScript(`window.drawRoutes('${JSON.stringify(routes)}', ${selectedRouteIndex}); true;`);
          }
          onMapReady?.();
          break;
        case 'onMapPress': onMapPress?.(data.payload); break;
        case 'onMapLongPress': onMapLongPress?.(data.payload); break;
        case 'onMarkerPress': onMarkerPress?.(data.payload); break;
        case 'onRegionChange': onRegionChange?.(data.payload); break;
        case 'onRoutePress': onRoutePress?.(data.payload); break;
      }
    } catch (e) {
      console.warn('WebView message parsing error', e);
    }
  };

  return (
    <View style={styles.container}>
      <WebView
        ref={webViewRef}
        originWhitelist={['*']}
        source={{ html: generateHtml(initialTheme.current, initialLocation.current) }}
        style={styles.map}
        onMessage={onMessage}
        javaScriptEnabled
        domStorageEnabled
        scrollEnabled={false}
        scalesPageToFit={Platform.OS !== 'ios'}
      />
      {/* Compass Overlay */}
      <View style={[
        styles.compassContainer,
        (compassHeading > 345 || compassHeading < 15) ? styles.compassContainerNorth : null
      ]}>
        <View style={[styles.compass, { transform: [{ rotate: `${-compassHeading}deg` }] }]}>
          <View style={[styles.compassPoint, styles.compassN]}>
            <View style={styles.compassTextWrapper}>
              <Text style={[styles.compassText, (compassHeading > 345 || compassHeading < 15) ? styles.compassTextNorth : null]}>N</Text>
            </View>
          </View>
          {!(compassHeading > 345 || compassHeading < 15) && (
            <>
              <View style={[styles.compassPoint, styles.compassS]}><View style={styles.compassTextWrapper}><Text style={styles.compassText}>S</Text></View></View>
              <View style={[styles.compassPoint, styles.compassE]}><View style={styles.compassTextWrapper}><Text style={styles.compassText}>E</Text></View></View>
              <View style={[styles.compassPoint, styles.compassW]}><View style={styles.compassTextWrapper}><Text style={styles.compassText}>W</Text></View></View>
            </>
          )}
          <View style={styles.compassCenter} />
        </View>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  container: { flex: 1 },
  map: { flex: 1, backgroundColor: '#f2efe8' },
  compassContainer: {
    position: 'absolute',
    bottom: '40%',
    right: 16,
    width: 44,
    height: 44,
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 4,
    zIndex: 10,
  },
  compassContainerNorth: {
    backgroundColor: 'rgba(52, 168, 83, 0.9)', // Green background
  },
  compass: {
    width: 32,
    height: 32,
    position: 'relative',
  },
  compassPoint: {
    position: 'absolute',
    justifyContent: 'center',
    alignItems: 'center',
  },
  compassTextWrapper: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  compassText: {
    fontSize: 9,
    fontWeight: 'bold',
    color: '#666',
  },
  compassTextNorth: {
    color: '#fff', // White text when facing North
    fontSize: 12,
  },
  compassN: { top: 0, left: 0, right: 0, alignItems: 'center' },
  compassS: { bottom: 0, left: 0, right: 0, alignItems: 'center' },
  compassE: { top: 0, bottom: 0, right: 0, justifyContent: 'center' },
  compassW: { top: 0, bottom: 0, left: 0, justifyContent: 'center' },
  compassCenter: {
    position: 'absolute',
    top: 14,
    left: 14,
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#FF5E5E',
  },
});

export default LeafletMap;
