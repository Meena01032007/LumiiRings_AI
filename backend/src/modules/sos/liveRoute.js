import express from 'express';
import { liveTrackingStore } from './liveTrackingStore.js';
import { env } from '../../config/env.js';

const router = express.Router();

router.get('/:alertId', (req, res) => {
  const alertId = req.params.alertId;
  const session = liveTrackingStore.getSession(alertId);

  // We still render the page even if session is not in memory (might have been restarted),
  // because Supabase Realtime will still work for new location broadcasts.
  
  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>Live SOS Tracking</title>
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" crossorigin="" />
  <style>
    html, body, #map { height: 100%; margin: 0; padding: 0; background: #f2efe8; font-family: Arial, sans-serif; }
    .status-panel { position: absolute; top: 10px; left: 10px; z-index: 1000; background: rgba(255, 255, 255, 0.9); padding: 15px; border-radius: 8px; box-shadow: 0 2px 10px rgba(0,0,0,0.2); }
    .status-panel h3 { margin: 0 0 10px 0; color: #d32f2f; }
    .status-panel p { margin: 5px 0; font-size: 14px; }
  </style>
</head>
<body>
  <div class="status-panel">
    <h3>🚨 SOS ACTIVE</h3>
    <p><strong>Alert ID:</strong> ${alertId}</p>
    <p><strong>Last Updated:</strong> <span id="last-updated">Waiting...</span></p>
  </div>
  <div id="map"></div>

  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" crossorigin=""></script>
  <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
  <script>
    const supabaseUrl = '${env.SUPABASE_URL}';
    const supabaseKey = '${env.SUPABASE_KEY}'; // Assuming it's safe to expose anon key or we can just use it for realtime
    const alertId = '${alertId}';
    
    // Initial payload from server if available
    const initialSession = ${JSON.stringify(session || null)};

    const supabase = supabase.createClient(supabaseUrl, supabaseKey);

    const map = L.map('map').setView([0, 0], 2);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors'
    }).addTo(map);

    let userMarker = null;
    let destMarker = null;
    let polyline = null;

    function updateMap(lat, lng, destination) {
      const latlng = [lat, lng];
      
      if (!userMarker) {
        userMarker = L.circleMarker(latlng, { radius: 8, color: '#bd3a2d', fillColor: '#bd3a2d', fillOpacity: 1 }).addTo(map).bindTooltip('Live location');
        map.setView(latlng, 15);
      } else {
        userMarker.setLatLng(latlng);
      }

      if (destination && destination.latitude && destination.longitude) {
        const destLatLng = [destination.latitude, destination.longitude];
        if (!destMarker) {
          destMarker = L.circleMarker(destLatLng, { radius: 7, color: '#13835f', fillColor: '#13835f', fillOpacity: 1 }).addTo(map).bindTooltip(destination.name || 'Destination');
        }
        
        if (polyline) map.removeLayer(polyline);
        polyline = L.polyline([latlng, destLatLng], { color: '#2451b7', weight: 5 }).addTo(map);
        
        map.fitBounds([latlng, destLatLng], { padding: [50, 50] });
      } else {
        map.setView(latlng);
      }
      
      document.getElementById('last-updated').innerText = new Date().toLocaleTimeString();
    }

    if (initialSession && initialSession.currentLocation) {
      updateMap(initialSession.currentLocation.latitude, initialSession.currentLocation.longitude, initialSession.destination);
    }

    const channel = supabase.channel('sos-' + alertId);
    channel.on('broadcast', { event: 'location_update' }, payload => {
      console.log('Received location update:', payload);
      if (payload.payload) {
        updateMap(payload.payload.latitude, payload.payload.longitude, initialSession?.destination);
      }
    }).subscribe();
  </script>
</body>
</html>
  `;

  res.send(html);
});

export default router;
