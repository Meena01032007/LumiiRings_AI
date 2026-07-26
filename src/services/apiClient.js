import { APP_CONFIG } from '../config/appConfig';
import Constants from 'expo-constants';
import { secureGetItem } from './security/secureStorage';

let resolvedBaseUrlCache = null;
let lastConfiguredBaseUrl = null;
let currentUserId = null; // Set this after login

/** Call this right after OTP verification to attach userId to all backend requests */
export function setApiClientUserId(userId) {
  currentUserId = userId;
}

function getMetroHostUri() {
  return (
    Constants.expoConfig?.hostUri ||
    Constants.manifest2?.extra?.expoClient?.hostUri ||
    Constants.manifest?.hostUri ||
    Constants.manifest?.debuggerHost ||
    Constants.manifest2?.extra?.expoGo?.debuggerHost ||
    Constants.expoGoConfig?.debuggerHost ||
    Constants.expoConfig?.extra?.hostUri ||
    (Constants.experienceUrl ? Constants.experienceUrl.replace(/^exp:\/\//i, '').split('/')[0] : null) ||
    null
  );
}

let lastHealthVerifiedTime = 0;
let isDiscoveringInProgress = false;

function getCandidateLanHosts() {
  const hosts = new Set();

  // Priority 1: Metro Host URI (Active LAN connection between Expo app and PC)
  const hostUri = getMetroHostUri();
  if (hostUri) {
    const host = hostUri.split(':')[0];
    if (host && host !== 'localhost' && host !== '127.0.0.1') {
      hosts.add(host);
    }
  }

  // Priority 2: EXPO_PUBLIC_API_URL configured host from .env
  const configuredBaseUrl = APP_CONFIG.API_BASE_URL;
  const match = configuredBaseUrl.match(/^http:\/\/([^:]+):4000/i);
  if (match && match[1] && match[1] !== 'localhost' && match[1] !== '127.0.0.1') {
    hosts.add(match[1]);
  }

  // Priority 3: Android emulator loopback alias
  hosts.add('10.0.2.2');

  // Priority 4: Localhost / loopback (iOS simulator or local web)
  hosts.add('localhost');
  hosts.add('127.0.0.1');

  return Array.from(hosts);
}

function resolveBaseUrl() {
  const configuredBaseUrl = APP_CONFIG.API_BASE_URL;
  if (resolvedBaseUrlCache) {
    return resolvedBaseUrlCache;
  }
  lastConfiguredBaseUrl = configuredBaseUrl;

  // ─── PRODUCTION FAST PATH ───────────────────────────────────────────────
  // If the configured URL is an HTTPS URL (i.e. a deployed/production backend),
  // bypass ALL LAN-discovery logic entirely and use it directly.
  if (configuredBaseUrl.startsWith('https://')) {
    console.log('[API] Production HTTPS URL detected — skipping LAN discovery.');
    console.log('[API] Using configured base URL:', configuredBaseUrl);
    resolvedBaseUrlCache = configuredBaseUrl;
    lastHealthVerifiedTime = Date.now(); // treat as already verified
    return resolvedBaseUrlCache;
  }
  // ─────────────────────────────────────────────────────────────────────────

  const hostUri = getMetroHostUri();
  const isLocalOrLan =
    configuredBaseUrl.includes('localhost') ||
    configuredBaseUrl.includes('127.0.0.1') ||
    /^http:\/\/(?:10|192\.168|172\.(?:1[6-9]|2\d|3[01]))\.\d+\.\d+:4000/i.test(configuredBaseUrl);

  if (isLocalOrLan && hostUri) {
    const host = hostUri.split(':')[0];
    if (host && host !== 'localhost' && host !== '127.0.0.1') {
      resolvedBaseUrlCache = `http://${host}:4000/api/v1`;
      return resolvedBaseUrlCache;
    }
  }

  resolvedBaseUrlCache = configuredBaseUrl;
  return resolvedBaseUrlCache;
}

function resolveBackendOrigin() {
  const baseUrl = resolveBaseUrl();
  return baseUrl.replace(/\/api\/v1\/?$/, '');
}

async function discoverAndVerifyActiveLanIp() {
  if (isDiscoveringInProgress && resolvedBaseUrlCache) {
    return resolvedBaseUrlCache;
  }
  isDiscoveringInProgress = true;

  const candidateHosts = getCandidateLanHosts();
  const activeMetroUri = getMetroHostUri() || 'Not available';

  console.log('\n==========================================================');
  console.log('[API Network Audit] ACTIVE LAN IP DISCOVERY & HEALTH PROBE');
  console.log('==========================================================');
  console.log(`• Active Network Interfaces (Candidates): [${candidateHosts.join(', ')}]`);
  console.log(`• Metro Host Detection Address          : ${activeMetroUri}`);
  console.log(`• Backend Server Listen Address         : 0.0.0.0:4000 (LAN open)`);
  console.log('----------------------------------------------------------');

  let reachableHost = null;
  let lastFailureReason = 'No candidate host responded on port 4000.';

  for (const candidate of candidateHosts) {
    const testOrigin = `http://${candidate}:4000`;
    const healthUrl = `${testOrigin}/health`;
    console.log(`[API Network Audit] Health-check request: GET ${healthUrl}`);

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 2500);
      const res = await fetch(healthUrl, { signal: controller.signal });
      clearTimeout(timeoutId);

      const status = res.status;
      console.log(`[API Network Audit] HTTP response: ${status} ${res.statusText}`);

      if (res.ok) {
        const data = await res.json().catch(() => ({ status: 'ok' }));
        if (data && data.status === 'ok') {
          console.log(`[API Network Audit] ✅ Host verified reachable: ${candidate}`);
          reachableHost = candidate;
          break;
        }
      } else {
        lastFailureReason = `HTTP status ${status} returned from ${healthUrl}`;
      }
    } catch (err) {
      const errMsg = err?.message || err?.name || String(err);
      console.log(`[API Network Audit] Any fetch/network exception on ${candidate}: ${errMsg}`);
      if (errMsg.includes('NoRouteToHostException')) {
        lastFailureReason = `java.net.NoRouteToHostException: Host unreachable (${candidate}:4000). Device and PC are on different LAN subnets or Wi-Fi AP client isolation is enabled.`;
      } else if (errMsg.includes('Connection refused') || errMsg.includes('ECONNREFUSED')) {
        lastFailureReason = `Connection refused (${candidate}:4000). Backend node server is either stopped or blocked by Windows Firewall.`;
      } else if (errMsg.includes('AbortError') || errMsg.includes('timeout')) {
        lastFailureReason = `Connection timeout (${candidate}:4000). Check Wi-Fi adapter IP or Windows Defender Firewall rules for Node.js.`;
      } else {
        lastFailureReason = `fetch failed (${candidate}:4000): ${errMsg}`;
      }
    }
  }

  isDiscoveringInProgress = false;

  if (reachableHost) {
    const newBaseUrl = `http://${reachableHost}:4000/api/v1`;
    console.log(`• Selected LAN IP                       : ${reachableHost}`);
    console.log(`• Resolved API Base URL                 : ${newBaseUrl}`);
    console.log('==========================================================\n');
    resolvedBaseUrlCache = newBaseUrl;
    lastHealthVerifiedTime = Date.now();
    return newBaseUrl;
  }

  console.error(`• Exact reason if host resolution fails : ${lastFailureReason}`);
  console.log('==========================================================\n');
  throw new Error(
    `Backend server is unreachable (` +
      lastFailureReason +
      `).\n\nPlease verify:\n1. Backend server is running (node src/index.js listening on 0.0.0.0:4000)\n2. Android phone and laptop are connected to the exact same Wi-Fi network\n3. Windows Firewall has an inbound allow rule for TCP port 4000`
  );
}

