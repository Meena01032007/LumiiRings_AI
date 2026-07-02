import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Modal } from 'react-native';
import { MAP_THEMES } from '../../utils/map/constants';

interface MapThemeSelectorProps {
  visible: boolean;
  currentTheme: string;
  onSelectTheme: (themeKey: string) => void;
  onClose: () => void;
}

export default function MapThemeSelector({ visible, currentTheme, onSelectTheme, onClose }: MapThemeSelectorProps) {
  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="fade">
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={onClose}>
        <View style={styles.container}>
          <Text style={styles.title}>Map Type</Text>
          {Object.keys(MAP_THEMES).map((key) => (
            <TouchableOpacity 
              key={key} 
              style={styles.option} 
              onPress={() => onSelectTheme(key)}
            >
              <Text style={[styles.optionText, currentTheme === key && styles.selectedText]}>
                {key.charAt(0).toUpperCase() + key.slice(1)}
              </Text>
              {currentTheme === key && <View style={styles.dot} />}
            </TouchableOpacity>
          ))}
        </View>
      </TouchableOpacity>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.3)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  container: {
    width: 250,
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 8,
  },
  title: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 12,
  },
  option: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#eee',
  },
  optionText: {
    fontSize: 16,
    color: '#333',
  },
  selectedText: {
    color: '#4285F4',
    fontWeight: 'bold',
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#4285F4',
  },
});
