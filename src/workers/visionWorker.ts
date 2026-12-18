import {
  AutoProcessor,
  Florence2ForConditionalGeneration,
  Florence2Processor,
  RawImage,
  Tensor,
  env,
  pipeline,
} from '@huggingface/transformers';
import type {
  AnalysisSpeed,
  DetectedObjectItem,
  ModelProfile,
  PreferredDevice,
  ZeroShotClassification,
} from '../types/app';

// Cache downloaded ONNX weights & WASM binaries locally in Browser Cache API.
env.allowLocalModels = false;
env.useBrowserCache = true;
env.useWasmCache = true;

// Optimize ONNX Runtime Web WASM execution inside Web Worker
if (env.backends?.onnx?.wasm) {
  env.backends.onnx.wasm.proxy = false;
  env.backends.onnx.wasm.simd = true;
  env.backends.onnx.wasm.numThreads =
    typeof self !== 'undefined' && (self as any).crossOriginIsolated
      ? Math.min(4, navigator.hardwareConcurrency || 4)
      : 1;
}

const FLORENCE_MODEL_ID = 'onnx-community/Florence-2-base-ft';
const VIT_GPT2_MODEL_ID = 'Xenova/vit-gpt2-image-captioning';
const CLIP_MODEL_ID = 'Xenova/clip-vit-base-patch32';

interface FlorenceBundle {
  kind: 'florence';
  modelId: string;
  backend: 'webgpu' | 'wasm';
  processor: Florence2Processor;
  model: Florence2ForConditionalGeneration;
}

interface FastClipBundle {
  kind: 'vit-gpt2-clip';
  modelId: string;
  backend: 'webgpu' | 'wasm';
  captioner: any;
  clipClassifier: any;
}

type LoadedBundle = FlorenceBundle | FastClipBundle;

let loadedBundle: LoadedBundle | null = null;
let loadingPromise: Promise<LoadedBundle> | null = null;

async function detectWebGpuSupport(): Promise<boolean> {
  try {
    const nav = self.navigator as Navigator & {
      gpu?: { requestAdapter: () => Promise<unknown | null> };
    };
    if (!nav?.gpu) return false;
    const adapter = await nav.gpu.requestAdapter();
    return Boolean(adapter);
  } catch {
    return false;
  }
}

function postProgress(payload: {
  requestId?: string;
  stage: string;
  file?: string;
  progress?: number;
  loaded?: number;
  total?: number;
}) {
  self.postMessage({
    type: 'progress',
    ...payload,
  });
}

async function resolveDevice(preferred: PreferredDevice): Promise<'webgpu' | 'wasm'> {
  if (preferred === 'wasm') return 'wasm';
  const hasWebGpu = await detectWebGpuSupport();
  if (preferred === 'webgpu' && !hasWebGpu) {
    throw new Error(
      'WebGPU was explicitly selected, but no WebGPU adapter is available in this browser.'
    );
  }
  return hasWebGpu ? 'webgpu' : 'wasm';
}

