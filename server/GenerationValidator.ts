import type {
  AIToolId,
  AspectRatioOption,
  GenerateImageRequestPayload,
  ImageStyleOption,
  ImageTransformMode,
  ModelCapabilityInfo,
  QualityOption,
  ResolutionOption,
} from '../src/types/generator.ts';

const VALID_STYLES = new Set<ImageStyleOption>([
  'Photorealistic',
  'Cinematic',
  'Anime',
  '3D Render',
  'Digital Art',
  'Oil Painting',
  'Fantasy',
  'Product Photography',
  'Fashion Photography',
  'Architecture',
  'Minimalist',
  'Cartoon',
  'Watercolor',
  'Cyberpunk',
  'Vintage',
  'Luxury Editorial',
]);

const VALID_ASPECT_RATIOS = new Set<AspectRatioOption>([
  '1:1',
  '16:9',
  '9:16',
  '4:3',
  '3:2',
]);

const VALID_RESOLUTIONS = new Set<ResolutionOption>(['1K', '2K', '4K']);
const VALID_QUALITIES = new Set<QualityOption>(['standard', 'hd']);
const VALID_TRANSFORM_MODES = new Set<ImageTransformMode>([
  'reference',
  'edit',
  'background',
  'style',
]);
const VALID_TOOLS = new Set<AIToolId>([
  'text-to-image',
  'image-to-image',
  'edit',
  'background-remove',
  'background-generate',
  'upscale',
  'variations',
  'restore',
  'outpaint',
  'inpaint',
  'style-transfer',
]);
const VALID_IMAGE_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);

const IMAGE_REQUIRED_TOOLS = new Set<AIToolId>([
  'image-to-image',
  'edit',
  'background-remove',
  'background-generate',
  'upscale',
  'variations',
  'restore',
  'outpaint',
  'inpaint',
  'style-transfer',
]);

const DEFAULT_PROMPT_BY_TOOL: Partial<Record<AIToolId, string>> = {
  'background-remove':
    'Isolate the primary foreground subject cleanly on a pure transparent background with sharp edge separation.',
  upscale:
    'Enhance fine micro-detail, edge sharpness, and surface clarity while strictly preserving the original composition and colors.',
  variations:
    'Create creative variations of the uploaded image preserving the core subject, visual mood, and composition.',
  restore:
    'Restore image clarity, repair compression noise, scratches, and fading, and recover natural tonal detail faithfully.',
  outpaint:
    'Seamlessly extend the scene outward into the padded canvas borders, matching perspective, lighting, and textures naturally.',
};

export interface ValidatedGenerationInput {
  prompt: string;
  negativePrompt?: string;
  style: ImageStyleOption;
  aspectRatio: AspectRatioOption;
  resolution?: ResolutionOption;
  quality?: QualityOption;
  count: number;
  seed?: number;
  model: string;
  toolMode: AIToolId;
  referenceImage?: {
    mimeType: string;
    base64Data: string;
  };
  maskImage?: {
    mimeType: string;
    base64Data: string;
  };
  outpaintDirection?: 'all' | 'horizontal' | 'vertical';
  transformMode?: ImageTransformMode;
}

export class ValidationError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'ValidationError';
    this.statusCode = statusCode;
  }
}

