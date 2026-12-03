export interface PreparedAvatarAsset {
  blob: Blob;
  file: File;
  contentType: string;
  extension: string;
  dataUrl: string;
}

const ALLOWED_AVATAR_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const EXTENSION_TO_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
};

const MAX_RAW_AVATAR_BYTES = 5 * 1024 * 1024;
const MAX_SMALL_GIF_PASSTHROUGH_BYTES = 280 * 1024;
const TARGET_DATA_URL_LENGTH = 135 * 1024;

function resolveImageMimeType(file: File): string | null {
  const rawMime = (file.type || '').trim().toLowerCase();
  if (ALLOWED_AVATAR_MIME_TYPES.has(rawMime)) {
    return rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
  }
  const ext = file.name.split('.').pop()?.trim().toLowerCase() ?? '';
  return EXTENSION_TO_MIME[ext] ?? null;
}

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith('data:')) {
        resolve(reader.result);
      } else {
        reject(new Error('Unable to encode profile image.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read profile image file.'));
    reader.readAsDataURL(blob);
  });
}

function loadImageElement(objectUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Selected file is not a valid readable image.'));
    img.src = objectUrl;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    if (typeof canvas.toBlob !== 'function') {
      resolve(null);
      return;
    }
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

/**
 * Validates and compresses a user-selected avatar image so it uploads reliably to
 * Supabase Storage and fits comfortably in cloud JSON/database fallback sync payloads.
 */
export async function prepareAvatarUploadAsset(file: File): Promise<PreparedAvatarAsset> {
  const mimeType = resolveImageMimeType(file);
  if (!mimeType) {
    throw new Error('Please upload a JPG, PNG, WebP, or GIF image file.');
  }
  if (file.size <= 0) {
    throw new Error('Selected image file is empty.');
  }
  if (file.size > MAX_RAW_AVATAR_BYTES) {
    throw new Error('Profile picture must be 5 MB or smaller.');
  }

  // Keep small animated GIFs intact when already compact
  if (mimeType === 'image/gif' && file.size <= MAX_SMALL_GIF_PASSTHROUGH_BYTES) {
    const dataUrl = await readBlobAsDataUrl(file);
    return {
      blob: file,
      file,
      contentType: 'image/gif',
      extension: 'gif',
      dataUrl,
    };
  }

  const canRenderCanvas =
    typeof document !== 'undefined' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function';

  if (!canRenderCanvas) {
    if (file.size > TARGET_DATA_URL_LENGTH) {
      throw new Error('Profile picture is too large for this environment.');
    }
    const dataUrl = await readBlobAsDataUrl(file);
    const extension = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
    return { blob: file, file, contentType: mimeType, extension, dataUrl };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const srcWidth = img.naturalWidth || img.width;
    const srcHeight = img.naturalHeight || img.height;
    if (!srcWidth || !srcHeight) {
      throw new Error('Selected image has invalid dimensions.');
    }

    const attempts: { maxDim: number; mime: string; quality: number; ext: string }[] = [
      { maxDim: 384, mime: 'image/webp', quality: 0.86, ext: 'webp' },
      { maxDim: 320, mime: 'image/jpeg', quality: 0.84, ext: 'jpg' },
      { maxDim: 256, mime: 'image/jpeg', quality: 0.74, ext: 'jpg' },
      { maxDim: 192, mime: 'image/jpeg', quality: 0.66, ext: 'jpg' },
    ];

    let bestResult: PreparedAvatarAsset | null = null;

    for (const attempt of attempts) {
      const scale = Math.min(1, attempt.maxDim / Math.max(srcWidth, srcHeight));
      const targetW = Math.max(1, Math.round(srcWidth * scale));
      const targetH = Math.max(1, Math.round(srcHeight * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;

      if (attempt.mime === 'image/jpeg') {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetW, targetH);
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, targetW, targetH);

      let blob = await canvasToBlob(canvas, attempt.mime, attempt.quality);
      let actualMime = attempt.mime;
      let actualExt = attempt.ext;

      // Some browsers (e.g., Safari) fall back from image/webp to image/png when encoding via toBlob
      if (blob && blob.type && blob.type !== attempt.mime) {
        actualMime = blob.type;
        actualExt =
          blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg';
      }

      if (!blob) {
        const fallbackDataUrl = canvas.toDataURL('image/jpeg', attempt.quality);
        const rawRes = await fetch(fallbackDataUrl);
        blob = await rawRes.blob();
        actualMime = 'image/jpeg';
        actualExt = 'jpg';
      }

      const dataUrl = await readBlobAsDataUrl(blob);
      const outFile = new File([blob], `avatar.${actualExt}`, { type: actualMime });
      const candidate: PreparedAvatarAsset = {
        blob,
        file: outFile,
        contentType: actualMime,
        extension: actualExt,
        dataUrl,
      };
      bestResult = candidate;

      if (dataUrl.length <= TARGET_DATA_URL_LENGTH) {
        return candidate;
      }
    }

    if (bestResult) {
      return bestResult;
    }

    throw new Error('Unable to process the selected profile image.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
