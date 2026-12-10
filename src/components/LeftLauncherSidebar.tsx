import { useRef, useState } from 'react';
import {
  ChevronRight,
  Compass,
  Download,
  ExternalLink,
  Flashlight,
  FolderOpen,
  Globe,
  HardDrive,
  Mail,
  MessageCircle,
  Music,
  Pause,
  Play,
  Share2,
  Sliders,
  Upload,
  Volume2,
  Wifi,
  X,
} from 'lucide-react';
import { nativeBridge } from '../services/nativeBridge';
import type { HudAudioState } from '../services/hudAudioPlayer';
import type { JarvisSettings, WorkspaceView } from '../types/jarvis';

export type SidebarModuleId =
  | 'files'
  | 'explorer'
  | 'music'
  | 'facebook'
  | 'browser'
  | 'twitter'
  | 'gmail'
  | 'system_controls';

interface LeftLauncherSidebarProps {
  activeModule: SidebarModuleId | null;
  onSelectModule: (id: SidebarModuleId | null) => void;
  onSelectView: (view: WorkspaceView) => void;
  onAskJarvis: (prompt: string) => void;
  onExportBackup: () => Promise<string | void> | void;
  settings: JarvisSettings;
  onUpdateSettings: (patch: Partial<JarvisSettings>) => void;
  audioState: HudAudioState;
  onToggleMusic: () => void;
  onNextTrack: () => void;
  onLoadAudioFiles: (files: FileList | null) => void;
  memoriesCount: number;
  remindersCount: number;
  messagesCount: number;
  jarvisLocalKb: number;
  compact?: boolean;
}

const SIDEBAR_ITEMS: Array<{
  id: SidebarModuleId;
  label: string;
  icon: typeof FolderOpen;
  externalUrl?: string;
  androidAppName?: string;
}> = [
  { id: 'files', label: 'Files', icon: FolderOpen },
  { id: 'explorer', label: 'Explorer', icon: Compass },
  { id: 'music', label: 'Music', icon: Music },
  {
    id: 'facebook',
    label: 'Facebook',
    icon: Share2,
    externalUrl: 'https://www.facebook.com',
    androidAppName: 'Facebook',
  },
  {
    id: 'browser',
    label: 'Browser',
    icon: Globe,
    externalUrl: 'https://www.google.com',
    androidAppName: 'Chrome',
  },
  {
    id: 'twitter',
    label: 'Twitter',
    icon: MessageCircle,
    externalUrl: 'https://x.com',
    androidAppName: 'X',
  },
  {
    id: 'gmail',
    label: 'Gmail',
    icon: Mail,
    externalUrl: 'https://mail.google.com',
    androidAppName: 'Gmail',
  },
  { id: 'system_controls', label: 'System Controls', icon: Sliders },
];

