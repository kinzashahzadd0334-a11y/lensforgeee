import express from 'express';
import type { Request, Response } from 'express';
import {
  DEFAULT_BASE_URLS,
  DEFAULT_MODELS,
  getPublicAPIConfig,
  isValidSecret,
  resolveAPIConfiguration,
  validateAndNormalizeBaseUrl,
} from './APIConfiguration.ts';
import {
  authenticateAdminPassword,
  claimFirstRunAdminPassword,
  getAdminAuthStatus,
  requireAdminAuth,
  revokeAdminSession,
  rotateAdminPassword,
} from './AdminAuth.ts';
import {
  ValidationError,
  validateGenerationPayload,
} from './GenerationValidator.ts';
import {
  GenerationAPIError,
  generateImagesWithProvider,
  testAPIConnection,
} from './ImageGeneratorService.ts';
import { runPromptAssistant } from './PromptAssistantService.ts';
import {
  deleteStoredAPIConfig,
  getStoredAPIConfigMasked,
  saveStoredAPIConfig,
  type AdminProviderId,
} from './SecureConfigStore.ts';
import type { ImageStyleOption, PromptAssistAction } from '../src/types/generator.ts';

const requestBuckets = new Map<string, number[]>();

function checkRateLimit(
  clientKey: string,
  maxRequests = 25,
  windowMs = 60_000
): boolean {
  const now = Date.now();
  const history = requestBuckets.get(clientKey) || [];
  const recent = history.filter((t) => now - t < windowMs);
  if (recent.length >= maxRequests) {
    requestBuckets.set(clientKey, recent);
    return false;
  }
  recent.push(now);
  requestBuckets.set(clientKey, recent);
  return true;
}

const VALID_ASSIST_ACTIONS = new Set<PromptAssistAction>([
  'improve',
  'expand',
  'visual_details',
  'lighting',
  'camera',
  'composition',
  'negative',
  'variations',
  'professional',
]);

const VALID_PROVIDERS = new Set<AdminProviderId>([
  'gemini',
  'openai',
  'stability',
  'replicate',
  'custom',
]);

function validateAdminConfigInput(body: any): {
  provider: AdminProviderId;
  apiKey?: string;
  baseUrl: string;
  model: string;
} {
  if (!body || typeof body !== 'object') {
    throw Object.assign(new Error('Invalid configuration payload.'), { statusCode: 400 });
  }

  const provider = body.provider as AdminProviderId;
  if (!VALID_PROVIDERS.has(provider)) {
    throw Object.assign(
      new Error('Invalid API provider. Choose gemini, openai, stability, replicate, or custom.'),
      { statusCode: 400 }
    );
  }

  const rawModel = typeof body.model === 'string' ? body.model.trim() : '';
  const model = rawModel || DEFAULT_MODELS[provider];
  if (model.length < 2 || model.length > 160 || /[\r\n\0\s]{2,}/.test(model)) {
    throw Object.assign(new Error('Image Model must be between 2 and 160 valid characters.'), {
      statusCode: 400,
    });
  }

  const rawBaseUrl = typeof body.baseUrl === 'string' ? body.baseUrl.trim() : '';
  const baseUrl = validateAndNormalizeBaseUrl(provider, rawBaseUrl);

  const rawApiKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : '';
  if (rawApiKey.length > 0 && !isValidSecret(rawApiKey)) {
    throw Object.assign(
      new Error('API Key appears too short or matches a placeholder value.'),
      { statusCode: 400 }
    );
  }

  return {
    provider,
    apiKey: rawApiKey || undefined,
    baseUrl,
    model,
  };
}

