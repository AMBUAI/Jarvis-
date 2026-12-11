import type { ChatAttachment } from '../types/jarvis';

export const ATTACHMENT_ACCEPT =
  'image/png,image/jpeg,image/webp,image/gif,application/pdf,text/plain,text/markdown,text/csv,application/json,.txt,.md,.csv,.json,.ts,.tsx,.js,.jsx,.py,.html,.css,.log';

const MAX_ATTACHMENTS = 3;
const MAX_FILE_BYTES = 4 * 1024 * 1024; // 4 MB per file

const EXT_TO_MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  pdf: 'application/pdf',
  txt: 'text/plain',
  log: 'text/plain',
  md: 'text/markdown',
  csv: 'text/csv',
  json: 'application/json',
  js: 'text/javascript',
  jsx: 'text/javascript',
  ts: 'text/typescript',
  tsx: 'text/typescript',
  py: 'text/plain',
  html: 'text/html',
  css: 'text/css',
};

const ALLOWED_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'application/pdf',
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/json',
  'text/javascript',
  'application/javascript',
  'text/typescript',
  'text/html',
  'text/css',
]);

function normalizeMime(rawMime: string): string {
  const base = rawMime.split(';')[0].trim().toLowerCase();
  if (base === 'image/jpg' || base === 'image/pjpeg') return 'image/jpeg';
  return base;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error(`Unable to read "${file.name}".`));
    reader.readAsDataURL(file);
  });
}

async function readFileAsBase64AndPreview(
  file: File,
  resolvedMime: string
): Promise<{ dataBase64: string; previewUrl?: string }> {
  try {
    const dataUrl = await readFileAsDataUrl(file);
    const commaIdx = dataUrl.indexOf(',');
    const dataBase64 = commaIdx !== -1 ? dataUrl.slice(commaIdx + 1).trim() : '';
    if (dataBase64) {
      return {
        dataBase64,
        previewUrl: resolvedMime.startsWith('image/') ? dataUrl : undefined,
      };
    }
  } catch {
    // Fall back to direct Blob/ArrayBuffer read below
  }

  if (typeof file.arrayBuffer === 'function') {
    const buffer = await file.arrayBuffer();
    if (buffer.byteLength > 0) {
      const dataBase64 = arrayBufferToBase64(buffer);
      if (dataBase64) {
        return {
          dataBase64,
          previewUrl: resolvedMime.startsWith('image/')
            ? `data:${resolvedMime};base64,${dataBase64}`
            : undefined,
        };
      }
    }
  }

  throw new Error(`Unable to read "${file.name}".`);
}

export function isSafeHttpUri(rawUri: string): boolean {
  try {
    const parsed = new URL(rawUri);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export async function processSelectedFiles(
  fileList: FileList | File[] | null,
  existing: ChatAttachment[]
): Promise<{ added: ChatAttachment[]; error: string | null }> {
  if (!fileList || fileList.length === 0) {
    return { added: [], error: null };
  }

  const remainingSlots = Math.max(0, MAX_ATTACHMENTS - existing.length);
  if (remainingSlots === 0) {
    return {
      added: [],
      error: `Maximum ${MAX_ATTACHMENTS} attachments allowed per message.`,
    };
  }

  const files = Array.from(fileList).slice(0, remainingSlots);
  const added: ChatAttachment[] = [];
  let error: string | null = null;

  for (const file of files) {
    if (file.size === 0) {
      error = `"${file.name}" is empty (0 bytes) and cannot be analyzed.`;
      continue;
    }

    if (file.size > MAX_FILE_BYTES) {
      error = `"${file.name}" exceeds the 4 MB limit.`;
      continue;
    }

    const dotIdx = file.name.lastIndexOf('.');
    const ext = dotIdx > 0 ? file.name.slice(dotIdx + 1).toLowerCase() : '';
    const normalizedType = normalizeMime(file.type || '');
    const resolvedMime =
      (normalizedType && ALLOWED_MIMES.has(normalizedType)
        ? normalizedType
        : EXT_TO_MIME[ext]) || '';

    if (!ALLOWED_MIMES.has(resolvedMime)) {
      error = `Unsupported file type for "${file.name}". Upload PNG/JPG/WEBP images, PDFs, or text/code documents.`;
      continue;
    }

    try {
      const { dataBase64, previewUrl } = await readFileAsBase64AndPreview(
        file,
        resolvedMime
      );

      const id =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? `att_${crypto.randomUUID()}`
          : `att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      added.push({
        id,
        name: file.name,
        mimeType: resolvedMime,
        dataBase64,
        sizeBytes: file.size,
        previewUrl,
      });
    } catch (err) {
      error = err instanceof Error ? err.message : `Failed to read "${file.name}".`;
    }
  }

  return { added, error };
}
