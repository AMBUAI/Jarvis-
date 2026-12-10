import { resolveApiBaseUrl } from './jarvisApi';
import type { RealSystemTelemetry, WeatherTelemetry } from '../types/jarvis';

const WEATHER_CITY_STORAGE_KEY = 'jarvis_hud_weather_city_v1';
const WEATHER_COORDS_STORAGE_KEY = 'jarvis_hud_weather_coords_v1';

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
      updatedAt: data.updatedAt,
    };
  } catch {
    return {
      status: 'unavailable',
      error: 'Unable to reach weather telemetry server.',
    };
  }
}

export async function requestGeolocationCoords(): Promise<{
  lat: number;
  lon: number;
} | null> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return null;
  }
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
        };
        saveWeatherCoords(coords.lat, coords.lon);
        resolve(coords);
      },
      () => resolve(null),
      { enableHighAccuracy: false, timeout: 7000, maximumAge: 300_000 }
    );
  });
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
