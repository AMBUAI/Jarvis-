import { useEffect, useRef, useState } from 'react';
import { Download, Flashlight, RefreshCw, Smartphone, Upload, Volume2, Wifi } from 'lucide-react';
import { resolveApiBaseUrl } from '../services/jarvisApi';
import { nativeBridge, type NativeDeviceCapabilities } from '../services/nativeBridge';
import type { JarvisBackupPayload, JarvisSettings } from '../types/jarvis';

interface SettingsPanelProps {
  settings: JarvisSettings;
  voices: SpeechSynthesisVoice[];
  speechSupported: boolean;
  recognitionSupported: boolean;
  serverReachable: boolean;
  geminiConfigured: boolean;
  serverHealthError?: string | null;
  onTestServerConnection: (overrideUrl?: string) => Promise<{
    reachable: boolean;
    geminiConfigured: boolean;
    error?: string;
  }>;
  onUpdateSettings: (patch: Partial<JarvisSettings>) => void;
  onTestVoice: () => void;
  onOpenVoiceSettings: () => void;
  onRequestNotifications: () => void;
  onExportBackup: () => Promise<string | void> | void;
  onImportBackup: (payload: JarvisBackupPayload) => void;
  onClearAllData: () => void;
}

export function SettingsPanel({
  settings,
  voices: _voices,
  speechSupported,
  recognitionSupported,
  serverReachable,
  geminiConfigured,
  serverHealthError,
  onTestServerConnection,
  onUpdateSettings,
  onTestVoice,
  onOpenVoiceSettings,
  onRequestNotifications,
  onExportBackup,
  onImportBackup,
  onClearAllData,
}: SettingsPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [nativeCaps, setNativeCaps] = useState<NativeDeviceCapabilities | null>(null);
  const [deviceActionStatus, setDeviceActionStatus] = useState<string | null>(null);
  const [isTestingConnection, setIsTestingConnection] = useState(false);
  const [connectionFeedback, setConnectionFeedback] = useState<string | null>(null);
  const isAmber = settings.accentTheme === 'amber';
  const isNativeAndroid = nativeBridge.isNativeAndroid();

  const handleExportClick = async () => {
    try {
      const msg = await onExportBackup();
      if (typeof msg === 'string' && msg) {
        setImportStatus(msg);
      }
    } catch (err) {
      setImportStatus(
        err instanceof Error ? err.message : 'Unable to export backup JSON.'
      );
    }
  };

  useEffect(() => {
    if (!isNativeAndroid) return;
    void nativeBridge.getDeviceCapabilities().then(setNativeCaps);
  }, [isNativeAndroid]);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as JarvisBackupPayload;
        if (!parsed || typeof parsed !== 'object') {
          setImportStatus('Invalid backup file format.');
          return;
        }
        onImportBackup(parsed);
        setImportStatus('Backup restored successfully.');
      } catch {
        setImportStatus('Unable to read backup JSON file.');
      }
    };
    reader.onerror = () => {
      setImportStatus('Unable to read backup JSON file.');
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  return (
    <section
      aria-label="Assistant Settings"
      className={`stark-panel stark-chamfer overflow-hidden ${
        isAmber ? 'stark-panel-amber' : ''
      }`}
    >
      <div className="px-5 py-4 border-b border-slate-800/80">
        <h2 className="font-display text-base font-semibold tracking-wider uppercase text-slate-100">
          System Preferences
        </h2>
        <p className="text-xs text-slate-400 mt-0.5">
          Configure voice synthesis, wake word, Android native device bridge, offline simulation, and local data backup.
        </p>
      </div>

      <div className="p-5 space-y-6">
        {/* Identity & Theme */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-300">
              Preferred Form of Address
            </span>
            <input
              type="text"
              value={settings.userName}
              onChange={(e) => onUpdateSettings({ userName: e.target.value })}
              placeholder="Sir"
              className="w-full min-h-[44px] px-3.5 rounded-lg bg-[#070C17] border border-slate-800 text-sm text-slate-100 focus:outline-none focus:border-cyan-400"
            />
          </label>

          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-slate-300">
              HUD Accent Palette
            </span>
            <div className="grid grid-cols-2 gap-2 p-1 bg-[#070C17] border border-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => onUpdateSettings({ accentTheme: 'cyan' })}
                className={`min-h-[36px] rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  settings.accentTheme === 'cyan'
                    ? 'bg-cyan-400 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Cyan Hologram
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ accentTheme: 'amber' })}
                className={`min-h-[36px] rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  settings.accentTheme === 'amber'
                    ? 'bg-amber-400 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Stark Amber
              </button>
            </div>
          </div>
        </div>

        <hr className="border-slate-800/80" />

        {/* Voice & Speech Settings */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-100">
                Voice & Speech Synthesis
              </h3>
              <p className="text-xs text-slate-400">
                TTS: {speechSupported ? 'Available' : 'Unsupported'} · Speech Input:{' '}
                {recognitionSupported ? 'Available' : 'Unsupported in this browser'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onOpenVoiceSettings}
                className="min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold bg-cyan-400/15 border border-cyan-500/40 text-cyan-200 hover:bg-cyan-400/25 transition-colors cursor-pointer"
              >
                Open Voice Settings
              </button>
              <button
                type="button"
                onClick={onTestVoice}
                disabled={!speechSupported}
                className="min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold border border-slate-700 text-slate-200 hover:border-cyan-400 hover:text-white flex items-center gap-1.5 transition-colors disabled:opacity-40 cursor-pointer"
              >
                <Volume2 className="w-4 h-4" />
                <span>Test Voice</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <ToggleRow
              label="Auto-speak AI responses"
              description="Automatically read J.A.R.V.I.S. replies aloud."
              checked={settings.autoSpeak}
              isAmber={isAmber}
              onChange={(checked) => onUpdateSettings({ autoSpeak: checked })}
            />
            <ToggleRow
              label="Wake phrase listener"
              description='Respond to "Hey Jarvis" while voice input is active.'
              checked={settings.wakeWordEnabled}
              isAmber={isAmber}
              onChange={(checked) => onUpdateSettings({ wakeWordEnabled: checked })}
            />
            <ToggleRow
              label="HUD audio feedback"
              description="Play synthesized tones on mic toggle and reminder alerts."
              checked={settings.soundEffects}
              isAmber={isAmber}
              onChange={(checked) => onUpdateSettings({ soundEffects: checked })}
            />
            <ToggleRow
              label="Simulate Offline Mode"
              description="Test local-only reminder, memory, and device control handling."
              checked={settings.simulateOffline}
              isAmber={isAmber}
              onChange={(checked) => onUpdateSettings({ simulateOffline: checked })}
            />
            <ToggleRow
              label="Prefer Offline Speech Recognition"
              description="Request on-device Android speech recognizer when available."
              checked={settings.offlineSpeechPreferred}
              isAmber={isAmber}
              onChange={(checked) =>
                onUpdateSettings({ offlineSpeechPreferred: checked })
              }
            />
          </div>
        </div>

        <hr className="border-slate-800/80" />

        {/* Stage 2 Android Native Device Bridge & Server Link */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-cyan-400" />
              <div>
                <h3 className="text-sm font-semibold text-slate-100">
                  Android Native Bridge & Server Link
                </h3>
                <p className="text-xs text-slate-400">
                  Runtime:{' '}
                  {isNativeAndroid
                    ? `Native Android APK (${nativeCaps ? `${nativeCaps.manufacturer} ${nativeCaps.model}` : 'Capacitor Active'})`
                    : 'Stage 1 Web Browser (Native device controls execute in Android APK)'}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-300">
                AI Server Endpoint URL (for Standalone Android APK)
              </span>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="url"
                  value={settings.backendUrl}
                  onChange={(e) => {
                    setConnectionFeedback(null);
                    onUpdateSettings({ backendUrl: e.target.value });
                  }}
                  placeholder={
                    resolveApiBaseUrl('') || 'Same-origin /api/jarvis/chat (Web)'
                  }
                  className="flex-1 min-h-[44px] px-3.5 rounded-lg bg-[#070C17] border border-slate-800 text-xs font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                />
                <button
                  type="button"
                  disabled={isTestingConnection}
                  onClick={() => {
                    setIsTestingConnection(true);
                    setConnectionFeedback(null);
                    void onTestServerConnection(settings.backendUrl)
                      .then((res) => {
                        if (res.reachable) {
                          setConnectionFeedback(
                            res.geminiConfigured
                              ? 'Connected — AI Core is online and ready.'
                              : 'Server reachable, but Gemini API key is missing on the server.'
                          );
                        } else {
                          setConnectionFeedback(
                            res.error || 'Unable to reach this server URL.'
                          );
                        }
                      })
                      .finally(() => setIsTestingConnection(false));
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold bg-cyan-400/15 border border-cyan-500/45 text-cyan-100 hover:bg-cyan-400/25 flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isTestingConnection ? 'animate-spin' : ''}`} />
                  <span>{isTestingConnection ? 'Connecting...' : 'Test & Connect'}</span>
                </button>
              </div>
            </label>

            <div className="rounded-lg bg-[#070C17] border border-slate-800/90 px-3 py-2 text-[11px] space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400 font-mono truncate">
                  Target: {resolveApiBaseUrl(settings.backendUrl) || 'Same-origin'}
                </span>
                <span
                  className={`font-mono font-semibold shrink-0 ${
                    serverReachable
                      ? geminiConfigured
                        ? 'text-cyan-300'
                        : 'text-amber-300'
                      : 'text-rose-300'
                  }`}
                >
                  {serverReachable
                    ? geminiConfigured
                      ? 'ONLINE'
                      : 'NO API KEY'
                    : 'OFFLINE'}
                </span>
              </div>
              {connectionFeedback || serverHealthError ? (
                <p className={serverReachable ? 'text-cyan-300' : 'text-amber-300'}>
                  {connectionFeedback || serverHealthError}
                </p>
              ) : (
                <p className="text-slate-400">
                  Publish your app to get a live URL, paste it above, and tap Test & Connect to switch the APK into Online Mode without rebuilding.
                </p>
              )}
            </div>
          </div>

          {isNativeAndroid ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  void nativeBridge.deviceControl
                    .toggleFlashlight()
                    .then((res) => {
                      setDeviceActionStatus(
                        res.supported
                          ? `Flashlight ${res.enabled ? 'activated' : 'deactivated'}.`
                          : res.reason || 'Flashlight unavailable.'
                      );
                    })
                    .catch((err) => {
                      setDeviceActionStatus(
                        err instanceof Error ? err.message : 'Flashlight failed.'
                      );
                    });
                }}
                className="min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#070C17] border border-slate-700 text-slate-200 hover:border-cyan-400 flex items-center gap-1.5 cursor-pointer"
              >
                <Flashlight className="w-3.5 h-3.5 text-cyan-300" />
                <span>Toggle Flashlight</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  void nativeBridge.deviceControl
                    .openSystemSettings({ section: 'wifi' })
                    .catch(() => undefined);
                }}
                className="min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#070C17] border border-slate-700 text-slate-200 hover:border-cyan-400 flex items-center gap-1.5 cursor-pointer"
              >
                <Wifi className="w-3.5 h-3.5 text-cyan-300" />
                <span>Wi-Fi Settings</span>
              </button>

              {deviceActionStatus ? (
                <span className="text-xs text-cyan-300">{deviceActionStatus}</span>
              ) : null}
            </div>
          ) : null}
        </div>

        <hr className="border-slate-800/80" />

        {/* Notifications & Backup */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-100">
                {isNativeAndroid
                  ? 'Android Local Notifications'
                  : 'Desktop & Mobile Web Notifications'}
              </h3>
              <p className="text-xs text-slate-400">
                Status:{' '}
                {isNativeAndroid
                  ? settings.notificationsEnabled
                    ? 'granted (Native Android)'
                    : 'Tap Enable to grant notification permission'
                  : typeof Notification !== 'undefined'
                  ? Notification.permission
                  : 'Unavailable'}
              </p>
            </div>
            <button
              type="button"
              onClick={onRequestNotifications}
              className="min-h-[42px] px-4 py-2 rounded-lg text-xs font-semibold border border-slate-700 text-slate-200 hover:border-cyan-400 transition-colors cursor-pointer"
            >
              Enable Notifications
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => void handleExportClick()}
              className="min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold bg-[#070C17] border border-slate-800 hover:border-slate-600 text-slate-200 flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Export Backup JSON</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold bg-[#070C17] border border-slate-800 hover:border-slate-600 text-slate-200 flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>Restore Backup</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              onChange={handleFileChange}
              className="hidden"
            />

            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold border border-rose-800/60 text-rose-300 hover:bg-rose-950/50 transition-colors cursor-pointer ml-auto"
              >
                Reset Local Data
              </button>
            ) : (
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={() => {
                    onClearAllData();
                    setConfirmReset(false);
                  }}
                  className="min-h-[44px] px-3.5 py-2 rounded-lg text-xs font-semibold bg-rose-600 text-white hover:bg-rose-500 transition-colors cursor-pointer"
                >
                  Confirm Reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="min-h-[44px] px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>

          {importStatus ? (
            <p className="text-xs text-cyan-300">{importStatus}</p>
          ) : null}
        </div>
      </div>
    </section>
  );
}

interface ToggleRowProps {
  label: string;
  description: string;
  checked: boolean;
  isAmber: boolean;
  onChange: (checked: boolean) => void;
}

function ToggleRow({
  label,
  description,
  checked,
  isAmber,
  onChange,
}: ToggleRowProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="min-h-[56px] w-full text-left p-3 rounded-lg bg-[#070C17] border border-slate-800 hover:border-slate-700 flex items-center justify-between gap-3 transition-colors cursor-pointer"
    >
      <div className="min-w-0">
        <p className="text-xs font-semibold text-slate-100">{label}</p>
        <p className="text-[11px] text-slate-400 mt-0.5">{description}</p>
      </div>
      <span
        className={`w-10 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
          checked
            ? isAmber
              ? 'bg-amber-400 justify-end'
              : 'bg-cyan-400 justify-end'
            : 'bg-slate-700 justify-start'
        }`}
      >
        <span className="w-5 h-5 rounded-full bg-slate-950" />
      </span>
    </button>
  );
}
