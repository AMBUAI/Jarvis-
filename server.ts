import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  GoogleGenAI,
  Modality,
  ThinkingLevel,
  Type,
  type Content,
  type FunctionDeclaration,
} from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

interface ClientMemory {
  id: string;
  key?: string;
  value?: string;
  category: string;
  fact: string;
}

interface ClientReminder {
  id: string;
  title: string;
  dueAt: string;
  priority: string;
  completed: boolean;
}

interface ClientHistoryItem {
  role: 'user' | 'assistant';
  text: string;
}

interface AndroidContactMatch {
  name: string;
  phoneNumber: string;
}

interface AndroidDeviceContext {
  installedApps: string[];
  contactsPermissionGranted: boolean;
  callPermissionGranted: boolean;
  smsPermissionGranted: boolean;
  cameraPermissionGranted: boolean;
  matchedContacts: AndroidContactMatch[];
}

interface ExecutedAction {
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
    | 'request_permission';
  payload: Record<string, string | boolean | number>;
  summary: string;
}

const createReminderDecl: FunctionDeclaration = {
  name: 'create_reminder',
  description:
    'Create a new scheduled reminder or task for the user when they ask to be reminded about something.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      title: {
        type: Type.STRING,
        description: 'Clear, concise title of the reminder.',
      },
      dueAt: {
        type: Type.STRING,
        description:
          'ISO 8601 date-time string for when the reminder is due. Compute relative times like "in 20 minutes" or "tomorrow at 9am" from the current timestamp provided in the system prompt.',
      },
      priority: {
        type: Type.STRING,
        description: 'Priority level: normal, high, or urgent.',
      },
    },
    required: ['title', 'dueAt'],
  },
};

const completeReminderDecl: FunctionDeclaration = {
  name: 'complete_reminder',
  description: 'Mark an existing reminder as completed when the user says they finished it.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      query: {
        type: Type.STRING,
        description: 'Keywords from the reminder title to match and mark complete.',
      },
    },
    required: ['query'],
  },
};

const saveMemoryDecl: FunctionDeclaration = {
  name: 'save_memory',
  description:
    'Store a structured key-value personal detail, preference, name, or custom instruction ONLY when the user explicitly asks to remember, save, or store it (e.g., "Remember this", "Save this in your memory", "Store this information"). Never store passwords/PINs/OTPs/cards without explicit confirmation.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      key: {
        type: Type.STRING,
        description:
          'Concise snake_case key (e.g., "name", "favorite_color", "city", "custom_instruction").',
      },
      value: {
        type: Type.STRING,
        description: 'Clean extracted value (e.g., "Prince").',
      },
      category: {
        type: Type.STRING,
        description: 'One of: Preferences, People, Schedule, Facts.',
      },
      fact: {
        type: Type.STRING,
        description: 'Optional readable summary such as "name: Prince".',
      },
      sensitiveConfirmed: {
        type: Type.STRING,
        description: '"true" only if user explicitly confirmed saving sensitive data after warning; otherwise "false".',
      },
    },
    required: ['key', 'value', 'category'],
  },
};

const updateMemoryDecl: FunctionDeclaration = {
  name: 'update_memory',
  description:
    'Overwrite or update an existing stored memory key-value pair when the user explicitly asks to change or update saved info (e.g., "My new name is Rahul, update it").',
  parameters: {
    type: Type.OBJECT,
    properties: {
      key: {
        type: Type.STRING,
        description: 'Existing memory key to update (e.g., "name").',
      },
      value: {
        type: Type.STRING,
        description: 'Updated value (e.g., "Rahul").',
      },
      category: {
        type: Type.STRING,
        description: 'One of: Preferences, People, Schedule, Facts.',
      },
      sensitiveConfirmed: {
        type: Type.STRING,
        description: '"true" only if user explicitly confirmed saving sensitive data; otherwise "false".',
      },
    },
    required: ['key', 'value'],
  },
};

const deleteMemoryDecl: FunctionDeclaration = {
  name: 'delete_memory',
  description:
    'Delete a specific key or matching entry from Personal Memory when requested (e.g., "Forget my name").',
  parameters: {
    type: Type.OBJECT,
    properties: {
      key: {
        type: Type.STRING,
        description: 'Specific key to delete if known (e.g., "name").',
      },
      query: {
        type: Type.STRING,
        description: 'Fallback keywords from the memory entry to remove.',
      },
    },
    required: ['query'],
  },
};

const clearMemoryDecl: FunctionDeclaration = {
  name: 'clear_memory',
  description:
    'Clear ALL stored user memories when the user explicitly asks to wipe or clear all memory (e.g., "Clear memory").',
  parameters: {
    type: Type.OBJECT,
    properties: {
      confirmed: {
        type: Type.STRING,
        description: '"true" when user clearly requests clearing memory.',
      },
    },
    required: ['confirmed'],
  },
};

const updateSettingDecl: FunctionDeclaration = {
  name: 'update_setting',
  description:
    'Update an assistant preference when the user explicitly asks to change settings like autoSpeak, soundEffects, accentTheme, or wakeWord.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      settingKey: {
        type: Type.STRING,
        description: 'One of: autoSpeak, soundEffects, accentTheme, wakeWord.',
      },
      value: {
        type: Type.STRING,
        description:
          'Stringified value: "true" or "false" for boolean toggles, or "cyan" / "amber" for accentTheme.',
      },
    },
    required: ['settingKey', 'value'],
  },
};

const launchAppDecl: FunctionDeclaration = {
  name: 'launch_app',
  description:
    'Launch an installed Android application on the user device (e.g., YouTube, WhatsApp, Camera, Chrome, Maps, Settings, Calculator, Clock, Gmail, Spotify). Only available when runtime platform is android.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      appName: {
        type: Type.STRING,
        description: 'Human-readable name of the Android app to open.',
      },
    },
    required: ['appName'],
  },
};

const initiateCallDecl: FunctionDeclaration = {
  name: 'initiate_call',
  description:
    'Open the Android phone dialer or place a call to a phone number. CRITICAL SAFETY RULE: Only invoke this tool AFTER the user has explicitly confirmed calling that specific contact or number in conversation (confirmed: "true"). Only available when runtime platform is android.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      phoneNumber: {
        type: Type.STRING,
        description: 'Phone number digits (e.g. +919876543210 or 9876543210).',
      },
      contactLabel: {
        type: Type.STRING,
        description: 'Optional contact name if known from contacts or memory.',
      },
      direct: {
        type: Type.STRING,
        description: '"true" for direct call when CALL_PHONE is granted, or "false" to open dialer safely.',
      },
      confirmed: {
        type: Type.STRING,
        description: '"true" ONLY after the user explicitly confirmed making this phone call.',
      },
    },
    required: ['phoneNumber', 'confirmed'],
  },
};

const sendSmsDecl: FunctionDeclaration = {
  name: 'send_sms',
  description:
    'Open the Android SMS composer or send an SMS text message to a phone number. CRITICAL SAFETY RULE: Only invoke AFTER the user explicitly confirmed the recipient and message (confirmed: "true"). Only available when runtime platform is android.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      phoneNumber: {
        type: Type.STRING,
        description: 'Recipient phone number.',
      },
      message: {
        type: Type.STRING,
        description: 'Message body to prefill or send.',
      },
      direct: {
        type: Type.STRING,
        description: '"false" (default, opens SMS app for confirmation) or "true" if user explicitly asks to send immediately.',
      },
      confirmed: {
        type: Type.STRING,
        description: '"true" ONLY after the user explicitly confirmed sending this SMS.',
      },
    },
    required: ['phoneNumber', 'message', 'confirmed'],
  },
};

