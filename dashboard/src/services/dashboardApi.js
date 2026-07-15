/**
 * dashboardApi.js — Lumiiring Web Dashboard API client
 *
 * ============================================================
 * HOW TO CHANGE THE BACKEND IP
 * ============================================================
 * Edit the root .env file (project root, not this directory):
 *   EXPO_PUBLIC_API_URL=http://YOUR_LAPTOP_IP:4000/api/v1
 *
 * Both the React Native app and this dashboard read from that
 * single variable. No other file should ever need updating.
 * ============================================================
 */

const _rawApiUrl = process.env.EXPO_PUBLIC_API_URL;

if (!_rawApiUrl) {
  throw new Error(
    'Missing EXPO_PUBLIC_API_URL. ' +
    'Please set it in the root .env file: ' +
    'EXPO_PUBLIC_API_URL=http://YOUR_IP:4000/api/v1'
  );
}

const BASE_URL = _rawApiUrl.trim();

export async function getUserStatus(userId, token) {
  const response = await fetch(`${BASE_URL}/dashboard/users/${userId}/status`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.json();
}

export async function getUserAlerts(userId, token) {
  const response = await fetch(`${BASE_URL}/dashboard/users/${userId}/alerts`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.json();
}
