export interface Coordinates {
  latitude: number;
  longitude: number;
  accuracy?: number;
  heading?: number;
  altitude?: number;
  speed?: number;
}

export interface MapRegion extends Coordinates {
  latitudeDelta?: number;
  longitudeDelta?: number;
}

export interface MapMarkerData {
  id: string;
  coordinate: Coordinates;
  title: string;
  description?: string;
  type: 'user' | 'hospital' | 'police' | 'safe_zone' | 'danger_zone' | 'sos' | 'custom';
  iconUrl?: string;
}

export interface RouteData {
  id?: string;
  coordinates: Coordinates[];
  distance: number; // in meters
  duration: number; // in seconds
  steps: any[];
}

export interface SearchResult {
  id: string;
  name: string;
  address: string;
  coordinate: Coordinates;
  type?: string;
}
