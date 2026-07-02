import { APP_CONFIG } from '../config/appConfig';
import Constants from 'expo-constants';
import { secureGetItem } from './security/secureStorage';

let resolvedBaseUrlCache = null;
let currentUserId = null; // Set this after login

/** Call this right after OTP verification to attach userId to all backend requests */
export function setApiClientUserId(userId) {
  currentUserId = userId;
}

function resolveBaseUrl() {
  if (resolvedBaseUrlCache) return resolvedBaseUrlCache;

  const configuredBaseUrl = APP_CONFIG.API_BASE_URL;
  const isLocalhost =
    configuredBaseUrl.includes('localhost') || configuredBaseUrl.includes('127.0.0.1');

  if (!isLocalhost) {
    resolvedBaseUrlCache = configuredBaseUrl;
    return resolvedBaseUrlCache;
  }

  const hostUri =
    Constants.expoConfig?.hostUri ??
    Constants.manifest2?.extra?.expoClient?.hostUri ??
    null;

  if (!hostUri) {
    resolvedBaseUrlCache = configuredBaseUrl;
    return resolvedBaseUrlCache;
  }

  const host = hostUri.split(':')[0];
  resolvedBaseUrlCache = configuredBaseUrl
    .replace('localhost', host)
    .replace('127.0.0.1', host);
  return resolvedBaseUrlCache;
}

function resolveBackendOrigin() {
  const baseUrl = resolveBaseUrl();
  return baseUrl.replace(/\/api\/v1\/?$/, '');
}

import { supabase } from '../lib/supabase';

async function request(path, options = {}) {
  const { data: sessionData } = await supabase.auth.getSession().catch(() => ({ data: {} }));
  const token = sessionData?.session?.access_token || null;
  const isFormData = options.body && typeof options.body.append === 'function';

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

  const baseUrl = resolveBaseUrl();
  let response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers,
    });
  } catch (error) {
    console.error('[API] Network request failed:', {
      url: `${baseUrl}${path}`,
      message: error?.message,
      name: error?.name,
    });
    throw new Error(
      `Network request failed. Ensure backend is running and reachable at ${baseUrl}. ${error?.message || ''}`.trim()
    );
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.success === false) {
    const message = data?.error?.message ?? `HTTP ${response.status}`;
    throw new Error(message);
  }
  return data.data ?? data;
}

export const apiClient = {
  getBaseUrl: resolveBaseUrl,
  getBackendOrigin: resolveBackendOrigin,
  health: async () => {
    const healthUrl = `${resolveBackendOrigin()}/health`;
    console.log('[API] Checking backend health:', healthUrl);

    try {
      const response = await fetch(healthUrl);
      const data = await response.json().catch(() => ({}));

      if (!response.ok || data?.status !== 'ok') {
        throw new Error(`Health check failed with HTTP ${response.status}`);
      }

      console.log('[API] Backend health OK:', JSON.stringify(data));
      return data;
    } catch (error) {
      console.error('[API] Backend health check network error:', {
        url: healthUrl,
        message: error?.message,
        name: error?.name,
      });
      throw new Error(
        `Backend health check failed. Ensure backend is running and reachable at ${healthUrl}. ${error?.message || ''}`.trim()
      );
    }
  },
  get: (path) => request(path, { method: 'GET' }),
  post: (path, body) => request(path, { method: 'POST', body: JSON.stringify(body) }),
  postForm: (path, formData) => request(path, { method: 'POST', body: formData }),
  put: (path, body) => request(path, { method: 'PUT', body: JSON.stringify(body) }),
  patch: (path, body) => request(path, { method: 'PATCH', body: JSON.stringify(body) }),
  delete: (path) => request(path, { method: 'DELETE' }),
};
