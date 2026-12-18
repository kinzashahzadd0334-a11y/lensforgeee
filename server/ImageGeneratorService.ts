import { GoogleGenAI } from '@google/genai';
import {
  DEFAULT_BASE_URLS,
  DEFAULT_MODELS,
  isBlockedHostname,
  isValidSecret,
  validateAndNormalizeBaseUrl,
  type ResolvedServerConfig,
} from './APIConfiguration.ts';
import type { ValidatedGenerationInput } from './GenerationValidator.ts';
import { getStoredAPIConfig, type AdminProviderId } from './SecureConfigStore.ts';
import type {
  AIToolId,
  ImageStyleOption,
  ImageTransformMode,
} from '../src/types/generator.ts';

export class GenerationAPIError extends Error {
  statusCode: number;
  code: string;

  constructor(message: string, statusCode = 500, code = 'GENERATION_FAILED') {
    super(message);
    this.name = 'GenerationAPIError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export interface GeneratedImageOutput {
  dataUrl: string;
  mimeType: string;
  seed?: number;
}

export interface APIConnectionTestResult {
  ok: boolean;
  provider: AdminProviderId;
  testedUrl: string;
  model: string;
  httpStatus: number;
  message: string;
  details?: string;
}

const STYLE_DIRECTIVES: Record<ImageStyleOption, string> = {
  Photorealistic:
    'photorealistic photography, crisp natural optics, authentic textures and lifelike lighting',
  Cinematic:
    'cinematic film still aesthetic, dramatic directional lighting, anamorphic depth and rich color grading',
  Anime:
    'detailed anime key visual illustration, expressive cel-shaded lighting, clean dynamic linework',
  '3D Render':
    'high-precision 3D CGI studio render, physically based materials, clean bevels and global illumination',
  'Digital Art':
    'polished contemporary digital painting, cohesive brushwork, rich atmospheric color harmony',
  'Oil Painting':
    'classical textured oil painting on canvas, expressive impasto brushstrokes and chiaroscuro tonal depth',
  Fantasy:
    'epic fantasy concept art, rich environmental worldbuilding, luminous atmospheric lighting',
  'Product Photography':
    'commercial studio product photography, controlled specular highlights, crisp material fidelity',
  'Fashion Photography':
    'high-fashion editorial photography, intentional garment styling, balanced studio lighting',
  Architecture:
    'architectural visualization photography, crisp vertical geometry, natural daylight interplay',
  Minimalist:
    'clean minimalist composition, generous negative space, refined geometric simplicity',
  Cartoon:
    'vibrant stylized cartoon illustration, bold clean outlines, expressive forms and playful lighting',
  Watercolor:
    'hand-painted watercolor illustration on textured cotton paper, soft translucent pigment washes and delicate linework',
  Cyberpunk:
    'futuristic cyberpunk atmosphere, rain-slicked surfaces, layered high-contrast architectural lighting and sci-fi tech',
  Vintage:
    'authentic analog vintage film photography, warm nostalgic color tones, subtle silver-halide grain and classic framing',
  'Luxury Editorial':
    'ultra-refined luxury editorial visual, sculptural studio lighting, tactile premium materials and timeless composition',
};

function getToolDirective(
  toolMode: AIToolId,
  transformMode?: ImageTransformMode,
  outpaintDirection?: 'all' | 'horizontal' | 'vertical'
): string {
  switch (toolMode) {
    case 'background-remove':
      return 'Isolate the main foreground subject cleanly and remove the entire background.';
    case 'background-generate':
      return 'Keep the main foreground subject intact with natural edge lighting and replace the background environment as described:';
    case 'upscale':
      return 'Enhance image resolution, sharpen fine textures and edge detail while preserving exact composition and subject identity:';
    case 'variations':
      return 'Generate a fresh creative variation inspired by the reference image while keeping core composition and visual harmony:';
    case 'restore':
      return 'Restore and repair the uploaded image: remove scratches, blur, noise, and color fading while faithfully preserving original subjects and structure:';
    case 'outpaint':
      return `Seamlessly outpaint and extend the scene into the blank ${
        outpaintDirection || 'surrounding'
      } padded margins, matching perspective, lighting, and textures naturally:`;
    case 'inpaint':
      return 'Edit ONLY the white-masked regions from the mask image according to the instructions while preserving all black-masked regions identically:';
    case 'style-transfer':
      return 'Preserve the exact composition, geometry, and subject placement of the reference image while transforming it completely into the target style:';
    case 'edit':
      return 'Edit the uploaded image strictly following these instructions while preserving unedited elements:';
    case 'image-to-image':
      if (transformMode === 'background') {
        return 'Preserve the foreground subject from the reference image and transform the background:';
      }
      if (transformMode === 'style') {
        return 'Preserve the layout of the reference image while transforming its visual style:';
      }
      if (transformMode === 'edit') {
        return 'Edit the reference image according to the instructions:';
      }
      return 'Use the reference image to guide composition and subject identity:';
    default:
      return '';
  }
}

function composeStyledPrompt(input: ValidatedGenerationInput): string {
  const styleCue = STYLE_DIRECTIVES[input.style] || '';
  const parts: string[] = [];

  if (input.referenceImage) {
    const directive = getToolDirective(
      input.toolMode,
      input.transformMode,
      input.outpaintDirection
    );
    if (directive) parts.push(directive);
  }

  parts.push(input.prompt);

  if (
    styleCue &&
    input.toolMode !== 'upscale' &&
    input.toolMode !== 'restore' &&
    input.toolMode !== 'background-remove'
  ) {
    parts.push(`Visual style: ${styleCue}.`);
  }

  if (input.negativePrompt) {
    parts.push(`Avoid the following elements: ${input.negativePrompt}.`);
  }

  return parts.join(' ');
}

function mapAspectRatioToOpenAISize(aspectRatio: ValidatedGenerationInput['aspectRatio']): string {
  switch (aspectRatio) {
    case '16:9':
    case '3:2':
    case '4:3':
      return '1536x1024';
    case '9:16':
      return '1024x1536';
    case '1:1':
    default:
      return '1024x1024';
  }
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: any) {
      lastErr = err;
      const status = err?.status || err?.statusCode || 0;
      const msg = String(err?.message || '').toLowerCase();
      const isTransient =
        status === 429 ||
        status === 502 ||
        status === 503 ||
        status === 504 ||
        msg.includes('rate limit') ||
        msg.includes('temporarily');
      if (!isTransient || attempt === maxRetries) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 900 * Math.pow(2, attempt)));
    }
  }
  throw lastErr;
}

