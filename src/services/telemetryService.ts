import { resolveApiBaseUrl } from './jarvisApi';
import { nativeBridge } from './nativeBridge';
import type { RealSystemTelemetry, WeatherTelemetry } from '../types/jarvis';

const WEATHER_CITY_STORAGE_KEY = 'jarvis_hud_weather_city_v1';
const WEATHER_COORDS_STORAGE_KEY = 'jarvis_hud_weather_coords_v1';
const LOCATION_PERMISSION_STORAGE_KEY = 'jarvis_hud_location_perm_v1';

export type StoredLocationPermissionStatus = 'granted' | 'denied' | null;

export interface LocationDetectResult {
  status: 'granted' | 'denied' | 'unavailable' | 'timeout';
  lat?: number;
  lon?: number;
  message?: string;
}

interface NavigatorExtended extends Navigator {
  deviceMemory?: number;
  connection?: {
    type?: string;
    effectiveType?: string;
    downlink?: number;
    rtt?: number;
  };
  getBattery?: () => Promise<{
    level: number;
    charging: boolean;
  }>;
}

interface PerformanceExtended extends Performance {
  memory?: {
    usedJSHeapSize: number;
    totalJSHeapSize: number;
    jsHeapSizeLimit: number;
  };
}

export function getSavedWeatherCity(): string {
  try {
    return localStorage.getItem(WEATHER_CITY_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function saveWeatherCity(city: string): void {
  try {
    localStorage.setItem(WEATHER_CITY_STORAGE_KEY, city.trim());
  } catch {
    // Ignore storage errors
  }
}

export function clearSavedWeatherCity(): void {
  try {
    localStorage.removeItem(WEATHER_CITY_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function getSavedWeatherCoords(): { lat: number; lon: number } | null {
  try {
    const raw = localStorage.getItem(WEATHER_COORDS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { lat?: number; lon?: number };
    if (typeof parsed.lat === 'number' && typeof parsed.lon === 'number') {
      return { lat: parsed.lat, lon: parsed.lon };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveWeatherCoords(lat: number, lon: number): void {
  try {
    localStorage.setItem(WEATHER_COORDS_STORAGE_KEY, JSON.stringify({ lat, lon }));
  } catch {
    // Ignore
  }
}

export function clearSavedWeatherCoords(): void {
  try {
    localStorage.removeItem(WEATHER_COORDS_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function getStoredLocationPermissionStatus(): StoredLocationPermissionStatus {
  try {
    const val = localStorage.getItem(LOCATION_PERMISSION_STORAGE_KEY);
    return val === 'granted' || val === 'denied' ? val : null;
  } catch {
    return null;
  }
}

function saveLocationPermissionStatus(status: 'granted' | 'denied'): void {
  try {
    localStorage.setItem(LOCATION_PERMISSION_STORAGE_KEY, status);
  } catch {
    // Ignore
  }
}

export async function fetchRealWeather(options: {
  backendUrl?: string;
  city?: string;
  lat?: number;
  lon?: number;
}): Promise<WeatherTelemetry> {
  const base = resolveApiBaseUrl(options.backendUrl || '');
  const params = new URLSearchParams();
  if (typeof options.lat === 'number' && typeof options.lon === 'number') {
    params.set('lat', String(options.lat));
    params.set('lon', String(options.lon));
  } else if (options.city?.trim()) {
    params.set('city', options.city.trim());
  } else {
    return {
      status: 'needs_location',
    };
  }

  try {
    const resp = await fetch(`${base}/api/system/weather?${params.toString()}`);
    const data = (await resp.json().catch(() => null)) as {
      locationName?: string;
      temperatureC?: number;
      feelsLikeC?: number;
      humidity?: number | null;
      windKmh?: number | null;
      weatherCode?: number;
      condition?: string;
      isDay?: boolean;
      precipitationProbability?: number | null;
      rainMm?: number | null;
      dailyMaxC?: number | null;
      dailyMinC?: number | null;
      rainForecastSummary?: string;
      alerts?: string[];
      updatedAt?: string;
      error?: string;
    } | null;

    if (!resp.ok || !data || typeof data.temperatureC !== 'number') {
      return {
        status: 'unavailable',
        error: data?.error || 'Weather telemetry unavailable.',
      };
    }

    return {
      status: 'ready',
      locationName: data.locationName,
      temperatureC: data.temperatureC,
      feelsLikeC: data.feelsLikeC,
      humidity: data.humidity ?? null,
      windKmh: data.windKmh ?? null,
      weatherCode: data.weatherCode ?? 0,
      condition: data.condition || 'Clear',
      isDay: data.isDay !== false,
      precipitationProbability: data.precipitationProbability ?? null,
      rainMm: data.rainMm ?? null,
      dailyMaxC: data.dailyMaxC ?? null,
      dailyMinC: data.dailyMinC ?? null,
      rainForecastSummary: data.rainForecastSummary,
      alerts: Array.isArray(data.alerts) ? data.alerts : [],
      updatedAt: data.updatedAt,
    };
  } catch {
    return {
      status: 'unavailable',
      error: 'Unable to reach weather telemetry server.',
    };
  }
}

function getBrowserPosition(
  options: PositionOptions
): Promise<{ ok: true; lat: number; lon: number } | { ok: false; code: number }> {
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          ok: true,
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
        });
      },
      (err) => {
        resolve({ ok: false, code: err?.code ?? 2 });
      },
      options
    );
  });
}

async function queryBrowserGeoPermission(): Promise<PermissionState | null> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.permissions ||
    typeof navigator.permissions.query !== 'function'
  ) {
    return null;
  }
  try {
    const status = await navigator.permissions.query({ name: 'geolocation' });
    return status.state;
  } catch {
    return null;
  }
}

export async function isLocationPermissionGrantedSilently(): Promise<boolean> {
  if (nativeBridge.isNativeAndroid()) {
    try {
      const status = await nativeBridge.deviceControl.getLocationStatus();
      if (status.permissionState === 'granted') {
        saveLocationPermissionStatus('granted');
        return true;
      }
      if (status.permissionState === 'denied') {
        saveLocationPermissionStatus('denied');
      }
      return false;
    } catch {
      return false;
    }
  }

  const livePerm = await queryBrowserGeoPermission();
  if (livePerm === 'granted') {
    saveLocationPermissionStatus('granted');
    return true;
  }
  if (livePerm === 'denied') {
    saveLocationPermissionStatus('denied');
  }
  return false;
}

export async function detectDeviceLocation(options?: {
  requestPermission?: boolean;
}): Promise<LocationDetectResult> {
  const requestPermission = options?.requestPermission !== false;
  const storedPerm = getStoredLocationPermissionStatus();

  if (nativeBridge.isNativeAndroid()) {
    try {
      const status = await nativeBridge.deviceControl.getLocationStatus();
      const liveGranted = status.permissionState === 'granted';

      if (liveGranted) {
        saveLocationPermissionStatus('granted');
        if (!status.servicesEnabled) {
          return {
            status: 'unavailable',
            message:
              'Location services (GPS) are turned off. Enable GPS in Android settings or tap City.',
          };
        }
      } else {
        if (storedPerm === 'denied' || status.permissionState === 'denied') {
          saveLocationPermissionStatus('denied');
          return {
            status: 'denied',
            message:
              'Location permission was denied. Enable Location in Android App Settings or tap City.',
          };
        }
        if (!requestPermission) {
          return {
            status: 'denied',
            message: 'Location permission has not been granted yet.',
          };
        }
      }

      const nativeRes = await nativeBridge.deviceControl.getDeviceLocation({
        requestPermission,
      });

      if (
        nativeRes.status === 'granted' &&
        typeof nativeRes.lat === 'number' &&
        typeof nativeRes.lon === 'number'
      ) {
        saveLocationPermissionStatus('granted');
        saveWeatherCoords(nativeRes.lat, nativeRes.lon);
        return {
          status: 'granted',
          lat: nativeRes.lat,
          lon: nativeRes.lon,
        };
      }

      if (nativeRes.status === 'denied') {
        saveLocationPermissionStatus('denied');
        return {
          status: 'denied',
          message:
            'Location permission was denied. Tap City to enter your city manually.',
        };
      }

      if (nativeRes.status === 'timeout') {
        return {
          status: 'timeout',
          message:
            nativeRes.reason ||
            'GPS fix timed out. Tap Locate to retry or City to search manually.',
        };
      }

      return {
        status: 'unavailable',
        message:
          nativeRes.reason ||
          'Location services are unavailable on this device. Tap City to enter your city.',
      };
    } catch {
      return {
        status: 'unavailable',
        message:
          'Unable to access Android location services. Tap City to enter your city manually.',
      };
    }
  }

  // Web / Google AI Studio Preview geolocation flow
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return {
      status: 'unavailable',
      message:
        'Location services are unavailable in this browser. Tap City to enter your city manually.',
    };
  }

  const livePerm = await queryBrowserGeoPermission();
  if (livePerm === 'granted') {
    saveLocationPermissionStatus('granted');
  } else if (livePerm === 'denied' || storedPerm === 'denied') {
    saveLocationPermissionStatus('denied');
    return {
      status: 'denied',
      message:
        'Location permission was denied. Allow location in browser settings or tap City.',
    };
  } else if (!requestPermission) {
    return {
      status: 'denied',
      message: 'Location permission has not been granted yet.',
    };
  }

  const primary = await getBrowserPosition({
    enableHighAccuracy: true,
    timeout: 8000,
    maximumAge: 180_000,
  });

  if (primary.ok) {
    saveLocationPermissionStatus('granted');
    saveWeatherCoords(primary.lat, primary.lon);
    return { status: 'granted', lat: primary.lat, lon: primary.lon };
  }

  if (primary.code === 1) {
    saveLocationPermissionStatus('denied');
    return {
      status: 'denied',
      message:
        'Location permission was denied or blocked in preview. Tap City to enter your city.',
    };
  }

  // Fallback for desktops/environments without hardware GPS (Wi-Fi / network location)
  const fallback = await getBrowserPosition({
    enableHighAccuracy: false,
    timeout: 7000,
    maximumAge: 300_000,
  });

  if (fallback.ok) {
    saveLocationPermissionStatus('granted');
    saveWeatherCoords(fallback.lat, fallback.lon);
    return { status: 'granted', lat: fallback.lat, lon: fallback.lon };
  }

  if (fallback.code === 1) {
    saveLocationPermissionStatus('denied');
    return {
      status: 'denied',
      message:
        'Location permission was denied or blocked in preview. Tap City to enter your city.',
    };
  }

  if (fallback.code === 3) {
    return {
      status: 'timeout',
      message:
        'Location detection timed out. Tap Locate to retry or City to search manually.',
    };
  }

  return {
    status: 'unavailable',
    message:
      'Location services are unavailable on this device. Tap City to enter your city manually.',
  };
}

export async function requestGeolocationCoords(): Promise<{
  lat: number;
  lon: number;
} | null> {
  const result = await detectDeviceLocation({ requestPermission: true });
  if (
    result.status === 'granted' &&
    typeof result.lat === 'number' &&
    typeof result.lon === 'number'
  ) {
    return { lat: result.lat, lon: result.lon };
  }
  return null;
}

export function measureJarvisLocalStorageKb(): number {
  try {
    let totalBytes = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('jarvis')) {
        const v = localStorage.getItem(k) || '';
        totalBytes += (k.length + v.length) * 2;
      }
    }
    return Math.max(1, Math.round((totalBytes / 1024) * 10) / 10);
  } catch {
    return 0;
  }
}

export async function collectRealBrowserTelemetry(): Promise<
  Partial<RealSystemTelemetry>
> {
  const nav = (typeof navigator !== 'undefined' ? navigator : {}) as NavigatorExtended;
  const perf = (typeof performance !== 'undefined' ? performance : {}) as PerformanceExtended;

  const hardwareConcurrency =
    typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : null;
  const deviceMemoryGb =
    typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null;

  const jsHeapUsedMb = perf.memory
    ? Math.round((perf.memory.usedJSHeapSize / (1024 * 1024)) * 10) / 10
    : null;
  const jsHeapLimitMb = perf.memory
    ? Math.round(perf.memory.jsHeapSizeLimit / (1024 * 1024))
    : null;

  let storageUsedMb: number | null = null;
  let storageQuotaMb: number | null = null;
  if (nav.storage && typeof nav.storage.estimate === 'function') {
    try {
      const est = await nav.storage.estimate();
      if (typeof est.usage === 'number') {
        storageUsedMb = Math.round((est.usage / (1024 * 1024)) * 100) / 100;
      }
      if (typeof est.quota === 'number') {
        storageQuotaMb = Math.round(est.quota / (1024 * 1024));
      }
    } catch {
      // Ignore storage permission blocks
    }
  }

  let batteryLevel: number | null = null;
  let batteryCharging: boolean | null = null;
  let batterySupported = false;
  if (typeof nav.getBattery === 'function') {
    try {
      const bat = await nav.getBattery();
      batterySupported = true;
      batteryLevel = Math.round(bat.level * 100);
      batteryCharging = Boolean(bat.charging);
    } catch {
      batterySupported = false;
    }
  }

  const conn = nav.connection;
  return {
    hardwareConcurrency,
    deviceMemoryGb,
    jsHeapUsedMb,
    jsHeapLimitMb,
    storageUsedMb,
    storageQuotaMb,
    jarvisLocalKb: measureJarvisLocalStorageKb(),
    batteryLevel,
    batteryCharging,
    batterySupported,
    connectionType: conn?.type ?? null,
    effectiveType: conn?.effectiveType ?? null,
    downlinkMbps: typeof conn?.downlink === 'number' ? conn.downlink : null,
    rttMs: typeof conn?.rtt === 'number' ? conn.rtt : null,
  };
}

export async function probeServerTelemetry(backendUrl: string): Promise<{
  latencyMs: number | null;
  hostTotalMemMb: number | null;
  hostUsedMemMb: number | null;
  hostCpuCount: number | null;
  hostLoad1m: number | null;
  hostUptimeSec: number | null;
}> {
  const base = resolveApiBaseUrl(backendUrl);
  const t0 = performance.now();
  try {
    const resp = await fetch(`${base}/api/system/telemetry`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(4500),
    });
    const latencyMs = Math.max(1, Math.round(performance.now() - t0));
    if (!resp.ok) {
      return {
        latencyMs,
        hostTotalMemMb: null,
        hostUsedMemMb: null,
        hostCpuCount: null,
        hostLoad1m: null,
        hostUptimeSec: null,
      };
    }
    const data = (await resp.json()) as {
      totalMemMb?: number;
      usedMemMb?: number;
      cpuCount?: number;
      loadAvg1m?: number;
      uptimeSec?: number;
    };
    return {
      latencyMs,
      hostTotalMemMb: data.totalMemMb ?? null,
      hostUsedMemMb: data.usedMemMb ?? null,
      hostCpuCount: data.cpuCount ?? null,
      hostLoad1m: data.loadAvg1m ?? null,
      hostUptimeSec: data.uptimeSec ?? null,
    };
  } catch {
    return {
      latencyMs: null,
      hostTotalMemMb: null,
      hostUsedMemMb: null,
      hostCpuCount: null,
      hostLoad1m: null,
      hostUptimeSec: null,
    };
  }
}
