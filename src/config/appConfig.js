/**
 * appConfig.js — Lumiiring App Configuration
 *
 * ============================================================
 * HOW TO CHANGE THE BACKEND IP
 * ============================================================
 * 1. Open the root `.env` file in the project root directory.
 * 2. Update the value of EXPO_PUBLIC_API_URL.
 *    Example:
 *      EXPO_PUBLIC_API_URL=http://10.115.118.40:4000/api/v1
 * 3. Restart the Expo dev server:
 *      npx expo start --clear
 * 4. Done — NO other file needs to be edited.
 *
 * The .env file is the ONLY place this value should ever be set.
 * Never hardcode an IP address anywhere in the source code.
 * ============================================================
 */

const _rawApiUrl = process.env.EXPO_PUBLIC_API_URL;

if (!_rawApiUrl || _rawApiUrl.trim() === '') {
  console.warn(
    '[appConfig] EXPO_PUBLIC_API_URL is not set in .env. Defaulting to http://localhost:4000/api/v1 (apiClient will auto-resolve active Metro LAN IP dynamically).'
  );
}

/** Trimmed base URL guaranteed to be non-empty */
const API_BASE_URL = (_rawApiUrl && _rawApiUrl.trim() !== '') ? _rawApiUrl.trim() : 'https://lumiirings-ai.onrender.com/api/v1';

export const APP_CONFIG = {
  /** Backend API base URL — sourced from EXPO_PUBLIC_API_URL in .env */
  API_BASE_URL,

  // Must match JWT_SECRET in backend/.env
  INTERNAL_API_KEY: '020458020458',

  RISK_THRESHOLDS: {
    HIGH: 0.75,
    MEDIUM: 0.45,
  },

  MONITORING: {
    INFERENCE_INTERVAL_MS: 8000,
    LOCATION_INTERVAL_MS: 7000,
    SENSOR_INTERVAL_MS: 1000,
  },
};