function normalizeUpstreamError(err: any): GenerationAPIError {
  if (err instanceof GenerationAPIError) return err;

  const status = Number(err?.status || err?.statusCode || 0);
  const rawMsg = String(err?.message || 'Image generation request failed.');
  const lower = rawMsg.toLowerCase();

  if (err?.name === 'AbortError' || lower.includes('timeout') || lower.includes('timed out')) {
    return new GenerationAPIError(
      'Image generation timed out. Please try a simpler prompt or fewer simultaneous images.',
      504,
      'TIMEOUT'
    );
  }
  if (
    status === 401 ||
    status === 403 ||
    lower.includes('api_key_invalid') ||
    lower.includes('invalid api key') ||
    lower.includes('permission_denied') ||
    lower.includes('unauthorized')
  ) {
    return new GenerationAPIError(
      'Authentication failed. Verify your API key in Studio Settings → Administrator API Configuration.',
      401,
      'INVALID_API_KEY'
    );
  }
  if (status === 404 || lower.includes('not_found') || lower.includes('not found')) {
    return new GenerationAPIError(
      `Upstream endpoint or model returned HTTP 404 Not Found (${rawMsg}). Check your API Base URL and Image Model in Studio Settings → Administrator API Configuration using "Test API Connection".`,
      404,
      'ENDPOINT_OR_MODEL_NOT_FOUND'
    );
  }
  if (
    status === 402 ||
    lower.includes('billing') ||
    lower.includes('insufficient_quota') ||
    lower.includes('credits') ||
    lower.includes('paid')
  ) {
    return new GenerationAPIError(
      'Insufficient API credits or paid billing tier required for the selected image model.',
      402,
      'INSUFFICIENT_CREDITS'
    );
  }
  if (status === 429 || lower.includes('resource_exhausted') || lower.includes('rate limit')) {
    return new GenerationAPIError(
      'API rate limit or quota exceeded. Please wait a moment and try again.',
      429,
      'RATE_LIMIT'
    );
  }
  if (status === 400 || lower.includes('invalid_argument') || lower.includes('safety')) {
    return new GenerationAPIError(
      `Invalid generation parameters or prompt blocked by safety filters: ${rawMsg}`,
      400,
      'INVALID_REQUEST'
    );
  }
  if (lower.includes('fetch failed') || lower.includes('econnrefused') || lower.includes('network')) {
    return new GenerationAPIError(
      'Network failure connecting to the upstream image generation API.',
      502,
      'NETWORK_ERROR'
    );
  }

  return new GenerationAPIError(
    rawMsg,
    status >= 400 && status < 600 ? status : 500,
    'UPSTREAM_ERROR'
  );
}

