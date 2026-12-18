import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUp,
  ImagePlus,
  Loader2,
  RefreshCw,
  X,
} from 'lucide-react';
import { formatBytes } from '../lib/imageUpload';
import { PROMPT_FORMAT_OPTIONS } from '../lib/promptEngine';
import type {
  ChatImageResult,
  ChatMessage,
  ChatSession,
  GeneratedPromptVariant,
  PromptFormatMode,
  SavedPromptItem,
  StagedImage,
} from '../types/app';
import { PromptResultCard } from './PromptResultCard';

interface ChatWorkspaceProps {
  chat: ChatSession;
  stagedImages: StagedImage[];
  uploadProgress: number | null;
  uploadError: string | null;
  selectedFormat: PromptFormatMode;
  isAnalyzing: boolean;
  savedPrompts: SavedPromptItem[];
  onFilesSelected: (files: FileList | File[]) => void;
  onReplaceImage: (imageId: string, file: File) => void;
  onRemoveImage: (imageId: string) => void;
  onSelectFormat: (mode: PromptFormatMode) => void;
  onSend: () => void;
  onClearError: () => void;
  onSwitchFormat: (messageId: string, imageId: string, mode: PromptFormatMode) => void;
  onSelectVariant: (messageId: string, imageId: string, variantId: string) => void;
  onSaveEdit: (messageId: string, imageId: string, variantId: string, newText: string) => void;
  onGenerateVariations: (messageId: string, imageId: string) => void;
  onImprovePrompt: (messageId: string, imageId: string, variantId: string) => void;
  onRegenerate: (messageId: string, imageId: string) => void;
  onRetryMessage: (message: ChatMessage) => void;
  onSwitchToFastModelAndRetry: (message: ChatMessage) => void;
  onToggleFavorite: (
    chatId: string,
    messageId: string,
    result: ChatImageResult,
    variant: GeneratedPromptVariant
  ) => void;
  onToggleLibrary: (
    chatId: string,
    messageId: string,
    result: ChatImageResult,
    variant: GeneratedPromptVariant
  ) => void;
  onUseInGenerator?: (promptText: string) => void;
}

