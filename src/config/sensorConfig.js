/**
 * SENSOR_CONFIG – Static baseline values for the Emergency Detection System.
 * These are the hard-coded defaults. The user-facing values that override
 * these at runtime are stored in AsyncStorage under '@lumiiring_auto_sos_settings'
 * and loaded by SensorEngine on startMonitoring().
 */
export const SENSOR_CONFIG = {
  // ─── Accelerometer ───────────────────────────────────────────────────
  /** Impact threshold in G-force. Spikes above this are flagged as impacts. */
  IMPACT_THRESHOLD_G: 3.5,

  /** Rapid acceleration: current - rolling average > this value triggers a signal */
  SUDDEN_ACCEL_DELTA_G: 2.5,

  /** Rapid deceleration: rolling average - current > this value triggers a signal */
  SUDDEN_DECEL_DELTA_G: 2.5,

  /** Stillness threshold after impact: near 1G (gravity only) means user may be incapacitated */
  STILLNESS_THRESHOLD_G: 0.2,

  // ─── Gyroscope ───────────────────────────────────────────────────────
  /** Sudden rotation spike threshold in radians/second */
  ROTATION_THRESHOLD_RAD: 4.0,

  /** Tumbling: sustained rotation above this for TUMBLE_DURATION_MS is flagged */
  TUMBLE_THRESHOLD_RAD: 2.5,
  TUMBLE_DURATION_MS: 500,

  // ─── Light Sensor ─────────────────────────────────────────────────────
  /** Darkness threshold: lux drops from above HIGH to below LOW = sudden darkness */
  LIGHT_HIGH_LUX: 100,
  LIGHT_LOW_LUX: 5,

  // ─── Timing ───────────────────────────────────────────────────────────
  /** Sensor update intervals – battery-efficient */
  ACCEL_UPDATE_INTERVAL_MS: 500,
  GYRO_UPDATE_INTERVAL_MS: 500,
  LIGHT_UPDATE_INTERVAL_MS: 1000,

  /** Score window: signals older than this do not contribute (decay) */
  SCORE_DECAY_WINDOW_MS: 4000,

  /** How long after impact to watch for inactivity */
  POST_IMPACT_INACTIVITY_WINDOW_MS: 5000,

  // ─── Escalation Countdown Defaults ───────────────────────────────────
  /** Stage 1 "Are you safe?" countdown in seconds */
  STAGE1_COUNTDOWN_SEC: 30,

  /** Stage 2 "No Response Detected" countdown in seconds */
  STAGE2_COUNTDOWN_SEC: 15,

  // ─── Emergency Confidence Score ───────────────────────────────────────
  /** Default trigger threshold (overridable via Settings) */
  DEFAULT_TRIGGER_SCORE: 80,
};
