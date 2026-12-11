import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { ReminderItem } from '../types/jarvis';

export interface NativeDeviceCapabilities {
  platform: string;
  manufacturer: string;
  model: string;
  sdkInt: number;
  hasFlashlight: boolean;
  hasTelephony: boolean;
  torchEnabled: boolean;
  callPermission: string;
  smsPermission: string;
  cameraPermission: string;
  contactsPermission: string;
  locationPermission?: string;
}

export interface NativeVoiceDescriptor {
  name: string;
  lang: string;
  gender: 'male' | 'unknown';
  localService: boolean;
  quality: number;
}

export interface NativeVoicesResult {
  ttsReady: boolean;
  voices: NativeVoiceDescriptor[];
  hasMaleEnglish: boolean;
  hasMaleHindi: boolean;
}

export interface JarvisDeviceControlBridge {
  openApp(options: {
    appName: string;
    packageName?: string;
  }): Promise<{ launched: boolean; appName: string; packageName?: string; reason?: string }>;
  makeCall(options: {
    phoneNumber: string;
    direct?: boolean;
  }): Promise<{ status: string; phoneNumber: string; permissionFallback?: boolean }>;
  sendMessage(options: {
    phoneNumber?: string;
    message?: string;
    direct?: boolean;
  }): Promise<{ status: string; phoneNumber?: string; permissionFallback?: boolean }>;
  toggleFlashlight(options?: {
    enabled?: boolean;
  }): Promise<{ supported: boolean; enabled: boolean; reason?: string }>;
  adjustVolume(options: {
    direction: 'up' | 'down' | 'mute' | 'unmute' | 'max';
    stream?: 'media' | 'ring' | 'alarm' | 'notification';
  }): Promise<{ stream: string; current: number; max: number }>;
  openSystemSettings(options: {
    section: string;
  }): Promise<{ opened: boolean; section: string }>;
  getInstalledApps(): Promise<{
    apps: Array<{ label: string; packageName: string }>;
    count: number;
  }>;
  lookupContact(options: {
    query: string;
    requestPermission?: boolean;
  }): Promise<{
    permissionGranted: boolean;
    permissionNeeded?: string;
    matches: Array<{ name: string; phoneNumber: string }>;
  }>;
  whatsappAction(options: {
    mode?: 'open' | 'open_chats' | 'send_message';
    phoneNumber?: string;
    message?: string;
  }): Promise<{
    executed: boolean;
    installed: boolean;
    mode?: string;
    manualConfirmRequired?: boolean;
    packageName?: string;
    reason?: string;
  }>;
  youtubeAction(options: {
    mode?: 'open' | 'search' | 'shorts';
    query?: string;
  }): Promise<{
    executed: boolean;
    installed: boolean;
    mode?: string;
    query?: string;
    reason?: string;
  }>;
  mediaControl(options: {
    action: 'play' | 'pause' | 'resume' | 'toggle' | 'next' | 'previous' | 'stop' | 'play_query' | 'open';
    app?: 'any' | 'spotify';
    query?: string;
  }): Promise<{
    executed: boolean;
    installed?: boolean;
    action?: string;
    query?: string;
    reason?: string;
  }>;
  requestAndroidPermission(options: {
    permission: 'call' | 'sms' | 'camera' | 'contacts' | 'location';
  }): Promise<{
    permission: string;
    granted: boolean;
  }>;
  getLocationStatus(): Promise<{
    permissionState: string;
    servicesEnabled: boolean;
  }>;
  getDeviceLocation(options?: {
    requestPermission?: boolean;
  }): Promise<{
    status: 'granted' | 'denied' | 'unavailable' | 'timeout';
    permissionState?: string;
    lat?: number;
    lon?: number;
    accuracy?: number;
    reason?: string;
  }>;
  getDeviceCapabilities(): Promise<NativeDeviceCapabilities>;
}

