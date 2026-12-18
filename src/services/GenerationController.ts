import type {
  AdminAuthSessionResponse,
  AdminAuthStatusResponse,
  AdminConfigFetchResponse,
  AdminConfigSavePayload,
  AdminStoredConfigMasked,
  APIConnectionTestResult,
  GenerateImageRequestPayload,
  ImageStyleOption,
  PromptAssistAction,
  PublicAPIConfigResponse,
} from '../types/generator';

export interface GenerateAPIResponse {
  provider: string;
  model: string;
  images: Array<{
    dataUrl: string;
    mimeType: string;
    seed?: number;
  }>;
  appliedSettings: {
    style: string;
    aspectRatio: string;
    resolution?: string;
    quality?: string;
    count: number;
    toolMode?: string;
    transformMode?: string;
  };
}

export interface PromptAssistResponse {
  improvedPrompt: string;
  negativePrompt?: string;
  variations?: string[];
}

export class ClientGenerationError extends Error {
  code: string;
  status: number;

  constructor(message: string, status = 500, code = 'REQUEST_FAILED') {
    super(message);
    this.name = 'ClientGenerationError';
    this.status = status;
    this.code = code;
  }
}

export class GenerationController {
  private activeAbortController: AbortController | null = null;

  async fetchConfig(): Promise<PublicAPIConfigResponse> {
    const res = await fetch('/api/config', { cache: 'no-store' });
    if (!res.ok) {
      throw new ClientGenerationError(
        'Unable to read server generation configuration.',
        res.status,
        'CONFIG_ERROR'
      );
    }
    return (await res.json()) as PublicAPIConfigResponse;
  }

  async getAdminAuthStatus(token?: string | null): Promise<AdminAuthStatusResponse> {
    const res = await fetch('/api/admin/auth/status', {
      cache: 'no-store',
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new ClientGenerationError(
        data?.error || 'Unable to verify administrator status.',
        res.status,
        'ADMIN_AUTH_ERROR'
      );
    }
    return data as AdminAuthStatusResponse;
  }

  async claimAdminPassword(password: string): Promise<AdminAuthSessionResponse> {
    const res = await fetch('/api/admin/auth/claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new ClientGenerationError(
        data?.error || 'Unable to set administrator password.',
        res.status,
        'ADMIN_CLAIM_ERROR'
      );
    }
    return data as AdminAuthSessionResponse;
  }

  async loginAdmin(password: string): Promise<AdminAuthSessionResponse> {
    const res = await fetch('/api/admin/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new ClientGenerationError(
        data?.error || 'Administrator sign-in failed.',
        res.status,
        'ADMIN_LOGIN_ERROR'
      );
    }
    return data as AdminAuthSessionResponse;
  }

  async logoutAdmin(token: string): Promise<void> {
    await fetch('/api/admin/auth/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => {});
  }

  async changeAdminPassword(
    token: string,
    currentPassword: string,
    newPassword: string
  ): Promise<void> {
    const res = await fetch('/api/admin/auth/change-password', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new ClientGenerationError(
        data?.error || 'Unable to update administrator password.',
        res.status,
        'ADMIN_PASSWORD_ERROR'
      );
    }
  }

  async fetchAdminConfig(token: string): Promise<AdminConfigFetchResponse> {
    const res = await fetch('/api/admin/config', {
      cache: 'no-store',
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new ClientGenerationError(
        data?.error || 'Unable to load administrator API configuration.',
        res.status,
        data?.code || 'ADMIN_CONFIG_ERROR'
      );
    }
    return data as AdminConfigFetchResponse;
  }

  async saveAdminConfig(
    token: string,
    payload: AdminConfigSavePayload
  ): Promise<{ saved: AdminStoredConfigMasked; active: PublicAPIConfigResponse }> {
    const res = await fetch('/api/admin/config', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new ClientGenerationError(
        data?.error || 'Failed to save API configuration.',
        res.status,
        data?.code || 'ADMIN_SAVE_ERROR'
      );
    }
    return data as { saved: AdminStoredConfigMasked; active: PublicAPIConfigResponse };
  }

  async deleteAdminConfig(
    token: string
  ): Promise<{ deleted: boolean; active: PublicAPIConfigResponse }> {
    const res = await fetch('/api/admin/config', {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new ClientGenerationError(
        data?.error || 'Failed to delete API configuration.',
        res.status,
        data?.code || 'ADMIN_DELETE_ERROR'
      );
    }
    return data as { deleted: boolean; active: PublicAPIConfigResponse };
  }

  async testAdminConfig(
    token: string,
    payload: AdminConfigSavePayload
  ): Promise<APIConnectionTestResult> {
    const res = await fetch('/api/admin/config/test', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (typeof data?.ok === 'boolean') {
      return data as APIConnectionTestResult;
    }
    return {
      ok: false,
      httpStatus: res.status,
      message: data?.error || `Connection test failed (HTTP ${res.status}).`,
    };
  }

  cancelActiveGeneration(): void {
    if (this.activeAbortController) {
      this.activeAbortController.abort();
      this.activeAbortController = null;
    }
  }

  async assistPrompt(params: {
    prompt: string;
    style?: ImageStyleOption;
    action: PromptAssistAction;
  }): Promise<PromptAssistResponse> {
    const res = await fetch('/api/prompt-assist', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(params),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new ClientGenerationError(
        data?.error || `Prompt Assistant failed (HTTP ${res.status}).`,
        res.status,
        'PROMPT_ASSIST_ERROR'
      );
    }
    return data as PromptAssistResponse;
  }

  async generate(
    payload: GenerateImageRequestPayload,
    timeoutMs = 125_000
  ): Promise<GenerateAPIResponse> {
    this.cancelActiveGeneration();

    const controller = new AbortController();
    this.activeAbortController = controller;
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch('/api/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new ClientGenerationError(
          data?.error || `Image generation failed (HTTP ${response.status}).`,
          response.status,
          data?.code || 'API_ERROR'
        );
      }

      if (!Array.isArray(data?.images) || data.images.length === 0) {
        throw new ClientGenerationError(
          'The server did not return any generated images.',
          502,
          'EMPTY_RESULT'
        );
      }

      return data as GenerateAPIResponse;
    } catch (err: any) {
      if (err instanceof ClientGenerationError) {
        throw err;
      }
      if (err?.name === 'AbortError') {
        throw new ClientGenerationError(
          'Generation request cancelled or timed out.',
          408,
          'TIMEOUT_OR_ABORTED'
        );
      }
      throw new ClientGenerationError(
        err?.message || 'Network error while communicating with /api/generate.',
        503,
        'NETWORK_ERROR'
      );
    } finally {
      clearTimeout(timeoutId);
      if (this.activeAbortController === controller) {
        this.activeAbortController = null;
      }
    }
  }
}

export const generationController = new GenerationController();
