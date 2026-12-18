import { ColorSwatch, PixelVisionMetrics } from '../types/app';

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      case bn:
        h = (rn - gn) / d + 4;
        break;
    }
    h /= 6;
  }

  return [h * 360, s * 100, l * 100];
}

function getPerceptualColorName(r: number, g: number, b: number): string {
  const [h, s, l] = rgbToHsl(r, g, b);

  if (l < 11) return 'Obsidian Black';
  if (l > 91 && s < 14) return 'Pure Ivory';
  if (s < 10) {
    if (l < 28) return 'Charcoal Gray';
    if (l < 52) return 'Slate Gray';
    if (l < 76) return 'Silver Mist';
    return 'Warm Off-White';
  }

  const prefix = l < 30 ? 'Deep ' : l > 72 ? 'Soft ' : s > 68 ? 'Vivid ' : '';

  if (h < 15 || h >= 345) return `${prefix}Crimson Red`.trim();
  if (h < 35) return l < 40 ? 'Rust Brown' : `${prefix}Terracotta Orange`.trim();
  if (h < 52) return l < 38 ? 'Warm Bronze' : `${prefix}Amber Gold`.trim();
  if (h < 68) return `${prefix}Sunlit Yellow`.trim();
  if (h < 145) return `${prefix}Emerald Green`.trim();
  if (h < 178) return `${prefix}Teal Cyan`.trim();
  if (h < 210) return `${prefix}Sky Azure`.trim();
  if (h < 245) return `${prefix}Cobalt Blue`.trim();
  if (h < 275) return `${prefix}Royal Indigo`.trim();
  if (h < 310) return `${prefix}Amethyst Violet`.trim();
  return `${prefix}Rose Magenta`.trim();
}

function getAspectRatioLabel(w: number, h: number): { label: string; orientation: 'landscape' | 'portrait' | 'square' } {
  const ratio = w / h;
  const orientation: 'landscape' | 'portrait' | 'square' =
    Math.abs(ratio - 1) < 0.08 ? 'square' : ratio > 1 ? 'landscape' : 'portrait';

  const standards: Array<[number, string]> = [
    [16 / 9, '16:9 Widescreen'],
    [16 / 10, '16:10 Display'],
    [3 / 2, '3:2 Classic Photo'],
    [4 / 3, '4:3 Standard'],
    [1, '1:1 Square'],
    [4 / 5, '4:5 Editorial Portrait'],
    [3 / 4, '3:4 Portrait'],
    [2 / 3, '2:3 Vertical Photo'],
    [9 / 16, '9:16 Vertical'],
    [21 / 9, '21:9 Ultrawide'],
  ];

  let bestLabel = `${w}:${h}`;
  let bestDiff = Infinity;
  for (const [target, lbl] of standards) {
    const diff = Math.abs(ratio - target);
    if (diff < bestDiff && diff < 0.12) {
      bestDiff = diff;
      bestLabel = lbl;
    }
  }
  return { label: bestLabel, orientation };
}