async function ensureBackendReachable(currentBaseUrl) {
  // ─── PRODUCTION FAST PATH ───────────────────────────────────────────────
  // For HTTPS production URLs, never run LAN discovery. Trust the URL.
  if (currentBaseUrl.startsWith('https://')) {
    lastHealthVerifiedTime = Date.now();
    return currentBaseUrl;
  }
  // ─────────────────────────────────────────────────────────────────────────

  // If verified within the last 15 seconds, skip pre-flight check for performance
  if (Date.now() - lastHealthVerifiedTime < 15000 && resolvedBaseUrlCache) {
    return resolvedBaseUrlCache;
  }

  const backendOrigin = currentBaseUrl.replace(/\/api\/v1\/?$/, '');
  const healthUrl = `${backendOrigin}/health`;

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 2000);
    const res = await fetch(healthUrl, { signal: controller.signal });
    clearTimeout(timeoutId);

    if (res.ok) {
      lastHealthVerifiedTime = Date.now();
      return currentBaseUrl;
    }
  } catch (err) {
    // Current cache/base URL unreachable — initiate auto-discovery (LAN only)
  }

  // Trigger LAN host auto-discovery across candidate adapters
  return await discoverAndVerifyActiveLanIp();
}

import { supabase } from '../lib/supabase';

