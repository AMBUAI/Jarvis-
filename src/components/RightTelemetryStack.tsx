import { useEffect, useState } from 'react';
import {
  Battery,
  BatteryCharging,
  Cloud,
  CloudLightning,
  CloudRain,
  Cpu,
  HardDrive,
  MapPin,
  RefreshCw,
  Sun,
  Trash2,
} from 'lucide-react';
import type { RealSystemTelemetry, WeatherTelemetry } from '../types/jarvis';

interface RightTelemetryStackProps {
  weather: WeatherTelemetry;
  telemetry: RealSystemTelemetry;
  completedRemindersCount: number;
  onRequestWeatherLocation: () => void;
  onSearchWeatherCity: (city: string) => void;
  onClearCompletedReminders: () => void;
  compact?: boolean;
}

function AnimatedWeatherGlyph({ code = 0, isDay = true }: { code?: number; isDay?: boolean }) {
  if (code >= 95) {
    return <CloudLightning className="w-6 h-6 text-cyan-200 animate-weather-float" />;
  }
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
    return (
      <div className="relative flex flex-col items-center">
        <CloudRain className="w-6 h-6 text-cyan-300 animate-weather-float" />
        <span
          aria-hidden="true"
          className="w-0.5 h-1.5 bg-cyan-300 rounded-full animate-rain-drop"
        />
      </div>
    );
  }
  if (code >= 2 && code <= 48) {
    return <Cloud className="w-6 h-6 text-slate-200 animate-weather-float" />;
  }
  return (
    <Sun
      className={`w-6 h-6 animate-reactor-cw-slow ${
        isDay ? 'text-cyan-200' : 'text-slate-300'
      }`}
    />
  );
}

function CircularGauge({
  valuePct,
  label,
  primaryText,
  subText,
}: {
  valuePct: number | null;
  label: string;
  primaryText: string;
  subText: string;
}) {
  const r = 24;
  const c = 2 * Math.PI * r;
  const pct = valuePct !== null ? Math.min(100, Math.max(0, valuePct)) : 0;
  const offset = valuePct !== null ? c - (pct / 100) * c : c * 0.78;

  return (
    <div className="stark-panel stark-chamfer-sm p-2.5 flex items-center gap-2.5">
      <div className="relative w-14 h-14 shrink-0 flex items-center justify-center">
        <svg viewBox="0 0 60 60" className="w-full h-full">
          <g className="animate-reactor-cw-slow" style={{ transformOrigin: '30px 30px' }}>
            <circle
              cx="30"
              cy="30"
              r="28"
              fill="none"
              stroke="rgba(56,189,248,0.22)"
              strokeWidth="1"
              strokeDasharray="6 6"
            />
          </g>
          <circle
            cx="30"
            cy="30"
            r={r}
            fill="none"
            stroke="rgba(148,163,184,0.16)"
            strokeWidth="3.5"
          />
          <circle
            cx="30"
            cy="30"
            r={r}
            fill="none"
            stroke={valuePct !== null ? '#22D3EE' : '#475569'}
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={offset}
            transform="rotate(-90 30 30)"
            className="transition-all duration-500"
          />
        </svg>
        <span className="absolute font-mono tabular-nums text-[10px] font-semibold text-cyan-100">
          {valuePct !== null ? `${Math.round(pct)}%` : 'N/A'}
        </span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate-400">
          {label}
        </p>
        <p className="font-mono tabular-nums text-xs font-semibold text-white truncate">
          {primaryText}
        </p>
        <p className="font-mono tabular-nums text-[10px] text-cyan-300/85 truncate">
          {subText}
        </p>
      </div>
    </div>
  );
}