async function loadFlorenceBundle(
  preferredDevice: PreferredDevice,
  requestId?: string
): Promise<FlorenceBundle> {
  const initialDevice = await resolveDevice(preferredDevice);
  const progressCallback = (info: any) => {
    if (info?.status === 'progress' || info?.status === 'initiate' || info?.status === 'done') {
      postProgress({
        requestId,
        stage: 'Downloading local ONNX vision model weights (cached in browser)',
        file: info.file,
        progress: typeof info.progress === 'number' ? Math.round(info.progress) : undefined,
        loaded: info.loaded,
        total: info.total,
      });
    }
  };

  postProgress({
    requestId,
    stage: `Initializing Florence-2 processor (${initialDevice.toUpperCase()})`,
  });

  const processorPromise = AutoProcessor.from_pretrained(FLORENCE_MODEL_ID, {
    progress_callback: progressCallback,
  }) as Promise<Florence2Processor>;

  const tryLoad = async (backend: 'webgpu' | 'wasm'): Promise<Florence2ForConditionalGeneration> => {
    postProgress({
      requestId,
      stage: `Loading Florence-2 ONNX neural weights on ${backend.toUpperCase()}`,
    });

    const dtypeConfig =
      backend === 'webgpu'
        ? {
            embed_tokens: 'fp16' as const,
            vision_encoder: 'fp16' as const,
            encoder_model: 'q4' as const,
            decoder_model_merged: 'q4' as const,
          }
        : {
            embed_tokens: 'q8' as const,
            vision_encoder: 'q8' as const,
            encoder_model: 'q4' as const,
            decoder_model_merged: 'q4' as const,
          };

    return (await Florence2ForConditionalGeneration.from_pretrained(FLORENCE_MODEL_ID, {
      dtype: dtypeConfig,
      device: backend,
      progress_callback: progressCallback,
    })) as Florence2ForConditionalGeneration;
  };

  let activeBackend = initialDevice;
  let model: Florence2ForConditionalGeneration;
  let processor: Florence2Processor;
  try {
    [processor, model] = await Promise.all([processorPromise, tryLoad(activeBackend)]);
  } catch (err) {
    if (activeBackend === 'webgpu' && preferredDevice === 'auto') {
      postProgress({
        requestId,
        stage: 'WebGPU unavailable for this model; falling back to WASM runtime',
      });
      activeBackend = 'wasm';
      processor = await processorPromise;
      model = await tryLoad('wasm');
    } else {
      throw err;
    }
  }

  return {
    kind: 'florence',
    modelId: FLORENCE_MODEL_ID,
    backend: activeBackend,
    processor,
    model,
  };
}

async function loadFastClipBundle(
  preferredDevice: PreferredDevice,
  requestId?: string
): Promise<FastClipBundle> {
  const initialDevice = await resolveDevice(preferredDevice);
  const progressCallback = (info: any) => {
    if (info?.status === 'progress' || info?.status === 'initiate' || info?.status === 'done') {
      postProgress({
        requestId,
        stage: 'Downloading lightweight ViT-GPT2 & CLIP ONNX models (cached in browser)',
        file: info.file,
        progress: typeof info.progress === 'number' ? Math.round(info.progress) : undefined,
        loaded: info.loaded,
        total: info.total,
      });
    }
  };

  const tryCreate = async (backend: 'webgpu' | 'wasm') => {
    postProgress({
      requestId,
      stage: `Loading ViT-GPT2 + CLIP pipelines on ${backend.toUpperCase()}`,
    });
    const [captioner, clipClassifier] = await Promise.all([
      pipeline('image-to-text', VIT_GPT2_MODEL_ID, {
        device: backend,
        dtype: 'q8',
        progress_callback: progressCallback,
      }),
      pipeline('zero-shot-image-classification', CLIP_MODEL_ID, {
        device: backend,
        dtype: 'q8',
        progress_callback: progressCallback,
      }),
    ]);
    return { captioner, clipClassifier, backend };
  };

  try {
    const res = await tryCreate(initialDevice);
    return {
      kind: 'vit-gpt2-clip',
      modelId: `${VIT_GPT2_MODEL_ID} + ${CLIP_MODEL_ID}`,
      backend: res.backend,
      captioner: res.captioner,
      clipClassifier: res.clipClassifier,
    };
  } catch (err) {
    if (initialDevice === 'webgpu' && preferredDevice === 'auto') {
      postProgress({
        requestId,
        stage: 'WebGPU unavailable; falling back to WASM runtime',
      });
      const res = await tryCreate('wasm');
      return {
        kind: 'vit-gpt2-clip',
        modelId: `${VIT_GPT2_MODEL_ID} + ${CLIP_MODEL_ID}`,
        backend: 'wasm',
        captioner: res.captioner,
        clipClassifier: res.clipClassifier,
      };
    }
    throw err;
  }
}

async function ensureModelLoaded(
  profile: ModelProfile,
  preferredDevice: PreferredDevice,
  requestId?: string
): Promise<LoadedBundle> {
  const desiredKind = profile === 'florence-2-base' ? 'florence' : 'vit-gpt2-clip';
  if (loadedBundle && loadedBundle.kind === desiredKind) {
    return loadedBundle;
  }

  if (loadingPromise) {
    const current = await loadingPromise;
    if (current.kind === desiredKind) return current;
  }

  loadedBundle = null;
  loadingPromise =
    desiredKind === 'florence'
      ? loadFlorenceBundle(preferredDevice, requestId)
      : loadFastClipBundle(preferredDevice, requestId);

  try {
    loadedBundle = await loadingPromise;
    return loadedBundle;
  } finally {
    loadingPromise = null;
  }
}

