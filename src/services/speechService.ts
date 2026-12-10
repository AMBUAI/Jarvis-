import type { PluginListenerHandle } from '@capacitor/core';
import type { JarvisSettings, SpeechLanguage } from '../types/jarvis';
import {
  NeuralTtsQuotaError,
  synthesizeJarvisSpeech,
} from './jarvisApi';
import { nativeBridge, type NativeVoiceDescriptor } from './nativeBridge';

export type VoiceGenderTag = 'male' | 'unknown';

export interface AnnotatedVoice {
  voice: SpeechSynthesisVoice;
  gender: VoiceGenderTag;
  score: number;
}

export interface VoiceInventory {
  englishVoices: AnnotatedVoice[];
  hindiVoices: AnnotatedVoice[];
  allVoices: AnnotatedVoice[];
  bestEnglish: AnnotatedVoice | null;
  bestHindi: AnnotatedVoice | null;
  hasMaleEnglish: boolean;
  hasMaleHindi: boolean;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

const MALE_VOICE_PATTERNS = [
  /\bmale\b/i,
  /\b(rishi|prabhat|madhur|hemant|amit|arjun|kabir|neel|rohan|vikram|karan|varun|ravi|aditya|siddharth|aarav|daniel|george|oliver|arthur|ryan|guy|andrew|brian|christopher|eric|roger|steffan|tony|davis|jason|liam|mark|david|james|william|alex|fred|thomas|edward|charles|henry|alfred|jarvis|aaron|matthew|joey|justin|stephen|russell|gordon|lee|albert|ralph|rocko|reed|eddy|grandpa|jacques|jorge|juan|google uk english male)\b/i,
  /en-in-x-ene/i,
  /en-in-x-end/i,
  /en-in-x-ahp/i,
  /hi-in-x-hid/i,
  /hi-in-x-hie/i,
  /en-gb-x-gbd/i,
  /en-gb-x-gbg/i,
  /en-gb-x-rjs/i,
  /en-us-x-iol/i,
  /en-us-x-iom/i,
  /en-us-x-tpd/i,
  /en-au-x-aud/i,
  /en-au-x-aue/i,
];

const FEMALE_VOICE_PATTERNS = [
  /\b(female|woman|girl|lady)\b/i,
  /\b(samantha|victoria|karen|moira|tessa|fiona|kate|serena|zira|hazel|susan|aria|jenny|michelle|ava|emma|sonia|libby|maisie|neerja|swara|kalpana|heera|lekha|veena|raveena|ravina|aditi|kajal|ananya|kanya|priya|shruti|meera|divya|tara|nisha|kavya|allison|catherine|nicky|joanna|kendra|kimberly|salli|amy|nicole|clara|molly|natasha|leah|emily|chloe|amber|ashley|cora|elizabeth|monica|sara|nancy|jane|kyoko|flo|grandma|sandy|shelley|kathy|siri|cortana|google us english|google uk english female|google hindi)\b/i,
  /google\s*हिन्दी/i,
  /google\s+english\s*\(india\)/i,
  /en-gb-x-gba/i,
  /en-gb-x-gbb/i,
  /en-gb-x-gbc/i,
  /en-gb-x-rja/i,
  /en-us-x-sfg/i,
  /en-us-x-iob/i,
  /en-us-x-iog/i,
  /en-us-x-tpc/i,
  /en-us-x-tpf/i,
  /en-au-x-aua/i,
  /en-au-x-aub/i,
  /en-au-x-auc/i,
  /en-in-x-ena/i,
  /en-in-x-enb/i,
  /en-in-x-enc/i,
  /hi-in-x-hia/i,
  /hi-in-x-hib/i,
  /hi-in-x-hic/i,
];

export function isFemaleVoice(voice: SpeechSynthesisVoice): boolean {
  const signature = `${voice.name} ${voice.voiceURI}`;
  return FEMALE_VOICE_PATTERNS.some((rx) => rx.test(signature));
}

export function classifyVoiceGender(voice: SpeechSynthesisVoice): VoiceGenderTag {
  const signature = `${voice.name} ${voice.voiceURI}`;
  if (MALE_VOICE_PATTERNS.some((rx) => rx.test(signature))) {
    return 'male';
  }
  return 'unknown';
}

function scoreVoice(
  voice: SpeechSynthesisVoice,
  targetLang: 'en' | 'hi',
  preferMale: boolean
): number {
  const gender = classifyVoiceGender(voice);
  const lang = voice.lang.toLowerCase();
  const sig = `${voice.name} ${voice.voiceURI}`.toLowerCase();

  let score = 0;

  if (preferMale) {
    if (gender === 'male') score += 450;
    else score += 40;
  }

  if (targetLang === 'en') {
    if (lang.startsWith('en-in')) score += 55;
    else if (lang.startsWith('en-gb')) score += 25;
    else if (lang.startsWith('en-us')) score += 20;
    else if (lang.startsWith('en')) score += 10;
  } else {
    if (lang === 'hi-in') score += 50;
    else if (lang.startsWith('hi')) score += 25;
  }

  if (/neural|natural|online|google|enhanced|premium/i.test(sig)) {
    score += 15;
  }
  if (/prabhat|madhur|rishi|hemant|arjun|kabir|neel|ravi|en-in-x-end|en-in-x-ene|hi-in-x-hid|hi-in-x-hie/i.test(sig)) {
    score += 35;
  } else if (/daniel|george|ryan|arthur|oliver|google uk english male/i.test(sig)) {
    score += 20;
  }
  if (voice.localService) {
    score += 5;
  }

  return score;
}

function getRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

function hasHindiOrHinglishCue(text: string): boolean {
  return (
    /[\u0900-\u097F]/.test(text) ||
    /\b(namaste|kaise|hain|kya|hai|karo|bhai|aap|haan|nahi|theek|accha|yaad|chalo|bataiye|batao|mera|meri|hoon|hun|shukriya|dhanyawad)\b/i.test(
      text
    )
  );
}

export function cleanTextForSpeech(raw: string): string {
  const withoutCode = raw
    .replace(/```[\s\S]*?```/g, ' Code example is shown on your screen. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^\s*[-*_]{3,}\s*$/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1');

  const lines = withoutCode
    .split(/\r?\n/)
    .map((line) => {
      let cleaned = line
        .replace(/^#+\s*/, '')
        .replace(/^\s*[-*•]\s+/, '')
        .replace(/\s+/g, ' ')
        .trim();

      if (!cleaned) return '';

      // Add a natural pause at the end of headings or bullet lines lacking terminal punctuation
      if (!/[.!?।,:;]$/.test(cleaned)) {
        cleaned = `${cleaned}.`;
      }
      return cleaned;
    })
    .filter(Boolean);

  return lines.join('\n').trim();
}

export function splitSpeechIntoChunks(
  rawText: string,
  maxChunkChars = 380
): string[] {
  const normalized = cleanTextForSpeech(rawText);
  if (!normalized) return [];

  const splitOversizedPiece = (piece: string): string[] => {
    if (piece.length <= maxChunkChars) return [piece];

    const out: string[] = [];
    // 1) Try splitting at sentence boundaries (. ! ? ।)
    const sentences = piece
      .split(/(?<=[.!?।])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);

    const pushSegmentSafe = (segment: string) => {
      if (segment.length <= maxChunkChars) {
        out.push(segment);
        return;
      }
      // 2) Try splitting long single sentence along clauses (, ; :)
      const clauses = segment
        .split(/(?<=[,;:])\s+/)
        .map((c) => c.trim())
        .filter(Boolean);

      let currentClauseChunk = '';
      const flushClauseChunk = () => {
        if (currentClauseChunk) {
          out.push(currentClauseChunk);
          currentClauseChunk = '';
        }
      };

      for (const clause of clauses) {
        if (clause.length > maxChunkChars) {
          flushClauseChunk();
          // 3) Last-resort split on word boundaries without losing any words
          const words = clause.split(/\s+/);
          let wordBuf = '';
          for (const word of words) {
            if (word.length > maxChunkChars) {
              if (wordBuf) {
                out.push(wordBuf);
                wordBuf = '';
              }
              for (let i = 0; i < word.length; i += maxChunkChars) {
                out.push(word.slice(i, i + maxChunkChars));
              }
              continue;
            }
            const next = wordBuf ? `${wordBuf} ${word}` : word;
            if (next.length > maxChunkChars) {
              if (wordBuf) out.push(wordBuf);
              wordBuf = word;
            } else {
              wordBuf = next;
            }
          }
          if (wordBuf) out.push(wordBuf);
          continue;
        }

        const candidate = currentClauseChunk
          ? `${currentClauseChunk} ${clause}`
          : clause;
        if (candidate.length > maxChunkChars) {
          flushClauseChunk();
          currentClauseChunk = clause;
        } else {
          currentClauseChunk = candidate;
        }
      }
      flushClauseChunk();
    };

    let currentSentenceChunk = '';
    for (const sentence of sentences) {
      if (sentence.length > maxChunkChars) {
        if (currentSentenceChunk) {
          out.push(currentSentenceChunk);
          currentSentenceChunk = '';
        }
        pushSegmentSafe(sentence);
        continue;
      }
      const candidate = currentSentenceChunk
        ? `${currentSentenceChunk} ${sentence}`
        : sentence;
      if (candidate.length > maxChunkChars) {
        if (currentSentenceChunk) out.push(currentSentenceChunk);
        currentSentenceChunk = sentence;
      } else {
        currentSentenceChunk = candidate;
      }
    }
    if (currentSentenceChunk) out.push(currentSentenceChunk);

    return out;
  };

  const segments = normalized
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const rawChunks: string[] = [];
  for (const seg of segments) {
    rawChunks.push(...splitOversizedPiece(seg));
  }

  // Merge adjacent short segments (such as a heading + opening sentence) up to maxChunkChars
  // for natural pacing without over-fragmenting TTS calls.
  const merged: string[] = [];
  for (const piece of rawChunks) {
    const prev = merged[merged.length - 1];
    if (
      prev &&
      prev.length < 220 &&
      prev.length + 1 + piece.length <= maxChunkChars
    ) {
      merged[merged.length - 1] = `${prev} ${piece}`;
    } else {
      merged.push(piece);
    }
  }

  return merged;
}

function resolveSpeechLanguage(
  cleanText: string,
  settings: JarvisSettings,
  languageOverride?: SpeechLanguage
): SpeechLanguage {
  if (languageOverride) return languageOverride;
  if (hasHindiOrHinglishCue(cleanText)) {
    return 'hi-IN';
  }
  return settings.speechLang || 'en-IN';
}

function toSyntheticVoice(desc: NativeVoiceDescriptor): SpeechSynthesisVoice {
  return {
    voiceURI: desc.name,
    name: desc.name,
    lang: desc.lang,
    localService: desc.localService,
    default: false,
  };
}

export interface AudioTelemetry {
  level: number;
  bands: number[];
}

const ZERO_BANDS = Array.from({ length: 16 }, () => 0);

interface SpeakCallbacks {
  languageOverride?: SpeechLanguage;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (errorMessage: string) => void;
}

class SpeechService {
  private recognition: SpeechRecognitionInstance | null = null;
  private currentUtterance: SpeechSynthesisUtterance | null = null;
  private isListening = false;
  private speechUnlocked = false;
  private audioUnlocked = false;
  private latestInterim = '';
  private emittedFinal = false;
  private activeOnFinal: ((transcript: string) => void) | null = null;
  private activeOnEnd: (() => void) | null = null;

  private neuralAudio: HTMLAudioElement | null = null;
  private currentAudioUrl: string | null = null;
  private ttsAbortController: AbortController | null = null;
  private activePlaybackToken = 0;
  private neuralAudioCache = new Map<string, { audioBase64: string; mimeType: string }>();
  private neuralQuotaCooldownUntil = 0;

  private audioContext: AudioContext | null = null;
  private analyserNode: AnalyserNode | null = null;
  private mediaSourceConnected = false;
  private analyserBins: Uint8Array<ArrayBuffer> | null = null;
  private telemetryRafId: number | null = null;
  private telemetryListeners = new Set<(telemetry: AudioTelemetry) => void>();

  private nativeVoicesCache: SpeechSynthesisVoice[] = [];
  private nativeSpeechListeners: PluginListenerHandle[] = [];
  private nativeTtsListeners: PluginListenerHandle[] = [];

  subscribeAudioTelemetry(listener: (telemetry: AudioTelemetry) => void): () => void {
    this.telemetryListeners.add(listener);
    return () => {
      this.telemetryListeners.delete(listener);
    };
  }

  private emitAudioTelemetry(level: number, bands: number[]): void {
    if (this.telemetryListeners.size === 0) return;
    const payload: AudioTelemetry = { level, bands };
    for (const cb of this.telemetryListeners) {
      cb(payload);
    }
  }

  private attachWebAudioAnalyser(audio: HTMLAudioElement): void {
    if (this.mediaSourceConnected || typeof window === 'undefined') return;
    // Never hijack <audio> through createMediaElementSource unless AudioContext is already running;
    // attaching a suspended AudioContext mutes HTMLAudioElement playback completely.
    if (!this.audioContext || this.audioContext.state !== 'running') {
      return;
    }

    try {
      const ctx = this.audioContext;
      const source = ctx.createMediaElementSource(audio);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.72;
      source.connect(analyser);
      analyser.connect(ctx.destination);
      this.analyserNode = analyser;
      this.analyserBins = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      this.mediaSourceConnected = true;
    } catch {
      // Fallback safely if WebView restricts MediaElementSource; audio continues untouched
      this.analyserNode = null;
      this.analyserBins = null;
    }
  }

  private startSpeakingTelemetry(mode: 'analyser' | 'cadence', playbackToken: number): void {
    this.stopSpeakingTelemetry(false);
    if (typeof window === 'undefined' || typeof requestAnimationFrame === 'undefined') {
      return;
    }

    let lastEmit = 0;
    const tick = (now: number) => {
      if (playbackToken !== this.activePlaybackToken) {
        this.emitAudioTelemetry(0, ZERO_BANDS);
        return;
      }

      if (typeof document !== 'undefined' && document.hidden) {
        this.telemetryRafId = requestAnimationFrame(tick);
        return;
      }

      // ~30fps sampling keeps Android WebView CPU & battery lean while staying crisp
      if (now - lastEmit >= 32) {
        lastEmit = now;

        if (mode === 'analyser' && this.analyserNode && this.analyserBins) {
          this.analyserNode.getByteFrequencyData(this.analyserBins);
          const count = this.analyserBins.length;
          const bands: number[] = [];
          let sum = 0;
          for (let i = 0; i < 16; i++) {
            const idx = Math.min(count - 1, Math.floor((i / 16) * (count * 0.78)));
            const norm = Math.min(1, (this.analyserBins[idx] || 0) / 215);
            bands.push(norm);
            sum += norm;
          }
          const avg = Math.min(1, (sum / 16) * 1.35);
          // Fallback cadence ripple if hardware muted or pre-buffer silent
          if (avg < 0.015 && this.neuralAudio && !this.neuralAudio.paused) {
            const t = now * 0.008;
            const softBands = Array.from({ length: 16 }, (_, b) =>
              Math.max(0.08, Math.min(0.6, 0.24 + 0.18 * Math.sin(t + b * 0.6)))
            );
            this.emitAudioTelemetry(0.28, softBands);
          } else {
            this.emitAudioTelemetry(avg, bands);
          }
        } else {
          // Smooth vocal formant envelope when browser/Android native TTS owns the audio output
          const t = now * 0.0075;
          const bands = Array.from({ length: 16 }, (_, i) => {
            const centerBias = 1 - Math.abs(i - 7.5) / 9.5;
            const mod =
              0.42 +
              0.34 * Math.sin(t * (1.1 + (i % 3) * 0.25) + i * 0.65) +
              0.24 * Math.cos(t * 1.9 - i * 0.45);
            return Math.max(0.08, Math.min(1, mod * (0.45 + 0.55 * centerBias)));
          });
          const level =
            bands.reduce((acc, v) => acc + v, 0) / bands.length;
          this.emitAudioTelemetry(level, bands);
        }
      }

      this.telemetryRafId = requestAnimationFrame(tick);
    };

    this.telemetryRafId = requestAnimationFrame(tick);
  }

  private stopSpeakingTelemetry(resetZero = true): void {
    if (this.telemetryRafId !== null && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(this.telemetryRafId);
      this.telemetryRafId = null;
    }
    if (resetZero) {
      this.emitAudioTelemetry(0, ZERO_BANDS);
    }
  }

  getNeuralCooldownSeconds(): number {
    if (this.neuralQuotaCooldownUntil <= 0 && typeof sessionStorage !== 'undefined') {
      try {
        const stored = Number(sessionStorage.getItem('jarvis_neural_tts_cooldown_v2') || '0');
        if (stored > Date.now()) {
          this.neuralQuotaCooldownUntil = stored;
        }
      } catch {
        // Ignore restricted storage
      }
    }
    const remaining = this.neuralQuotaCooldownUntil - Date.now();
    return remaining > 0 ? Math.ceil(remaining / 1000) : 0;
  }

  private setNeuralCooldown(seconds: number): void {
    const until = Date.now() + Math.max(30, seconds) * 1000;
    this.neuralQuotaCooldownUntil = until;
    if (typeof sessionStorage !== 'undefined') {
      try {
        sessionStorage.setItem('jarvis_neural_tts_cooldown_v2', String(until));
      } catch {
        // Ignore
      }
    }
  }

  private ensureAudioElement(): HTMLAudioElement | null {
    if (typeof Audio === 'undefined') return null;
    if (!this.neuralAudio) {
      this.neuralAudio = new Audio();
      this.neuralAudio.preload = 'auto';
    }
    return this.neuralAudio;
  }

  private revokeCurrentAudioUrl(): void {
    if (this.currentAudioUrl) {
      URL.revokeObjectURL(this.currentAudioUrl);
      this.currentAudioUrl = null;
    }
  }

  isRecognitionSupported(): boolean {
    if (nativeBridge.isNativeAndroid()) return true;
    return getRecognitionCtor() !== null;
  }

  isSynthesisSupported(): boolean {
    if (nativeBridge.isNativeAndroid()) return true;
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  }

  unlockOnUserGesture(): void {
    if (typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        try {
          if (!this.audioContext) {
            this.audioContext = new AudioCtx();
          }
          if (this.audioContext.state === 'suspended') {
            void this.audioContext.resume().catch(() => undefined);
          }
        } catch {
          // Ignore AudioContext unlock restriction
        }
      }
    }

    if (!this.audioUnlocked && typeof Audio !== 'undefined') {
      try {
        const audio = this.ensureAudioElement();
        if (audio && audio.paused) {
          audio.muted = true;
          audio.src =
            'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
          void audio
            .play()
            .then(() => {
              audio.pause();
              audio.muted = false;
              this.audioUnlocked = true;
            })
            .catch(() => {
              audio.muted = false;
            });
        }
      } catch {
        // Ignore gesture unlock restrictions
      }
    }

    if (nativeBridge.isNativeAndroid()) return;
    if (!this.isSynthesisSupported()) return;
    try {
      window.speechSynthesis.resume();
      if (!this.speechUnlocked) {
        const primer = new SpeechSynthesisUtterance('');
        primer.volume = 0;
        window.speechSynthesis.speak(primer);
        this.speechUnlocked = true;
      }
    } catch {
      // Ignore browser restrictions
    }
  }

  async refreshNativeVoices(): Promise<SpeechSynthesisVoice[]> {
    if (!nativeBridge.isNativeAndroid()) {
      return this.getVoices();
    }
    try {
      const res = await nativeBridge.speech.getNativeVoices();
      this.nativeVoicesCache = res.voices
        .map(toSyntheticVoice)
        .filter((v) => !isFemaleVoice(v));
      return this.nativeVoicesCache;
    } catch {
      return this.nativeVoicesCache;
    }
  }

  getVoices(): SpeechSynthesisVoice[] {
    if (nativeBridge.isNativeAndroid()) {
      return this.nativeVoicesCache.filter((v) => !isFemaleVoice(v));
    }
    if (!this.isSynthesisSupported()) return [];
    return window.speechSynthesis.getVoices().filter((v) => !isFemaleVoice(v));
  }

  getVoiceInventory(_preferMale = true): VoiceInventory {
    const rawVoices = this.getVoices();

    const annotate = (
      list: SpeechSynthesisVoice[],
      langTarget: 'en' | 'hi'
    ): AnnotatedVoice[] =>
      list
        .map((voice) => ({
          voice,
          gender: classifyVoiceGender(voice),
          score: scoreVoice(voice, langTarget, true),
        }))
        .sort((a, b) => b.score - a.score);

    const englishRaw = rawVoices.filter((v) =>
      v.lang.toLowerCase().startsWith('en')
    );
    const hindiRaw = rawVoices.filter((v) =>
      v.lang.toLowerCase().startsWith('hi')
    );

    const englishVoices = annotate(englishRaw, 'en');
    const hindiVoices = annotate(hindiRaw, 'hi');
    const allVoices = annotate(rawVoices, 'en');

    const bestEnglish = englishVoices[0] ?? allVoices[0] ?? null;
    const bestHindi = hindiVoices[0] ?? null;

    return {
      englishVoices,
      hindiVoices,
      allVoices,
      bestEnglish,
      bestHindi,
      hasMaleEnglish: englishVoices.some((v) => v.gender === 'male'),
      hasMaleHindi: hindiVoices.some((v) => v.gender === 'male'),
    };
  }

  pickPreferredVoice(
    settings: JarvisSettings,
    text?: string,
    languageOverride?: SpeechLanguage
  ): SpeechSynthesisVoice | null {
    const voices = this.getVoices();
    if (voices.length === 0) return null;

    const hasHindiScript = Boolean(text && /[\u0900-\u097F]/.test(text));
    const preferHindi =
      languageOverride === 'hi-IN' ||
      hasHindiScript ||
      (!languageOverride && settings.speechLang === 'hi-IN');
    const inventory = this.getVoiceInventory(true);

    if (preferHindi) {
      if (settings.hindiVoiceURI) {
        const exactHi = voices.find((v) => v.voiceURI === settings.hindiVoiceURI);
        if (exactHi) {
          return exactHi;
        }
      }
      if (inventory.bestHindi) {
        return inventory.bestHindi.voice;
      }
    }

    const chosenEnglishUri = settings.englishVoiceURI || settings.voiceURI;
    if (chosenEnglishUri) {
      const exactEn = voices.find((v) => v.voiceURI === chosenEnglishUri);
      if (exactEn) {
        return exactEn;
      }
    }

    const bestConfirmedMale =
      inventory.englishVoices.find((v) => v.gender === 'male') ??
      inventory.allVoices.find((v) => v.gender === 'male') ??
      inventory.bestEnglish ??
      inventory.allVoices[0];

    return bestConfirmedMale ? bestConfirmedMale.voice : null;
  }

  private async delayPause(ms: number, playbackToken: number): Promise<boolean> {
    if (playbackToken !== this.activePlaybackToken) return false;
    await new Promise((resolve) => setTimeout(resolve, ms));
    return playbackToken === this.activePlaybackToken;
  }

  speak(
    text: string,
    settings: JarvisSettings,
    callbacks?: SpeakCallbacks
  ): void {
    const chunks = splitSpeechIntoChunks(text, 380);
    if (chunks.length === 0) {
      callbacks?.onEnd?.();
      return;
    }

    this.stopSpeaking();
    const playbackToken = ++this.activePlaybackToken;

    const fullClean = chunks.join(' ');
    const overallLanguage = resolveSpeechLanguage(
      fullClean,
      settings,
      callbacks?.languageOverride
    );
    const englishPersona = settings.neuralVoicePersona || 'Fenrir';
    const hindiPersona = settings.hindiVoicePersona || 'en-in-podcaster-7';
    const firstLang = hasHindiOrHinglishCue(chunks[0]) ? 'hi-IN' : overallLanguage;
    const firstPersona = firstLang === 'hi-IN' ? hindiPersona : englishPersona;
    const firstCacheKey = `${firstPersona}|${firstLang}|${chunks[0]}`;
    const hasFirstCachedClip = this.neuralAudioCache.has(firstCacheKey);
    const inCooldown = this.getNeuralCooldownSeconds() > 0;

    const shouldTryNeural =
      settings.neuralVoiceEnabled !== false &&
      !settings.simulateOffline &&
      (typeof navigator === 'undefined' || navigator.onLine !== false) &&
      typeof Audio !== 'undefined' &&
      (hasFirstCachedClip || !inCooldown);

    if (shouldTryNeural) {
      void this.playChunksWithNeuralVoice(
        chunks,
        0,
        overallLanguage,
        settings,
        playbackToken,
        callbacks,
        false
      );
      return;
    }

    void this.playChunksWithSystemEngine(
      chunks,
      0,
      overallLanguage,
      settings,
      playbackToken,
      callbacks,
      false
    );
  }

  private async fetchNeuralChunkAudio(
    chunkText: string,
    chunkLang: SpeechLanguage,
    settings: JarvisSettings,
    signal: AbortSignal
  ): Promise<{ audioBase64: string; mimeType: string }> {
    const englishPersona = settings.neuralVoicePersona || 'Fenrir';
    const hindiPersona = settings.hindiVoicePersona || 'en-in-podcaster-7';
    const cachePersona = chunkLang === 'hi-IN' ? hindiPersona : englishPersona;
    const cacheKey = `${cachePersona}|${chunkLang}|${chunkText}`;

    const cached = this.neuralAudioCache.get(cacheKey);
    if (cached) {
      return cached;
    }

    const result = await synthesizeJarvisSpeech({
      text: chunkText,
      voicePersona: englishPersona,
      hindiVoicePersona: hindiPersona,
      language: chunkLang,
      backendUrl: settings.backendUrl,
      signal,
    });

    const entry = {
      audioBase64: result.audioBase64,
      mimeType: result.mimeType || 'audio/wav',
    };

    if (this.neuralAudioCache.size >= 80) {
      const oldest = this.neuralAudioCache.keys().next().value;
      if (oldest) this.neuralAudioCache.delete(oldest);
    }
    this.neuralAudioCache.set(cacheKey, entry);

    return entry;
  }

  private playSingleNeuralClip(
    audioBase64: string,
    mimeType: string,
    settings: JarvisSettings,
    playbackToken: number,
    onFirstPlay: () => void,
    onPrefetchNext?: () => void
  ): Promise<'ended' | 'aborted'> {
    return new Promise((resolve, reject) => {
      if (playbackToken !== this.activePlaybackToken) {
        resolve('aborted');
        return;
      }

      const audio = this.ensureAudioElement();
      if (!audio) {
        reject(new Error('HTML Audio playback is unavailable.'));
        return;
      }

      try {
        const binary = atob(audioBase64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
        }

        const blob = new Blob([bytes], { type: mimeType });
        const objectUrl = URL.createObjectURL(blob);
        this.revokeCurrentAudioUrl();
        this.currentAudioUrl = objectUrl;

        let finished = false;
        const cleanup = () => {
          this.stopSpeakingTelemetry(true);
          audio.onplay = null;
          audio.onended = null;
          audio.onerror = null;
          if (this.currentAudioUrl === objectUrl) {
            this.revokeCurrentAudioUrl();
          }
        };

        this.attachWebAudioAnalyser(audio);
        if (this.audioContext && this.audioContext.state === 'suspended') {
          void this.audioContext.resume().catch(() => undefined);
        }

        audio.pause();
        audio.muted = false;
        audio.src = objectUrl;
        audio.volume = Math.min(1, Math.max(0, settings.speechVolume ?? 1));
        audio.playbackRate = Math.min(1.22, Math.max(0.88, settings.speechRate || 1.0));

        audio.onplay = () => {
          if (playbackToken !== this.activePlaybackToken) return;
          this.startSpeakingTelemetry(
            this.analyserNode ? 'analyser' : 'cadence',
            playbackToken
          );
          onFirstPlay();
          onPrefetchNext?.();
        };

        audio.onended = () => {
          if (finished) return;
          finished = true;
          cleanup();
          resolve(playbackToken === this.activePlaybackToken ? 'ended' : 'aborted');
        };

        audio.onerror = () => {
          if (finished) return;
          finished = true;
          cleanup();
          if (playbackToken !== this.activePlaybackToken) {
            resolve('aborted');
          } else {
            reject(new Error('Neural audio clip playback error.'));
          }
        };

        void audio.play().catch((err) => {
          if (finished) return;
          finished = true;
          cleanup();
          reject(err instanceof Error ? err : new Error(String(err)));
        });
      } catch (err) {
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    });
  }

  private async playChunksWithNeuralVoice(
    chunks: string[],
    startIndex: number,
    overallLanguage: SpeechLanguage,
    settings: JarvisSettings,
    playbackToken: number,
    callbacks: SpeakCallbacks | undefined,
    alreadyStarted: boolean
  ): Promise<void> {
    const controller = new AbortController();
    this.ttsAbortController = controller;

    let hasStarted = alreadyStarted;
    const emitStartOnce = () => {
      if (!hasStarted && playbackToken === this.activePlaybackToken) {
        hasStarted = true;
        callbacks?.onStart?.();
      }
    };

    const prefetched = new Map<
      number,
      Promise<{ audioBase64: string; mimeType: string }>
    >();

    const getChunkAudio = (idx: number) => {
      const existing = prefetched.get(idx);
      if (existing) return existing;
      const chunkLang: SpeechLanguage = hasHindiOrHinglishCue(chunks[idx])
        ? 'hi-IN'
        : overallLanguage;
      const req = this.fetchNeuralChunkAudio(
        chunks[idx],
        chunkLang,
        settings,
        controller.signal
      );
      prefetched.set(idx, req);
      return req;
    };

    try {
      for (let i = startIndex; i < chunks.length; i++) {
        if (playbackToken !== this.activePlaybackToken || controller.signal.aborted) {
          return;
        }

        if (this.getNeuralCooldownSeconds() > 0) {
          const chunkLang: SpeechLanguage = hasHindiOrHinglishCue(chunks[i])
            ? 'hi-IN'
            : overallLanguage;
          const persona =
            chunkLang === 'hi-IN'
              ? settings.hindiVoicePersona || 'en-in-podcaster-7'
              : settings.neuralVoicePersona || 'Fenrir';
          const cacheKey = `${persona}|${chunkLang}|${chunks[i]}`;
          if (!this.neuralAudioCache.has(cacheKey)) {
            await this.playChunksWithSystemEngine(
              chunks,
              i,
              overallLanguage,
              settings,
              playbackToken,
              callbacks,
              hasStarted
            );
            return;
          }
        }

        let clip: { audioBase64: string; mimeType: string };
        try {
          clip = await getChunkAudio(i);
          prefetched.delete(i);
        } catch (fetchErr) {
          if (fetchErr instanceof NeuralTtsQuotaError) {
            this.setNeuralCooldown(fetchErr.retryAfterSeconds);
          }
          if (playbackToken !== this.activePlaybackToken || controller.signal.aborted) {
            return;
          }
          // Seamlessly continue remaining chunks with browser / Android pure-male TTS
          await this.playChunksWithSystemEngine(
            chunks,
            i,
            overallLanguage,
            settings,
            playbackToken,
            callbacks,
            hasStarted
          );
          return;
        }

        if (playbackToken !== this.activePlaybackToken || controller.signal.aborted) {
          return;
        }

        const triggerNextPrefetch = () => {
          const nextIdx = i + 1;
          if (
            nextIdx < chunks.length &&
            !prefetched.has(nextIdx) &&
            this.getNeuralCooldownSeconds() === 0 &&
            !controller.signal.aborted
          ) {
            // Swallow background rejection cleanly until next loop iteration handles it
            void getChunkAudio(nextIdx).catch(() => undefined);
          }
        };

        try {
          const outcome = await this.playSingleNeuralClip(
            clip.audioBase64,
            clip.mimeType,
            settings,
            playbackToken,
            emitStartOnce,
            triggerNextPrefetch
          );
          if (outcome === 'aborted') return;
        } catch {
          if (playbackToken !== this.activePlaybackToken || controller.signal.aborted) {
            return;
          }
          await this.playChunksWithSystemEngine(
            chunks,
            i,
            overallLanguage,
            settings,
            playbackToken,
            callbacks,
            hasStarted
          );
          return;
        }

        if (i < chunks.length - 1) {
          const stillActive = await this.delayPause(85, playbackToken);
          if (!stillActive) return;
        }
      }

      if (playbackToken === this.activePlaybackToken) {
        callbacks?.onEnd?.();
      }
    } finally {
      if (this.ttsAbortController === controller) {
        this.ttsAbortController = null;
      }
    }
  }

  private speakSingleBrowserUtterance(
    cleanChunk: string,
    chunkLang: SpeechLanguage,
    settings: JarvisSettings,
    playbackToken: number,
    onFirstStart: () => void
  ): Promise<'ended' | 'aborted'> {
    return new Promise((resolve, reject) => {
      if (playbackToken !== this.activePlaybackToken) {
        resolve('aborted');
        return;
      }
      if (!this.isSynthesisSupported()) {
        reject(new Error('Text-to-Speech is not supported in this browser.'));
        return;
      }

      let voice = this.pickPreferredVoice(settings, cleanChunk, chunkLang);
      const hasHindiScript = /[\u0900-\u097F]/.test(cleanChunk);
      if (hasHindiScript && voice && !voice.lang.toLowerCase().startsWith('hi')) {
        const hiVoice = this.getVoiceInventory(true).bestHindi?.voice;
        if (hiVoice) {
          voice = hiVoice;
        }
      }

      if (!voice) {
        reject(
          new Error(
            'No offline male voice pack found on this device. Connect online for the pure male neural voice or install a male system voice pack.'
          )
        );
        return;
      }

      try {
        window.speechSynthesis.resume();
      } catch {
        // Ignore
      }

      const utterance = new SpeechSynthesisUtterance(cleanChunk);
      this.currentUtterance = utterance;
      utterance.voice = voice;
      utterance.lang = voice.lang;
      utterance.rate = Math.min(2, Math.max(0.6, settings.speechRate));
      utterance.pitch = Math.min(1.15, Math.max(0.55, settings.speechPitch));
      utterance.volume = Math.min(1, Math.max(0, settings.speechVolume ?? 1));

      let finished = false;
      // Workaround for Chrome SpeechSynthesis pausing on multi-sentence utterances
      const keepAliveTimer = window.setInterval(() => {
        if (finished || playbackToken !== this.activePlaybackToken) {
          window.clearInterval(keepAliveTimer);
          return;
        }
        try {
          if (window.speechSynthesis.paused) {
            window.speechSynthesis.resume();
          }
        } catch {
          // Ignore
        }
      }, 3000);

      const cleanup = () => {
        window.clearInterval(keepAliveTimer);
        if (this.currentUtterance === utterance) {
          this.currentUtterance = null;
        }
      };

      utterance.onstart = () => {
        if (playbackToken === this.activePlaybackToken) {
          onFirstStart();
        }
      };

      utterance.onend = () => {
        if (finished) return;
        finished = true;
        cleanup();
        resolve(playbackToken === this.activePlaybackToken ? 'ended' : 'aborted');
      };

      utterance.onerror = (event) => {
        if (finished) return;
        finished = true;
        cleanup();
        const errCode = (event as SpeechSynthesisErrorEvent | undefined)?.error;
        if (
          playbackToken !== this.activePlaybackToken ||
          errCode === 'interrupted' ||
          errCode === 'canceled'
        ) {
          resolve('aborted');
          return;
        }
        reject(
          new Error(`Text-to-Speech playback failed (${errCode || 'audio unavailable'}).`)
        );
      };

      window.speechSynthesis.speak(utterance);
    });
  }

  private async playChunksWithSystemEngine(
    chunks: string[],
    startIndex: number,
    overallLanguage: SpeechLanguage,
    settings: JarvisSettings,
    playbackToken: number,
    callbacks: SpeakCallbacks | undefined,
    alreadyStarted: boolean
  ): Promise<void> {
    if (nativeBridge.isNativeAndroid()) {
      await this.playChunksNativeAndroid(
        chunks,
        startIndex,
        overallLanguage,
        settings,
        playbackToken,
        callbacks,
        alreadyStarted
      );
      return;
    }

    if (!this.isSynthesisSupported()) {
      callbacks?.onError?.('Text-to-Speech is not supported in this browser.');
      return;
    }

    if (startIndex === 0 || !alreadyStarted) {
      try {
        window.speechSynthesis.cancel();
        window.speechSynthesis.resume();
      } catch {
        // Ignore
      }
    }

    let hasStarted = alreadyStarted;
    const emitStartOnce = () => {
      if (!hasStarted && playbackToken === this.activePlaybackToken) {
        hasStarted = true;
        callbacks?.onStart?.();
      }
      if (playbackToken === this.activePlaybackToken) {
        this.startSpeakingTelemetry('cadence', playbackToken);
      }
    };

    try {
      for (let i = startIndex; i < chunks.length; i++) {
        if (playbackToken !== this.activePlaybackToken) return;
        const chunkLang: SpeechLanguage = hasHindiOrHinglishCue(chunks[i])
          ? 'hi-IN'
          : overallLanguage;
        const outcome = await this.speakSingleBrowserUtterance(
          chunks[i],
          chunkLang,
          settings,
          playbackToken,
          emitStartOnce
        );
        if (outcome === 'aborted') {
          this.stopSpeakingTelemetry(true);
          return;
        }

        if (i < chunks.length - 1) {
          const stillActive = await this.delayPause(90, playbackToken);
          if (!stillActive) {
            this.stopSpeakingTelemetry(true);
            return;
          }
        }
      }

      this.stopSpeakingTelemetry(true);
      if (playbackToken === this.activePlaybackToken) {
        callbacks?.onEnd?.();
      }
    } catch (err) {
      this.stopSpeakingTelemetry(true);
      if (playbackToken === this.activePlaybackToken) {
        callbacks?.onError?.(
          err instanceof Error ? err.message : 'Text-to-Speech playback failed.'
        );
      }
    }
  }

  private async clearNativeTtsListeners(): Promise<void> {
    const list = [...this.nativeTtsListeners];
    this.nativeTtsListeners = [];
    await Promise.all(list.map((h) => h.remove().catch(() => undefined)));
  }

  private async speakSingleNativeChunk(
    cleanChunk: string,
    chunkLang: SpeechLanguage,
    settings: JarvisSettings,
    utteranceId: string,
    playbackToken: number,
    onFirstStart: () => void
  ): Promise<'ended' | 'aborted'> {
    await this.clearNativeTtsListeners();

    const preferredVoice = this.pickPreferredVoice(settings, cleanChunk, chunkLang);

    return new Promise<'ended' | 'aborted'>((resolve, reject) => {
      let settled = false;
      const done = (action: () => void) => {
        if (settled) return;
        settled = true;
        void this.clearNativeTtsListeners();
        action();
      };

      void (async () => {
        try {
          const startHandle = await nativeBridge.speech.addListener('onTtsStart', (ev) => {
            if (!ev.utteranceId || ev.utteranceId === utteranceId) {
              if (playbackToken === this.activePlaybackToken) {
                onFirstStart();
              }
            }
          });
          const doneHandle = await nativeBridge.speech.addListener('onTtsDone', (ev) => {
            if (!ev.utteranceId || ev.utteranceId === utteranceId) {
              done(() =>
                resolve(playbackToken === this.activePlaybackToken ? 'ended' : 'aborted')
              );
            }
          });
          const errHandle = await nativeBridge.speech.addListener('onTtsError', (ev) => {
            if (!ev.utteranceId || ev.utteranceId === utteranceId) {
              done(() => {
                if (playbackToken !== this.activePlaybackToken) {
                  resolve('aborted');
                } else {
                  reject(new Error(ev.message || 'Android TTS playback failed.'));
                }
              });
            }
          });

          if (playbackToken !== this.activePlaybackToken) {
            await Promise.all([
              startHandle.remove().catch(() => undefined),
              doneHandle.remove().catch(() => undefined),
              errHandle.remove().catch(() => undefined),
            ]);
            settled = true;
            resolve('aborted');
            return;
          }

          this.nativeTtsListeners.push(startHandle, doneHandle, errHandle);

          await nativeBridge.speech.speak({
            text: cleanChunk,
            voiceName: preferredVoice?.voiceURI || '',
            language: chunkLang,
            preferMale: true,
            rate: settings.speechRate,
            pitch: settings.speechPitch,
            volume: settings.speechVolume ?? 1,
            utteranceId,
          });
        } catch (err) {
          done(() =>
            reject(err instanceof Error ? err : new Error('Android TextToSpeech failed.'))
          );
        }
      })();
    });
  }

  private async playChunksNativeAndroid(
    chunks: string[],
    startIndex: number,
    overallLanguage: SpeechLanguage,
    settings: JarvisSettings,
    playbackToken: number,
    callbacks: SpeakCallbacks | undefined,
    alreadyStarted: boolean
  ): Promise<void> {
    let hasStarted = alreadyStarted;
    const emitStartOnce = () => {
      if (!hasStarted && playbackToken === this.activePlaybackToken) {
        hasStarted = true;
        callbacks?.onStart?.();
      }
      if (playbackToken === this.activePlaybackToken) {
        this.startSpeakingTelemetry('cadence', playbackToken);
      }
    };

    try {
      for (let i = startIndex; i < chunks.length; i++) {
        if (playbackToken !== this.activePlaybackToken) return;
        const chunkLang: SpeechLanguage = hasHindiOrHinglishCue(chunks[i])
          ? 'hi-IN'
          : overallLanguage;
        const utteranceId = `jarvis_${playbackToken}_${i}_${Date.now()}`;
        const outcome = await this.speakSingleNativeChunk(
          chunks[i],
          chunkLang,
          settings,
          utteranceId,
          playbackToken,
          emitStartOnce
        );
        if (outcome === 'aborted') {
          this.stopSpeakingTelemetry(true);
          return;
        }

        if (i < chunks.length - 1) {
          const stillActive = await this.delayPause(90, playbackToken);
          if (!stillActive) {
            this.stopSpeakingTelemetry(true);
            return;
          }
        }
      }

      this.stopSpeakingTelemetry(true);
      if (playbackToken === this.activePlaybackToken) {
        callbacks?.onEnd?.();
      }
    } catch (err) {
      this.stopSpeakingTelemetry(true);
      await this.clearNativeTtsListeners();
      if (playbackToken === this.activePlaybackToken) {
        callbacks?.onError?.(
          err instanceof Error ? err.message : 'Android TextToSpeech failed.'
        );
      }
    }
  }

  stopSpeaking(): void {
    this.activePlaybackToken++;
    this.stopSpeakingTelemetry(true);
    if (this.ttsAbortController) {
      this.ttsAbortController.abort();
      this.ttsAbortController = null;
    }
    if (this.neuralAudio) {
      try {
        this.neuralAudio.onplay = null;
        this.neuralAudio.onended = null;
        this.neuralAudio.onerror = null;
        this.neuralAudio.pause();
        this.neuralAudio.currentTime = 0;
      } catch {
        // Ignore
      }
    }
    this.revokeCurrentAudioUrl();

    if (nativeBridge.isNativeAndroid()) {
      void this.clearNativeTtsListeners();
      void nativeBridge.speech.stopSpeaking().catch(() => undefined);
      return;
    }
    if (!this.isSynthesisSupported()) return;
    this.currentUtterance = null;
    window.speechSynthesis.cancel();
  }

  async openTtsSettings(): Promise<void> {
    if (!nativeBridge.isNativeAndroid()) return;
    await nativeBridge.speech.openTtsSettings().catch(() => undefined);
  }

  startListening(options: {
    continuous?: boolean;
    lang?: string;
    preferOffline?: boolean;
    onInterim: (transcript: string) => void;
    onFinal: (transcript: string) => void;
    onError: (errorMessage: string) => void;
    onEnd: () => void;
    onRms?: (level: number) => void;
  }): boolean {
    if (nativeBridge.isNativeAndroid()) {
      this.activeOnFinal = options.onFinal;
      this.activeOnEnd = options.onEnd;
      void this.startNativeAndroidListening(options);
      return true;
    }

    const Ctor = getRecognitionCtor();
    if (!Ctor) {
      options.onError(
        'Voice recognition is not supported in this browser. Use Chrome on Android/Desktop, or type your command.'
      );
      return false;
    }

    this.stopListening(false);
    this.latestInterim = '';
    this.emittedFinal = false;
    this.activeOnFinal = options.onFinal;
    this.activeOnEnd = options.onEnd;

    const recognition = new Ctor();
    recognition.continuous = Boolean(options.continuous);
    recognition.interimResults = true;
    recognition.lang = options.lang || 'en-IN';

    recognition.onresult = (event) => {
      let interim = '';
      let finalChunk = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const transcript = result[0]?.transcript ?? '';
        if (result.isFinal) {
          finalChunk += transcript;
        } else {
          interim += transcript;
        }
      }

      if (interim.trim()) {
        this.latestInterim = interim.trim();
        options.onInterim(this.latestInterim);
      }

      if (finalChunk.trim()) {
        this.emittedFinal = true;
        this.latestInterim = '';
        options.onFinal(finalChunk.trim());
      }
    };

    recognition.onerror = (event) => {
      if (event.error === 'aborted') return;
      if (this.emittedFinal) return;
      if (
        (event.error === 'no-speech' || event.error === 'audio-capture') &&
        this.latestInterim.trim()
      ) {
        const captured = this.latestInterim.trim();
        this.latestInterim = '';
        this.emittedFinal = true;
        options.onFinal(captured);
        return;
      }
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        options.onError(
          'Microphone permission was blocked. Allow microphone access in browser settings or open the app in a standalone tab.'
        );
      } else if (event.error === 'no-speech') {
        options.onError('No speech detected. Tap the Arc Reactor and speak clearly.');
      } else if (event.error === 'audio-capture') {
        options.onError(
          'No microphone detected or another app is using the microphone.'
        );
      } else if (event.error === 'network') {
        options.onError(
          'Speech recognition network service is unreachable right now. Please type your command.'
        );
      } else {
        options.onError(`Voice input error: ${event.error}`);
      }
    };

    recognition.onend = () => {
      this.isListening = false;
      this.recognition = null;
      this.activeOnFinal = null;
      this.activeOnEnd = null;
      if (!this.emittedFinal && this.latestInterim.trim()) {
        const fallbackTranscript = this.latestInterim.trim();
        this.latestInterim = '';
        this.emittedFinal = true;
        options.onFinal(fallbackTranscript);
      }
      options.onEnd();
    };

    try {
      recognition.start();
      this.recognition = recognition;
      this.isListening = true;
      return true;
    } catch {
      this.activeOnFinal = null;
      this.activeOnEnd = null;
      options.onError('Unable to start microphone recognition.');
      return false;
    }
  }