export const ChatWorkspace: React.FC<ChatWorkspaceProps> = ({
  chat,
  stagedImages,
  uploadProgress,
  uploadError,
  selectedFormat,
  isAnalyzing,
  savedPrompts,
  onFilesSelected,
  onReplaceImage,
  onRemoveImage,
  onSelectFormat,
  onSend,
  onClearError,
  onSwitchFormat,
  onSelectVariant,
  onSaveEdit,
  onGenerateVariations,
  onImprovePrompt,
  onRegenerate,
  onRetryMessage,
  onSwitchToFastModelAndRetry,
  onToggleFavorite,
  onToggleLibrary,
  onUseInGenerator,
}) => {
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const [replacingId, setReplacingId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [activeImageTabByMsg, setActiveImageTabByMsg] = useState<Record<string, string>>({});

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chat.messages.length, chat.messages[chat.messages.length - 1]?.status]);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onFilesSelected(e.dataTransfer.files);
    }
  };

  return (
    <div
      className="flex-1 flex flex-col min-h-0 relative"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
    >
      {/* Drag overlay */}
      {isDragging && (
        <div className="absolute inset-0 z-30 bg-indigo-950/75 backdrop-blur-sm border-2 border-dashed border-indigo-400 flex items-center justify-center pointer-events-none">
          <div className="px-6 py-4 rounded-2xl bg-[#0D111D] border border-indigo-400/40 text-center">
            <p className="font-display text-lg font-semibold text-white">Drop images to stage in chat</p>
            <p className="text-xs text-indigo-200 mt-1">JPG, JPEG, PNG, or WEBP</p>
          </div>
        </div>
      )}

      {/* Messages Feed */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6">
        <div className="max-w-4xl mx-auto space-y-6">
          {chat.messages.map((msg) => {
            if (msg.role === 'user') {
              return (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-2xl w-full sm:w-auto rounded-2xl bg-[#13192B] border border-indigo-500/20 p-4 space-y-3">
                    {msg.uploadedImages && msg.uploadedImages.length > 0 && (
                      <div
                        className={`grid gap-2.5 ${
                          msg.uploadedImages.length === 1
                            ? 'grid-cols-1'
                            : msg.uploadedImages.length === 2
                            ? 'grid-cols-2'
                            : 'grid-cols-2 sm:grid-cols-3'
                        }`}
                      >
                        {msg.uploadedImages.map((img) => (
                          <button
                            key={img.id}
                            type="button"
                            onClick={() => setLightboxUrl(img.dataUrl)}
                            className="group relative rounded-xl overflow-hidden bg-black/40 border border-white/[0.08] text-left cursor-pointer"
                          >
                            <img
                              src={img.thumbnailDataUrl}
                              alt={img.name}
                              referrerPolicy="no-referrer"
                              className="w-full max-h-64 object-cover group-hover:scale-[1.02] transition-transform duration-200"
                            />
                            <div className="px-2.5 py-1.5 bg-black/60 text-[11px] text-slate-300 flex items-center justify-between gap-2">
                              <span className="truncate">{img.name}</span>
                              <span className="font-mono tabular-nums text-slate-400 shrink-0">
                                {img.width}×{img.height}
                              </span>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                    {msg.userNote && (
                      <p className="text-sm text-slate-200">{msg.userNote}</p>
                    )}
                  </div>
                </div>
              );
            }

            // Assistant message
            if (msg.status === 'analyzing' && (!msg.results || msg.results.length === 0)) {
              return (
                <div key={msg.id} className="flex justify-start">
                  <div className="w-full rounded-xl bg-[#0E1322] border border-white/[0.09] p-5 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 text-sm font-medium text-indigo-200">
                        <Loader2 className="w-4 h-4 animate-spin text-indigo-400 shrink-0" />
                        <span>{msg.progressStage || 'Analyzing image locally...'}</span>
                      </div>
                      {typeof msg.progressPercent === 'number' && (
                        <span className="text-xs font-mono tabular-nums text-slate-400">
                          {msg.progressPercent}%
                        </span>
                      )}
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-white/[0.06] overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-all duration-200"
                        style={{ width: `${Math.max(8, msg.progressPercent || 15)}%` }}
                      />
                    </div>
                    <p className="text-xs text-slate-500">
                      Running on-device ONNX neural inference in a Web Worker. First run downloads and caches model weights locally.
                    </p>
                  </div>
                </div>
              );
            }

            if (msg.status === 'error') {
              return (
                <div key={msg.id} className="flex justify-start">
                  <div className="w-full rounded-xl bg-rose-950/20 border border-rose-500/30 p-5 space-y-3">
                    <div className="flex items-start gap-3">
                      <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <h3 className="text-sm font-semibold text-rose-200">
                          Local Vision Analysis Failed
                        </h3>
                        <p className="text-xs text-rose-200/80 leading-relaxed">
                          {msg.errorMessage}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onRetryMessage(msg)}
                        className="px-3.5 py-2 rounded-lg bg-rose-600/80 hover:bg-rose-600 text-white text-xs font-medium transition-colors cursor-pointer"
                      >
                        Retry Analysis
                      </button>
                      <button
                        type="button"
                        onClick={() => onSwitchToFastModelAndRetry(msg)}
                        className="px-3.5 py-2 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] text-slate-200 text-xs font-medium transition-colors cursor-pointer"
                      >
                        Switch to Lightweight ViT-GPT2 + CLIP & Retry
                      </button>
                    </div>
                  </div>
                </div>
              );
            }

            const results = msg.results || [];
            if (results.length === 0) return null;

            const selectedImageId =
              activeImageTabByMsg[msg.id] && results.some((r) => r.imageId === activeImageTabByMsg[msg.id])
                ? activeImageTabByMsg[msg.id]
                : results[0].imageId;

            const activeResult = results.find((r) => r.imageId === selectedImageId) || results[0];
            const activeVariant =
              activeResult.variants.find((v) => v.id === activeResult.activeVariantId) ||
              activeResult.variants[0];

            const savedItem = savedPrompts.find(
              (p) =>
                p.chatId === chat.id &&
                p.messageId === msg.id &&
                p.imageId === activeResult.imageId
            );

            return (
              <div key={msg.id} className="space-y-3">
                {msg.status === 'analyzing' && (
                  <div className="px-3.5 py-2 rounded-xl bg-indigo-500/10 border border-indigo-500/25 flex items-center justify-between gap-3 text-xs text-indigo-200">
                    <span className="flex items-center gap-2 min-w-0">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-400 shrink-0" />
                      <span className="truncate">
                        Instant prompt ready · {msg.progressStage || 'Refining semantic scene details locally...'}
                      </span>
                    </span>
                    {typeof msg.progressPercent === 'number' && (
                      <span className="font-mono tabular-nums text-indigo-300 shrink-0">
                        {msg.progressPercent}%
                      </span>
                    )}
                  </div>
                )}
                {results.length > 1 && (
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    <span className="text-xs text-slate-400 shrink-0">
                      Analyzed Images ({results.length}):
                    </span>
                    {results.map((r, idx) => (
                      <button
                        key={r.imageId}
                        type="button"
                        onClick={() =>
                          setActiveImageTabByMsg((prev) => ({ ...prev, [msg.id]: r.imageId }))
                        }
                        className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          r.imageId === activeResult.imageId
                            ? 'bg-indigo-600/25 text-indigo-200 border border-indigo-400/35'
                            : 'bg-white/[0.04] text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <img
                          src={r.thumbnailDataUrl}
                          alt=""
                          className="w-4 h-4 rounded object-cover"
                        />
                        <span className="truncate max-w-[140px]">
                          {idx + 1}. {r.imageName}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                <PromptResultCard
                  result={activeResult}
                  isFavorite={Boolean(savedItem?.isFavorite)}
                  isSavedInLibrary={Boolean(savedItem?.inLibrary)}
                  onSwitchFormat={(imgId, mode) => onSwitchFormat(msg.id, imgId, mode)}
                  onSelectVariant={(imgId, varId) => onSelectVariant(msg.id, imgId, varId)}
                  onSaveEdit={(imgId, varId, text) => onSaveEdit(msg.id, imgId, varId, text)}
                  onGenerateVariations={(imgId) => onGenerateVariations(msg.id, imgId)}
                  onImprovePrompt={(imgId, varId) => onImprovePrompt(msg.id, imgId, varId)}
                  onRegenerate={(imgId) => onRegenerate(msg.id, imgId)}
                  onToggleFavorite={(res, variant) =>
                    onToggleFavorite(chat.id, msg.id, res, variant)
                  }
                  onToggleLibrary={(res, variant) =>
                    onToggleLibrary(chat.id, msg.id, res, variant)
                  }
                  onUseInGenerator={onUseInGenerator}
                />
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>
      </div>

      {/* Bottom Pinned Composer */}
      <div className="border-t border-white/[0.08] bg-[#0A0D16]/90 backdrop-blur-xl px-4 sm:px-8 py-4">
        <div className="max-w-4xl mx-auto">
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

          <div className="rounded-xl bg-[#101524] border border-white/[0.1] overflow-hidden">
            {uploadError && (
              <div className="px-4 py-2.5 bg-rose-500/10 border-b border-rose-500/25 flex items-center justify-between gap-2 text-xs text-rose-200">
                <span className="flex items-center gap-2">
                  <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                  {uploadError}
                </span>
                <button
                  type="button"
                  onClick={onClearError}
                  className="text-rose-300 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {stagedImages.length > 0 && (
              <div className="p-3 border-b border-white/[0.07] flex items-center gap-3 overflow-x-auto">
                {stagedImages.map((img) => (
                  <div
                    key={img.id}
                    className="relative flex items-center gap-2.5 pr-2 rounded-lg bg-[#090C15] border border-white/[0.08] shrink-0"
                  >
                    <img
                      src={img.thumbnailDataUrl}
                      alt={img.name}
                      className="w-12 h-12 rounded-l-lg object-cover"
                    />
                    <div className="text-xs max-w-[140px]">
                      <div className="text-slate-200 font-medium truncate">{img.name}</div>
                      <div className="text-slate-500 font-mono tabular-nums">
                        {formatBytes(img.sizeBytes)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setReplacingId(img.id);
                        replaceInputRef.current?.click();
                      }}
                      title="Replace image"
                      className="p-1 text-slate-400 hover:text-white cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveImage(img.id)}
                      title="Remove image"
                      className="p-1 text-slate-400 hover:text-rose-400 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {uploadProgress !== null && uploadProgress < 100 && (
              <div className="h-1 w-full bg-white/[0.05]">
                <div
                  className="h-full bg-indigo-500 transition-all"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            )}

            <div className="px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 overflow-x-auto">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.11] text-slate-200 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ImagePlus className="w-4 h-4 text-indigo-300" />
                  <span>{stagedImages.length > 0 ? 'Add Images' : 'Upload Image'}</span>
                </button>

                <div className="flex items-center gap-1 overflow-x-auto">
                  {PROMPT_FORMAT_OPTIONS.slice(0, 6).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSelectFormat(opt.id)}
                      className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        selectedFormat === opt.id
                          ? 'bg-indigo-500/20 text-indigo-200'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {opt.shortLabel}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                disabled={stagedImages.length === 0 || isAnalyzing}
                onClick={onSend}
                className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium transition-all whitespace-nowrap shrink-0 ${
                  stagedImages.length > 0 && !isAnalyzing
                    ? 'bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white cursor-pointer'
                    : 'bg-white/[0.06] text-slate-500 cursor-not-allowed'
                }`}
              >
                {isAnalyzing ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Analyzing</span>
                  </>
                ) : (
                  <>
                    <span>Send</span>
                    <ArrowUp className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Image Lightbox */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            aria-label="Close image preview"
            className="absolute top-4 right-4 p-2 rounded-lg bg-white/10 text-white hover:bg-white/20 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxUrl}
            alt="Full preview"
            className="max-w-full max-h-[88vh] rounded-xl border border-white/15 object-contain"
          />
        </div>
      )}
    </div>
  );
};
