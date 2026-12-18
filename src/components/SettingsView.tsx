import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Database,
  Download,
  DownloadCloud,
  HardDrive,
  Loader2,
  Moon,
  Sparkles,
  Sun,
  Trash2,
} from 'lucide-react';
import { ALL_IMAGE_STYLES } from '../data/presets';
import { formatBytes } from '../lib/imageUpload';
import { PROMPT_FORMAT_OPTIONS } from '../lib/promptEngine';
import { estimateStorageUsage } from '../lib/storage';
import { AdminAPISettingsPanel } from './AdminAPISettingsPanel';
import type {
  AnalysisSpeed,
  AppSettings,
  ModelProfile,
  PreferredDevice,
  PromptFormatMode,
} from '../types/app';
import type {
  AspectRatioOption,
  GeneratorPreferences,
  ImageStyleOption,
  PublicAPIConfigResponse,
  ResolutionOption,
} from '../types/generator';

interface SettingsViewProps {
  settings: AppSettings;
  generatorPrefs: GeneratorPreferences;
  apiConfig: PublicAPIConfigResponse | null;
  adminToken: string | null;
  isModelReady: boolean;
  activeModelInfo: { modelId: string; backend: 'webgpu' | 'wasm' } | null;
  isPreloadingModel: boolean;
  preloadStage: string | null;
  preloadProgress: number | null;
  preloadError: string | null;
  onAdminTokenChange: (token: string | null) => void;
  onPublicConfigUpdated: (next: PublicAPIConfigResponse) => void;
  onUpdateSettings: (next: AppSettings) => void;
  onUpdateGeneratorPrefs: (patch: Partial<GeneratorPreferences>) => void;
  onPreloadModel: () => void;
  onClearModelCache: () => Promise<void>;
  onExportLocalJson: () => Promise<void>;
  onClearAllData: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  generatorPrefs,
  apiConfig,
  adminToken,
  isModelReady,
  activeModelInfo,
  isPreloadingModel,
  preloadStage,
  preloadProgress,
  preloadError,
  onAdminTokenChange,
  onPublicConfigUpdated,
  onUpdateSettings,
  onUpdateGeneratorPrefs,
  onPreloadModel,
  onClearModelCache,
  onExportLocalJson,
  onClearAllData,
}) => {
  const [storageInfo, setStorageInfo] = useState<{ usedBytes: number; quotaBytes: number }>({
    usedBytes: 0,
    quotaBytes: 0,
  });
  const [confirmClearData, setConfirmClearData] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const refreshStorage = async () => {
    const est = await estimateStorageUsage();
    setStorageInfo(est);
  };

  useEffect(() => {
    refreshStorage();
  }, []);

  const handleClearCache = async () => {
    await onClearModelCache();
    await refreshStorage();
    setStatusNotice('Cached ONNX model weights cleared from browser storage.');
    setTimeout(() => setStatusNotice(null), 3500);
  };

  const handleConfirmClearAll = async () => {
    await onClearAllData();
    await refreshStorage();
    setConfirmClearData(false);
    setStatusNotice('All local images, projects, conversations, prompts, and preferences cleared.');
    setTimeout(() => setStatusNotice(null), 3500);
  };

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-8">
      <div className="max-w-3xl mx-auto space-y-8 pb-8">
        <div className="border-b border-slate-200 dark:border-white/[0.08] pb-5">
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
            Studio Settings
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Configure administrator AI API credentials, theme appearance, default generator parameters, local ONNX vision models, and storage.
          </p>
        </div>

        {statusNotice && (
          <div className="px-4 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-sm text-emerald-700 dark:text-emerald-200 flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>{statusNotice}</span>
          </div>
        )}

        {/* Administrator API Configuration */}
        <AdminAPISettingsPanel
          adminToken={adminToken}
          apiConfig={apiConfig}
          onAdminTokenChange={onAdminTokenChange}
          onPublicConfigUpdated={onPublicConfigUpdated}
        />

        {/* Appearance / Theme Toggle */}
        <section className="rounded-2xl bg-white dark:bg-[#0F1320] border border-slate-200 dark:border-white/[0.08] p-5 space-y-4 shadow-sm">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Studio Theme
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                Switch between Dark Studio and Crisp Daylight mode.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => onUpdateGeneratorPrefs({ theme: 'dark' })}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium cursor-pointer ${
                  generatorPrefs.theme === 'dark'
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 dark:bg-white/[0.05] text-slate-700 dark:text-slate-300'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                <span>Dark</span>
              </button>
              <button
                type="button"
                onClick={() => onUpdateGeneratorPrefs({ theme: 'light' })}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium cursor-pointer ${
                  generatorPrefs.theme === 'light'
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 dark:bg-white/[0.05] text-slate-700 dark:text-slate-300'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                <span>Light</span>
              </button>
            </div>
          </div>
        </section>

        {/* AI Image Generator Defaults */}
        <section className="rounded-2xl bg-white dark:bg-[#0F1320] border border-slate-200 dark:border-white/[0.08] p-5 space-y-4 shadow-sm">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-4 h-4 text-indigo-500" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              AI Image Generator Defaults
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Default Model
              </label>
              <select
                value={generatorPrefs.model}
                onChange={(e) => onUpdateGeneratorPrefs({ model: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0A0D16] border border-slate-200 dark:border-white/[0.1] text-sm text-slate-900 dark:text-slate-100"
              >
                {apiConfig?.availableModels?.length ? (
                  apiConfig.availableModels.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))
                ) : (
                  <option value={generatorPrefs.model}>{generatorPrefs.model}</option>
                )}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Default Style
              </label>
              <select
                value={generatorPrefs.style}
                onChange={(e) =>
                  onUpdateGeneratorPrefs({ style: e.target.value as ImageStyleOption })
                }
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0A0D16] border border-slate-200 dark:border-white/[0.1] text-sm text-slate-900 dark:text-slate-100"
              >
                {ALL_IMAGE_STYLES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.id}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Default Aspect Ratio
              </label>
              <select
                value={generatorPrefs.aspectRatio}
                onChange={(e) =>
                  onUpdateGeneratorPrefs({
                    aspectRatio: e.target.value as AspectRatioOption,
                  })
                }
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0A0D16] border border-slate-200 dark:border-white/[0.1] text-sm text-slate-900 dark:text-slate-100"
              >
                {(['1:1', '16:9', '9:16', '4:3', '3:2'] as AspectRatioOption[]).map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Default Resolution
              </label>
              <select
                value={generatorPrefs.resolution}
                onChange={(e) =>
                  onUpdateGeneratorPrefs({
                    resolution: e.target.value as ResolutionOption,
                  })
                }
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0A0D16] border border-slate-200 dark:border-white/[0.1] text-sm text-slate-900 dark:text-slate-100"
              >
                {(['1K', '2K', '4K'] as ResolutionOption[]).map((res) => (
                  <option key={res} value={res}>
                    {res}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <label className="flex items-center justify-between gap-4 pt-2 cursor-pointer">
            <div>
              <div className="text-sm text-slate-900 dark:text-slate-200 font-medium">
                Auto-save generated images to Gallery
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Persist every generated artwork automatically in local IndexedDB storage.
              </div>
            </div>
            <input
              type="checkbox"
              checked={generatorPrefs.autoSave}
              onChange={(e) => onUpdateGeneratorPrefs({ autoSave: e.target.checked })}
              className="w-4 h-4 accent-indigo-500 cursor-pointer"
            />
          </label>
        </section>

        {/* Local Vision Model Profile */}
        <section className="rounded-2xl bg-white dark:bg-[#0F1320] border border-slate-200 dark:border-white/[0.08] p-5 space-y-4 shadow-sm">
          <div className="flex items-center gap-2.5">
            <Cpu className="w-4 h-4 text-indigo-500" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Local Computer Vision Model (Image-to-Prompt)
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(
              [
                {
                  id: 'florence-2-base',
                  title: 'Florence-2 Base (Recommended)',
                  desc: 'Multi-task vision-language ONNX model running dense captioning, object detection, and OCR locally.',
                },
                {
                  id: 'vit-gpt2-clip',
                  title: 'ViT-GPT2 + CLIP (Fastest)',
                  desc: 'Lightweight vision encoder + CLIP zero-shot classifier for rapid CPU/WASM inference.',
                },
              ] as Array<{ id: ModelProfile; title: string; desc: string }>
            ).map((opt) => {
              const selected = settings.modelProfile === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateSettings({ ...settings, modelProfile: opt.id })}
                  className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                    selected
                      ? 'bg-indigo-600/10 dark:bg-indigo-500/15 border-indigo-500/50 text-slate-900 dark:text-white'
                      : 'bg-slate-50 dark:bg-[#0A0D16] border-slate-200 dark:border-white/[0.07] text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <div className="text-sm font-semibold">{opt.title}</div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {opt.desc}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Inference Speed
              </label>
              <div className="flex gap-2">
                {(
                  [
                    { id: 'fast', label: 'Fast' },
                    { id: 'deep', label: 'Deep' },
                  ] as Array<{ id: AnalysisSpeed; label: string }>
                ).map((spd) => (
                  <button
                    key={spd.id}
                    type="button"
                    onClick={() => onUpdateSettings({ ...settings, analysisSpeed: spd.id })}
                    className={`flex-1 py-2 rounded-lg text-xs font-medium cursor-pointer ${
                      settings.analysisSpeed === spd.id
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 dark:bg-white/[0.05] text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {spd.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Execution Backend
              </label>
              <div className="flex gap-2">
                {(
                  [
                    { id: 'auto', label: 'Auto' },
                    { id: 'webgpu', label: 'WebGPU' },
                    { id: 'wasm', label: 'WASM' },
                  ] as Array<{ id: PreferredDevice; label: string }>
                ).map((dev) => (
                  <button
                    key={dev.id}
                    type="button"
                    onClick={() => onUpdateSettings({ ...settings, preferredDevice: dev.id })}
                    className={`flex-1 py-2 rounded-lg text-xs font-medium cursor-pointer ${
                      settings.preferredDevice === dev.id
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 dark:bg-white/[0.05] text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {dev.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-2 pt-1">
            <label htmlFor="default-format" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Default Image-to-Prompt Format
            </label>
            <select
              id="default-format"
              value={settings.defaultFormatMode}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  defaultFormatMode: e.target.value as PromptFormatMode,
                })
              }
              className="w-full sm:w-72 px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0A0D16] border border-slate-200 dark:border-white/[0.1] text-sm text-slate-900 dark:text-slate-100"
            >
              {PROMPT_FORMAT_OPTIONS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-white/[0.07] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {isPreloadingModel ? (
                <span className="text-indigo-500 flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>
                    {preloadStage || 'Downloading model weights...'}
                    {typeof preloadProgress === 'number' ? ` (${preloadProgress}%)` : ''}
                  </span>
                </span>
              ) : isModelReady && activeModelInfo ? (
                <span className="text-emerald-600 dark:text-emerald-300">
                  Loaded: {activeModelInfo.modelId} ({activeModelInfo.backend.toUpperCase()})
                </span>
              ) : (
                <span>Models cache directly in your browser for offline local analysis.</span>
              )}
              {preloadError && <p className="mt-1 text-rose-500">{preloadError}</p>}
            </div>

            <button
              type="button"
              disabled={isPreloadingModel}
              onClick={onPreloadModel}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-100 dark:bg-white/[0.07] hover:bg-slate-200 dark:hover:bg-white/[0.12] text-slate-800 dark:text-white text-xs font-medium cursor-pointer whitespace-nowrap"
            >
              <DownloadCloud className="w-4 h-4 text-indigo-500" />
              <span>{isModelReady ? 'Verify Model Ready' : 'Download & Cache Model'}</span>
            </button>
          </div>
        </section>

        {/* Local Storage, Export JSON & Clear Data */}
        <section className="rounded-2xl bg-white dark:bg-[#0F1320] border border-slate-200 dark:border-white/[0.08] p-5 space-y-4 shadow-sm">
          <div className="flex items-center gap-2.5">
            <Database className="w-4 h-4 text-indigo-500" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Local Browser Storage &amp; Data Export
            </h2>
          </div>

          <div className="flex items-center justify-between text-sm bg-slate-50 dark:bg-[#0A0D16] rounded-lg px-4 py-3 border border-slate-200 dark:border-white/[0.06]">
            <span className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
              <HardDrive className="w-4 h-4 text-slate-400" />
              <span>Estimated Origin Storage Used</span>
            </span>
            <span className="font-mono tabular-nums text-slate-900 dark:text-slate-200">
              {formatBytes(storageInfo.usedBytes)}
              {storageInfo.quotaBytes > 0 ? ` / ${formatBytes(storageInfo.quotaBytes)}` : ''}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={onExportLocalJson}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Local Data (JSON)</span>
            </button>

            <button
              type="button"
              onClick={handleClearCache}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-100 dark:bg-white/[0.06] hover:bg-slate-200 dark:hover:bg-white/[0.12] text-slate-800 dark:text-slate-200 text-xs font-medium cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear Cached Model Weights</span>
            </button>

            {!confirmClearData ? (
              <button
                type="button"
                onClick={() => setConfirmClearData(true)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-600 dark:text-rose-200 text-xs font-medium cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear All Local Data</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-xs text-rose-500">Delete all generated images, projects &amp; prompts?</span>
                <button
                  type="button"
                  onClick={handleConfirmClearAll}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium cursor-pointer"
                >
                  Confirm Delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearData(false)}
                  className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-white/[0.06] text-slate-700 dark:text-slate-300 text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
