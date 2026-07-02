import React, { useMemo } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';

const escapeScriptContent = (value) =>
  JSON.stringify(value).replace(/<\//g, '<\\/');

const buildHtml = ({
  region,
  routeTrack,
  plannedRoute,
  start,
  destination,
  currentLocation,
  riskZoneActive,
  sourceLabel,
  destinationLabel,
  tileTemplate,
  attribution,
}) => `
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta
      name="viewport"
      content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no"
    />
    <link
      rel="stylesheet"
      href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
      integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY="
      crossorigin=""
    />
    <style>
      html, body, #map {
        height: 100%;
        margin: 0;
        padding: 0;
        background: #f2efe8;
      }

      .leaflet-container {
        font-family: Arial, sans-serif;
      }
      .custom-locator-pin {
        background: transparent;
        border: none;
      }
    </style>
  </head>
  <body>
    <div id="map"></div>
    <script
      src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"
      integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo="
      crossorigin=""
    ></script>
    <script>
      const payload = ${escapeScriptContent({
        region,
        routeTrack,
        plannedRoute,
        start,
        destination,
        currentLocation,
        riskZoneActive,
        sourceLabel,
        destinationLabel,
        tileTemplate,
        attribution,
      })};

      if (!payload.tileTemplate) {
        document.body.innerHTML =
          '<div style="padding:16px;font-family:Arial,sans-serif;color:#7f231b;">Map tiles are not configured.</div>';
        throw new Error('Missing tileTemplate for map rendering.');
      }

      const map = L.map('map', {
        zoomControl: false,
        attributionControl: true,
      });

      L.control.zoom({ position: 'bottomright' }).addTo(map);

      L.tileLayer(payload.tileTemplate, {
        maxZoom: 19,
        attribution: payload.attribution,
      }).addTo(map);

      const pointToLatLng = (point) => [point.latitude, point.longitude];

      const displayRoute =
        payload.plannedRoute.length > 1 ? payload.plannedRoute : payload.routeTrack;

      if (displayRoute.length > 1) {
        L.polyline(displayRoute.map(pointToLatLng), {
          color: '#2451b7',
          weight: 5,
        }).addTo(map);
      }

      const redLocatorSvg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="32" height="32" style="filter: drop-shadow(0px 2px 4px rgba(0,0,0,0.4));"><path fill="#EF4444" stroke="#FFFFFF" stroke-width="1.5" d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg>';
      const greenLocatorSvg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="32" height="32" style="filter: drop-shadow(0px 2px 4px rgba(0,0,0,0.4));"><path fill="#10B981" stroke="#FFFFFF" stroke-width="1.5" d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg>';

      const redIcon = L.divIcon({ className: 'custom-locator-pin', html: redLocatorSvg, iconSize: [32, 32], iconAnchor: [16, 32], popupAnchor: [0, -32] });
      const greenIcon = L.divIcon({ className: 'custom-locator-pin', html: greenLocatorSvg, iconSize: [32, 32], iconAnchor: [16, 32], popupAnchor: [0, -32] });

      if (payload.start) {
        L.marker(pointToLatLng(payload.start), { icon: redIcon }).addTo(map).bindTooltip(payload.sourceLabel || 'Source', {
          permanent: true,
          direction: 'top',
          offset: [0, -32],
        });
      }

      if (payload.destination) {
        L.marker(pointToLatLng(payload.destination), { icon: greenIcon }).addTo(map).bindTooltip(payload.destinationLabel || 'Destination', {
          permanent: true,
          direction: 'top',
          offset: [0, -32],
        });
      }

      if (payload.currentLocation) {
        L.marker(pointToLatLng(payload.currentLocation), { icon: redIcon }).addTo(map).bindTooltip('Live location');
      }

      if (payload.riskZoneActive && payload.currentLocation) {
        L.circle(pointToLatLng(payload.currentLocation), {
          radius: 300,
          color: 'rgba(189, 58, 45, 0.45)',
          fillColor: 'rgba(189, 58, 45, 0.16)',
          fillOpacity: 0.45,
          weight: 2,
        }).addTo(map);
      }

      map.setView([payload.region.latitude, payload.region.longitude], 15);
      const southWest = [
        payload.region.latitude - payload.region.latitudeDelta / 2,
        payload.region.longitude - payload.region.longitudeDelta / 2,
      ];
      const northEast = [
        payload.region.latitude + payload.region.latitudeDelta / 2,
        payload.region.longitude + payload.region.longitudeDelta / 2,
      ];
      map.fitBounds([southWest, northEast], { padding: [24, 24] });
    </script>
  </body>
</html>
`;

export default function OpenStreetMapView(props) {
  const source = useMemo(() => ({ html: buildHtml(props) }), [props]);

  if (Platform.OS === 'web') {
    return <View style={styles.webFallback} />;
  }

  return (
    <WebView
      originWhitelist={['*']}
      source={source}
      style={styles.map}
      javaScriptEnabled
      domStorageEnabled
      scrollEnabled={false}
      overScrollMode="never"
      nestedScrollEnabled={false}
      onError={({ nativeEvent }) => {
        console.warn('OpenStreetMapView WebView error:', nativeEvent);
      }}
    />
  );
}

const styles = StyleSheet.create({
  map: {
    flex: 1,
    backgroundColor: '#f2efe8',
  },
  webFallback: {
    flex: 1,
  },
});
