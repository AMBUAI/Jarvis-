import type { MemoryCategory, MemoryItem } from '../types/jarvis';
import { nativeBridge } from './nativeBridge';
import { storageService } from './storageService';

const SENSITIVE_KEY_RX =
  /(?:^|[^a-z0-9])(password|passcode|pin|otp|cvv|cvc|card_number|credit_card|debit_card|bank_account|aadhaar|aadhar|pan_number|ssn|secret|api_key|private_key)(?:$|[^a-z0-9])/i;
const SENSITIVE_VALUE_RX =
  /(?:\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}\b|sk-[a-zA-Z0-9]{16,}|AIza[0-9A-Za-z\-_]{25,})/;

export function normalizeMemoryKey(rawKey: string): string {
  return rawKey
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function isSensitiveMemory(key: string, value: string): boolean {
  return SENSITIVE_KEY_RX.test(key) || SENSITIVE_VALUE_RX.test(value);
}

function formatFact(key: string, value: string, explicitFact?: string): string {
  if (explicitFact && explicitFact.trim()) return explicitFact.trim();
  const humanKey = key.replace(/_/g, ' ');
  return `${humanKey}: ${value}`;
}

function createMemoryId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `mem_${crypto.randomUUID()}`;
  }
  return `mem_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export const memoryService = {
  getAllMemories(): MemoryItem[] {
    return storageService.loadMemories();
  },

  getStructuredMemoryJson(items?: MemoryItem[]): Record<string, string> {
    const list = items ?? storageService.loadMemories();
    const map: Record<string, string> = {};
    for (const item of list) {
      if (item.key) {
        map[item.key] = item.value || item.fact;
      }
    }
    return map;
  },

  getMemory(key: string, items?: MemoryItem[]): MemoryItem | null {
    const norm = normalizeMemoryKey(key);
    if (!norm) return null;
    const list = items ?? storageService.loadMemories();
    return (
      list.find((m) => normalizeMemoryKey(m.key) === norm) ??
      list.find((m) => normalizeMemoryKey(m.key).includes(norm)) ??
      null
    );
  },

  saveMemory(
    rawKey: string,
    rawValue: string,
    options?: {
      category?: MemoryCategory;
      fact?: string;
      existing?: MemoryItem[];
    }
  ): { items: MemoryItem[]; savedItem: MemoryItem } {
    const key = normalizeMemoryKey(rawKey) || `note_${Date.now()}`;
    const value = rawValue.trim();
    const category: MemoryCategory = options?.category || 'Facts';
    const fact = formatFact(key, value, options?.fact);
    const nowIso = new Date().toISOString();

    const list = [...(options?.existing ?? storageService.loadMemories())];
    const existingIndex = list.findIndex(
      (item) => normalizeMemoryKey(item.key) === key
    );

    let savedItem: MemoryItem;
    if (existingIndex >= 0) {
      savedItem = {
        ...list[existingIndex],
        key,
        value,
        category,
        fact,
        updatedAt: nowIso,
      };
      list[existingIndex] = savedItem;
    } else {
      savedItem = {
        id: createMemoryId(),
        key,
        value,
        category,
        fact,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      list.unshift(savedItem);
    }

    storageService.saveMemories(list);

    if (nativeBridge.isNativeAndroid()) {
      void nativeBridge.memory
        .saveMemory({ key, value, category, fact })
        .catch(() => undefined);
    }

    return { items: list, savedItem };
  },

  updateMemory(
    rawKey: string,
    rawValue: string,
    options?: {
      category?: MemoryCategory;
      fact?: string;
      existing?: MemoryItem[];
    }
  ): { items: MemoryItem[]; savedItem: MemoryItem } {
    return this.saveMemory(rawKey, rawValue, options);
  },

  deleteMemory(
    keyOrIdOrQuery: string,
    existing?: MemoryItem[]
  ): { items: MemoryItem[]; removed: MemoryItem[] } {
    const raw = keyOrIdOrQuery.trim();
    const lower = raw.toLowerCase();
    const normKey = normalizeMemoryKey(raw);
    const list = existing ?? storageService.loadMemories();

    const removed: MemoryItem[] = [];
    const next: MemoryItem[] = [];

    for (const item of list) {
      const matches =
        item.id === raw ||
        normalizeMemoryKey(item.key) === normKey ||
        (lower.length >= 2 &&
          (item.fact.toLowerCase().includes(lower) ||
            item.key.toLowerCase().includes(lower) ||
            item.value.toLowerCase().includes(lower)));

      if (matches) {
        removed.push(item);
      } else {
        next.push(item);
      }
    }

    storageService.saveMemories(next);

    if (nativeBridge.isNativeAndroid()) {
      for (const rem of removed) {
        void nativeBridge.memory
          .deleteMemory({ key: rem.key })
          .catch(() => undefined);
      }
    }

    return { items: next, removed };
  },

  clearMemory(): MemoryItem[] {
    storageService.saveMemories([]);
    if (nativeBridge.isNativeAndroid()) {
      void nativeBridge.memory.clearMemory().catch(() => undefined);
    }
    return [];
  },

  async hydrateFromNative(): Promise<MemoryItem[] | null> {
    if (!nativeBridge.isNativeAndroid()) return null;
    try {
      const res = await nativeBridge.memory.getAllMemories();
      const local = storageService.loadMemories();

      if (res.items && res.items.length > 0) {
        const hydrated: MemoryItem[] = res.items.map((item, idx) => ({
          id: item.id || `mem_native_${idx}`,
          key: normalizeMemoryKey(item.key || `memory_${idx + 1}`),
          value: item.value || item.fact || '',
          category:
            item.category === 'Preferences' ||
            item.category === 'People' ||
            item.category === 'Schedule' ||
            item.category === 'Facts'
              ? item.category
              : 'Facts',
          fact: item.fact || `${item.key}: ${item.value}`,
          createdAt: item.createdAt || new Date().toISOString(),
          updatedAt: item.updatedAt || item.createdAt || new Date().toISOString(),
        }));
        storageService.saveMemories(hydrated);
        return hydrated;
      }

      if (local.length > 0) {
        await nativeBridge.memory.syncMemories({ items: local });
      }
      return local;
    } catch {
      return null;
    }
  },
};
