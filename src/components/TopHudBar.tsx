import { Mic, MicOff, VolumeX } from 'lucide-react';
import type { ReactorState, WorkspaceView } from '../types/jarvis';

interface TopHudBarProps {
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  reactorState: ReactorState;
  isOnline: boolean;
  onToggleVoice: () => void;
  onStopSpeaking: () => void;
}

const NAV_ITEMS: { id: WorkspaceView; label: string }[] = [
  { id: 'hud', label: 'SYSTEM' },
  { id: 'chat', label: 'ASSISTANT' },
  { id: 'network', label: 'NETWORK' },
  { id: 'security', label: 'SECURITY' },
  { id: 'database', label: 'DATABASE' },
  { id: 'settings', label: 'SETTINGS' },
  { id: 'diagnostics', label: 'DIAGNOSTICS' },
];

export function TopHudBar({
  activeView,
  onSelectView,
  reactorState,
  isOnline,
  onToggleVoice,
  onStopSpeaking,
}: TopHudBarProps) {
  const isListening = reactorState === 'listening';
  const isSpeaking = reactorState === 'speaking';
  const isError = reactorState === 'error';

  const normalizedActive: WorkspaceView =
    activeView === 'voice'
      ? 'settings'
      : activeView === 'reminders' || activeView === 'memory'
      ? 'database'
      : activeView;

  return (
    <header
      className={`sticky top-0 z-30 h-13 px-3 sm:px-5 bg-black/88 backdrop-blur-md border-b overflow-hidden flex items-center justify-between gap-4 lg:gap-8 transition-colors duration-300 ${
        isError ? 'border-rose-500/60' : 'border-cyan-400/30'
      }`}
    >
      {/* Moving Scanning Highlight Across Top Navigation Bar */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 w-44 animate-nav-scan bg-gradient-to-r from-transparent via-cyan-400/18 to-transparent"
      />

      {/* Zone 1: Brand Wordmark */}
      <button
        type="button"
        onClick={() => onSelectView('hud')}
        className="relative font-display text-base sm:text-lg font-bold tracking-[0.2em] text-cyan-200 hover:text-white whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-cyan-400 rounded"
      >
        J.A.R.V.I.S.
      </button>

      {/* Zone 2: Horizontal Futuristic System Navigation Tabs (Desktop) */}
      <nav
        aria-label="System Navigation"
        className="relative hidden lg:flex items-center gap-1 xl:gap-2 overflow-x-auto hud-scroll"
      >
        {NAV_ITEMS.map((item) => {
          const active = normalizedActive === item.id;
          const isLiveBlink = item.id === 'network' && isOnline;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              className={`group relative px-3 py-2 font-mono text-[11px] xl:text-xs font-medium tracking-[0.14em] whitespace-nowrap shrink-0 transition-all duration-200 border-b-2 cursor-pointer focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                active
                  ? 'text-white border-cyan-400 bg-cyan-400/12 shadow-[inset_0_-8px_14px_-8px_rgba(34,211,238,0.55)]'
                  : 'text-slate-400 border-transparent hover:text-cyan-200 hover:bg-cyan-400/6 hover:border-cyan-400/40'
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                {isLiveBlink ? (
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-hud-blink"
                    aria-hidden="true"
                  />
                ) : null}
                <span>{item.label}</span>
              </span>
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Single Primary Voice Action */}
      <div className="relative flex items-center shrink-0">
        {isSpeaking ? (
          <button
            type="button"
            onClick={onStopSpeaking}
            className="min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold tracking-wide flex items-center gap-2 bg-cyan-400/18 text-cyan-100 border border-cyan-300/75 hover:bg-cyan-400/28 shadow-[0_0_16px_rgba(34,211,238,0.28)] transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <VolumeX className="w-4 h-4 shrink-0" />
            <span>Stop Audio</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleVoice}
            className={`min-h-[40px] px-3.5 py-2 rounded-lg border text-xs font-semibold tracking-wide flex items-center gap-2 transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              isListening
                ? 'bg-cyan-400/25 text-white border-cyan-300 shadow-[0_0_18px_rgba(34,211,238,0.45)]'
                : 'bg-cyan-500/12 text-cyan-200 border-cyan-400/55 hover:bg-cyan-400/22 hover:border-cyan-300 hover:text-white shadow-[0_0_12px_rgba(34,211,238,0.16)]'
            }`}
          >
            {isListening ? (
              <>
                <MicOff className="w-4 h-4 shrink-0" />
                <span>Stop Listening</span>
              </>
            ) : (
              <>
                <Mic className="w-4 h-4 shrink-0" />
                <span>Voice Input</span>
              </>
            )}
          </button>
        )}
      </div>
    </header>
  );
}
