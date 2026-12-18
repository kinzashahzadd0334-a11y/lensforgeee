import type { ReferenceImageInput } from '../types/generator';

const SUPPORTED_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);
const SUPPORTED_EXTS = ['.jpg', '.jpeg', '.png', '.webp'];
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

export class ImageUploadService {
  validate(file: File): string | null {
    const lower = file.name.toLowerCase();
    const validExt = SUPPORTED_EXTS.some((ext) => lower.endsWith(ext));
    const validMime = SUPPORTED_MIMES.has(file.type.toLowerCase());
    if (!validExt && !validMime) {
      return `"${file.name}" is unsupported. Please choose a JPG, PNG, or WEBP reference image.`;
    }
    if (file.size === 0) {
      return `"${file.name}" is empty.`;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      return `"${file.name}" exceeds the 10 MB reference upload limit.`;
    }
    return null;
  }

  async prepareReferenceImage(file: File): Promise<ReferenceImageInput> {
    const err = this.validate(file);
    if (err) {
      throw new Error(err);
    }

    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Could not decode reference image.'));
        el.src = objectUrl;
      });

      const origW = img.naturalWidth || img.width;
      const origH = img.naturalHeight || img.height;

      // Scale reference image up to 1280px max edge for crisp quality + fast upload
      const maxEdge = 1280;
      const scale = Math.min(1, maxEdge / Math.max(origW, origH));
      const w = Math.max(1, Math.round(origW * scale));
      const h = Math.max(1, Math.round(origH * scale));

      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Canvas 2D context unavailable.');
      }
      ctx.drawImage(img, 0, 0, w, h);

      const outMime =
        file.type === 'image/png' ? 'image/png' : 'image/jpeg';
      const dataUrl = canvas.toDataURL(outMime, 0.92);
      const base64Data = dataUrl.split(',')[1] || '';

      return {
        name: file.name,
        mimeType: outMime,
        base64Data,
        previewDataUrl: dataUrl,
        width: w,
        height: h,
        sizeBytes: file.size,
      };
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  fromDataUrl(dataUrl: string, name = 'reference.png'): ReferenceImageInput {
    const [header, base64Data = ''] = dataUrl.split(',');
    const mimeMatch = header.match(/data:([^;]+);base64/);
    const mimeType = mimeMatch?.[1] || 'image/png';
    return {
      name,
      mimeType,
      base64Data,
      previewDataUrl: dataUrl,
      width: 1024,
      height: 1024,
      sizeBytes: Math.round((base64Data.length * 3) / 4),
    };
  }
}

export const imageUploadService = new ImageUploadService();
