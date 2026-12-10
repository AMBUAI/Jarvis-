import { AlertTriangle, Loader2, Mic, Radio, Volume2, WifiOff } from 'lucide-react';
import type { ReactorState } from '../types/jarvis';

interface CentralJarvisCoreProps {
  state: ReactorState;
  audioLevel: number;
  spectrumBands: number[];
  onToggleVoice: () => void;
  onStopSpeaking: () => void;
  compact?: boolean;
}

const OUTER_TICKS = Array.from({ length: 72 }, (_, i) => i);
const INNER_TICKS = Array.from({ length: 36 }, (_, i) => i);
const WAVE_BARS = Array.from({ length: 48 }, (_, i) => i);
const SEQUENTIAL_SEGMENTS = Array.from({ length: 12 }, (_, i) => i);
const ORBIT_PARTICLES = Array.from({ length: 8 }, (_, i) => i);
const CORE_BLADES = Array.from({ length: 10 }, (_, i) => i);

function describeArc(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const rad1 = ((startDeg - 90) * Math.PI) / 180;
  const rad2 = ((endDeg - 90) * Math.PI) / 180;
  const x1 = cx + r * Math.cos(rad1);
  const y1 = cy + r * Math.sin(rad1);
  const x2 = cx + r * Math.cos(rad2);
  const y2 = cy + r * Math.sin(rad2);
  const largeArc = endDeg - startDeg <= 180 ? '0' : '1';
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}

