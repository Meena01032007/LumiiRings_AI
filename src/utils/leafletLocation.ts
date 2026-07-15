export interface LocationPayload {
  latitude: number;
  longitude: number;
  accuracy?: number;
  heading?: number;
}

/**
 * Generates the HTML string for a Google Maps-style blue circular marker with outer glow and white border.
 */
export const generateGoogleMarkerHtml = (heading?: number): string => {
  const rotation = typeof heading === 'number' && !isNaN(heading) ? heading : 0;
  const hasHeading = typeof heading === 'number' && !isNaN(heading) && heading >= 0;

  return `
    <div style="
      position: relative;
      width: 28px;
      height: 28px;
      display: flex;
      align-items: center;
      justify-content: center;
      transform: rotate(${rotation}deg);
      transition: transform 0.4s ease-out;
    ">
      <!-- Soft outer blue glow -->
      <div style="
        position: absolute;
        width: 28px;
        height: 28px;
        background: rgba(66, 133, 244, 0.25);
        border-radius: 50%;
        box-shadow: 0 0 10px rgba(66, 133, 244, 0.6);
      "></div>
      <!-- White border circle -->
      <div style="
        position: absolute;
        width: 18px;
        height: 18px;
        background: #FFFFFF;
        border-radius: 50%;
        box-shadow: 0 1px 3px rgba(0,0,0,0.3);
      "></div>
      <!-- Blue circular dot -->
      <div style="
        position: absolute;
        width: 12px;
        height: 12px;
        background: #4285F4;
        border-radius: 50%;
      "></div>
      ${
        hasHeading
          ? `<div style="
              position: absolute;
              top: 0px;
              width: 0;
              height: 0;
              border-left: 4px solid transparent;
              border-right: 4px solid transparent;
              border-bottom: 6px solid #4285F4;
            "></div>`
          : ''
      }
    </div>
  `.replace(/\s+/g, ' ').trim();
};

/**
 * Returns a JS script string to inject into Leaflet WebView to smoothly flyTo a coordinate.
 */
export const injectFlyToScript = (
  latitude: number,
  longitude: number,
  zoom: number = 18,
  duration: number = 1.5
): string => {
  return `
    (function() {
      if (typeof map !== 'undefined' && map) {
        map.flyTo([${latitude}, ${longitude}], ${zoom}, {
          duration: ${duration}
        });
      }
    })();
    true;
  `;
};

/**
 * Returns a JS script string to inject into Leaflet WebView to create or update the Google Maps marker and accuracy circle.
 */
export const injectUpdateMyLocationScript = (payload: LocationPayload): string => {
  const { latitude, longitude, accuracy, heading } = payload;
  const markerHtml = generateGoogleMarkerHtml(heading).replace(/'/g, "\\'");

  return `
    (function() {
      if (typeof map === 'undefined' || !map) return;

      var lat = ${latitude};
      var lng = ${longitude};
      var acc = ${typeof accuracy === 'number' && !isNaN(accuracy) ? accuracy : 0};

      var icon = L.divIcon({
        className: 'google-location-marker',
        html: '${markerHtml}',
        iconSize: [28, 28],
        iconAnchor: [14, 14]
      });

      // Create or update marker without duplicates
      if (typeof window.myGoogleLocationMarker !== 'undefined' && window.myGoogleLocationMarker) {
        window.myGoogleLocationMarker.setLatLng([lat, lng]);
        window.myGoogleLocationMarker.setIcon(icon);
      } else {
        window.myGoogleLocationMarker = L.marker([lat, lng], {
          icon: icon,
          zIndexOffset: 3000
        }).addTo(map);
      }

      // Create or update accuracy circle
      if (acc > 0) {
        if (typeof window.myGoogleAccuracyCircle !== 'undefined' && window.myGoogleAccuracyCircle) {
          window.myGoogleAccuracyCircle.setLatLng([lat, lng]);
          window.myGoogleAccuracyCircle.setRadius(acc);
        } else {
          window.myGoogleAccuracyCircle = L.circle([lat, lng], {
            radius: acc,
            color: '#4285F4',
            weight: 1,
            opacity: 0.3,
            fillColor: '#4285F4',
            fillOpacity: 0.15
          }).addTo(map);
        }
      }
    })();
    true;
  `;
};
