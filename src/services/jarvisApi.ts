import type {
  AndroidDeviceContext,
  ChatAttachment,
  ChatMessage,
  GeneratedMedia,
  GroundedSource,
  JarvisAction,
  MemoryItem,
  ReminderItem,
} from '../types/jarvis';
import { isSensitiveMemory } from './memoryService';
import { nativeBridge } from './nativeBridge';

export interface JarvisChatResponse {
  reply: string;
  actions: JarvisAction[];
  generatedImages?: GeneratedMedia[];
  sources?: GroundedSource[];
  offlineGenerated?: boolean;
}

const DEFAULT_NATIVE_API_BASE =
  import.meta.env?.VITE_JARVIS_API_URL ||
  'https://ais-pre-lzn4i3x5zjjl77m42swbqm-970521393328.asia-northeast1.run.app';

export function resolveApiBaseUrl(configuredBackendUrl?: string): string {
  let trimmed = (configuredBackendUrl || '').trim().replace(/\/+$/, '');
  if (trimmed && !/^https?:\/\//i.test(trimmed)) {
    trimmed = trimmed.startsWith('localhost') || /^\d+\.\d+\.\d+\.\d+/.test(trimmed)
      ? `http://${trimmed}`
      : `https://${trimmed}`;
  }
  if (trimmed) return trimmed;
  if (nativeBridge.isNativePlatform()) {
    return DEFAULT_NATIVE_API_BASE.replace(/\/+$/, '');
  }
  return '';
}

export async function checkServerHealth(configuredBackendUrl?: string): Promise<{
  reachable: boolean;
  geminiConfigured: boolean;
  url: string;
  statusCode?: number;
  error?: string;
}> {
  const base = resolveApiBaseUrl(configuredBackendUrl);
  const target = `${base}/api/health`;
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 7000);
    const res = await fetch(target, { signal: controller.signal });
    window.clearTimeout(timer);
    if (!res.ok) {
      return {
        reachable: false,
        geminiConfigured: false,
        url: base || 'same-origin',
        statusCode: res.status,
        error:
          res.status === 404 || res.status === 401 || res.status === 403
            ? `Server returned HTTP ${res.status}. Publish the app and paste your live URL in Settings.`
            : `Server returned HTTP ${res.status}.`,
      };
    }
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return {
        reachable: false,
        geminiConfigured: false,
        url: base || 'same-origin',
        statusCode: res.status,
        error: 'Endpoint returned HTML instead of JSON API (likely gated preview/login page).',
      };
    }
    const data = (await res.json()) as { geminiConfigured?: boolean };
    return {
      reachable: true,
      geminiConfigured: Boolean(data.geminiConfigured),
      url: base || 'same-origin',
      statusCode: res.status,
    };
  } catch (err) {
    return {
      reachable: false,
      geminiConfigured: false,
      url: base || 'same-origin',
      error:
        err instanceof Error && err.name === 'AbortError'
          ? 'Connection timed out after 7 seconds.'
          : 'Unable to reach backend server URL.',
    };
  }
}