export function createApiApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '24mb' }));

  // Public Studio Configuration (never leaks API keys, Base URLs, or secrets)
  app.get('/api/config', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(getPublicAPIConfig());
  });

  // Administrator Authentication Routes
  app.get('/api/admin/auth/status', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(getAdminAuthStatus(req.headers.authorization));
  });

  app.post('/api/admin/auth/claim', (req: Request, res: Response) => {
    const clientIp = req.ip || 'local';
    if (!checkRateLimit(`admin-claim:${clientIp}`, 10, 60_000)) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment.' });
      return;
    }

    try {
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const session = claimFirstRunAdminPassword(password);
      res.setHeader('Cache-Control', 'no-store');
      res.status(201).json({
        authenticated: true,
        token: session.token,
        expiresAt: session.expiresAt,
      });
    } catch (err: any) {
      const status = Number(err?.statusCode || 400);
      res.status(status).json({ error: err?.message || 'Unable to claim administrator password.' });
    }
  });

  app.post('/api/admin/auth/login', (req: Request, res: Response) => {
    const clientIp = req.ip || 'local';
    if (!checkRateLimit(`admin-login:${clientIp}`, 10, 60_000)) {
      res.status(429).json({
        error: 'Too many sign-in attempts. Please wait one minute before retrying.',
      });
      return;
    }

    try {
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const session = authenticateAdminPassword(password);
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        authenticated: true,
        token: session.token,
        expiresAt: session.expiresAt,
      });
    } catch (err: any) {
      const status = Number(err?.statusCode || 401);
      res.status(status).json({ error: err?.message || 'Invalid administrator credentials.' });
    }
  });

  app.post('/api/admin/auth/logout', (req: Request, res: Response) => {
    revokeAdminSession(req.headers.authorization);
    res.json({ ok: true });
  });

  app.post('/api/admin/auth/change-password', requireAdminAuth, (req: Request, res: Response) => {
    try {
      const currentPassword =
        typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
      const newPassword =
        typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
      rotateAdminPassword(currentPassword, newPassword);
      res.json({ ok: true });
    } catch (err: any) {
      const status = Number(err?.statusCode || 400);
      res.status(status).json({ error: err?.message || 'Unable to update administrator password.' });
    }
  });

  // Admin-Only AI Provider Configuration Management
  app.get('/api/admin/config', requireAdminAuth, (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      stored: getStoredAPIConfigMasked(),
      active: getPublicAPIConfig(),
      defaults: {
        baseUrls: DEFAULT_BASE_URLS,
        models: DEFAULT_MODELS,
      },
    });
  });

  app.put('/api/admin/config', requireAdminAuth, (req: Request, res: Response) => {
    try {
      const validated = validateAdminConfigInput(req.body);
      const saved = saveStoredAPIConfig(validated);
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        saved,
        active: getPublicAPIConfig(),
      });
    } catch (err: any) {
      const status = Number(err?.statusCode || 400);
      res.status(status).json({ error: err?.message || 'Failed to save API configuration.' });
    }
  });

  app.delete('/api/admin/config', requireAdminAuth, (_req: Request, res: Response) => {
    deleteStoredAPIConfig();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      deleted: true,
      active: getPublicAPIConfig(),
    });
  });

  app.post('/api/admin/config/test', requireAdminAuth, async (req: Request, res: Response) => {
    const clientIp = req.ip || 'local';
    if (!checkRateLimit(`admin-test:${clientIp}`, 20, 60_000)) {
      res.status(429).json({ error: 'Too many connection test requests. Please wait a moment.' });
      return;
    }

    try {
      const validated = validateAdminConfigInput(req.body);
      const result = await testAPIConnection(validated);
      res.setHeader('Cache-Control', 'no-store');
      res.json(result);
    } catch (err: any) {
      const status = Number(err?.statusCode || 400);
      res.status(status).json({
        ok: false,
        httpStatus: status,
        message: err?.message || 'Unable to run API connection test.',
      });
    }
  });

  // AI Prompt Assistant
  app.post('/api/prompt-assist', async (req: Request, res: Response) => {
    const clientIp = req.ip || 'local';
    if (!checkRateLimit(`assist:${clientIp}`)) {
      res.status(429).json({
        error: 'Too many prompt assistant requests. Please wait a moment.',
      });
      return;
    }

    try {
      const body = req.body as {
        prompt?: string;
        style?: ImageStyleOption;
        action?: PromptAssistAction;
      };
      const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
      if (prompt.length < 2 || prompt.length > 4000) {
        res.status(400).json({
          error: 'Please enter a prompt between 2 and 4,000 characters first.',
        });
        return;
      }
      const action: PromptAssistAction =
        body?.action && VALID_ASSIST_ACTIONS.has(body.action)
          ? body.action
          : 'improve';

      const result = await runPromptAssistant({
        prompt,
        style: body?.style,
        action,
      });
      res.json(result);
    } catch (err: any) {
      const status = Number(err?.statusCode || err?.status || 500);
      res.status(status >= 400 && status < 600 ? status : 500).json({
        error: err?.message || 'Prompt Assistant request failed.',
      });
    }
  });

  // AI Image Generation (Text-to-Image, Image-to-Image, Background Replace, Inpainting, Style Transfer)
  app.post('/api/generate', async (req: Request, res: Response) => {
    const clientIp = req.ip || 'local';
    if (!checkRateLimit(`gen:${clientIp}`)) {
      res.status(429).json({
        error:
          'Too many generation requests in a short window. Please wait a few seconds and retry.',
        code: 'CLIENT_RATE_LIMIT',
      });
      return;
    }

    try {
      const serverConfig = resolveAPIConfiguration();
      const validated = validateGenerationPayload(
        req.body,
        serverConfig.availableModels,
        serverConfig.defaultModel
      );

      const images = await generateImagesWithProvider(serverConfig, validated);

      res.json({
        provider: serverConfig.provider,
        model: validated.model,
        images,
        appliedSettings: {
          style: validated.style,
          aspectRatio: validated.aspectRatio,
          resolution: validated.resolution,
          quality: validated.quality,
          count: images.length,
          toolMode: validated.toolMode,
          transformMode: validated.transformMode,
        },
      });
    } catch (err: any) {
      if (err instanceof ValidationError) {
        res.status(err.statusCode).json({
          error: err.message,
          code: 'VALIDATION_ERROR',
        });
        return;
      }
      if (err instanceof GenerationAPIError) {
        res.status(err.statusCode).json({
          error: err.message,
          code: err.code,
        });
        return;
      }
      res.status(500).json({
        error: err?.message || 'Unexpected server error during image generation.',
        code: 'INTERNAL_ERROR',
      });
    }
  });

  // Return clean JSON 404 for unknown /api/* paths instead of HTML fallback
  app.all('/api/*', (req: Request, res: Response) => {
    res.status(404).json({
      error: `API route not found: ${req.method} ${req.originalUrl}`,
      code: 'API_ROUTE_NOT_FOUND',
    });
  });

  return app;
}