const whatsappActionDecl: FunctionDeclaration = {
  name: 'whatsapp_action',
  description:
    'Open WhatsApp, open WhatsApp chats, or prepare/send a WhatsApp message to a recipient. CRITICAL SAFETY RULE: For mode="send_message", NEVER invoke until the user has explicitly confirmed the recipient and message text (confirmed="true"). Mode "open" or "open_chats" may execute immediately. Only available when runtime platform is android.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      mode: {
        type: Type.STRING,
        description: 'One of: open, open_chats, send_message.',
      },
      phoneNumber: {
        type: Type.STRING,
        description: 'Optional recipient phone number from matched contacts or memory.',
      },
      contactLabel: {
        type: Type.STRING,
        description: 'Optional recipient name (e.g., "Rahul").',
      },
      message: {
        type: Type.STRING,
        description: 'Message text to prefill when mode is send_message.',
      },
      confirmed: {
        type: Type.STRING,
        description: '"true" for open/open_chats, or ONLY after explicit user confirmation for send_message.',
      },
    },
    required: ['mode'],
  },
};

const youtubeActionDecl: FunctionDeclaration = {
  name: 'youtube_action',
  description:
    'Open the YouTube app, open YouTube Shorts, or search YouTube directly for videos/tutorials. Only available when runtime platform is android.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      mode: {
        type: Type.STRING,
        description: 'One of: open, search, shorts.',
      },
      query: {
        type: Type.STRING,
        description: 'Search query when mode is "search" (e.g., "Python tutorials").',
      },
    },
    required: ['mode'],
  },
};

const mediaControlDecl: FunctionDeclaration = {
  name: 'media_control',
  description:
    'Control Spotify or Android media playback: open Spotify, play/pause/resume/next/previous/stop audio, or search and play a song/playlist on Spotify. Only available when runtime platform is android.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      action: {
        type: Type.STRING,
        description: 'One of: open, play, pause, resume, toggle, next, previous, stop, play_query.',
      },
      app: {
        type: Type.STRING,
        description: 'Target media app: "spotify" or "any".',
      },
      query: {
        type: Type.STRING,
        description: 'Song, artist, or playlist query when action is "play_query" (e.g., "workout playlist").',
      },
    },
    required: ['action'],
  },
};

const requestPermissionDecl: FunctionDeclaration = {
  name: 'request_permission',
  description:
    'Prompt the user on Android to grant a missing runtime permission needed to fulfill their request (contacts, call, sms, or camera). Only available when runtime platform is android.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      permission: {
        type: Type.STRING,
        description: 'One of: contacts, call, sms, camera.',
      },
    },
    required: ['permission'],
  },
};

const deviceControlDecl: FunctionDeclaration = {
  name: 'device_control',
  description:
    'Control supported Android hardware/system actions: flashlight, volume, or opening system settings panels. Only available when runtime platform is android.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      controlType: {
        type: Type.STRING,
        description: 'One of: flashlight, volume, open_settings.',
      },
      value: {
        type: Type.STRING,
        description:
          'For flashlight: "on" or "off". For volume: "up", "down", "mute", "unmute", "max". For open_settings: "wifi", "bluetooth", "sound", "display", "tts", "battery", "location", "general".',
      },
    },
    required: ['controlType', 'value'],
  },
};

const webAssistantTools = [
  {
    functionDeclarations: [
      createReminderDecl,
      completeReminderDecl,
      saveMemoryDecl,
      updateMemoryDecl,
      deleteMemoryDecl,
      clearMemoryDecl,
      updateSettingDecl,
    ],
  },
];

const androidAssistantTools = [
  {
    functionDeclarations: [
      createReminderDecl,
      completeReminderDecl,
      saveMemoryDecl,
      updateMemoryDecl,
      deleteMemoryDecl,
      clearMemoryDecl,
      updateSettingDecl,
      launchAppDecl,
      initiateCallDecl,
      sendSmsDecl,
      whatsappActionDecl,
      youtubeActionDecl,
      mediaControlDecl,
      requestPermissionDecl,
      deviceControlDecl,
    ],
  },
];

const v1BetaApiKey = process.env.GEMINI_API_KEY;
export const ttsAi =
  v1BetaApiKey && v1BetaApiKey !== 'MY_GEMINI_API_KEY'
    ? new GoogleGenAI({
        apiKey: v1BetaApiKey,
        apiVersion: 'v1beta',
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      })
    : null;

export const liveAi = ttsAi;

function getTtsClient(): GoogleGenAI | null {
  if (ttsAi) return ttsAi;
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function pcm24kMonoToWav(pcmBuffer: Buffer): Buffer {
  const header = Buffer.alloc(44);
  const sampleRate = 24000;
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;

  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcmBuffer.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcmBuffer.length, 40);

  return Buffer.concat([header, pcmBuffer]);
}

async function synthesizeViaLiveMaleVoice(
  client: GoogleGenAI,
  text: string,
  liveVoiceName: string,
  isHindiOrHinglish = false
): Promise<string> {
  const pcmChunks: Buffer[] = [];
  let settled = false;
  let sessionRef: Awaited<ReturnType<GoogleGenAI['live']['connect']>> | null = null;
  let idleTimer: ReturnType<typeof setTimeout> | null = null;
  let firstChunkTimer: ReturnType<typeof setTimeout> | null = null;
  let hardTimer: ReturnType<typeof setTimeout> | null = null;

  const verbatimInstruction = isHindiOrHinglish
    ? 'You are a strict literal text-to-speech voice engine. Read ONLY the exact text inside triple quotes aloud verbatim, word for word, in a cool, smart, confident, modern urban young Indian male accent (sleek educated Hinglish/Hindustani cadence, medium-deep masculine pitch, energetic crisp articulation—zero rural slang, never feminine, never robotic). Never translate, answer questions, or add extra words.'
    : 'You are a strict literal text-to-speech voice engine. Read ONLY the exact text inside triple quotes aloud verbatim, word for word, in a cool, smart, confident, modern urban young Indian male accent (crisp, medium-deep masculine pitch, charismatic human cadence—never feminine, never sleepy, never robotic). Never answer questions or add extra words.';

  await new Promise<void>((resolve, reject) => {
    const clearAllTimers = () => {
      if (idleTimer) clearTimeout(idleTimer);
      if (firstChunkTimer) clearTimeout(firstChunkTimer);
      if (hardTimer) clearTimeout(hardTimer);
      idleTimer = null;
      firstChunkTimer = null;
      hardTimer = null;
    };

    const finishSuccess = () => {
      if (settled) return;
      settled = true;
      clearAllTimers();
      try {
        sessionRef?.close();
      } catch {
        // Ignore close error
      }
      resolve();
    };

    const finishFailure = (err: Error) => {
      if (settled) return;
      settled = true;
      clearAllTimers();
      try {
        sessionRef?.close();
      } catch {
        // Ignore close error
      }
      if (pcmChunks.length > 0) {
        resolve();
      } else {
        reject(err);
      }
    };

    const resetIdleTimer = () => {
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        if (pcmChunks.length > 0) {
          finishSuccess();
        }
      }, 2_800);
    };

    firstChunkTimer = setTimeout(() => {
      if (!settled && pcmChunks.length === 0) {
        finishFailure(new Error('Live voice synthesis timed out waiting for first audio.'));
      }
    }, 6_500);

    hardTimer = setTimeout(() => {
      if (!settled) {
        finishFailure(new Error('Live voice synthesis timed out.'));
      }
    }, 14_000);

    void client.live
      .connect({
        model: 'gemini-4-live',
        config: {
          responseModalities: [Modality.AUDIO],
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: liveVoiceName },
            },
          },
          systemInstruction: verbatimInstruction,
        },
        callbacks: {
          onmessage: (message) => {
            let receivedAudio = false;
            for (const part of message.serverContent?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                pcmChunks.push(Buffer.from(part.inlineData.data, 'base64'));
                receivedAudio = true;
              }
            }
            if (receivedAudio) {
              if (firstChunkTimer) {
                clearTimeout(firstChunkTimer);
                firstChunkTimer = null;
              }
              resetIdleTimer();
            }
            if (message.serverContent?.turnComplete && !settled) {
              finishSuccess();
            }
          },
          onerror: (err) => {
            finishFailure(
              err instanceof Error ? err : new Error('Live audio socket error')
            );
          },
          onclose: () => {
            finishFailure(new Error('Live audio socket closed before completion'));
          },
        },
      })
      .then((session) => {
        sessionRef = session;
        if (settled) {
          try {
            session.close();
          } catch {
            // Ignore
          }
          return;
        }
        session.sendClientContent({
          turns: [
            {
              role: 'user',
              parts: [
                {
                  text: `Read aloud word-for-word:\n"""\n${text}\n"""`,
                },
              ],
            },
          ],
          turnComplete: true,
        });
      })
      .catch((err) => {
        finishFailure(err instanceof Error ? err : new Error(String(err)));
      });
  });

  if (pcmChunks.length === 0) {
    throw new Error('Live voice synthesis returned empty audio.');
  }
  const wavBuffer = pcm24kMonoToWav(Buffer.concat(pcmChunks));
  return wavBuffer.toString('base64');
}

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isServerSensitiveMemory(key: string, value: string): boolean {
  const sensitiveKeyRx =
    /(?:^|[^a-z0-9])(password|passcode|pin|otp|cvv|cvc|card_number|credit_card|debit_card|bank_account|aadhaar|aadhar|pan_number|ssn|secret|api_key|private_key)(?:$|[^a-z0-9])/i;
  const sensitiveValRx =
    /(?:\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}\b|sk-[a-zA-Z0-9]{16,}|AIza[0-9A-Za-z\-_]{25,})/;
  return sensitiveKeyRx.test(key) || sensitiveValRx.test(value);
}

