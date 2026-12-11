import type {
  ChatMessage,
  JarvisBackupPayload,
  JarvisSettings,
  MemoryItem,
  ReminderItem,
} from '../types/jarvis';

const KEYS = {
  SETTINGS: 'jarvis_settings_v1',
  MEMORIES: 'jarvis_memories_v1',
  REMINDERS: 'jarvis_reminders_v1',
  MESSAGES: 'jarvis_messages_v1',
} as const;

export const DEFAULT_SETTINGS: JarvisSettings = {
  userName: 'Sir',
  accentTheme: 'cyan',
  autoSpeak: true,
  neuralVoiceEnabled: true,
  neuralVoicePersona: 'Fenrir',
  hindiVoicePersona: 'en-in-podcaster-7',
  voiceURI: '',
  englishVoiceURI: '',
  hindiVoiceURI: '',
  preferMaleVoice: true,
  speechLang: 'en-IN',
  speechRate: 1.02,
  speechPitch: 0.90,
  speechVolume: 1.0,
  wakeWordEnabled: false,
  soundEffects: true,
  simulateOffline: false,
  notificationsEnabled: false,
  backendUrl: '',
  offlineSpeechPreferred: false,
};

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors in restricted storage environments
  }
}

export const storageService = {
  loadSettings(): JarvisSettings {
    const merged = { ...DEFAULT_SETTINGS, ...safeRead<Partial<JarvisSettings>>(KEYS.SETTINGS, {}) };
    merged.preferMaleVoice = true;
    const femaleUriRx =
      /(female|woman|girl|lady|हिन्दी|google\s+hindi|google\s+us\s+english|google\s+english\s*\(india\)|samantha|victoria|karen|neerja|swara|kalpana|heera|lekha|veena|aditi|aria|jenny|ananya|priya|shruti|meera|divya|tara|nisha|en-in-x-en[abc]|hi-in-x-hi[abc]|en-gb-x-gb[abc]|en-gb-x-rja|en-us-x-sfg|en-us-x-io[bg]|en-us-x-tp[cf])/i;
    if (femaleUriRx.test(merged.voiceURI || '')) merged.voiceURI = '';
    if (femaleUriRx.test(merged.englishVoiceURI || '')) merged.englishVoiceURI = '';
    if (femaleUriRx.test(merged.hindiVoiceURI || '')) merged.hindiVoiceURI = '';

    const legacyMap: Record<string, JarvisSettings['hindiVoicePersona']> = {
      'hi-in-concierge-5': 'en-in-podcaster-7',
      'hi-in-commercial-9': 'hi-in-csagent-11',
      'hi-in-techagent-12': 'hi-in-advisor-11',
    };
    const rawHi = merged.hindiVoicePersona as string;
    if (rawHi && legacyMap[rawHi]) {
      merged.hindiVoicePersona = legacyMap[rawHi];
    }
    return merged;
  },
  saveSettings(settings: JarvisSettings): void {
    safeWrite(KEYS.SETTINGS, settings);
  },

  loadMemories(): MemoryItem[] {
    const raw = safeRead<Array<Partial<MemoryItem>>>(KEYS.MEMORIES, []);
    return raw
      .filter((item) => Boolean(item && (item.fact || item.value)))
      .map((item, idx) => {
        const fact = String(item.fact || item.value || '').trim();
        const colonIdx = fact.indexOf(':');
        const derivedKey =
          colonIdx > 0 && colonIdx < 32
            ? fact.slice(0, colonIdx).trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')
            : `memory_${idx + 1}`;
        const derivedVal =
          colonIdx > 0 && colonIdx < 32 ? fact.slice(colonIdx + 1).trim() : fact;

        return {
          id: String(item.id || `mem_${Date.now()}_${idx}`),
          key: String(item.key || derivedKey || `memory_${idx + 1}`),
          value: String(item.value || derivedVal),
          category:
            item.category === 'Preferences' ||
            item.category === 'People' ||
            item.category === 'Schedule' ||
            item.category === 'Facts'
              ? item.category
              : 'Facts',
          fact,
          createdAt: String(item.createdAt || new Date().toISOString()),
          updatedAt: String(item.updatedAt || item.createdAt || new Date().toISOString()),
        };
      });
  },
  saveMemories(memories: MemoryItem[]): void {
    safeWrite(KEYS.MEMORIES, memories);
  },

  loadReminders(): ReminderItem[] {
    return safeRead<ReminderItem[]>(KEYS.REMINDERS, []);
  },
  saveReminders(reminders: ReminderItem[]): void {
    safeWrite(KEYS.REMINDERS, reminders);
  },

  loadMessages(): ChatMessage[] {
    return safeRead<ChatMessage[]>(KEYS.MESSAGES, []);
  },
  saveMessages(messages: ChatMessage[]): void {
    const lean = messages.slice(-80).map((msg) => ({
      ...msg,
      generatedImages: undefined,
      attachments: msg.attachments?.map((att) => ({
        id: att.id,
        name: att.name,
        mimeType: att.mimeType,
        sizeBytes: att.sizeBytes,
      })),
    }));
    safeWrite(KEYS.MESSAGES, lean);
  },

  exportBackup(): JarvisBackupPayload {
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      settings: this.loadSettings(),
      memories: this.loadMemories(),
      reminders: this.loadReminders(),
      messages: this.loadMessages(),
    };
  },

  importBackup(payload: JarvisBackupPayload): void {
    if (payload.settings) {
      this.saveSettings({ ...DEFAULT_SETTINGS, ...payload.settings });
    }
    if (Array.isArray(payload.memories)) {
      this.saveMemories(payload.memories);
    }
    if (Array.isArray(payload.reminders)) {
      this.saveReminders(payload.reminders);
    }
    if (Array.isArray(payload.messages)) {
      this.saveMessages(payload.messages);
    }
  },

  clearAll(): void {
    try {
      localStorage.removeItem(KEYS.SETTINGS);
      localStorage.removeItem(KEYS.MEMORIES);
      localStorage.removeItem(KEYS.REMINDERS);
      localStorage.removeItem(KEYS.MESSAGES);
    } catch {
      // Ignore
    }
  },
};