export function validateGenerationPayload(
  rawBody: unknown,
  availableModels: ModelCapabilityInfo[],
  defaultModel: string
): ValidatedGenerationInput {
  if (!rawBody || typeof rawBody !== 'object') {
    throw new ValidationError('Request body must be a JSON object.');
  }

  const body = rawBody as Partial<GenerateImageRequestPayload>;

  const toolMode: AIToolId =
    body.toolMode && VALID_TOOLS.has(body.toolMode) ? body.toolMode : 'text-to-image';

  const rawPrompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
  const fallbackPrompt = DEFAULT_PROMPT_BY_TOOL[toolMode] || '';
  const prompt = rawPrompt.length >= 2 ? rawPrompt : fallbackPrompt;

  if (prompt.length < 2) {
    throw new ValidationError('Please enter a descriptive prompt of at least 2 characters.');
  }
  if (prompt.length > 4000) {
    throw new ValidationError('Prompt exceeds the maximum length of 4,000 characters.');
  }

  const negativePrompt =
    typeof body.negativePrompt === 'string' && body.negativePrompt.trim().length > 0
      ? body.negativePrompt.trim().slice(0, 1000)
      : undefined;

  const style: ImageStyleOption =
    body.style && VALID_STYLES.has(body.style) ? body.style : 'Photorealistic';

  const aspectRatio: AspectRatioOption =
    body.aspectRatio && VALID_ASPECT_RATIOS.has(body.aspectRatio)
      ? body.aspectRatio
      : '1:1';

  const requestedModel =
    typeof body.model === 'string' && body.model.trim().length > 0
      ? body.model.trim()
      : defaultModel;

  const modelCap =
    availableModels.find((m) => m.id === requestedModel) || availableModels[0];

  if (!modelCap) {
    throw new ValidationError('No valid image generation model is configured on the server.');
  }

  const rawCount = typeof body.count === 'number' ? Math.round(body.count) : 1;
  const count = Math.max(1, Math.min(modelCap.maxImages, rawCount));

  let resolution: ResolutionOption | undefined;
  if (
    body.resolution &&
    VALID_RESOLUTIONS.has(body.resolution) &&
    modelCap.supportedResolutions.includes(body.resolution)
  ) {
    resolution = body.resolution;
  } else if (modelCap.supportedResolutions.length > 0) {
    resolution = modelCap.supportedResolutions[0];
  }

  const quality: QualityOption | undefined =
    modelCap.supportsQuality && body.quality && VALID_QUALITIES.has(body.quality)
      ? body.quality
      : modelCap.supportsQuality
      ? 'standard'
      : undefined;

  let seed: number | undefined;
  if (modelCap.supportsSeed && body.seed !== undefined && body.seed !== null) {
    const parsedSeed = Number(body.seed);
    if (!Number.isInteger(parsedSeed) || parsedSeed < 0 || parsedSeed > 2147483647) {
      throw new ValidationError('Seed must be an integer between 0 and 2,147,483,647.');
    }
    seed = parsedSeed;
  }

  if (IMAGE_REQUIRED_TOOLS.has(toolMode) && !body.referenceImage) {
    throw new ValidationError(`Please upload a source image to use the ${toolMode} tool.`);
  }

  let referenceImage: { mimeType: string; base64Data: string } | undefined;
  let maskImage: { mimeType: string; base64Data: string } | undefined;
  let transformMode: ImageTransformMode | undefined;

  if (body.referenceImage) {
    if (!modelCap.supportsImageToImage) {
      throw new ValidationError(
        `The selected model (${modelCap.label}) does not support image-to-image inputs.`
      );
    }
    const { mimeType, base64Data } = body.referenceImage;
    if (typeof mimeType !== 'string' || !VALID_IMAGE_MIMES.has(mimeType.toLowerCase())) {
      throw new ValidationError('Unsupported image format. Please use JPG, PNG, or WEBP.');
    }
    if (typeof base64Data !== 'string' || base64Data.length < 16) {
      throw new ValidationError('Uploaded image data is empty or invalid.');
    }
    if (base64Data.length > 14 * 1024 * 1024) {
      throw new ValidationError('Uploaded image exceeds the 10 MB server limit.');
    }
    referenceImage = {
      mimeType: mimeType.toLowerCase() === 'image/jpg' ? 'image/jpeg' : mimeType.toLowerCase(),
      base64Data,
    };
    transformMode =
      body.transformMode && VALID_TRANSFORM_MODES.has(body.transformMode)
        ? body.transformMode
        : 'reference';
  }

  if (toolMode === 'inpaint') {
    if (!body.maskImage?.base64Data) {
      throw new ValidationError('Please paint a mask region on the image before running AI Inpainting.');
    }
    maskImage = {
      mimeType: 'image/png',
      base64Data: body.maskImage.base64Data,
    };
  }

  const outpaintDirection =
    body.outpaintDirection === 'horizontal' ||
    body.outpaintDirection === 'vertical' ||
    body.outpaintDirection === 'all'
      ? body.outpaintDirection
      : undefined;

  return {
    prompt,
    negativePrompt: modelCap.supportsNegativePrompt ? negativePrompt : undefined,
    style,
    aspectRatio,
    resolution,
    quality,
    count,
    seed,
    model: modelCap.id,
    toolMode,
    referenceImage,
    maskImage,
    outpaintDirection,
    transformMode,
  };
}
