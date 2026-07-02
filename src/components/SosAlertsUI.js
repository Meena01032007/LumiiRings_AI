import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, Linking, TouchableOpacity, ActivityIndicator } from 'react-native';
import { createAudioPlayer } from 'expo-audio';
import { sosService } from '../services/sosService';

export default function SosAlertsUI({ authUserId, currentSessionId }) {
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [playingAudioId, setPlayingAudioId] = useState(null);
  const [soundObject, setSoundObject] = useState(null);

  useEffect(() => {
    if (!authUserId) {
      setLoading(false);
      return;
    }

    let isMounted = true;
    let subscription = null;

    const loadAlerts = async () => {
      try {
        const data = await sosService.fetchSosAlerts(authUserId, currentSessionId);
        if (isMounted) {
          setAlerts(data);
          setLoading(false);
        }
      } catch (err) {
        console.error('Failed to load alerts:', err);
        if (isMounted) setLoading(false);
      }
    };

    loadAlerts();

    // Subscribe to real-time updates
    subscription = sosService.subscribeToAlerts(authUserId, (newAlert) => {
      if (isMounted) {
        setAlerts((prev) => {
          // Prevent duplicates
          if (prev.some((a) => a.id === newAlert.id)) return prev;
          // Sort by newest first
          return [newAlert, ...prev].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
        });
      }
    });

    return () => {
      isMounted = false;
      if (subscription) {
        subscription.unsubscribe();
      }
      if (soundObject) {
        soundObject.remove();
      }
    };
  }, [authUserId, currentSessionId]);

  const openMap = (lat, lng) => {
    if (!lat || !lng) return;
    const url = `https://maps.google.com/?q=${lat},${lng}`;
    Linking.openURL(url).catch((err) => console.error('Failed to open map:', err));
  };

  const playAudio = async (alertId, audioUrl) => {
    try {
      if (playingAudioId === alertId) {
        // Stop current
        if (soundObject) {
          soundObject.pause();
          soundObject.remove();
          setSoundObject(null);
          setPlayingAudioId(null);
        }
        return;
      }

      if (soundObject) {
        soundObject.pause();
        soundObject.remove();
      }

      const player = createAudioPlayer({ uri: audioUrl });
      setSoundObject(player);
      setPlayingAudioId(alertId);

      player.play();
    } catch (err) {
      console.error('Failed to play audio:', err);
      setPlayingAudioId(null);
    }
  };

  const getRiskColor = (level) => {
    switch (level?.toUpperCase()) {
      case 'CRITICAL': return '#7a271a';
      case 'HIGH': return '#b42318';
      case 'MEDIUM': return '#b54708';
      case 'LOW': return '#067647';
      default: return '#555';
    }
  };

  const renderAlertItem = ({ item }) => {
    const lat = item.latitude;
    const lng = item.longitude;
    const hasLocation = lat != null && lng != null;

    return (
      <View style={[styles.alertCard, { borderLeftColor: getRiskColor(item.risk_level) }]}>
        <View style={styles.header}>
          <Text style={styles.riskBadge}>
            Risk: {item.risk_level || 'UNKNOWN'}
          </Text>
          <Text style={styles.timeText}>
            {new Date(item.created_at).toLocaleTimeString()}
          </Text>
        </View>

        <View style={styles.locationContainer}>
          <Text style={styles.locationLabel}>Location: </Text>
          {hasLocation ? (
            <TouchableOpacity onPress={() => openMap(lat, lng)}>
              <Text style={styles.mapLink}>
                {lat.toFixed(6)}, {lng.toFixed(6)} 📍
              </Text>
            </TouchableOpacity>
          ) : (
            <Text style={styles.noDataText}>Location unknown</Text>
          )}
        </View>

        <View style={styles.audioContainer}>
          {item.audio_url ? (
            <TouchableOpacity
              style={styles.playButton}
              onPress={() => playAudio(item.id, item.audio_url)}
            >
              <Text style={styles.playButtonText}>
                {playingAudioId === item.id ? '⏹ Stop Audio' : '▶️ Play Audio'}
              </Text>
            </TouchableOpacity>
          ) : (
            <Text style={styles.noDataText}>Audio not available yet</Text>
          )}
        </View>
      </View>
    );
  };

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#d95f43" />
      </View>
    );
  }

  if (!alerts.length) {
    return (
      <View style={styles.centerContainer}>
        <Text style={styles.emptyText}>No SOS alerts found.</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <FlatList
        data={alerts}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderAlertItem}
        contentContainerStyle={styles.listContainer}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  listContainer: {
    padding: 16,
  },
  alertCard: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 16,
    marginBottom: 12,
    borderLeftWidth: 6,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  riskBadge: {
    fontWeight: 'bold',
    fontSize: 14,
    color: '#333',
  },
  timeText: {
    fontSize: 12,
    color: '#888',
  },
  locationContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  locationLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#444',
  },
  mapLink: {
    fontSize: 14,
    color: '#0066cc',
    textDecorationLine: 'underline',
  },
  audioContainer: {
    marginTop: 4,
  },
  playButton: {
    backgroundColor: '#eef2ff',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 6,
    alignSelf: 'flex-start',
  },
  playButtonText: {
    color: '#4f46e5',
    fontWeight: '600',
    fontSize: 14,
  },
  noDataText: {
    fontSize: 14,
    color: '#888',
    fontStyle: 'italic',
  },
  emptyText: {
    fontSize: 16,
    color: '#666',
  },
});
