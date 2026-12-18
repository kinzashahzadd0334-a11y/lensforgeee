import dotenv from 'dotenv';
import path from 'node:path';
import type {
  ModelCapabilityInfo,
  PublicAPIConfigResponse,
} from '../src/types/generator.ts';
import {
  getStoredAPIConfig,
  type AdminProviderId,
} from './SecureConfigStore.ts';

dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

export interface ResolvedServerConfig {
  source: 'admin-db' | 'environment' | 'none';
  provider: 'gemini' | 'openai' | 'stability' | 'replicate' | 'custom' | 'unconfigured';
  apiKey: string;
  baseUrl?: string;
  defaultModel: string;
  availableModels: ModelCapabilityInfo[];
  geminiApiKey?: string;
}

const PLACEHOLDER_VALUES = new Set([
  '',
  'MY_GEMINI_API_KEY',
  'your_api_key_here',
  'your_api_endpoint_here',
  'your_image_model_here',
]);

export const DEFAULT_BASE_URLS: Record<AdminProviderId, string> = {
  gemini: 'https://generativelanguage.googleapis.com',
  openai: 'https://api.openai.com/v1',
  stability: 'https://api.stability.ai',
  replicate: 'https://api.replicate.com/v1',
  custom: 'https://api.openai.com/v1',
};

export const DEFAULT_MODELS: Record<AdminProviderId, string> = {
  gemini: 'gemini-3.1-flash-lite-image',
  openai: 'gpt-image-1',
  stability: 'core',
  replicate: 'black-forest-labs/flux-schnell',
  custom: 'gpt-image-1',
};

export function isValidSecret(value: string | undefined): value is string {
  if (!value) return false;
  const trimmed = value.trim();
  return trimmed.length > 8 && !PLACEHOLDER_VALUES.has(trimmed);
}

export function isBlockedHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '::' ||
    host === '169.254.169.254' ||
    host === 'metadata.google.internal' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    host.startsWith('127.') ||
    host.startsWith('169.254.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
    /^fc[0-9a-f]{2}:/i.test(host) ||
    /^fd[0-9a-f]{2}:/i.test(host) ||
    /^fe80:/i.test(host)
  ) {
    return true;
  }
  return false;
}

export function validateAndNormalizeBaseUrl(
  provider: AdminProviderId,
  rawUrl?: string
): string {
  const candidate =
    rawUrl && !PLACEHOLDER_VALUES.has(rawUrl.trim())
      ? rawUrl.trim()
      : DEFAULT_BASE_URLS[provider];

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw Object.assign(new Error('API Base URL must be a valid HTTPS URL.'), {
      statusCode: 400,
    });
  }

  if (parsed.protocol !== 'https:') {
    throw Object.assign(new Error('API Base URL must use HTTPS.'), {
      statusCode: 400,
    });
  }

  if (parsed.username || parsed.password) {
    throw Object.assign(new Error('API Base URL must not contain embedded credentials.'), {
      statusCode: 400,
    });
  }

  if (isBlockedHostname(parsed.hostname)) {
    throw Object.assign(
      new Error('API Base URL cannot point to private, loopback, or metadata addresses.'),
      { statusCode: 400 }
    );
  }

  let pathname = parsed.pathname.replace(/\/+$/, '');
  const hostLower = parsed.hostname.toLowerCase();

  if (provider === 'openai' || provider === 'custom') {
    pathname = pathname.replace(
      /\/(images\/generations|images\/edits|images\/variations|chat\/completions)$/i,
      ''
    );
    if (hostLower === 'api.openai.com' && (pathname === '' || pathname === '/')) {
      pathname = '/v1';
    }
  } else if (provider === 'gemini') {
    pathname = pathname.replace(/\/(v1beta|v1|models|interactions)$/i, '');
  } else if (provider === 'stability') {
    pathname = pathname.replace(/\/(v2beta|v1|stable-image.*)$/i, '');
  } else if (provider === 'replicate') {
    pathname = pathname.replace(/\/(predictions|models\/.*)$/i, '');
    if (hostLower === 'api.replicate.com' && (pathname === '' || pathname === '/')) {
      pathname = '/v1';
    }
  }

  return `${parsed.origin}${pathname}`;
}

