import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Eraser,
  FolderPlus,
  Heart,
  History,
  Image as ImageIcon,
  ImagePlus,
  Loader2,
  Maximize2,
  Paintbrush,
  RefreshCw,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import {
  AI_TOOL_DEFINITIONS,
  ALL_IMAGE_STYLES,
  EXAMPLE_PROMPTS,
} from '../data/presets';
import {
  padImageForOutpaint,
  removeBackgroundLocally,
  upscaleImageLocally,
} from '../lib/localImageTools';
import { generationController } from '../services/GenerationController';
import { imageDownloadManager } from '../services/ImageDownloadManager';
import {
  createThumbnailDataUrl,
  imageHistoryManager,
} from '../services/ImageHistoryManager';
import { imageUploadService } from '../services/ImageUploadService';
import type {
  AIToolId,
  AspectRatioOption,
  CreativeProject,
  GeneratedImageItem,
  GeneratorPreferences,
  ImageStyleOption,
  ImageTransformMode,
  ModelCapabilityInfo,
  PromptAssistAction,
  PublicAPIConfigResponse,
  QualityOption,
  ReferenceImageInput,
  ResolutionOption,
} from '../types/generator';
import { InpaintMaskCanvas } from './InpaintMaskCanvas';

const ASPECT_RATIO_LABELS: Record<AspectRatioOption, string> = {
  '1:1': '1:1 Square',
  '16:9': '16:9 Landscape',
  '9:16': '9:16 Portrait',
  '4:3': '4:3 Landscape',
  '3:2': '3:2 Classic',
};

const PROMPT_ASSIST_ACTIONS: Array<{ id: PromptAssistAction; label: string }> = [
  { id: 'improve', label: 'Improve Prompt' },
  { id: 'expand', label: 'Expand Description' },
  { id: 'visual_details', label: 'Add Visual Details' },
  { id: 'lighting', label: 'Lighting Suggestions' },
  { id: 'camera', label: 'Camera Settings' },
  { id: 'composition', label: 'Composition Ideas' },
  { id: 'negative', label: 'Generate Negative' },
  { id: 'variations', label: '3 Variations' },
  { id: 'professional', label: 'Simple -> Pro' },
];

export interface GeneratorPrefillPayload {
  prompt?: string;
  negativePrompt?: string;
  style?: ImageStyleOption;
  aspectRatio?: AspectRatioOption;
  toolMode?: AIToolId;
  referenceImageUrl?: string;
}

interface ImageGeneratorWorkspaceProps {
  apiConfig: PublicAPIConfigResponse | null;
  prefs: GeneratorPreferences;
  onUpdatePrefs: (patch: Partial<GeneratorPreferences>) => void;
  history: GeneratedImageItem[];
  projects: CreativeProject[];
  onImagesGenerated: (items: GeneratedImageItem[]) => void;
  onUpdateItem: (item: GeneratedImageItem) => Promise<void>;
  onDeleteItem: (id: string) => Promise<void>;
  onClearHistory: () => Promise<void>;
  onOpenInEditor: (dataUrl: string, title?: string) => void;
  onOpenSettings?: () => void;
  prefill?: GeneratorPrefillPayload | null;
  onConsumePrefill?: () => void;
}