export async function sendJarvisChat(params: {
  message: string;
  history: ChatMessage[];
  memories: MemoryItem[];
  reminders: ReminderItem[];
  userName: string;
  backendUrl?: string;
  androidContext?: AndroidDeviceContext;
  attachments?: ChatAttachment[];
  weatherContext?: { lat?: number; lon?: number; city?: string };
}): Promise<JarvisChatResponse> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 75_000);

  try {
    const cleanHistory = params.history
      .filter((m) => !m.error && m.text.trim().length > 0)
      .slice(-12)
      .map((m) => ({
        role: m.role,
        text: m.text,
      }));

    const base = resolveApiBaseUrl(params.backendUrl);
    const res = await fetch(`${base}/api/jarvis/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        message: params.message,
        history: cleanHistory,
        memories: params.memories.map((m) => ({
          id: m.id,
          key: m.key,
          value: m.value,
          category: m.category,
          fact: m.fact,
        })),
        reminders: params.reminders.map((r) => ({
          id: r.id,
          title: r.title,
          dueAt: r.dueAt,
          priority: r.priority,
          completed: r.completed,
        })),
        userName: params.userName,
        currentTimeIso: new Date().toISOString(),
        platform: nativeBridge.isNativeAndroid() ? 'android' : 'web',
        ...(params.androidContext ? { androidContext: params.androidContext } : {}),
        ...(params.attachments && params.attachments.length > 0
          ? {
              attachments: params.attachments.map((att) => ({
                id: att.id,
                name: att.name,
                mimeType: att.mimeType,
                dataBase64: att.dataBase64,
                sizeBytes: att.sizeBytes,
              })),
            }
          : {}),
        ...(params.weatherContext ? { weatherContext: params.weatherContext } : {}),
      }),
    });

    const rawText = await res.text();
    let data: {
      reply?: string;
      actions?: JarvisAction[];
      generatedImages?: GeneratedMedia[];
      sources?: GroundedSource[];
      error?: string;
    } = {};

    try {
      data = rawText ? (JSON.parse(rawText) as typeof data) : {};
    } catch {
      if (!res.ok) {
        throw new Error(`Server returned status ${res.status}. Please retry.`);
      }
      throw new Error('Received an unexpected non-JSON response from server.');
    }

    if (!res.ok) {
      throw new Error(data.error || `Server returned status ${res.status}`);
    }

    return {
      reply: data.reply || 'No response received.',
      actions: Array.isArray(data.actions) ? data.actions : [],
      ...(Array.isArray(data.generatedImages) && data.generatedImages.length > 0
        ? { generatedImages: data.generatedImages }
        : {}),
      ...(Array.isArray(data.sources) && data.sources.length > 0
        ? { sources: data.sources }
        : {}),
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Request timed out after 75 seconds. Please try again.');
    }
    throw err;
  } finally {
    window.clearTimeout(timeout);
  }
}

export class NeuralTtsQuotaError extends Error {
  retryAfterSeconds: number;
  constructor(message: string, retryAfterSeconds = 180) {
    super(message);
    this.name = 'NeuralTtsQuotaError';
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export async function synthesizeJarvisSpeech(params: {
  text: string;
  voicePersona?: string;
  hindiVoicePersona?: string;
  language?: string;
  backendUrl?: string;
  signal?: AbortSignal;
}): Promise<{
  audioBase64: string;
  mimeType: string;
  voiceName: string;
  model: string;
}> {
  const apiBase = resolveApiBaseUrl(params.backendUrl);
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 30_000);

  const forwardAbort = () => controller.abort();
  params.signal?.addEventListener('abort', forwardAbort, { once: true });

  try {
    const res = await fetch(`${apiBase}/api/jarvis/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        text: params.text,
        voicePersona: params.voicePersona || 'Fenrir',
        hindiVoicePersona: params.hindiVoicePersona || 'en-in-podcaster-7',
        language: params.language || 'en-IN',
      }),
    });

    if (!res.ok) {
      let errBody: { error?: string; retryAfterSeconds?: number } = {};
      try {
        errBody = (await res.json()) as typeof errBody;
      } catch {
        // Ignore parse error
      }
      if (res.status === 429) {
        throw new NeuralTtsQuotaError(
          errBody.error || 'Gemini TTS quota exceeded.',
          errBody.retryAfterSeconds || 180
        );
      }
      throw new Error(errBody.error || `Neural TTS returned status ${res.status}`);
    }

    const data = (await res.json()) as {
      audioBase64?: string;
      mimeType?: string;
      voiceName?: string;
      model?: string;
    };

    if (!data.audioBase64) {
      throw new Error('Neural TTS returned empty audio');
    }

    return {
      audioBase64: data.audioBase64,
      mimeType: data.mimeType || 'audio/wav',
      voiceName: data.voiceName || 'Fenrir',
      model: data.model || 'gemini-3.8-flash-lite-tts',
    };
  } finally {
    window.clearTimeout(timeout);
    params.signal?.removeEventListener('abort', forwardAbort);
  }
}

