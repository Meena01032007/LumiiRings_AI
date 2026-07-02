/**
 * EmergencyDetectionService – Compatibility shim.
 *
 * Phase 1 referenced this service from App.js for sensor monitoring.
 * Phase 2 consolidates all sensor logic into SensorEngine to prevent
 * duplicate Accelerometer/Gyroscope subscriptions.
 *
 * This shim delegates all calls to sensorEngine, preserving the existing
 * App.js import without any breaking changes.
 */

import { sensorEngine } from './sensorEngine';

class EmergencyDetectionService {
  startMonitoring() {
    console.log('[EmergencyDetectionService] Delegating to SensorEngine.startMonitoring()');
    sensorEngine.startMonitoring();
  }

  stopMonitoring() {
    console.log('[EmergencyDetectionService] Delegating to SensorEngine.stopMonitoring()');
    sensorEngine.stopMonitoring();
  }
}

export const emergencyDetectionService = new EmergencyDetectionService();