function describeRegion(x1: number, y1: number, x2: number, y2: number): string {
  const cx = (x1 + x2) / 2;
  const cy = (y1 + y2) / 2;
  const h = cx < 0.36 ? 'left' : cx > 0.64 ? 'right' : 'center';
  const v = cy < 0.36 ? 'upper' : cy > 0.64 ? 'lower' : 'middle';
  if (h === 'center' && v === 'middle') return 'center foreground';
  return `${v}-${h}`;
}

async function runFlorenceInference(
  bundle: FlorenceBundle,
  rawImage: RawImage,
  requestId: string,
  analysisSpeed: AnalysisSpeed,
  preferOcrFromPixels: boolean
) {
  const isFast = analysisSpeed === 'fast';
  const captionTask = isFast ? '<DETAILED_CAPTION>' : '<MORE_DETAILED_CAPTION>';
  const captionBudget = isFast ? 56 : 160;
  const odBudget = 96;
  const ocrBudget = 64;

  // Pre-compute image pixel tensor ONCE and reuse across task passes
  const imageInputs = await bundle.processor.image_processor!(rawImage);

  const runTaskWithCachedImage = async (task: string, maxNewTokens: number) => {
    const prompts = bundle.processor.construct_prompts(task);
    const textInputs = bundle.processor.tokenizer!(prompts);
    const generatedIds = await bundle.model.generate({
      ...imageInputs,
      ...textInputs,
      max_new_tokens: maxNewTokens,
      do_sample: false,
    });
    const decoded = bundle.processor.batch_decode(generatedIds as Tensor, {
      skip_special_tokens: false,
    })[0];
    return bundle.processor.post_process_generation(decoded, task, rawImage.size);
  };

  postProgress({
    requestId,
    stage: isFast
      ? 'Running fast Florence-2 scene captioning'
      : 'Running deep Florence-2 scene captioning',
    progress: 45,
  });
  const detailedOut = await runTaskWithCachedImage(captionTask, captionBudget);
  const detailedCaption = String(detailedOut[captionTask] ?? '').trim();

  const [imgW, imgH] = rawImage.size;
  const detectedObjects: DetectedObjectItem[] = [];
  let detectedText: string[] = [];

  // In Fast mode, skip secondary <OD> and <OCR> decoder passes for 2.5x-3x faster prompt delivery
  if (!isFast) {
    postProgress({
      requestId,
      stage: 'Detecting objects and spatial bounds',
      progress: 72,
    });
    const odOut = await runTaskWithCachedImage('<OD>', odBudget);
    const odData = odOut['<OD>'] as { bboxes?: number[][]; labels?: string[] } | undefined;

    if (odData?.bboxes && odData?.labels) {
      for (let i = 0; i < odData.bboxes.length; i++) {
        const box = odData.bboxes[i];
        const label = odData.labels[i]?.trim();
        if (!box || box.length < 4 || !label) continue;
        const x1 = Math.max(0, Math.min(1, box[0] / imgW));
        const y1 = Math.max(0, Math.min(1, box[1] / imgH));
        const x2 = Math.max(0, Math.min(1, box[2] / imgW));
        const y2 = Math.max(0, Math.min(1, box[3] / imgH));
        const area = Math.max(0, (x2 - x1) * (y2 - y1));
        detectedObjects.push({
          label,
          bbox: [x1, y1, x2, y2],
          regionLabel: describeRegion(x1, y1, x2, y2),
          relativeArea: Number(area.toFixed(3)),
        });
      }
    }

    const lowerCap = detailedCaption.toLowerCase();
    const captionMentionsText =
      lowerCap.includes('text') ||
      lowerCap.includes('word') ||
      lowerCap.includes('sign') ||
      lowerCap.includes('screen') ||
      lowerCap.includes('website') ||
      lowerCap.includes('logo') ||
      lowerCap.includes('label') ||
      lowerCap.includes('interface');

    if (preferOcrFromPixels || captionMentionsText) {
      postProgress({
        requestId,
        stage: 'Reading visible typography via OCR',
        progress: 88,
      });
      const ocrOut = await runTaskWithCachedImage('<OCR>', ocrBudget);
      const ocrRaw = String(ocrOut['<OCR>'] ?? '').trim();
      detectedText = ocrRaw
        ? ocrRaw
            .split(/\n+/)
            .map((s) => s.trim())
            .filter((s) => s.length >= 2 && s.length <= 120)
            .slice(0, 8)
        : [];
    }
  }

  const firstSentenceMatch = detailedCaption.match(/^[^.!?]+[.!?]/);
  const caption = firstSentenceMatch ? firstSentenceMatch[0].trim() : detailedCaption;

  return {
    caption,
    detailedCaption,
    detectedObjects: detectedObjects.sort((a, b) => b.relativeArea - a.relativeArea).slice(0, 12),
    detectedText,
  };
}