export interface JarvisSpeechBridge {
  isOfflineRecognitionAvailable(): Promise<{
    recognitionAvailable: boolean;
    onDeviceAvailable: boolean;
    microphonePermission: string;
    ttsReady: boolean;
  }>;
  startListening(options: {
    language?: string;
    preferOffline?: boolean;
  }): Promise<{ listening: boolean; language: string; preferOffline: boolean }>;
  stopListening(): Promise<{ stopped: boolean }>;
  getNativeVoices(): Promise<NativeVoicesResult>;
  speak(options: {
    text: string;
    voiceName?: string;
    language?: string;
    preferMale?: boolean;
    rate?: number;
    pitch?: number;
    volume?: number;
    utteranceId?: string;
  }): Promise<{ spoken: boolean; utteranceId?: string; voiceName?: string }>;
  stopSpeaking(): Promise<{ stopped: boolean }>;
  openTtsSettings(): Promise<{ opened: boolean }>;
  addListener(
    eventName: 'onSpeechInterim' | 'onSpeechResult',
    listenerFunc: (data: { transcript: string }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'onSpeechRms',
    listenerFunc: (data: { level: number }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'onSpeechError',
    listenerFunc: (data: { code?: number; message: string }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'onSpeechEnd',
    listenerFunc: () => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'onTtsStart' | 'onTtsDone',
    listenerFunc: (data: { utteranceId: string }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'onTtsError',
    listenerFunc: (data: { utteranceId: string; message: string }) => void
  ): Promise<PluginListenerHandle>;
}

export interface JarvisMemoryBridge {
  saveMemory(options: {
    key: string;
    value: string;
    category?: string;
    fact?: string;
  }): Promise<{ saved: boolean; key: string; value: string }>;
  getMemory(options: {
    key: string;
  }): Promise<{ found: boolean; key: string; value: string }>;
  updateMemory(options: {
    key: string;
    value: string;
    category?: string;
    fact?: string;
  }): Promise<{ saved: boolean; key: string; value: string }>;
  deleteMemory(options: {
    key: string;
  }): Promise<{ deleted: boolean; key: string }>;
  clearMemory(): Promise<{ cleared: boolean }>;
  getAllMemories(): Promise<{
    memoriesMap: Record<string, string>;
    items: Array<{
      id: string;
      key: string;
      value: string;
      category: string;
      fact: string;
      createdAt: string;
      updatedAt: string;
    }>;
    count: number;
  }>;
  syncMemories(options: {
    items: Array<{
      id: string;
      key: string;
      value: string;
      category: string;
      fact: string;
      createdAt: string;
      updatedAt: string;
    }>;
  }): Promise<{ synced: boolean; count: number }>;
}

const JarvisDeviceControl = registerPlugin<JarvisDeviceControlBridge>(
  'JarvisDeviceControl'
);
const JarvisSpeech = registerPlugin<JarvisSpeechBridge>('JarvisSpeech');
const JarvisMemory = registerPlugin<JarvisMemoryBridge>('JarvisMemory');

const REMINDER_CHANNEL_ID = 'jarvis-reminders';
let channelInitialized = false;

function hashReminderId(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) | 0;
  }
  return (Math.abs(hash) % 2_000_000_000) + 1;
}

export const nativeBridge = {
  isNativeAndroid(): boolean {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  },

  isNativePlatform(): boolean {
    return Capacitor.isNativePlatform();
  },

  deviceControl: JarvisDeviceControl,
  speech: JarvisSpeech,
  memory: JarvisMemory,

  async getDeviceCapabilities(): Promise<NativeDeviceCapabilities | null> {
    if (!this.isNativeAndroid()) return null;
    try {
      return await JarvisDeviceControl.getDeviceCapabilities();
    } catch {
      return null;
    }
  },

  async ensureReminderChannel(): Promise<void> {
    if (!this.isNativeAndroid() || channelInitialized) return;
    try {
      await LocalNotifications.createChannel({
        id: REMINDER_CHANNEL_ID,
        name: 'J.A.R.V.I.S. Reminders',
        description: 'Scheduled assistant reminders and priority alerts',
        importance: 5,
        visibility: 1,
        vibration: true,
      });
      channelInitialized = true;
    } catch {
      // Ignore channel setup issues on unsupported runtimes
    }
  },

  async requestNativeNotificationPermission(): Promise<boolean> {
    if (!this.isNativePlatform()) return false;
    try {
      const current = await LocalNotifications.checkPermissions();
      if (current.display === 'granted') {
        await this.ensureReminderChannel();
        return true;
      }
      const next = await LocalNotifications.requestPermissions();
      if (next.display === 'granted') {
        await this.ensureReminderChannel();
        return true;
      }
      return false;
    } catch {
      return false;
    }
  },

  async scheduleReminderNotification(reminder: ReminderItem): Promise<void> {
    if (!this.isNativePlatform() || reminder.completed) return;
    const dueTime = new Date(reminder.dueAt).getTime();
    if (Number.isNaN(dueTime) || dueTime <= Date.now() + 2000) return;

    try {
      const perm = await LocalNotifications.checkPermissions();
      if (perm.display !== 'granted') return;

      await this.ensureReminderChannel();
      const numericId = hashReminderId(reminder.id);
      await LocalNotifications.schedule({
        notifications: [
          {
            id: numericId,
            title: 'J.A.R.V.I.S. Reminder',
            body: reminder.title,
            channelId: REMINDER_CHANNEL_ID,
            schedule: {
              at: new Date(dueTime),
              allowWhileIdle: true,
            },
            extra: {
              reminderId: reminder.id,
              priority: reminder.priority,
            },
          },
        ],
      });
    } catch {
      // Ignore scheduling failures cleanly
    }
  },

  async cancelReminderNotification(reminderId: string): Promise<void> {
    if (!this.isNativePlatform()) return;
    try {
      await LocalNotifications.cancel({
        notifications: [{ id: hashReminderId(reminderId) }],
      });
    } catch {
      // Ignore
    }
  },
};