export const ImageGeneratorWorkspace: React.FC<ImageGeneratorWorkspaceProps> = ({
  apiConfig,
  prefs,
  onUpdatePrefs,
  history,
  projects,
  onImagesGenerated,
  onUpdateItem,
  onDeleteItem,
  onClearHistory,
  onOpenInEditor,
  onOpenSettings,
  prefill,
  onConsumePrefill,
}) => {
  const [toolMode, setToolMode] = useState<AIToolId>('text-to-image');
  const [prompt, setPrompt] = useState('');
  const [negativePrompt, setNegativePrompt] = useState('');
  const [seedInput, setSeedInput] = useState<string>('');
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showPromptHistory, setShowPromptHistory] = useState(false);
  const [promptHistory, setPromptHistory] = useState<string[]>(() =>
    imageHistoryManager.loadPromptHistory()
  );

  const [referenceImage, setReferenceImage] = useState<ReferenceImageInput | null>(null);
  const [maskBase64, setMaskBase64] = useState<string | null>(null);
  const [outpaintDirection, setOutpaintDirection] = useState<'all' | 'horizontal' | 'vertical'>('all');
  const [bgRemoveMode, setBgRemoveMode] = useState<'local' | 'api'>('local');
  const [upscaleMode, setUpscaleMode] = useState<'api' | 'local2x' | 'local4x'>('api');

  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isDraggingRef, setIsDraggingRef] = useState(false);

  const [isAssisting, setIsAssisting] = useState(false);
  const [assistVariations, setAssistVariations] = useState<string[]>([]);
  const [assistError, setAssistError] = useState<string | null>(null);

  const [isGenerating, setIsGenerating] = useState(false);
  const [progressStage, setProgressStage] = useState<string | null>(null);
  const [generationError, setGenerationError] = useState<string | null>(null);

  const [latestBatchIds, setLatestBatchIds] = useState<string[]>([]);
  const [galleryTab, setGalleryTab] = useState<'latest' | 'history' | 'favorites'>('latest');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmClearHistory, setConfirmClearHistory] = useState(false);

  const [lightboxItem, setLightboxItem] = useState<GeneratedImageItem | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const refFileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!prefill) return;
    if (prefill.prompt !== undefined) setPrompt(prefill.prompt);
    if (prefill.negativePrompt !== undefined) setNegativePrompt(prefill.negativePrompt);
    if (prefill.style) onUpdatePrefs({ style: prefill.style });
    if (prefill.aspectRatio) onUpdatePrefs({ aspectRatio: prefill.aspectRatio });
    if (prefill.toolMode) setToolMode(prefill.toolMode);
    if (prefill.referenceImageUrl) {
      setReferenceImage(imageUploadService.fromDataUrl(prefill.referenceImageUrl, 'studio-input.png'));
    }
    onConsumePrefill?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefill]);

  const activeModel: ModelCapabilityInfo | null = useMemo(() => {
    if (!apiConfig || apiConfig.availableModels.length === 0) return null;
    return (
      apiConfig.availableModels.find((m) => m.id === prefs.model) ||
      apiConfig.availableModels[0]
    );
  }, [apiConfig, prefs.model]);

  const activeToolDef = useMemo(
    () => AI_TOOL_DEFINITIONS.find((t) => t.id === toolMode) || AI_TOOL_DEFINITIONS[0],
    [toolMode]
  );

  const handleReferenceFile = async (file: File) => {
    setUploadError(null);
    setMaskBase64(null);
    try {
      const prepared = await imageUploadService.prepareReferenceImage(file);
      setReferenceImage(prepared);
      if (toolMode === 'text-to-image') {
        setToolMode('image-to-image');
      }
    } catch (err: any) {
      setUploadError(err?.message || 'Failed to load reference image.');
    }
  };

  const handlePromptAssist = async (action: PromptAssistAction) => {
    const trimmed = prompt.trim();
    if (trimmed.length < 2) {
      setAssistError('Type a brief idea in the prompt box first so the AI Prompt Assistant can refine it.');
      return;
    }
    setAssistError(null);
    setIsAssisting(true);
    try {
      const res = await generationController.assistPrompt({
        prompt: trimmed,
        style: prefs.style,
        action,
      });
      if (action === 'negative') {
        if (res.negativePrompt || res.improvedPrompt) {
          setNegativePrompt(res.negativePrompt || res.improvedPrompt);
        }
      } else if (action === 'variations' && res.variations && res.variations.length > 0) {
        setAssistVariations(res.variations);
      } else {
        setPrompt(res.improvedPrompt);
        if (res.negativePrompt && !negativePrompt.trim()) {
          setNegativePrompt(res.negativePrompt);
        }
      }
    } catch (err: any) {
      setAssistError(err?.message || 'Prompt Assistant request failed.');
    } finally {
      setIsAssisting(false);
    }
  };

  const saveResultImages = async (
    rawImages: Array<{ dataUrl: string; mimeType: string; seed?: number }>,
    usedPrompt: string,
    provider: string,
    model: string,
    appliedRes?: ResolutionOption,
    appliedQuality?: QualityOption
  ) => {
    const batchId = `batch_${Date.now()}`;
    const newItems: GeneratedImageItem[] = [];

    for (let i = 0; i < rawImages.length; i++) {
      const img = rawImages[i];
      const thumb = await createThumbnailDataUrl(img.dataUrl);
      const item: GeneratedImageItem = {
        id: `gen_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 7)}`,
        batchId,
        projectId: selectedProjectId || undefined,
        dataUrl: img.dataUrl,
        thumbnailDataUrl: thumb,
        mimeType: img.mimeType,
        prompt: usedPrompt,
        negativePrompt: negativePrompt.trim() || undefined,
        style: prefs.style,
        aspectRatio: prefs.aspectRatio,
        resolution: appliedRes,
        quality: appliedQuality,
        seed: img.seed,
        model,
        provider,
        toolMode,
        transformMode: referenceImage ? prefs.transformMode : undefined,
        hadReferenceImage: Boolean(referenceImage),
        isFavorite: false,
        createdAt: Date.now() + i,
      };
      if (prefs.autoSave) {
        await imageHistoryManager.saveItem(item);
      }
      newItems.push(item);
    }

    onImagesGenerated(newItems);
    setLatestBatchIds(newItems.map((i) => i.id));
    setGalleryTab('latest');
  };

  const handleGenerate = async (overridePrompt?: string) => {
    const rawPrompt = (overridePrompt ?? prompt).trim();

    if (activeToolDef.requiresImage && !referenceImage) {
      setGenerationError(`Please upload a source image to use ${activeToolDef.label}.`);
      return;
    }

    const autoPromptTools = new Set<AIToolId>([
      'background-remove',
      'upscale',
      'variations',
      'restore',
      'outpaint',
    ]);

    if (!autoPromptTools.has(toolMode) && rawPrompt.length < 2) {
      setGenerationError('Please enter a descriptive prompt of at least 2 characters.');
      return;
    }

    const activePrompt =
      rawPrompt.length >= 2
        ? rawPrompt
        : `${activeToolDef.label} processing for uploaded image`;

    if (rawPrompt.length >= 2) {
      setPromptHistory(imageHistoryManager.pushPromptHistory(rawPrompt));
    }

    setGenerationError(null);
    setIsGenerating(true);

    try {
      // Local on-device Background Removal (briaai/RMBG-1.4)
      if (toolMode === 'background-remove' && referenceImage && bgRemoveMode === 'local') {
        setProgressStage('Running on-device background segmentation (RMBG-1.4)...');
        const cut = await removeBackgroundLocally(
          referenceImage.previewDataUrl,
          (_pct, label) => setProgressStage(label)
        );
        await saveResultImages(
          [{ dataUrl: cut.dataUrl, mimeType: cut.mimeType }],
          activePrompt,
          'local-onnx',
          'briaai/RMBG-1.4'
        );
        return;
      }

      // Local on-device High-Detail Upscaling (2x / 4x)
      if (
        toolMode === 'upscale' &&
        referenceImage &&
        (upscaleMode === 'local2x' || upscaleMode === 'local4x')
      ) {
        const factor = upscaleMode === 'local4x' ? 4 : 2;
        setProgressStage(`Upscaling image ${factor}x locally with edge sharpening...`);
        const up = await upscaleImageLocally(referenceImage.previewDataUrl, factor);
        await saveResultImages(
          [{ dataUrl: up.dataUrl, mimeType: up.mimeType }],
          `${activePrompt} (${up.width}×${up.height})`,
          'local-canvas',
          `local-lanczos-${factor}x`
        );
        return;
      }

      // Outpainting pads source image canvas before sending to API
      let payloadRef = referenceImage
        ? { mimeType: referenceImage.mimeType, base64Data: referenceImage.base64Data }
        : undefined;

      if (toolMode === 'outpaint' && referenceImage) {
        setProgressStage('Preparing padded canvas borders for AI Outpainting...');
        const padded = await padImageForOutpaint(referenceImage.previewDataUrl, outpaintDirection);
        payloadRef = { mimeType: padded.mimeType, base64Data: padded.paddedBase64 };
      }

      if (toolMode === 'inpaint' && !maskBase64) {
        setGenerationError('Please paint a mask region on the image before running AI Inpainting.');
        return;
      }

      setProgressStage('Sending request to configured AI generation API...');
      const parsedSeed =
        seedInput.trim() !== '' && Number.isInteger(Number(seedInput.trim()))
          ? Number(seedInput.trim())
          : undefined;

      const mappedTransformMode: ImageTransformMode | undefined =
        toolMode === 'edit' || toolMode === 'inpaint'
          ? 'edit'
          : toolMode === 'background-generate' || toolMode === 'background-remove'
          ? 'background'
          : toolMode === 'style-transfer'
          ? 'style'
          : referenceImage
          ? prefs.transformMode
          : undefined;

      const response = await generationController.generate({
        prompt: activePrompt,
        negativePrompt:
          activeModel?.supportsNegativePrompt && negativePrompt.trim()
            ? negativePrompt.trim()
            : undefined,
        style: prefs.style,
        aspectRatio: prefs.aspectRatio,
        resolution:
          activeModel && activeModel.supportedResolutions.length > 0
            ? activeModel.supportedResolutions.includes(prefs.resolution)
              ? prefs.resolution
              : activeModel.supportedResolutions[0]
            : undefined,
        quality: activeModel?.supportsQuality ? prefs.quality : undefined,
        count: Math.min(prefs.count, activeModel?.maxImages || 4),
        seed: activeModel?.supportsSeed ? parsedSeed : undefined,
        model: activeModel?.id || prefs.model,
        toolMode,
        referenceImage: payloadRef,
        maskImage:
          toolMode === 'inpaint' && maskBase64
            ? { mimeType: 'image/png', base64Data: maskBase64 }
            : undefined,
        outpaintDirection: toolMode === 'outpaint' ? outpaintDirection : undefined,
        transformMode: mappedTransformMode,
      });

      setProgressStage('Saving generated visuals locally...');
      await saveResultImages(
        response.images.map((im) => ({ ...im, seed: im.seed ?? parsedSeed })),
        activePrompt,
        response.provider,
        response.model,
        response.appliedSettings.resolution as ResolutionOption | undefined,
        response.appliedSettings.quality as QualityOption | undefined
      );
    } catch (err: any) {
      setGenerationError(
        err?.message || 'Image generation failed. Check server API configuration.'
      );
    } finally {
      setIsGenerating(false);
      setProgressStage(null);
    }
  };

  const handleToggleFavorite = async (item: GeneratedImageItem) => {
    const updated: GeneratedImageItem = { ...item, isFavorite: !item.isFavorite };
    await onUpdateItem(updated);
    if (lightboxItem?.id === item.id) setLightboxItem(updated);
  };

  const handleAssignProject = async (item: GeneratedImageItem, projectId: string) => {
    const updated: GeneratedImageItem = {
      ...item,
      projectId: projectId || undefined,
    };
    await onUpdateItem(updated);
    if (lightboxItem?.id === item.id) setLightboxItem(updated);
  };

  const handleCopyPrompt = async (item: GeneratedImageItem) => {
    await imageDownloadManager.copyPrompt(item.prompt);
    setCopiedId(item.id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  const handleUseAsReference = (item: GeneratedImageItem, targetTool: AIToolId = 'image-to-image') => {
    const refInput = imageUploadService.fromDataUrl(item.dataUrl, `ref-${item.id}.png`);
    setReferenceImage(refInput);
    setToolMode(targetTool);
    setPrompt(item.prompt);
    setLightboxItem(null);
  };

  const handleRegenerateItem = (item: GeneratedImageItem) => {
    setPrompt(item.prompt);
    setNegativePrompt(item.negativePrompt || '');
    onUpdatePrefs({ style: item.style, aspectRatio: item.aspectRatio });
    setLightboxItem(null);
    handleGenerate(item.prompt);
  };

  const displayedItems = useMemo(() => {
    let base = history;
    if (galleryTab === 'latest') {
      const setIds = new Set(latestBatchIds);
      base = history.filter((h) => setIds.has(h.id));
      if (base.length === 0) base = history.slice(0, 6);
    } else if (galleryTab === 'favorites') {
      base = history.filter((h) => h.isFavorite);
    }
    const q = searchQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (i) =>
        i.prompt.toLowerCase().includes(q) ||
        i.style.toLowerCase().includes(q) ||
        i.model.toLowerCase().includes(q)
    );
  }, [history, galleryTab, latestBatchIds, searchQuery]);

  return (
    <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
      {/* Left Generation Settings Panel */}
      <aside className="w-full lg:w-[340px] xl:w-[365px] shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-white/[0.08] bg-white/75 dark:bg-[#0B0F1A]/90 overflow-y-auto p-5 space-y-5">
        {/* Server API Status */}
        <div className="rounded-xl bg-slate-50 dark:bg-[#0F1424] border border-slate-200 dark:border-white/[0.08] p-3.5 text-xs space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              {apiConfig?.providerLabel || 'Checking API status...'}
            </span>
            <span
              className={`font-mono ${
                apiConfig?.configured
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-amber-600 dark:text-amber-300'
              }`}
            >
              {apiConfig?.configured ? 'Connected' : 'Setup Needed'}
            </span>
          </div>
          {apiConfig?.notice && (
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed pt-0.5">
              {apiConfig.notice}
            </p>
          )}
          {apiConfig && !apiConfig.configured && onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-semibold cursor-pointer"
            >
              <span>Open Settings → API Configuration</span>
            </button>
          )}
        </div>

        {/* AI Tool Mode Selector (11 Tools) */}
        <div className="space-y-2">
          <label htmlFor="ai-tool-select" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Studio Tool Mode
          </label>
          <select
            id="ai-tool-select"
            value={toolMode}
            onChange={(e) => setToolMode(e.target.value as AIToolId)}
            className="w-full px-3 py-2.5 rounded-lg bg-white dark:bg-[#0E1322] border border-slate-200 dark:border-white/[0.1] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
          >
            {AI_TOOL_DEFINITIONS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {activeToolDef.shortDesc}
          </p>
        </div>

        {/* Model Selector */}
        {apiConfig && apiConfig.availableModels.length > 0 && (
          <div className="space-y-2">
            <label htmlFor="gen-model-select" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Generation Model
            </label>
            <select
              id="gen-model-select"
              value={activeModel?.id || prefs.model}
              onChange={(e) => onUpdatePrefs({ model: e.target.value })}
              className="w-full px-3 py-2.5 rounded-lg bg-white dark:bg-[#0E1322] border border-slate-200 dark:border-white/[0.1] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
            >
              {apiConfig.availableModels.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* 16 Visual Styles */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-300">Visual Style (16)</span>
            <span className="text-indigo-600 dark:text-indigo-300 font-medium">{prefs.style}</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5 max-h-56 overflow-y-auto pr-0.5">
            {ALL_IMAGE_STYLES.map((style) => {
              const active = prefs.style === style.id;
              return (
                <button
                  key={style.id}
                  type="button"
                  onClick={() => onUpdatePrefs({ style: style.id })}
                  className={`px-2.5 py-2 rounded-lg text-xs font-medium text-left transition-colors cursor-pointer truncate ${
                    active
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'bg-slate-100 dark:bg-white/[0.04] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/[0.09]'
                  }`}
                >
                  {style.id}
                </button>
              );
            })}
          </div>
        </div>

        {/* Aspect Ratio Selector */}
        <div className="space-y-2">
          <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Aspect Ratio</span>
          <div className="grid grid-cols-2 gap-1.5">
            {(
              activeModel?.supportedAspectRatios ||
              (['1:1', '16:9', '9:16', '4:3', '3:2'] as AspectRatioOption[])
            ).map((ratio) => {
              const active = prefs.aspectRatio === ratio;
              return (
                <button
                  key={ratio}
                  type="button"
                  onClick={() => onUpdatePrefs({ aspectRatio: ratio })}
                  className={`px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer text-left whitespace-nowrap ${
                    active
                      ? 'bg-indigo-600/15 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-200 border border-indigo-500/40'
                      : 'bg-slate-100 dark:bg-white/[0.04] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/[0.08]'
                  }`}
                >
                  {ASPECT_RATIO_LABELS[ratio]}
                </button>
              );
            })}
          </div>
        </div>

        {/* Dynamic Resolution */}
        {activeModel && activeModel.supportedResolutions.length > 0 && (
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Resolution</span>
            <div className="flex gap-2">
              {activeModel.supportedResolutions.map((res) => (
                <button
                  key={res}
                  type="button"
                  onClick={() => onUpdatePrefs({ resolution: res })}
                  className={`flex-1 py-2 rounded-lg text-xs font-mono font-medium transition-colors cursor-pointer ${
                    prefs.resolution === res
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 dark:bg-white/[0.04] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/[0.08]'
                  }`}
                >
                  {res}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Dynamic Quality */}
        {activeModel?.supportsQuality && (
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Quality</span>
            <div className="flex gap-2">
              {(['standard', 'hd'] as QualityOption[]).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => onUpdatePrefs({ quality: q })}
                  className={`flex-1 py-2 rounded-lg text-xs font-medium uppercase transition-colors cursor-pointer ${
                    prefs.quality === q
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 dark:bg-white/[0.04] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/[0.08]'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Number of Images */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-300">Number of Images</span>
            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {Math.min(prefs.count, activeModel?.maxImages || 4)}
            </span>
          </div>
          <div className="flex gap-2">
            {Array.from({ length: activeModel?.maxImages || 4 }, (_, i) => i + 1).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => onUpdatePrefs({ count: n })}
                className={`flex-1 py-2 rounded-lg text-xs font-mono tabular-nums font-medium transition-colors cursor-pointer ${
                  prefs.count === n
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 dark:bg-white/[0.04] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/[0.08]'
                }`}
              >
                {n}
              </button>
            ))}
          </div>
        </div>

        {/* Project Folder Assignment */}
        <div className="space-y-2">
          <label htmlFor="gen-project-select" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Save to Project
          </label>
          <select
            id="gen-project-select"
            value={selectedProjectId}
            onChange={(e) => setSelectedProjectId(e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#0E1322] border border-slate-200 dark:border-white/[0.1] text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
          >
            <option value="">General Gallery (Unassigned)</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        {/* Seed Control */}
        {activeModel?.supportsSeed && (
          <div className="border-t border-slate-200 dark:border-white/[0.07] pt-4">
            <button
              type="button"
              onClick={() => setShowAdvanced((s) => !s)}
              className="w-full flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-500" />
                <span>Advanced Seed Control</span>
              </span>
              {showAdvanced ? (
                <ChevronUp className="w-4 h-4 text-slate-400" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400" />
              )}
            </button>

            {showAdvanced && (
              <div className="mt-3 flex gap-2">
                <input
                  type="number"
                  min={0}
                  max={2147483647}
                  value={seedInput}
                  onChange={(e) => setSeedInput(e.target.value)}
                  placeholder="Random seed"
                  className="flex-1 px-3 py-2 rounded-lg bg-white dark:bg-[#090C15] border border-slate-200 dark:border-white/[0.1] text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                />
                <button
                  type="button"
                  onClick={() =>
                    setSeedInput(String(Math.floor(Math.random() * 1_000_000_000)))
                  }
                  title="Randomize seed"
                  className="p-2 rounded-lg bg-slate-100 dark:bg-white/[0.05] hover:bg-slate-200 dark:hover:bg-white/[0.1] text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  <Shuffle className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )}
      </aside>

      {/* Main Prompt Composer & Output Feed */}
      <div className="flex-1 flex flex-col min-w-0 overflow-y-auto px-4 sm:px-8 py-6 space-y-6">
        <div className="max-w-5xl w-full mx-auto space-y-6">
          {/* Prompt Studio Card */}
          <div className="rounded-2xl bg-white dark:bg-[#0E1322]/90 backdrop-blur-xl border border-slate-200 dark:border-white/[0.1] p-5 space-y-4 shadow-sm dark:shadow-xl dark:shadow-black/30">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {activeToolDef.label}
                </span>
                <span className="text-xs text-slate-400">·</span>
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {prompt.length} / 4000
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowPromptHistory((s) => !s)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-white/[0.05] hover:bg-slate-200 dark:hover:bg-white/[0.1] text-xs text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  <History className="w-3.5 h-3.5" />
                  <span>History ({promptHistory.length})</span>
                </button>
                {prompt.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPrompt('');
                      setAssistVariations([]);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-white/[0.05] hover:bg-rose-500/15 text-xs text-slate-600 dark:text-slate-300 hover:text-rose-500 cursor-pointer"
                  >
                    <Eraser className="w-3.5 h-3.5" />
                    <span>Clear</span>
                  </button>
                )}
              </div>
            </div>

            {showPromptHistory && promptHistory.length > 0 && (
              <div className="rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-white/[0.08] p-3 space-y-1.5 max-h-40 overflow-y-auto">
                <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                  Recent Prompts
                </div>
                {promptHistory.map((item, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setPrompt(item);
                      setShowPromptHistory(false);
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/[0.06] truncate cursor-pointer"
                  >
                    {item}
                  </button>
                ))}
              </div>
            )}

            <textarea
              id="prompt-textarea"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value.slice(0, 4000))}
              rows={4}
              placeholder={
                activeToolDef.requiresImage
                  ? `Describe instructions for ${activeToolDef.label}...`
                  : 'Imagine it and describe your scene in rich visual detail...'
              }
              className="w-full rounded-xl bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-white/[0.1] px-4 py-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 leading-relaxed focus:outline-none focus:ring-2 focus:ring-indigo-500/40 resize-y"
            />

            {/* Example Prompt Quick Chips */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-1">
                Examples:
              </span>
              {EXAMPLE_PROMPTS.map((ex) => (
                <button
                  key={ex.label}
                  type="button"
                  onClick={() => {
                    setPrompt(ex.prompt);
                    onUpdatePrefs({ style: ex.style });
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-white/[0.04] hover:bg-indigo-500/15 text-xs text-slate-700 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-200 transition-colors cursor-pointer"
                >
                  {ex.label}
                </button>
              ))}
            </div>

            {/* AI Prompt Assistant Bar */}
            <div className="rounded-xl bg-slate-50 dark:bg-[#0A0E1B] border border-slate-200 dark:border-white/[0.07] p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-300 flex items-center gap-1.5">
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>AI Prompt Assistant</span>
                </span>
                {isAssisting && (
                  <span className="text-xs text-indigo-500 flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Refining prompt...</span>
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {PROMPT_ASSIST_ACTIONS.map((act) => (
                  <button
                    key={act.id}
                    type="button"
                    disabled={isAssisting}
                    onClick={() => handlePromptAssist(act.id)}
                    className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-white/[0.05] hover:bg-indigo-600 hover:text-white border border-slate-200 dark:border-white/[0.08] text-xs font-medium text-slate-700 dark:text-slate-300 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {act.label}
                  </button>
                ))}
              </div>
              {assistError && (
                <p className="text-xs text-rose-500 dark:text-rose-300">{assistError}</p>
              )}
              {assistVariations.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <div className="text-[11px] font-medium text-slate-500">
                    Click a generated variation to apply:
                  </div>
                  {assistVariations.map((v, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setPrompt(v);
                        setAssistVariations([]);
                      }}
                      className="w-full text-left p-2.5 rounded-lg bg-white dark:bg-[#0E1322] border border-slate-200 dark:border-white/[0.08] hover:border-indigo-400 text-xs text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      {v}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {activeModel?.supportsNegativePrompt && (
              <div className="space-y-1.5">
                <label htmlFor="negative-prompt" className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Negative Prompt (optional — elements to exclude)
                </label>
                <input
                  id="negative-prompt"
                  type="text"
                  value={negativePrompt}
                  onChange={(e) => setNegativePrompt(e.target.value)}
                  placeholder="e.g. blurry edges, watermark, extra limbs, oversaturated neon"
                  className="w-full rounded-lg bg-slate-50 dark:bg-[#080B14] border border-slate-200 dark:border-white/[0.08] px-3.5 py-2 text-xs text-slate-900 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                />
              </div>
            )}

            {/* Tool-specific Processing Options (Background Remove / Upscale / Outpaint) */}
            {toolMode === 'background-remove' && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-medium text-slate-600 dark:text-slate-400">Engine:</span>
                <button
                  type="button"
                  onClick={() => setBgRemoveMode('local')}
                  className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer ${
                    bgRemoveMode === 'local'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 dark:bg-white/[0.05] text-slate-700 dark:text-slate-300'
                  }`}
                >
                  Local On-Device Cutout (Transparent PNG)
                </button>
                <button
                  type="button"
                  onClick={() => setBgRemoveMode('api')}
                  className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer ${
                    bgRemoveMode === 'api'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 dark:bg-white/[0.05] text-slate-700 dark:text-slate-300'
                  }`}
                >
                  Server AI API
                </button>
              </div>
            )}

            {toolMode === 'upscale' && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-medium text-slate-600 dark:text-slate-400">Upscale Mode:</span>
                {(
                  [
                    { id: 'api', label: 'Server AI Super-Res' },
                    { id: 'local2x', label: 'Local 2x Crisp' },
                    { id: 'local4x', label: 'Local 4x Crisp' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setUpscaleMode(opt.id)}
                    className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer ${
                      upscaleMode === opt.id
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 dark:bg-white/[0.05] text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            {toolMode === 'outpaint' && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-medium text-slate-600 dark:text-slate-400">Expand Canvas:</span>
                {(
                  [
                    { id: 'all', label: 'All Sides' },
                    { id: 'horizontal', label: 'Wider (Left & Right)' },
                    { id: 'vertical', label: 'Taller (Top & Bottom)' },
                  ] as const
                ).map((dir) => (
                  <button
                    key={dir.id}
                    type="button"
                    onClick={() => setOutpaintDirection(dir.id)}
                    className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer ${
                      outpaintDirection === dir.id
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 dark:bg-white/[0.05] text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {dir.label}
                  </button>
                ))}
              </div>
            )}

            {/* Reference Image Upload & Inpainting Canvas */}
            {(activeModel?.supportsImageToImage ?? true) && (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingRef(true);
                }}
                onDragLeave={() => setIsDraggingRef(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingRef(false);
                  if (e.dataTransfer.files?.[0]) {
                    handleReferenceFile(e.dataTransfer.files[0]);
                  }
                }}
                className={`rounded-xl border p-3.5 transition-colors ${
                  isDraggingRef
                    ? 'border-indigo-400 bg-indigo-500/10'
                    : 'border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#0A0D17]'
                }`}
              >
                <input
                  ref={refFileInput}
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.[0]) {
                      handleReferenceFile(e.target.files[0]);
                      e.target.value = '';
                    }
                  }}
                />

                {!referenceImage ? (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
                      <ImagePlus className="w-4 h-4 text-indigo-500 shrink-0" />
                      <span>
                        {activeToolDef.requiresImage
                          ? `Upload a source image required for ${activeToolDef.label} (JPG, PNG, WEBP).`
                          : 'Optional reference image for Image-to-Image, Inpainting, Background Replacement, or Style Transfer.'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => refFileInput.current?.click()}
                      className="px-3.5 py-1.5 rounded-lg bg-white dark:bg-white/[0.06] hover:bg-slate-200 dark:hover:bg-white/[0.12] border border-slate-200 dark:border-white/[0.08] text-slate-800 dark:text-slate-200 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Upload Image
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={referenceImage.previewDataUrl}
                          alt={referenceImage.name}
                          className="w-14 h-14 rounded-lg object-cover border border-slate-200 dark:border-white/10 shrink-0"
                        />
                        <div className="min-w-0 text-xs">
                          <div className="font-semibold text-slate-900 dark:text-white truncate">
                            {referenceImage.name}
                          </div>
                          <div className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                            {referenceImage.width}×{referenceImage.height}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => refFileInput.current?.click()}
                          className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-white/[0.06] border border-slate-200 dark:border-white/[0.08] text-xs text-slate-700 dark:text-slate-200 cursor-pointer"
                        >
                          Replace
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setReferenceImage(null);
                            setMaskBase64(null);
                          }}
                          aria-label="Remove reference image"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {toolMode === 'inpaint' && (
                      <InpaintMaskCanvas
                        sourceDataUrl={referenceImage.previewDataUrl}
                        onMaskChange={setMaskBase64}
                      />
                    )}
                  </div>
                )}

                {uploadError && (
                  <p className="mt-2 text-xs text-rose-500 dark:text-rose-300 flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{uploadError}</span>
                  </p>
                )}
              </div>
            )}

            {/* Error Banner */}
            {generationError && (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/35 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-rose-700 dark:text-rose-200">
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{generationError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleGenerate()}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-medium cursor-pointer whitespace-nowrap shrink-0"
                >
                  Retry
                </button>
              </div>
            )}

            {/* Action Row */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2 min-w-0">
                {isGenerating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-indigo-500 shrink-0" />
                    <span className="text-indigo-600 dark:text-indigo-200 truncate">
                      {progressStage || 'Processing...'}
                    </span>
                  </>
                ) : (
                  <span>
                    {prefs.style} · {prefs.aspectRatio}
                    {activeModel?.supportedResolutions.length
                      ? ` · ${prefs.resolution}`
                      : ''}
                    {` · ${Math.min(prefs.count, activeModel?.maxImages || 4)} image${
                      prefs.count > 1 ? 's' : ''
                    }`}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {isGenerating && (
                  <button
                    type="button"
                    onClick={() => generationController.cancelActiveGeneration()}
                    className="px-4 py-2.5 rounded-xl bg-slate-200 dark:bg-white/[0.06] text-slate-800 dark:text-slate-200 text-xs font-medium cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="button"
                  disabled={isGenerating}
                  onClick={() => handleGenerate()}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 disabled:opacity-45 text-white text-sm font-medium transition-all shadow-lg shadow-indigo-600/25 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{isGenerating ? 'Working...' : 'Generate'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Results Tabs & Filter */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-b border-slate-200 dark:border-white/[0.08] pb-3">
            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: 'latest', label: 'Latest Output' },
                  { id: 'history', label: `All Generated (${history.length})` },
                  {
                    id: 'favorites',
                    label: `Favorites (${history.filter((i) => i.isFavorite).length})`,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setGalleryTab(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    galleryTab === tab.id
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.05]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter outputs..."
                className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#0E1322] border border-slate-200 dark:border-white/[0.08] text-xs text-slate-900 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              />
              {history.length > 0 &&
                (!confirmClearHistory ? (
                  <button
                    type="button"
                    onClick={() => setConfirmClearHistory(true)}
                    className="px-2.5 py-1.5 rounded-lg text-xs text-slate-500 dark:text-slate-400 hover:text-rose-500 cursor-pointer whitespace-nowrap"
                  >
                    Clear All
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        await onClearHistory();
                        setLatestBatchIds([]);
                        setConfirmClearHistory(false);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-medium cursor-pointer"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearHistory(false)}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-200 dark:bg-white/[0.06] text-slate-700 dark:text-slate-300 text-xs cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ))}
            </div>
          </div>

          {isGenerating && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {Array.from({ length: Math.min(prefs.count, activeModel?.maxImages || 4) }).map(
                (_, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl bg-white dark:bg-[#0F1320] border border-slate-200 dark:border-white/[0.08] aspect-square flex flex-col items-center justify-center gap-3 p-6 text-center"
                  >
                    <Loader2 className="w-7 h-7 animate-spin text-indigo-500" />
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Rendering visual {idx + 1}...
                    </span>
                  </div>
                )
              )}
            </div>
          )}

          {displayedItems.length === 0 && !isGenerating ? (
            <div className="rounded-2xl bg-white dark:bg-[#0D111E] border border-slate-200 dark:border-white/[0.08] p-12 text-center space-y-3">
              <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.08] flex items-center justify-center mx-auto">
                <ImageIcon className="w-6 h-6 text-slate-400" />
              </div>
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {galleryTab === 'favorites'
                  ? 'No favorite images yet'
                  : 'Ready to generate AI images'}
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                Describe your idea, select one of 16 styles or 11 AI tools, and click Generate.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 pb-8">
              {displayedItems.map((item) => (
                <motion.div
                  key={item.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2 }}
                  className="group rounded-xl bg-white dark:bg-[#0F1320] border border-slate-200 dark:border-white/[0.08] overflow-hidden flex flex-col shadow-sm"
                >
                  <div className="relative aspect-square bg-slate-900 overflow-hidden">
                    <img
                      src={item.dataUrl}
                      alt={item.prompt}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover cursor-pointer group-hover:scale-[1.02] transition-transform duration-200"
                      onClick={() => setLightboxItem(item)}
                    />
                    <button
                      type="button"
                      onClick={() => setLightboxItem(item)}
                      aria-label="Open fullscreen preview"
                      className="absolute top-2.5 right-2.5 p-2 rounded-lg bg-black/60 text-white opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                    >
                      <Maximize2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div className="space-y-1.5">
                      <p className="text-xs text-slate-800 dark:text-slate-200 line-clamp-2 leading-relaxed">
                        {item.prompt}
                      </p>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                        <span className="text-indigo-600 dark:text-indigo-300 font-medium">
                          {item.style}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{item.aspectRatio}</span>
                        {item.toolMode && item.toolMode !== 'text-to-image' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{item.toolMode}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-1 pt-2 border-t border-slate-100 dark:border-white/[0.06]">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => imageDownloadManager.downloadImage(item)}
                          title="Download image"
                          className="p-1.5 rounded-lg text-slate-500 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.08] cursor-pointer"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopyPrompt(item)}
                          title="Copy prompt"
                          className="p-1.5 rounded-lg text-slate-500 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.08] cursor-pointer"
                        >
                          {copiedId === item.id ? (
                            <Check className="w-4 h-4 text-emerald-500" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRegenerateItem(item)}
                          title="Regenerate"
                          className="p-1.5 rounded-lg text-slate-500 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.08] cursor-pointer"
                        >
                          <RefreshCw className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUseAsReference(item, 'variations')}
                          title="Create variations"
                          className="p-1.5 rounded-lg text-slate-500 dark:text-slate-300 hover:text-indigo-500 hover:bg-slate-100 dark:hover:bg-white/[0.08] cursor-pointer"
                        >
                          <Wand2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenInEditor(item.dataUrl, item.prompt.slice(0, 32))}
                          title="Open in Image Editor"
                          className="p-1.5 rounded-lg text-slate-500 dark:text-slate-300 hover:text-violet-500 hover:bg-slate-100 dark:hover:bg-white/[0.08] cursor-pointer"
                        >
                          <Paintbrush className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleToggleFavorite(item)}
                          aria-label={item.isFavorite ? 'Remove favorite' : 'Add favorite'}
                          className={`p-1.5 rounded-lg cursor-pointer ${
                            item.isFavorite
                              ? 'text-rose-500 bg-rose-500/15'
                              : 'text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-white/[0.08]'
                          }`}
                        >
                          <Heart className={`w-4 h-4 ${item.isFavorite ? 'fill-rose-500' : ''}`} />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await onDeleteItem(item.id);
                            setLatestBatchIds((prev) => prev.filter((x) => x !== item.id));
                            if (lightboxItem?.id === item.id) setLightboxItem(null);
                          }}
                          aria-label="Delete generated image"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-white/[0.08] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Fullscreen Lightbox */}
      {lightboxItem && (
        <div
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex flex-col lg:flex-row items-center justify-center p-4 sm:p-8 gap-6"
          onClick={() => setLightboxItem(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxItem(null)}
            aria-label="Close fullscreen preview"
            className="absolute top-4 right-4 p-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          <div
            className="flex-1 flex items-center justify-center max-h-[82vh] w-full"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={lightboxItem.dataUrl}
              alt={lightboxItem.prompt}
              className="max-w-full max-h-[82vh] rounded-xl border border-white/15 object-contain shadow-2xl"
            />
          </div>

          <div
            className="w-full lg:w-84 rounded-2xl bg-[#0E1322] border border-white/15 p-5 space-y-4 shrink-0 text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1.5">
              <div className="text-xs font-medium text-indigo-300">{lightboxItem.style}</div>
              <p className="text-sm text-slate-100 leading-relaxed max-h-40 overflow-y-auto">
                {lightboxItem.prompt}
              </p>
            </div>

            <div className="text-xs text-slate-400 space-y-1 border-t border-white/[0.08] pt-3 font-mono">
              <div>Model: {lightboxItem.model}</div>
              <div>Aspect Ratio: {lightboxItem.aspectRatio}</div>
              {lightboxItem.resolution && <div>Resolution: {lightboxItem.resolution}</div>}
              {typeof lightboxItem.seed === 'number' && <div>Seed: {lightboxItem.seed}</div>}
            </div>

            {projects.length > 0 && (
              <div className="space-y-1.5 border-t border-white/[0.08] pt-3">
                <label className="text-xs text-slate-400 flex items-center gap-1.5">
                  <FolderPlus className="w-3.5 h-3.5" />
                  <span>Assign to Project</span>
                </label>
                <select
                  value={lightboxItem.projectId || ''}
                  onChange={(e) => handleAssignProject(lightboxItem, e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#080B14] border border-white/[0.12] text-xs text-slate-100"
                >
                  <option value="">Unassigned</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                onClick={() => imageDownloadManager.downloadImage(lightboxItem)}
                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download</span>
              </button>
              <button
                type="button"
                onClick={() => handleCopyPrompt(lightboxItem)}
                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] text-white text-xs font-medium cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{copiedId === lightboxItem.id ? 'Copied' : 'Copy Prompt'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleUseAsReference(lightboxItem, 'variations')}
                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] text-white text-xs font-medium cursor-pointer"
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>Variations</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onOpenInEditor(lightboxItem.dataUrl, lightboxItem.prompt.slice(0, 32));
                  setLightboxItem(null);
                }}
                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] text-white text-xs font-medium cursor-pointer"
              >
                <Paintbrush className="w-3.5 h-3.5" />
                <span>Edit Image</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
