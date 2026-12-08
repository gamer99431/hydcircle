import { supabase } from './supabase';

const STORAGE_BUCKET = 'hydcircle-media';

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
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
      img.onerror = () => reject(new Error('Invalid image'));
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
 * Uploads media (image, video, audio, or file) to Supabase Storage (`hydcircle-media` bucket)
 * scoped under `${userId}/${folder}/...`. If the Storage bucket hasn't been created yet or the
 * user isn't authenticated yet (e.g., during initial sign-up), falls back gracefully to a
 * data URL so uploads never fail silently.
 */
export async function uploadMediaFile(params: {
  file: Blob;
  filename: string;
  folder: 'avatars' | 'posts' | 'moments' | 'dms';
  userId?: string;
  compressImageMaxDim?: number;
}): Promise<string> {
  const { file, filename, folder, userId, compressImageMaxDim } = params;

  let uploadBlob: Blob = file;
  let fallbackDataUrl: string | null = null;

  if (compressImageMaxDim && file instanceof File && file.type.startsWith('image/')) {
    fallbackDataUrl = await fileToCompressedDataUrl(file, compressImageMaxDim);
    uploadBlob = dataUrlToBlob(fallbackDataUrl);
  }

  if (userId) {
    const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 64);
    const path = `${userId}/${folder}/${Date.now()}-${safeName}`;
    const { error } = await supabase.storage
      .from(STORAGE_BUCKET)
      .upload(path, uploadBlob, {
        contentType: uploadBlob.type || 'application/octet-stream',
        upsert: false,
      });

    if (!error) {
      const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(path);
      if (data?.publicUrl) return data.publicUrl;
    }
  }

  if (fallbackDataUrl) return fallbackDataUrl;
  return fileToDataUrl(uploadBlob);
}
