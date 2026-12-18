export type SidebarView =
  | 'generator'
  | 'chat'
  | 'recent-images'
  | 'generated-prompts'
  | 'favorites'
  | 'library'
  | 'settings';

export type PromptFormatMode =
  | 'master'
  | 'detailed'
  | 'short'
  | 'cinematic'
  | '3d'
  | 'realistic'
  | 'video'
  | 'website';

export type SpecializedImageType =
  | 'Product Photography'
  | 'Website Design'
  | 'UI/UX Screenshot'
  | 'Character Design'
  | 'Fashion & Outfit'
  | '3D Modeling'
  | '3D Animation'
  | 'Realistic Photography'
  | 'Cinematic Video'
  | 'Game Character'
  | 'Environment & Background'
  | 'Logo & Branding'
  | 'Interior Design'
  | 'Illustration';

export type ModelProfile = 'florence-2-base' | 'vit-gpt2-clip';

export type PreferredDevice = 'auto' | 'webgpu' | 'wasm';

export type AnalysisSpeed = 'fast' | 'deep';

export interface AppSettings {
  modelProfile: ModelProfile;
  preferredDevice: PreferredDevice;
  analysisSpeed: AnalysisSpeed;
  defaultFormatMode: PromptFormatMode;
  autoSaveToLibrary: boolean;
  includeColorHexCodes: boolean;
}

export interface StagedImage {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
  dataUrl: string;
  thumbnailDataUrl: string;
  uploadProgress: number; // 0-100
}

export interface StoredImageRecord {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
  dataUrl: string;
  thumbnailDataUrl: string;
  createdAt: number;
  lastAnalyzedType?: SpecializedImageType;
}

export interface ColorSwatch {
  hex: string;
  name: string;
  percentage: number;
  saturation: number;
  lightness: number;
}

export interface PixelVisionMetrics {
  width: number;
  height: number;
  aspectRatioLabel: string;
  orientation: 'landscape' | 'portrait' | 'square';
  dominantColors: ColorSwatch[];
  colorHarmony: string;
  meanLuminance: number; // 0-255
  shadowRatio: number; // 0-1
  highlightRatio: number; // 0-1
  contrastLevel: 'Low / Soft' | 'Balanced' | 'High Contrast';
  lightingDirection: string;
  lightingKey: 'Low-Key / Moody' | 'Mid-Key / Balanced' | 'High-Key / Bright';
  colorTemperature: 'Warm' | 'Neutral' | 'Cool' | 'Mixed Warm & Cool';
  centerSharpness: number;
  edgeSharpness: number;
  dofProfile: 'Shallow Depth of Field' | 'Moderate Depth' | 'Deep / Uniform Sharpness';
  edgeDensity: number; // low = flat/minimal/UI, high = textured/complex
  flatColorRatio: number; // high = illustration/UI/logo
  focalRegion: string;
}

export interface DetectedObjectItem {
  label: string;
  bbox: [number, number, number, number]; // [x1, y1, x2, y2] normalized 0-1
  regionLabel: string;
  relativeArea: number;
}

export interface ZeroShotClassification {
  categoryScores: Array<{ label: string; score: number }>;
  lightingScores: Array<{ label: string; score: number }>;
  styleScores: Array<{ label: string; score: number }>;
  cameraScores: Array<{ label: string; score: number }>;
}

export interface VisualAnalysisResult {
  imageId: string;
  imageName: string;
  modelId: string;
  modelDisplayName: string;
  backend: 'webgpu' | 'wasm';
  inferenceMs: number;
  caption: string;
  detailedCaption: string;
  detectedObjects: DetectedObjectItem[];
  detectedText: string[];
  zeroShot?: ZeroShotClassification;
  imageType: SpecializedImageType;
  imageTypeRationale: string;
  pixelMetrics: PixelVisionMetrics;
  analyzedAt: number;
}

export interface MasterPromptSections {
  imageOverview: string;
  visualDetails: string;
  cameraAndPerspective: string;
  styleAndQuality: string;
  generationInstructions: string;
}

export interface GeneratedPromptVariant {
  id: string;
  formatMode: PromptFormatMode;
  variationLabel: string;
  sections: MasterPromptSections;
  fullText: string;
  editedText?: string;
  isImproved?: boolean;
  createdAt: number;
}

export interface ChatImageResult {
  imageId: string;
  imageName: string;
  thumbnailDataUrl: string;
  dataUrl: string;
  width: number;
  height: number;
  analysis: VisualAnalysisResult;
  variants: GeneratedPromptVariant[];
  activeVariantId: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  createdAt: number;
  userNote?: string;
  uploadedImages?: Array<{
    id: string;
    name: string;
    width: number;
    height: number;
    sizeBytes: number;
    thumbnailDataUrl: string;
    dataUrl: string;
  }>;
  status?: 'analyzing' | 'completed' | 'error';
  progressStage?: string;
  progressPercent?: number;
  errorMessage?: string;
  results?: ChatImageResult[];
}

export interface ChatSession {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessage[];
}

export interface SavedPromptItem {
  id: string;
  chatId: string;
  messageId: string;
  imageId: string;
  imageName: string;
  imageThumbnailUrl: string;
  imageType: SpecializedImageType;
  formatMode: PromptFormatMode;
  promptText: string;
  sections: MasterPromptSections;
  isFavorite: boolean;
  inLibrary: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface WorkerProgressEvent {
  type: 'progress' | 'stage' | 'ready' | 'error';
  stage?: string;
  file?: string;
  progress?: number;
  loaded?: number;
  total?: number;
  modelId?: string;
  backend?: 'webgpu' | 'wasm';
  message?: string;
}