export async function extractPixelsAndVisionInput(
  dataUrl: string,
  maxModelEdge = 768
): Promise<{
  pixelMetrics: PixelVisionMetrics;
  visionInput: { buffer: ArrayBuffer; width: number; height: number };
}> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Failed to decode image pixels for local vision analysis.'));
    image.src = dataUrl;
  });

  const origW = img.naturalWidth || img.width;
  const origH = img.naturalHeight || img.height;
  const { label: aspectRatioLabel, orientation } = getAspectRatioLabel(origW, origH);

  // Prepare resized RGBA buffer for the local ONNX vision worker (<= maxModelEdge)
  const modelScale = Math.min(1, maxModelEdge / Math.max(origW, origH));
  const modelW = Math.max(32, Math.round(origW * modelScale));
  const modelH = Math.max(32, Math.round(origH * modelScale));
  const modelCanvas = document.createElement('canvas');
  modelCanvas.width = modelW;
  modelCanvas.height = modelH;
  const modelCtx = modelCanvas.getContext('2d', { willReadFrequently: true });
  if (!modelCtx) {
    throw new Error('2D Canvas context unavailable for vision preprocessing.');
  }
  modelCtx.drawImage(img, 0, 0, modelW, modelH);
  const modelImageData = modelCtx.getImageData(0, 0, modelW, modelH);
  const visionBuffer = modelImageData.data.buffer;

  // Downscale for deterministic CV math (draws from already-resized modelCanvas for speed)
  const sampleSize = 80;
  const scale = Math.min(1, sampleSize / Math.max(modelW, modelH));
  const w = Math.max(24, Math.round(modelW * scale));
  const h = Math.max(24, Math.round(modelH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('2D Canvas context unavailable for pixel analysis.');
  }

  ctx.drawImage(modelCanvas, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  const totalPixels = w * h;

  // Color quantization via 24-bin coarse buckets + centroid refinement
  const buckets = new Map<string, { rSum: number; gSum: number; bSum: number; count: number }>();
  let lumSum = 0;
  let shadowCount = 0;
  let highlightCount = 0;
  let warmScore = 0;
  let coolScore = 0;

  let leftLum = 0;
  let rightLum = 0;
  let topLum = 0;
  let bottomLum = 0;

  const gray = new Float32Array(totalPixels);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];

      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      gray[y * w + x] = lum;
      lumSum += lum;

      if (lum < 48) shadowCount++;
      if (lum > 215) highlightCount++;

      if (x < w / 2) leftLum += lum;
      else rightLum += lum;
      if (y < h / 2) topLum += lum;
      else bottomLum += lum;

      // Warm vs cool pixel signal
      if (r - b > 18) warmScore++;
      else if (b - r > 18) coolScore++;

      // 5-bit per channel quantization key (32x32x32)
      const qr = r >> 4;
      const qg = g >> 4;
      const qb = b >> 4;
      const key = `${qr}-${qg}-${qb}`;
      const existing = buckets.get(key);
      if (existing) {
        existing.rSum += r;
        existing.gSum += g;
        existing.bSum += b;
        existing.count++;
      } else {
        buckets.set(key, { rSum: r, gSum: g, bSum: b, count: 1 });
      }
    }
  }

  // Merge nearby color buckets into distinct perceptual swatches
  const sortedBuckets = Array.from(buckets.values()).sort((a, b) => b.count - a.count);
  const mergedSwatches: Array<{ r: number; g: number; b: number; count: number }> = [];

  for (const b of sortedBuckets) {
    const mr = b.rSum / b.count;
    const mg = b.gSum / b.count;
    const mb = b.bSum / b.count;

    const match = mergedSwatches.find((s) => {
      const dist = Math.hypot(s.r - mr, s.g - mg, s.b - mb);
      return dist < 44;
    });

    if (match) {
      const combinedCount = match.count + b.count;
      match.r = (match.r * match.count + mr * b.count) / combinedCount;
      match.g = (match.g * match.count + mg * b.count) / combinedCount;
      match.b = (match.b * match.count + mb * b.count) / combinedCount;
      match.count = combinedCount;
    } else {
      mergedSwatches.push({ r: mr, g: mg, b: mb, count: b.count });
    }
    if (mergedSwatches.length >= 12) break;
  }

  const topSwatches: ColorSwatch[] = mergedSwatches
    .sort((a, b) => b.count - a.count)
    .slice(0, 5)
    .map((s) => {
      const [, sat, light] = rgbToHsl(s.r, s.g, s.b);
      return {
        hex: rgbToHex(s.r, s.g, s.b),
        name: getPerceptualColorName(s.r, s.g, s.b),
        percentage: Math.max(1, Math.round((s.count / totalPixels) * 100)),
        saturation: Math.round(sat),
        lightness: Math.round(light),
      };
    });

  // Compute flat color ratio (top 3 raw 16-level buckets coverage)
  const topThreeRawCoverage =
    sortedBuckets.slice(0, 3).reduce((acc, item) => acc + item.count, 0) / totalPixels;

  // Luminance std dev (contrast), Laplacian sharpness center vs edge, visual weight center
  const meanLuminance = lumSum / totalPixels;
  let lumVarSum = 0;
  let centerLapSum = 0;
  let centerCount = 0;
  let outerLapSum = 0;
  let outerCount = 0;
  let edgePixels = 0;

  let weightX = 0;
  let weightY = 0;
  let totalWeight = 0;

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      const lum = gray[idx];
      lumVarSum += (lum - meanLuminance) ** 2;

      // Sobel-like gradient magnitude + Laplacian
      const gx = Math.abs(gray[idx + 1] - gray[idx - 1]);
      const gy = Math.abs(gray[idx + w] - gray[idx - w]);
      const grad = gx + gy;
      if (grad > 28) edgePixels++;

      const lap = Math.abs(4 * lum - gray[idx - 1] - gray[idx + 1] - gray[idx - w] - gray[idx + w]);

      const inCenter = x > w * 0.25 && x < w * 0.75 && y > h * 0.25 && y < h * 0.75;
      if (inCenter) {
        centerLapSum += lap;
        centerCount++;
      } else {
        outerLapSum += lap;
        outerCount++;
      }

      const salience = grad + Math.abs(lum - meanLuminance) * 0.4;
      weightX += x * salience;
      weightY += y * salience;
      totalWeight += salience;
    }
  }

  const lumStdDev = Math.sqrt(lumVarSum / totalPixels);
  const shadowRatio = shadowCount / totalPixels;
  const highlightRatio = highlightCount / totalPixels;

  const contrastLevel: PixelVisionMetrics['contrastLevel'] =
    lumStdDev > 62 ? 'High Contrast' : lumStdDev < 36 ? 'Low / Soft' : 'Balanced';

  const lightingKey: PixelVisionMetrics['lightingKey'] =
    meanLuminance < 85 ? 'Low-Key / Moody' : meanLuminance > 165 ? 'High-Key / Bright' : 'Mid-Key / Balanced';

  const halfPixels = totalPixels / 2;
  const lrDiff = (leftLum - rightLum) / halfPixels;
  const tbDiff = (topLum - bottomLum) / halfPixels;
  let lightingDirection = 'Even / Balanced Illumination';
  if (Math.abs(lrDiff) > 18 || Math.abs(tbDiff) > 22) {
    const horiz = lrDiff > 18 ? 'left-side' : lrDiff < -18 ? 'right-side' : '';
    const vert = tbDiff > 22 ? 'overhead / upper' : tbDiff < -22 ? 'lower' : '';
    const parts = [vert, horiz].filter(Boolean).join(' and ');
    lightingDirection = `Directional ${parts} key illumination`;
  }

  const warmPct = warmScore / totalPixels;
  const coolPct = coolScore / totalPixels;
  const colorTemperature: PixelVisionMetrics['colorTemperature'] =
    warmPct > 0.14 && coolPct > 0.14
      ? 'Mixed Warm & Cool'
      : warmPct > coolPct + 0.08
      ? 'Warm'
      : coolPct > warmPct + 0.08
      ? 'Cool'
      : 'Neutral';

  const centerSharpness = centerCount > 0 ? centerLapSum / centerCount : 0;
  const edgeSharpness = outerCount > 0 ? outerLapSum / outerCount : 0;
  const sharpnessRatio = edgeSharpness > 0.5 ? centerSharpness / edgeSharpness : 1;

  const dofProfile: PixelVisionMetrics['dofProfile'] =
    sharpnessRatio > 1.75
      ? 'Shallow Depth of Field'
      : sharpnessRatio > 1.25
      ? 'Moderate Depth'
      : 'Deep / Uniform Sharpness';

  const edgeDensity = edgePixels / totalPixels;

  const normX = totalWeight > 0 ? weightX / totalWeight / w : 0.5;
  const normY = totalWeight > 0 ? weightY / totalWeight / h : 0.5;
  const horizPos = normX < 0.42 ? 'left-weighted' : normX > 0.58 ? 'right-weighted' : 'horizontally centered';
  const vertPos = normY < 0.42 ? 'upper-third' : normY > 0.58 ? 'lower-third' : 'vertically centered';
  const focalRegion =
    horizPos === 'horizontally centered' && vertPos === 'vertically centered'
      ? 'Centered symmetrical focal balance'
      : `${horizPos}, ${vertPos} compositional weight`;

  const saturatedCount = topSwatches.filter((c) => c.saturation > 45).length;
  const colorHarmony =
    saturatedCount === 0
      ? 'Monochromatic / neutral tonal palette'
      : saturatedCount === 1
      ? 'Restrained neutral base with a single chromatic accent'
      : colorTemperature === 'Mixed Warm & Cool'
      ? 'Complementary warm-and-cool color contrast'
      : 'Cohesive multi-hue chromatic palette';

  return {
    pixelMetrics: {
      width: origW,
      height: origH,
      aspectRatioLabel,
      orientation,
      dominantColors: topSwatches,
      colorHarmony,
      meanLuminance: Math.round(meanLuminance),
      shadowRatio: Number(shadowRatio.toFixed(2)),
      highlightRatio: Number(highlightRatio.toFixed(2)),
      contrastLevel,
      lightingDirection,
      lightingKey,
      colorTemperature,
      centerSharpness: Number(centerSharpness.toFixed(1)),
      edgeSharpness: Number(edgeSharpness.toFixed(1)),
      dofProfile,
      edgeDensity: Number(edgeDensity.toFixed(3)),
      flatColorRatio: Number(topThreeRawCoverage.toFixed(2)),
      focalRegion,
    },
    visionInput: {
      buffer: visionBuffer,
      width: modelW,
      height: modelH,
    },
  };
}
