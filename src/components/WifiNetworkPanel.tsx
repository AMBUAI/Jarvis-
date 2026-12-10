import { Wifi, WifiOff } from 'lucide-react';
import type { RealSystemTelemetry } from '../types/jarvis';

interface WifiNetworkPanelProps {
  isOnline: boolean;
  telemetry: RealSystemTelemetry;
  compact?: boolean;
}

export function WifiNetworkPanel({
  isOnline,
  telemetry,
  compact = false,
}: WifiNetworkPanelProps) {
  const latency = telemetry.serverLatencyMs;
  const downlink = telemetry.downlinkMbps;
  const rtt = telemetry.rttMs;

  // Signal percentage derived only from real connection metrics when browser exposes them
  const signalPct = !isOnline
    ? 0
    : downlink !== null
    ? Math.min(100, Math.max(18, Math.round((downlink / 15) * 100)))
    : latency !== null
    ? Math.min(100, Math.max(25, Math.round(100 - Math.min(80, latency / 4))))
    : null;

  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const dashOffset =
    signalPct !== null
      ? circumference - (signalPct / 100) * circumference
      : circumference * 0.72;

  const history = telemetry.latencyHistory.slice(-14);
  const maxLat = Math.max(60, ...history, 1);
  const sparkPoints =
    history.length >= 2
      ? history
          .map((val, idx) => {
            const x = (idx / (history.length - 1)) * 180;
            const y = 26 - Math.min(22, (val / maxLat) * 22);
            return `${x.toFixed(1)},${y.toFixed(1)}`;
          })
          .join(' ')
      : '0,16 180,16';

  return (
    <section
      aria-label="Wi-Fi and Network Monitor"
      className="stark-panel stark-chamfer p-3 space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {isOnline ? (
            <Wifi className="w-3.5 h-3.5 text-cyan-300" />
          ) : (
            <WifiOff className="w-3.5 h-3.5 text-amber-300" />
          )}
          <span className="font-mono text-[10px] tracking-[0.16em] uppercase text-slate-300">
            Network Link
          </span>
        </div>

        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              isOnline ? 'bg-cyan-400 animate-hud-blink' : 'bg-amber-400'
            }`}
            aria-hidden="true"
          />
          <span className={isOnline ? 'text-cyan-300' : 'text-amber-300'}>
            {isOnline ? 'Connected' : 'Offline'}
          </span>
        </span>
      </div>

      {/* Circular Cyan Signal Ring + Real Connection Telemetry */}
      <div className="flex items-center gap-3">
        <div className="relative w-16 h-16 shrink-0 flex items-center justify-center">
          <svg viewBox="0 0 64 64" className="w-full h-full">
            {/* Animated Signal Radar Wave */}
            {isOnline ? (
              <circle
                cx="32"
                cy="32"
                r="24"
                fill="none"
                stroke="#22D3EE"
                strokeWidth="1"
                className="animate-energy-wave-1"
                style={{ transformOrigin: '32px 32px' }}
              />
            ) : null}
            <circle
              cx="32"
              cy="32"
              r={radius}
              fill="none"
              stroke="rgba(148,163,184,0.18)"
              strokeWidth="3.5"
            />
            <circle
              cx="32"
              cy="32"
              r={radius}
              fill="none"
              stroke={isOnline ? '#22D3EE' : '#F59E0B'}
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              transform="rotate(-90 32 32)"
              className="transition-all duration-500"
            />
            {/* Rotating Data Particle on Outer Track */}
            {isOnline ? (
              <g
                className="animate-reactor-cw-med"
                style={{ transformOrigin: '32px 32px' }}
              >
                <circle cx="32" cy="3" r="1.8" fill="#E0F7FF" />
              </g>
            ) : null}
          </svg>
          <span className="absolute font-mono tabular-nums text-[11px] font-semibold text-white">
            {signalPct !== null ? `${signalPct}%` : isOnline ? 'LINK' : '0%'}
          </span>
        </div>

        <div className="flex-1 min-w-0 grid grid-cols-2 gap-x-2 gap-y-1 text-[11px] font-mono tabular-nums">
          <div>
            <p className="text-[9px] text-slate-400 uppercase">Link Type</p>
            <p className="text-cyan-200 truncate">
              {telemetry.connectionType
                ? telemetry.connectionType.toUpperCase()
                : telemetry.effectiveType
                ? telemetry.effectiveType.toUpperCase()
                : isOnline
                ? 'Active'
                : 'None'}
            </p>
          </div>
          <div>
            <p className="text-[9px] text-slate-400 uppercase">Ping</p>
            <p className="text-white">
              {latency !== null ? `${latency} ms` : rtt !== null ? `${rtt} ms` : '—'}
            </p>
          </div>
          <div>
            <p className="text-[9px] text-slate-400 uppercase">Downlink</p>
            <p className="text-cyan-200">
              {downlink !== null ? `${downlink} Mbps` : 'Restricted'}
            </p>
          </div>
          <div>
            <p className="text-[9px] text-slate-400 uppercase">RTT</p>
            <p className="text-slate-300">{rtt !== null ? `${rtt} ms` : '—'}</p>
          </div>
        </div>
      </div>

      {/* Real Latency Sparkline Graph */}
      {!compact && (
        <div className="pt-1 border-t border-cyan-400/15">
          <div className="flex items-center justify-between text-[9px] font-mono text-slate-400 mb-1">
            <span>Server Probe Latency</span>
            <span className="tabular-nums text-cyan-300">
              {latency !== null ? `${latency} ms` : 'Probing'}
            </span>
          </div>
          <svg viewBox="0 0 180 28" className="w-full h-7 overflow-visible">
            <line
              x1="0"
              y1="26"
              x2="180"
              y2="26"
              stroke="rgba(56,189,248,0.16)"
              strokeWidth="1"
            />
            <polyline
              fill="none"
              stroke={isOnline ? '#22D3EE' : '#94A3B8'}
              strokeWidth="1.6"
              strokeLinejoin="round"
              points={sparkPoints}
            />
          </svg>
        </div>
      )}
    </section>
  );
}
