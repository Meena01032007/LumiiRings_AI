import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { MaterialIcons, FontAwesome5 } from '@expo/vector-icons';
import Animated, { SlideInDown, SlideOutDown } from 'react-native-reanimated';

interface BottomSheetProps {
  visible: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  onNavigate?: (mode: 'driving-car' | 'foot-walking' | 'cycling-regular') => void;
  distance?: string;
  eta?: string;
  transportMode: 'driving-car' | 'foot-walking' | 'cycling-regular';
  setTransportMode: (mode: 'driving-car' | 'foot-walking' | 'cycling-regular') => void;
}

export default function BottomSheet({ visible, title, subtitle, onClose, onNavigate, distance, eta, transportMode, setTransportMode }: BottomSheetProps) {
  if (!visible) return null;

  return (
    <Animated.View entering={SlideInDown} exiting={SlideOutDown} style={styles.container}>
      <View style={styles.handle} />
      <TouchableOpacity style={styles.closeButton} onPress={onClose}>
        <MaterialIcons name="close" size={24} color="#666" />
      </TouchableOpacity>
      
      <Text style={styles.title} numberOfLines={1}>{title}</Text>
      {subtitle && <Text style={styles.subtitle} numberOfLines={2}>{subtitle}</Text>}
      
      {(distance || eta) && (
        <View style={styles.infoRow}>
          <MaterialIcons name={transportMode === 'foot-walking' ? 'directions-walk' : transportMode === 'cycling-regular' ? 'directions-bike' : 'directions-car'} size={18} color="#34A853" style={{marginRight: 4}} />
          {distance && <Text style={styles.infoText}>{distance}</Text>}
          {distance && eta && <Text style={styles.infoText}> • </Text>}
          {eta && <Text style={styles.infoText}>{eta}</Text>}
        </View>
      )}

      {onNavigate && (
        <View style={styles.transportModes}>
          <TouchableOpacity 
            style={[styles.modeButton, transportMode === 'driving-car' && styles.activeMode]} 
            onPress={() => setTransportMode('driving-car')}>
            <MaterialIcons name="directions-car" size={24} color={transportMode === 'driving-car' ? '#fff' : '#666'} />
          </TouchableOpacity>
          <TouchableOpacity 
            style={[styles.modeButton, transportMode === 'cycling-regular' && styles.activeMode]} 
            onPress={() => setTransportMode('cycling-regular')}>
            <MaterialIcons name="directions-bike" size={24} color={transportMode === 'cycling-regular' ? '#fff' : '#666'} />
          </TouchableOpacity>
          <TouchableOpacity 
            style={[styles.modeButton, transportMode === 'foot-walking' && styles.activeMode]} 
            onPress={() => setTransportMode('foot-walking')}>
            <MaterialIcons name="directions-walk" size={24} color={transportMode === 'foot-walking' ? '#fff' : '#666'} />
          </TouchableOpacity>
        </View>
      )}

      <View style={styles.actionRow}>
        {onNavigate && (
          <TouchableOpacity style={[styles.actionButton, styles.primaryAction]} onPress={() => onNavigate(transportMode as any)}>
            <MaterialIcons name="directions" size={24} color="#fff" />
            <Text style={styles.primaryActionText}>Directions</Text>
          </TouchableOpacity>
        )}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#fff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    paddingTop: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 10,
    zIndex: 20,
  },
  handle: {
    width: 40,
    height: 5,
    backgroundColor: '#ccc',
    borderRadius: 3,
    alignSelf: 'center',
    marginBottom: 16,
  },
  closeButton: {
    position: 'absolute',
    top: 16,
    right: 16,
    padding: 4,
  },
  title: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#333',
    paddingRight: 32,
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
    color: '#666',
    marginBottom: 12,
  },
  infoRow: {
    flexDirection: 'row',
    marginBottom: 16,
  },
  infoText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#34A853',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 24,
    backgroundColor: '#E8F0FE',
  },
  primaryAction: {
    backgroundColor: '#4285F4',
  },
  primaryActionText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
    marginLeft: 8,
  },
  actionText: {
    color: '#4285F4',
    fontSize: 16,
    fontWeight: 'bold',
    marginLeft: 8,
  },
  transportModes: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 16,
    marginTop: 8,
    backgroundColor: '#f5f5f5',
    borderRadius: 12,
    padding: 4,
  },
  modeButton: {
    padding: 8,
    borderRadius: 8,
    flex: 1,
    alignItems: 'center',
  },
  activeMode: {
    backgroundColor: '#4285F4',
  },
});
