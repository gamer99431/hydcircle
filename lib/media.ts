import { supabase } from './supabase';

export const STORAGE_BUCKET = 'hydcircle-media';
/** No byte-size cap on image or video uploads; videos are bounded strictly by duration (<= 90s). */
export const MAX_VIDEO_DURATION_SEC = 90;

export type MediaFolder = 'avatars' | 'posts' | 'stories' | 'dms';

export const ALLOWED_UPLOAD_MIMES = new Set<string>([
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'image/avif',
  'image/heic',
  'image/heif',
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'audio/webm',
  'audio/mpeg',
  'audio/ogg',
  'audio/mp4',
  'audio/wav',
  'application/pdf',
  'text/plain',
  'application/zip',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
]);

const BLOCKED_UPLOAD_MIMES = new Set<string>([
  'image/svg+xml',
  'text/html',
  'application/xhtml+xml',
  'text/javascript',
  'application/javascript',
  'text/xml',
  'application/xml',
]);

const BLOCKED_UPLOAD_EXTENSIONS = new Set<string>([
  'svg',
  'svgz',
  'html',
  'htm',
  'xhtml',
  'xml',
  'js',
  'mjs',
  'cjs',
]);

const EXT_TO_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  avif: 'image/avif',
  heic: 'image/heic',
  heif: 'image/heif',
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
  if (bytes < 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function normalizeContentType(mime?: string, filename?: string): string {
  const cleaned = (mime || '').split(';')[0].trim().toLowerCase();
  if (cleaned && cleaned !== 'application/octet-stream') return cleaned;
  const ext = (filename || '').split('.').pop()?.toLowerCase() ?? '';
  if (ext && EXT_TO_MIME[ext]) return EXT_TO_MIME[ext];
  return cleaned || 'application/octet-stream';
}

export function sanitizeMediaFilename(filename: string): string {
  const base = (filename || 'upload').split(/[/\\]/).pop() ?? 'upload';
  const dotIdx = base.lastIndexOf('.');
  const rawStem = dotIdx > 0 ? base.slice(0, dotIdx) : base;
  const rawExt = dotIdx > 0 ? base.slice(dotIdx + 1) : '';

  const stem =
    rawStem
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 48) || 'upload';

  const ext = rawExt.replace(/[^a-zA-Z0-9]/g, '').toLowerCase().slice(0, 10);
  return ext ? `${stem}.${ext}` : stem;
}

export function buildUserStoragePath(
  userId: string,
  folder: MediaFolder,
  filename: string,
  now = Date.now(),
  randomSuffix?: string
): string {
  const rand =
    randomSuffix ??
    (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10));
  return `${userId.trim()}/${folder}/${now}-${rand}-${sanitizeMediaFilename(filename)}`;
}

const SAFE_RASTER_DATA_URI_RE =
  /^data:(?:image\/(?:jpeg|jpg|png|gif|webp|avif|heic|heif)|audio\/(?:webm|mpeg|ogg|mp4|wav)|video\/(?:mp4|webm|quicktime))(?:;[a-z0-9=+-]+)*;base64,/i;

export function isSafePersistedMediaUrl(
  url: string | null | undefined,
  options?: { allowBlobUrl?: boolean }
): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (options?.allowBlobUrl && trimmed.startsWith('blob:')) {
    return true;
  }
  if (trimmed.startsWith('data:')) {
    return SAFE_RASTER_DATA_URI_RE.test(trimmed);
  }
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/avatars/') ||
    trimmed.startsWith('/api/avatar')
  );
}

/**
 * Validates file format & non-empty payload with NO byte-size cap.
 * Images and videos of any byte size are accepted; video duration (<= 90s)
 * is validated via `validateVideoDuration` / `probeVideoDurationSec`.
 */
export function validateMediaFile(
  file: Pick<Blob, 'size' | 'type'>,
  filename: string,
  explicitContentType?: string
):
  | { ok: true; contentType: string; maxBytes: null }
  | { ok: false; error: string; maxBytes: null } {
  const ext = (filename || '').split('.').pop()?.toLowerCase() ?? '';
  const contentType = normalizeContentType(
    explicitContentType || file.type,
    filename
  );

  if (
    BLOCKED_UPLOAD_EXTENSIONS.has(ext) ||
    BLOCKED_UPLOAD_MIMES.has(contentType)
  ) {
    return {
      ok: false,
      error:
        'SVG, HTML, XML, and executable script files are blocked for security. Please upload a PNG, JPG, WebP, GIF, MP4, audio, or PDF file.',
      maxBytes: null,
    };
  }

  if (!ALLOWED_UPLOAD_MIMES.has(contentType)) {
    return {
      ok: false,
      error: `Unsupported file format (${contentType || ext || 'unknown'}). Please upload a standard image, video, audio, or document.`,
      maxBytes: null,
    };
  }

  if (file.size <= 0) {
    return {
      ok: false,
      error: 'Selected file is empty. Please pick another file.',
      maxBytes: null,
    };
  }

  return { ok: true, contentType, maxBytes: null };
}

/**
 * Enforces the 90-second maximum video duration rule (regardless of byte size).
 */
