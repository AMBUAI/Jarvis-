import { useState } from 'react';
import {
  Mic,
  MicOff,
  Pause,
  Play,
  Send,
  Settings,
  SkipBack,
  SkipForward,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { HudAudioState } from '../services/hudAudioPlayer';
import type { ReactorState, SpeechLanguage, WorkspaceView } from '../types/jarvis';

interface StarkBottomDeckProps {
  reactorState: ReactorState;
  autoSpeak: boolean;
  speechLang: SpeechLanguage;
  spectrumBands: number[];
  audioLevel: number;
  audioState: HudAudioState;
  onSendMessage: (text: string) => void;
  onToggleVoice: () => void;
  onToggleMute: () => void;
  onStopSpeaking: () => void;
  onToggleMusic: () => void;
  onPrevTrack: () => void;
  onNextTrack: () => void;
  onOpenSettings: (view: WorkspaceView) => void;
}

export function StarkBottomDeck({
  reactorState,
  autoSpeak,
  speechLang,
  spectrumBands,
  audioLevel,
  audioState,
  onSendMessage,
  onToggleVoice,
  onToggleMute,
  onStopSpeaking,
  onToggleMusic,
  onPrevTrack,
  onNextTrack,
  onOpenSettings,
}: StarkBottomDeckProps) {
  const [input, setInput] = useState('');
  const isError = reactorState === 'error';
  const isListening = reactorState === 'listening';
  const isThinking = reactorState === 'thinking';
  const isSpeaking = reactorState === 'speaking';

  const statusLabel = isThinking
    ? 'ANALYZING'
    : isListening
    ? 'LISTENING'
    : isSpeaking
    ? 'SPEAKING'
    : isError
    ? 'ALERT'
    : reactorState === 'offline'
    ? 'OFFLINE'
    : 'ONLINE';

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isThinking) return;
    onSendMessage(trimmed);
    setInput('');
  }

  return (
    <section
      aria-label="JARVIS Bottom Control Panel"
      className={`stark-panel-metallic stark-chamfer px-2.5 sm:px-3.5 py-2 transition-colors duration-200 ${
        isError ? 'stark-panel-alert' : 'border-cyan-400/35'
      }`}
    >
      <div className="flex flex-col xl:flex-row items-stretch xl:items-center gap-2.5">
        {/* Left: Audio Spectrum Visualizer + Music Controls */}
        <div className="hidden md:flex items-center gap-3 shrink-0 pr-2 border-r border-cyan-400/20">
          {/* Audio Visualizer */}
          <div
            aria-label="Live Audio Visualizer"
            className="h-9 w-28 px-2 rounded-lg bg-black/75 border border-cyan-400/25 flex items-end justify-between gap-[2px] py-1.5"
          >
            {spectrumBands.slice(0, 14).map((val, idx) => {
              const activeVal =
                isSpeaking || isListening || audioState.isPlaying
                  ? Math.max(0.14, Math.min(1, val + audioLevel * 0.25))
                  : 0.14 + (idx % 3) * 0.05;
              return (
                <span
                  key={idx}
                  className="w-1 rounded-full bg-gradient-to-t from-cyan-500 to-white transition-transform duration-75"
                  style={{
                    height: '100%',
                    transform: `scaleY(${activeVal.toFixed(2)})`,
                    transformOrigin: 'bottom',
                    opacity:
                      isSpeaking || isListening || audioState.isPlaying ? 0.95 : 0.4,
                  }}
                />
              );
            })}
          </div>

          {/* Music Controls */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onPrevTrack}
              aria-label="Previous audio track"
              className="min-h-[36px] min-w-[34px] rounded-md border border-slate-800 bg-black/60 text-slate-300 hover:border-cyan-400/50 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <SkipBack className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onToggleMusic}
              aria-label={audioState.isPlaying ? 'Pause HUD audio' : 'Play HUD audio'}
              className={`min-h-[36px] min-w-[36px] rounded-md border flex items-center justify-center transition-all cursor-pointer ${
                audioState.isPlaying
                  ? 'border-cyan-300 bg-cyan-400/20 text-white shadow-[0_0_12px_rgba(34,211,238,0.3)]'
                  : 'border-cyan-400/35 bg-black/60 text-cyan-200 hover:border-cyan-300'
              }`}
            >
              {audioState.isPlaying ? (
                <Pause className="w-3.5 h-3.5" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={onNextTrack}
              aria-label="Next audio track"
              className="min-h-[36px] min-w-[34px] rounded-md border border-slate-800 bg-black/60 text-slate-300 hover:border-cyan-400/50 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <SkipForward className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Center: Command Text Form + Mic Control */}
        <form
          onSubmit={handleSubmit}
          className="flex-1 flex flex-wrap sm:flex-nowrap items-center gap-2"
        >
          <button
            type="button"
            onClick={onToggleVoice}
            aria-label={isListening ? 'Stop microphone' : 'Activate JARVIS microphone'}
            className={`min-h-[44px] min-w-[44px] px-3 rounded-lg border flex items-center justify-center gap-1.5 text-xs font-mono font-semibold transition-all duration-150 shrink-0 cursor-pointer ${
              isListening
                ? 'bg-cyan-400/25 border-cyan-300 text-white shadow-[0_0_16px_rgba(34,211,238,0.45)]'
                : 'bg-cyan-500/12 border-cyan-400/50 text-cyan-200 hover:bg-cyan-400/22 hover:border-cyan-300'
            }`}
          >
            {isListening ? (
              <MicOff className="w-4 h-4 shrink-0" />
            ) : (
              <Mic className="w-4 h-4 shrink-0" />
            )}
            <span className="hidden sm:inline whitespace-nowrap">
              {isListening ? 'Stop Mic' : speechLang}
            </span>
          </button>

          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            enterKeyHint="send"
            placeholder="Issue command or ask J.A.R.V.I.S..."
            aria-label="Command J.A.R.V.I.S."
            className="flex-1 min-w-[140px] min-h-[44px] px-3.5 rounded-lg bg-black/75 border border-cyan-400/30 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-300 shadow-[inset_0_0_12px_rgba(14,165,233,0.08)]"
          />

          <div className="flex items-center gap-1.5 w-full sm:w-auto justify-end shrink-0">
            <button
              type="submit"
              disabled={!input.trim() || isThinking}
              aria-label="Send command"
              className="min-h-[44px] flex-1 sm:flex-initial px-4 rounded-lg border border-cyan-300/75 bg-cyan-400/18 text-cyan-100 hover:bg-cyan-400/28 hover:text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-[0_0_12px_rgba(34,211,238,0.2)] transition-all shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Send className="w-4 h-4 shrink-0" />
              <span className="whitespace-nowrap">Send</span>
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              aria-label={autoSpeak ? 'Mute speaker output' : 'Unmute speaker output'}
              className={`min-h-[44px] px-3 rounded-lg border text-xs font-medium flex items-center justify-center gap-1.5 transition-all shrink-0 cursor-pointer ${
                autoSpeak
                  ? 'bg-black/65 border-cyan-400/40 text-cyan-200 hover:border-cyan-300'
                  : 'bg-slate-900/90 border-slate-600 text-slate-300 hover:border-cyan-400/40'
              }`}
            >
              {autoSpeak ? (
                <>
                  <Volume2 className="w-4 h-4 text-cyan-300 shrink-0" />
                  <span className="hidden sm:inline whitespace-nowrap">Voice On</span>
                </>
              ) : (
                <>
                  <VolumeX className="w-4 h-4 text-slate-400 shrink-0" />
                  <span className="hidden sm:inline whitespace-nowrap">Muted</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onStopSpeaking}
              disabled={!isSpeaking}
              aria-label="Stop speaking"
              className={`min-h-[44px] px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all shrink-0 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                isSpeaking
                  ? 'bg-cyan-400/25 border-cyan-300 text-white shadow-[0_0_14px_rgba(34,211,238,0.35)]'
                  : 'bg-black/50 border-slate-800 text-slate-400'
              }`}
            >
              <Square className="w-3.5 h-3.5 fill-current shrink-0" />
              <span className="hidden sm:inline whitespace-nowrap">Stop</span>
            </button>
          </div>
        </form>

        {/* Right: System Status + Settings Shortcut */}
        <div className="hidden lg:flex items-center gap-2.5 pl-2 border-l border-cyan-400/20 shrink-0">
          <div className="text-right font-mono leading-tight">
            <p className="text-[9px] uppercase tracking-wider text-slate-400">
              System Status
            </p>
            <p
              className={`text-[11px] font-semibold tracking-wider ${
                isError ? 'text-rose-300' : 'text-cyan-200'
              }`}
            >
              {statusLabel}
            </p>
          </div>

          <button
            type="button"
            onClick={() => onOpenSettings('settings')}
            aria-label="Open System Settings"
            className="min-h-[40px] min-w-[40px] rounded-lg border border-slate-700 bg-black/65 text-slate-300 hover:border-cyan-400/60 hover:text-cyan-200 flex items-center justify-center transition-all cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>
    </section>
  );
}