export const GEMINI_MODELS: ModelCapabilityInfo[] = [
  {
    id: 'gemini-3.1-flash-lite-image',
    label: 'Gemini 3.1 Flash Lite Image',
    supportedAspectRatios: ['1:1', '16:9', '9:16', '4:3', '3:2'],
    supportedResolutions: [],
    supportsNegativePrompt: true,
    supportsSeed: true,
    supportsQuality: false,
    supportsImageToImage: true,
    supportsInpainting: true,
    supportsUpscaling: true,
    maxImages: 4,
  },
  {
    id: 'gemini-nano-banana-3',
    label: 'Gemini Nano Banana 3 (1K / 2K / 4K)',
    supportedAspectRatios: ['1:1', '16:9', '9:16', '4:3', '3:2'],
    supportedResolutions: ['1K', '2K', '4K'],
    supportsNegativePrompt: true,
    supportsSeed: true,
    supportsQuality: false,
    supportsImageToImage: true,
    supportsInpainting: true,
    supportsUpscaling: true,
    maxImages: 4,
  },
  {
    id: 'gemini-3-pro-image',
    label: 'Gemini 3 Pro Image',
    supportedAspectRatios: ['1:1', '16:9', '9:16', '4:3', '3:2'],
    supportedResolutions: ['1K', '2K', '4K'],
    supportsNegativePrompt: true,
    supportsSeed: true,
    supportsQuality: false,
    supportsImageToImage: true,
    supportsInpainting: true,
    supportsUpscaling: true,
    maxImages: 4,
  },
];

function buildProviderServerConfig(params: {
  source: 'admin-db' | 'environment';
  provider: AdminProviderId;
  apiKey: string;
  baseUrl?: string;
  model?: string;
  envGeminiKey?: string;
}): ResolvedServerConfig {
  const safeBaseUrl = validateAndNormalizeBaseUrl(params.provider, params.baseUrl);
  const rawModel = params.model?.trim();
  const modelId =
    rawModel && !PLACEHOLDER_VALUES.has(rawModel)
      ? rawModel
      : DEFAULT_MODELS[params.provider];

  if (params.provider === 'gemini') {
    const customGemini = !GEMINI_MODELS.some((m) => m.id === modelId);
    const availableModels: ModelCapabilityInfo[] = customGemini
      ? [
          {
            id: modelId,
            label: `Gemini (${modelId})`,
            supportedAspectRatios: ['1:1', '16:9', '9:16', '4:3', '3:2'],
            supportedResolutions: ['1K', '2K'],
            supportsNegativePrompt: true,
            supportsSeed: true,
            supportsQuality: false,
            supportsImageToImage: true,
            supportsInpainting: true,
            supportsUpscaling: true,
            maxImages: 4,
          },
          ...GEMINI_MODELS,
        ]
      : GEMINI_MODELS;

    return {
      source: params.source,
      provider: 'gemini',
      apiKey: params.apiKey,
      baseUrl:
        safeBaseUrl !== DEFAULT_BASE_URLS.gemini ? safeBaseUrl : undefined,
      defaultModel: modelId,
      availableModels,
      geminiApiKey: params.apiKey,
    };
  }

  if (params.provider === 'stability') {
    return {
      source: params.source,
      provider: 'stability',
      apiKey: params.apiKey,
      baseUrl: safeBaseUrl,
      defaultModel: modelId,
      geminiApiKey: params.envGeminiKey,
      availableModels: [
        {
          id: modelId,
          label: `Stability AI (${modelId})`,
          supportedAspectRatios: ['1:1', '16:9', '9:16', '4:3', '3:2'],
          supportedResolutions: [],
          supportsNegativePrompt: true,
          supportsSeed: true,
          supportsQuality: false,
          supportsImageToImage: true,
          supportsInpainting: true,
          supportsUpscaling: true,
          maxImages: 1,
        },
      ],
    };
  }

  if (params.provider === 'replicate') {
    return {
      source: params.source,
      provider: 'replicate',
      apiKey: params.apiKey,
      baseUrl: safeBaseUrl,
      defaultModel: modelId,
      geminiApiKey: params.envGeminiKey,
      availableModels: [
        {
          id: modelId,
          label: `Replicate (${modelId})`,
          supportedAspectRatios: ['1:1', '16:9', '9:16', '4:3', '3:2'],
          supportedResolutions: [],
          supportsNegativePrompt: true,
          supportsSeed: true,
          supportsQuality: false,
          supportsImageToImage: true,
          supportsInpainting: true,
          supportsUpscaling: false,
          maxImages: 4,
        },
      ],
    };
  }

  const isOpenAI =
    params.provider === 'openai' ||
    safeBaseUrl.toLowerCase().includes('api.openai.com');
  const isDallE3 = modelId.toLowerCase().includes('dall-e-3');

  return {
    source: params.source,
    provider: params.provider === 'custom' && !isOpenAI ? 'custom' : isOpenAI ? 'openai' : 'custom',
    apiKey: params.apiKey,
    baseUrl: safeBaseUrl,
    defaultModel: modelId,
    geminiApiKey: params.envGeminiKey,
    availableModels: [
      {
        id: modelId,
        label: isOpenAI ? `OpenAI (${modelId})` : `${modelId} (Custom API)`,
        supportedAspectRatios: ['1:1', '16:9', '9:16', '4:3', '3:2'],
        supportedResolutions: ['1K', '2K'],
        supportsNegativePrompt: !modelId.toLowerCase().includes('dall-e'),
        supportsSeed: false,
        supportsQuality: true,
        supportsImageToImage: !isDallE3,
        supportsInpainting: !isDallE3,
        supportsUpscaling: false,
        maxImages: isDallE3 ? 1 : 4,
      },
    ],
  };
}

