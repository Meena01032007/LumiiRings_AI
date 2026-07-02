import { API_ENDPOINTS, ORS_API_KEY } from '../../utils/map/constants';
import { Coordinates, RouteData } from '../../utils/map/types';

export const getRoute = async (start: Coordinates, end: Coordinates, profile: 'driving-car' | 'foot-walking' | 'cycling-regular' = 'driving-car'): Promise<RouteData[]> => {
  try {
    // Map ORS profiles to OSRM profiles
    const osrmProfile = profile === 'foot-walking' ? 'walking' : (profile === 'cycling-regular' ? 'cycling' : 'driving');
    const url = `http://router.project-osrm.org/route/v1/${osrmProfile}/${start.longitude},${start.latitude};${end.longitude},${end.latitude}?overview=full&geometries=geojson&alternatives=true`;
    
    const response = await fetch(url);
    
    if (!response.ok) {
      const errorText = await response.text();
      console.error(`OSRM API Error (${response.status}):`, errorText);
      throw new Error(`Failed to fetch route: ${response.status} ${response.statusText}`);
    }
    const data = await response.json();
    
    if (data.code === 'Ok' && data.routes && data.routes.length > 0) {
      return data.routes.map((route: any, index: number) => {
        // OSRM returns coordinates as [longitude, latitude]
        const coordinates = route.geometry.coordinates.map((coord: number[]) => ({
          longitude: coord[0],
          latitude: coord[1],
        }));
        
        return {
          id: `route-${index}`,
          coordinates,
          distance: route.distance || 0, // meters
          duration: route.duration || 0, // seconds
          steps: [], // OSRM steps omitted for brevity in demo server
        };
      });
    }
    return [];
  } catch (error) {
    console.error('Error fetching route (OSRM):', error);
    return [];
  }
};

