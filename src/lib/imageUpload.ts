import type { StagedImage } from '../types/app';

const ACCEPTED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

const ACCEPTED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];
const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB

export function validateImageFile(file: File): string | null {
  const lowerName = file.name.toLowerCase();
  const hasValidExt = ACCEPTED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
  const hasValidMime = ACCEPTED_MIME_TYPES.has(file.type.toLowerCase());

  if (!hasValidMime && !hasValidExt) {
    return `"${file.name}" is not supported. Please upload JPG, JPEG, PNG, or WEBP images.`;
  }
  if (file.size === 0) {
    return `"${file.name}" appears to be empty (0 bytes).`;
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    const mb = (file.size / (1024 * 1024)).toFixed(1);
    return `"${file.name}" is ${mb} MB, exceeding the 25 MB local browser limit.`;
  }
  return null;
}

async function decodeAndScaleFromObjectUrl(
  file: File,
  onProgress: (pct: number) => void
): Promise<{
  width: number;
  height: number;
  dataUrl: string;
  thumbnailDataUrl: string;
}> {
  const objectUrl = URL.createObjectURL(file);
  try {
    onProgress(25);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image file could not be decoded. It may be corrupted.'));
      el.src = objectUrl;
    });

    onProgress(55);
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;

    // Cap stored image to 1024px max edge for fast canvas ops & lean IndexedDB storage
    const maxMainEdge = 1024;
    const mainScale = Math.min(1, maxMainEdge / Math.max(width, height));
    const mainW = Math.max(1, Math.round(width * mainScale));
    const mainH = Math.max(1, Math.round(height * mainScale));

    const mainCanvas = document.createElement('canvas');
    mainCanvas.width = mainW;
    mainCanvas.height = mainH;
    const mainCtx = mainCanvas.getContext('2d');
    let dataUrl = '';
    if (mainCtx) {
      mainCtx.drawImage(img, 0, 0, mainW, mainH);
      dataUrl = mainCanvas.toDataURL('image/webp', 0.86);
      if (!dataUrl.startsWith('data:image/webp')) {
        const outMime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        dataUrl = mainCanvas.toDataURL(outMime, 0.88);
      }
    }

    onProgress(80);

    // Compact 280px WebP thumbnail
    const maxThumbEdge = 280;
    const thumbScale = Math.min(1, maxThumbEdge / Math.max(width, height));
    const thumbW = Math.max(1, Math.round(width * thumbScale));
    const thumbH = Math.max(1, Math.round(height * thumbScale));

    const thumbCanvas = document.createElement('canvas');
    thumbCanvas.width = thumbW;
    thumbCanvas.height = thumbH;
    const tCtx = thumbCanvas.getContext('2d');
    let thumbnailDataUrl = dataUrl;
    if (tCtx) {
      tCtx.drawImage(img, 0, 0, thumbW, thumbH);
      thumbnailDataUrl = thumbCanvas.toDataURL('image/webp', 0.8);
    }

    onProgress(100);
    return { width, height, dataUrl, thumbnailDataUrl };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function processUploadedImageFile(
  file: File,
  onProgress: (pct: number) => void
): Promise<StagedImage> {
  const validationError = validateImageFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  onProgress(10);
  const { width, height, dataUrl, thumbnailDataUrl } = await decodeAndScaleFromObjectUrl(
    file,
    onProgress
  );

  return {
    id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: file.name,
    mimeType: file.type || 'image/jpeg',
    sizeBytes: file.size,
    width,
    height,
    dataUrl,
    thumbnailDataUrl,
    uploadProgress: 100,
  };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function downloadTextFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