export function processOfflineCommand(params: {
  message: string;
  memories: MemoryItem[];
  reminders: ReminderItem[];
  userName: string;
  attachmentsCount?: number;
}): JarvisChatResponse {
  const raw = params.message.trim();
  const lower = raw.toLowerCase();
  const name = params.userName || 'Sir';
  const isAndroid = nativeBridge.isNativeAndroid();

  if (params.attachmentsCount && params.attachmentsCount > 0) {
    return {
      reply: `Cloud multimodal analysis for images, PDFs, and documents requires an active online connection to your J.A.R.V.I.S. server, ${name}.`,
      actions: [],
      offlineGenerated: true,
    };
  }

  if (
    /\b(generate|create|draw|make|design)\s+(?:an?\s+)?(?:image|picture|photo|art|illustration|wallpaper|logo)\b/i.test(
      lower
    )
  ) {
    return {
      reply: `AI image generation requires an active online connection to the J.A.R.V.I.S. Gemini server, ${name}.`,
      actions: [],
      offlineGenerated: true,
    };
  }

  // Offline Native Device Controls (works directly in Stage 2 Android APK without internet)
  const flashOnMatch = /\b(?:turn\s+on|enable|activate)\s+(?:the\s+)?(?:flashlight|torch)\b|\b(?:flashlight|torch)\s+on\b/.test(
    lower
  );
  const flashOffMatch = /\b(?:turn\s+off|disable|deactivate)\s+(?:the\s+)?(?:flashlight|torch)\b|\b(?:flashlight|torch)\s+off\b/.test(
    lower
  );
  if (flashOnMatch || flashOffMatch) {
    const enabled = flashOnMatch;
    return {
      reply: isAndroid
        ? `On it, ${name}. Flashlight ${enabled ? 'on' : 'off'}.`
        : `Offline mode on Web can't toggle hardware flashlight, ${name}—that runs natively inside the Android APK.`,
      actions: isAndroid
        ? [
            {
              type: 'device_control',
              payload: { controlType: 'flashlight', value: enabled ? 'on' : 'off' },
              summary: `Flashlight ${enabled ? 'enabled' : 'disabled'}`,
            },
          ]
        : [],
      offlineGenerated: true,
    };
  }

  const volMatch = lower.match(/\bvolume\s+(up|down|mute|unmute|max)\b|\b(mute|unmute)\s+(?:volume|audio|media)\b/);
  if (volMatch) {
    const dir = (volMatch[1] || volMatch[2] || 'up').toLowerCase();
    return {
      reply: isAndroid
        ? `Done, ${name}. Volume set to ${dir}.`
        : `Hardware volume control runs inside the Android APK, ${name}.`,
      actions: isAndroid
        ? [
            {
              type: 'device_control',
              payload: { controlType: 'volume', value: dir },
              summary: `Adjusted volume: ${dir}`,
            },
          ]
        : [],
      offlineGenerated: true,
    };
  }

  const settingsMatch = lower.match(
    /\b(?:open|show)\s+(wifi|wi-fi|bluetooth|sound|display|tts|voice|battery|location|system)?\s*settings\b/
  );
  if (settingsMatch) {
    const section = (settingsMatch[1] || 'general').replace('wi-fi', 'wifi');
    return {
      reply: isAndroid
        ? `On it, ${name}. Opening ${section} settings.`
        : `System settings intents operate inside the Android APK, ${name}.`,
      actions: isAndroid
        ? [
            {
              type: 'device_control',
              payload: { controlType: 'open_settings', value: section },
              summary: `Opened ${section} settings`,
            },
          ]
        : [],
      offlineGenerated: true,
    };
  }

  // YouTube Shorts & Search / Open (EN / HI / Hinglish)
  if (/\byoutube\s+shorts\b/i.test(lower)) {
    return {
      reply: isAndroid
        ? `On it, ${name}. Opening YouTube Shorts.`
        : `YouTube Shorts native launch runs inside the Android APK, ${name}.`,
      actions: isAndroid
        ? [
            {
              type: 'youtube_action',
              payload: { mode: 'shorts', query: '' },
              summary: 'Opened YouTube Shorts',
            },
          ]
        : [],
      offlineGenerated: true,
    };
  }

  const ytSearchMatch =
    raw.match(/^(?:please\s+)?search(?:\s+for)?\s+(.+?)\s+on\s+youtube[.!?]*$/i) ||
    raw.match(/^youtube\s+(?:pe|par)\s+(.+?)\s+(?:search|dhundo|dikhao)(?:\s+karo)?[.!?]*$/i);
  if (ytSearchMatch && ytSearchMatch[1]) {
    const query = ytSearchMatch[1].trim();
    return {
      reply: isAndroid
        ? `Searching YouTube for "${query}", ${name}.`
        : `YouTube app search runs inside the Android APK, ${name}.`,
      actions: isAndroid
        ? [
            {
              type: 'youtube_action',
              payload: { mode: 'search', query },
              summary: `Searched YouTube for "${query}"`,
            },
          ]
        : [],
      offlineGenerated: true,
    };
  }

  // Spotify & Media Control
  const spotifyQueryMatch = raw.match(
    /^(?:please\s+)?play\s+(?:my\s+)?(.+?)\s+on\s+spotify[.!?]*$/i
  );
  if (spotifyQueryMatch && spotifyQueryMatch[1]) {
    const query = spotifyQueryMatch[1].trim();
    return {
      reply: isAndroid
        ? `Playing "${query}" on Spotify, ${name}.`
        : `Spotify playback control runs inside the Android APK, ${name}.`,
      actions: isAndroid
        ? [
            {
              type: 'media_control',
              payload: { action: 'play_query', app: 'spotify', query },
              summary: `Playing "${query}" on Spotify`,
            },
          ]
        : [],
      offlineGenerated: true,
    };
  }

  const mediaCmdMatch = lower.match(
    /^(?:please\s+)?(pause|resume|play|skip|next|previous|stop)\s+(?:the\s+)?(?:music|song|track|audio|media|playback)(?:\s+please)?[.!?]*$/
  );
  if (mediaCmdMatch && mediaCmdMatch[1]) {
    const verb = mediaCmdMatch[1];
    const mapped = verb === 'skip' ? 'next' : verb;
    return {
      reply: isAndroid
        ? `Media ${mapped} executed, ${name}.`
        : `Android media playback control runs inside the Android APK, ${name}.`,
      actions: isAndroid
        ? [
            {
              type: 'media_control',
              payload: { action: mapped, app: 'any', query: '' },
              summary: `Media control (${mapped})`,
            },
          ]
        : [],
      offlineGenerated: true,
    };
  }

  // WhatsApp Open / Chats vs Confirmation-Protected Messaging
  if (/^(?:please\s+)?(?:open\s+(?:my\s+)?whatsapp(?:\s+chats)?|whatsapp\s+(?:kholo|open\s+karo))[.!?]*$/i.test(raw)) {
    return {
      reply: isAndroid
        ? `On it, ${name}. Opening WhatsApp.`
        : `WhatsApp app control runs inside the Android APK, ${name}.`,
      actions: isAndroid
        ? [
            {
              type: 'whatsapp_action',
              payload: { mode: /chats/i.test(raw) ? 'open_chats' : 'open' },
              summary: 'Opened WhatsApp',
            },
          ]
        : [],
      offlineGenerated: true,
    };
  }

  const openAppMatch =
    raw.match(/^(?:please\s+)?(?:open|launch|start)\s+(.+?)[.!?]*$/i) ||
    raw.match(/^(?:mujhe\s+)?(.+?)\s+(?:kholo|khol\s+do|open\s+karo|open\s+karke\s+do|chalao)[.!?]*$/i);
  if (openAppMatch && openAppMatch[1]) {
    const appName = openAppMatch[1].replace(/^(?:my|the)\s+/i, '').trim();
    const isSpotify = /^spotify$/i.test(appName);
    const isYoutube = /^youtube$/i.test(appName);
    return {
      reply: isAndroid
        ? `On it, ${name}. Opening ${appName}.`
        : `Launching "${appName}" runs inside the Android APK, ${name}.`,
      actions: isAndroid
        ? [
            isSpotify
              ? {
                  type: 'media_control',
                  payload: { action: 'open', app: 'spotify', query: '' },
                  summary: 'Opened Spotify',
                }
              : isYoutube
              ? {
                  type: 'youtube_action',
                  payload: { mode: 'open', query: '' },
                  summary: 'Opened YouTube',
                }
              : {
                  type: 'launch_app',
                  payload: { appName },
                  summary: `Launched ${appName}`,
                },
          ]
        : [],
      offlineGenerated: true,
    };
  }

  const callMatch = raw.match(/^(?:please\s+)?(?:call|dial)\s+([+0-9\s-]{3,})$/i);
  if (callMatch && callMatch[1]) {
    const phoneNumber = callMatch[1].trim();
    return {
      reply: isAndroid
        ? `Shall I open your phone dialer to call ${phoneNumber}, ${name}? Please confirm when online or say "Confirm call".`
        : `Native calling runs inside the Android APK, ${name}.`,
      actions: [],
      offlineGenerated: true,
    };
  }

  const smsMatch = raw.match(
    /^(?:send\s+(?:an?\s+)?(?:sms|message|text)\s+to\s+)([+0-9\s-]{3,})(?:\s+(?:saying|that|:)\s+(.+))?$/i
  );
  if (smsMatch && smsMatch[1]) {
    const phoneNumber = smsMatch[1].trim();
    const msgBody = (smsMatch[2] || '').trim();
    return {
      reply: isAndroid
        ? `I prepared an SMS to ${phoneNumber}${msgBody ? `: "${msgBody}"` : ''}. Please confirm before I open the SMS composer, ${name}.`
        : `Native SMS runs inside the Android APK, ${name}.`,
      actions: [],
      offlineGenerated: true,
    };
  }

  if (/\b(time|date|day is it|today)\b/.test(lower)) {
    const now = new Date();
    const formatted = now.toLocaleString(undefined, {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
    return {
      reply: `Offline local clock reports ${formatted}, ${name}.`,
      actions: [],
      offlineGenerated: true,
    };
  }

  const storedName =
    params.memories.find(
      (m) => m.key === 'name' || m.key === 'user_name'
    )?.value || name;

  // Smart Memory: Clear all memory
  if (/^(?:please\s+)?clear\s+(?:all\s+)?(?:my\s+)?memor(?:y|ies)$/i.test(raw)) {
    return {
      reply: `All stored memories have been cleared, ${name}.`,
      actions: [
        {
          type: 'clear_memory',
          payload: { confirmed: true },
          summary: 'Cleared all stored memories',
        },
      ],
      offlineGenerated: true,
    };
  }

  // Smart Memory: Delete specific key or entry
  const forgetMatch = raw.match(/^(?:please\s+)?forget\s+(?:my\s+)?(.+)$/i);
  if (forgetMatch && forgetMatch[1]) {
    const target = forgetMatch[1].trim();
    const key = target.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
    return {
      reply: `Got it, ${storedName}. Removed "${target}" from memory.`,
      actions: [
        {
          type: 'delete_memory',
          payload: { key, query: target },
          summary: `Deleted memory (${target})`,
        },
      ],
      offlineGenerated: true,
    };
  }

  // Smart Memory: Update existing info (e.g. "My new name is Rahul, update it")
  const updateNameMatch = raw.match(
    /^my\s+(?:new\s+)?([a-z\s]{2,24})\s+is\s+([^,.!?]+?)(?:,\s*(?:please\s+)?update(?:\s+it)?|\s+update\s+it)?$/i
  );
  if (updateNameMatch && /update/i.test(raw)) {
    const rawKey = updateNameMatch[1].trim().replace(/^new\s+/i, '');
    const key = rawKey.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    const value = updateNameMatch[2].trim();
    const category = key === 'name' ? 'People' : 'Facts';
    return {
      reply: `Updated, ${key === 'name' ? value : storedName}. Your ${rawKey} is now ${value}.`,
      actions: [
        {
          type: 'update_memory',
          payload: { key, value, category, fact: `${rawKey}: ${value}` },
          summary: `Updated memory (${key} = ${value})`,
        },
      ],
      offlineGenerated: true,
    };
  }

  // Smart Memory: Save explicit key-value ("My name is Prince, remember this" / "Remember that..." / "Save this in your memory")
  const explicitKvMatch = raw.match(
    /^(?:my\s+([a-z\s]{2,24})\s+is\s+([^,.!?]+?))\s*(?:,\s*)?(?:remember\s+this|save\s+this(?:\s+in\s+your\s+memory)?|store\s+this(?:\s+information)?)$/i
  );
  const rememberMatch = raw.match(
    /^(?:please\s+)?(?:remember\s+(?:that|this)|save\s+this\s+(?:in\s+your\s+memory)?|store\s+this\s+(?:information)?)\s*:?\s+(.+)$/i
  );

  if (explicitKvMatch && explicitKvMatch[1] && explicitKvMatch[2]) {
    const rawKey = explicitKvMatch[1].trim();
    const key = rawKey.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    const value = explicitKvMatch[2].trim();
    if (isSensitiveMemory(key, value)) {
      return {
        reply: `That looks sensitive, ${storedName}. Please confirm explicitly or add it manually in the Memory Vault.`,
        actions: [],
        offlineGenerated: true,
      };
    }
    const category = key === 'name' ? 'People' : 'Facts';
    return {
      reply: `Got it, I'll remember that your ${rawKey} is ${value}.`,
      actions: [
        {
          type: 'save_memory',
          payload: { key, value, category, fact: `${rawKey}: ${value}` },
          summary: `Saved memory (${key} = ${value})`,
        },
      ],
      offlineGenerated: true,
    };
  }

  if (rememberMatch && rememberMatch[1]) {
    const fact = rememberMatch[1].trim();
    const isMatch = fact.match(/^my\s+([a-z\s]{2,24})\s+is\s+(.+)$/i);
    const key = isMatch
      ? isMatch[1].trim().toLowerCase().replace(/[^a-z0-9]+/g, '_')
      : 'custom_note';
    const value = isMatch ? isMatch[2].trim() : fact;

    if (isSensitiveMemory(key, `${fact} ${value}`)) {
      return {
        reply: `That looks sensitive, ${storedName}. Please confirm explicitly before I save it.`,
        actions: [],
        offlineGenerated: true,
      };
    }

    return {
      reply: isMatch
        ? `Got it, I'll remember that your ${isMatch[1].trim()} is ${value}.`
        : `Got it, ${storedName}. I'll remember that: "${fact}".`,
      actions: [
        {
          type: 'save_memory',
          payload: {
            key,
            value,
            category: key === 'name' ? 'People' : 'Facts',
            fact,
          },
          summary: `Saved memory (${key} = ${value})`,
        },
      ],
      offlineGenerated: true,
    };
  }

  // Smart Memory: Specific recall ("What is my name?" / "What is my favorite color?")
  const recallMatch = raw.match(/what(?:'s|\s+is)\s+my\s+([a-z\s]{2,24})\??$/i);
  if (recallMatch && recallMatch[1]) {
    const requestedField = recallMatch[1].trim().toLowerCase();
    const normKey = requestedField.replace(/[^a-z0-9]+/g, '_');
    const found = params.memories.find(
      (m) =>
        m.key === normKey ||
        m.key.includes(normKey) ||
        m.fact.toLowerCase().includes(requestedField)
    );
    if (found) {
      return {
        reply: `Your ${requestedField} is ${found.value || found.fact}.`,
        actions: [],
        offlineGenerated: true,
      };
    }
    return {
      reply: `You haven't asked me to save your ${requestedField} yet, ${storedName}.`,
      actions: [],
      offlineGenerated: true,
    };
  }

  // Creator Identity: Parth Patil (English, Hindi, Hinglish)
  const isCreatorNameAsk =
    /\b(creator'?s?\s+name|developer'?s?\s+name|owner'?s?\s+name|founder'?s?\s+name|creator\s+ka\s+naam|developer\s+ka\s+naam|kisne\s+banaya.*naam)\b/i.test(
      raw
    ) || /निर्माता\s+का\s+नाम|बनाने\s+वाले\s+का\s+नाम/.test(raw);
  const isCreatorQuestion =
    isCreatorNameAsk ||
    /\b(who\s+(?:made|created|built|developed|owns|designed|programmed)\s+(?:you|jarvis)|who\s+is\s+(?:your|jarvis'?s?)\s+(?:creator|developer|owner|maker|builder|founder|author)|tumhe\s+kisne\s+(?:banaya|banaya\s+hai|create\s+kiya|develop\s+kiya|build\s+kiya)|aapko\s+kisne\s+banaya|tumhara\s+(?:creator|developer|owner|malik)\s+(?:kaun|kon)\s+(?:hai|h))\b/i.test(
      raw
    ) ||
    /(तुम्हें|आपको)\s+किसने\s+(बनाया|विकसित|डेवलप)/.test(raw) ||
    /(तुम्हारा|आपका)\s+(क्रिएटर|डेवलपर|निर्माता|मालिक)\s+कौन/.test(raw);

  if (isCreatorQuestion) {
    const isHinglish =
      /\b(tumhe|tumhara|kisne|banaya|kaun|kon|kiya|hai|aapko|create\s+kiya|develop\s+kiya|naam)\b/i.test(
        raw
      );
    const isDevanagariHindi = /[\u0900-\u097F]/.test(raw);
    let creatorReply = 'I was created and developed by Parth Patil.';
    if (isCreatorNameAsk && !isHinglish && !isDevanagariHindi) {
      creatorReply = 'My creator is Parth Patil.';
    } else if (isDevanagariHindi) {
      creatorReply = 'Mujhe Parth Patil ne banaya hai.';
    } else if (isHinglish) {
      creatorReply =
        /\b(create|develop|creator)\b/i.test(raw)
          ? 'Mujhe Parth Patil ne create kiya hai. He is my creator and developer.'
          : 'Mujhe Parth Patil ne banaya hai.';
    }
    return {
      reply: creatorReply,
      actions: [],
      offlineGenerated: true,
    };
  }

  // Context-aware greeting in offline mode
  if (/^(?:hello|hi|hey|good\s+morning|good\s+evening|namaste)(?:\s+jarvis)?[!.]*$/i.test(raw)) {
    return {
      reply: `Hello ${storedName}, how can I help you?`,
      actions: [],
      offlineGenerated: true,
    };
  }

  const remindMatch = raw.match(/^remind me to\s+(.+)$/i);
  if (remindMatch && remindMatch[1]) {
    let title = remindMatch[1].trim();
    let dueMs = Date.now() + 3600_000;
    const minMatch = title.match(/\s+in\s+(\d+)\s+minute(s)?$/i);
    const hourMatch = title.match(/\s+in\s+(\d+)\s+hour(s)?$/i);

    if (minMatch) {
      const mins = Number(minMatch[1]);
      dueMs = Date.now() + mins * 60_000;
      title = title.replace(minMatch[0], '').trim();
    } else if (hourMatch) {
      const hrs = Number(hourMatch[1]);
      dueMs = Date.now() + hrs * 3600_000;
      title = title.replace(hourMatch[0], '').trim();
    }

    const dueAt = new Date(dueMs).toISOString();
    return {
      reply: `Local reminder scheduled while offline, ${storedName}: "${title}" for ${new Date(
        dueMs
      ).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`,
      actions: [
        {
          type: 'create_reminder',
          payload: { title, dueAt, priority: 'normal' },
          summary: `Scheduled offline reminder: ${title}`,
        },
      ],
      offlineGenerated: true,
    };
  }

  if (/\b(reminders|tasks|schedule|todo)\b/.test(lower)) {
    const active = params.reminders.filter((r) => !r.completed);
    if (active.length === 0) {
      return {
        reply: `You have no active reminders stored locally, ${storedName}.`,
        actions: [],
        offlineGenerated: true,
      };
    }
    const list = active
      .slice(0, 5)
      .map(
        (r) =>
          `• ${r.title} (${new Date(r.dueAt).toLocaleString([], {
            month: 'short',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
          })})`
      )
      .join('\n');
    return {
      reply: `Offline local cache shows ${active.length} active reminder${
        active.length === 1 ? '' : 's'
      }, ${storedName}:\n${list}`,
      actions: [],
      offlineGenerated: true,
    };
  }

  if (/\b(memory|memories|what do you know|remember what i told|remember about)\b/.test(lower)) {
    if (params.memories.length === 0) {
      return {
        reply: `Your Personal Memory vault is currently empty, ${storedName}.`,
        actions: [],
        offlineGenerated: true,
      };
    }
    const list = params.memories
      .slice(0, 8)
      .map((m) => `• ${m.key}: ${m.value || m.fact}`)
      .join('\n');
    return {
      reply: `Here is what I remember for you, ${storedName}:\n${list}`,
      actions: [],
      offlineGenerated: true,
    };
  }

  return {
    reply: isAndroid
      ? `I am in Offline Mode right now, ${storedName}. Cloud Gemini reasoning is offline, though I can still remember or recall your details, open apps ("Open YouTube"), toggle the flashlight, adjust volume, and manage reminders locally.`
      : `I am in Offline Mode right now, ${storedName}. Cloud Gemini reasoning is offline, though I can still check local time, manage reminders, and save/recall your personal memory locally.`,
    actions: [],
    offlineGenerated: true,
  };
}
