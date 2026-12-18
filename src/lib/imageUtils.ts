const ALLOWED_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const MAX_FILE_BYTES = 8 * 1024 * 1024;

export interface OptimizedImageResult {
  previewUrl: string;
  base64: string;
  mimeType: string;
  originalBytes: number;
  optimizedBytes: number;
}

function readDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('Could not read image data.'));
        return;
      }
      resolve(reader.result);
    };
    reader.onerror = () => reject(new Error('Failed to read image data.'));
    reader.readAsDataURL(blob);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image for optimization.'));
    img.src = src;
  });
}

async function compressDataUrl(
  rawDataUrl: string,
  fallbackMime: string,
  originalBytes: number,
  maxDimension: number,
  quality: number
): Promise<OptimizedImageResult> {
  try {
    const img = await loadImageElement(rawDataUrl);
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    if (!width || !height) {
      return {
        previewUrl: rawDataUrl,
        base64: rawDataUrl.split(',')[1] || '',
        mimeType: fallbackMime,
        originalBytes,
        optimizedBytes: originalBytes,
      };
    }

    const scale = Math.min(1, maxDimension / Math.max(width, height));
    const targetWidth = Math.max(1, Math.round(width * scale));
    const targetHeight = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return {
        previewUrl: rawDataUrl,
        base64: rawDataUrl.split(',')[1] || '',
        mimeType: fallbackMime,
        originalBytes,
        optimizedBytes: originalBytes,
      };
    }

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetWidth, targetHeight);
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    const outputMime = 'image/jpeg';
    const compressedDataUrl = canvas.toDataURL(outputMime, quality);
    const compressedBase64 = compressedDataUrl.split(',')[1] || '';
    const compressedBytes = Math.ceil((compressedBase64.length * 3) / 4);

    if (compressedBytes > 0 && (compressedBytes < originalBytes || scale < 1)) {
      return {
        previewUrl: compressedDataUrl,
        base64: compressedBase64,
        mimeType: outputMime,
        originalBytes,
        optimizedBytes: compressedBytes,
      };
    }

    return {
      previewUrl: rawDataUrl,
      base64: rawDataUrl.split(',')[1] || '',
      mimeType: fallbackMime,
      originalBytes,
      optimizedBytes: originalBytes,
    };
  } catch {
    return {
      previewUrl: rawDataUrl,
      base64: rawDataUrl.split(',')[1] || '',
      mimeType: fallbackMime,
      originalBytes,
      optimizedBytes: originalBytes,
    };
  }
}

export async function readImageFileAsBase64(
  file: File,
  options?: { maxDimension?: number; quality?: number }
): Promise<OptimizedImageResult> {
  const mime = file.type.toLowerCase();
  if (!ALLOWED_TYPES.has(mime)) {
    throw new Error('Please upload a JPG, JPEG, PNG, or WEBP image file.');
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new Error('Image file is larger than 8MB. Please choose a smaller image.');
  }

  const canonicalMime = mime === 'image/jpg' ? 'image/jpeg' : mime;
  const rawDataUrl = await readDataUrl(file);
  const maxDimension = options?.maxDimension ?? 1280;
  const quality = options?.quality ?? 0.84;

  return compressDataUrl(rawDataUrl, canonicalMime, file.size, maxDimension, quality);
}

export async function fetchAssetImageAsBase64(
  assetUrl: string,
  options?: { maxDimension?: number; quality?: number }
): Promise<OptimizedImageResult> {
  const res = await fetch(assetUrl);
  if (!res.ok) {
    throw new Error('Could not load sample image.');
  }
  const blob = await res.blob();
  const mimeType = blob.type || 'image/jpeg';
  const rawDataUrl = await readDataUrl(blob);
  const maxDimension = options?.maxDimension ?? 1280;
  const quality = options?.quality ?? 0.84;

  return compressDataUrl(rawDataUrl, mimeType, blob.size, maxDimension, quality);
}

export function formatBytesCompact(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
