import React, { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Switch,
  ScrollView,
  Animated,
  Pressable,
  Dimensions,
  Alert,
  Modal,
  TextInput
} from "react-native";
import * as Location from "expo-location";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import RippleButton from "../components/RippleButton";
import SOSButton from "../components/SOSButton";
import { supabase } from "../lib/supabase";
import sosService from "../services/sosService";
import { escalationService } from "../services/escalationService";
import * as Battery from "expo-battery";
import * as Network from "expo-network";

const { width } = Dimensions.get('window');
const NOMINATIM_SEARCH_URL = "https://nominatim.openstreetmap.org/search";

async function geocodeDestinationText(placeName) {
  const query = placeName.trim();
  if (!query) return null;

  const response = await fetch(
    `${NOMINATIM_SEARCH_URL}?format=json&limit=1&q=${encodeURIComponent(query)}`,
    {
      headers: {
        Accept: "application/json",
        "User-Agent": "LumiiRing/1.0",
      },
    }
  );

  if (!response.ok) {
    throw new Error(`Destination lookup failed with status ${response.status}`);
  }

  const results = await response.json();
  const firstMatch = results?.[0];
  if (!firstMatch?.lat || !firstMatch?.lon) return null;

  return {
    latitude: Number(firstMatch.lat),
    longitude: Number(firstMatch.lon),
  };
}

// ───── ANIMATED COMPONENTS ─────

const ScaleButton = ({ onPress, style, children }) => {
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const handlePressIn = () => {
    Animated.spring(scaleAnim, {
      toValue: 0.95,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(scaleAnim, {
      toValue: 1,
      useNativeDriver: true,
    }).start();
  };

  return (
    <Pressable
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onPress={onPress}
    >
      <Animated.View style={[style, { transform: [{ scale: scaleAnim }] }]}>
        {children}
      </Animated.View>
    </Pressable>
  );
};

const FadeInView = ({ delay, children, style }) => {
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(20)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 600,
        delay: delay,
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 600,
        delay: delay,
        useNativeDriver: true,
      })
    ]).start();
  }, [delay]);

  return (
    <Animated.View style={[style, { opacity: fadeAnim, transform: [{ translateY }] }]}>
      {children}
    </Animated.View>
  );
};

const PulsingBadge = ({ isDanger }) => {
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const opacityAnim = useRef(new Animated.Value(0.6)).current;

  useEffect(() => {
    Animated.loop(
      Animated.parallel([
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.4,
            duration: 1500,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 0,
            useNativeDriver: true,
          })
        ]),
        Animated.sequence([
          Animated.timing(opacityAnim, {
            toValue: 0,
            duration: 1500,
            useNativeDriver: true,
          }),
          Animated.timing(opacityAnim, {
            toValue: 0.6,
            duration: 0,
            useNativeDriver: true,
          })
        ])
      ])
    ).start();
  }, []);

  const color = isDanger ? "#EF4444" : "#10B981";

  return (
    <View style={styles.badgeContainer}>
      <Animated.View style={[styles.pulseRing, { transform: [{ scale: pulseAnim }], opacity: opacityAnim, backgroundColor: color }]} />
      <View style={[styles.badgeInner, { backgroundColor: color }]}>
        <Text style={styles.badgeText}>{isDanger ? "Danger" : "Safe"}</Text>
      </View>
    </View>
  );
};

// ───── MAIN SCREEN ─────

function getBatteryConfig(level) {
  if (level === null || level === undefined) {
    return { iconName: "battery", color: "#1A2B4C", fillColors: ["#94A3B8", "#64748B"] };
  }
  if (level >= 75) {
    return { iconName: "battery", color: "#10B981", fillColors: ["#10B981", "#059669"] };
  } else if (level >= 50) {
    return { iconName: "battery-70", color: "#F59E0B", fillColors: ["#FCE83A", "#F59E0B"] };
  } else if (level >= 25) {
    return { iconName: "battery-50", color: "#F97316", fillColors: ["#FBA94C", "#F97316"] };
  } else {
    return { iconName: "battery-alert", color: "#EF4444", fillColors: ["#F87171", "#EF4444"] };
  }
}

