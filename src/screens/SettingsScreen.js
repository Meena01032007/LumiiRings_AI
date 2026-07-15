import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Switch,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "../lib/supabase";
import { useAuth } from "../context/AuthContext";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { sensorEngine } from "../services/sensorEngine";
import { SENSOR_CONFIG } from "../config/sensorConfig";
import { Alert } from "react-native";

const SETTINGS_KEY = "@lumiiring_auto_sos_settings";

// ─── Option cycle definitions ─────────────────────────────────────────────────
const SENSITIVITY_OPTIONS = ["Low", "Medium", "High"];
const THRESHOLD_OPTIONS = [60, 70, 80, 90, 100];
const STAGE1_DURATION_OPTIONS = [15, 30, 45]; // seconds
const STAGE2_DURATION_OPTIONS = [10, 15, 20]; // seconds

function cycleValue(options, current) {
  const idx = options.indexOf(current);
  return options[(idx + 1) % options.length];
}

export default function SettingsScreen({ navigation }) {
  const { setIsAuthenticated } = useAuth();
  const [user, setUser] = useState(null);
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);

  // ── Automatic SOS master switch ─────────────────────────────────────────────
  const [autoSosEnabled, setAutoSosEnabled] = useState(false);

  // ── Sensor toggles ──────────────────────────────────────────────────────────
  const [accelEnabled, setAccelEnabled] = useState(true);
  const [gyroEnabled, setGyroEnabled] = useState(true);
  const [lightEnabled, setLightEnabled] = useState(true);

  // ── Sensitivity & thresholds ─────────────────────────────────────────────────
  const [sensitivity, setSensitivity] = useState("Medium");
  const [threshold, setThreshold] = useState(SENSOR_CONFIG.DEFAULT_TRIGGER_SCORE);

  // ── Countdown durations ──────────────────────────────────────────────────────
  const [stage1CountdownSec, setStage1CountdownSec] = useState(SENSOR_CONFIG.STAGE1_COUNTDOWN_SEC);
  const [stage2CountdownSec, setStage2CountdownSec] = useState(SENSOR_CONFIG.STAGE2_COUNTDOWN_SEC);

  // ── Alert options ─────────────────────────────────────────────────────────────
  const [enableWarningSound, setEnableWarningSound] = useState(true);
  const [enableEmergencyRingtone, setEnableEmergencyRingtone] = useState(true);
  const [enableVibration, setEnableVibration] = useState(true);

  // ═══════════════════════════════════════════════════════════════════════════════
  // LIFECYCLE
  // ═══════════════════════════════════════════════════════════════════════════════

  useEffect(() => {
    fetchUserData();
    loadSosSettings();
  }, []);

  // ═══════════════════════════════════════════════════════════════════════════════
  // SETTINGS PERSISTENCE
  // ═══════════════════════════════════════════════════════════════════════════════

  const loadSosSettings = async () => {
    try {
      const stored = await AsyncStorage.getItem(SETTINGS_KEY);
      if (stored) {
        const c = JSON.parse(stored);
        setAutoSosEnabled(c.enabled ?? false);
        setAccelEnabled(c.enableAccelerometer ?? true);
        setGyroEnabled(c.enableGyroscope ?? true);
        setLightEnabled(c.enableLight ?? true);
        setSensitivity(c.sensitivity ?? "Medium");
        setThreshold(c.threshold ?? SENSOR_CONFIG.DEFAULT_TRIGGER_SCORE);
        setStage1CountdownSec(c.stage1CountdownSec ?? SENSOR_CONFIG.STAGE1_COUNTDOWN_SEC);
        setStage2CountdownSec(c.stage2CountdownSec ?? SENSOR_CONFIG.STAGE2_COUNTDOWN_SEC);
        setEnableWarningSound(c.enableWarningSound ?? true);
        setEnableEmergencyRingtone(c.enableEmergencyRingtone ?? true);
        setEnableVibration(c.enableVibration ?? true);
      }
    } catch (err) {
      console.error("[Settings] Failed to load settings:", err);
    }
  };

  /**
   * Merges `updates` into the stored settings object and live-reloads
   * the sensorEngine config so changes take effect immediately without
   * requiring an app restart.
   */
  const saveSosSettings = async (updates) => {
    try {
      const stored = await AsyncStorage.getItem(SETTINGS_KEY);
      const existing = stored ? JSON.parse(stored) : {};
      const merged = { ...existing, ...updates };
      await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(merged));

      // Live-reload into sensorEngine
      sensorEngine.config = { ...sensorEngine.config, ...merged };

      // Start or stop monitoring based on new enabled state
      const isNowEnabled = merged.enabled ?? sensorEngine.config.enabled;
      if (isNowEnabled && !sensorEngine.isActive) {
        sensorEngine.startMonitoring();
      } else if (!isNowEnabled && sensorEngine.isActive) {
        sensorEngine.stopMonitoring();
      }
    } catch (err) {
      console.error("[Settings] Failed to save settings:", err);
    }
  };

  // ═══════════════════════════════════════════════════════════════════════════════
  // DATA FETCHING
  // ═══════════════════════════════════════════════════════════════════════════════

  const fetchUserData = async () => {
    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();
      if (authError) throw authError;

      if (user) {
        setUser(user);
        const { data: contactsData, error: contactsError } = await supabase
          .from("trusted_contacts")
          .select("*")
          .eq("user_id", user.id);
        if (contactsError) throw contactsError;
        setContacts(contactsData || []);
      }
    } catch (err) {
      console.error("[Settings] Error fetching user data:", err);
    } finally {
      setLoading(false);
    }
  };

  // ═══════════════════════════════════════════════════════════════════════════════
  // HANDLERS
  // ═══════════════════════════════════════════════════════════════════════════════

  const handleLogout = async () => {
    try {
      await supabase.auth.signOut();
      setIsAuthenticated(null);
    } catch (err) {
      console.error("[Settings] Logout error:", err);
    }
  };

  const toggleAutoSos = (val) => {
    setAutoSosEnabled(val);
    saveSosSettings({ enabled: val });
  };

  const toggleAccel = (val) => {
    setAccelEnabled(val);
    saveSosSettings({ enableAccelerometer: val });
  };

  const toggleGyro = (val) => {
    setGyroEnabled(val);
    saveSosSettings({ enableGyroscope: val });
  };

  const toggleLight = (val) => {
    setLightEnabled(val);
    saveSosSettings({ enableLight: val });
  };

  const cycleSensitivity = () => {
    const next = cycleValue(SENSITIVITY_OPTIONS, sensitivity);
    setSensitivity(next);
    saveSosSettings({ sensitivity: next });
  };

  const cycleThreshold = () => {
    const next = cycleValue(THRESHOLD_OPTIONS, threshold);
    setThreshold(next);
    saveSosSettings({ threshold: next });
  };

  const cycleStage1Duration = () => {
    const next = cycleValue(STAGE1_DURATION_OPTIONS, stage1CountdownSec);
    setStage1CountdownSec(next);
    saveSosSettings({ stage1CountdownSec: next });
  };

  const cycleStage2Duration = () => {
    const next = cycleValue(STAGE2_DURATION_OPTIONS, stage2CountdownSec);
    setStage2CountdownSec(next);
    saveSosSettings({ stage2CountdownSec: next });
  };

  const toggleWarningSound = (val) => {
    setEnableWarningSound(val);
    saveSosSettings({ enableWarningSound: val });
  };

  const toggleEmergencyRingtone = (val) => {
    setEnableEmergencyRingtone(val);
    saveSosSettings({ enableEmergencyRingtone: val });
  };

  const toggleVibration = (val) => {
    setEnableVibration(val);
    saveSosSettings({ enableVibration: val });
  };

  // ═══════════════════════════════════════════════════════════════════════════════
  // RENDER HELPERS
  // ═══════════════════════════════════════════════════════════════════════════════

  if (loading) {
    return (
      <View style={styles.loaderContainer}>
        <ActivityIndicator size="large" color="#2F6BFF" />
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>

      {/* ────────────────────────────────────────────────────────────────────── */}
      {/* 👤 USER PROFILE                                                        */}
      {/* ────────────────────────────────────────────────────────────────────── */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Ionicons name="person-circle-outline" size={24} color="#1A2B4C" />
          <Text style={styles.sectionTitle}>User Profile</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.label}>Email</Text>
          <Text style={styles.value}>{user?.email || "Not available"}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.label}>User ID</Text>
          <Text style={styles.value} numberOfLines={1} ellipsizeMode="middle">
            {user?.id || "Not available"}
          </Text>
        </View>
      </View>

      {/* ────────────────────────────────────────────────────────────────────── */}
      {/* ⚙️ AUTOMATIC SOS SETTINGS                                               */}
      {/* ────────────────────────────────────────────────────────────────────── */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Ionicons name="shield-checkmark" size={24} color="#1A2B4C" />
          <Text style={styles.sectionTitle}>Automatic SOS</Text>
        </View>

        {/* Master switch */}
        <View style={styles.settingRow}>
          <View style={styles.settingLabelGroup}>
            <Text style={styles.settingLabel}>Enable Automatic SOS</Text>
            <Text style={styles.settingDescription}>
              Detects emergencies using sensors
            </Text>
          </View>
          <Switch
            value={autoSosEnabled}
            onValueChange={toggleAutoSos}
            trackColor={{ false: "#CBD5E1", true: "#2F6BFF" }}
            thumbColor={autoSosEnabled ? "#FFFFFF" : "#F4F4F4"}
          />
        </View>

        {autoSosEnabled && (
          <>
            {/* ── Sensor Toggles ─────────────────────────────────────────────── */}
            <View style={styles.subSectionHeader}>
              <Text style={styles.subSectionTitle}>Active Sensors</Text>
            </View>

            <View style={styles.settingRow}>
              <View style={styles.settingLabelGroup}>
                <Text style={styles.settingLabel}>Accelerometer</Text>
                <Text style={styles.settingDescription}>Detects impacts &amp; falls</Text>
              </View>
              <Switch
                value={accelEnabled}
                onValueChange={toggleAccel}
                trackColor={{ false: "#CBD5E1", true: "#2F6BFF" }}
                thumbColor={accelEnabled ? "#FFFFFF" : "#F4F4F4"}
              />
            </View>

            <View style={styles.settingRow}>
              <View style={styles.settingLabelGroup}>
                <Text style={styles.settingLabel}>Gyroscope</Text>
                <Text style={styles.settingDescription}>Detects tumbles &amp; rotations</Text>
              </View>
              <Switch
                value={gyroEnabled}
                onValueChange={toggleGyro}
                trackColor={{ false: "#CBD5E1", true: "#2F6BFF" }}
                thumbColor={gyroEnabled ? "#FFFFFF" : "#F4F4F4"}
              />
            </View>

            <View style={styles.settingRow}>
              <View style={styles.settingLabelGroup}>
                <Text style={styles.settingLabel}>Ambient Light Sensor</Text>
                <Text style={styles.settingDescription}>Detects sudden darkness</Text>
              </View>
              <Switch
                value={lightEnabled}
                onValueChange={toggleLight}
                trackColor={{ false: "#CBD5E1", true: "#2F6BFF" }}
                thumbColor={lightEnabled ? "#FFFFFF" : "#F4F4F4"}
              />
            </View>

            {/* ── Detection Tuning ───────────────────────────────────────────── */}
            <View style={styles.subSectionHeader}>
              <Text style={styles.subSectionTitle}>Detection Tuning</Text>
            </View>

            <TouchableOpacity style={styles.settingRow} onPress={cycleSensitivity}>
              <View style={styles.settingLabelGroup}>
                <Text style={styles.settingLabel}>Sensor Sensitivity</Text>
                <Text style={styles.settingDescription}>
                  Higher = triggers with less force
                </Text>
              </View>
              <View style={styles.badgePill}>
                <Text style={styles.badgePillText}>{sensitivity}</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity style={styles.settingRow} onPress={cycleThreshold}>
              <View style={styles.settingLabelGroup}>
                <Text style={styles.settingLabel}>Confidence Threshold</Text>
                <Text style={styles.settingDescription}>
                  Score required to trigger alert
                </Text>
              </View>
              <View style={styles.badgePill}>
                <Text style={styles.badgePillText}>{threshold}</Text>
              </View>
            </TouchableOpacity>

            {/* ── Countdown Durations ────────────────────────────────────────── */}
            <View style={styles.subSectionHeader}>
              <Text style={styles.subSectionTitle}>Countdown Durations</Text>
            </View>

            <TouchableOpacity style={styles.settingRow} onPress={cycleStage1Duration}>
              <View style={styles.settingLabelGroup}>
                <Text style={styles.settingLabel}>Stage 1 – "Are you safe?"</Text>
                <Text style={styles.settingDescription}>Initial check countdown</Text>
              </View>
              <View style={styles.badgePill}>
                <Text style={styles.badgePillText}>{stage1CountdownSec}s</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity style={styles.settingRow} onPress={cycleStage2Duration}>
              <View style={styles.settingLabelGroup}>
                <Text style={styles.settingLabel}>Stage 2 – Final Warning</Text>
                <Text style={styles.settingDescription}>Before automatic SOS fires</Text>
              </View>
              <View style={styles.badgePill}>
                <Text style={styles.badgePillText}>{stage2CountdownSec}s</Text>
              </View>
            </TouchableOpacity>

            {/* ── Alert Options ──────────────────────────────────────────────── */}
            <View style={styles.subSectionHeader}>
              <Text style={styles.subSectionTitle}>Alert Options</Text>
            </View>

            <View style={styles.settingRow}>
              <View style={styles.settingLabelGroup}>
                <Text style={styles.settingLabel}>Warning Sound</Text>
                <Text style={styles.settingDescription}>Chime during Stage 1</Text>
              </View>
              <Switch
                value={enableWarningSound}
                onValueChange={toggleWarningSound}
                trackColor={{ false: "#CBD5E1", true: "#2F6BFF" }}
                thumbColor={enableWarningSound ? "#FFFFFF" : "#F4F4F4"}
              />
            </View>

            <View style={styles.settingRow}>
              <View style={styles.settingLabelGroup}>
                <Text style={styles.settingLabel}>Emergency Ringtone</Text>
                <Text style={styles.settingDescription}>Loud alarm during Stage 2</Text>
              </View>
              <Switch
                value={enableEmergencyRingtone}
                onValueChange={toggleEmergencyRingtone}
                trackColor={{ false: "#CBD5E1", true: "#FF3B30" }}
                thumbColor={enableEmergencyRingtone ? "#FFFFFF" : "#F4F4F4"}
              />
            </View>

            <View style={[styles.settingRow, styles.lastRow]}>
              <View style={styles.settingLabelGroup}>
                <Text style={styles.settingLabel}>Vibration</Text>
                <Text style={styles.settingDescription}>
                  Haptic alerts during escalation
                </Text>
              </View>
              <Switch
                value={enableVibration}
                onValueChange={toggleVibration}
                trackColor={{ false: "#CBD5E1", true: "#2F6BFF" }}
                thumbColor={enableVibration ? "#FFFFFF" : "#F4F4F4"}
              />
            </View>
          </>
        )}
      </View>

      {/* ────────────────────────────────────────────────────────────────────── */}
      {/* 👥 TRUSTED CONTACTS                                                    */}
      {/* ────────────────────────────────────────────────────────────────────── */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Ionicons name="people-outline" size={24} color="#1A2B4C" />
          <Text style={styles.sectionTitle}>Trusted Contacts</Text>
        </View>

        {contacts.length === 0 ? (
          <Text style={styles.emptyStateText}>No contacts added</Text>
        ) : (
          contacts.map((contact, index) => (
            <View key={contact.id || index} style={styles.contactItem}>
              <View style={styles.contactIconContainer}>
                <Ionicons name="person" size={16} color="#2F6BFF" />
              </View>
              <View>
                <Text style={styles.contactName}>{contact.name || "Unknown"}</Text>
                <Text style={styles.contactPhone}>{contact.phone || "No phone"}</Text>
              </View>
            </View>
          ))
        )}
      </View>

      {/* ────────────────────────────────────────────────────────────────────── */}
      {/* 🔐 LOGOUT                                                               */}
      {/* ────────────────────────────────────────────────────────────────────── */}
      <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
        <Ionicons name="log-out-outline" size={20} color="#FF3B30" />
        <Text style={styles.logoutText}>Log Out</Text>
      </TouchableOpacity>

    </ScrollView>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// Styles
// ═══════════════════════════════════════════════════════════════════════════════
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  content: {
    padding: 20,
    paddingBottom: 48,
  },
  loaderContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
  },

  // ── Card ────────────────────────────────────────────────────────────────────
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
    shadowColor: "#94A3B8",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 3,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
    paddingBottom: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1A2B4C",
    marginLeft: 8,
  },

  // ── Sub-section headers ──────────────────────────────────────────────────────
  subSectionHeader: {
    marginTop: 8,
    marginBottom: 4,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
  },
  subSectionTitle: {
    fontSize: 11,
    fontWeight: "700",
    color: "#94A3B8",
    textTransform: "uppercase",
    letterSpacing: 1,
  },

  // ── Profile rows ─────────────────────────────────────────────────────────────
  infoRow: {
    marginBottom: 12,
  },
  label: {
    fontSize: 12,
    color: "#64748B",
    fontWeight: "600",
    marginBottom: 4,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  value: {
    fontSize: 15,
    color: "#1A2B4C",
    fontWeight: "500",
  },

  // ── Setting rows ─────────────────────────────────────────────────────────────
  settingRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },
  lastRow: {
    borderBottomWidth: 0,
  },
  settingLabelGroup: {
    flex: 1,
    marginRight: 12,
  },
  settingLabel: {
    fontSize: 15,
    color: "#1A2B4C",
    fontWeight: "500",
  },
  settingDescription: {
    fontSize: 12,
    color: "#94A3B8",
    marginTop: 2,
  },

  // ── Badge pill (for cycle values) ────────────────────────────────────────────
  badgePill: {
    backgroundColor: "#EFF6FF",
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#BFDBFE",
  },
  badgePillText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#2F6BFF",
  },

  // ── Trusted contacts ──────────────────────────────────────────────────────────
  emptyStateText: {
    fontSize: 14,
    color: "#94A3B8",
    fontStyle: "italic",
    textAlign: "center",
    paddingVertical: 10,
  },
  contactItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },
  contactIconContainer: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#E0E7FF",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  contactName: {
    fontSize: 15,
    fontWeight: "600",
    color: "#1A2B4C",
  },
  contactPhone: {
    fontSize: 13,
    color: "#64748B",
    marginTop: 2,
  },

  // ── Logout ────────────────────────────────────────────────────────────────────
  logoutButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FEF2F2",
    paddingVertical: 16,
    borderRadius: 16,
    marginTop: 10,
    borderWidth: 1,
    borderColor: "#FECACA",
  },
  logoutText: {
    color: "#FF3B30",
    fontSize: 16,
    fontWeight: "700",
    marginLeft: 8,
  },
});