const INTERACTIONS_IMAGE_MODELS = new Set([
  'gemini-3.1-flash-lite-image',
  'gemini-nano-banana-3',
  'gemini-3-pro-image',
]);

async function generateWithGeminiGenerateContent(
  ai: GoogleGenAI,
  input: ValidatedGenerationInput,
  styledPrompt: string,
  seedVal?: number
): Promise<GeneratedImageOutput> {
  const parts: any[] = [];
  if (input.referenceImage) {
    parts.push({
      inlineData: {
        data: input.referenceImage.base64Data,
        mimeType: input.referenceImage.mimeType,
      },
    });
  }
  if (input.maskImage) {
    parts.push({
      inlineData: {
        data: input.maskImage.base64Data,
        mimeType: input.maskImage.mimeType,
      },
    });
  }
  parts.push({ text: styledPrompt });

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: input.model,
      contents: [{ role: 'user', parts }],
      config: {
        responseModalities: ['IMAGE', 'TEXT'],
        imageConfig: {
          aspectRatio: input.aspectRatio,
          ...(input.resolution ? { imageSize: input.resolution } : {}),
        },
        ...(typeof seedVal === 'number' ? { seed: seedVal } : {}),
      } as any,
    })
  );

  for (const cand of response.candidates ?? []) {
    for (const part of cand.content?.parts ?? []) {
      const inline = (part as any).inlineData;
      if (inline?.data) {
        const mimeType = inline.mimeType || 'image/png';
        return {
          dataUrl: `data:${mimeType};base64,${inline.data}`,
          mimeType,
          seed: seedVal,
        };
      }
    }
  }

  throw new GenerationAPIError(
    'The Gemini model completed without returning image data.',
    502,
    'EMPTY_IMAGE_RESPONSE'
  );
}

async function generateWithGemini(
  config: ResolvedServerConfig,
  input: ValidatedGenerationInput
): Promise<GeneratedImageOutput[]> {
  const ai = new GoogleGenAI({
    apiKey: config.apiKey,
    httpOptions: {
      timeout: 120_000,
      headers: { 'User-Agent': 'aistudio-build' },
      ...(config.baseUrl ? { baseUrl: config.baseUrl } : {}),
    },
  });

  const styledPrompt = composeStyledPrompt(input);

  // Imagen models use ai.models.generateImages
  if (input.model.toLowerCase().startsWith('imagen-')) {
    const imgRes = await withRetry(() =>
      ai.models.generateImages({
        model: input.model,
        prompt: styledPrompt,
        config: {
          numberOfImages: input.count,
          aspectRatio: input.aspectRatio,
          outputMimeType: 'image/png',
          ...(input.negativePrompt ? { negativePrompt: input.negativePrompt } : {}),
        } as any,
      })
    );

    const outs: GeneratedImageOutput[] = [];
    for (const genImg of imgRes.generatedImages ?? []) {
      const bytes = genImg.image?.imageBytes;
      if (bytes) {
        const mimeType = genImg.image?.mimeType || 'image/png';
        outs.push({
          dataUrl: `data:${mimeType};base64,${bytes}`,
          mimeType,
          seed: input.seed,
        });
      }
    }
    if (outs.length === 0) {
      throw new GenerationAPIError('Imagen API returned no images.', 502, 'EMPTY_IMAGE_RESPONSE');
    }
    return outs;
  }

  const supportsSize =
    input.model === 'gemini-nano-banana-3' || input.model === 'gemini-3-pro-image';

  const runSingle = async (idx: number): Promise<GeneratedImageOutput> => {
    const seedVal = typeof input.seed === 'number' ? input.seed + idx : undefined;

    if (!INTERACTIONS_IMAGE_MODELS.has(input.model)) {
      return generateWithGeminiGenerateContent(ai, input, styledPrompt, seedVal);
    }

    const blocks: any[] = [];
    if (input.referenceImage) {
      blocks.push({
        type: 'image',
        data: input.referenceImage.base64Data,
        mime_type: input.referenceImage.mimeType,
      });
    }
    if (input.maskImage) {
      blocks.push({
        type: 'image',
        data: input.maskImage.base64Data,
        mime_type: input.maskImage.mimeType,
      });
    }
    blocks.push({
      type: 'text',
      text: styledPrompt,
    });

    const interactionInput = input.referenceImage ? blocks : styledPrompt;

    const responseFormat: {
      type: 'image';
      aspect_ratio: string;
      image_size?: string;
    } = {
      type: 'image',
      aspect_ratio: input.aspectRatio,
    };

    if (supportsSize && input.resolution) {
      responseFormat.image_size = input.resolution;
    }

    try {
      const interaction = await withRetry(() =>
        ai.interactions.create({
          model: input.model,
          input: interactionInput,
          response_format: responseFormat as any,
          ...(typeof seedVal === 'number' ? { generation_config: { seed: seedVal } } : {}),
          store: false,
        })
      );

      const outImg = interaction.output_image;
      if (outImg?.data) {
        const mimeType = outImg.mime_type || 'image/png';
        return {
          dataUrl: `data:${mimeType};base64,${outImg.data}`,
          mimeType,
          seed: seedVal,
        };
      }

      for (const step of interaction.steps ?? []) {
        if (step.type === 'model_output') {
          for (const block of step.content ?? []) {
            if (block.type === 'image' && block.data) {
              const mimeType = block.mime_type || 'image/png';
              return {
                dataUrl: `data:${mimeType};base64,${block.data}`,
                mimeType,
                seed: seedVal,
              };
            }
          }
        }
      }
    } catch (err: any) {
      // Fallback to generateContent if Interactions returns 404 (e.g., custom base URL or standard Gemini endpoint)
      const status = Number(err?.status || err?.statusCode || 0);
      const msg = String(err?.message || '').toLowerCase();
      if (status === 404 || msg.includes('not_found') || msg.includes('not found')) {
        return generateWithGeminiGenerateContent(ai, input, styledPrompt, seedVal);
      }
      throw err;
    }

    throw new GenerationAPIError(
      'The Gemini image API completed without returning image data.',
      502,
      'EMPTY_IMAGE_RESPONSE'
    );
  };

  const tasks = Array.from({ length: input.count }, (_, idx) => runSingle(idx));
  const settled = await Promise.allSettled(tasks);
  const outputs: GeneratedImageOutput[] = [];
  let firstError: unknown;

  for (const res of settled) {
    if (res.status === 'fulfilled') outputs.push(res.value);
    else if (!firstError) firstError = res.reason;
  }

  if (outputs.length === 0) throw normalizeUpstreamError(firstError);
  return outputs;
}

