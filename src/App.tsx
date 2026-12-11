import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  Check,
  Download,
  ExternalLink,
  Loader2,
  MessageSquare,
  Mic,
  Radio,
  RotateCcw,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { CentralJarvisCore } from './components/CentralJarvisCore';
import { ChatConsole } from './components/ChatConsole';
import { DigitalClockWidget } from './components/DigitalClockWidget';
import { HudBackgroundField } from './components/HudBackgroundField';
import {
  LeftLauncherSidebar,
  type SidebarModuleId,
} from './components/LeftLauncherSidebar';
import { MobileBottomNav } from './components/MobileBottomNav';
import { RightTelemetryStack } from './components/RightTelemetryStack';
import { SettingsPanel } from './components/SettingsPanel';
import { StarkBottomDeck } from './components/StarkBottomDeck';
import {
  DatabaseSectionView,
  DiagnosticsSectionView,
  NetworkSectionView,
  SecuritySectionView,
} from './components/SystemSectionViews';
import { TopHudBar } from './components/TopHudBar';
import { VoiceSettingsPanel } from './components/VoiceSettingsPanel';
import { WifiNetworkPanel } from './components/WifiNetworkPanel';
import { hudAudioPlayer, type HudAudioState } from './services/hudAudioPlayer';
import {
  isSafeHttpUri,
  processSelectedFiles,
} from './services/attachmentHelper';
import {
  checkServerHealth,
  processOfflineCommand,
  sendJarvisChat,
} from './services/jarvisApi';
import { memoryService } from './services/memoryService';
import { nativeBridge } from './services/nativeBridge';
import { soundService } from './services/soundService';
import { speechService } from './services/speechService';
import { DEFAULT_SETTINGS, storageService } from './services/storageService';
import {
  clearSavedWeatherCity,
  clearSavedWeatherCoords,
  collectRealBrowserTelemetry,
  detectDeviceLocation,
  fetchRealWeather,
  getSavedWeatherCity,
  getSavedWeatherCoords,
  getStoredLocationPermissionStatus,
  isLocationPermissionGrantedSilently,
  measureJarvisLocalStorageKb,
  probeServerTelemetry,
  saveWeatherCity,
} from './services/telemetryService';
import type {
  AndroidContactMatch,
  AndroidDeviceContext,
  ChatAttachment,
  ChatMessage,
  JarvisAction,
  JarvisBackupPayload,
  JarvisSettings,
  MemoryCategory,
  MemoryItem,
  ReactorState,
  RealSystemTelemetry,
  ReminderItem,
  ReminderPriority,
  WeatherTelemetry,
  WorkspaceView,
} from './types/jarvis';

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export default function App() {
  const [settings, setSettings] = useState<JarvisSettings>(() =>
    storageService.loadSettings()
  );
  const [memories, setMemories] = useState<MemoryItem[]>(() =>
    storageService.loadMemories()
  );
  const [reminders, setReminders] = useState<ReminderItem[]>(() =>
    storageService.loadReminders()
  );
  const [messages, setMessages] = useState<ChatMessage[]>(() =>
    storageService.loadMessages()
  );

  const [activeView, setActiveView] = useState<WorkspaceView>('hud');
  const [browserOnline, setBrowserOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [serverReachable, setServerReachable] = useState<boolean>(true);
  const [geminiConfigured, setGeminiConfigured] = useState<boolean>(true);
  const [serverHealthError, setServerHealthError] = useState<string | null>(null);

  const [isListening, setIsListening] = useState(false);
  const [isThinking, setIsThinking] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [dismissedErrorMsgId, setDismissedErrorMsgId] = useState<string | null>(null);
  const [audioLevel, setAudioLevel] = useState(0);
  const [spectrumBands, setSpectrumBands] = useState<number[]>(() =>
    Array.from({ length: 16 }, () => 0)
  );
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [dueAlert, setDueAlert] = useState<ReminderItem | null>(null);
  const [showReplyOverlay, setShowReplyOverlay] = useState(true);
  const [activeSidebarModule, setActiveSidebarModule] =
    useState<SidebarModuleId | null>(null);
  const [audioState, setAudioState] = useState<HudAudioState>(() =>
    hudAudioPlayer.getState()
  );
  const [weather, setWeather] = useState<WeatherTelemetry>({ status: 'idle' });
  const [pendingAttachments, setPendingAttachments] = useState<ChatAttachment[]>([]);
  const [telemetry, setTelemetry] = useState<RealSystemTelemetry>(() => ({
    hardwareConcurrency:
      typeof navigator !== 'undefined' ? navigator.hardwareConcurrency ?? null : null,
    deviceMemoryGb: null,
    jsHeapUsedMb: null,
    jsHeapLimitMb: null,
    storageUsedMb: null,
    storageQuotaMb: null,
    jarvisLocalKb: measureJarvisLocalStorageKb(),
    fps: null,
    frameTimeMs: null,
    batteryLevel: null,
    batteryCharging: null,
    batterySupported: false,
    connectionType: null,
    effectiveType: null,
    downlinkMbps: null,
    rttMs: null,
    serverLatencyMs: null,
    latencyHistory: [],
    hostTotalMemMb: null,
    hostUsedMemMb: null,
    hostCpuCount: null,
    hostLoad1m: null,
    hostUptimeSec: null,
  }));

  const messagesRef = useRef<ChatMessage[]>(messages);
  const memoriesRef = useRef<MemoryItem[]>(memories);
  const remindersRef = useRef<ReminderItem[]>(reminders);
  const settingsRef = useRef<JarvisSettings>(settings);
  const pendingAttachmentsRef = useRef<ChatAttachment[]>(pendingAttachments);
  const weatherRef = useRef<WeatherTelemetry>(weather);
  const wakeArmedUntilRef = useRef<number>(0);
  const installedAppsRef = useRef<string[]>([]);
  const deviceCapsRef = useRef<{
    contacts: boolean;
    call: boolean;
    sms: boolean;
    camera: boolean;
  }>({
    contacts: false,
    call: false,
    sms: false,
    camera: false,
  });

  messagesRef.current = messages;
  memoriesRef.current = memories;
  remindersRef.current = reminders;
  settingsRef.current = settings;
  pendingAttachmentsRef.current = pendingAttachments;
  weatherRef.current = weather;

  const activeViewRef = useRef<WorkspaceView>(activeView);
  const activeSidebarModuleRef = useRef<SidebarModuleId | null>(activeSidebarModule);
  activeViewRef.current = activeView;
  activeSidebarModuleRef.current = activeSidebarModule;

  useEffect(() => {
    const win = window as unknown as {
      __jarvisHandleBack?: () => 'handled' | 'exit';
    };
    win.__jarvisHandleBack = () => {
      if (activeSidebarModuleRef.current !== null) {
        setActiveSidebarModule(null);
        return 'handled';
      }
      if (activeViewRef.current !== 'hud') {
        setActiveView('hud');
        return 'handled';
      }
      return 'exit';
    };
    return () => {
      delete win.__jarvisHandleBack;
    };
  }, []);

  const isEffectiveOnline =
    browserOnline && serverReachable && !settings.simulateOffline;

  const latestMessage = messages[messages.length - 1];
  const hasUndismissedChatError =
    Boolean(latestMessage?.error) && latestMessage?.id !== dismissedErrorMsgId;
  const hasActiveError = Boolean(voiceError) || hasUndismissedChatError;

  const reactorState: ReactorState = isThinking
    ? 'thinking'
    : isListening
    ? 'listening'
    : speakingMessageId !== null
    ? 'speaking'
    : hasActiveError
    ? 'error'
    : !isEffectiveOnline
    ? 'offline'
    : 'idle';

  const voiceInventory = useMemo(
    () => speechService.getVoiceInventory(settings.preferMaleVoice),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [voices, settings.preferMaleVoice]
  );

  // Persist state slices
  useEffect(() => {
    storageService.saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    storageService.saveMemories(memories);
  }, [memories]);

  const refreshAndroidContextCache = useCallback(async () => {
    if (!nativeBridge.isNativeAndroid()) return;
    try {
      const caps = await nativeBridge.getDeviceCapabilities();
      if (caps) {
        deviceCapsRef.current = {
          contacts: caps.contactsPermission === 'granted',
          call: caps.callPermission === 'granted',
          sms: caps.smsPermission === 'granted',
          camera: caps.cameraPermission === 'granted',
        };
      }
      const installed = await nativeBridge.deviceControl.getInstalledApps();
      if (Array.isArray(installed?.apps)) {
        installedAppsRef.current = installed.apps
          .map((a) => a.label)
          .filter((lbl) => typeof lbl === 'string' && lbl.trim().length > 0)
          .slice(0, 80);
      }
    } catch {
      // Ignore transient native enumeration errors
    }
  }, []);

  // Hydrate persistent SharedPreferences memory store and Android device context on native startup
  useEffect(() => {
    if (!nativeBridge.isNativeAndroid()) return;
    void refreshAndroidContextCache();
    void memoryService.hydrateFromNative().then((hydrated) => {
      if (hydrated) {
        setMemories(hydrated);
        const storedName = hydrated.find(
          (m) => m.key === 'name' || m.key === 'user_name'
        )?.value;
        if (storedName) {
          setSettings((prev) =>
            prev.userName === 'Sir' ? { ...prev, userName: storedName } : prev
          );
        }
      }
    });
  }, [refreshAndroidContextCache]);

  useEffect(() => {
    storageService.saveReminders(reminders);
  }, [reminders]);

  useEffect(() => {
    storageService.saveMessages(messages);
  }, [messages]);

  // Subscribe to HUD audio player state and spectrum
  useEffect(() => {
    const unsubState = hudAudioPlayer.subscribeState(setAudioState);
    const unsubSpec = hudAudioPlayer.subscribeSpectrum((lvl, bands) => {
      if (speakingMessageId === null && !isListening) {
        setAudioLevel(lvl);
        setSpectrumBands(bands);
      }
    });
    return () => {
      unsubState();
      unsubSpec();
    };
  }, [isListening, speakingMessageId]);

  // Real browser + host telemetry sampling (no fake values)
  const refreshSystemTelemetry = useCallback(async () => {
    const browserPart = await collectRealBrowserTelemetry();
    const hostPart =
      browserOnline && !settingsRef.current.simulateOffline
        ? await probeServerTelemetry(settingsRef.current.backendUrl)
        : {
            latencyMs: null,
            hostTotalMemMb: null,
            hostUsedMemMb: null,
            hostCpuCount: null,
            hostLoad1m: null,
            hostUptimeSec: null,
          };

    setTelemetry((prev) => ({
      ...prev,
      ...browserPart,
      serverLatencyMs: hostPart.latencyMs,
      latencyHistory:
        hostPart.latencyMs !== null
          ? [...prev.latencyHistory.slice(-19), hostPart.latencyMs]
          : prev.latencyHistory,
      hostTotalMemMb: hostPart.hostTotalMemMb,
      hostUsedMemMb: hostPart.hostUsedMemMb,
      hostCpuCount: hostPart.hostCpuCount,
      hostLoad1m: hostPart.hostLoad1m,
      hostUptimeSec: hostPart.hostUptimeSec,
    }));
  }, [browserOnline]);

  useEffect(() => {
    void refreshSystemTelemetry();
    const timer = window.setInterval(() => {
      if (!document.hidden) {
        void refreshSystemTelemetry();
      }
    }, 10_000);
    return () => window.clearInterval(timer);
  }, [refreshSystemTelemetry, settings.backendUrl, settings.simulateOffline]);

  // Lightweight 1-Hz real FPS & frame-time measurement via requestAnimationFrame
  useEffect(() => {
    let frames = 0;
    let windowStart = performance.now();
    let rafId = 0;

    const measure = (now: number) => {
      if (!document.hidden) {
        frames += 1;
        const elapsed = now - windowStart;
        if (elapsed >= 1000) {
          const fps = Math.round((frames * 1000) / elapsed);
          const frameTimeMs = Number((elapsed / Math.max(1, frames)).toFixed(1));
          setTelemetry((prev) =>
            prev.fps === fps && prev.frameTimeMs === frameTimeMs
              ? prev
              : { ...prev, fps, frameTimeMs }
          );
          frames = 0;
          windowStart = now;
        }
      } else {
        frames = 0;
        windowStart = now;
      }
      rafId = requestAnimationFrame(measure);
    };

    rafId = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Real Weather Sensor loader (GPS auto-detection when granted / Locate tap / manual city backup)
  const loadWeatherWithCoords = useCallback(async (lat: number, lon: number) => {
    setWeather((prev) => ({ ...prev, status: 'loading', error: undefined }));
    const result = await fetchRealWeather({
      backendUrl: settingsRef.current.backendUrl,
      lat,
      lon,
    });
    setWeather(result);
  }, []);

  const loadWeatherWithCity = useCallback(async (city: string) => {
    clearSavedWeatherCoords();
    saveWeatherCity(city);
    setWeather((prev) => ({ ...prev, status: 'loading', error: undefined }));
    const result = await fetchRealWeather({
      backendUrl: settingsRef.current.backendUrl,
      city,
    });
    setWeather(result);
  }, []);

  const handleRequestWeatherLocation = useCallback(async () => {
    setWeather((prev) => ({ ...prev, status: 'loading', error: undefined }));
    const detected = await detectDeviceLocation({ requestPermission: true });

    if (
      detected.status === 'granted' &&
      typeof detected.lat === 'number' &&
      typeof detected.lon === 'number'
    ) {
      clearSavedWeatherCity();
      await loadWeatherWithCoords(detected.lat, detected.lon);
      return;
    }

    if (detected.status === 'denied') {
      setWeather({
        status: 'needs_location',
        error:
          detected.message ||
          'Location permission was denied. Tap City to enter your city manually.',
      });
      return;
    }

    setWeather({
      status: 'unavailable',
      error:
        detected.message ||
        'Location services are unavailable. Tap City to enter your city manually.',
    });
  }, [loadWeatherWithCoords]);

  useEffect(() => {
    if (!isEffectiveOnline) return;
    let cancelled = false;

    const bootstrapWeather = async () => {
      const savedCity = getSavedWeatherCity();
      if (savedCity) {
        await loadWeatherWithCity(savedCity);
        return;
      }

      const granted = await isLocationPermissionGrantedSilently();
      if (cancelled) return;

      if (granted) {
        const detected = await detectDeviceLocation({ requestPermission: false });
        if (cancelled) return;
        if (
          detected.status === 'granted' &&
          typeof detected.lat === 'number' &&
          typeof detected.lon === 'number'
        ) {
          await loadWeatherWithCoords(detected.lat, detected.lon);
          return;
        }
        const cachedCoords = getSavedWeatherCoords();
        if (cachedCoords) {
          await loadWeatherWithCoords(cachedCoords.lat, cachedCoords.lon);
          return;
        }
        setWeather({
          status: detected.status === 'unavailable' || detected.status === 'timeout'
            ? 'unavailable'
            : 'needs_location',
          error: detected.message,
        });
        return;
      }

      const storedPerm = getStoredLocationPermissionStatus();
      if (storedPerm === 'denied') {
        setWeather({
          status: 'needs_location',
          error: 'Location permission was denied. Tap City to enter your city manually.',
        });
        return;
      }

      const savedCoords = getSavedWeatherCoords();
      if (savedCoords) {
        await loadWeatherWithCoords(savedCoords.lat, savedCoords.lon);
        return;
      }

      setWeather({ status: 'needs_location' });
    };

    void bootstrapWeather();
    return () => {
      cancelled = true;
    };
  }, [isEffectiveOnline, loadWeatherWithCity, loadWeatherWithCoords]);

  // Load TTS voices (Web Speech Synthesis or Native Android TextToSpeech)
  useEffect(() => {
    const syncVoices = () => {
      if (nativeBridge.isNativeAndroid()) {
        void speechService.refreshNativeVoices().then(setVoices);
      } else {
        setVoices(speechService.getVoices());
      }
    };
    syncVoices();

    if (nativeBridge.isNativeAndroid()) {
      const retryTimer = window.setTimeout(syncVoices, 1200);
      return () => window.clearTimeout(retryTimer);
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.addEventListener('voiceschanged', syncVoices);
      return () => {
        window.speechSynthesis.removeEventListener('voiceschanged', syncVoices);
      };
    }
  }, []);

  const handleTestServerConnection = useCallback(
    async (overrideUrl?: string) => {
      const targetUrl =
        overrideUrl !== undefined ? overrideUrl : settingsRef.current.backendUrl;
      const health = await checkServerHealth(targetUrl);
      setServerReachable(health.reachable);
      setGeminiConfigured(health.geminiConfigured);
      setServerHealthError(health.error ?? null);
      if (health.reachable) {
        void refreshSystemTelemetry();
      }
      return health;
    },
    [refreshSystemTelemetry]
  );

  // Online / offline listeners + backend health probe
  useEffect(() => {
    const probeHealth = () => {
      void handleTestServerConnection(settingsRef.current.backendUrl);
    };

    const handleOnline = () => {
      setBrowserOnline(true);
      probeHealth();
    };
    const handleOffline = () => {
      setBrowserOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    probeHealth();

    const healthTimer = window.setInterval(() => {
      if (navigator.onLine) {
        probeHealth();
      }
    }, 30_000);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.clearInterval(healthTimer);
    };
  }, [settings.backendUrl]);

  // Subscribe to Web Audio API speech frequency & RMS telemetry while Jarvis speaks
  useEffect(() => {
    const unsubscribe = speechService.subscribeAudioTelemetry((telemetryData) => {
      if (speakingMessageId !== null) {
        setAudioLevel(telemetryData.level);
        setSpectrumBands(telemetryData.bands);
      }
    });
    return unsubscribe;
  }, [speakingMessageId]);

  // Auto-resolve transient voice warning back to normal blue HUD after 5.5 seconds
  useEffect(() => {
    if (!voiceError) return;
    const timer = window.setTimeout(() => {
      setVoiceError(null);
    }, 5500);
    return () => window.clearTimeout(timer);
  }, [voiceError]);

  // Drive reactive Arc Reactor ring motion while listening; zero out cleanly when idle
  useEffect(() => {
    if (speakingMessageId !== null) return;
    if (!isListening) {
      setAudioLevel(0);
      setSpectrumBands(Array.from({ length: 16 }, () => 0));
      return;
    }
    const timer = window.setInterval(() => {
      const base = interimTranscript ? 0.55 : 0.25;
      const lvl = base + Math.random() * 0.35;
      setAudioLevel(lvl);
      setSpectrumBands(
        Array.from({ length: 16 }, (_, i) =>
          Math.max(0.12, Math.min(1, lvl * (0.65 + 0.5 * Math.sin(Date.now() / 130 + i * 0.6))))
        )
      );
    }, 100);
    return () => window.clearInterval(timer);
  }, [isListening, interimTranscript, speakingMessageId]);

  const dismissActiveError = useCallback(() => {
    setVoiceError(null);
    if (latestMessage?.error) {
      setDismissedErrorMsgId(latestMessage.id);
    }
  }, [latestMessage]);

  const speakMessage = useCallback(
    (msg: ChatMessage) => {
      speechService.speak(msg.text, settingsRef.current, {
        onStart: () => setSpeakingMessageId(msg.id),
        onEnd: () => setSpeakingMessageId(null),
        onError: (errMsg) => {
          setSpeakingMessageId(null);
          setVoiceError(errMsg);
        },
      });
    },
    []
  );

  const stopSpeaking = useCallback(() => {
    speechService.stopSpeaking();
    setSpeakingMessageId(null);
    setAudioLevel(0);
    setSpectrumBands(Array.from({ length: 16 }, () => 0));
  }, []);

  const handleToggleMute = useCallback(() => {
    setSettings((prev) => {
      const nextAutoSpeak = !prev.autoSpeak;
      if (!nextAutoSpeak) {
        speechService.stopSpeaking();
        setSpeakingMessageId(null);
      }
      return { ...prev, autoSpeak: nextAutoSpeak };
    });
  }, []);

  // Apply structured tool actions returned by Gemini, offline engine, or native plugins
  const applyActions = useCallback(async (actions: JarvisAction[]): Promise<string[]> => {
    const issues: string[] = [];
    if (!actions.length) return issues;

    for (const action of actions) {
      if (action.type === 'create_reminder') {
        const title = String(action.payload.title || 'Untitled Reminder');
        const dueAt = String(
          action.payload.dueAt || new Date(Date.now() + 3600_000).toISOString()
        );
        const rawPriority = String(action.payload.priority || 'normal');
        const priority: ReminderPriority =
          rawPriority === 'high' || rawPriority === 'urgent'
            ? rawPriority
            : 'normal';

        const newReminder: ReminderItem = {
          id: createId('rem'),
          title,
          dueAt,
          priority,
          completed: false,
          createdAt: new Date().toISOString(),
        };

        setReminders((prev) => [newReminder, ...prev]);
        void nativeBridge.scheduleReminderNotification(newReminder);
      } else if (action.type === 'complete_reminder') {
        const q = String(action.payload.query || '').toLowerCase();
        if (q) {
          const matching = remindersRef.current.filter(
            (r) => !r.completed && r.title.toLowerCase().includes(q)
          );
          for (const rem of matching) {
            void nativeBridge.cancelReminderNotification(rem.id);
          }
          setReminders((prev) =>
            prev.map((r) =>
              !r.completed && r.title.toLowerCase().includes(q)
                ? { ...r, completed: true }
                : r
            )
          );
        }
      } else if (action.type === 'save_memory' || action.type === 'update_memory') {
        const rawCat = String(action.payload.category || 'Facts');
        const category: MemoryCategory =
          rawCat === 'Preferences' ||
          rawCat === 'People' ||
          rawCat === 'Schedule' ||
          rawCat === 'Facts'
            ? rawCat
            : 'Facts';
        const rawKey = String(action.payload.key || 'custom_note');
        const rawVal = String(action.payload.value || action.payload.fact || '').trim();
        const explicitFact = action.payload.fact
          ? String(action.payload.fact)
          : undefined;
        if (rawVal) {
          const { items, savedItem } = memoryService.saveMemory(rawKey, rawVal, {
            category,
            fact: explicitFact,
            existing: memoriesRef.current,
          });
          memoriesRef.current = items;
          setMemories(items);
          if (savedItem.key === 'name' || savedItem.key === 'user_name') {
            setSettings((prev) => ({ ...prev, userName: savedItem.value }));
          }
        }
      } else if (action.type === 'delete_memory') {
        const keyOrQuery = String(action.payload.key || action.payload.query || '').trim();
        if (keyOrQuery) {
          const { items, removed } = memoryService.deleteMemory(
            keyOrQuery,
            memoriesRef.current
          );
          memoriesRef.current = items;
          setMemories(items);
          if (removed.some((m) => m.key === 'name' || m.key === 'user_name')) {
            setSettings((prev) => ({ ...prev, userName: 'Sir' }));
          }
        }
      } else if (action.type === 'clear_memory') {
        const next = memoryService.clearMemory();
        memoriesRef.current = next;
        setMemories(next);
        setSettings((prev) => ({ ...prev, userName: 'Sir' }));
      } else if (action.type === 'update_setting') {
        const key = String(action.payload.settingKey || '');
        const val = String(action.payload.value || '');
        if (key === 'autoSpeak') {
          setSettings((prev) => ({ ...prev, autoSpeak: val === 'true' }));
        } else if (key === 'soundEffects') {
          setSettings((prev) => ({ ...prev, soundEffects: val === 'true' }));
        } else if (key === 'wakeWord') {
          setSettings((prev) => ({ ...prev, wakeWordEnabled: val === 'true' }));
        } else if (key === 'accentTheme' && (val === 'cyan' || val === 'amber')) {
          setSettings((prev) => ({ ...prev, accentTheme: val }));
        }
      } else if (action.type === 'launch_app' && nativeBridge.isNativeAndroid()) {
        const appName = String(action.payload.appName || '');
        if (appName) {
          try {
            const res = await nativeBridge.deviceControl.openApp({ appName });
            if (!res.launched && res.reason) {
              issues.push(res.reason);
              setVoiceError(res.reason);
            }
          } catch (err) {
            const msg = err instanceof Error ? err.message : `Failed to open ${appName}.`;
            issues.push(msg);
            setVoiceError(msg);
          }
        }
      } else if (action.type === 'initiate_call' && nativeBridge.isNativeAndroid()) {
        const phoneNumber = String(action.payload.phoneNumber || '');
        const direct = Boolean(action.payload.direct);
        if (phoneNumber && Boolean(action.payload.confirmed)) {
          try {
            await nativeBridge.deviceControl.makeCall({ phoneNumber, direct });
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Unable to initiate phone call.';
            issues.push(msg);
            setVoiceError(msg);
          }
        }
      } else if (action.type === 'send_sms' && nativeBridge.isNativeAndroid()) {
        const phoneNumber = String(action.payload.phoneNumber || '');
        const message = String(action.payload.message || '');
        const direct = Boolean(action.payload.direct);
        if (Boolean(action.payload.confirmed)) {
          try {
            await nativeBridge.deviceControl.sendMessage({
              phoneNumber,
              message,
              direct,
            });
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Unable to compose/send SMS.';
            issues.push(msg);
            setVoiceError(msg);
          }
        }
      } else if (action.type === 'whatsapp_action' && nativeBridge.isNativeAndroid()) {
        const rawMode = String(action.payload.mode || 'open');
        const mode: 'open' | 'open_chats' | 'send_message' =
          rawMode === 'open_chats' || rawMode === 'send_message' ? rawMode : 'open';
        const phoneNumber = String(action.payload.phoneNumber || '');
        const message = String(action.payload.message || '');
        if (mode !== 'send_message' || Boolean(action.payload.confirmed)) {
          try {
            const res = await nativeBridge.deviceControl.whatsappAction({
              mode,
              phoneNumber,
              message,
            });
            if (!res.executed && res.reason) {
              issues.push(res.reason);
              setVoiceError(res.reason);
            }
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Unable to execute WhatsApp command.';
            issues.push(msg);
            setVoiceError(msg);
          }
        }
      } else if (action.type === 'youtube_action' && nativeBridge.isNativeAndroid()) {
        const rawMode = String(action.payload.mode || 'open');
        const mode: 'open' | 'search' | 'shorts' =
          rawMode === 'search' || rawMode === 'shorts' ? rawMode : 'open';
        const query = String(action.payload.query || '');
        try {
          const res = await nativeBridge.deviceControl.youtubeAction({ mode, query });
          if (!res.executed && res.reason) {
            issues.push(res.reason);
            setVoiceError(res.reason);
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Unable to execute YouTube command.';
          issues.push(msg);
          setVoiceError(msg);
        }
      } else if (action.type === 'media_control' && nativeBridge.isNativeAndroid()) {
        const rawAction = String(action.payload.action || 'play');
        const allowedActions = new Set([
          'play',
          'pause',
          'resume',
          'toggle',
          'next',
          'previous',
          'stop',
          'play_query',
          'open',
        ]);
        const mediaAction = (allowedActions.has(rawAction) ? rawAction : 'play') as
          | 'play'
          | 'pause'
          | 'resume'
          | 'toggle'
          | 'next'
          | 'previous'
          | 'stop'
          | 'play_query'
          | 'open';
        const app = String(action.payload.app || 'any') === 'spotify' ? 'spotify' : 'any';
        const query = String(action.payload.query || '');
        try {
          const res = await nativeBridge.deviceControl.mediaControl({
            action: mediaAction,
            app,
            query,
          });
          if (!res.executed && res.reason) {
            issues.push(res.reason);
            setVoiceError(res.reason);
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Unable to control media playback.';
          issues.push(msg);
          setVoiceError(msg);
        }
      } else if (action.type === 'request_permission' && nativeBridge.isNativeAndroid()) {
        const perm = String(action.payload.permission || '');
        if (perm === 'contacts' || perm === 'call' || perm === 'sms' || perm === 'camera') {
          try {
            const res = await nativeBridge.deviceControl.requestAndroidPermission({
              permission: perm,
            });
            await refreshAndroidContextCache();
            if (!res.granted) {
              const deniedMsg = `Android ${perm} permission was not granted.`;
              issues.push(deniedMsg);
              setVoiceError(deniedMsg);
            }
          } catch (err) {
            const msg =
              err instanceof Error ? err.message : `Failed to request ${perm} permission.`;
            issues.push(msg);
            setVoiceError(msg);
          }
        }
      } else if (action.type === 'device_control' && nativeBridge.isNativeAndroid()) {
        const controlType = String(action.payload.controlType || '');
        const val = String(action.payload.value || '');
        try {
          if (controlType === 'flashlight') {
            const res = await nativeBridge.deviceControl.toggleFlashlight({
              enabled: val === 'on' || val === 'true',
            });
            if (!res.supported && res.reason) {
              issues.push(res.reason);
              setVoiceError(res.reason);
            }
          } else if (controlType === 'volume') {
            const dir =
              val === 'up' ||
              val === 'down' ||
              val === 'mute' ||
              val === 'unmute' ||
              val === 'max'
                ? val
                : 'up';
            await nativeBridge.deviceControl.adjustVolume({ direction: dir });
          } else if (controlType === 'open_settings') {
            await nativeBridge.deviceControl.openSystemSettings({
              section: val || 'general',
            });
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Device control execution failed.';
          issues.push(msg);
          setVoiceError(msg);
        }
      }
    }

    soundService.playActionConfirmed(settings.soundEffects);
    return issues;
  }, [refreshAndroidContextCache, settings.soundEffects]);

  const buildAndroidContextForPrompt = useCallback(
    async (promptText: string): Promise<AndroidDeviceContext | undefined> => {
      if (!nativeBridge.isNativeAndroid()) return undefined;
      if (installedAppsRef.current.length === 0) {
        await refreshAndroidContextCache();
      }
      const matchedContacts: AndroidContactMatch[] = [];
      const mightReferenceContact =
        /\b(call|dial|ring|whatsapp|message|msg|text|sms|send|contact|number|bhej|lagao|phone)\b/i.test(
          promptText
        );

      if (mightReferenceContact && deviceCapsRef.current.contacts) {
        const stopWords = new Set([
          'jarvis',
          'please',
          'call',
          'dial',
          'ring',
          'whatsapp',
          'message',
          'msg',
          'text',
          'sms',
          'send',
          'that',
          'will',
          'arrive',
          'minutes',
          'minute',
          'open',
          'phone',
          'dialer',
          'chats',
          'chat',
          'karo',
          'karke',
          'lagao',
          'bhej',
          'bhejo',
          'ko',
          'to',
          'my',
          'the',
          'on',
          'in',
          'yes',
          'haan',
          'confirm',
        ]);
        const tokens = promptText
          .replace(/[^a-zA-Z0-9\s]/g, ' ')
          .split(/\s+/)
          .map((t) => t.trim())
          .filter((t) => t.length >= 2 && !stopWords.has(t.toLowerCase()));

        const seen = new Set<string>();
        for (const token of tokens.slice(0, 3)) {
          try {
            const res = await nativeBridge.deviceControl.lookupContact({
              query: token,
              requestPermission: false,
            });
            for (const m of res.matches ?? []) {
              const key = `${m.name}|${m.phoneNumber}`;
              if (!seen.has(key) && matchedContacts.length < 8) {
                seen.add(key);
                matchedContacts.push(m);
              }
            }
          } catch {
            // Ignore per-token contact query failures cleanly
          }
        }
      }

      return {
        installedApps: installedAppsRef.current,
        contactsPermissionGranted: deviceCapsRef.current.contacts,
        callPermissionGranted: deviceCapsRef.current.call,
        smsPermissionGranted: deviceCapsRef.current.sms,
        cameraPermissionGranted: deviceCapsRef.current.camera,
        matchedContacts,
      };
    },
    [refreshAndroidContextCache]
  );

  const handleAddAttachments = useCallback(async (files: FileList | File[] | null) => {
    const { added, error } = await processSelectedFiles(
      files,
      pendingAttachmentsRef.current
    );
    if (error) {
      setVoiceError(error);
    }
    if (added.length > 0) {
      setPendingAttachments((prev) => [...prev, ...added].slice(0, 3));
    }
  }, []);

  const handleRemoveAttachment = useCallback((id: string) => {
    setPendingAttachments((prev) => prev.filter((a) => a.id !== id));
  }, []);

  // Send message to Gemini (or offline handler)
  const handleSendMessage = useCallback(
    async (rawText: string, viaVoice = false, explicitAttachments?: ChatAttachment[]) => {
      const text = rawText.trim();
      const activeAttachments =
        explicitAttachments ?? pendingAttachmentsRef.current;
      if (!text && activeAttachments.length === 0) return;

      const displayPrompt = text || 'Analyze the attached file.';
      if (!explicitAttachments && activeAttachments.length > 0) {
        setPendingAttachments([]);
      }

      speechService.unlockOnUserGesture();

      const currentHistory = messagesRef.current;
      const currentMemories = memoriesRef.current;
      const currentReminders = remindersRef.current;
      const currentSettings = settingsRef.current;

      const userMsg: ChatMessage = {
        id: createId('msg'),
        role: 'user',
        text: displayPrompt,
        timestamp: new Date().toISOString(),
        viaVoice,
        ...(activeAttachments.length > 0
          ? {
              attachments: activeAttachments.map((att) => ({
                id: att.id,
                name: att.name,
                mimeType: att.mimeType,
                sizeBytes: att.sizeBytes,
                previewUrl: att.previewUrl,
              })),
            }
          : {}),
      };

      setMessages((prev) => [...prev, userMsg]);
      setIsThinking(true);
      setShowReplyOverlay(true);
      setVoiceError(null);

      try {
        const androidContext = isEffectiveOnline
          ? await buildAndroidContextForPrompt(displayPrompt)
          : undefined;

        const savedCoords = getSavedWeatherCoords();
        const savedCity = getSavedWeatherCity();
        const weatherContext =
          savedCoords || savedCity || weatherRef.current.locationName
            ? {
                ...(savedCoords ? { lat: savedCoords.lat, lon: savedCoords.lon } : {}),
                ...(savedCity || weatherRef.current.locationName
                  ? { city: savedCity || weatherRef.current.locationName }
                  : {}),
              }
            : undefined;

        const response = isEffectiveOnline
          ? await sendJarvisChat({
              message: displayPrompt,
              history: currentHistory,
              memories: currentMemories,
              reminders: currentReminders,
              userName: currentSettings.userName,
              backendUrl: currentSettings.backendUrl,
              androidContext,
              attachments: activeAttachments,
              weatherContext,
            })
          : processOfflineCommand({
              message: displayPrompt,
              memories: currentMemories,
              reminders: currentReminders,
              userName: currentSettings.userName,
              attachmentsCount: activeAttachments.length,
            });

        const actionIssues =
          response.actions.length > 0
            ? await applyActions(response.actions)
            : [];

        const finalReply =
          actionIssues.length > 0
            ? `${actionIssues.join(' ')}`
            : response.reply;

        const assistantMsg: ChatMessage = {
          id: createId('msg'),
          role: 'assistant',
          text: finalReply,
          timestamp: new Date().toISOString(),
          offlineGenerated: response.offlineGenerated,
          actions: response.actions,
          ...(response.generatedImages && response.generatedImages.length > 0
            ? { generatedImages: response.generatedImages }
            : {}),
          ...(response.sources && response.sources.length > 0
            ? { sources: response.sources }
            : {}),
        };

        setMessages((prev) => [...prev, assistantMsg]);

        if (currentSettings.autoSpeak) {
          speakMessage(assistantMsg);
        }
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to reach J.A.R.V.I.S. server.';
        const errorMsg: ChatMessage = {
          id: createId('msg'),
          role: 'assistant',
          text: message,
          timestamp: new Date().toISOString(),
          error: true,
          failedPrompt: displayPrompt,
        };
        setMessages((prev) => [...prev, errorMsg]);
      } finally {
        setIsThinking(false);
      }
    },
    [applyActions, buildAndroidContextForPrompt, isEffectiveOnline, speakMessage]
  );

  // Voice Input Toggle
  const stopVoiceSession = useCallback((submitCaptured = false) => {
    speechService.stopListening(submitCaptured);
    setIsListening(false);
    setInterimTranscript('');
    soundService.playMicRelease(settingsRef.current.soundEffects);
  }, []);

  const handleToggleVoice = useCallback(() => {
    speechService.unlockOnUserGesture();

    if (isListening) {
      stopVoiceSession(true);
      return;
    }

    stopSpeaking();
    setVoiceError(null);
    setInterimTranscript('');
    wakeArmedUntilRef.current = 0;

    const started = speechService.startListening({
      continuous: settingsRef.current.wakeWordEnabled,
      lang: settingsRef.current.speechLang,
      preferOffline:
        !isEffectiveOnline || settingsRef.current.offlineSpeechPreferred,
      onInterim: (transcript) => {
        setInterimTranscript(transcript);
      },
      onRms: (level) => {
        setAudioLevel(level);
      },
      onFinal: (transcript) => {
        setInterimTranscript('');
        const cleanTranscript = transcript.trim();
        if (!cleanTranscript) return;

        if (settingsRef.current.wakeWordEnabled) {
          const wakeMatch = cleanTranscript.match(
            /^(?:(?:hey|ok|okay|hi)\s+)?jarvis[\s,.:;-]+(.+)$/i
          );
          if (wakeMatch && wakeMatch[1]) {
            wakeArmedUntilRef.current = 0;
            void handleSendMessage(wakeMatch[1].trim(), true);
            return;
          }
          if (/^(?:(?:hey|ok|okay|hi)\s+)?jarvis[.!?]*$/i.test(cleanTranscript)) {
            wakeArmedUntilRef.current = Date.now() + 15_000;
            soundService.playMicEngage(settingsRef.current.soundEffects);
            return;
          }
          if (Date.now() <= wakeArmedUntilRef.current) {
            wakeArmedUntilRef.current = 0;
            void handleSendMessage(cleanTranscript, true);
            return;
          }
          // Even in wake mode, if the mic was stopped manually or this is a direct utterance, inform or ignore gracefully
          setVoiceError('Say "Hey Jarvis" before your command, or disable Wake Phrase Listener in Settings.');
          return;
        }

        stopVoiceSession(false);
        void handleSendMessage(cleanTranscript, true);
      },
      onError: (errMsg) => {
        setVoiceError(errMsg);
        setIsListening(false);
      },
      onEnd: () => {
        setIsListening(false);
        setInterimTranscript('');
      },
    });

    if (started) {
      setIsListening(true);
      soundService.playMicEngage(settingsRef.current.soundEffects);
    }
  }, [handleSendMessage, isEffectiveOnline, isListening, stopSpeaking, stopVoiceSession]);

  // Due-reminder monitor
  useEffect(() => {
    const checkDue = () => {
      const currentSettings = settingsRef.current;
      const nowMs = Date.now();
      const dueItem = reminders.find(
        (r) => !r.completed && !r.notified && new Date(r.dueAt).getTime() <= nowMs
      );
      if (!dueItem) return;

      setReminders((prev) =>
        prev.map((r) => (r.id === dueItem.id ? { ...r, notified: true } : r))
      );
      setDueAlert(dueItem);
      soundService.playReminderAlert(currentSettings.soundEffects);

      if (
        currentSettings.notificationsEnabled &&
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted'
      ) {
        new Notification('J.A.R.V.I.S. Reminder', {
          body: dueItem.title,
        });
      }

      if (currentSettings.autoSpeak) {
        speechService.speak(
          `${currentSettings.userName || 'Sir'}, scheduled reminder: ${dueItem.title}`,
          currentSettings
        );
      }
    };

    const timer = window.setInterval(checkDue, 15_000);
    return () => window.clearInterval(timer);
  }, [reminders]);

  // CRUD handlers
  const handleAddReminder = (
    title: string,
    dueAt: string,
    priority: ReminderPriority
  ) => {
    const newReminder: ReminderItem = {
      id: createId('rem'),
      title,
      dueAt,
      priority,
      completed: false,
      createdAt: new Date().toISOString(),
    };
    setReminders((prev) => [newReminder, ...prev]);
    void nativeBridge.scheduleReminderNotification(newReminder);
    soundService.playActionConfirmed(settings.soundEffects);
  };

  const handleToggleReminder = (id: string) => {
    const existing = reminders.find((r) => r.id === id);
    if (existing && !existing.completed) {
      void nativeBridge.cancelReminderNotification(id);
    } else if (existing && existing.completed) {
      void nativeBridge.scheduleReminderNotification({
        ...existing,
        completed: false,
      });
    }
    setReminders((prev) =>
      prev.map((r) => (r.id === id ? { ...r, completed: !r.completed } : r))
    );
    if (dueAlert?.id === id) setDueAlert(null);
  };

  const handleDeleteReminder = (id: string) => {
    void nativeBridge.cancelReminderNotification(id);
    setReminders((prev) => prev.filter((r) => r.id !== id));
    if (dueAlert?.id === id) setDueAlert(null);
  };

  const handleAddMemory = (
    category: MemoryCategory,
    key: string,
    value: string
  ) => {
    const { items, savedItem } = memoryService.saveMemory(key, value, {
      category,
      existing: memoriesRef.current,
    });
    memoriesRef.current = items;
    setMemories(items);
    if (savedItem.key === 'name' || savedItem.key === 'user_name') {
      setSettings((prev) => ({ ...prev, userName: savedItem.value }));
    }
    soundService.playActionConfirmed(settings.soundEffects);
  };

  const handleUpdateMemory = (
    key: string,
    value: string,
    category: MemoryCategory
  ) => {
    const { items, savedItem } = memoryService.updateMemory(key, value, {
      category,
      existing: memoriesRef.current,
    });
    memoriesRef.current = items;
    setMemories(items);
    if (savedItem.key === 'name' || savedItem.key === 'user_name') {
      setSettings((prev) => ({ ...prev, userName: savedItem.value }));
    }
    soundService.playActionConfirmed(settings.soundEffects);
  };

  const handleDeleteMemory = (id: string) => {
    const { items, removed } = memoryService.deleteMemory(
      id,
      memoriesRef.current
    );
    memoriesRef.current = items;
    setMemories(items);
    if (removed.some((m) => m.key === 'name' || m.key === 'user_name')) {
      setSettings((prev) => ({ ...prev, userName: 'Sir' }));
    }
  };

  const handleClearMemories = () => {
    const next = memoryService.clearMemory();
    memoriesRef.current = next;
    setMemories(next);
    setSettings((prev) => ({ ...prev, userName: 'Sir' }));
  };

  const handleRequestNotifications = async () => {
    if (nativeBridge.isNativePlatform()) {
      const granted = await nativeBridge.requestNativeNotificationPermission();
      setSettings((prev) => ({
        ...prev,
        notificationsEnabled: granted,
      }));
      return;
    }
    if (typeof Notification === 'undefined') return;
    const permission = await Notification.requestPermission();
    setSettings((prev) => ({
      ...prev,
      notificationsEnabled: permission === 'granted',
    }));
  };

  const handleExportBackup = async (): Promise<string> => {
    const payload = storageService.exportBackup();
    const filename = `jarvis-backup-${new Date().toISOString().slice(0, 10)}.json`;
    const serialized = JSON.stringify(payload, null, 2);

    if (nativeBridge.isNativeAndroid()) {
      const result = await nativeBridge.deviceControl.exportBackupJson({
        filename,
        content: serialized,
      });
      soundService.playActionConfirmed(settingsRef.current.soundEffects);
      if (result.savedToDownloads) {
        return `Backup saved to Downloads/${result.filename}`;
      }
      return `Backup prepared for sharing (${result.filename})`;
    }

    const blob = new Blob([serialized], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    soundService.playActionConfirmed(settingsRef.current.soundEffects);
    return `Downloaded ${filename}`;
  };

  const handleImportBackup = (payload: JarvisBackupPayload) => {
    storageService.importBackup(payload);
    setSettings(storageService.loadSettings());
    setMemories(storageService.loadMemories());
    setReminders(storageService.loadReminders());
    setMessages(storageService.loadMessages());
  };

  const handleClearAllData = () => {
    storageService.clearAll();
    setSettings(DEFAULT_SETTINGS);
    setMemories([]);
    setReminders([]);
    setMessages([]);
  };

  const activeRemindersCount = reminders.filter((r) => !r.completed).length;
  const completedRemindersCount = reminders.filter((r) => r.completed).length;

  const handleClearCompletedReminders = () => {
    setReminders((prev) => prev.filter((r) => !r.completed));
  };

  const statusText =
    reactorState === 'thinking'
      ? 'ANALYZING REQUEST'
      : reactorState === 'listening'
      ? 'LISTENING FOR COMMAND'
      : reactorState === 'speaking'
      ? 'JARVIS SPEAKING'
      : reactorState === 'error'
      ? 'SYSTEM ALERT'
      : reactorState === 'offline'
      ? 'OFFLINE LOCAL CORE'
      : 'JARVIS SYSTEM ONLINE';

  const renderSecondaryDesktopView = () => {
    if (activeView === 'chat') {
      return (
        <div className="w-full max-w-5xl mx-auto px-6 py-4 h-full min-h-[460px] animate-panel-reveal">
          <ChatConsole
            messages={messages}
            reactorState={reactorState}
            accentTheme={settings.accentTheme}
            autoSpeak={settings.autoSpeak}
            speechLang={settings.speechLang}
            speakingMessageId={speakingMessageId}
            interimTranscript={interimTranscript}
            voiceError={voiceError}
            pendingAttachments={pendingAttachments}
            onAddAttachments={(files) => void handleAddAttachments(files)}
            onRemoveAttachment={handleRemoveAttachment}
            onSendMessage={(txt) => void handleSendMessage(txt, false)}
            onRetryMessage={(prompt) => void handleSendMessage(prompt, false)}
            onToggleVoice={handleToggleVoice}
            onToggleMute={handleToggleMute}
            onSpeakMessage={speakMessage}
            onStopSpeaking={stopSpeaking}
            onClearChat={() => setMessages([])}
          />
        </div>
      );
    }

    if (activeView === 'network') {
      return (
        <NetworkSectionView
          isOnline={isEffectiveOnline}
          serverReachable={serverReachable}
          geminiConfigured={geminiConfigured}
          serverHealthError={serverHealthError}
          telemetry={telemetry}
          settings={settings}
          onToggleSimulateOffline={() =>
            setSettings((prev) => ({
              ...prev,
              simulateOffline: !prev.simulateOffline,
            }))
          }
          onProbeNow={() => {
            void handleTestServerConnection();
            void refreshSystemTelemetry();
          }}
        />
      );
    }

    if (activeView === 'security') {
      return (
        <SecuritySectionView
          settings={settings}
          memoriesCount={memories.length}
          onClearMemories={handleClearMemories}
          onOpenView={setActiveView}
        />
      );
    }

    if (
      activeView === 'database' ||
      activeView === 'memory' ||
      activeView === 'reminders'
    ) {
      return (
        <DatabaseSectionView
          memories={memories}
          reminders={reminders}
          accentTheme={settings.accentTheme}
          initialTab={activeView === 'reminders' ? 'reminders' : 'memories'}
          onAddMemory={handleAddMemory}
          onUpdateMemory={handleUpdateMemory}
          onDeleteMemory={handleDeleteMemory}
          onClearMemories={handleClearMemories}
          onAddReminder={handleAddReminder}
          onToggleReminder={handleToggleReminder}
          onDeleteReminder={handleDeleteReminder}
        />
      );
    }

    if (activeView === 'diagnostics') {
      return (
        <DiagnosticsSectionView
          telemetry={telemetry}
          voiceInventory={voiceInventory}
          spectrumBands={spectrumBands}
          speechSupported={speechService.isSynthesisSupported()}
          recognitionSupported={speechService.isRecognitionSupported()}
          onTestVoice={() => {
            speechService.unlockOnUserGesture();
            speechService.speak(
              `At your service, ${settings.userName || 'Sir'}. All diagnostics nominal.`,
              settings
            );
          }}
          onOpenVoiceSettings={() => setActiveView('voice')}
        />
      );
    }

    if (activeView === 'voice') {
      return (
        <div className="w-full max-w-4xl mx-auto px-6 py-5 animate-panel-reveal">
          <VoiceSettingsPanel
            settings={settings}
            inventory={voiceInventory}
            speechSupported={speechService.isSynthesisSupported()}
            recognitionSupported={speechService.isRecognitionSupported()}
            isSpeaking={speakingMessageId !== null}
            onUpdateSettings={(patch) =>
              setSettings((prev) => ({ ...prev, ...patch }))
            }
            onToggleMute={handleToggleMute}
            onStopSpeaking={stopSpeaking}
            onTestEnglishVoice={() => {
              speechService.unlockOnUserGesture();
              speechService.speak(
                `At your service, ${settings.userName || 'Sir'}. All systems running sharp and crisp—always ready, always one step ahead. What's the plan?`,
                settings,
                {
                  languageOverride: 'en-IN',
                  onStart: () => setSpeakingMessageId('test-en'),
                  onEnd: () => setSpeakingMessageId(null),
                  onError: (err) => {
                    setSpeakingMessageId(null);
                    setVoiceError(err);
                  },
                }
              );
            }}
            onTestHindiVoice={() => {
              speechService.unlockOnUserGesture();
              speechService.speak(
                `नमस्ते सर, मैं जार्विस हूँ। सभी सिस्टम बिल्कुल तैयार हैं—आप बताइए, आज क्या प्लान है?`,
                settings,
                {
                  languageOverride: 'hi-IN',
                  onStart: () => setSpeakingMessageId('test-hi'),
                  onEnd: () => setSpeakingMessageId(null),
                  onError: (err) => {
                    setSpeakingMessageId(null);
                    setVoiceError(err);
                  },
                }
              );
            }}
          />
        </div>
      );
    }

    return (
      <div className="w-full max-w-4xl mx-auto px-6 py-5 animate-panel-reveal">
        <SettingsPanel
          settings={settings}
          voices={voices}
          speechSupported={speechService.isSynthesisSupported()}
          recognitionSupported={speechService.isRecognitionSupported()}
          serverReachable={serverReachable}
          geminiConfigured={geminiConfigured}
          serverHealthError={serverHealthError}
          onTestServerConnection={handleTestServerConnection}
          onUpdateSettings={(patch) =>
            setSettings((prev) => ({ ...prev, ...patch }))
          }
          onOpenVoiceSettings={() => setActiveView('voice')}
          onTestVoice={() => {
            speechService.unlockOnUserGesture();
            speechService.speak(
              `At your service, ${settings.userName || 'Sir'}. Voice calibrated and ready—what's the plan?`,
              settings
            );
          }}
          onRequestNotifications={() => void handleRequestNotifications()}
          onExportBackup={handleExportBackup}
          onImportBackup={handleImportBackup}
          onClearAllData={handleClearAllData}
        />
      </div>
    );
  };

  return (
    <div className="relative min-h-dvh flex flex-col bg-black text-slate-100">
      {/* Live Animated Sci-Fi Stark OS Background */}
      <HudBackgroundField reactorState={reactorState} audioLevel={audioLevel} />

      <div className="relative z-10 min-h-dvh lg:h-dvh lg:overflow-hidden flex flex-col">
        <TopHudBar
          activeView={activeView}
          onSelectView={setActiveView}
          reactorState={reactorState}
          isOnline={isEffectiveOnline}
          onToggleVoice={handleToggleVoice}
          onStopSpeaking={stopSpeaking}
        />

        {/* Due Reminder Alert Banner */}
        {dueAlert ? (
          <div
            role="alert"
            className="px-4 lg:px-6 py-2 bg-cyan-950/85 backdrop-blur-md border-b border-cyan-400/50 flex items-center justify-between gap-4"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <BellRing className="w-4 h-4 text-cyan-300 shrink-0" />
              <p className="text-xs sm:text-sm text-cyan-100 truncate">
                Reminder due: <span className="font-semibold">{dueAlert.title}</span>
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleToggleReminder(dueAlert.id)}
                className="min-h-[34px] px-3 py-1 rounded-md text-xs font-semibold bg-cyan-400 text-slate-950 hover:bg-cyan-300 flex items-center gap-1 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Complete</span>
              </button>
              <button
                type="button"
                onClick={() => setDueAlert(null)}
                className="min-h-[34px] px-2.5 py-1 rounded-md text-xs text-cyan-200 hover:text-white cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        ) : null}

        {/* Main OS Content */}
        <main className="flex-1 w-full flex flex-col min-h-0">
          {/* DESKTOP VIEWPORT (>= 1024px) */}
          <div className="hidden lg:flex lg:flex-col flex-1 min-h-0">
            {activeView === 'hud' ? (
              <div className="flex-1 min-h-0 flex flex-col justify-between gap-3 p-3 xl:p-4 max-w-[1680px] w-full mx-auto">
                {/* 3-Column Tony Stark OS Workspace */}
                <div className="flex-1 min-h-0 grid grid-cols-[265px_minmax(0,1fr)_275px] xl:grid-cols-[295px_minmax(0,1fr)_305px] gap-3 xl:gap-5 items-stretch">
                  {/* LEFT COLUMN: Digital Clock + Launcher Sidebar + Wi-Fi/Network Monitor */}
                  <div className="min-h-0 flex flex-col justify-between gap-2.5 overflow-y-auto hud-scroll pr-0.5">
                    <div className="space-y-2.5">
                      <DigitalClockWidget />
                      <LeftLauncherSidebar
                        activeModule={activeSidebarModule}
                        onSelectModule={setActiveSidebarModule}
                        onSelectView={setActiveView}
                        onAskJarvis={(q) => void handleSendMessage(q, false)}
                        onExportBackup={handleExportBackup}
                        settings={settings}
                        onUpdateSettings={(patch) =>
                          setSettings((prev) => ({ ...prev, ...patch }))
                        }
                        audioState={audioState}
                        onToggleMusic={() => hudAudioPlayer.toggle()}
                        onNextTrack={() => hudAudioPlayer.next()}
                        onLoadAudioFiles={(files) => hudAudioPlayer.loadLocalFiles(files)}
                        memoriesCount={memories.length}
                        remindersCount={activeRemindersCount}
                        messagesCount={messages.length}
                        jarvisLocalKb={telemetry.jarvisLocalKb}
                      />
                    </div>
                    <WifiNetworkPanel
                      isOnline={isEffectiveOnline}
                      telemetry={telemetry}
                    />
                  </div>

                  {/* CENTER COLUMN: Central JARVIS AI Core + Holographic Speech/Response Panel */}
                  <div className="relative min-h-0 flex flex-col items-center justify-between py-1">
                    {/* Top Telemetry Line Above Core */}
                    <div
                      className={`px-4 py-1.5 rounded-lg bg-black/75 backdrop-blur-md border flex items-center gap-3 text-[11px] font-mono ${
                        reactorState === 'error'
                          ? 'border-rose-500/60 shadow-[0_0_16px_rgba(239,68,68,0.22)]'
                          : 'border-cyan-400/35'
                      }`}
                    >
                      <span
                        className={`flex items-center gap-1.5 font-semibold tracking-wider ${
                          reactorState === 'error'
                            ? 'text-rose-300'
                            : reactorState === 'offline'
                            ? 'text-slate-300'
                            : 'text-cyan-200'
                        }`}
                      >
                        {reactorState === 'error' ? (
                          <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
                        ) : reactorState === 'thinking' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : reactorState === 'listening' ? (
                          <Mic className="w-3.5 h-3.5 text-cyan-300" />
                        ) : reactorState === 'speaking' ? (
                          <Volume2 className="w-3.5 h-3.5 text-cyan-300" />
                        ) : (
                          <Radio className="w-3.5 h-3.5 text-cyan-300" />
                        )}
                        <span>{statusText}</span>
                      </span>
                      <span className="text-slate-600" aria-hidden="true">
                        ·
                      </span>
                      <span
                        className={`flex items-center gap-1 ${
                          isEffectiveOnline ? 'text-cyan-300' : 'text-amber-300'
                        }`}
                      >
                        {isEffectiveOnline ? (
                          <Wifi className="w-3 h-3" />
                        ) : (
                          <WifiOff className="w-3 h-3" />
                        )}
                        <span>
                          {isEffectiveOnline
                            ? geminiConfigured
                              ? 'AI Core Ready'
                              : 'Key Needed'
                            : 'Offline Local'}
                        </span>
                      </span>
                    </div>

                    {/* Central Circular AI Core */}
                    <div className="my-auto flex items-center justify-center">
                      <CentralJarvisCore
                        state={reactorState}
                        audioLevel={audioLevel}
                        spectrumBands={spectrumBands}
                        onToggleVoice={handleToggleVoice}
                        onStopSpeaking={stopSpeaking}
                      />
                    </div>

                    {/* Futuristic Transparent AI Response / Speech Transcript Readout */}
                    <div className="w-full max-w-2xl space-y-2">
                      {voiceError ? (
                        <div className="stark-panel stark-panel-alert stark-chamfer-sm px-4 py-2 text-xs animate-panel-reveal flex items-center justify-between gap-3 text-rose-200">
                          <span>{voiceError}</span>
                          <button
                            type="button"
                            onClick={dismissActiveError}
                            className="text-xs font-semibold underline shrink-0 cursor-pointer"
                          >
                            Dismiss
                          </button>
                        </div>
                      ) : null}

                      {interimTranscript || isThinking ? (
                        <div className="stark-panel stark-chamfer-sm px-4 py-2.5 text-xs sm:text-sm animate-panel-reveal">
                          {interimTranscript ? (
                            <p className="text-cyan-100 text-center">
                              “{interimTranscript}”
                            </p>
                          ) : (
                            <p className="text-cyan-200 text-center font-mono text-xs tracking-wider">
                              PROCESSING REQUEST...
                            </p>
                          )}
                        </div>
                      ) : latestMessage && showReplyOverlay ? (
                        <div className="stark-panel stark-chamfer-sm px-4 py-3 space-y-2 animate-panel-reveal">
                          <div className="flex items-center justify-between gap-3 text-[11px] font-mono">
                            <span className="text-cyan-300">
                              {latestMessage.role === 'user'
                                ? settings.userName || 'You'
                                : 'J.A.R.V.I.S. Response'}
                            </span>
                            <div className="flex items-center gap-3">
                              {latestMessage.role === 'assistant' &&
                              !latestMessage.error ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    speakingMessageId === latestMessage.id
                                      ? stopSpeaking()
                                      : speakMessage(latestMessage)
                                  }
                                  className="text-cyan-200 hover:text-white flex items-center gap-1 cursor-pointer"
                                >
                                  {speakingMessageId === latestMessage.id ? (
                                    <>
                                      <VolumeX className="w-3.5 h-3.5 text-cyan-300" />
                                      <span>Stop</span>
                                    </>
                                  ) : (
                                    <>
                                      <Volume2 className="w-3.5 h-3.5" />
                                      <span>Speak</span>
                                    </>
                                  )}
                                </button>
                              ) : null}
                              <button
                                type="button"
                                onClick={() => setActiveView('chat')}
                                className="text-cyan-300 hover:text-white flex items-center gap-1 cursor-pointer"
                              >
                                <MessageSquare className="w-3.5 h-3.5" />
                                <span>History ({messages.length})</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setShowReplyOverlay(false)}
                                aria-label="Collapse response readout"
                                className="text-slate-400 hover:text-white cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <p
                            className={`text-xs sm:text-sm leading-relaxed max-h-28 overflow-y-auto hud-scroll whitespace-pre-wrap ${
                              latestMessage.error ? 'text-rose-200' : 'text-slate-100'
                            }`}
                          >
                            {latestMessage.text}
                          </p>

                          {latestMessage.generatedImages &&
                          latestMessage.generatedImages.length > 0 ? (
                            <div className="flex flex-wrap gap-2 pt-1">
                              {latestMessage.generatedImages.map((img, idx) => (
                                <div
                                  key={`${latestMessage.id}-hud-img-${idx}`}
                                  className="rounded-lg overflow-hidden border border-cyan-400/35 bg-black/60 max-w-[220px]"
                                >
                                  <img
                                    src={img.dataUrl}
                                    alt={img.prompt}
                                    className="max-h-32 w-auto object-contain"
                                  />
                                  <div className="px-2 py-1 flex items-center justify-between gap-2 text-[10px] font-mono border-t border-slate-800">
                                    <span className="truncate text-slate-300">
                                      {img.prompt}
                                    </span>
                                    <a
                                      href={img.dataUrl}
                                      download={`jarvis-visual-${idx + 1}.png`}
                                      className="text-cyan-300 hover:text-white flex items-center gap-0.5 shrink-0"
                                    >
                                      <Download className="w-3 h-3" />
                                      <span>Save</span>
                                    </a>
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : null}

                          {latestMessage.sources && latestMessage.sources.length > 0 ? (
                            <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-cyan-500/15">
                              <span className="text-[10px] font-mono text-slate-400">
                                Sources:
                              </span>
                              {latestMessage.sources
                                .filter((s) => isSafeHttpUri(s.uri))
                                .slice(0, 4)
                                .map((src, idx) => (
                                  <a
                                    key={`${latestMessage.id}-hud-src-${idx}`}
                                    href={src.uri}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-1.5 py-0.5 rounded bg-black/50 border border-cyan-500/25 hover:border-cyan-400/60 text-[10px] font-mono text-cyan-200 hover:text-white inline-flex items-center gap-1 max-w-[170px]"
                                  >
                                    <span className="truncate">{src.title}</span>
                                    <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                                  </a>
                                ))}
                            </div>
                          ) : null}

                          {latestMessage.error && latestMessage.failedPrompt ? (
                            <div className="flex justify-end">
                              <button
                                type="button"
                                onClick={() =>
                                  void handleSendMessage(latestMessage.failedPrompt!, false)
                                }
                                className="min-h-[32px] px-3 py-1 rounded text-xs font-semibold bg-rose-500/25 border border-rose-400/60 text-rose-100 flex items-center gap-1 cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>Retry</span>
                              </button>
                            </div>
                          ) : null}
                        </div>
                      ) : latestMessage && !showReplyOverlay ? (
                        <div className="flex items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => setShowReplyOverlay(true)}
                            className="min-h-[34px] px-3 py-1 rounded-lg bg-black/80 border border-cyan-400/40 text-[11px] font-mono text-cyan-200 hover:text-white cursor-pointer"
                          >
                            Show Latest Reply
                          </button>
                          <button
                            type="button"
                            onClick={() => setActiveView('chat')}
                            className="min-h-[34px] px-3 py-1 rounded-lg bg-black/80 border border-slate-700 text-[11px] font-mono text-slate-300 hover:text-white cursor-pointer"
                          >
                            History ({messages.length})
                          </button>
                        </div>
                      ) : null}
                    </div>
                  </div>

                  {/* RIGHT COLUMN: Weather + Circular System Clock + RAM + Bin/Storage + Performance */}
                  <div className="min-h-0 overflow-y-auto hud-scroll pl-0.5">
                    <RightTelemetryStack
                      weather={weather}
                      telemetry={telemetry}
                      completedRemindersCount={completedRemindersCount}
                      onRequestWeatherLocation={() =>
                        void handleRequestWeatherLocation()
                      }
                      onSearchWeatherCity={(city) =>
                        void loadWeatherWithCity(city)
                      }
                      onClearCompletedReminders={handleClearCompletedReminders}
                    />
                  </div>
                </div>

                {/* Bottom Futuristic Control Panel */}
                <div className="shrink-0">
                  <StarkBottomDeck
                    reactorState={reactorState}
                    autoSpeak={settings.autoSpeak}
                    speechLang={settings.speechLang}
                    spectrumBands={spectrumBands}
                    audioLevel={audioLevel}
                    audioState={audioState}
                    pendingAttachments={pendingAttachments}
                    onAddAttachments={(files) => void handleAddAttachments(files)}
                    onRemoveAttachment={handleRemoveAttachment}
                    onSendMessage={(txt) => void handleSendMessage(txt, false)}
                    onToggleVoice={handleToggleVoice}
                    onToggleMute={handleToggleMute}
                    onStopSpeaking={stopSpeaking}
                    onToggleMusic={() => hudAudioPlayer.toggle()}
                    onPrevTrack={() => hudAudioPlayer.prev()}
                    onNextTrack={() => hudAudioPlayer.next()}
                    onOpenSettings={setActiveView}
                  />
                </div>
              </div>
            ) : (
              <div className="flex-1 min-h-0 overflow-y-auto hud-scroll">
                {renderSecondaryDesktopView()}
              </div>
            )}
          </div>

          {/* MOBILE & TABLET VIEWPORT (< 1024px) */}
          <div className="lg:hidden flex-1 flex flex-col pb-16">
            {activeView === 'hud' ? (
              <div className="flex flex-col gap-3 p-3">
                {/* Compact Upper Clock & Status */}
                <DigitalClockWidget compact />

                {/* Prominent Central AI Core */}
                <div className="py-1 flex flex-col items-center">
                  <CentralJarvisCore
                    state={reactorState}
                    audioLevel={audioLevel}
                    spectrumBands={spectrumBands}
                    onToggleVoice={handleToggleVoice}
                    onStopSpeaking={stopSpeaking}
                    compact
                  />
                </div>

                {/* Holographic Response / Transcript Panel */}
                <div
                  className={`stark-panel stark-chamfer-sm p-3 space-y-2 ${
                    reactorState === 'error' ? 'stark-panel-alert' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono border-b border-cyan-400/20 pb-1.5">
                    <span className="text-cyan-200 uppercase tracking-wider">
                      {interimTranscript
                        ? 'Listening'
                        : isThinking
                        ? 'Processing'
                        : statusText}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveView('database')}
                        className="min-h-[36px] px-2 text-slate-300 hover:text-cyan-200 cursor-pointer"
                      >
                        Database ({memories.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveView('chat')}
                        className="min-h-[36px] px-2 text-cyan-300 hover:text-white cursor-pointer"
                      >
                        History ({messages.length})
                      </button>
                    </div>
                  </div>

                  {voiceError ? (
                    <div className="flex items-center justify-between gap-2 text-xs text-rose-200 pb-1.5 border-b border-rose-500/30">
                      <span>{voiceError}</span>
                      <button
                        type="button"
                        onClick={dismissActiveError}
                        className="min-h-[32px] px-2 underline font-semibold shrink-0 cursor-pointer"
                      >
                        Dismiss
                      </button>
                    </div>
                  ) : null}

                  {interimTranscript ? (
                    <p className="text-xs sm:text-sm text-cyan-100">
                      “{interimTranscript}”
                    </p>
                  ) : isThinking ? (
                    <p className="text-xs font-mono text-cyan-200">
                      Analyzing request...
                    </p>
                  ) : !latestMessage ? (
                    <p className="text-xs text-slate-300">
                      Tap the JARVIS Core above to speak, or enter a command below.
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      <p
                        className={`text-xs sm:text-sm leading-relaxed max-h-36 overflow-y-auto hud-scroll whitespace-pre-wrap ${
                          latestMessage.error ? 'text-rose-200' : 'text-slate-100'
                        }`}
                      >
                        {latestMessage.text}
                      </p>

                      {latestMessage.generatedImages &&
                      latestMessage.generatedImages.length > 0 ? (
                        <div className="space-y-2 pt-1">
                          {latestMessage.generatedImages.map((img, idx) => (
                            <div
                              key={`${latestMessage.id}-mob-img-${idx}`}
                              className="rounded-lg overflow-hidden border border-cyan-400/35 bg-black/60"
                            >
                              <img
                                src={img.dataUrl}
                                alt={img.prompt}
                                className="w-full max-h-56 object-contain"
                              />
                              <div className="px-2 py-1 flex items-center justify-between gap-2 text-[10px] font-mono border-t border-slate-800">
                                <span className="truncate text-slate-300">
                                  {img.prompt}
                                </span>
                                <a
                                  href={img.dataUrl}
                                  download={`jarvis-visual-${idx + 1}.png`}
                                  className="text-cyan-300 hover:text-white flex items-center gap-0.5 shrink-0"
                                >
                                  <Download className="w-3 h-3" />
                                  <span>Save</span>
                                </a>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : null}

                      {latestMessage.sources && latestMessage.sources.length > 0 ? (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-cyan-500/15">
                          <span className="text-[10px] font-mono text-slate-400">
                            Sources:
                          </span>
                          {latestMessage.sources
                            .filter((s) => isSafeHttpUri(s.uri))
                            .slice(0, 4)
                            .map((src, idx) => (
                              <a
                                key={`${latestMessage.id}-mob-src-${idx}`}
                                href={src.uri}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-1.5 py-0.5 rounded bg-black/50 border border-cyan-500/25 hover:border-cyan-400/60 text-[10px] font-mono text-cyan-200 hover:text-white inline-flex items-center gap-1 max-w-[160px]"
                              >
                                <span className="truncate">{src.title}</span>
                                <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                              </a>
                            ))}
                        </div>
                      ) : null}

                      <div className="flex items-center justify-end gap-2">
                        {latestMessage.error && latestMessage.failedPrompt ? (
                          <button
                            type="button"
                            onClick={() =>
                              void handleSendMessage(latestMessage.failedPrompt!, false)
                            }
                            className="min-h-[36px] px-3 py-1 rounded text-xs font-semibold bg-rose-500/20 border border-rose-500/40 text-rose-100 flex items-center gap-1.5 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Retry</span>
                          </button>
                        ) : latestMessage.role === 'assistant' ? (
                          <button
                            type="button"
                            onClick={() =>
                              speakingMessageId === latestMessage.id
                                ? stopSpeaking()
                                : speakMessage(latestMessage)
                            }
                            className="min-h-[36px] px-2.5 py-1 rounded text-[11px] font-mono text-cyan-200 hover:text-white flex items-center gap-1 cursor-pointer"
                          >
                            {speakingMessageId === latestMessage.id ? (
                              <>
                                <VolumeX className="w-3.5 h-3.5" />
                                <span>Stop</span>
                              </>
                            ) : (
                              <>
                                <Volume2 className="w-3.5 h-3.5" />
                                <span>Speak</span>
                              </>
                            )}
                          </button>
                        ) : null}
                      </div>
                    </div>
                  )}
                </div>

                {/* Bottom Command & Audio Deck in Thumb Zone */}
                <StarkBottomDeck
                  reactorState={reactorState}
                  autoSpeak={settings.autoSpeak}
                  speechLang={settings.speechLang}
                  spectrumBands={spectrumBands}
                  audioLevel={audioLevel}
                  audioState={audioState}
                  pendingAttachments={pendingAttachments}
                  onAddAttachments={(files) => void handleAddAttachments(files)}
                  onRemoveAttachment={handleRemoveAttachment}
                  onSendMessage={(txt) => void handleSendMessage(txt, false)}
                  onToggleVoice={handleToggleVoice}
                  onToggleMute={handleToggleMute}
                  onStopSpeaking={stopSpeaking}
                  onToggleMusic={() => hudAudioPlayer.toggle()}
                  onPrevTrack={() => hudAudioPlayer.prev()}
                  onNextTrack={() => hudAudioPlayer.next()}
                  onOpenSettings={setActiveView}
                />

                {/* Compact Animated System Panels Below */}
                <RightTelemetryStack
                  weather={weather}
                  telemetry={telemetry}
                  completedRemindersCount={completedRemindersCount}
                  onRequestWeatherLocation={() =>
                    void handleRequestWeatherLocation()
                  }
                  onSearchWeatherCity={(city) => void loadWeatherWithCity(city)}
                  onClearCompletedReminders={handleClearCompletedReminders}
                  compact
                />

                <WifiNetworkPanel
                  isOnline={isEffectiveOnline}
                  telemetry={telemetry}
                  compact
                />

                <LeftLauncherSidebar
                  activeModule={activeSidebarModule}
                  onSelectModule={setActiveSidebarModule}
                  onSelectView={setActiveView}
                  onAskJarvis={(q) => void handleSendMessage(q, false)}
                  onExportBackup={handleExportBackup}
                  settings={settings}
                  onUpdateSettings={(patch) =>
                    setSettings((prev) => ({ ...prev, ...patch }))
                  }
                  audioState={audioState}
                  onToggleMusic={() => hudAudioPlayer.toggle()}
                  onNextTrack={() => hudAudioPlayer.next()}
                  onLoadAudioFiles={(files) => hudAudioPlayer.loadLocalFiles(files)}
                  memoriesCount={memories.length}
                  remindersCount={activeRemindersCount}
                  messagesCount={messages.length}
                  jarvisLocalKb={telemetry.jarvisLocalKb}
                  compact
                />
              </div>
            ) : activeView === 'chat' ? (
              <div className="px-3 py-3 h-[calc(100dvh-108px)] min-h-[280px]">
                <ChatConsole
                  messages={messages}
                  reactorState={reactorState}
                  accentTheme={settings.accentTheme}
                  autoSpeak={settings.autoSpeak}
                  speechLang={settings.speechLang}
                  speakingMessageId={speakingMessageId}
                  interimTranscript={interimTranscript}
                  voiceError={voiceError}
                  pendingAttachments={pendingAttachments}
                  onAddAttachments={(files) => void handleAddAttachments(files)}
                  onRemoveAttachment={handleRemoveAttachment}
                  onSendMessage={(txt) => void handleSendMessage(txt, false)}
                  onRetryMessage={(prompt) => void handleSendMessage(prompt, false)}
                  onToggleVoice={handleToggleVoice}
                  onToggleMute={handleToggleMute}
                  onSpeakMessage={speakMessage}
                  onStopSpeaking={stopSpeaking}
                  onClearChat={() => setMessages([])}
                />
              </div>
            ) : (
              renderSecondaryDesktopView()
            )}
          </div>
        </main>

        <MobileBottomNav
          activeView={activeView}
          activeReminderCount={activeRemindersCount}
          onSelectView={setActiveView}
        />
      </div>
    </div>
  );
}