export function validateVideoDuration(
  durationSec: number,
  maxDurationSec = MAX_VIDEO_DURATION_SEC
):
  | { ok: true; durationSec: number; maxDurationSec: number }
  | { ok: false; error: string; maxDurationSec: number } {
  if (!Number.isFinite(durationSec) || durationSec <= 0) {
    return {
      ok: false,
      error:
        'Could not verify video duration. Please select a valid MP4, WebM, or MOV video up to 90 seconds.',
      maxDurationSec,
    };
  }

  if (durationSec > maxDurationSec) {
    const shownSec = Math.max(maxDurationSec + 1, Math.ceil(durationSec));
    return {
      ok: false,
      error: `Videos can be up to ${maxDurationSec} seconds long (selected video is ${shownSec}s).`,
      maxDurationSec,
    };
  }

  return {
    ok: true,
    durationSec: Math.min(maxDurationSec, Math.max(1, Math.ceil(durationSec))),
    maxDurationSec,
  };
}

/**
 * Reads the duration (in seconds) of a browser `File` / `Blob` video using an
 * off-DOM `<video preload="metadata">` element without loading the entire file
 * into memory, including handling WebM `Infinity` metadata streams.
 */
export function probeVideoDurationSec(file: Blob): Promise<number> {
  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    return Promise.resolve(1);
  }

  return new Promise<number>((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;

    let settled = false;
    const cleanup = () => {
      video.onloadedmetadata = null;
      video.ondurationchange = null;
      video.ontimeupdate = null;
      video.onerror = null;
      try {
        video.removeAttribute('src');
        video.load();
      } catch {
        // ignore cleanup errors in headless environments
      }
      URL.revokeObjectURL(objectUrl);
    };

    const finishOk = (dur: number) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      cleanup();
      resolve(dur);
    };

    const finishErr = (message: string) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      cleanup();
      reject(new Error(message));
    };

    const timeoutId = window.setTimeout(() => {
      finishErr(
        'Timed out reading video metadata. Please select a standard MP4, WebM, or MOV video.'
      );
    }, 12_000);

    video.onerror = () => {
      finishErr(
        'Could not decode video file. Please select a valid MP4, WebM, or MOV video.'
      );
    };

    video.onloadedmetadata = () => {
      if (Number.isFinite(video.duration) && video.duration > 0) {
        finishOk(video.duration);
        return;
      }
      if (video.duration === Number.POSITIVE_INFINITY) {
        video.ontimeupdate = () => {
          video.ontimeupdate = null;
          if (Number.isFinite(video.duration) && video.duration > 0) {
            finishOk(video.duration);
          } else {
            finishErr('Could not determine video duration.');
          }
        };
        try {
          video.currentTime = 1e101;
        } catch {
          finishErr('Could not determine video duration.');
        }
        return;
      }
      finishErr('Could not determine video duration.');
    };

    video.src = objectUrl;
  });
}

export function compressImageFile(
  file: Blob,
  maxDimension = 1200
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const scale = Math.min(
        1,
        maxDimension / Math.max(img.width, img.height)
      );
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(
        (blob) => resolve(blob ?? file),
        'image/jpeg',
        0.88
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Invalid image file.'));
    };
    img.src = objectUrl;
  });
}

export async function uploadHydCircleMedia(params: {
  file: Blob;
  filename: string;
  folder: MediaFolder;
  userId: string;
  compressMaxDim?: number;
  contentType?: string;
  skipDurationCheck?: boolean;
}): Promise<{ url: string; contentType: string }> {
  const {
    file,
    filename,
    folder,
    userId,
    compressMaxDim,
    contentType,
    skipDurationCheck = false,
  } = params;

  if (!userId.trim()) {
    throw new Error('Sign in is required before uploading media.');
  }

  const check = validateMediaFile(file, filename, contentType);
  if (!check.ok) {
    throw new Error(check.error);
  }

  let uploadBlob: Blob = file;
  let finalMime = check.contentType;

  if (finalMime.startsWith('video/') && !skipDurationCheck) {
    const durationSec = await probeVideoDurationSec(file);
    const durationCheck = validateVideoDuration(durationSec);
    if (!durationCheck.ok) {
      throw new Error(durationCheck.error);
    }
  }

  if (
    compressMaxDim &&
    finalMime.startsWith('image/') &&
    finalMime !== 'image/gif'
  ) {
    uploadBlob = await compressImageFile(file, compressMaxDim);
    finalMime = 'image/jpeg';
  }

  const objectPath = buildUserStoragePath(userId, folder, filename);
  const { error } = await supabase.storage
    .from(STORAGE_BUCKET)
    .upload(objectPath, uploadBlob, {
      contentType: finalMime,
      upsert: false,
    });

  if (error) {
    throw new Error(`Upload failed: ${error.message}`);
  }

  const { data } = supabase.storage
    .from(STORAGE_BUCKET)
    .getPublicUrl(objectPath);

  if (!data?.publicUrl || !isSafePersistedMediaUrl(data.publicUrl)) {
    throw new Error('Storage did not return a valid public media URL.');
  }

  return { url: data.publicUrl, contentType: finalMime };
}