async function request(path, options = {}) {
  const { data: sessionData } = await supabase.auth.getSession().catch(() => ({ data: {} }));
  const token = sessionData?.session?.access_token || null;
  const isFormData = options.body && typeof options.body.append === 'function';

  // 1. Pre-flight health check and dynamic LAN IP failover
  let baseUrl = resolveBaseUrl();
  try {
    baseUrl = await ensureBackendReachable(baseUrl);
  } catch (healthErr) {
    console.error('[API Network Audit] Pre-flight health check failed before API request:', healthErr.message);
    throw healthErr;
  }

  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(options.headers ?? {}),
    // Always include the internal key so the backend internalGuard can
    // authenticate SOS routes regardless of whether a Supabase JWT is present.
    'x-internal-key': APP_CONFIG.INTERNAL_API_KEY,
    ...(currentUserId ? { 'x-user-id': currentUserId } : {}),
    // Also forward the Supabase Bearer token for routes that require full JWT auth.
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  const fullUrl = `${baseUrl}${path}`;
  const method = (options.method || 'GET').toUpperCase();
  const maxRetries = options.retries !== undefined ? options.retries : 2;
  let attempt = 0;
  let response;

  const currentHostUri =
    Constants.expoConfig?.hostUri ??
    Constants.manifest2?.extra?.expoClient?.hostUri ??
    'Not available';

  while (attempt <= maxRetries) {
    try {
      if (attempt > 0) {
        await new Promise((res) => setTimeout(res, Math.min(1000 * Math.pow(2, attempt - 1), 3000)));
      }

      // ─── DETAILED PRE-REQUEST DEBUG LOGGING ──────────────────────────────
      console.log('[API TRACE] Request:', method, fullUrl, options.body && !isFormData ? options.body : '(no body)');
      console.log('\n========== [API Request] ==========');
      console.log('API Base URL:', baseUrl);
      console.log('Full Request URL:', fullUrl);
      console.log('HTTP Method:', method);
      console.log('Request Headers:', JSON.stringify(headers, null, 2));
      if (options.body && !isFormData) {
        try {
          console.log('Request Body:', options.body);
        } catch (_) {}
      }
      console.log('Attempt:', attempt + 1, '/', maxRetries + 1);
      console.log('===================================\n');
      // ─────────────────────────────────────────────────────────────────────

      response = await fetch(fullUrl, {
        ...options,
        headers,
      });

      // ─── DETAILED POST-RESPONSE DEBUG LOGGING ────────────────────────────
      const resHeaderObj = {};
      try {
        response.headers.forEach((val, key) => { resHeaderObj[key] = val; });
      } catch (_) {}

      console.log('\n========== [API Response] ==========');
      console.log('URL:', fullUrl);
      console.log('HTTP Status:', response.status, response.statusText);
      console.log('Response Headers:', JSON.stringify(resHeaderObj, null, 2));
      // Clone body for logging without consuming the stream
      const cloned = response.clone();
      cloned.text().then(txt => {
        console.log('Response Body:', txt.substring(0, 1000));
      }).catch(() => {});
      console.log('====================================\n');
      // ─────────────────────────────────────────────────────────────────────

      break;
    } catch (error) {
      console.error('\n========== [API Network Error] ==========');
      console.error('URL:', fullUrl);
      console.error('Method:', method);
      console.error('Error message:', error?.message || error);
      console.error('Error name:', error?.name);
      console.error('Stack:', error?.stack);
      console.error('Attempt:', attempt + 1, '/', maxRetries + 1);
      console.error('==========================================\n');
      attempt++;
      if (attempt > maxRetries) {
        // Invalidate cache on persistent failure to force fresh discovery on next request
        resolvedBaseUrlCache = null;
        lastHealthVerifiedTime = 0;

        const exactReason = error?.message?.includes('NoRouteToHostException')
          ? `java.net.NoRouteToHostException: Host unreachable at ${baseUrl}.`
          : `fetch failed (${error?.message || 'Connection refused or timeout at ' + baseUrl}).`;

        console.error('[API Network Audit] Network request failed completely after retries:', {
          url: fullUrl,
          message: exactReason,
          name: error?.name,
        });

        throw new Error(
          `Backend server is unreachable (${exactReason}).\n\nCurrent backend:\n${baseUrl}`
        );
      }
    }
  }

  let rawText = '';
  let data = {};
  try {
    rawText = await response.text();
    data = JSON.parse(rawText);
  } catch (_) {
    console.warn('[API] Failed to parse response JSON. Raw text:', rawText.substring(0, 300));
  }

  if (!response.ok || data.success === false) {
    const message = data?.error?.message ?? `HTTP ${response.status}: ${rawText.substring(0, 200)}`;
    console.error('[API] Request failed:', method, fullUrl, '→', message);
    throw new Error(message);
  }
  return data.data ?? data;
}

export const apiClient = {
  getBaseUrl: resolveBaseUrl,
  getBackendOrigin: resolveBackendOrigin,
  health: async () => {
    const baseUrl = resolveBaseUrl();
    try {
      const verifiedUrl = await discoverAndVerifyActiveLanIp();
      const origin = verifiedUrl.replace(/\/api\/v1\/?$/, '');
      const response = await fetch(`${origin}/health`);
      const data = await response.json().catch(() => ({ status: 'ok' }));
      return data;
    } catch (error) {
      console.error('[API Network Audit] Backend health check failed:', error?.message);
      throw error;
    }
  },
  get: (path) => request(path, { method: 'GET' }),
  post: (path, body) => request(path, { method: 'POST', body: JSON.stringify(body) }),
  postForm: (path, formData) => request(path, { method: 'POST', body: formData }),
  put: (path, body) => request(path, { method: 'PUT', body: JSON.stringify(body) }),
  patch: (path, body) => request(path, { method: 'PATCH', body: JSON.stringify(body) }),
  delete: (path) => request(path, { method: 'DELETE' }),
};