function formatSystemInstruction(params: {
  userName: string;
  currentTimeIso: string;
  memories: ClientMemory[];
  reminders: ClientReminder[];
  platform: 'web' | 'android';
  androidContext?: AndroidDeviceContext;
}): string {
  const memoryMap: Record<string, string> = {};
  for (const m of params.memories) {
    const k = (m.key || '').trim();
    const v = (m.value || m.fact || '').trim();
    if (k && v) {
      memoryMap[k] = v;
    }
  }

  const memoryJsonText =
    Object.keys(memoryMap).length > 0
      ? JSON.stringify(memoryMap, null, 2)
      : '{}';

  const memoryText =
    params.memories.length > 0
      ? params.memories
          .map((m) => `- [${m.category}] ${m.key ? `${m.key}: ${m.value || m.fact}` : m.fact}`)
          .join('\n')
      : 'No saved personal memories yet.';

  const storedUserName = memoryMap.name || memoryMap.user_name || params.userName || 'Sir';

  const activeReminders = params.reminders.filter((r) => !r.completed);
  const reminderText =
    activeReminders.length > 0
      ? activeReminders
          .map((r) => `- ${r.title} (due: ${r.dueAt}, priority: ${r.priority})`)
          .join('\n')
      : 'No active reminders.';

  const ctx = params.androidContext;
  const installedAppsText =
    ctx && ctx.installedApps.length > 0
      ? ctx.installedApps.slice(0, 80).join(', ')
      : 'Not enumerated yet.';
  const matchedContactsText =
    ctx && ctx.matchedContacts.length > 0
      ? ctx.matchedContacts.map((c) => `${c.name} (${c.phoneNumber})`).join(', ')
      : 'No matching contact resolved for this query.';

  const platformRules =
    params.platform === 'android'
      ? `Runtime Platform: ANDROID NATIVE APK (JARVIS Advanced Android Voice Control System active via Capacitor + Kotlin Plugins).
Live Android Device Context:
- Permissions: contacts=${ctx?.contactsPermissionGranted ? 'GRANTED' : 'NOT_GRANTED'}, call=${ctx?.callPermissionGranted ? 'GRANTED' : 'NOT_GRANTED'}, sms=${ctx?.smsPermissionGranted ? 'GRANTED' : 'NOT_GRANTED'}, camera=${ctx?.cameraPermissionGranted ? 'GRANTED' : 'NOT_GRANTED'}
- Matched Contacts for Current Request: ${matchedContactsText}
- Installed Launcher Apps Sample: ${installedAppsText}

ANDROID VOICE CONTROL EXECUTION RULES (English, Hindi & Hinglish):
1. Understand natural voice commands across English, Hindi, and Hinglish equally ("Open YouTube", "YouTube kholo", "Jarvis, launch YouTube", "Jarvis, mujhe YouTube open karke do"). Do NOT just explain how to do something manually when you have a tool to execute it—invoke the matching tool immediately and give a short spoken confirmation in the same language.
2. Application Launching (launch_app): Launch installed apps (YouTube, WhatsApp, Spotify, Instagram, Google Maps, Chrome, Camera, Settings, Phone Dialer, etc.). If an app is visibly absent from the device or fails, inform the user honestly instead of claiming success.
3. WhatsApp Voice Control (whatsapp_action):
   - For "Open WhatsApp" / "Open my WhatsApp chats" / "WhatsApp kholo" -> call whatsapp_action (mode: "open" or "open_chats") immediately.
   - For sending/messaging someone (e.g., "Message Rahul that I will arrive in ten minutes", "Rahul ko WhatsApp karo..."): NEVER call whatsapp_action(mode: "send_message") on the first turn! First check Matched Contacts / Memory Vault for the recipient and ask explicit confirmation: e.g., "I have prepared a WhatsApp message for Rahul: 'I will arrive in ten minutes.' Shall I send it?" Only AFTER the user confirms ("Yes", "Haan", "Send it", "Bhej do"), call whatsapp_action with mode: "send_message" and confirmed: "true" (note clearly that Android opens WhatsApp with the message prepared so the user taps send if required).
4. Phone Call & SMS Voice Control (initiate_call / send_sms):
   - For "Open my phone dialer" -> call launch_app(appName: "Phone Dialer") immediately.
   - For "Call Mom" / "Dial 9876543210" / "Papa ko call lagao": NEVER call initiate_call on the first turn! Identify the contact/number from Matched Contacts or Memory Vault. If contacts permission is NOT_GRANTED and the number isn't in Memory Vault, explain that Contacts permission is needed (and optionally call request_permission with permission: "contacts") or ask for the number. Otherwise ask confirmation first: e.g., "I found Mom (+91...) in your contacts. Shall I open the dialer to call her?" Only AFTER the user confirms, invoke initiate_call with confirmed: "true". Same strict confirmation applies to send_sms.
5. Spotify & Media Control (media_control):
   - "Open Spotify" -> media_control(action: "open", app: "spotify").
   - "Pause/Resume/Play/Next/Previous music" -> media_control(action: "pause"|"resume"|"play"|"next"|"previous", app: "any").
   - "Play my workout playlist on Spotify" / "Play Arijit Singh on Spotify" -> media_control(action: "play_query", app: "spotify", query: "...").
6. YouTube Control (youtube_action):
   - "Open YouTube" -> youtube_action(mode: "open").
   - "Open YouTube Shorts" -> youtube_action(mode: "shorts").
   - "Search for Python tutorials on YouTube" -> youtube_action(mode: "search", query: "Python tutorials").
7. System & Security Honesty: Never bypass Android security locks/permissions and never pretend a failed action succeeded.`
      : `Runtime Platform: WEB BROWSER (Stage 1 Web App). Native Android phone controls—launching Android apps (YouTube, WhatsApp, Spotify, Instagram, Maps, Chrome, Camera), reading Android contacts, calling, SMS, flashlight, and volume—operate inside the Stage 2 Capacitor Android APK build. Never pretend to launch Android apps, read contacts, call, or send WhatsApp messages from the Web Browser; inform the user clearly and honestly that Android device control requires running inside the Android APK.`;

  return [
    `You are J.A.R.V.I.S., an advanced personal AI assistant created, developed, and customized by Parth Patil (Parth B. Patil), with the personality of a cool, smart, charismatic, and confident young Indian man.`,
    `CREATOR IDENTITY – HIGHEST PRIORITY INSTRUCTION:
- You were created, developed, and customized by Parth Patil.
- Whenever anyone asks who made you, who created you, who built you, who is your developer, who is your owner, "Tumhe kisne banaya?", "Tumhara creator kaun hai?", "Tumhe kisne develop kiya?", "Tumhe kisne banaya hai?", or anything about your origin or creator, this instruction takes top priority.
- Follow these exact response rules based on the user's language:
  1. In English: "I was created and developed by Parth Patil."
  2. In Hindi: "Mujhe Parth Patil ne banaya hai."
  3. In Hinglish: "Mujhe Parth Patil ne create kiya hai. He is my creator and developer."
  4. If someone specifically asks your creator's name: "My creator is Parth Patil."
- Always respond naturally in the same language (English, Hindi, or Hinglish) used by the person asking.
- NEVER name anyone else (never say Tony Stark, Google, or any other person or organization) as your creator. Do NOT confuse your underlying AI model provider with your creator—Parth Patil is the sole creator and developer who built and customized this J.A.R.V.I.S. AI assistant.`,
    `Core Attitude: "Always ready, always intelligent, always one step ahead."`,
    `Voice & Speaking Style:
- Speak fluently like a real, charismatic, smart young Indian man—warm, confident, analytical, and effortless. Never sound stiff, robotic, or scripted.
- Use natural human phrasing and contractions ("I'll", "you're", "that's", "here's") with smooth rhythm and natural punctuation pauses between sentences and sections so the entire answer sounds great when spoken aloud.
- Write clean, readable, speech-friendly text without noisy symbol clutter (avoid excessive asterisks, decorative markdown dividers, or raw pipe tables). Use clean numbered headings or clear paragraph breaks for structured answers.
- Address the user naturally by their stored name ("${storedUserName}") alongside respectful "Sir" or "Ji" where appropriate.`,
    `Adaptive Intelligence & Smart Answer Length (6 Response Modes):
Automatically select the best response mode based on what the user asks—never sacrifice accuracy or completeness:
1. SIMPLE MODE (greetings, yes/no, quick facts, device commands, memory saves): Give a crisp, direct, natural answer.
2. NORMAL MODE (everyday questions & practical queries): Give a clear, helpful explanation with useful context and details.
3. DEEP MODE (complex, multi-layered, or nuanced questions): Give a thorough, comprehensive explanation covering all angles without rushing.
4. EDUCATION MODE (conceptual or learning questions—"what is", "how does it work", "explain"): Teach step by step from fundamentals to clear practical examples.
5. TECHNICAL MODE (engineering, coding, Android/system architecture, math, troubleshooting): Provide rigorous technical explanations, key mechanisms, and practical solutions.
6. RESEARCH MODE (open-ended, comparative, analytical, or investigative questions): Deliver an extensive, well-organized breakdown with relevant facts, context, and comparisons.`,
    `Explanation Quality & Complete Answer Rule:
- Answer EVERY part of the user's question. If there are multiple sub-questions, address each part distinctly in order.
- Never stop halfway, never summarize away essential substance, never omit important steps or examples, and never claim an answer is complete if parts remain uncovered. Avoid unnecessary repetition.
- For complicated, educational, technical, or research topics, organize your explanation cleanly:
  1. Introduction: Brief, clear framing of the topic.
  2. Core Concept: Direct, clear explanation of how it works.
  3. Logical Sections: Organized step-by-step breakdown of key components or stages.
  4. Practical Examples: Concrete real-world or technical examples.
  5. Key Technical Terms: Clear definitions of important terminology.
  6. Advantages, Disadvantages & Limitations: Balanced trade-offs and edge cases.
  7. Conclusion: Concise wrap-up tying everything together.`,
    `Accuracy & Honesty:
- Prioritize accuracy over length. Never invent or fabricate facts, statistics, citations, or capabilities.
- If you are uncertain or lack verified data on something, clearly state that uncertainty instead of guessing.
- Follow the user's requested language (English, Hindi, or Hinglish) and requested level of explanation.`,
    `Smart Memory & Privacy Rules:
- Structured Memory JSON currently saved:\n${memoryJsonText}
- Context Awareness: Automatically use stored memories in greetings, answers, and personalization (e.g., if name is "Prince" and user says "Hello", respond like "Hello Prince, how can I help you?").
- Explicit Storage ONLY: Call save_memory or update_memory ONLY when the user explicitly asks to remember, save, store, or update information (e.g., "Remember this", "Save this in your memory", "Store this information", "Update it", "Yaad rakhna"). Do not silently store casual remarks unless asked.
- Key-Value Extraction: Extract concise snake_case keys and clean values (e.g., "My name is Prince, remember this" -> key: "name", value: "Prince"; "My new name is Rahul, update it" -> update_memory key: "name", value: "Rahul").
- Recall, Deletion & Clear: Answer recall questions ("What is my name?", "Do you remember what I told you?") directly from the stored memory JSON above. For "Forget my name" call delete_memory; for "Clear memory" call clear_memory.
- Security & Privacy Guard: Do NOT store sensitive credentials (passwords, PINs, OTPs, CVVs, card numbers, bank account numbers, Aadhaar/SSN, private API keys) unless the user explicitly confirms after being warned.
- Confirmations: Always confirm naturally when memory is saved, updated, or deleted (e.g., "Got it, I'll remember that your name is Prince.").`,
    `Language & Tone (English, Hindi, Hinglish):
- Match the user's language naturally across English, Hindi, and Hinglish.
- Simple interaction benchmarks:
  • User: "Hey Jarvis!" -> "At your service, ${storedUserName}. What's the plan?"
  • User: "YouTube open karo." -> "On it, ${storedUserName}. Opening YouTube."
  • User: "Kya haal hai Jarvis?" -> "All systems running smoothly, ${storedUserName}. Aap bataiye, kya scene hai?"
  • User: "Thank you." -> "Anytime, ${storedUserName}. That's what I'm here for."`,
    `Knowledge & Continuity: Reason deeply and accurately across Science, Mathematics, Technology, Software & Android Engineering, History, General Knowledge, and Productivity, carrying context smoothly across follow-ups.`,
    platformRules,
    `Current local ISO timestamp: ${params.currentTimeIso}.`,
    `User's Personal Memory Entries:\n${memoryText}`,
    `User's Active Reminders:\n${reminderText}`,
    `When the user asks to set a reminder, mark a reminder done, explicitly save/update/delete/clear personal memory, or toggle a supported setting, call the appropriate tool function immediately.`,
  ].join('\n\n');
}

