import { env, pipeline, RawImage } from '@huggingface/transformers';

env.allowLocalModels = false;
env.useBrowserCache = true;
env.useWasmCache = true;

let bgRemovalPipelinePromise: Promise<any> | null = null;

async function getBackgroundRemovalPipeline(onProgress?: (pct: number, label: string) => void) {
  if (!bgRemovalPipelinePromise) {
    bgRemovalPipelinePromise = (async () => {
      const progressCb = (ev: any) => {
        if (onProgress && typeof ev?.progress === 'number') {
          onProgress(Math.round(ev.progress), ev.file || 'Loading local segmentation model...');
        }
      };
      try {
        return await pipeline('background-removal', 'briaai/RMBG-1.4', {
          progress_callback: progressCb,
        } as any);
      } catch {
        return await pipeline('background-removal', 'Xenova/modnet', {
          progress_callback: progressCb,
        } as any);
      }
    })();
  }
  return bgRemovalPipelinePromise;
}

export async function removeBackgroundLocally(
  dataUrl: string,
  onProgress?: (pct: number, label: string) => void
): Promise<{ dataUrl: string; mimeType: string }> {
  onProgress?.(10, 'Initializing local background segmentation model...');
  const remover = await getBackgroundRemovalPipeline(onProgress);
  onProgress?.(65, 'Isolating subject alpha mask on-device...');
  const img = await RawImage.fromURL(dataUrl);
  const output = await remover(img);
  const resultImg: RawImage = Array.isArray(output) ? output[0] : output;

  const canvas = document.createElement('canvas');
  canvas.width = resultImg.width;
  canvas.height = resultImg.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  const imageData = ctx.createImageData(resultImg.width, resultImg.height);
  const src = resultImg.data;
  const dst = imageData.data;

  if (resultImg.channels === 4) {
    dst.set(src);
  } else if (resultImg.channels === 3) {
    for (let i = 0, j = 0; i < src.length; i += 3, j += 4) {
      dst[j] = src[i];
      dst[j + 1] = src[i + 1];
      dst[j + 2] = src[i + 2];
      dst[j + 3] = 255;
    }
  } else {
    // 1-channel alpha mask fallback applied onto original image
    const origEl = await decodeImage(dataUrl);
    ctx.drawImage(origEl, 0, 0, canvas.width, canvas.height);
    const origData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < src.length; i++) {
      origData.data[i * 4 + 3] = src[i];
    }
    ctx.putImageData(origData, 0, 0);
    onProgress?.(100, 'Background removed locally.');
    return { dataUrl: canvas.toDataURL('image/png'), mimeType: 'image/png' };
  }

  ctx.putImageData(imageData, 0, 0);
  onProgress?.(100, 'Background removed locally.');
  return { dataUrl: canvas.toDataURL('image/png'), mimeType: 'image/png' };
}

function decodeImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode source image.'));
    img.src = src;
  });
}

export async function upscaleImageLocally(
  dataUrl: string,
  scaleFactor: 2 | 4 = 2
): Promise<{ dataUrl: string; mimeType: string; width: number; height: number }> {
  const img = await decodeImage(dataUrl);
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  // Cap maximum output dimension at 3840px to keep browser memory safe
  const maxAllowedScale = Math.min(scaleFactor, 3840 / Math.max(srcW, srcH));
  const effectiveScale = Math.max(1.25, maxAllowedScale);

  const targetW = Math.round(srcW * effectiveScale);
  const targetH = Math.round(srcH * effectiveScale);

  // Progressive multi-step canvas resize for smoother edge fidelity
  let curCanvas = document.createElement('canvas');
  curCanvas.width = srcW;
  curCanvas.height = srcH;
  const initCtx = curCanvas.getContext('2d');
  if (!initCtx) throw new Error('Canvas 2D unavailable.');
  initCtx.drawImage(img, 0, 0, srcW, srcH);

  let curW = srcW;
  let curH = srcH;
  while (curW < targetW) {
    const nextW = Math.min(targetW, Math.round(curW * 1.5));
    const nextH = Math.min(targetH, Math.round(curH * 1.5));
    const stepCanvas = document.createElement('canvas');
    stepCanvas.width = nextW;
    stepCanvas.height = nextH;
    const stepCtx = stepCanvas.getContext('2d');
    if (!stepCtx) break;
    stepCtx.imageSmoothingEnabled = true;
    stepCtx.imageSmoothingQuality = 'high';
    stepCtx.drawImage(curCanvas, 0, 0, nextW, nextH);
    curCanvas = stepCanvas;
    curW = nextW;
    curH = nextH;
  }

  // Light unsharp-mask convolution pass to crisp micro-edges
  const outCtx = curCanvas.getContext('2d');
  if (outCtx) {
    const pixels = outCtx.getImageData(0, 0, curW, curH);
    const d = pixels.data;
    const copy = new Uint8ClampedArray(d);
    const amount = 0.28;
    for (let y = 1; y < curH - 1; y++) {
      for (let x = 1; x < curW - 1; x++) {
        const idx = (y * curW + x) * 4;
        for (let c = 0; c < 3; c++) {
          const center = copy[idx + c];
          const avg =
            (copy[((y - 1) * curW + x) * 4 + c] +
              copy[((y + 1) * curW + x) * 4 + c] +
              copy[(y * curW + (x - 1)) * 4 + c] +
              copy[(y * curW + (x + 1)) * 4 + c]) *
            0.25;
          d[idx + c] = Math.max(0, Math.min(255, center + (center - avg) * amount));
        }
      }
    }
    outCtx.putImageData(pixels, 0, 0);
  }

  return {
    dataUrl: curCanvas.toDataURL('image/png'),
    mimeType: 'image/png',
    width: curW,
    height: curH,
  };
}

export async function padImageForOutpaint(
  dataUrl: string,
  direction: 'all' | 'horizontal' | 'vertical'
): Promise<{
  paddedBase64: string;
  mimeType: string;
  previewDataUrl: string;
  width: number;
  height: number;
}> {
  const img = await decodeImage(dataUrl);
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;

  const padX = direction === 'vertical' ? 0 : Math.round(srcW * 0.28);
  const padY = direction === 'horizontal' ? 0 : Math.round(srcH * 0.28);

  const targetW = srcW + padX * 2;
  const targetH = srcH + padY * 2;

  const maxEdge = 1280;
  const scale = Math.min(1, maxEdge / Math.max(targetW, targetH));
  const outW = Math.round(targetW * scale);
  const outH = Math.round(targetH * scale);
  const drawW = Math.round(srcW * scale);
  const drawH = Math.round(srcH * scale);
  const drawX = Math.round(padX * scale);
  const drawY = Math.round(padY * scale);

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable.');

  // Subtle neutral edge extension backdrop for AI outpainting cues
  ctx.fillStyle = '#0f1320';
  ctx.fillRect(0, 0, outW, outH);
  ctx.drawImage(img, drawX, drawY, drawW, drawH);

  const outUrl = canvas.toDataURL('image/png');
  return {
    paddedBase64: outUrl.split(',')[1] || '',
    mimeType: 'image/png',
    previewDataUrl: outUrl,
    width: outW,
    height: outH,
  };
}