  private async clearNativeSpeechListeners(): Promise<void> {
    const list = [...this.nativeSpeechListeners];
    this.nativeSpeechListeners = [];
    await Promise.all(list.map((h) => h.remove().catch(() => undefined)));
  }

  private async startNativeAndroidListening(options: {
    lang?: string;
    preferOffline?: boolean;
    onInterim: (transcript: string) => void;
    onFinal: (transcript: string) => void;
    onError: (errorMessage: string) => void;
    onEnd: () => void;
    onRms?: (level: number) => void;
  }): Promise<void> {
    try {
      await this.clearNativeSpeechListeners();
      this.latestInterim = '';
      this.emittedFinal = false;

      const interimHandle = await nativeBridge.speech.addListener(
        'onSpeechInterim',
        (ev) => {
          if (ev.transcript?.trim()) {
            this.latestInterim = ev.transcript.trim();
            options.onInterim(this.latestInterim);
          }
        }
      );

      const finalHandle = await nativeBridge.speech.addListener(
        'onSpeechResult',
        (ev) => {
          if (ev.transcript?.trim()) {
            this.emittedFinal = true;
            this.latestInterim = '';
            options.onFinal(ev.transcript.trim());
          }
        }
      );

      const rmsHandle = await nativeBridge.speech.addListener('onSpeechRms', (ev) => {
        if (typeof ev.level === 'number') {
          options.onRms?.(ev.level);
        }
      });

      const errorHandle = await nativeBridge.speech.addListener(
        'onSpeechError',
        (ev) => {
          this.isListening = false;
          if (this.emittedFinal) return;
          if (this.latestInterim.trim() && (ev.code === 6 || ev.code === 7)) {
            const fallback = this.latestInterim.trim();
            this.latestInterim = '';
            this.emittedFinal = true;
            options.onFinal(fallback);
            return;
          }
          options.onError(ev.message || 'Android speech recognition error.');
        }
      );

      const endHandle = await nativeBridge.speech.addListener('onSpeechEnd', () => {
        this.isListening = false;
        this.activeOnFinal = null;
        this.activeOnEnd = null;
        if (!this.emittedFinal && this.latestInterim.trim()) {
          const fallback = this.latestInterim.trim();
          this.latestInterim = '';
          this.emittedFinal = true;
          options.onFinal(fallback);
        }
        void this.clearNativeSpeechListeners();
        options.onEnd();
      });

      this.nativeSpeechListeners.push(
        interimHandle,
        finalHandle,
        rmsHandle,
        errorHandle,
        endHandle
      );

      this.isListening = true;
      await nativeBridge.speech.startListening({
        language: options.lang || 'en-IN',
        preferOffline: Boolean(options.preferOffline),
      });
    } catch (err) {
      this.isListening = false;
      this.activeOnFinal = null;
      this.activeOnEnd = null;
      await this.clearNativeSpeechListeners();
      options.onError(
        err instanceof Error
          ? err.message
          : 'Unable to start native Android speech recognition.'
      );
      options.onEnd();
    }
  }

  stopListening(submitCaptured = false): void {
    const pendingTranscript =
      submitCaptured && !this.emittedFinal ? this.latestInterim.trim() : '';
    const onFinalCb = this.activeOnFinal;
    const onEndCb = this.activeOnEnd;

    this.latestInterim = '';
    this.activeOnFinal = null;
    this.activeOnEnd = null;

    if (nativeBridge.isNativeAndroid()) {
      this.isListening = false;
      void this.clearNativeSpeechListeners();
      void nativeBridge.speech.stopListening().catch(() => undefined);
      if (pendingTranscript && onFinalCb) {
        this.emittedFinal = true;
        onFinalCb(pendingTranscript);
      }
      onEndCb?.();
      return;
    }
    if (this.recognition) {
      try {
        this.recognition.onend = null;
        this.recognition.stop();
      } catch {
        // Ignore
      }
      this.recognition = null;
    }
    this.isListening = false;

    if (pendingTranscript && onFinalCb) {
      this.emittedFinal = true;
      onFinalCb(pendingTranscript);
    }
    onEndCb?.();
  }

  getListeningState(): boolean {
    return this.isListening;
  }
}

export const speechService = new SpeechService();
