import React, { useState } from 'react';
import { View, TextInput, TouchableOpacity, FlatList, Text, StyleSheet, Keyboard } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import Animated, { FadeInUp, FadeOutUp, useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { searchPlaces } from '../../services/map/searchService';
import { SearchResult, Coordinates } from '../../utils/map/types';

interface SearchBarProps {
  onSelectResult: (result: SearchResult) => void;
  currentLocation?: Coordinates;
  headerHidden?: boolean;
}

export default function SearchBar({ onSelectResult, currentLocation, headerHidden }: SearchBarProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [isFocused, setIsFocused] = useState(false);

  const handleSearch = async (text: string) => {
    setQuery(text);
    if (text.length > 2) {
      const res = await searchPlaces(text, currentLocation);
      setResults(res);
    } else {
      setResults([]);
    }
  };

  const clearSearch = () => {
    setQuery('');
    setResults([]);
    Keyboard.dismiss();
    setIsFocused(false);
  };

  const animatedStyle = useAnimatedStyle(() => {
    return {
      top: withSpring(headerHidden ? 50 : 80, { damping: 20, stiffness: 90 }),
      marginLeft: withSpring(headerHidden ? 48 : 0, { damping: 20, stiffness: 90 }),
    };
  }, [headerHidden]);

  return (
    <Animated.View entering={FadeInUp} exiting={FadeOutUp} style={[styles.container, animatedStyle]}>
      <View style={styles.searchBox}>
        <MaterialIcons name="search" size={24} color="#666" style={styles.icon} />
        <TextInput
          style={styles.input}
          placeholder="Search here"
          placeholderTextColor="#999"
          value={query}
          onChangeText={handleSearch}
          onFocus={() => setIsFocused(true)}
        />
        {query.length > 0 && (
          <TouchableOpacity onPress={clearSearch}>
            <MaterialIcons name="close" size={24} color="#666" style={styles.icon} />
          </TouchableOpacity>
        )}
      </View>

      {isFocused && results.length > 0 && (
        <View style={styles.resultsContainer}>
          <FlatList
            data={results}
            keyExtractor={(item) => item.id}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => (
              <TouchableOpacity 
                style={styles.resultItem}
                onPress={() => {
                  onSelectResult(item);
                  clearSearch();
                }}
              >
                <MaterialIcons name="location-on" size={20} color="#666" />
                <View style={styles.resultTextContainer}>
                  <Text style={styles.resultName}>{item.name}</Text>
                  <Text style={styles.resultAddress} numberOfLines={1}>{item.address}</Text>
                </View>
              </TouchableOpacity>
            )}
          />
        </View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 50,
    left: 16,
    right: 16,
    zIndex: 10,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    borderRadius: 24,
    paddingHorizontal: 16,
    height: 48,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 4,
  },
  icon: {
    marginRight: 8,
  },
  input: {
    flex: 1,
    fontSize: 16,
    color: '#333',
  },
  resultsContainer: {
    marginTop: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    borderRadius: 16,
    maxHeight: 250,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 6,
    overflow: 'hidden',
  },
  resultItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#eee',
  },
  resultTextContainer: {
    marginLeft: 12,
    flex: 1,
  },
  resultName: {
    fontSize: 15,
    fontWeight: '600',
    color: '#333',
  },
  resultAddress: {
    fontSize: 13,
    color: '#666',
    marginTop: 2,
  },
});
