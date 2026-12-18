import type { GeneratedImageItem } from '../types/generator';

export class ImageDownloadManager {
  downloadImage(item: GeneratedImageItem): void {
    const ext = item.mimeType.includes('jpeg')
      ? 'jpg'
      : item.mimeType.includes('webp')
      ? 'webp'
      : 'png';

    const slug = item.prompt
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 42);

    const filename = `${slug || 'generated-image'}-${item.aspectRatio.replace(':', 'x')}.${ext}`;

    const a = document.createElement('a');
    a.href = item.dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  async copyPrompt(prompt: string): Promise<void> {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(prompt);
      return;
    }
    const el = document.createElement('textarea');
    el.value = prompt;
    document.body.appendChild(el);
    el.select();
    document.execCommand('copy');
    document.body.removeChild(el);
  }
}

export const imageDownloadManager = new ImageDownloadManager();