const CLIP_CATEGORY_LABELS = [
  'commercial product photography',
  'website landing page UI design',
  'mobile or desktop app UI screenshot',
  'character concept art portrait',
  'fashion outfit editorial lookbook',
  '3D rendered CGI model',
  'realistic photograph',
  'cinematic movie frame',
  'landscape environment scenery',
  'minimalist graphic logo or brand mark',
  'architectural interior room design',
  'digital illustration or painting',
];

const FAST_CLIP_CATEGORY_LABELS = [
  'commercial product photography',
  'website or app UI design',
  '3D rendered CGI model',
  'realistic photograph',
  'digital illustration or painting',
  'cinematic movie frame',
];

const CLIP_LIGHTING_LABELS = [
  'soft diffused studio lighting',
  'natural daylight',
  'warm golden hour sunlight',
  'moody low-key dramatic shadows',
  'cool overcast ambient light',
  'bright high-key white lighting',
];

const FAST_CLIP_LIGHTING_LABELS = [
  'soft diffused studio lighting',
  'natural daylight',
  'moody low-key dramatic shadows',
];

const CLIP_STYLE_LABELS = [
  'photorealistic photography',
  '3D CGI render',
  '2D digital illustration',
  'modern UI web interface',
  'flat vector graphic design',
  'cinematic film look',
];

const FAST_CLIP_STYLE_LABELS = [
  'photorealistic photography',
  '3D CGI render',
  '2D digital illustration',
];

const CLIP_CAMERA_LABELS = [
  'close-up macro shot',
  'medium eye-level shot',
  'wide-angle environmental framing',
  'overhead flat-lay top-down angle',
  'orthographic front-on screen view',
  'isometric three-quarter angle',
];

const FAST_CLIP_CAMERA_LABELS = [
  'close-up macro shot',
  'medium eye-level shot',
  'wide-angle environmental framing',
];

