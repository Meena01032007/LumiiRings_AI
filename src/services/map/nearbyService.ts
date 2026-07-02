import { API_ENDPOINTS } from '../../utils/map/constants';
import { Coordinates, SearchResult } from '../../utils/map/types';

export const getNearbyPlaces = async (coords: Coordinates, type: string, radius = 5000): Promise<SearchResult[]> => {
  try {
    let nodeType = '';
    switch (type) {
      case 'hospital': nodeType = 'node["amenity"="hospital"]'; break;
      case 'police': nodeType = 'node["amenity"="police"]'; break;
      case 'atm': nodeType = 'node["amenity"="atm"]'; break;
      default: nodeType = `node["amenity"="${type}"]`;
    }

    const query = `
      [out:json];
      ${nodeType}(around:${radius},${coords.latitude},${coords.longitude});
      out 20;
    `;
    
    const response = await fetch(API_ENDPOINTS.overpass, {
      method: 'POST',
      body: query,
    });
    
    if (!response.ok) throw new Error('Overpass query failed');
    const data = await response.json();
    
    return data.elements.map((el: any) => ({
      id: el.id.toString(),
      name: el.tags.name || type,
      address: '',
      coordinate: { latitude: el.lat, longitude: el.lon },
      type,
    }));
  } catch (error) {
    console.error('Nearby places error:', error);
    return [];
  }
};
