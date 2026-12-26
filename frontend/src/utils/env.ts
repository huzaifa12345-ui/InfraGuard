/** Centralized typed environment configuration for the InfraGuard frontend. */

export const env = {
  appName: import.meta.env.VITE_APP_NAME || "InfraGuard",
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:5000/api/v1",
  apiTimeoutMs: Number(import.meta.env.VITE_API_TIMEOUT_MS || 15000),
  defaultMapLat: Number(import.meta.env.VITE_DEFAULT_MAP_LAT || 31.5204),
  defaultMapLng: Number(import.meta.env.VITE_DEFAULT_MAP_LNG || 74.3587),
  defaultMapZoom: Number(import.meta.env.VITE_DEFAULT_MAP_ZOOM || 12),
} as const;
