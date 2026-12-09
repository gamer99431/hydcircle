import { supabase } from './supabase';

export const STORAGE_BUCKET = 'hydcircle-media';
export const MAX_VIDEO_BYTES = 25 * 1024 * 1024; // 25 MB for videos
export const MAX_MEDIA_BYTES = 10 * 1024 * 1024; // 10 MB for images, audio, and files
export const MAX_DATA_URL_FALLBACK_BYTES = 2 * 1024 * 1024; // 2 MB cap for data URL fallback

export type MediaFolder = 'avatars' | 'posts' | 'moments' | 'dms';

const EXTENSION_MIME_MAP: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  avif: 'image/avif',
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  mp3: 'audio/mpeg',
  ogg: 'audio/ogg',
  wav: 'audio/wav',
  m4a: 'audio/mp4',
  pdf: 'application/pdf',
  txt: 'text/plain',
  zip: 'application/zip',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Normalizes a MIME type by stripping codec parameters (e.g. `video/webm;codecs=vp8,opus` -> `video/webm`)
 * so Supabase Storage `allowed_mime_types` policies accept MediaRecorder outputs cleanly.
 */
export function normalizeContentType(mime?: string, filename?: string): string {
  const cleaned = (mime || '').split(';')[0].trim().toLowerCase();
  if (cleaned && cleaned !== 'application/octet-stream') {
    return cleaned;
  }
  const ext = (filename || '').split('.').pop()?.toLowerCase() ?? '';
  if (ext && EXTENSION_MIME_MAP[ext]) {
    return EXTENSION_MIME_MAP[ext];
  }
  return cleaned || 'application/octet-stream';
}

/**
 * Produces a URL-safe, path-traversal-safe filename while preserving the file extension.
 */
export function sanitizeMediaFilename(filename: string): string {
  const base = (filename || 'upload').split(/[/\\]/).pop() ?? 'upload';
  const dotIdx = base.lastIndexOf('.');
  const rawName = dotIdx > 0 ? base.slice(0, dotIdx) : base;
  const rawExt = dotIdx > 0 ? base.slice(dotIdx + 1) : '';

  const safeName = rawName
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);

  const safeExt = rawExt.replace(/[^a-zA-Z0-9]/g, '').toLowerCase().slice(0, 10);
  const stem = safeName || 'upload';
  return safeExt ? `${stem}.${safeExt}` : stem;
}

/**
 * Generates a collision-safe, user-scoped Storage object path:
 * `${userId}/${folder}/${timestamp}-${rand}-${sanitizedName}`
 * Matches Supabase Storage RLS policy: `(storage.foldername(name))[1] = auth.uid()::text`.
 */
export function buildUserStoragePath(
  userId: string,
  folder: MediaFolder,
  filename: string,
  now = Date.now(),
  randomSuffix?: string
): string {
  const cleanUserId = userId.trim();
  const safeName = sanitizeMediaFilename(filename);
  const rand =
    randomSuffix ??
    (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10));
  return `${cleanUserId}/${folder}/${now}-${rand}-${safeName}`;
}

export type MediaValidationResult =
  | { ok: true; contentType: string; maxBytes: number }
  | { ok: false; error: string; maxBytes: number };

export function validateMediaFile(
  file: Pick<Blob, 'size' | 'type'>,
  filename: string,
  explicitContentType?: string
): MediaValidationResult {
  const contentType = normalizeContentType(
    explicitContentType || file.type,
    filename
  );
  const isVideo = contentType.startsWith('video/');
  const maxBytes = isVideo ? MAX_VIDEO_BYTES : MAX_MEDIA_BYTES;

  if (file.size <= 0) {
    return {
      ok: false,
      error: 'Selected file is empty. Please choose another file.',
      maxBytes,
    };
  }

  if (file.size > maxBytes) {
    const label = isVideo ? 'Video' : 'File';
    const limitLabel = isVideo ? '25 MB' : '10 MB';
    return {
      ok: false,
      error: `${label} is ${formatBytes(file.size)}, which exceeds the ${limitLabel} limit.`,
      maxBytes,
    };
  }

  return { ok: true, contentType, maxBytes };
}

/**
 * Returns true only for durable persisted URLs (never ephemeral `blob:` URLs).
 */
export function isSafePersistedMediaUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  return (
    url.startsWith('https://') ||
    url.startsWith('http://') ||
    url.startsWith('data:')
  );
}

export function canUseDataUrlFallback(byteLength: number): boolean {
  return byteLength > 0 && byteLength < MAX_DATA_URL_FALLBACK_BYTES;
}

export function fileToDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export function fileToCompressedDataUrl(
  file: File,
  maxDimension = 1024
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result ?? ''));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => reject(new Error('Invalid image file'));
      img.src = String(reader.result ?? '');
    };
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.readAsDataURL(file);
  });
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = header.match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

/**
 * Validates and uploads media (image, video, audio, or file) to Supabase Storage
 * (`hydcircle-media` bucket) under `${userId}/${folder}/${timestamp}-${rand}-${sanitizedName}`.
 *
 * - Enforces file size guards (25 MB videos, 10 MB images/audio/files).
 * - Sets explicit normalized `contentType` (including `audio/webm` and `video/webm`).
 * - Falls back to a data URL ONLY for small files (< 2 MB) so large videos never bloat Postgres
 *   `jsonb` rows or `localStorage`.
 */
export async function uploadMediaFile(params: {
  file: Blob;
  filename: string;
  folder: MediaFolder;
  userId?: string;
  compressImageMaxDim?: number;
  contentType?: string;
}): Promise<string> {
  const {
    file,
    filename,
    folder,
    userId,
    compressImageMaxDim,
    contentType: explicitContentType,
  } = params;

  const validation = validateMediaFile(file, filename, explicitContentType);
  if (!validation.ok) {
    throw new Error(validation.error);
  }

  let uploadBlob: Blob = file;
  let uploadContentType = validation.contentType;
  let fallbackDataUrl: string | null = null;

  if (
    compressImageMaxDim &&
    file instanceof File &&
    uploadContentType.startsWith('image/') &&
    uploadContentType !== 'image/gif'
  ) {
    fallbackDataUrl = await fileToCompressedDataUrl(file, compressImageMaxDim);
    uploadBlob = dataUrlToBlob(fallbackDataUrl);
    uploadContentType = 'image/jpeg';
  }

  let storageFailureReason = '';

  if (userId) {
    const path = buildUserStoragePath(userId, folder, filename);
    const { error } = await supabase.storage
      .from(STORAGE_BUCKET)
      .upload(path, uploadBlob, {
        contentType: uploadContentType,
        upsert: false,
      });

    if (!error) {
      const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(path);
      if (data?.publicUrl && isSafePersistedMediaUrl(data.publicUrl)) {
        return data.publicUrl;
      }
      storageFailureReason = 'Storage did not return a valid public URL.';
    } else {
      storageFailureReason = error.message;
    }
  } else {
    storageFailureReason = 'User session not available for Storage upload.';
  }

  if (canUseDataUrlFallback(uploadBlob.size)) {
    const dataUrl = fallbackDataUrl ?? (await fileToDataUrl(uploadBlob));
    if (isSafePersistedMediaUrl(dataUrl)) {
      return dataUrl;
    }
  }

  throw new Error(
    `Could not upload ${sanitizeMediaFilename(filename)} (${formatBytes(uploadBlob.size)}): ${storageFailureReason || 'Supabase Storage upload failed'}. Files 2 MB or larger require the 'hydcircle-media' bucket.`
  );
}
