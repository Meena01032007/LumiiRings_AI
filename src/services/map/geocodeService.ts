import { API_ENDPOINTS } from '../../utils/map/constants';
import { Coordinates } from '../../utils/map/types';

export const reverseGeocode = async (coords: Coordinates): Promise<string> => {
  try {
    const url = `${API_ENDPOINTS.nominatimReverse}?format=json&lat=${coords.latitude}&lon=${coords.longitude}`;
    const response = await fetch(url, { headers: { 'User-Agent': 'Lumiiring/1.0' }});
    if (!response.ok) throw new Error('Geocoding failed');
    const data = await response.json();
    return data.display_name || 'Unknown location';
  } catch (error) {
    console.error('Geocoding error:', error);
    return 'Unknown location';
  }
};
