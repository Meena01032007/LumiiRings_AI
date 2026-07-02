/**
 * SensorEngine – Strict, production-safe Emergency Detection Engine
 * ONLY TWO CONDITIONS TRIGGER SAFE_CHECK:
 * 1. 5 intentional strong shakes (accelerometer ONLY)
 * 2. Sudden fall + no motion for 5 seconds after impact (accelerometer ONLY)
 */

import { Accelerometer } from 'expo-sensors';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SENSOR_CONFIG } from '../config/sensorConfig';

let _escalationService = null;
function getEscalationService() {
  if (!_escalationService) {
    _escalationService = require('./escalationService').escalationService;
  }
  return _escalationService;
}

class SensorEngine {
  constructor() {
    this.subscriptions = {
      accelerometer: null,
    };

    this.isActive = false;
    this._escalating = false;

    this.config = {
      enabled: true,
      enableAccelerometer: true,
      stage1CountdownSec: SENSOR_CONFIG.STAGE1_COUNTDOWN_SEC,
      stage2CountdownSec: SENSOR_CONFIG.STAGE2_COUNTDOWN_SEC,
    };

    // Rolling average magnitude for free fall detection
    this._rollingAvg = 1.0;

    // Shake Detection State
    this._shakeCount = 0;
    this._lastShakeTime = 0;
    this._shakeTimeout = null;
    this._shakeCooldownUntil = 0;

    // Fall Detection State
    this._freeFallDetectedAt = 0;
    this._impactDetectedAt = 0;
    this._stillnessTimer = null;
    this._motionCounter = 0;
  }

  async startMonitoring() {
    if (this.isActive) return;

    await this._loadSettings();

    if (!this.config.enabled) {
      console.log('[SensorEngine] Automatic SOS was disabled in stored settings. Enabling for monitoring session.');
      this.config.enabled = true;
    }

    this.isActive = true;
    this._escalating = false;
    this._resetState();

    console.log("SENSOR ENGINE STARTED (STRICT MODE)");

    await this._subscribeAccelerometer();
  }

  stopMonitoring() {
    if (!this.isActive) return;

    this.isActive = false;
    this._escalating = false;
    this._resetState();

    this._removeSubscription('accelerometer');

    console.log("Monitoring stopped");
  }

  resetEscalatingFlag() {
    this._escalating = false;
    this._resetState();
  }

  async _loadSettings() {
    try {
      const stored = await AsyncStorage.getItem('@lumiiring_auto_sos_settings');
      if (stored) {
        this.config = { ...this.config, ...JSON.parse(stored) };
      }
    } catch (e) { }
  }

  async _subscribeAccelerometer() {
    if (!this.config.enableAccelerometer) return;

    let available = true;
    try {
      available = await Accelerometer.isAvailableAsync();
    } catch (e) {
      console.warn('[SensorEngine] Accelerometer availability check failed:', e.message);
    }
    if (!available) {
      console.warn('[SensorEngine] Accelerometer reported unavailable on this device.');
    }

    Accelerometer.setUpdateInterval(100);

    this.subscriptions.accelerometer =
      Accelerometer.addListener(({ x, y, z }) => {
        this._handleAccelerometer(x, y, z);
      });
    console.log("Accelerometer listener subscribed");
  }

  _removeSubscription(name) {
    if (this.subscriptions[name]) {
      this.subscriptions[name].remove();
      this.subscriptions[name] = null;
      if (name === 'accelerometer') {
        console.log("Accelerometer listener removed");
      }
    }
  }