export function inferProviderFromBaseUrl(baseUrl?: string): AdminProviderId {
  const lower = (baseUrl || '').toLowerCase();
  if (lower.includes('stability.ai')) return 'stability';
  if (lower.includes('replicate.com')) return 'replicate';
  if (lower.includes('generativelanguage.googleapis.com')) return 'gemini';
  if (lower.includes('api.openai.com')) return 'openai';
  return 'custom';
}

export function resolveAPIConfiguration(): ResolvedServerConfig {
  const geminiKey = process.env.GEMINI_API_KEY;
  const validEnvGeminiKey = isValidSecret(geminiKey) ? geminiKey.trim() : undefined;

  // Priority 1: Encrypted Admin Configuration saved via LensForge Settings
  const stored = getStoredAPIConfig();
  if (stored && isValidSecret(stored.apiKey)) {
    return buildProviderServerConfig({
      source: 'admin-db',
      provider: stored.provider,
      apiKey: stored.apiKey.trim(),
      baseUrl: stored.baseUrl,
      model: stored.model,
      envGeminiKey:
        stored.provider === 'gemini' ? stored.apiKey.trim() : validEnvGeminiKey,
    });
  }

  // Priority 2: Server Environment Variables (optional fallback)
  const customKey = process.env.IMAGE_API_KEY;
  const customBaseUrl = process.env.IMAGE_API_BASE_URL;
  const customModel = process.env.IMAGE_MODEL?.trim();

  if (isValidSecret(customKey)) {
    const inferred = inferProviderFromBaseUrl(customBaseUrl);
    return buildProviderServerConfig({
      source: 'environment',
      provider: inferred,
      apiKey: customKey.trim(),
      baseUrl: customBaseUrl,
      model: customModel,
      envGeminiKey: inferred === 'gemini' ? customKey.trim() : validEnvGeminiKey,
    });
  }

  if (validEnvGeminiKey) {
    return buildProviderServerConfig({
      source: 'environment',
      provider: 'gemini',
      apiKey: validEnvGeminiKey,
      baseUrl: DEFAULT_BASE_URLS.gemini,
      model: customModel,
      envGeminiKey: validEnvGeminiKey,
    });
  }

  return {
    source: 'none',
    provider: 'unconfigured',
    apiKey: '',
    defaultModel: 'gemini-3.1-flash-lite-image',
    availableModels: GEMINI_MODELS,
  };
}

export function getPublicAPIConfig(): PublicAPIConfigResponse {
  try {
    const cfg = resolveAPIConfiguration();
    const promptAssistAvailable = Boolean(cfg.geminiApiKey);

    if (cfg.provider !== 'unconfigured') {
      const labelMap: Record<
        Exclude<ResolvedServerConfig['provider'], 'unconfigured'>,
        string
      > = {
        gemini: 'Google Gemini Image API',
        openai: 'OpenAI Images API',
        stability: 'Stability AI Image API',
        replicate: 'Replicate Predictions API',
        custom: 'Custom Image Generation API',
      };
      return {
        configured: true,
        source: cfg.source,
        provider: cfg.provider,
        providerLabel: labelMap[cfg.provider],
        defaultModel: cfg.defaultModel,
        availableModels: cfg.availableModels,
        promptAssistAvailable,
        notice:
          cfg.source === 'admin-db'
            ? 'Configured securely via LensForge Studio Admin Settings.'
            : 'Configured via server environment variables.',
      };
    }

    return {
      configured: false,
      source: 'none',
      provider: 'unconfigured',
      providerLabel: 'API Not Configured',
      defaultModel: cfg.defaultModel,
      availableModels: cfg.availableModels,
      promptAssistAvailable: false,
      notice:
        'Open Studio Settings → Administrator API Configuration to connect your AI Image Provider and model.',
    };
  } catch (err: any) {
    return {
      configured: false,
      source: 'none',
      provider: 'unconfigured',
      providerLabel: 'Configuration Error',
      defaultModel: 'gemini-3.1-flash-lite-image',
      availableModels: GEMINI_MODELS,
      promptAssistAvailable: false,
      notice: err?.message || 'Invalid server API configuration.',
    };
  }
}
