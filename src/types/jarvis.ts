export type ReactorState =
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'error'
  | 'offline';

export type AccentTheme = 'cyan' | 'amber';

export type ReminderPriority = 'normal' | 'high' | 'urgent';

export type MemoryCategory = 'Preferences' | 'People' | 'Schedule' | 'Facts';

export type WorkspaceView =
  | 'hud'
  | 'chat'
  | 'network'
  | 'security'
  | 'database'
  | 'settings'
  | 'diagnostics'
  | 'voice'
  | 'reminders'
  | 'memory';

export interface WeatherTelemetry {
  status: 'idle' | 'loading' | 'ready' | 'needs_location' | 'unavailable';
  locationName?: string;
  temperatureC?: number;
  feelsLikeC?: number;
  humidity?: number | null;
  windKmh?: number | null;
  weatherCode?: number;
  condition?: string;
  isDay?: boolean;
  precipitationProbability?: number | null;
  rainMm?: number | null;
  dailyMaxC?: number | null;
  dailyMinC?: number | null;
  rainForecastSummary?: string;
  alerts?: string[];
  updatedAt?: string;
  error?: string;
}

export interface RealSystemTelemetry {
  hardwareConcurrency: number | null;
  deviceMemoryGb: number | null;
  jsHeapUsedMb: number | null;
  jsHeapLimitMb: number | null;
  storageUsedMb: number | null;
  storageQuotaMb: number | null;
  jarvisLocalKb: number;
  fps: number | null;
  frameTimeMs: number | null;
  batteryLevel: number | null;
  batteryCharging: boolean | null;
  batterySupported: boolean;
  connectionType: string | null;
  effectiveType: string | null;
  downlinkMbps: number | null;
  rttMs: number | null;
  serverLatencyMs: number | null;
  latencyHistory: number[];
  hostTotalMemMb: number | null;
  hostUsedMemMb: number | null;
  hostCpuCount: number | null;
  hostLoad1m: number | null;
  hostUptimeSec: number | null;
}

export type SpeechLanguage = 'en-IN' | 'en-US' | 'hi-IN';

export type NeuralMalePersona = 'Fenrir' | 'Puck' | 'Charon';

export type HindiNeuralMalePersona =
  | 'en-in-podcaster-7'
  | 'hi-in-csagent-11'
  | 'hi-in-advisor-11';

export interface ReminderItem {
  id: string;
  title: string;
  dueAt: string;
  priority: ReminderPriority;
  completed: boolean;
  notified?: boolean;
  createdAt: string;
}

export interface MemoryItem {
  id: string;
  key: string;
  value: string;
  category: MemoryCategory;
  fact: string;
  createdAt: string;
  updatedAt: string;
}

export interface AndroidContactMatch {
  name: string;
  phoneNumber: string;
}

export interface AndroidDeviceContext {
  installedApps: string[];
  contactsPermissionGranted: boolean;
  callPermissionGranted: boolean;
  smsPermissionGranted: boolean;
  cameraPermissionGranted: boolean;
  matchedContacts: AndroidContactMatch[];
}

export interface GroundedSource {
  title: string;
  uri: string;
}

export interface ChatAttachment {
  id: string;
  name: string;
  mimeType: string;
  dataBase64: string;
  sizeBytes: number;
  previewUrl?: string;
}

export interface GeneratedMedia {
  dataUrl: string;
  mimeType: string;
  prompt: string;
}

export interface JarvisAction {
  type:
    | 'create_reminder'
    | 'complete_reminder'
    | 'save_memory'
    | 'update_memory'
    | 'delete_memory'
    | 'clear_memory'
    | 'update_setting'
    | 'launch_app'
    | 'initiate_call'
    | 'send_sms'
    | 'device_control'
    | 'whatsapp_action'
    | 'youtube_action'
    | 'media_control'
    | 'request_permission'
    | 'generate_image'
    | 'check_weather';
  payload: Record<string, string | boolean | number>;
  summary: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  viaVoice?: boolean;
  offlineGenerated?: boolean;
  actions?: JarvisAction[];
  attachments?: Array<{
    id: string;
    name: string;
    mimeType: string;
    sizeBytes: number;
    previewUrl?: string;
  }>;
  generatedImages?: GeneratedMedia[];
  sources?: GroundedSource[];
  error?: boolean;
  failedPrompt?: string;
}

export interface JarvisSettings {
  userName: string;
  accentTheme: AccentTheme;
  autoSpeak: boolean;
  neuralVoiceEnabled: boolean;
  neuralVoicePersona: NeuralMalePersona;
  hindiVoicePersona: HindiNeuralMalePersona;
  voiceURI: string;
  englishVoiceURI: string;
  hindiVoiceURI: string;
  preferMaleVoice: boolean;
  speechLang: SpeechLanguage;
  speechRate: number;
  speechPitch: number;
  speechVolume: number;
  wakeWordEnabled: boolean;
  soundEffects: boolean;
  simulateOffline: boolean;
  notificationsEnabled: boolean;
  backendUrl: string;
  offlineSpeechPreferred: boolean;
}

export interface JarvisBackupPayload {
  version: number;
  exportedAt: string;
  settings: JarvisSettings;
  memories: MemoryItem[];
  reminders: ReminderItem[];
  messages: ChatMessage[];
}