  _handleAccelerometer(x, y, z) {
    if (!this.isActive) return;

    // Guard: Do not process if an emergency stage is already active
    const escService = getEscalationService();
    if (escService && escService.state && escService.state.status !== 'IDLE') {
      if (this._shakeCount > 0 || this._freeFallDetectedAt > 0 || this._impactDetectedAt > 0) {
        this._resetState();
      }
      return;
    }

    const now = Date.now();
    const magnitude = Math.sqrt(x * x + y * y + z * z);
    this._rollingAvg = (this._rollingAvg * 0.8) + (magnitude * 0.2);

    // =========================================================
    // 1. SHAKE DETECTION LOGIC (ONLY Accelerometer)
    // =========================================================
    if (now >= this._shakeCooldownUntil) {
      if (magnitude > 1.6) {
        // Debounce distinct physical shakes (~400ms)
        if (now - this._lastShakeTime >= 400) {
          this._lastShakeTime = now;

          if (this._shakeTimeout) {
            clearTimeout(this._shakeTimeout);
            this._shakeTimeout = null;
          }

          this._shakeCount++;
          console.log(`[SHAKE] Strong shake detected (${this._shakeCount}/5)`);

          if (this._shakeCount >= 5) {
            console.log("[SHAKE] Threshold reached.\nTriggering SAFE_CHECK...");
            this._shakeCount = 0;
            this._shakeCooldownUntil = now + 8000;
            getEscalationService().triggerSafeCheck();
            return;
          } else {
            this._shakeTimeout = setTimeout(() => {
              console.log("[SHAKE] Timeout.\nResetting shake counter.");
              this._shakeCount = 0;
              this._shakeTimeout = null;
            }, 5000);
          }
        }
      }
    }

    // =========================================================
    // 2. FALL DETECTION LOGIC (ONLY Accelerometer)
    // =========================================================
    // Step C: Post-fall monitoring (Check stillness after impact)
    if (this._impactDetectedAt > 0) {
      // Allow 500ms for impact bounce to settle before checking for motion
      if (now - this._impactDetectedAt > 500) {
        // Stable stillness check: deviation < 0.75 from 1G at rest is considered "still"
        const deviation = Math.abs(magnitude - 1.0);
        if (deviation < 0.75) {
          // Phone is still; reset any accumulated noise ticks
          this._motionCounter = 0;
        } else {
          // Sustained movement detection (do not cancel on immediate single noise spike)
          this._motionCounter = (this._motionCounter || 0) + 1;
          if (this._motionCounter >= 5) { // ~500ms of sustained strong motion
            console.log("[FALL] Sustained movement detected after impact. Cancelling fall alert.");
            this._resetFallState();
          }
        }
      }
      return; // While in post-fall monitoring, do not check for new falls
    }

    // Step B: Impact detection (spike > 2.5 within 200-1500ms after free fall)
    if (this._freeFallDetectedAt > 0) {
      const timeSinceFall = now - this._freeFallDetectedAt;
      if (timeSinceFall > 1500) {
        // Free fall expired without impact
        this._freeFallDetectedAt = 0;
      } else if (timeSinceFall >= 200 && magnitude > 2.5) {
        console.log("[FALL] Impact detected after free fall! Monitoring for 5 seconds of stillness...");
        this._impactDetectedAt = now;
        this._freeFallDetectedAt = 0;
        this._motionCounter = 0;

        this._stillnessTimer = setTimeout(() => {
          console.log("[FALL] 5 seconds elapsed after impact.");
          const escService = getEscalationService();
          if (this.isActive && escService && escService.state && escService.state.status === 'IDLE') {
            console.log("[FALL] Guaranteed SAFE_CHECK execution triggered!");
            this._resetFallState();
            escService.triggerSafeCheck();
          } else {
            console.log(`[FALL] SAFE_CHECK skipped (isActive=${this.isActive}, status=${escService?.state?.status})`);
            this._resetFallState();
          }
        }, 5000);
        return;
      }
    }

    // Step A: Free fall detection (avg magnitude < 0.6)
    if (this._rollingAvg < 0.6) {
      if (this._freeFallDetectedAt === 0) {
        console.log("[FALL] Free fall detected (avg magnitude < 0.6)");
        this._freeFallDetectedAt = now;
      }
    }
  }

  _resetState() {
    this._rollingAvg = 1.0;

    // Reset Shake
    if (this._shakeTimeout) clearTimeout(this._shakeTimeout);
    this._shakeTimeout = null;
    this._shakeCount = 0;
    this._lastShakeTime = 0;
    this._shakeCooldownUntil = 0;

    // Reset Fall
    this._resetFallState();
  }

  _resetFallState() {
    this._freeFallDetectedAt = 0;
    this._impactDetectedAt = 0;
    this._motionCounter = 0;
    if (this._stillnessTimer) {
      clearTimeout(this._stillnessTimer);
      this._stillnessTimer = null;
    }
  }
}

export const sensorEngine = new SensorEngine();
export default sensorEngine;