async function runFastClipInference(
  bundle: FastClipBundle,
  rawImage: RawImage,
  requestId: string,
  analysisSpeed: AnalysisSpeed
) {
  const isFast = analysisSpeed === 'fast';
  postProgress({
    requestId,
    stage: isFast
      ? 'Running fast ViT-GPT2 & CLIP analysis'
      : 'Running ViT-GPT2 captioning & CLIP zero-shot classification',
    progress: 52,
  });

  const catLabels = isFast ? FAST_CLIP_CATEGORY_LABELS : CLIP_CATEGORY_LABELS;
  const lightLabels = isFast ? FAST_CLIP_LIGHTING_LABELS : CLIP_LIGHTING_LABELS;
  const styleLabels = isFast ? FAST_CLIP_STYLE_LABELS : CLIP_STYLE_LABELS;
  const camLabels = isFast ? FAST_CLIP_CAMERA_LABELS : CLIP_CAMERA_LABELS;

  const allClipLabels = [...catLabels, ...lightLabels, ...styleLabels, ...camLabels];

  const [captionRes, clipAllRes] = await Promise.all([
    bundle.captioner(rawImage, {
      max_new_tokens: isFast ? 24 : 44,
      num_beams: 1,
    }),
    bundle.clipClassifier(rawImage, allClipLabels),
  ]);

  const baseCaption = String(captionRes?.[0]?.generated_text ?? '').trim();
  const scoreMap = new Map<string, number>();
  for (const item of clipAllRes || []) {
    scoreMap.set(item.label, item.score);
  }

  const pickSorted = (labels: string[]) =>
    labels
      .map((label) => ({ label, score: scoreMap.get(label) ?? 0 }))
      .sort((a, b) => b.score - a.score);

  const zeroShot: ZeroShotClassification = {
    categoryScores: pickSorted(catLabels),
    lightingScores: pickSorted(lightLabels),
    styleScores: pickSorted(styleLabels),
    cameraScores: pickSorted(camLabels),
  };

  const topCat = zeroShot.categoryScores[0]?.label ?? '';
  const topLight = zeroShot.lightingScores[0]?.label ?? '';
  const topStyle = zeroShot.styleScores[0]?.label ?? '';
  const topCam = zeroShot.cameraScores[0]?.label ?? '';

  const detailedCaption = [
    baseCaption ? `${baseCaption.charAt(0).toUpperCase()}${baseCaption.slice(1)}.` : '',
    topCat ? `Visual classification indicates ${topCat}.` : '',
    topStyle && topLight ? `Styled as ${topStyle} with ${topLight}.` : '',
    topCam ? `Framed as a ${topCam}.` : '',
  ]
    .filter(Boolean)
    .join(' ');

  return {
    caption: baseCaption,
    detailedCaption,
    detectedObjects: [] as DetectedObjectItem[],
    detectedText: [] as string[],
    zeroShot,
  };
}

self.onmessage = async (event: MessageEvent) => {
  const msg = event.data;
  if (!msg || !msg.type) return;

  if (msg.type === 'preload') {
    const { requestId, modelProfile, preferredDevice } = msg as {
      requestId: string;
      modelProfile: ModelProfile;
      preferredDevice: PreferredDevice;
    };
    try {
      const bundle = await ensureModelLoaded(modelProfile, preferredDevice, requestId);
      self.postMessage({
        type: 'ready',
        requestId,
        modelId: bundle.modelId,
        backend: bundle.backend,
      });
    } catch (err: any) {
      self.postMessage({
        type: 'error',
        requestId,
        message: err?.message || 'Failed to load local vision model.',
      });
    }
    return;
  }

  if (msg.type === 'analyze') {
    const {
      requestId,
      rawBuffer,
      rawWidth,
      rawHeight,
      modelProfile,
      preferredDevice,
      analysisSpeed,
      preferOcrFromPixels,
    } = msg as {
      requestId: string;
      rawBuffer: ArrayBuffer;
      rawWidth: number;
      rawHeight: number;
      modelProfile: ModelProfile;
      preferredDevice: PreferredDevice;
      analysisSpeed: AnalysisSpeed;
      preferOcrFromPixels: boolean;
    };
    try {
      const start = performance.now();
      const bundle = await ensureModelLoaded(modelProfile, preferredDevice, requestId);

      // Zero-copy RawImage directly from transferred RGBA ArrayBuffer
      const rawImage = new RawImage(
        new Uint8ClampedArray(rawBuffer),
        rawWidth,
        rawHeight,
        4
      ).rgb();

      const output =
        bundle.kind === 'florence'
          ? await runFlorenceInference(
              bundle,
              rawImage,
              requestId,
              analysisSpeed || 'fast',
              Boolean(preferOcrFromPixels)
            )
          : await runFastClipInference(
              bundle,
              rawImage,
              requestId,
              analysisSpeed || 'fast'
            );

      const inferenceMs = Math.round(performance.now() - start);

      self.postMessage({
        type: 'result',
        requestId,
        modelId: bundle.modelId,
        modelDisplayName:
          bundle.kind === 'florence'
            ? 'Florence-2 Base (Local ONNX)'
            : 'ViT-GPT2 + CLIP (Local ONNX)',
        backend: bundle.backend,
        inferenceMs,
        ...output,
      });
    } catch (err: any) {
      self.postMessage({
        type: 'error',
        requestId,
        message:
          err?.message ||
          'Local vision inference failed. Ensure your browser supports WebGPU or WebAssembly and has sufficient memory.',
      });
    }
  }
};