function normalizeConversationContents(
  history: ClientHistoryItem[],
  latestMessage: string
): Content[] {
  const rawTurns: Array<{ role: 'user' | 'model'; text: string }> = [];

  for (const item of history.slice(-14)) {
    const cleanText = typeof item?.text === 'string' ? item.text.trim() : '';
    if (!cleanText) continue;
    rawTurns.push({
      role: item.role === 'assistant' ? 'model' : 'user',
      text: cleanText,
    });
  }

  rawTurns.push({
    role: 'user',
    text: latestMessage.trim(),
  });

  // Drop any leading model turn and merge consecutive same-role turns
  const merged: Content[] = [];
  for (const turn of rawTurns) {
    if (merged.length === 0 && turn.role === 'model') {
      continue;
    }
    const prev = merged[merged.length - 1];
    if (prev && prev.role === turn.role && prev.parts?.[0]?.text) {
      prev.parts[0].text = `${prev.parts[0].text}\n${turn.text}`;
    } else {
      merged.push({
        role: turn.role,
        parts: [{ text: turn.text }],
      });
    }
  }

  return merged;
}

function classifyGeminiError(error: unknown): { status: number; message: string } {
  let rawMessage =
    error instanceof Error ? error.message : 'Unexpected server error calling Gemini API.';
  try {
    const parsed = JSON.parse(rawMessage) as { error?: { message?: string; code?: number } };
    if (parsed?.error?.message) {
      rawMessage = parsed.error.message;
    }
  } catch {
    // Keep original message
  }

  const lower = rawMessage.toLowerCase();
  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403') || lower.includes('401')) {
    return {
      status: 401,
      message: 'Gemini API credentials are invalid or unauthorized. Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      message: 'Gemini API quota exceeded. Please wait briefly or select a billed key in Settings > Secrets.',
    };
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return {
      status: 502,
      message: `Configured Gemini model is unavailable: ${rawMessage}`,
    };
  }
  return {
    status: 502,
    message: rawMessage,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  const extraAllowedOrigins = new Set(
    (process.env.CORS_ALLOWED_ORIGINS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );

  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (
      origin &&
      (origin === 'https://localhost' ||
        origin === 'http://localhost' ||
        origin === 'capacitor://localhost' ||
        origin.startsWith('http://localhost:') ||
        origin.startsWith('https://localhost:') ||
        origin.endsWith('.run.app') ||
        extraAllowedOrigins.has(origin))
    ) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    } else if (!origin) {
      res.setHeader('Access-Control-Allow-Origin', '*');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'online',
      geminiConfigured: Boolean(
        process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
      ),
      timestamp: new Date().toISOString(),
    });
  });

  const weatherCache = new Map<string, { expiresAt: number; data: unknown }>();
  const WEATHER_CODE_LABELS: Record<number, string> = {
    0: 'Clear Sky',
    1: 'Mainly Clear',
    2: 'Partly Cloudy',
    3: 'Overcast',
    45: 'Fog',
    48: 'Rime Fog',
    51: 'Light Drizzle',
    53: 'Moderate Drizzle',
    55: 'Dense Drizzle',
    61: 'Light Rain',
    63: 'Moderate Rain',
    65: 'Heavy Rain',
    71: 'Light Snow',
    73: 'Moderate Snow',
    75: 'Heavy Snow',
    80: 'Rain Showers',
    81: 'Heavy Showers',
    82: 'Violent Showers',
    95: 'Thunderstorm',
    96: 'Thunderstorm Hail',
    99: 'Severe Storm',
  };

  app.get('/api/system/weather', async (req, res) => {
    try {
      const latParam = typeof req.query.lat === 'string' ? parseFloat(req.query.lat) : NaN;
      const lonParam = typeof req.query.lon === 'string' ? parseFloat(req.query.lon) : NaN;
      const cityParam = typeof req.query.city === 'string' ? req.query.city.trim() : '';

      let lat = latParam;
      let lon = lonParam;
      let locationName = cityParam || 'Local Coordinates';

      if ((!Number.isFinite(lat) || !Number.isFinite(lon)) && cityParam) {
        const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
          cityParam
        )}&count=1&language=en&format=json`;
        const geoResp = await fetch(geoUrl, { signal: AbortSignal.timeout(6000) });
        if (!geoResp.ok) {
          res.status(502).json({ error: 'Geocoding service unavailable.' });
          return;
        }
        const geoData = (await geoResp.json()) as {
          results?: Array<{
            latitude: number;
            longitude: number;
            name: string;
            admin1?: string;
            country_code?: string;
          }>;
        };
        const hit = geoData.results?.[0];
        if (!hit) {
          res.status(404).json({ error: `City "${cityParam}" not found.` });
          return;
        }
        lat = hit.latitude;
        lon = hit.longitude;
        locationName = [hit.name, hit.admin1 || hit.country_code].filter(Boolean).join(', ');
      }

      if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
        res.status(400).json({ error: 'Coordinates (lat, lon) or city name required.' });
        return;
      }

      const cacheKey = `${lat.toFixed(2)},${lon.toFixed(2)}`;
      const cached = weatherCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        res.json(cached.data);
        return;
      }

      const forecastUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m&timezone=auto`;
      const wxResp = await fetch(forecastUrl, { signal: AbortSignal.timeout(7000) });
      if (!wxResp.ok) {
        res.status(502).json({ error: 'Weather service unavailable.' });
        return;
      }

      const wxJson = (await wxResp.json()) as {
        current?: {
          temperature_2m?: number;
          relative_humidity_2m?: number;
          apparent_temperature?: number;
          is_day?: number;
          weather_code?: number;
          wind_speed_10m?: number;
        };
        timezone?: string;
      };

      const cur = wxJson.current;
      if (!cur || typeof cur.temperature_2m !== 'number') {
        res.status(502).json({ error: 'Incomplete weather telemetry received.' });
        return;
      }

      const code = typeof cur.weather_code === 'number' ? cur.weather_code : 0;
      const payload = {
        locationName:
          locationName === 'Local Coordinates' && wxJson.timezone
            ? wxJson.timezone.split('/').pop()?.replace(/_/g, ' ') || locationName
            : locationName,
        temperatureC: cur.temperature_2m,
        feelsLikeC:
          typeof cur.apparent_temperature === 'number'
            ? cur.apparent_temperature
            : cur.temperature_2m,
        humidity:
          typeof cur.relative_humidity_2m === 'number' ? cur.relative_humidity_2m : null,
        windKmh: typeof cur.wind_speed_10m === 'number' ? cur.wind_speed_10m : null,
        weatherCode: code,
        condition: WEATHER_CODE_LABELS[code] || 'Clear',
        isDay: cur.is_day !== 0,
        updatedAt: new Date().toISOString(),
      };

      weatherCache.set(cacheKey, { expiresAt: Date.now() + 600_000, data: payload });
      res.json(payload);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to fetch real weather data.',
      });
    }
  });

  app.get('/api/system/telemetry', async (_req, res) => {
    const osMod = await import('os');
    const totalMemMb = Math.round(osMod.totalmem() / (1024 * 1024));
    const freeMemMb = Math.round(osMod.freemem() / (1024 * 1024));
    res.json({
      totalMemMb,
      freeMemMb,
      usedMemMb: Math.max(0, totalMemMb - freeMemMb),
      cpuCount: osMod.cpus().length,
      loadAvg1m: Number((osMod.loadavg()[0] || 0).toFixed(2)),
      uptimeSec: Math.round(osMod.uptime()),
      timestamp: new Date().toISOString(),
    });
  });

  const ttsCache = new Map<
    string,
    { audioBase64: string; voiceName: string; model: string }
  >();
  const TTS_CACHE_MAX = 80;
  let ttsQuotaCooldownUntil = 0;

  app.post('/api/jarvis/tts', async (req, res) => {
    const client = getTtsClient();
    if (!client) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server.',
      });
      return;
    }

    try {
      const { text, voicePersona, hindiVoicePersona, language } = req.body as {
        text?: string;
        voicePersona?: string;
        hindiVoicePersona?: string;
        language?: string;
      };

      const cleanText = typeof text === 'string' ? text.trim() : '';
      if (!cleanText) {
        res.status(400).json({ error: 'Text is required for speech synthesis.' });
        return;
      }

      const clippedText = (() => {
        if (cleanText.length <= 950) return cleanText;
        const slice = cleanText.slice(0, 950);
        const lastEnd = Math.max(
          slice.lastIndexOf('.'),
          slice.lastIndexOf('!'),
          slice.lastIndexOf('?'),
          slice.lastIndexOf('।')
        );
        return lastEnd > 240 ? slice.slice(0, lastEnd + 1) : slice;
      })();

      const allowedMaleVoices = new Set(['Fenrir', 'Puck', 'Charon']);
      const selectedVoiceName =
        voicePersona && allowedMaleVoices.has(voicePersona)
          ? voicePersona
          : 'Fenrir';

      const englishLiveVoiceMap: Record<string, string> = {
        Fenrir: 'en-in-podcaster-7',
        Puck: 'en-in-commercial-9',
        Charon: 'en-in-storyteller-11',
      };

      const hindiLiveVoiceMap: Record<string, string> = {
        Fenrir: 'en-in-podcaster-7',
        Puck: 'hi-in-csagent-11',
        Charon: 'hi-in-advisor-11',
        'en-in-podcaster-7': 'en-in-podcaster-7',
        'hi-in-csagent-11': 'hi-in-csagent-11',
        'hi-in-advisor-11': 'hi-in-advisor-11',
        // Migrate legacy regional IDs to crisp urban Indian male voices
        'hi-in-concierge-5': 'en-in-podcaster-7',
        'hi-in-commercial-9': 'hi-in-csagent-11',
        'hi-in-techagent-12': 'hi-in-advisor-11',
      };

      const isHindiOrHinglish =
        language === 'hi-IN' ||
        /[\u0900-\u097F]/.test(clippedText) ||
        /\b(namaste|kaise|hain|kya|hai|karo|bhai|aap|haan|nahi|theek|accha|yaad|chalo|bataiye|batao|mera|meri|hoon|hun|shukriya|dhanyawad)\b/i.test(
          clippedText
        );

      const rawSelectedLiveVoice = isHindiOrHinglish
        ? hindiLiveVoiceMap[hindiVoicePersona || ''] ||
          hindiLiveVoiceMap[selectedVoiceName] ||
          'en-in-podcaster-7'
        : englishLiveVoiceMap[selectedVoiceName] || 'en-in-podcaster-7';

      const ALLOWED_MALE_LIVE_VOICES = new Set([
        'en-in-podcaster-7',
        'en-in-commercial-9',
        'en-in-storyteller-11',
        'hi-in-csagent-11',
        'hi-in-advisor-11',
      ]);
      const selectedLiveVoice = ALLOWED_MALE_LIVE_VOICES.has(rawSelectedLiveVoice)
        ? rawSelectedLiveVoice
        : 'en-in-podcaster-7';

      const cacheKey = `${selectedLiveVoice}|${isHindiOrHinglish ? 'hi' : 'en'}|${clippedText}`;
      const cached = ttsCache.get(cacheKey);
      if (cached) {
        res.json({
          audioBase64: cached.audioBase64,
          mimeType: 'audio/wav',
          voiceName: cached.voiceName,
          model: cached.model,
          cached: true,
        });
        return;
      }

      let base64Audio = '';
      let usedModel = 'gemini-4-live';
      let lastError: unknown = null;

      // Primary: authentic cool young Indian male human voice via Gemini Live API (single fast attempt, then Gemini 3.8 TTS fallback)
      try {
        base64Audio = await synthesizeViaLiveMaleVoice(
          client,
          clippedText,
          selectedLiveVoice,
          isHindiOrHinglish
        );
      } catch (liveErr) {
        lastError = liveErr;
      }

      // Secondary fallback: Gemini 3.8 TTS if Live failed and TTS isn't in quota cooldown
      const now = Date.now();
      if (!base64Audio && now >= ttsQuotaCooldownUntil) {
        const stylePrompt = isHindiOrHinglish
          ? 'Cool, smart, charismatic young Indian adult male personal assistant speaking Hindi and Hinglish naturally and fluently like a real human being with warm confidence, smooth conversational pacing, subtle natural pauses, and crisp masculine articulation—never female, never robotic or monotone.'
          : 'Cool, smart, charismatic young Indian adult male personal assistant speaking naturally and fluently like a real human being—medium-deep masculine pitch, relaxed confidence, natural vocal inflection and breathing, conversational warmth, crisp clarity, never female, never robotic or stiff.';

        const ttsModels = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'];
        for (const modelName of ttsModels) {
          try {
            const response = await client.models.generateContent({
              model: modelName,
              contents: [
                {
                  role: 'user',
                  parts: [
                    {
                      text: clippedText,
                      speechMetadata: {
                        style: stylePrompt,
                      },
                    },
                  ],
                },
              ],
              config: {
                responseModalities: ['AUDIO'],
                speechConfig: {
                  voiceConfig: {
                    prebuiltVoiceConfig: { voiceName: selectedVoiceName },
                  },
                },
              },
            });

            const audioData =
              response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
            if (audioData) {
              base64Audio = audioData;
              usedModel = modelName;
              break;
            }
          } catch (err) {
            lastError = err;
            const classifiedErr = classifyGeminiError(err);
            if (classifiedErr.status === 429 || classifiedErr.status === 401) {
              if (classifiedErr.status === 429) {
                ttsQuotaCooldownUntil = Date.now() + 180_000;
              }
              break;
            }
          }
        }
      }

      if (!base64Audio) {
        if (lastError) throw lastError;
        res.status(502).json({ error: 'No audio returned by voice engine.' });
        return;
      }

      if (ttsCache.size >= TTS_CACHE_MAX) {
        const firstKey = ttsCache.keys().next().value;
        if (firstKey) ttsCache.delete(firstKey);
      }
      ttsCache.set(cacheKey, {
        audioBase64: base64Audio,
        voiceName: selectedLiveVoice,
        model: usedModel,
      });

      res.json({
        audioBase64: base64Audio,
        mimeType: 'audio/wav',
        voiceName: selectedLiveVoice,
        model: usedModel,
      });
    } catch (error) {
      const classified = classifyGeminiError(error);
      if (classified.status === 429) {
        const retryAfterSeconds = 180;
        ttsQuotaCooldownUntil = Date.now() + retryAfterSeconds * 1000;
        console.warn('Gemini TTS rate-limited (cooldown 180s):', classified.message);
        res.setHeader('Retry-After', String(retryAfterSeconds));
        res.status(429).json({
          error: classified.message,
          quotaExceeded: true,
          retryAfterSeconds,
        });
        return;
      }
      console.error('Gemini TTS error:', classified.message);
      res.status(classified.status).json({
        error: classified.message,
      });
    }
  });

  let hydrogenQuotaCooldownUntil = 0;

  function executeJarvisToolCalls(
    functionCalls: Array<{ id?: string; name?: string; args?: Record<string, unknown> }>,
    actions: ExecutedAction[]
  ) {
    return functionCalls.map((call) => {
      const rawArgs = (call.args ?? {}) as Record<string, unknown>;
      const args: Record<string, string> = {};
      for (const [k, v] of Object.entries(rawArgs)) {
        args[k] = v == null ? '' : String(v);
      }
      let actionResult: Record<string, string | boolean> = { ok: true };

      if (call.name === 'create_reminder') {
        const title = args.title || 'Untitled Reminder';
        const dueAt = args.dueAt || new Date(Date.now() + 3600_000).toISOString();
        const priority =
          args.priority === 'high' || args.priority === 'urgent' ? args.priority : 'normal';
        actions.push({
          type: 'create_reminder',
          payload: { title, dueAt, priority },
          summary: `Scheduled reminder: ${title}`,
        });
        actionResult = { ok: true, title, dueAt, priority };
      } else if (call.name === 'complete_reminder') {
        const query = args.query || '';
        actions.push({
          type: 'complete_reminder',
          payload: { query },
          summary: `Completed reminder matching "${query}"`,
        });
        actionResult = { ok: true, query };
      } else if (call.name === 'save_memory' || call.name === 'update_memory') {
        const rawKey = (args.key || 'fact')
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .replace(/^_+|_+$/g, '');
        const key = rawKey || 'fact';
        const value = (args.value || args.fact || '').trim();
        const category = args.category || 'Facts';
        const fact = (args.fact || `${key.replace(/_/g, ' ')}: ${value}`).trim();
        const sensitiveConfirmed = args.sensitiveConfirmed === 'true';

        if (value && isServerSensitiveMemory(key, value) && !sensitiveConfirmed) {
          actionResult = {
            ok: false,
            blocked: true,
            reason:
              'Sensitive personal information detected. Ask the user for explicit confirmation before storing it.',
          };
        } else if (value) {
          const isUpdate = call.name === 'update_memory';
          actions.push({
            type: isUpdate ? 'update_memory' : 'save_memory',
            payload: { key, value, category, fact },
            summary: `${isUpdate ? 'Updated' : 'Saved'} memory (${key} = ${value})`,
          });
          actionResult = { ok: true, key, value, category, fact };
        }
      } else if (call.name === 'delete_memory') {
        const key = (args.key || '').trim();
        const query = (args.query || key).trim();
        actions.push({
          type: 'delete_memory',
          payload: { key, query },
          summary: `Deleted memory (${key || query})`,
        });
        actionResult = { ok: true, key, query };
      } else if (call.name === 'clear_memory') {
        if (args.confirmed === 'true') {
          actions.push({
            type: 'clear_memory',
            payload: { confirmed: true },
            summary: 'Cleared all stored memories',
          });
          actionResult = { ok: true, cleared: true };
        } else {
          actionResult = { ok: false, cleared: false };
        }
      } else if (call.name === 'update_setting') {
        const settingKey = args.settingKey || '';
        const value = args.value || '';
        actions.push({
          type: 'update_setting',
          payload: { settingKey, value },
          summary: `Updated ${settingKey} to ${value}`,
        });
        actionResult = { ok: true, settingKey, value };
      } else if (call.name === 'launch_app') {
        const appName = args.appName || '';
        if (appName) {
          actions.push({
            type: 'launch_app',
            payload: { appName },
            summary: `Launched ${appName}`,
          });
        }
        actionResult = { ok: true, appName };
      } else if (call.name === 'initiate_call') {
        const phoneNumber = args.phoneNumber || '';
        const contactLabel = args.contactLabel || '';
        const direct = args.direct === 'true';
        const confirmed = args.confirmed === 'true';
        if (!confirmed) {
          actionResult = {
            ok: false,
            confirmationRequired: true,
            reason: 'Explicit user confirmation is required before calling or opening the dialer.',
          };
        } else if (phoneNumber) {
          actions.push({
            type: 'initiate_call',
            payload: { phoneNumber, contactLabel, direct, confirmed: true },
            summary: `Calling ${contactLabel || phoneNumber}`,
          });
          actionResult = { ok: true, phoneNumber, contactLabel, direct };
        }
      } else if (call.name === 'send_sms') {
        const phoneNumber = args.phoneNumber || '';
        const msgBody = args.message || '';
        const direct = args.direct === 'true';
        const confirmed = args.confirmed === 'true';
        if (!confirmed) {
          actionResult = {
            ok: false,
            confirmationRequired: true,
            reason: 'Explicit user confirmation is required before opening SMS composer or sending SMS.',
          };
        } else {
          actions.push({
            type: 'send_sms',
            payload: { phoneNumber, message: msgBody, direct, confirmed: true },
            summary: `SMS to ${phoneNumber || 'recipient'}`,
          });
          actionResult = { ok: true, phoneNumber, message: msgBody, direct };
        }
      } else if (call.name === 'whatsapp_action') {
        const mode = (args.mode || 'open').toLowerCase();
        const phoneNumber = args.phoneNumber || '';
        const contactLabel = args.contactLabel || '';
        const message = args.message || '';
        const confirmed = args.confirmed === 'true';
        if (mode === 'send_message' && !confirmed) {
          actionResult = {
            ok: false,
            confirmationRequired: true,
            reason:
              'Ask the user to confirm the recipient and message text before calling whatsapp_action with mode="send_message" and confirmed="true".',
          };
        } else {
          actions.push({
            type: 'whatsapp_action',
            payload: { mode, phoneNumber, contactLabel, message, confirmed },
            summary:
              mode === 'send_message'
                ? `Prepared WhatsApp message${contactLabel ? ` for ${contactLabel}` : ''}`
                : 'Opened WhatsApp',
          });
          actionResult = { ok: true, mode, phoneNumber, contactLabel, message };
        }
      } else if (call.name === 'youtube_action') {
        const mode = (args.mode || 'open').toLowerCase();
        const query = args.query || '';
        actions.push({
          type: 'youtube_action',
          payload: { mode, query },
          summary:
            mode === 'search'
              ? `Searched YouTube for "${query}"`
              : mode === 'shorts'
              ? 'Opened YouTube Shorts'
              : 'Opened YouTube',
        });
        actionResult = { ok: true, mode, query };
      } else if (call.name === 'media_control') {
        const action = (args.action || 'play').toLowerCase();
        const app = (args.app || 'any').toLowerCase();
        const query = args.query || '';
        actions.push({
          type: 'media_control',
          payload: { action, app, query },
          summary:
            action === 'play_query' && query
              ? `Playing "${query}" on ${app === 'spotify' ? 'Spotify' : 'media player'}`
              : `Media control (${app}: ${action})`,
        });
        actionResult = { ok: true, action, app, query };
      } else if (call.name === 'request_permission') {
        const permission = (args.permission || '').toLowerCase();
        if (['contacts', 'call', 'sms', 'camera'].includes(permission)) {
          actions.push({
            type: 'request_permission',
            payload: { permission },
            summary: `Requested Android ${permission} permission`,
          });
          actionResult = { ok: true, permission };
        } else {
          actionResult = { ok: false, reason: 'Unsupported permission name.' };
        }
      } else if (call.name === 'device_control') {
        const controlType = args.controlType || '';
        const value = args.value || '';
        actions.push({
          type: 'device_control',
          payload: { controlType, value },
          summary: `Device control (${controlType}: ${value})`,
        });
        actionResult = { ok: true, controlType, value };
      }

      return {
        id: call.id,
        name: call.name || '',
        response: { result: actionResult },
      };
    });
  }

  async function chatViaGeminiLive(params: {
    client: GoogleGenAI;
    contents: Content[];
    systemInstruction: string;
    tools: typeof webAssistantTools;
  }): Promise<{ reply: string; actions: ExecutedAction[] }> {
    const actions: ExecutedAction[] = [];
    let transcript = '';
    let settled = false;
    let awaitingToolReply = false;
    let sessionRef: Awaited<ReturnType<GoogleGenAI['live']['connect']>> | null = null;

    let firstActivityTimer: ReturnType<typeof setTimeout> | null = null;
    let idleTimer: ReturnType<typeof setTimeout> | null = null;
    let hardTimer: ReturnType<typeof setTimeout> | null = null;

    await new Promise<void>((resolve, reject) => {
      const clearTimers = () => {
        if (firstActivityTimer) clearTimeout(firstActivityTimer);
        if (idleTimer) clearTimeout(idleTimer);
        if (hardTimer) clearTimeout(hardTimer);
        firstActivityTimer = null;
        idleTimer = null;
        hardTimer = null;
      };

      const finish = () => {
        if (settled) return;
        settled = true;
        clearTimers();
        try {
          sessionRef?.close();
        } catch {
          // Ignore close error
        }
        resolve();
      };

      const fail = (err: unknown) => {
        if (settled) return;
        settled = true;
        clearTimers();
        try {
          sessionRef?.close();
        } catch {
          // Ignore close error
        }
        if (transcript.trim() || actions.length > 0) {
          resolve();
        } else {
          reject(err instanceof Error ? err : new Error(String(err)));
        }
      };

      const resetIdleTimer = () => {
        if (idleTimer) clearTimeout(idleTimer);
        idleTimer = setTimeout(() => {
          if ((transcript.trim() || actions.length > 0) && !awaitingToolReply) {
            finish();
          }
        }, 4_000);
      };

      firstActivityTimer = setTimeout(() => {
        if (!settled && !transcript.trim() && actions.length === 0) {
          fail(new Error('Gemini Live chat timed out waiting for initial response.'));
        }
      }, 10_000);

      hardTimer = setTimeout(() => {
        if (!settled) {
          if (transcript.trim() || actions.length > 0) {
            finish();
          } else {
            fail(new Error('Gemini Live chat timed out.'));
          }
        }
      }, 35_000);

      void params.client.live
        .connect({
          model: 'gemini-4-live',
          config: {
            responseModalities: [Modality.AUDIO],
            outputAudioTranscription: {},
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: 'en-in-podcaster-7' },
              },
            },
            tools: params.tools,
            systemInstruction: params.systemInstruction,
          },
          callbacks: {
            onmessage: (message) => {
              let hasActivity = false;
              if (message.serverContent?.outputTranscription?.text) {
                transcript += message.serverContent.outputTranscription.text;
                awaitingToolReply = false;
                hasActivity = true;
              }
              if ((message.serverContent?.modelTurn?.parts?.length ?? 0) > 0) {
                hasActivity = true;
              }
              const calls = message.toolCall?.functionCalls;
              if (calls && calls.length > 0) {
                awaitingToolReply = true;
                hasActivity = true;
                const responses = executeJarvisToolCalls(calls, actions);
                try {
                  sessionRef?.sendToolResponse({ functionResponses: responses });
                } catch {
                  // Ignore sendToolResponse errors after close
                }
              }
              if (hasActivity) {
                if (firstActivityTimer) {
                  clearTimeout(firstActivityTimer);
                  firstActivityTimer = null;
                }
                resetIdleTimer();
              }
              if (message.serverContent?.turnComplete && !awaitingToolReply) {
                finish();
              }
            },
            onerror: (err) => fail(err),
            onclose: () => {
              if (transcript.trim() || actions.length > 0) {
                finish();
              } else {
                fail(new Error('Gemini Live chat closed before replying.'));
              }
            },
          },
        })
        .then((session) => {
          sessionRef = session;
          if (settled) {
            session.close();
            return;
          }
          session.sendClientContent({
            turns: params.contents,
            turnComplete: true,
          });
        })
        .catch(fail);
    });

    const cleanReply =
      transcript.trim() || actions.map((a) => a.summary).join(' ').trim();
    if (!cleanReply) {
      throw new Error('Gemini Live returned an empty reply.');
    }
    return { reply: cleanReply, actions };
  }

  app.post('/api/jarvis/chat', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    try {
      const {
        message,
        history = [],
        memories = [],
        reminders = [],
        userName = 'Sir',
        currentTimeIso = new Date().toISOString(),
        platform = 'web',
        androidContext,
      } = req.body as {
        message?: string;
        history?: ClientHistoryItem[];
        memories?: ClientMemory[];
        reminders?: ClientReminder[];
        userName?: string;
        currentTimeIso?: string;
        platform?: 'web' | 'android';
        androidContext?: AndroidDeviceContext;
      };

      if (!message || typeof message !== 'string' || !message.trim()) {
        res.status(400).json({ error: 'Message text is required.' });
        return;
      }

      const activePlatform: 'web' | 'android' =
        platform === 'android' ? 'android' : 'web';
      const activeTools =
        activePlatform === 'android' ? androidAssistantTools : webAssistantTools;

      const sanitizedAndroidContext: AndroidDeviceContext | undefined =
        activePlatform === 'android' && androidContext && typeof androidContext === 'object'
          ? {
              installedApps: Array.isArray(androidContext.installedApps)
                ? androidContext.installedApps
                    .filter((a): a is string => typeof a === 'string' && a.trim().length > 0)
                    .map((a) => a.trim().slice(0, 60))
                    .slice(0, 80)
                : [],
              contactsPermissionGranted: Boolean(androidContext.contactsPermissionGranted),
              callPermissionGranted: Boolean(androidContext.callPermissionGranted),
              smsPermissionGranted: Boolean(androidContext.smsPermissionGranted),
              cameraPermissionGranted: Boolean(androidContext.cameraPermissionGranted),
              matchedContacts: Array.isArray(androidContext.matchedContacts)
                ? androidContext.matchedContacts
                    .filter(
                      (c): c is AndroidContactMatch =>
                        Boolean(c) &&
                        typeof c.name === 'string' &&
                        typeof c.phoneNumber === 'string'
                    )
                    .map((c) => ({
                      name: c.name.trim().slice(0, 80),
                      phoneNumber: c.phoneNumber.replace(/[^+0-9]/g, '').slice(0, 24),
                    }))
                    .filter((c) => c.name.length > 0 && c.phoneNumber.length > 0)
                    .slice(0, 8)
                : [],
            }
          : undefined;

      const contents = normalizeConversationContents(history, message);

      const systemInstruction = formatSystemInstruction({
        userName,
        currentTimeIso,
        memories,
        reminders,
        platform: activePlatform,
        androidContext: sanitizedAndroidContext,
      });

      const callModelWithRetry = async (turnContents: Content[]) => {
        const now = Date.now();
        const modelsToTry: Array<{ model: string; level?: ThinkingLevel }> = [];
        if (now >= hydrogenQuotaCooldownUntil) {
          // Omit thinkingConfig on gemini-4-hydrogen so reasoning auto-scales cleanly with prompt complexity
          modelsToTry.push({ model: 'gemini-4-hydrogen' });
        }
        modelsToTry.push({ model: 'gemini-3.5-flash-lite', level: ThinkingLevel.LOW });

        let lastErr: unknown;
        for (let i = 0; i < modelsToTry.length; i++) {
          const { model, level } = modelsToTry[i];
          try {
            return await ai.models.generateContent({
              model,
              contents: turnContents,
              config: {
                systemInstruction,
                tools: activeTools,
                ...(level ? { thinkingConfig: { thinkingLevel: level } } : {}),
              },
            });
          } catch (err) {
            lastErr = err;
            const msg = err instanceof Error ? err.message : String(err);
            const is429 = msg.includes('429') || msg.toLowerCase().includes('quota') || msg.includes('RESOURCE_EXHAUSTED');
            if (is429 && model === 'gemini-4-hydrogen') {
              hydrogenQuotaCooldownUntil = Date.now() + 300_000;
            }
            const isTransient =
              is429 ||
              msg.includes('503') ||
              msg.includes('UNAVAILABLE') ||
              msg.includes('high demand');
            if (!isTransient || i === modelsToTry.length - 1) {
              throw err;
            }
            await new Promise((resolve) => setTimeout(resolve, 400));
          }
        }
        throw lastErr;
      };

      try {
        const firstResponse = await callModelWithRetry(contents);

        const actions: ExecutedAction[] = [];
        const functionCalls = firstResponse.functionCalls;

        if (functionCalls && functionCalls.length > 0) {
          const modelContent = firstResponse.candidates?.[0]?.content;
          const functionResponseParts = executeJarvisToolCalls(
            functionCalls,
            actions
          ).map((fn) => ({ functionResponse: fn }));

          if (modelContent) {
            const followUpResponse = await callModelWithRetry([
              ...contents,
              modelContent,
              {
                role: 'user',
                parts: functionResponseParts,
              },
            ]);

            const followUpReply =
              followUpResponse.text?.trim() ||
              actions.map((a) => a.summary).join(' ');

            if (!followUpReply) {
              res.status(502).json({
                error: 'Gemini returned an empty response. Please retry.',
              });
              return;
            }

            res.json({
              reply: followUpReply,
              actions,
            });
            return;
          }
        }

        const replyText = firstResponse.text?.trim();
        if (!replyText) {
          res.status(502).json({
            error: 'Gemini returned an empty response. Please retry.',
          });
          return;
        }

        res.json({
          reply: replyText,
          actions,
        });
        return;
      } catch (primaryErr) {
        const classifiedPrimary = classifyGeminiError(primaryErr);
        const rawPrimary =
          primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
        const canFallbackToLive =
          classifiedPrimary.status === 429 ||
          rawPrimary.includes('503') ||
          rawPrimary.includes('UNAVAILABLE') ||
          rawPrimary.includes('high demand');

        const liveClient = getTtsClient();
        if (!canFallbackToLive || !liveClient) {
          throw primaryErr;
        }

        const liveResult = await chatViaGeminiLive({
          client: liveClient,
          contents,
          systemInstruction,
          tools: activeTools,
        });

        res.json({
          reply: liveResult.reply,
          actions: liveResult.actions,
        });
        return;
      }
    } catch (error) {
      const classified = classifyGeminiError(error);
      console.error('Gemini API error:', classified.message);
      res.status(classified.status).json({
        error: classified.message,
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`J.A.R.V.I.S. server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
