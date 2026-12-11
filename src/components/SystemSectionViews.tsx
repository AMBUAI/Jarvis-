import { useEffect, useState } from 'react';
import {
  Activity,
  Cpu,
  Lock,
  Mic,
  RefreshCw,
  ShieldCheck,
  Volume2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { MemoryVault } from './MemoryVault';
import { RemindersPanel } from './RemindersPanel';
import { WifiNetworkPanel } from './WifiNetworkPanel';
import { resolveApiBaseUrl } from '../services/jarvisApi';
import { nativeBridge } from '../services/nativeBridge';
import type { VoiceInventory } from '../services/speechService';
import type {
  JarvisSettings,
  MemoryCategory,
  MemoryItem,
  RealSystemTelemetry,
  ReminderItem,
  ReminderPriority,
  WorkspaceView,
} from '../types/jarvis';

export function NetworkSectionView({
  isOnline,
  serverReachable,
  geminiConfigured,
  serverHealthError,
  telemetry,
  settings,
  onToggleSimulateOffline,
  onProbeNow,
}: {
  isOnline: boolean;
  serverReachable: boolean;
  geminiConfigured: boolean;
  serverHealthError?: string | null;
  telemetry: RealSystemTelemetry;
  settings: JarvisSettings;
  onToggleSimulateOffline: () => void;
  onProbeNow: () => void;
}) {
  const activeEndpoint = resolveApiBaseUrl(settings.backendUrl) || 'Same-origin';

  return (
    <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 py-5 space-y-4 animate-panel-reveal">
      <div className="stark-panel stark-chamfer p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-semibold tracking-wider uppercase text-white">
            Network Telemetry & Link Diagnostics
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Real-time browser connection properties and live backend latency measurements.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onProbeNow}
            className="min-h-[40px] px-3.5 py-2 rounded-lg border border-cyan-400/50 bg-cyan-400/12 text-xs font-mono text-cyan-100 hover:bg-cyan-400/22 flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Probe Server</span>
          </button>
          <button
            type="button"
            onClick={onToggleSimulateOffline}
            className={`min-h-[40px] px-3.5 py-2 rounded-lg border text-xs font-mono cursor-pointer ${
              settings.simulateOffline
                ? 'border-amber-400/60 bg-amber-950/35 text-amber-200'
                : 'border-slate-700 text-slate-300 hover:border-cyan-400/50'
            }`}
          >
            {settings.simulateOffline ? 'Exit Offline Sim' : 'Simulate Offline'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <WifiNetworkPanel isOnline={isOnline} telemetry={telemetry} />

        <div className="stark-panel stark-chamfer p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs uppercase tracking-wider text-cyan-200">
              AI Core Uplink Status
            </span>
            {serverReachable ? (
              <Wifi className="w-4 h-4 text-cyan-300" />
            ) : (
              <WifiOff className="w-4 h-4 text-amber-300" />
            )}
          </div>
          <div className="grid grid-cols-2 gap-2.5 font-mono tabular-nums text-xs">
            <div className="p-3 rounded-lg bg-black/60 border border-slate-800">
              <p className="text-[10px] text-slate-400 uppercase">Browser Link</p>
              <p className="text-white font-semibold mt-0.5">
                {isOnline ? 'Online' : 'Offline'}
              </p>
            </div>
            <div className="p-3 rounded-lg bg-black/60 border border-slate-800">
              <p className="text-[10px] text-slate-400 uppercase">Backend Server</p>
              <p className="text-cyan-200 font-semibold mt-0.5">
                {serverReachable ? 'Reachable' : 'Unreachable'}
              </p>
            </div>
            <div className="p-3 rounded-lg bg-black/60 border border-slate-800">
              <p className="text-[10px] text-slate-400 uppercase">Gemini Key</p>
              <p className="text-cyan-200 font-semibold mt-0.5">
                {geminiConfigured ? 'Configured' : 'Missing'}
              </p>
            </div>
            <div className="p-3 rounded-lg bg-black/60 border border-slate-800">
              <p className="text-[10px] text-slate-400 uppercase">Latest Ping</p>
              <p className="text-white font-semibold mt-0.5">
                {telemetry.serverLatencyMs !== null
                  ? `${telemetry.serverLatencyMs} ms`
                  : '—'}
              </p>
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-black/60 border border-slate-800 text-[11px] space-y-1">
            <p className="font-mono text-slate-400 truncate">
              Endpoint: {activeEndpoint}
            </p>
            {serverHealthError ? (
              <p className="text-amber-300">{serverHealthError}</p>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

export function SecuritySectionView({
  settings,
  memoriesCount,
  onClearMemories,
  onOpenView,
}: {
  settings: JarvisSettings;
  memoriesCount: number;
  onClearMemories: () => void;
  onOpenView: (view: WorkspaceView) => void;
}) {
  const [confirmPurge, setConfirmPurge] = useState(false);
  const isNativeAndroid = nativeBridge.isNativeAndroid();

  const notifState =
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';

  return (
    <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 py-5 space-y-4 animate-panel-reveal">
      <div className="stark-panel stark-chamfer p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <ShieldCheck className="w-6 h-6 text-cyan-300 shrink-0" />
          <div>
            <h2 className="font-display text-base font-semibold tracking-wider uppercase text-white">
              Security & Privacy Matrix
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Credential filtering, local storage isolation, and runtime permissions overview.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onOpenView('settings')}
          className="min-h-[40px] px-3.5 py-2 rounded-lg border border-cyan-400/50 bg-cyan-400/12 text-xs font-mono text-cyan-100 hover:bg-cyan-400/22 cursor-pointer"
        >
          Manage Preferences
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="stark-panel stark-chamfer p-4 space-y-3">
          <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-cyan-200">
            <Lock className="w-4 h-4" />
            <span>Active Safeguards</span>
          </div>
          <ul className="space-y-2 text-xs text-slate-300">
            <li className="p-2.5 rounded-lg bg-black/60 border border-slate-800 flex items-center justify-between">
              <span>Sensitive Credential Guard (OTP/PIN/Keys)</span>
              <span className="font-mono text-cyan-300">Active</span>
            </li>
            <li className="p-2.5 rounded-lg bg-black/60 border border-slate-800 flex items-center justify-between">
              <span>Pure Male Voice Engine Lock</span>
              <span className="font-mono text-cyan-300">
                {settings.preferMaleVoice ? 'Enforced' : 'Standard'}
              </span>
            </li>
            <li className="p-2.5 rounded-lg bg-black/60 border border-slate-800 flex items-center justify-between">
              <span>Runtime Execution Environment</span>
              <span className="font-mono text-cyan-300">
                {isNativeAndroid ? 'Android APK' : 'Web Sandbox'}
              </span>
            </li>
            <li className="p-2.5 rounded-lg bg-black/60 border border-slate-800 flex items-center justify-between">
              <span>Notifications Permission</span>
              <span className="font-mono text-cyan-300 uppercase">{notifState}</span>
            </li>
          </ul>
        </div>

        <div className="stark-panel stark-chamfer p-4 space-y-3">
          <p className="font-mono text-xs uppercase tracking-wider text-cyan-200">
            Vault Isolation & Controls
          </p>
          <p className="text-xs text-slate-300 leading-relaxed">
            Personal memories ({memoriesCount} entries stored locally) remain on your device and are transmitted only as request context to your configured AI endpoint.
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => onOpenView('database')}
              className="min-h-[40px] px-3.5 py-2 rounded-lg border border-cyan-400/45 bg-cyan-400/12 text-xs font-semibold text-cyan-100 hover:bg-cyan-400/22 cursor-pointer"
            >
              Inspect Memory Vault
            </button>

            {memoriesCount > 0 && !confirmPurge ? (
              <button
                type="button"
                onClick={() => setConfirmPurge(true)}
                className="min-h-[40px] px-3.5 py-2 rounded-lg border border-rose-500/45 text-xs font-semibold text-rose-300 hover:bg-rose-950/40 cursor-pointer"
              >
                Purge Memories
              </button>
            ) : confirmPurge ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClearMemories();
                    setConfirmPurge(false);
                  }}
                  className="min-h-[40px] px-3 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                >
                  Confirm Purge
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmPurge(false)}
                  className="min-h-[40px] px-3 rounded-lg border border-slate-700 text-xs text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

export function DatabaseSectionView({
  memories,
  reminders,
  accentTheme,
  initialTab = 'memories',
  onAddMemory,
  onUpdateMemory,
  onDeleteMemory,
  onClearMemories,
  onAddReminder,
  onToggleReminder,
  onDeleteReminder,
}: {
  memories: MemoryItem[];
  reminders: ReminderItem[];
  accentTheme: 'cyan' | 'amber';
  initialTab?: 'memories' | 'reminders';
  onAddMemory: (category: MemoryCategory, key: string, value: string) => void;
  onUpdateMemory: (key: string, value: string, category: MemoryCategory) => void;
  onDeleteMemory: (id: string) => void;
  onClearMemories: () => void;
  onAddReminder: (title: string, dueAt: string, priority: ReminderPriority) => void;
  onToggleReminder: (id: string) => void;
  onDeleteReminder: (id: string) => void;
}) {
  const [tab, setTab] = useState<'memories' | 'reminders'>(initialTab);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  return (
    <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 py-5 space-y-4 animate-panel-reveal">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold tracking-wider uppercase text-white">
            J.A.R.V.I.S. Local Database
          </h2>
          <p className="text-xs text-slate-400">
            Structured Memory Vault and Priority Reminder Scheduling
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-black/80 border border-cyan-400/30">
          <button
            type="button"
            onClick={() => setTab('memories')}
            className={`min-h-[38px] px-3.5 rounded-md text-xs font-mono uppercase tracking-wider transition-colors cursor-pointer ${
              tab === 'memories'
                ? 'bg-cyan-400/20 text-white border border-cyan-400/50'
                : 'text-slate-400 hover:text-cyan-200'
            }`}
          >
            Memories ({memories.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('reminders')}
            className={`min-h-[38px] px-3.5 rounded-md text-xs font-mono uppercase tracking-wider transition-colors cursor-pointer ${
              tab === 'reminders'
                ? 'bg-cyan-400/20 text-white border border-cyan-400/50'
                : 'text-slate-400 hover:text-cyan-200'
            }`}
          >
            Reminders ({reminders.filter((r) => !r.completed).length})
          </button>
        </div>
      </div>

      {tab === 'memories' ? (
        <MemoryVault
          memories={memories}
          accentTheme={accentTheme}
          onAddMemory={onAddMemory}
          onUpdateMemory={onUpdateMemory}
          onDeleteMemory={onDeleteMemory}
          onClearMemories={onClearMemories}
        />
      ) : (
        <RemindersPanel
          reminders={reminders}
          accentTheme={accentTheme}
          onAddReminder={onAddReminder}
          onToggleReminder={onToggleReminder}
          onDeleteReminder={onDeleteReminder}
        />
      )}
    </div>
  );
}

export function DiagnosticsSectionView({
  telemetry,
  voiceInventory,
  spectrumBands,
  speechSupported,
  recognitionSupported,
  onTestVoice,
  onOpenVoiceSettings,
}: {
  telemetry: RealSystemTelemetry;
  voiceInventory: VoiceInventory;
  spectrumBands: number[];
  speechSupported: boolean;
  recognitionSupported: boolean;
  onTestVoice: () => void;
  onOpenVoiceSettings: () => void;
}) {
  return (
    <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 py-5 space-y-4 animate-panel-reveal">
      <div className="stark-panel stark-chamfer p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Activity className="w-6 h-6 text-cyan-300 shrink-0" />
          <div>
            <h2 className="font-display text-base font-semibold tracking-wider uppercase text-white">
              System Diagnostics & Telemetry
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Live hardware concurrency, memory heap, voice inventory, and frame performance.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onTestVoice}
            className="min-h-[40px] px-3.5 py-2 rounded-lg border border-cyan-400/55 bg-cyan-400/15 text-xs font-semibold text-cyan-100 hover:bg-cyan-400/25 flex items-center gap-1.5 cursor-pointer"
          >
            <Volume2 className="w-4 h-4" />
            <span>Test Voice</span>
          </button>
          <button
            type="button"
            onClick={onOpenVoiceSettings}
            className="min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-700 text-xs font-medium text-slate-200 hover:border-cyan-400/50 cursor-pointer"
          >
            Voice Calibration
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="stark-panel stark-chamfer p-4 space-y-2.5">
          <p className="font-mono text-xs uppercase tracking-wider text-cyan-200 flex items-center gap-1.5">
            <Cpu className="w-4 h-4" />
            <span>Compute & Memory</span>
          </p>
          <div className="space-y-1.5 text-xs font-mono tabular-nums">
            <div className="flex justify-between">
              <span className="text-slate-400">Logical Threads</span>
              <span className="text-white">
                {telemetry.hardwareConcurrency ?? 'Restricted'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Device RAM Tier</span>
              <span className="text-white">
                {telemetry.deviceMemoryGb ? `${telemetry.deviceMemoryGb} GB` : 'Restricted'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">JS Heap Used</span>
              <span className="text-cyan-200">
                {telemetry.jsHeapUsedMb !== null ? `${telemetry.jsHeapUsedMb} MB` : 'Restricted'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Render Speed</span>
              <span className="text-cyan-200">
                {telemetry.fps !== null ? `${telemetry.fps} FPS (${telemetry.frameTimeMs}ms)` : 'Active'}
              </span>
            </div>
          </div>
        </div>

        <div className="stark-panel stark-chamfer p-4 space-y-2.5">
          <p className="font-mono text-xs uppercase tracking-wider text-cyan-200 flex items-center gap-1.5">
            <Mic className="w-4 h-4" />
            <span>Speech Subsystems</span>
          </p>
          <div className="space-y-1.5 text-xs font-mono">
            <div className="flex justify-between">
              <span className="text-slate-400">TTS Synthesis</span>
              <span className="text-cyan-200">
                {speechSupported ? 'Ready' : 'Unavailable'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Voice Recognition</span>
              <span className="text-cyan-200">
                {recognitionSupported ? 'Ready' : 'Unavailable'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Male EN Voices</span>
              <span className="text-white tabular-nums">
                {voiceInventory.englishVoices.length}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Male HI Voices</span>
              <span className="text-white tabular-nums">
                {voiceInventory.hindiVoices.length}
              </span>
            </div>
          </div>
        </div>

        <div className="stark-panel stark-chamfer p-4 space-y-2.5">
          <p className="font-mono text-xs uppercase tracking-wider text-cyan-200">
            Audio Spectrum Bus
          </p>
          <div className="h-20 px-2.5 py-2 rounded-lg bg-black/70 border border-cyan-400/25 flex items-end justify-between gap-1">
            {spectrumBands.map((band, i) => (
              <span
                key={i}
                className="flex-1 rounded-t bg-gradient-to-t from-cyan-500 to-white transition-transform duration-75"
                style={{
                  height: '100%',
                  transform: `scaleY(${Math.max(0.08, Math.min(1, band)).toFixed(2)})`,
                  transformOrigin: 'bottom',
                }}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
