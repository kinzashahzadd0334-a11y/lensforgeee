import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUp,
  Cpu,
  ImagePlus,
  RefreshCw,
  UploadCloud,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { formatBytes } from '../lib/imageUpload';
import { PROMPT_FORMAT_OPTIONS } from '../lib/promptEngine';
import type {
  ModelProfile,
  PromptFormatMode,
  StagedImage,
} from '../types/app';

interface WelcomeUploadViewProps {
  stagedImages: StagedImage[];
  uploadProgress: number | null;
  uploadError: string | null;
  selectedFormat: PromptFormatMode;
  modelProfile: ModelProfile;
  isModelReady: boolean;
  isPreloadingModel: boolean;
  preloadStage: string | null;
  preloadProgress: number | null;
  onFilesSelected: (files: FileList | File[]) => void;
  onReplaceImage: (imageId: string, file: File) => void;
  onRemoveImage: (imageId: string) => void;
  onSelectFormat: (mode: PromptFormatMode) => void;
  onSend: () => void;
  onPreloadModel: () => void;
  onClearError: () => void;
}

export const WelcomeUploadView: React.FC<WelcomeUploadViewProps> = ({
  stagedImages,
  uploadProgress,
  uploadError,
  selectedFormat,
  modelProfile,
  isModelReady,
  isPreloadingModel,
  preloadStage,
  preloadProgress,
  onFilesSelected,
  onReplaceImage,
  onRemoveImage,
  onSelectFormat,
  onSend,
  onPreloadModel,
  onClearError,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const [replacingId, setReplacingId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onFilesSelected(e.dataTransfer.files);
    }
  };

  const triggerReplace = (id: string) => {
    setReplacingId(id);
    replaceInputRef.current?.click();
  };

  const modelLabel =
    modelProfile === 'florence-2-base'
      ? 'Florence-2 Base (Dense Caption + Object Detection + OCR)'
      : 'ViT-GPT2 + CLIP (Lightweight Caption + Zero-Shot)';

  return (
    <div className="flex-1 flex flex-col items-center justify-center px-4 sm:px-8 py-10 max-w-4xl w-full mx-auto">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="w-full space-y-8"
      >
        {/* Hero Headline */}
        <div className="text-center space-y-3 max-w-2xl mx-auto">
          <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-semibold tracking-tight text-white leading-[1.15] text-balance">
            Turn any image into a structured master prompt
          </h1>
          <p className="text-sm sm:text-base text-slate-400 leading-relaxed">
            Drop an image below and press Send. Local ONNX computer vision analyzes subjects,
            lighting, colors, perspective, and style directly in your browser with zero external APIs.
          </p>
        </div>

        {/* Hidden file inputs */}
        <input
          ref={fileInputRef}
          type="file"
          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              onFilesSelected(e.target.files);
              e.target.value = '';
            }
          }}
        />
        <input
          ref={replaceInputRef}
          type="file"
          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            if (e.target.files && e.target.files[0] && replacingId) {
              onReplaceImage(replacingId, e.target.files[0]);
              setReplacingId(null);
              e.target.value = '';
            }
          }}
        />

        {/* Main Glassmorphic Upload & Send Composer */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`rounded-2xl bg-[#0E1322]/85 backdrop-blur-xl border transition-all duration-200 overflow-hidden shadow-2xl shadow-black/40 ${
            isDragging
              ? 'border-indigo-400 ring-2 ring-indigo-500/30 bg-[#12182C]/90'
              : 'border-white/[0.1]'
          }`}
        >
          {/* Upload Dropzone or Staged Image Preview Grid */}
          {stagedImages.length === 0 ? (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full px-6 py-12 sm:py-16 flex flex-col items-center justify-center text-center cursor-pointer group focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-500/20 to-violet-500/20 border border-indigo-400/25 flex items-center justify-center mb-4 group-hover:scale-105 transition-transform">
                <UploadCloud className="w-7 h-7 text-indigo-300" />
              </div>
              <p className="font-display text-base sm:text-lg font-medium text-white">
                {isDragging ? 'Drop images to stage for analysis' : 'Drag and drop images here, or browse files'}
              </p>
              <p className="mt-1.5 text-xs sm:text-sm text-slate-400">
                Supports JPG, JPEG, PNG, WEBP · Up to 25 MB per file · Multiple images supported
              </p>
            </button>
          ) : (
            <div className="p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-300 font-mono tabular-nums">
                  {stagedImages.length} {stagedImages.length === 1 ? 'image' : 'images'} ready for analysis
                </span>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-1.5 text-xs font-medium text-indigo-300 hover:text-indigo-200 transition-colors cursor-pointer"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>Add more images</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {stagedImages.map((img) => (
                  <div
                    key={img.id}
                    className="group relative rounded-xl overflow-hidden bg-[#090C15] border border-white/[0.08]"
                  >
                    <div className="aspect-[4/3] w-full overflow-hidden bg-slate-950">
                      <img
                        src={img.thumbnailDataUrl}
                        alt={img.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="text-slate-200 font-medium truncate">{img.name}</div>
                        <div className="text-slate-500 font-mono tabular-nums">
                          {img.width}×{img.height} · {formatBytes(img.sizeBytes)}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => triggerReplace(img.id)}
                          title="Replace image"
                          aria-label={`Replace ${img.name}`}
                          className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveImage(img.id)}
                          title="Remove image"
                          aria-label={`Remove ${img.name}`}
                          className="p-1.5 rounded-md text-slate-400 hover:text-rose-400 hover:bg-white/10 transition-colors cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Upload Progress Bar */}
          {uploadProgress !== null && uploadProgress < 100 && (
            <div className="px-6 pb-4">
              <div className="flex items-center justify-between text-xs text-slate-400 mb-1.5">
                <span>Reading & validating image...</span>
                <span className="font-mono tabular-nums">{uploadProgress}%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-white/[0.06] overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-all duration-150"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          {/* Validation Error Banner */}
          {uploadError && (
            <div className="mx-5 mb-4 px-4 py-3 rounded-lg bg-rose-500/10 border border-rose-500/30 flex items-start justify-between gap-3 text-xs text-rose-200">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{uploadError}</span>
              </div>
              <button
                type="button"
                onClick={onClearError}
                aria-label="Dismiss error"
                className="text-rose-300 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Format selector + Send CTA bar */}
          <div className="px-5 py-4 bg-[#0A0D18] border-t border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
              {PROMPT_FORMAT_OPTIONS.map((opt) => {
                const active = selectedFormat === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onSelectFormat(opt.id)}
                    title={opt.description}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-indigo-500/20 text-indigo-200 border border-indigo-400/35'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.05]'
                    }`}
                  >
                    {opt.shortLabel}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              disabled={stagedImages.length === 0}
              onClick={onSend}
              className={`flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium transition-all whitespace-nowrap shrink-0 ${
                stagedImages.length > 0
                  ? 'bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white shadow-lg shadow-indigo-950/60 cursor-pointer'
                  : 'bg-white/[0.06] text-slate-500 cursor-not-allowed'
              }`}
            >
              <span>Send</span>
              <ArrowUp className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Local Model Status & Preload Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#0C101B] border border-white/[0.07] text-xs">
          <div className="flex items-center gap-2.5 min-w-0 text-slate-300">
            <Cpu className="w-4 h-4 text-indigo-400 shrink-0" />
            <span className="truncate">{modelLabel}</span>
          </div>

          {isPreloadingModel ? (
            <div className="flex items-center gap-3 text-indigo-300 shrink-0">
              <span className="truncate max-w-[240px]">{preloadStage || 'Preparing local model...'}</span>
              {typeof preloadProgress === 'number' && (
                <span className="font-mono tabular-nums">{preloadProgress}%</span>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-3 shrink-0">
              <span className="text-slate-400">
                {isModelReady ? 'Model loaded in memory' : 'Downloads once & caches locally'}
              </span>
              {!isModelReady && (
                <button
                  type="button"
                  onClick={onPreloadModel}
                  className="px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 font-medium transition-colors cursor-pointer whitespace-nowrap"
                >
                  Preload Model
                </button>
              )}
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
};