export function RightTelemetryStack({
  weather,
  telemetry,
  completedRemindersCount,
  onRequestWeatherLocation,
  onSearchWeatherCity,
  onClearCompletedReminders,
  compact = false,
}: RightTelemetryStackProps) {
  const [cityInput, setCityInput] = useState('');
  const [showCityForm, setShowCityForm] = useState(false);
  const [clockNow, setClockNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setClockNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const secAngle = clockNow.getSeconds() * 6;
  const minAngle = clockNow.getMinutes() * 6 + clockNow.getSeconds() * 0.1;
  const sysTimeStr = clockNow.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  // Real RAM computation (Browser JS Heap or Host RAM if available; never fabricated)
  const ramPct =
    telemetry.jsHeapUsedMb !== null && telemetry.jsHeapLimitMb
      ? Math.round((telemetry.jsHeapUsedMb / telemetry.jsHeapLimitMb) * 100)
      : telemetry.hostUsedMemMb !== null && telemetry.hostTotalMemMb
      ? Math.round((telemetry.hostUsedMemMb / telemetry.hostTotalMemMb) * 100)
      : null;

  const ramPrimary =
    telemetry.jsHeapUsedMb !== null
      ? `${telemetry.jsHeapUsedMb} MB`
      : telemetry.hostUsedMemMb !== null
      ? `${telemetry.hostUsedMemMb} MB`
      : telemetry.deviceMemoryGb !== null
      ? `${telemetry.deviceMemoryGb} GB Device`
      : 'Browser Restricted';

  const ramSub =
    telemetry.deviceMemoryGb !== null
      ? `${telemetry.deviceMemoryGb} GB RAM`
      : telemetry.jsHeapLimitMb !== null
      ? `Limit ${telemetry.jsHeapLimitMb} MB`
      : 'No Heap API';

  // Real Storage / Bin Monitor
  const storagePct =
    telemetry.storageUsedMb !== null && telemetry.storageQuotaMb
      ? Math.max(
          1,
          Math.min(100, (telemetry.storageUsedMb / telemetry.storageQuotaMb) * 100)
        )
      : null;

  const storagePrimary =
    telemetry.storageUsedMb !== null
      ? `${telemetry.storageUsedMb} MB`
      : `${telemetry.jarvisLocalKb} KB`;

  const storageSub =
    telemetry.storageQuotaMb !== null
      ? `Quota ${(telemetry.storageQuotaMb / 1024).toFixed(1)} GB`
      : `Vault ${telemetry.jarvisLocalKb} KB`;

  return (
    <div className={compact ? 'grid grid-cols-1 sm:grid-cols-2 gap-2.5' : 'flex flex-col gap-2.5'}>
      {/* A. REAL WEATHER PANEL */}
      <section
        aria-label="Weather Telemetry"
        className="stark-panel stark-chamfer p-3 space-y-2"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] tracking-[0.16em] uppercase text-slate-400">
            Weather Sensor
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onRequestWeatherLocation}
              disabled={weather.status === 'loading'}
              title="Detect local weather coordinates via GPS"
              className="min-h-[28px] px-2 rounded border border-cyan-400/35 bg-cyan-400/10 text-[10px] font-mono text-cyan-200 hover:bg-cyan-400/20 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1 cursor-pointer"
            >
              <MapPin className="w-3 h-3" />
              <span>Locate</span>
            </button>
            <button
              type="button"
              onClick={() => setShowCityForm((v) => !v)}
              className="min-h-[28px] px-2 rounded border border-slate-700 text-[10px] font-mono text-slate-300 hover:border-cyan-400/50 cursor-pointer"
            >
              City
            </button>
          </div>
        </div>

        {showCityForm ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!cityInput.trim()) return;
              onSearchWeatherCity(cityInput.trim());
              setShowCityForm(false);
            }}
            className="flex items-center gap-1.5"
          >
            <input
              type="text"
              value={cityInput}
              onChange={(e) => setCityInput(e.target.value)}
              placeholder="Enter city (e.g. Mumbai)"
              className="flex-1 min-w-0 min-h-[34px] px-2.5 rounded bg-black/80 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-cyan-400"
            />
            <button
              type="submit"
              className="min-h-[34px] px-2.5 rounded border border-cyan-400/50 bg-cyan-400/15 text-[11px] font-mono text-cyan-100 cursor-pointer"
            >
              Sync
            </button>
          </form>
        ) : null}

        {weather.status === 'ready' && typeof weather.temperatureC === 'number' ? (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-lg bg-cyan-400/10 border border-cyan-400/30 flex items-center justify-center shrink-0">
                  <AnimatedWeatherGlyph
                    code={weather.weatherCode}
                    isDay={weather.isDay}
                  />
                </div>
                <div className="min-w-0">
                  <p className="font-mono tabular-nums text-xl font-bold text-white leading-none">
                    {Math.round(weather.temperatureC)}°C
                  </p>
                  <p className="text-[11px] text-cyan-200 truncate mt-0.5">
                    {weather.condition}
                  </p>
                  <p className="text-[10px] font-mono text-slate-400 truncate">
                    {weather.locationName}
                  </p>
                </div>
              </div>

              <div className="text-right font-mono tabular-nums text-[10px] text-slate-300 shrink-0 space-y-0.5">
                <p>
                  Hum:{' '}
                  <span className="text-cyan-200">
                    {weather.humidity !== null && weather.humidity !== undefined
                      ? `${weather.humidity}%`
                      : '—'}
                  </span>
                </p>
                <p>
                  Wind:{' '}
                  <span className="text-cyan-200">
                    {weather.windKmh !== null && weather.windKmh !== undefined
                      ? `${Math.round(weather.windKmh)} km/h`
                      : '—'}
                  </span>
                </p>
                {weather.precipitationProbability !== null &&
                weather.precipitationProbability !== undefined ? (
                  <p>
                    Rain:{' '}
                    <span className="text-cyan-200">
                      {weather.precipitationProbability}%
                    </span>
                  </p>
                ) : null}
              </div>
            </div>

            {weather.alerts && weather.alerts.length > 0 ? (
              <p className="text-[10px] font-mono text-amber-300 truncate border-t border-amber-400/20 pt-1">
                Alert: {weather.alerts[0]}
              </p>
            ) : weather.dailyMaxC !== null &&
              weather.dailyMaxC !== undefined &&
              weather.dailyMinC !== null &&
              weather.dailyMinC !== undefined ? (
              <p className="text-[10px] font-mono text-slate-400 truncate border-t border-cyan-400/15 pt-1">
                H {Math.round(weather.dailyMaxC)}° / L {Math.round(weather.dailyMinC)}°
                {weather.rainForecastSummary ? ` · ${weather.rainForecastSummary}` : ''}
              </p>
            ) : null}
          </div>
        ) : weather.status === 'loading' ? (
          <div className="flex items-center gap-2 py-1 text-xs font-mono text-cyan-200">
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            <span>Reading weather telemetry...</span>
          </div>
        ) : (
          <div className="space-y-1">
            <p className={`text-xs leading-snug ${weather.error ? 'text-amber-200/90' : 'text-slate-300'}`}>
              {weather.error || 'Tap Locate for GPS weather or City to search manually.'}
            </p>
          </div>
        )}
      </section>

      {/* B. CIRCULAR SYSTEM CLOCK */}
      <section
        aria-label="Circular System Clock"
        className="stark-panel stark-chamfer-sm p-2.5 flex items-center gap-3"
      >
        <div className="relative w-14 h-14 shrink-0 flex items-center justify-center">
          <svg viewBox="0 0 60 60" className="w-full h-full">
            <circle
              cx="30"
              cy="30"
              r="27"
              fill="none"
              stroke="rgba(34,211,238,0.28)"
              strokeWidth="1.4"
              strokeDasharray="10 6"
              className="animate-reactor-cw-slow"
              style={{ transformOrigin: '30px 30px' }}
            />
            <circle
              cx="30"
              cy="30"
              r="22"
              fill="none"
              stroke="rgba(56,189,248,0.45)"
              strokeWidth="1.5"
            />
            {/* Minute Arc Indicator */}
            <line
              x1="30"
              y1="30"
              x2="30"
              y2="13"
              stroke="#BAE6FD"
              strokeWidth="1.6"
              strokeLinecap="round"
              transform={`rotate(${minAngle} 30 30)`}
            />
            {/* Second Indicator Dot */}
            <g transform={`rotate(${secAngle} 30 30)`}>
              <circle cx="30" cy="8" r="2" fill="#22D3EE" />
            </g>
          </svg>
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[9px] uppercase tracking-[0.15em] text-slate-400">
            System Clock
          </p>
          <p className="font-mono tabular-nums text-base font-bold text-white">
            {sysTimeStr}
            <span className="text-xs text-cyan-300 ml-1">
              :{String(clockNow.getSeconds()).padStart(2, '0')}
            </span>
          </p>
          <p className="font-mono text-[10px] text-slate-400">
            UTC{clockNow.getTimezoneOffset() <= 0 ? '+' : '-'}
            {String(Math.floor(Math.abs(clockNow.getTimezoneOffset()) / 60)).padStart(2, '0')}
            :{String(Math.abs(clockNow.getTimezoneOffset()) % 60).padStart(2, '0')}
          </p>
        </div>
      </section>

      {/* C. RAM & D. BIN / STORAGE CIRCULAR MONITORS */}
      <CircularGauge
        valuePct={ramPct}
        label="RAM Monitor"
        primaryText={ramPrimary}
        subText={ramSub}
      />

      <div className="space-y-1.5">
        <CircularGauge
          valuePct={storagePct}
          label="Storage / Bin"
          primaryText={storagePrimary}
          subText={storageSub}
        />
        {completedRemindersCount > 0 ? (
          <button
            type="button"
            onClick={onClearCompletedReminders}
            className="w-full min-h-[32px] px-2.5 rounded-lg border border-cyan-400/25 bg-black/70 text-[11px] font-mono text-cyan-200 hover:border-cyan-300/60 flex items-center justify-between cursor-pointer"
          >
            <span className="flex items-center gap-1.5">
              <Trash2 className="w-3 h-3 text-cyan-400" />
              <span>Bin ({completedRemindersCount} done)</span>
            </span>
            <span className="text-cyan-300">Empty</span>
          </button>
        ) : null}
      </div>

      {/* E. REAL SYSTEM PERFORMANCE PANEL */}
      <section
        aria-label="System Performance"
        className="stark-panel stark-chamfer p-3 space-y-2"
      >
        <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-[0.14em] text-slate-400">
          <span className="flex items-center gap-1.5">
            <Cpu className="w-3.5 h-3.5 text-cyan-300" />
            <span>System Performance</span>
          </span>
          <span className="text-cyan-300 tabular-nums">
            {telemetry.fps !== null ? `${telemetry.fps} FPS` : 'Active'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 font-mono tabular-nums text-[11px]">
          <div className="p-2 rounded bg-black/55 border border-slate-800/80">
            <p className="text-[9px] text-slate-400 uppercase">CPU Threads</p>
            <p className="text-white font-semibold">
              {telemetry.hardwareConcurrency !== null
                ? `${telemetry.hardwareConcurrency} Cores`
                : 'Restricted'}
            </p>
          </div>
          <div className="p-2 rounded bg-black/55 border border-slate-800/80">
            <p className="text-[9px] text-slate-400 uppercase">Frame Step</p>
            <p className="text-cyan-200 font-semibold">
              {telemetry.frameTimeMs !== null ? `${telemetry.frameTimeMs} ms` : '—'}
            </p>
          </div>
          <div className="p-2 rounded bg-black/55 border border-slate-800/80">
            <p className="text-[9px] text-slate-400 uppercase">Host Load</p>
            <p className="text-cyan-200 font-semibold">
              {telemetry.hostLoad1m !== null ? `${telemetry.hostLoad1m}` : '—'}
            </p>
          </div>
          <div className="p-2 rounded bg-black/55 border border-slate-800/80">
            <p className="text-[9px] text-slate-400 uppercase flex items-center gap-1">
              {telemetry.batteryCharging ? (
                <BatteryCharging className="w-3 h-3 text-cyan-300" />
              ) : (
                <Battery className="w-3 h-3 text-cyan-300" />
              )}
              <span>Battery</span>
            </p>
            <p className="text-white font-semibold">
              {telemetry.batterySupported && telemetry.batteryLevel !== null
                ? `${telemetry.batteryLevel}%${telemetry.batteryCharging ? ' +' : ''}`
                : 'N/A'}
            </p>
          </div>
        </div>

        {telemetry.hostTotalMemMb !== null && (
          <div className="pt-1 border-t border-cyan-400/15 flex items-center justify-between text-[10px] font-mono text-slate-400">
            <span className="flex items-center gap-1">
              <HardDrive className="w-3 h-3 text-cyan-400" />
              <span>Core Host RAM</span>
            </span>
            <span className="tabular-nums text-cyan-200">
              {telemetry.hostUsedMemMb} / {telemetry.hostTotalMemMb} MB
            </span>
          </div>
        )}
      </section>
    </div>
  );
}
