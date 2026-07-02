import { API_ENDPOINTS } from '../../utils/map/constants';
import { SearchResult, Coordinates } from '../../utils/map/types';

export const searchPlaces = async (query: string, location?: Coordinates): Promise<SearchResult[]> => {
  if (!query) return [];
  try {
    let url = `${API_ENDPOINTS.photon}?q=${encodeURIComponent(query)}&limit=10`;
    if (location) {
      url += `&lat=${location.latitude}&lon=${location.longitude}`;
    }
    
    const response = await fetch(url);
    if (!response.ok) throw new Error('Search failed');
    const data = await response.json();
    
    return data.features.map((feature: any) => ({
      id: feature.properties.osm_id?.toString() || Math.random().toString(),
      name: feature.properties.name || 'Unknown',
      address: [feature.properties.street, feature.properties.city, feature.properties.state].filter(Boolean).join(', '),
      coordinate: {
        latitude: feature.geometry.coordinates[1],
        longitude: feature.geometry.coordinates[0],
      },
      type: feature.properties.osm_value,
    }));
  } catch (error) {
    console.error('Search error:', error);
    return [];
  }
};