export function LeftLauncherSidebar({
  activeModule,
  onSelectModule,
  onSelectView,
  onAskJarvis,
  onExportBackup,
  settings,
  onUpdateSettings,
  audioState,
  onToggleMusic,
  onNextTrack,
  onLoadAudioFiles,
  memoriesCount,
  remindersCount,
  messagesCount,
  jarvisLocalKb,
  compact = false,
}: LeftLauncherSidebarProps) {
  const [browserQuery, setBrowserQuery] = useState('');
  const [fileFeedback, setFileFeedback] = useState<string | null>(null);
  const [nativeStatus, setNativeStatus] = useState<string | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const localInspectRef = useRef<HTMLInputElement | null>(null);
  const isNativeAndroid = nativeBridge.isNativeAndroid();

  const handleToggleItem = (item: (typeof SIDEBAR_ITEMS)[number]) => {
    if (isNativeAndroid && item.androidAppName) {
      void nativeBridge.deviceControl
        .openApp({ appName: item.androidAppName })
        .then((res) => {
          if (!res.launched) {
            onSelectModule(activeModule === item.id ? null : item.id);
          }
        })
        .catch(() => {
          onSelectModule(activeModule === item.id ? null : item.id);
        });
      return;
    }
    onSelectModule(activeModule === item.id ? null : item.id);
  };

  const toggleFullscreen = () => {
    if (typeof document === 'undefined') return;
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.().catch(() => undefined);
    } else {
      void document.exitFullscreen?.().catch(() => undefined);
    }
  };

  return (
    <section
      aria-label="Stark Command Launcher"
      className="stark-panel stark-chamfer p-2.5 space-y-2"
    >
      <div className="px-1.5 flex items-center justify-between text-[10px] font-mono tracking-[0.16em] uppercase text-slate-400">
        <span>System Modules</span>
        <span className="text-cyan-300">8 Nodes</span>
      </div>

      {/* Launcher List (Horizontal grid on compact mobile, Vertical stack on desktop) */}
      <div
        className={
          compact
            ? 'grid grid-cols-2 sm:grid-cols-4 gap-1.5'
            : 'flex flex-col gap-1'
        }
      >
        {SIDEBAR_ITEMS.map((item, idx) => {
          const Icon = item.icon;
          const isActive = activeModule === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleToggleItem(item)}
              style={{ animationDelay: `${idx * 45}ms` }}
              className={`group relative animate-sidebar-enter min-h-[40px] lg:min-h-[34px] px-2.5 py-1.5 rounded-lg border text-left flex items-center justify-between gap-2 transition-all duration-200 cursor-pointer overflow-hidden ${
                isActive
                  ? 'bg-cyan-400/18 border-cyan-300/75 text-white shadow-[0_0_14px_rgba(34,211,238,0.22)]'
                  : 'bg-black/45 border-slate-800/80 text-slate-300 hover:border-cyan-400/55 hover:bg-cyan-400/10 hover:text-cyan-100'
              }`}
            >
              {/* Sliding Holographic Selection Accent */}
              <span
                aria-hidden="true"
                className={`absolute left-0 top-1 bottom-1 w-0.5 rounded-full transition-all duration-200 ${
                  isActive
                    ? 'bg-cyan-300 shadow-[0_0_8px_rgba(34,211,238,0.9)] opacity-100'
                    : 'bg-cyan-400/60 opacity-0 group-hover:opacity-100'
                }`}
              />

              <span className="flex items-center gap-2 min-w-0">
                <Icon
                  className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 group-hover:scale-110 ${
                    isActive ? 'text-cyan-200' : 'text-cyan-400/85'
                  }`}
                />
                <span className="font-mono text-[11px] font-medium tracking-wide truncate">
                  {item.label}
                </span>
              </span>

              <ChevronRight
                className={`w-3 h-3 shrink-0 transition-transform duration-200 ${
                  isActive
                    ? 'rotate-90 text-cyan-200'
                    : 'text-slate-500 group-hover:translate-x-0.5 group-hover:text-cyan-300'
                }`}
              />
            </button>
          );
        })}
      </div>

      {/* Expandable Functional Drawer When a Module is Selected */}
      {activeModule ? (
        <div className="animate-panel-reveal mt-2 p-2.5 rounded-lg bg-black/80 border border-cyan-400/40 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2 pb-1 border-b border-cyan-400/20">
            <span className="font-mono text-[11px] uppercase tracking-wider text-cyan-200">
              {SIDEBAR_ITEMS.find((i) => i.id === activeModule)?.label}
            </span>
            <button
              type="button"
              onClick={() => onSelectModule(null)}
              aria-label="Close module panel"
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {activeModule === 'files' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] font-mono text-slate-300">
                <span className="flex items-center gap-1.5">
                  <HardDrive className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Vault Size</span>
                </span>
                <span className="tabular-nums text-cyan-200">{jarvisLocalKb} KB</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    void Promise.resolve(onExportBackup())
                      .then((msg) => {
                        if (typeof msg === 'string' && msg) {
                          setFileFeedback(msg);
                        }
                      })
                      .catch((err) => {
                        setFileFeedback(
                          err instanceof Error ? err.message : 'Export failed.'
                        );
                      });
                  }}
                  className="min-h-[36px] px-2 py-1 rounded border border-cyan-400/40 bg-cyan-400/10 text-[11px] font-medium text-cyan-100 hover:bg-cyan-400/20 flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  <span>Export JSON</span>
                </button>
                <button
                  type="button"
                  onClick={() => localInspectRef.current?.click()}
                  className="min-h-[36px] px-2 py-1 rounded border border-slate-700 bg-black/60 text-[11px] font-medium text-slate-200 hover:border-cyan-400/50 flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Upload className="w-3 h-3" />
                  <span>Inspect File</span>
                </button>
                <input
                  ref={localInspectRef}
                  type="file"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      setFileFeedback(
                        `${f.name} (${Math.max(1, Math.round(f.size / 1024))} KB)`
                      );
                    }
                    e.target.value = '';
                  }}
                />
              </div>
              {fileFeedback ? (
                <p className="text-[11px] font-mono text-cyan-300 truncate">
                  {fileFeedback}
                </p>
              ) : null}
            </div>
          )}

          {activeModule === 'explorer' && (
            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={() => onSelectView('database')}
                className="min-h-[36px] px-2 py-1 rounded border border-cyan-400/35 bg-cyan-400/10 text-cyan-100 hover:bg-cyan-400/20 text-left cursor-pointer"
              >
                Memories ({memoriesCount})
              </button>
              <button
                type="button"
                onClick={() => onSelectView('reminders')}
                className="min-h-[36px] px-2 py-1 rounded border border-cyan-400/35 bg-cyan-400/10 text-cyan-100 hover:bg-cyan-400/20 text-left cursor-pointer"
              >
                Reminders ({remindersCount})
              </button>
              <button
                type="button"
                onClick={() => onSelectView('chat')}
                className="min-h-[36px] px-2 py-1 rounded border border-slate-700 bg-black/60 text-slate-200 hover:border-cyan-400/50 text-left cursor-pointer"
              >
                Dialogue ({messagesCount})
              </button>
              <button
                type="button"
                onClick={() => onSelectView('voice')}
                className="min-h-[36px] px-2 py-1 rounded border border-slate-700 bg-black/60 text-slate-200 hover:border-cyan-400/50 text-left cursor-pointer"
              >
                Voice Studio
              </button>
            </div>
          )}

          {activeModule === 'music' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-white truncate">
                    {audioState.currentTrack.title}
                  </p>
                  <p className="text-[10px] font-mono text-cyan-300/80 truncate">
                    {audioState.currentTrack.subtitle}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onToggleMusic}
                  className="min-h-[34px] min-w-[34px] rounded-md border border-cyan-400/50 bg-cyan-400/15 text-cyan-100 flex items-center justify-center cursor-pointer"
                >
                  {audioState.isPlaying ? (
                    <Pause className="w-3.5 h-3.5" />
                  ) : (
                    <Play className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onNextTrack}
                  className="flex-1 min-h-[32px] px-2 rounded border border-slate-700 text-[11px] text-slate-200 hover:border-cyan-400/50 cursor-pointer"
                >
                  Next Track
                </button>
                <button
                  type="button"
                  onClick={() => audioInputRef.current?.click()}
                  className="flex-1 min-h-[32px] px-2 rounded border border-cyan-400/40 bg-cyan-400/10 text-[11px] text-cyan-200 hover:bg-cyan-400/20 cursor-pointer"
                >
                  Load MP3
                </button>
                <input
                  ref={audioInputRef}
                  type="file"
                  accept="audio/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    onLoadAudioFiles(e.target.files);
                    e.target.value = '';
                  }}
                />
              </div>
            </div>
          )}

          {(activeModule === 'facebook' ||
            activeModule === 'twitter' ||
            activeModule === 'gmail' ||
            activeModule === 'browser') && (
            <div className="space-y-2">
              {activeModule === 'browser' ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const q = browserQuery.trim();
                    if (!q) return;
                    onAskJarvis(q);
                    setBrowserQuery('');
                  }}
                  className="flex items-center gap-1.5"
                >
                  <input
                    type="text"
                    value={browserQuery}
                    onChange={(e) => setBrowserQuery(e.target.value)}
                    placeholder="Ask J.A.R.V.I.S. or search..."
                    className="flex-1 min-w-0 min-h-[34px] px-2 rounded bg-black/80 border border-slate-700 text-[11px] text-slate-100 focus:outline-none focus:border-cyan-400"
                  />
                  <button
                    type="submit"
                    className="min-h-[34px] px-2.5 rounded border border-cyan-400/50 bg-cyan-400/15 text-[11px] text-cyan-100 cursor-pointer"
                  >
                    Ask
                  </button>
                </form>
              ) : null}

              <a
                href={
                  SIDEBAR_ITEMS.find((i) => i.id === activeModule)?.externalUrl ||
                  'https://www.google.com'
                }
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[36px] w-full px-2.5 py-1.5 rounded border border-cyan-400/45 bg-cyan-400/12 text-[11px] font-medium text-cyan-100 hover:bg-cyan-400/22 flex items-center justify-between cursor-pointer"
              >
                <span>
                  Open {SIDEBAR_ITEMS.find((i) => i.id === activeModule)?.label}
                </span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          )}

          {activeModule === 'system_controls' && (
            <div className="space-y-1.5 text-[11px]">
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({ autoSpeak: !settings.autoSpeak })
                }
                className="w-full min-h-[34px] px-2.5 rounded border border-slate-800 bg-black/60 flex items-center justify-between text-slate-200 hover:border-cyan-400/45 cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  <Volume2 className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Auto Voice</span>
                </span>
                <span className="font-mono text-cyan-300">
                  {settings.autoSpeak ? 'ON' : 'MUTED'}
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({ soundEffects: !settings.soundEffects })
                }
                className="w-full min-h-[34px] px-2.5 rounded border border-slate-800 bg-black/60 flex items-center justify-between text-slate-200 hover:border-cyan-400/45 cursor-pointer"
              >
                <span>HUD Audio FX</span>
                <span className="font-mono text-cyan-300">
                  {settings.soundEffects ? 'ON' : 'OFF'}
                </span>
              </button>

              <button
                type="button"
                onClick={toggleFullscreen}
                className="w-full min-h-[34px] px-2.5 rounded border border-slate-800 bg-black/60 flex items-center justify-between text-slate-200 hover:border-cyan-400/45 cursor-pointer"
              >
                <span>Fullscreen HUD</span>
                <span className="font-mono text-cyan-300">Toggle</span>
              </button>

              {isNativeAndroid ? (
                <div className="grid grid-cols-2 gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      void nativeBridge.deviceControl
                        .toggleFlashlight()
                        .then((r) =>
                          setNativeStatus(
                            r.supported
                              ? `Torch ${r.enabled ? 'ON' : 'OFF'}`
                              : 'No torch'
                          )
                        )
                        .catch(() => setNativeStatus('Failed'));
                    }}
                    className="min-h-[34px] px-2 rounded border border-cyan-400/40 bg-cyan-400/10 text-cyan-100 flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Flashlight className="w-3 h-3" />
                    <span>Torch</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void nativeBridge.deviceControl
                        .openSystemSettings({ section: 'wifi' })
                        .catch(() => undefined);
                    }}
                    className="min-h-[34px] px-2 rounded border border-slate-700 text-slate-200 flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Wifi className="w-3 h-3" />
                    <span>Wi-Fi</span>
                  </button>
                </div>
              ) : null}

              {nativeStatus ? (
                <p className="text-[10px] font-mono text-cyan-300">{nativeStatus}</p>
              ) : null}
            </div>
          )}
        </div>
      ) : null}
    </section>
  );
}