export default function DashboardScreen({ navigation }) {
  const [locationEnabled, setLocationEnabled] = useState(false);
  const [username, setUsername] = useState(null);
  const [sosActive, setSosActive] = useState(false);

  useEffect(() => {
    setSosActive(
      escalationService.state.status === "RECORDING" ||
      sosService.isActive()
    );
  }, []);
  const [sosLoading, setSosLoading] = useState(false);
  const [currentLocation, setCurrentLocation] = useState(null);
  const [destination, setDestination] = useState(null);
  const [destinationInput, setDestinationInput] = useState("");
  const [destinationModalVisible, setDestinationModalVisible] = useState(false);
  const [battery, setBattery] = useState(null);
  const [network, setNetwork] = useState("");
  const [safetyStatus, setSafetyStatus] = useState("SAFE");

  // ── Fetch Battery Level ────────────────────────────────────────────────────
  useEffect(() => {
    const fetchBattery = async () => {
      const level = await Battery.getBatteryLevelAsync();
      setBattery(Math.round(level * 100));
    };
    fetchBattery();
    const sub = Battery.addBatteryLevelListener(({ batteryLevel }) => {
      setBattery(Math.round(batteryLevel * 100));
    });
    return () => sub?.remove();
  }, []);

  // ── Fetch Network State ────────────────────────────────────────────────────
  useEffect(() => {
    const fetchNetwork = async () => {
      const type = await Network.getNetworkStateAsync();
      setNetwork(type.type);
    };
    fetchNetwork();
  }, []);

  // ── Mirror escalation SOS_ACTIVE state into sosActive ──────────────────────
  // This ensures the "Stop SOS" button appears even when SOS was triggered
  // automatically (not via the manual button press).
  useEffect(() => {
    const unsubscribe = escalationService.subscribe((state) => {
      if (!state) return;

      if (state.status === "RECORDING") {
        setSosActive(true);
        setSafetyStatus("DANGER");
      } else if (state.status === "IDLE") {
        setSafetyStatus("SAFE");
        if (!sosService.isActive()) {
          setSosActive(false);
        }
      }
    });

    return unsubscribe;
  }, []);

  // ── Dynamic time-of-day greeting ──
  function getGreeting() {
    const hour = new Date().getHours();    
    if (hour < 12) return "Good morning";
    if (hour < 17) return "Good afternoon";
    return "Good evening";
  }

  // ── Fetch logged-in user's username from Supabase ──
  useEffect(() => {
    let isMounted = true;
    async function fetchUsername() {
      try {
        const { data: { user }, error } = await supabase.auth.getUser();
        if (error || !user) return;

        // Try profile table first for a friendly display name
        const { data: profile } = await supabase
          .from("profiles")
          .select("*")
          .eq("id", user.id)
          .maybeSingle();

        const resolved =
          profile?.username ||
          profile?.name ||
          profile?.full_name ||
          profile?.first_name ||
          user.user_metadata?.username ||
          user.user_metadata?.name ||
          user.email?.split("@")[0] || // fallback: email prefix
          null;

        if (isMounted) setUsername(resolved);
      } catch (err) {
        console.warn("[Dashboard] Failed to fetch username:", err.message);
      }
    }
    fetchUsername();
    return () => { isMounted = false; };
  }, []);

  const greetingText = username
    ? `${getGreeting()}, ${username}`
    : getGreeting();

  const handleLocationToggle = async (enabled) => {
    if (enabled) {
      let { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        Alert.alert("Permission Denied", "Permission to access location was denied.");
        setLocationEnabled(false);
        return;
      }
      setLocationEnabled(true);
      setDestinationModalVisible(true);
    } else {
      setLocationEnabled(false);
    }
  };

  const handleSetDestination = async () => {
    const name = destinationInput.trim();
    if (!name) {
      setDestination(null);
      setDestinationModalVisible(false);
      return;
    }

    const nextDestination = { name };

    try {
      const coordinates = await geocodeDestinationText(name);
      if (coordinates) {
        nextDestination.latitude = coordinates.latitude;
        nextDestination.longitude = coordinates.longitude;
      }
    } catch (err) {
      console.warn("[Dashboard] Destination geocode failed:", err.message);
    }

    setDestination(nextDestination);
    setDestinationModalVisible(false);
  };

  const handleSkipDestination = () => {
    setDestination(null);
    setDestinationInput("");
    setDestinationModalVisible(false);
  };

  const handleOpenMap = async () => {
    try {
      console.log("Requesting location permissions...");
      let { status } = await Location.requestForegroundPermissionsAsync();
      
      if (status !== "granted") {
        console.error("Location permission denied by user.");
        Alert.alert("Permission Denied", "Permission to access location was denied. Showing default map.");
        setLocationEnabled(false); // Update state on denied permission
        navigation.navigate("MapScreen");
        return;
      }
      
      setLocationEnabled(true); // Update state on granted permission
      
      console.log("Permission granted. Fetching current position...");
      let location;
      try {
        location = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      } catch (e) {
        console.warn("getCurrentPositionAsync failed, using getLastKnownPositionAsync", e);
        location = await Location.getLastKnownPositionAsync();
        if (!location) throw e;
      }
      console.log("Location fetched:", location.coords.latitude, location.coords.longitude);

      const nextCurrentLocation = {
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
      };
      setCurrentLocation(nextCurrentLocation);
      
      navigation.navigate("MapScreen", {
        latitude: nextCurrentLocation.latitude,
        longitude: nextCurrentLocation.longitude,
        currentLocation: nextCurrentLocation,
        destination
      });
    } catch (error) {
      console.error("Error fetching location:", error);
      Alert.alert("Error", "Could not fetch your current location.");
      navigation.navigate("MapScreen");
    }
  };

  // ── SOS Handlers ──
  const handleSOSPress = async () => {
    console.log('\n====================================================');
    console.log('[SOS TRACE] User pressed Manual SOS button on Dashboard');
    console.log('====================================================\n');
    if (sosLoading) {
      console.warn('[SOS TRACE] handleSOSPress ignored: sosLoading is true');
      return;
    }
    setSosLoading(true);

    try {
      console.log('[SOS TRACE] Invoking sosService.triggerSOS({ triggerSource: "MANUAL" })...');
      await sosService.triggerSOS({ triggerSource: "MANUAL" });

      // ONLY mark active after success
      setSosActive(true);

      console.log('[SOS TRACE] ✅ Manual SOS trigger successfully completed!');
      Alert.alert("SOS Sent", "Your emergency alert has been activated.");
    } catch (err) {
      console.error("[SOS TRACE] ❌ SOS trigger failed:", err?.message || err, err?.stack);

      // rollback UI state
      setSosActive(false);

      Alert.alert("SOS Error", err.message || "Something went wrong");
    } finally {
      setSosLoading(false);
    }
  };

  const handleSOSStop = async () => {
    try {
      const stopped = await sosService.stopSOS();
      console.log("[Dashboard] SOS stop requested:", stopped);
      setSosActive(false);
      escalationService.onSOSEnded?.();
    } catch (err) {
      console.error("[Dashboard] SOS stop failed:", err.message);
    }
  };

  return (
    <View style={styles.container}>
      {/* Background Radial Glow Simulation */}
      <View style={styles.bgGlowCenter} />
      
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        
        {/* HEADER */}
        <FadeInView delay={0} style={styles.header}>
          <Text style={styles.appName}>LumiiRing</Text>
          <ScaleButton style={styles.settingsBtn} onPress={() => navigation.navigate("Profile")}>
            <Ionicons name="settings-outline" size={20} color="#1A2B4C" />
          </ScaleButton>
        </FadeInView>

        {/* WELCOME */}
        <FadeInView delay={100} style={styles.welcomeBox}>
          <Text style={styles.welcomeText}>{greetingText}</Text>
          <Text style={styles.quote}>Your safety network is active.</Text>
        </FadeInView>

        {/* 2-COLUMN GRID */}
        <View style={styles.grid}>
          {/* Card 1: Location */}
          <FadeInView delay={200} style={styles.gridCardWrapper}>
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <Ionicons name="location-outline" size={20} color="#1A2B4C" />
                <Switch
                  value={locationEnabled}
                  onValueChange={handleLocationToggle}
                  trackColor={{ false: "#E2E8F0", true: "#F59E0B" }}
                  thumbColor="#FFFFFF"
                  ios_backgroundColor="#E2E8F0"
                  style={{ transform: [{ scaleX: 0.8 }, { scaleY: 0.8 }] }}
                />
              </View>
              <Text style={styles.cardTitle}>Location</Text>
              <Text style={[styles.cardValue, { color: locationEnabled ? "#F59E0B" : "#94A3B8" }]}>
                {locationEnabled ? "Active" : "OFF"}
              </Text>
            </View>
          </FadeInView>

          {/* Card 2: Battery */}
          <FadeInView delay={300} style={styles.gridCardWrapper}>
            {(() => {
              const batteryConfig = getBatteryConfig(battery);
              return (
                <View style={styles.card}>
                  <View style={styles.cardHeader}>
                    <MaterialCommunityIcons name={batteryConfig.iconName} size={22} color={batteryConfig.color} />
                    <Text style={[styles.batteryText, { color: batteryConfig.color }]}>{battery ?? "--"}%</Text>
                  </View>
                  <Text style={styles.cardTitle}>Battery</Text>
                  <View style={styles.batteryTrack}>
                    <LinearGradient
                      colors={batteryConfig.fillColors}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={[styles.batteryFill, { width: `${battery ?? 0}%` }]}
                    />
                  </View>
                </View>
              );
            })()}
          </FadeInView>

          {/* Card 3: Network */}
          <FadeInView delay={400} style={styles.gridCardWrapper}>
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <Ionicons name="cellular-outline" size={20} color="#1A2B4C" />
              </View>
              <Text style={styles.cardTitle}>Network</Text>
              <Text style={styles.cardValue}>{network}</Text>
            </View>
          </FadeInView>

          {/* Card 4: Safety */}
          <FadeInView delay={500} style={styles.gridCardWrapper}>
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <Ionicons name="shield-checkmark-outline" size={20} color="#1A2B4C" />
              </View>
              <Text style={styles.cardTitle}>Safety Status</Text>
              <View style={styles.badgeRow}>
                <PulsingBadge isDanger={safetyStatus === "DANGER"} />
              </View>
            </View>
          </FadeInView>
        </View>

        {/* LIVE LOCATION CONTROL CARD */}
        <FadeInView delay={600}>
          <View style={[styles.card, styles.wideCard]}>
            <View style={styles.wideCardHeader}>
              <View>
                <Text style={styles.sectionTitle}>Live Location Control</Text>
                <Text style={styles.sectionSubtitle}>
                  {locationEnabled ? "Currently sharing with trusted contacts" : "Currently disabled"}
                </Text>
              </View>
              <Switch
                value={locationEnabled}
                onValueChange={handleLocationToggle}
                trackColor={{ false: "#E2E8F0", true: "#F59E0B" }}
                thumbColor="#FFFFFF"
                ios_backgroundColor="#E2E8F0"
              />
            </View>

            <RippleButton
              onPress={handleOpenMap}
              style={{ marginTop: 8 }}
            >
              <Text style={styles.primaryButtonText}>Open Live Map</Text>
              <Ionicons name="arrow-forward" size={18} color="#FFFFFF" style={{ marginLeft: 8 }} />
            </RippleButton>
          </View>
        </FadeInView>

      </ScrollView>

      {/* FLOATING SOS BUTTON */}
      <View style={styles.floatingSOSContainer}>
        {sosActive ? (
          // STOP STATE — shown while SOS is running
          <View style={styles.sosActiveWrapper}>
            <View style={styles.sosLiveIndicator}>
              <View style={styles.sosPulseDot} />
              <Text style={styles.sosLiveText}>SOS ACTIVE</Text>
            </View>
            <Pressable style={styles.stopButton} onPress={handleSOSStop}>
              <Ionicons name="stop-circle" size={22} color="#FFFFFF" />
              <Text style={styles.stopButtonText}>Stop SOS</Text>
            </Pressable>
          </View>
        ) : (
          // IDLE STATE — normal heartbeat SOS button
          <SOSButton
            onPress={handleSOSPress}
            disabled={sosLoading}
          />
        )}
      </View>

      <Modal
        transparent
        visible={destinationModalVisible}
        animationType="slide"
        onRequestClose={handleSkipDestination}
      >
        <View style={styles.destinationOverlay}>
          <View style={styles.destinationSheet}>
            <Text style={styles.destinationTitle}>
              Do you have a destination place? If so, enter the place
            </Text>
            <TextInput
              value={destinationInput}
              onChangeText={setDestinationInput}
              placeholder="Enter destination"
              placeholderTextColor="#94A3B8"
              style={styles.destinationInput}
              returnKeyType="done"
              onSubmitEditing={handleSetDestination}
            />
            <View style={styles.destinationActions}>
              <Pressable style={styles.destinationPrimaryButton} onPress={handleSetDestination}>
                <Text style={styles.destinationPrimaryText}>Set Destination</Text>
              </Pressable>
              <Pressable style={styles.destinationSkipButton} onPress={handleSkipDestination}>
                <Text style={styles.destinationSkipText}>Skip</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

// ───── STYLES ─────

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#C5DFFF",
  },
  bgGlowCenter: {
    position: "absolute",
    top: "-10%",
    left: "-20%",
    width: "140%",
    height: "80%",
    backgroundColor: "#FFFFFF",
    opacity: 0.5,
    borderRadius: 999,
  },
  scrollContent: {
    padding: 20,
    paddingTop: 60,
    paddingBottom: 40,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 24,
  },
  appName: {
    fontSize: 22,
    fontWeight: "800",
    color: "#1A2B4C",
    letterSpacing: -0.5,
  },
  settingsBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.6)",
    justifyContent: "center",
    alignItems: "center",
  },
  welcomeBox: {
    marginBottom: 24,
  },
  welcomeText: {
    fontSize: 28,
    fontWeight: "700",
    color: "#1A2B4C",
    marginBottom: 4,
  },
  quote: {
    fontSize: 15,
    color: "#475569",
    fontWeight: "500",
  },
  
  // Grid
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  gridCardWrapper: {
    width: "48%",
    marginBottom: 16,
  },
  
  // Standard Card
  card: {
    backgroundColor: "rgba(255, 255, 255, 0.85)",
    borderRadius: 16,
    padding: 16,
    shadowColor: "#8BA6D3",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 4,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.9)",
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
    height: 24,
  },
  cardTitle: {
    fontSize: 13,
    color: "#64748B",
    fontWeight: "600",
    marginBottom: 4,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  cardValue: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1A2B4C",
  },
  
  // Battery specific
  batteryText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#1A2B4C",
  },
  batteryTrack: {
    height: 6,
    backgroundColor: "#E2E8F0",
    borderRadius: 3,
    marginTop: 8,
    overflow: "hidden",
  },
  batteryFill: {
    height: "100%",
    borderRadius: 3,
  },

  // Badge specific
  badgeRow: {
    marginTop: 4,
  },
  badgeContainer: {
    justifyContent: "center",
    alignItems: "center",
    alignSelf: "flex-start",
    width: 60,
    height: 24,
  },
  pulseRing: {
    position: "absolute",
    width: "100%",
    height: "100%",
    backgroundColor: "#10B981",
    borderRadius: 12,
  },
  badgeInner: {
    width: "100%",
    height: "100%",
    backgroundColor: "#10B981",
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
  },
  badgeText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },

  // Wide Card
  wideCard: {
    marginBottom: 16,
  },
  wideCardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: "#1A2B4C",
    marginBottom: 4,
  },
  sectionSubtitle: {
    fontSize: 13,
    color: "#64748B",
    maxWidth: "85%",
  },
  primaryButton: {
    backgroundColor: "#2F6BFF",
    borderRadius: 12,
    paddingVertical: 14,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#2F6BFF",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  primaryButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },

  // Floating SOS
  floatingSOSContainer: {
    position: "absolute",
    bottom: 30,
    alignSelf: "center",
    zIndex: 100,
    alignItems: "center",
  },

  // SOS active state UI
  sosActiveWrapper: {
    alignItems: "center",
    gap: 10,
  },
  sosLiveIndicator: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255,59,48,0.15)",
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: "rgba(255,59,48,0.3)",
    gap: 7,
  },
  sosPulseDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#FF3B30",
  },
  sosLiveText: {
    color: "#FF3B30",
    fontWeight: "800",
    fontSize: 12,
    letterSpacing: 1.5,
  },
  stopButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FF3B30",
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 22,
    gap: 8,
    shadowColor: "#FF0000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 6,
  },
  stopButtonText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 14,
  },
  destinationOverlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(15, 23, 42, 0.22)",
  },
  destinationSheet: {
    margin: 16,
    borderRadius: 18,
    padding: 16,
    backgroundColor: "rgba(255, 255, 255, 0.96)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.9)",
    shadowColor: "#8BA6D3",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 8,
  },
  destinationTitle: {
    color: "#1A2B4C",
    fontSize: 15,
    fontWeight: "700",
    marginBottom: 12,
  },
  destinationInput: {
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    color: "#1A2B4C",
    backgroundColor: "#FFFFFF",
    marginBottom: 12,
  },
  destinationActions: {
    flexDirection: "row",
    gap: 10,
  },
  destinationPrimaryButton: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
    backgroundColor: "#2F6BFF",
  },
  destinationPrimaryText: {
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: 13,
  },
  destinationSkipButton: {
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 18,
    alignItems: "center",
    backgroundColor: "#E2E8F0",
  },
  destinationSkipText: {
    color: "#1A2B4C",
    fontWeight: "800",
    fontSize: 13,
  },
});