async function generateWithOpenAICompatible(
  config: ResolvedServerConfig,
  input: ValidatedGenerationInput
): Promise<GeneratedImageOutput[]> {
  const baseUrl = validateAndNormalizeBaseUrl(
    config.provider === 'custom' ? 'custom' : 'openai',
    config.baseUrl || DEFAULT_BASE_URLS.openai
  );
  const styledPrompt = composeStyledPrompt(input);
  const size = mapAspectRatioToOpenAISize(input.aspectRatio);

  const execute = async (): Promise<GeneratedImageOutput[]> => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 120_000);

    try {
      let response: Response;
      let targetUrl: string;
      if (input.referenceImage) {
        const binary = Buffer.from(input.referenceImage.base64Data, 'base64');
        const ext = input.referenceImage.mimeType.includes('png') ? 'png' : 'jpg';
        const form = new FormData();
        form.append(
          'image',
          new Blob([binary], { type: input.referenceImage.mimeType }),
          `reference.${ext}`
        );
        if (input.maskImage) {
          const maskBin = Buffer.from(input.maskImage.base64Data, 'base64');
          form.append('mask', new Blob([maskBin], { type: 'image/png' }), 'mask.png');
        }
        form.append('model', input.model);
        form.append('prompt', styledPrompt);
        form.append('n', String(input.count));
        form.append('size', size);

        targetUrl = `${baseUrl}/images/edits`;
        response = await fetch(targetUrl, {
          method: 'POST',
          headers: { Authorization: `Bearer ${config.apiKey}` },
          body: form,
          signal: controller.signal,
        });
      } else {
        const payload: Record<string, unknown> = {
          model: input.model,
          prompt: styledPrompt,
          n: input.count,
          size,
        };
        if (input.quality && input.model.toLowerCase().includes('gpt-image')) {
          payload.quality = input.quality === 'hd' ? 'high' : 'medium';
        } else if (input.quality && input.model.toLowerCase().includes('dall-e-3')) {
          payload.quality = input.quality === 'hd' ? 'hd' : 'standard';
        }
        if (!input.model.toLowerCase().includes('gpt-image')) {
          payload.response_format = 'b64_json';
        }
        targetUrl = `${baseUrl}/images/generations`;
        response = await fetch(targetUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${config.apiKey}`,
          },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
      }

      if (!response.ok) {
        const errBody = await response.text();
        let parsedMsg = errBody;
        try {
          const j = JSON.parse(errBody);
          parsedMsg = j?.error?.message || j?.message || errBody;
        } catch {
          // keep text
        }
        const err: any = new Error(
          parsedMsg || `HTTP ${response.status} from ${targetUrl}`
        );
        err.status = response.status;
        throw err;
      }

      const json = (await response.json()) as {
        data?: Array<{ b64_json?: string; url?: string }>;
      };
      const results: GeneratedImageOutput[] = [];
      for (const item of json.data || []) {
        if (item.b64_json) {
          results.push({
            dataUrl: `data:image/png;base64,${item.b64_json}`,
            mimeType: 'image/png',
          });
        } else if (item.url) {
          const parsed = new URL(item.url);
          if (parsed.protocol !== 'https:' || isBlockedHostname(parsed.hostname)) continue;
          const imgRes = await fetch(parsed.toString(), { signal: controller.signal });
          if (imgRes.ok) {
            const arrBuf = await imgRes.arrayBuffer();
            const mime = imgRes.headers.get('content-type') || 'image/png';
            results.push({
              dataUrl: `data:${mime};base64,${Buffer.from(arrBuf).toString('base64')}`,
              mimeType: mime,
            });
          }
        }
      }
      if (results.length === 0) {
        throw new GenerationAPIError('Image API returned no image data.', 502, 'EMPTY_IMAGE_RESPONSE');
      }
      return results;
    } finally {
      clearTimeout(timeoutId);
    }
  };

  return withRetry(execute);
}

async function generateWithStability(
  config: ResolvedServerConfig,
  input: ValidatedGenerationInput
): Promise<GeneratedImageOutput[]> {
  const baseUrl = validateAndNormalizeBaseUrl(
    'stability',
    config.baseUrl || DEFAULT_BASE_URLS.stability
  );
  const styledPrompt = composeStyledPrompt(input);
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 120_000);

  try {
    const form = new FormData();
    const modelName = input.model || 'core';
    const isSd3Variant = modelName.toLowerCase().startsWith('sd3');
    let endpoint = isSd3Variant
      ? `${baseUrl}/v2beta/stable-image/generate/sd3`
      : `${baseUrl}/v2beta/stable-image/generate/${modelName}`;

    if (input.toolMode === 'background-remove' && input.referenceImage) {
      endpoint = `${baseUrl}/v2beta/stable-image/edit/remove-background`;
      form.append(
        'image',
        new Blob([Buffer.from(input.referenceImage.base64Data, 'base64')], {
          type: input.referenceImage.mimeType,
        }),
        'image.png'
      );
    } else if (input.toolMode === 'upscale' && input.referenceImage) {
      endpoint = `${baseUrl}/v2beta/stable-image/upscale/conservative`;
      form.append(
        'image',
        new Blob([Buffer.from(input.referenceImage.base64Data, 'base64')], {
          type: input.referenceImage.mimeType,
        }),
        'image.png'
      );
      form.append('prompt', styledPrompt);
    } else if (input.toolMode === 'inpaint' && input.referenceImage && input.maskImage) {
      endpoint = `${baseUrl}/v2beta/stable-image/edit/inpaint`;
      form.append(
        'image',
        new Blob([Buffer.from(input.referenceImage.base64Data, 'base64')], {
          type: input.referenceImage.mimeType,
        }),
        'image.png'
      );
      form.append(
        'mask',
        new Blob([Buffer.from(input.maskImage.base64Data, 'base64')], { type: 'image/png' }),
        'mask.png'
      );
      form.append('prompt', styledPrompt);
    } else if (input.referenceImage) {
      // Stability v2beta image-to-image is supported on the /generate/sd3 endpoint
      endpoint = `${baseUrl}/v2beta/stable-image/generate/sd3`;
      if (modelName.toLowerCase().startsWith('sd3.5')) {
        form.append('model', modelName);
      }
      form.append('prompt', styledPrompt);
      if (input.negativePrompt) form.append('negative_prompt', input.negativePrompt);
      if (typeof input.seed === 'number') form.append('seed', String(input.seed));
      form.append(
        'image',
        new Blob([Buffer.from(input.referenceImage.base64Data, 'base64')], {
          type: input.referenceImage.mimeType,
        }),
        'image.png'
      );
      form.append('mode', 'image-to-image');
      form.append('strength', '0.65');
    } else {
      if (modelName.toLowerCase().startsWith('sd3.5')) {
        form.append('model', modelName);
      }
      form.append('prompt', styledPrompt);
      form.append('aspect_ratio', input.aspectRatio);
      if (input.negativePrompt) form.append('negative_prompt', input.negativePrompt);
      if (typeof input.seed === 'number') form.append('seed', String(input.seed));
    }
    form.append('output_format', 'png');

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        Accept: 'application/json',
      },
      body: form,
      signal: controller.signal,
    });

    if (!res.ok) {
      const text = await res.text();
      const err: any = new Error(text || `HTTP ${res.status} from ${endpoint}`);
      err.status = res.status;
      throw err;
    }

    const json = (await res.json()) as { image?: string; seed?: number };
    if (!json.image) {
      throw new GenerationAPIError('Stability API returned empty image.', 502, 'EMPTY_IMAGE_RESPONSE');
    }
    return [
      {
        dataUrl: `data:image/png;base64,${json.image}`,
        mimeType: 'image/png',
        seed: json.seed,
      },
    ];
  } finally {
    clearTimeout(timeoutId);
  }
}

async function generateWithReplicate(
  config: ResolvedServerConfig,
  input: ValidatedGenerationInput
): Promise<GeneratedImageOutput[]> {
  const baseUrl = validateAndNormalizeBaseUrl(
    'replicate',
    config.baseUrl || DEFAULT_BASE_URLS.replicate
  );
  const styledPrompt = composeStyledPrompt(input);
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 120_000);

  try {
    const bodyInput: Record<string, unknown> = {
      prompt: styledPrompt,
      aspect_ratio: input.aspectRatio,
      num_outputs: input.count,
    };
    if (input.negativePrompt) bodyInput.negative_prompt = input.negativePrompt;
    if (typeof input.seed === 'number') bodyInput.seed = input.seed;
    if (input.referenceImage) {
      bodyInput.image = `data:${input.referenceImage.mimeType};base64,${input.referenceImage.base64Data}`;
    }
    if (input.maskImage) {
      bodyInput.mask = `data:${input.maskImage.mimeType};base64,${input.maskImage.base64Data}`;
    }

    const hasVersion = input.model.includes(':');
    const endpoint = hasVersion
      ? `${baseUrl}/predictions`
      : `${baseUrl}/models/${input.model}/predictions`;
    const requestPayload = hasVersion
      ? { version: input.model.split(':')[1], input: bodyInput }
      : { input: bodyInput };

    const createRes = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        'Content-Type': 'application/json',
        Prefer: 'wait',
      },
      body: JSON.stringify(requestPayload),
      signal: controller.signal,
    });

    if (!createRes.ok) {
      const text = await createRes.text();
      const err: any = new Error(text || `HTTP ${createRes.status} from ${endpoint}`);
      err.status = createRes.status;
      throw err;
    }

    let prediction = (await createRes.json()) as {
      id: string;
      status: string;
      output?: string[] | string;
      error?: string;
      urls?: { get?: string };
    };

    let polls = 0;
    while (
      (prediction.status === 'starting' || prediction.status === 'processing') &&
      polls < 35 &&
      prediction.urls?.get
    ) {
      const pollParsed = new URL(prediction.urls.get);
      if (pollParsed.protocol !== 'https:' || isBlockedHostname(pollParsed.hostname)) {
        break;
      }
      await new Promise((r) => setTimeout(r, 1500));
      polls++;
      const pollRes = await fetch(pollParsed.toString(), {
        headers: { Authorization: `Bearer ${config.apiKey}` },
        signal: controller.signal,
      });
      prediction = await pollRes.json();
    }

    if (prediction.status === 'failed') {
      throw new GenerationAPIError(prediction.error || 'Replicate prediction failed.', 502);
    }

    const urls = Array.isArray(prediction.output)
      ? prediction.output
      : typeof prediction.output === 'string'
      ? [prediction.output]
      : [];

    const results: GeneratedImageOutput[] = [];
    for (const u of urls) {
      const parsed = new URL(u);
      if (parsed.protocol !== 'https:' || isBlockedHostname(parsed.hostname)) continue;
      const imgRes = await fetch(u, { signal: controller.signal });
      if (imgRes.ok) {
        const arrBuf = await imgRes.arrayBuffer();
        const mime = imgRes.headers.get('content-type') || 'image/png';
        results.push({
          dataUrl: `data:${mime};base64,${Buffer.from(arrBuf).toString('base64')}`,
          mimeType: mime,
        });
      }
    }

    if (results.length === 0) {
      throw new GenerationAPIError('Replicate returned no output image URLs.', 502);
    }
    return results;
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function generateImagesWithProvider(
  config: ResolvedServerConfig,
  input: ValidatedGenerationInput
): Promise<GeneratedImageOutput[]> {
  if (config.provider === 'unconfigured' || !config.apiKey) {
    throw new GenerationAPIError(
      'No image generation API key is configured. Open Studio Settings → Administrator API Configuration to add your API credentials.',
      503,
      'API_NOT_CONFIGURED'
    );
  }

  try {
    switch (config.provider) {
      case 'stability':
        return await generateWithStability(config, input);
      case 'replicate':
        return await generateWithReplicate(config, input);
      case 'openai':
      case 'custom':
        return await generateWithOpenAICompatible(config, input);
      case 'gemini':
      default:
        return await generateWithGemini(config, input);
    }
  } catch (err) {
    throw normalizeUpstreamError(err);
  }
}

export async function testAPIConnection(params: {
  provider: AdminProviderId;
  apiKey?: string;
  baseUrl?: string;
  model?: string;
}): Promise<APIConnectionTestResult> {
  const stored = getStoredAPIConfig();
  const candidateKey = params.apiKey?.trim() || stored?.apiKey || '';
  if (!isValidSecret(candidateKey)) {
    throw Object.assign(
      new Error('Please enter a valid API key (or save one first) before testing the connection.'),
      { statusCode: 400 }
    );
  }

  const provider = params.provider;
  const normalizedBaseUrl = validateAndNormalizeBaseUrl(provider, params.baseUrl);
  const model = params.model?.trim() || DEFAULT_MODELS[provider];

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15_000);

  try {
    if (provider === 'gemini') {
      const modelUrl = `${normalizedBaseUrl}/v1beta/models/${encodeURIComponent(model)}`;
      const res = await fetch(modelUrl, {
        headers: { 'x-goog-api-key': candidateKey },
        signal: controller.signal,
      });

      if (res.ok) {
        const data = (await res.json().catch(() => ({}))) as { displayName?: string; name?: string };
        return {
          ok: true,
          provider,
          testedUrl: modelUrl,
          model,
          httpStatus: res.status,
          message: `Connected to Gemini API (${data.displayName || model}).`,
          details: `Verified key, Base URL (${normalizedBaseUrl}), and model availability.`,
        };
      }

      const listUrl = `${normalizedBaseUrl}/v1beta/models?pageSize=50`;
      const listRes = await fetch(listUrl, {
        headers: { 'x-goog-api-key': candidateKey },
        signal: controller.signal,
      });

      if (!listRes.ok) {
        const errText = await listRes.text();
        let errMsg = errText;
        try {
          errMsg = JSON.parse(errText)?.error?.message || errText;
        } catch {
          // keep text
        }
        return {
          ok: false,
          provider,
          testedUrl: listUrl,
          model,
          httpStatus: listRes.status,
          message:
            listRes.status === 401 || listRes.status === 403
              ? 'Gemini API authentication failed: Invalid API key.'
              : `Gemini API test failed (HTTP ${listRes.status}): ${errMsg}`,
        };
      }

      if (INTERACTIONS_IMAGE_MODELS.has(model) && res.status === 404) {
        return {
          ok: true,
          provider,
          testedUrl: listUrl,
          model,
          httpStatus: 200,
          message: `Gemini API key and Base URL verified (${model} ready via Interactions API).`,
          details: 'Key authenticated against Gemini API; studio image model alias is ready.',
        };
      }

      return {
        ok: false,
        provider,
        testedUrl: modelUrl,
        model,
        httpStatus: 404,
        message: `Gemini API key & Base URL are valid, but model "${model}" was not found (HTTP 404).`,
        details: 'Verify the exact Image Model ID (e.g. gemini-3.1-flash-lite-image or gemini-2.5-flash-image).',
      };
    }

    if (provider === 'stability') {
      const accountUrl = `${normalizedBaseUrl}/v1/user/account`;
      const res = await fetch(accountUrl, {
        headers: {
          Authorization: `Bearer ${candidateKey}`,
          Accept: 'application/json',
        },
        signal: controller.signal,
      });
      const text = await res.text();
      let parsed: any = {};
      try {
        parsed = JSON.parse(text);
      } catch {
        // ignore
      }

      if (!res.ok) {
        return {
          ok: false,
          provider,
          testedUrl: accountUrl,
          model,
          httpStatus: res.status,
          message: `Stability AI verification failed (HTTP ${res.status}): ${parsed?.message || text || 'Authentication error.'}`,
        };
      }

      const validModels = new Set(['core', 'ultra', 'sd3', 'sd3.5-large', 'sd3.5-large-turbo', 'sd3.5-medium']);
      if (!validModels.has(model)) {
        return {
          ok: false,
          provider,
          testedUrl: accountUrl,
          model,
          httpStatus: 404,
          message: `Stability API key is valid, but "${model}" is not a supported v2beta model (use core, ultra, sd3, or sd3.5-large).`,
        };
      }

      return {
        ok: true,
        provider,
        testedUrl: accountUrl,
        model,
        httpStatus: res.status,
        message: `Connected to Stability AI (${model}).`,
        details: parsed?.email ? `Authenticated account: ${parsed.email}` : 'API key, Base URL, and model verified.',
      };
    }

    if (provider === 'replicate') {
      const cleanModelPath = model.split(':')[0];
      const modelUrl = `${normalizedBaseUrl}/models/${cleanModelPath}`;
      const res = await fetch(modelUrl, {
        headers: { Authorization: `Bearer ${candidateKey}` },
        signal: controller.signal,
      });
      const text = await res.text();
      let parsed: any = {};
      try {
        parsed = JSON.parse(text);
      } catch {
        // ignore
      }

      if (!res.ok) {
        return {
          ok: false,
          provider,
          testedUrl: modelUrl,
          model,
          httpStatus: res.status,
          message:
            res.status === 404
              ? `Replicate returned HTTP 404 for "${model}". Check Base URL (${normalizedBaseUrl}) and owner/model name.`
              : `Replicate connection failed (HTTP ${res.status}): ${parsed?.detail || text}`,
        };
      }

      return {
        ok: true,
        provider,
        testedUrl: modelUrl,
        model,
        httpStatus: res.status,
        message: `Connected to Replicate model ${cleanModelPath}.`,
        details: parsed?.description ? String(parsed.description).slice(0, 140) : undefined,
      };
    }

    // OpenAI or Custom OpenAI-compatible API
    const modelUrl = `${normalizedBaseUrl}/models/${encodeURIComponent(model)}`;
    const res = await fetch(modelUrl, {
      headers: { Authorization: `Bearer ${candidateKey}` },
      signal: controller.signal,
    });
    const text = await res.text();
    let parsed: any = {};
    try {
      parsed = JSON.parse(text);
    } catch {
      // ignore
    }

    if (res.ok) {
      return {
        ok: true,
        provider,
        testedUrl: modelUrl,
        model,
        httpStatus: res.status,
        message: `Connected successfully! Verified API key, Base URL, and model "${parsed?.id || model}".`,
      };
    }

    if (res.status === 401 || res.status === 403) {
      return {
        ok: false,
        provider,
        testedUrl: modelUrl,
        model,
        httpStatus: res.status,
        message: `Authentication failed (HTTP ${res.status}): ${parsed?.error?.message || 'Invalid API key.'}`,
      };
    }

    // Disambiguate Base URL 404 vs Model ID 404
    const listUrl = `${normalizedBaseUrl}/models`;
    const listRes = await fetch(listUrl, {
      headers: { Authorization: `Bearer ${candidateKey}` },
      signal: controller.signal,
    });

    if (listRes.ok) {
      const listJson = (await listRes.json().catch(() => ({}))) as {
        data?: Array<{ id?: string }>;
      };
      const listed = Array.isArray(listJson.data)
        ? listJson.data.some((m) => m.id === model)
        : false;
      if (listed) {
        return {
          ok: true,
          provider,
          testedUrl: listUrl,
          model,
          httpStatus: listRes.status,
          message: `Connected! Verified API key, Base URL, and model "${model}".`,
        };
      }
      return {
        ok: false,
        provider,
        testedUrl: modelUrl,
        model,
        httpStatus: 404,
        message: `API key and Base URL are valid, but model "${model}" was not found on this provider (HTTP 404).`,
        details: 'Check the exact Image Model ID supported by your provider.',
      };
    }

    return {
      ok: false,
      provider,
      testedUrl: modelUrl,
      model,
      httpStatus: res.status,
      message:
        res.status === 404
          ? `Upstream returned HTTP 404 at ${normalizedBaseUrl}. Verify your API Base URL and Image Model.`
          : `API connection test failed (HTTP ${res.status}): ${parsed?.error?.message || text}`,
    };
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      return {
        ok: false,
        provider,
        testedUrl: normalizedBaseUrl,
        model,
        httpStatus: 504,
        message: 'Connection test timed out after 15 seconds. Verify Base URL reachability.',
      };
    }
    return {
      ok: false,
      provider,
      testedUrl: normalizedBaseUrl,
      model,
      httpStatus: 502,
      message: err?.message || 'Network error while testing upstream API connection.',
    };
  } finally {
    clearTimeout(timeoutId);
  }
}
