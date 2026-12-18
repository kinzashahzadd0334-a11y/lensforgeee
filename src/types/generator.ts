export type StudioPage =
  | 'home'
  | 'generator'
  | 'editor'
  | 'gallery'
  | 'styles'
  | 'prompt-library'
  | 'projects'
  | 'favorites'
  | 'dashboard'
  | 'settings';

export type ImageStyleOption =
  | 'Photorealistic'
  | 'Cinematic'
  | 'Anime'
  | '3D Render'
  | 'Digital Art'
  | 'Oil Painting'
  | 'Fantasy'
  | 'Product Photography'
  | 'Fashion Photography'
  | 'Architecture'
  | 'Minimalist'
  | 'Cartoon'
  | 'Watercolor'
  | 'Cyberpunk'
  | 'Vintage'
  | 'Luxury Editorial';

export type AspectRatioOption = '1:1' | '16:9' | '9:16' | '4:3' | '3:2';

export type ResolutionOption = '1K' | '2K' | '4K';

export type QualityOption = 'standard' | 'hd';

export type AIToolId =
  | 'text-to-image'
  | 'image-to-image'
  | 'edit'
  | 'background-remove'
  | 'background-generate'
  | 'upscale'
  | 'variations'
  | 'restore'
  | 'outpaint'
  | 'inpaint'
  | 'style-transfer';

export type ImageTransformMode =
  | 'reference'
  | 'edit'
  | 'background'
  | 'style';

export type PromptAssistAction =
  | 'improve'
  | 'expand'
  | 'visual_details'
  | 'lighting'
  | 'camera'
  | 'composition'
  | 'negative'
  | 'variations'
  | 'professional';

export type ThemeMode = 'dark' | 'light';

export interface ReferenceImageInput {
  name: string;
  mimeType: string;
  base64Data: string;
  previewDataUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
}

export interface GenerateImageRequestPayload {
  prompt: string;
  negativePrompt?: string;
  style: ImageStyleOption;
  aspectRatio: AspectRatioOption;
  resolution?: ResolutionOption;
  quality?: QualityOption;
  count: number;
  seed?: number;
  model?: string;
  toolMode?: AIToolId;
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

export interface GeneratedImageItem {
  id: string;
  batchId: string;
  projectId?: string;
  dataUrl: string;
  thumbnailDataUrl: string;
  mimeType: string;
  prompt: string;
  negativePrompt?: string;
  style: ImageStyleOption;
  aspectRatio: AspectRatioOption;
  resolution?: ResolutionOption;
  quality?: QualityOption;
  seed?: number;
  model: string;
  provider: string;
  toolMode?: AIToolId;
  transformMode?: ImageTransformMode;
  hadReferenceImage: boolean;
  isFavorite: boolean;
  createdAt: number;
}

export interface CreativeProject {
  id: string;
  name: string;
  description?: string;
  createdAt: number;
  updatedAt: number;
}

export interface ModelCapabilityInfo {
  id: string;
  label: string;
  supportedAspectRatios: AspectRatioOption[];
  supportedResolutions: ResolutionOption[];
  supportsNegativePrompt: boolean;
  supportsSeed: boolean;
  supportsQuality: boolean;
  supportsImageToImage: boolean;
  supportsInpainting: boolean;
  supportsUpscaling: boolean;
  maxImages: number;
}

export type AdminProviderId =
  | 'gemini'
  | 'openai'
  | 'stability'
  | 'replicate'
  | 'custom';

export interface PublicAPIConfigResponse {
  configured: boolean;
  source?: 'admin-db' | 'environment' | 'none';
  provider: AdminProviderId | 'unconfigured';
  providerLabel: string;
  defaultModel: string;
  availableModels: ModelCapabilityInfo[];
  promptAssistAvailable: boolean;
  notice?: string;
}

export interface AdminAuthStatusResponse {
  claimed: boolean;
  envOverride: boolean;
  authenticated: boolean;
}

export interface AdminAuthSessionResponse {
  authenticated: boolean;
  token: string;
  expiresAt: number;
}

export interface AdminStoredConfigMasked {
  configured: boolean;
  provider: AdminProviderId;
  hasApiKey: boolean;
  maskedApiKey: string;
  baseUrl: string;
  model: string;
  updatedAt: number;
}

export interface AdminConfigFetchResponse {
  stored: AdminStoredConfigMasked | null;
  active: PublicAPIConfigResponse;
  defaults: {
    baseUrls: Record<AdminProviderId, string>;
    models: Record<AdminProviderId, string>;
  };
}

export interface AdminConfigSavePayload {
  provider: AdminProviderId;
  apiKey?: string;
  baseUrl: string;
  model: string;
}

export interface APIConnectionTestResult {
  ok: boolean;
  provider?: AdminProviderId;
  testedUrl?: string;
  model?: string;
  httpStatus: number;
  message: string;
  details?: string;
}

export interface GeneratorPreferences {
  theme: ThemeMode;
  style: ImageStyleOption;
  aspectRatio: AspectRatioOption;
  resolution: ResolutionOption;
  quality: QualityOption;
  count: number;
  model: string;
  transformMode: ImageTransformMode;
  autoSave: boolean;
}

export interface CreativePreset {
  id: string;
  category: 'Photography' | 'Digital Art' | 'Business' | 'Architecture';
  title: string;
  style: ImageStyleOption;
  aspectRatio: AspectRatioOption;
  prompt: string;
  negativePrompt: string;
}