export function CentralJarvisCore({
  state,
  audioLevel,
  spectrumBands,
  onToggleVoice,
  onStopSpeaking,
  compact = false,
}: CentralJarvisCoreProps) {
  const isError = state === 'error';
  const isOffline = state === 'offline';
  const isListening = state === 'listening';
  const isThinking = state === 'thinking';
  const isSpeaking = state === 'speaking';
  const clampedAudio = Math.min(1, Math.max(0, audioLevel));

  const primary = isError
    ? '#F87171'
    : isOffline
    ? '#94A3B8'
    : isListening
    ? '#22D3EE'
    : isSpeaking
    ? '#38BDF8'
    : '#06B6D4';

  const bright = isError
    ? '#FEE2E2'
    : isOffline
    ? '#E2E8F0'
    : '#E0F9FF';

  const silver = isError ? '#FCA5A5' : '#CBD5E1';

  const stateTitle = isThinking
    ? 'THINKING · PROCESSING'
    : isListening
    ? 'LISTENING'
    : isSpeaking
    ? 'SPEAKING'
    : isError
    ? 'SYSTEM ALERT'
    : isOffline
    ? 'OFFLINE CORE'
    : 'JARVIS CORE ONLINE';

  const actionHint = isSpeaking
    ? 'Tap core to stop audio'
    : isListening
    ? 'Tap core to stop mic'
    : 'Tap core to speak';

  const coreScale = isSpeaking
    ? 1.03 + clampedAudio * 0.14
    : isListening
    ? 1.03 + clampedAudio * 0.08
    : isThinking
    ? 1.04
    : 1;

  const handleCoreClick = () => {
    if (isSpeaking) {
      onStopSpeaking();
    } else {
      onToggleVoice();
    }
  };

  return (
    <div className="relative flex flex-col items-center justify-center select-none">
      <div
        className={`relative flex items-center justify-center ${
          compact
            ? 'w-[260px] h-[260px] sm:w-[300px] sm:h-[300px]'
            : 'w-[min(430px,54vh,42vw)] h-[min(430px,54vh,42vw)] min-w-[280px] min-h-[280px]'
        }`}
      >
        {/* Ambient Layered Radial Depth Glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-4 rounded-full transition-all duration-300"
          style={{
            background: isError
              ? 'radial-gradient(circle, rgba(239,68,68,0.22) 0%, rgba(239,68,68,0.05) 55%, transparent 74%)'
              : isOffline
              ? 'radial-gradient(circle, rgba(148,163,184,0.14) 0%, transparent 70%)'
              : `radial-gradient(circle, rgba(34,211,238,${
                  isSpeaking ? (0.28 + clampedAudio * 0.25).toFixed(2) : isListening ? '0.28' : '0.18'
                }) 0%, rgba(14,165,233,0.06) 54%, transparent 74%)`,
            transform: `scale(${(1 + clampedAudio * 0.08).toFixed(3)})`,
          }}
        />

        {/* Detailed Multi-Ring SVG Core */}
        <svg
          aria-hidden="true"
          viewBox="0 0 420 420"
          className="w-full h-full overflow-visible"
        >
          <defs>
            <radialGradient id="corePlasmaGrad" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
              <stop offset="28%" stopColor={bright} stopOpacity="0.82" />
              <stop offset="65%" stopColor={primary} stopOpacity="0.34" />
              <stop offset="100%" stopColor={primary} stopOpacity="0" />
            </radialGradient>

            <linearGradient id="metallicRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#E2E8F0" stopOpacity="0.65" />
              <stop offset="50%" stopColor="#475569" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#94A3B8" stopOpacity="0.6" />
            </linearGradient>

            <linearGradient id="radarConeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor={primary} stopOpacity="0.02" />
              <stop offset="100%" stopColor={bright} stopOpacity="0.32" />
            </linearGradient>
          </defs>

          <g transform="translate(210, 210)">
            {/* Expanding Sound Waves during Speaking or Listening */}
            {(isSpeaking || isListening) && (
              <>
                <circle
                  cx="0"
                  cy="0"
                  r="134"
                  fill="none"
                  stroke={bright}
                  strokeWidth={isSpeaking ? 2 : 1.3}
                  className="animate-energy-wave-1"
                  style={{ transformOrigin: '0px 0px' }}
                />
                <circle
                  cx="0"
                  cy="0"
                  r="134"
                  fill="none"
                  stroke={primary}
                  strokeWidth="1.2"
                  className="animate-energy-wave-2"
                  style={{ transformOrigin: '0px 0px' }}
                />
              </>
            )}

            {/* Outer Metallic Bezel Ring - Slowly rotates CW */}
            <g
              className={
                isThinking
                  ? 'animate-reactor-cw-fast'
                  : isListening || isSpeaking
                  ? 'animate-reactor-cw-med'
                  : 'animate-reactor-cw-slow'
              }
              style={{ transformOrigin: '0px 0px' }}
            >
              <circle
                cx="0"
                cy="0"
                r="196"
                fill="none"
                stroke="url(#metallicRingGrad)"
                strokeWidth="1.6"
                strokeDasharray="64 14 20 14"
              />
              {OUTER_TICKS.map((t) => {
                const isMajor = t % 6 === 0;
                return (
                  <line
                    key={t}
                    x1="0"
                    y1={isMajor ? -201 : -198}
                    x2="0"
                    y2={isMajor ? -189 : -193}
                    stroke={isMajor ? bright : silver}
                    strokeOpacity={isMajor ? 0.85 : 0.32}
                    strokeWidth={isMajor ? 1.5 : 0.9}
                    transform={`rotate(${t * 5})`}
                  />
                );
              })}
            </g>

            {/* Second Ring - Counterclockwise Technical Arc Ring */}
            <g
              className={
                isThinking
                  ? 'animate-reactor-ccw-fast'
                  : 'animate-reactor-ccw-med'
              }
              style={{ transformOrigin: '0px 0px' }}
            >
              <circle
                cx="0"
                cy="0"
                r="175"
                fill="none"
                stroke={primary}
                strokeWidth="2.4"
                strokeOpacity="0.65"
                strokeDasharray="48 16 14 16"
              />
              <circle
                cx="0"
                cy="0"
                r="167"
                fill="none"
                stroke={silver}
                strokeWidth="0.9"
                strokeOpacity="0.38"
                strokeDasharray="4 6"
              />
            </g>

            {/* Sequential Illumination Ring (12 segments illuminating in sequence) */}
            <g>
              {SEQUENTIAL_SEGMENTS.map((seg) => {
                const start = seg * 30 + 3;
                const end = seg * 30 + 25;
                return (
                  <path
                    key={seg}
                    d={describeArc(0, 0, 156, start, end)}
                    fill="none"
                    stroke={seg % 3 === 0 ? bright : primary}
                    strokeWidth={isThinking || isSpeaking ? 4.2 : 3.2}
                    strokeLinecap="butt"
                    className="animate-segment-chase"
                    style={{
                      animationDelay: `${(seg * 0.19).toFixed(2)}s`,
                    }}
                  />
                );
              })}
            </g>

            {/* Third Ring - Continuously rotating with glowing orbital markers & particles */}
            <g
              className={
                isThinking
                  ? 'animate-reactor-cw-fast'
                  : isListening || isSpeaking
                  ? 'animate-reactor-cw-med'
                  : 'animate-reactor-cw-slow'
              }
              style={{ transformOrigin: '0px 0px' }}
            >
              <circle
                cx="0"
                cy="0"
                r="142"
                fill="none"
                stroke={primary}
                strokeWidth="1.4"
                strokeOpacity="0.72"
                strokeDasharray="24 12"
              />
              {ORBIT_PARTICLES.map((p) => (
                <g key={p} transform={`rotate(${p * 45})`}>
                  <circle
                    cx="0"
                    cy="-142"
                    r={p % 2 === 0 ? 3.1 : 2}
                    fill={p % 2 === 0 ? bright : primary}
                  />
                  <circle
                    cx="0"
                    cy="-142"
                    r="6"
                    fill={primary}
                    opacity="0.22"
                  />
                </g>
              ))}
            </g>

            {/* Digital Radial Markings Ring */}
            <g
              className="animate-reactor-ccw-med"
              style={{ transformOrigin: '0px 0px' }}
            >
              {INNER_TICKS.map((tick) => (
                <line
                  key={tick}
                  x1="0"
                  y1="-126"
                  x2="0"
                  y2={tick % 3 === 0 ? -116 : -121}
                  stroke={tick % 3 === 0 ? bright : primary}
                  strokeOpacity={tick % 3 === 0 ? 0.85 : 0.4}
                  strokeWidth={tick % 3 === 0 ? 1.5 : 0.9}
                  transform={`rotate(${tick * 10})`}
                />
              ))}
            </g>

            {/* Radar Scanning Sweep (pronounced in Thinking/Processing/Listening) */}
            <g
              className={
                isThinking ? 'animate-reactor-cw-fast' : 'animate-reactor-cw-med'
              }
              opacity={isOffline ? 0.1 : isThinking ? 0.92 : isListening ? 0.65 : 0.3}
              style={{ transformOrigin: '0px 0px' }}
            >
              <path
                d="M 0 0 L 0 -174 A 174 174 0 0 1 118 -128 Z"
                fill="url(#radarConeGrad)"
              />
              <line
                x1="0"
                y1="0"
                x2="0"
                y2="-174"
                stroke={bright}
                strokeWidth="1.4"
                strokeOpacity="0.75"
              />
            </g>

            {/* Audio-Reactive Circular Waveform Spikes */}
            <g opacity={isSpeaking || isListening ? 0.95 : 0.28}>
              {WAVE_BARS.map((bar) => {
                const angle = bar * (360 / WAVE_BARS.length);
                const band = spectrumBands[bar % spectrumBands.length] || 0;
                const spike = isSpeaking
                  ? 5 + band * 24 + clampedAudio * 12
                  : isListening
                  ? 4 + ((bar * 7) % 10) * (0.45 + clampedAudio)
                  : 2.5 + ((bar % 4) * 1.1);
                return (
                  <line
                    key={bar}
                    x1="0"
                    y1="-104"
                    x2="0"
                    y2={-104 - spike}
                    stroke={bar % 2 === 0 ? bright : primary}
                    strokeWidth={isSpeaking ? 2.1 : 1.5}
                    strokeLinecap="round"
                    transform={`rotate(${angle})`}
                  />
                );
              })}
            </g>

            {/* Inner Cyan Pulsing Core Ring + 3D Layered Core Turbine */}
            <g
              style={{
                transformOrigin: '0px 0px',
                transform: `scale(${coreScale.toFixed(3)})`,
                transition: 'transform 90ms cubic-bezier(0.16, 1, 0.3, 1)',
              }}
            >
              <g
                className="animate-core-breathe"
                style={{ transformOrigin: '0px 0px' }}
              >
              <circle
                cx="0"
                cy="0"
                r="96"
                fill="url(#corePlasmaGrad)"
                opacity={isOffline ? 0.25 : 0.85}
              />
              <circle
                cx="0"
                cy="0"
                r="94"
                fill="rgba(2, 8, 16, 0.72)"
                stroke={bright}
                strokeWidth="1.8"
                strokeOpacity="0.88"
              />
              <circle
                cx="0"
                cy="0"
                r="82"
                fill="none"
                stroke={primary}
                strokeWidth="1.2"
                strokeDasharray="12 6"
                className="animate-reactor-cw-med"
                style={{ transformOrigin: '0px 0px' }}
              />
              {/* Stark 10-blade turbine lattice */}
              <g
                className="animate-reactor-ccw-med"
                style={{ transformOrigin: '0px 0px' }}
              >
                {CORE_BLADES.map((blade) => (
                  <line
                    key={blade}
                    x1="0"
                    y1="-60"
                    x2="0"
                    y2="-78"
                    stroke={bright}
                    strokeWidth="2.4"
                    strokeOpacity="0.65"
                    transform={`rotate(${blade * 36})`}
                  />
                ))}
              </g>
              </g>
            </g>
          </g>
        </svg>

        {/* Central Interactive Core Trigger */}
        <button
          type="button"
          onClick={handleCoreClick}
          aria-label={`${stateTitle}. ${actionHint}`}
          className="group absolute w-[42%] h-[42%] rounded-full flex flex-col items-center justify-center text-center cursor-pointer transition-transform duration-150 active:scale-95 focus-visible:outline-2 focus-visible:outline-cyan-300"
        >
          <span
            className={`w-10 h-10 rounded-full flex items-center justify-center border transition-all duration-200 ${
              isError
                ? 'bg-rose-500/20 border-rose-400/70 text-rose-200'
                : isSpeaking
                ? 'bg-cyan-400/25 border-cyan-300 text-white shadow-[0_0_18px_rgba(34,211,238,0.55)]'
                : isListening
                ? 'bg-cyan-400/30 border-cyan-200 text-white shadow-[0_0_22px_rgba(34,211,238,0.65)]'
                : 'bg-black/65 border-cyan-400/50 text-cyan-200 group-hover:border-cyan-200 group-hover:bg-cyan-400/20'
            }`}
          >
            {isError ? (
              <AlertTriangle className="w-5 h-5" />
            ) : isThinking ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : isListening ? (
              <Mic className="w-5 h-5" />
            ) : isSpeaking ? (
              <Volume2 className="w-5 h-5" />
            ) : isOffline ? (
              <WifiOff className="w-5 h-5" />
            ) : (
              <Radio className="w-5 h-5" />
            )}
          </span>

          <span className="mt-1.5 font-display text-[11px] sm:text-xs font-bold tracking-[0.18em] text-cyan-100 whitespace-nowrap">
            J.A.R.V.I.S.
          </span>
          <span
            className={`mt-0.5 font-mono text-[9px] sm:text-[10px] tracking-[0.12em] whitespace-nowrap ${
              isError ? 'text-rose-300' : 'text-cyan-300/90'
            }`}
          >
            {stateTitle}
          </span>
        </button>
      </div>

      {/* Subtle Core Action Caption */}
      <p className="mt-1 font-mono text-[10px] tracking-[0.16em] uppercase text-slate-400">
        {actionHint}
      </p>
    </div>
  );
}
