import React, { useState } from 'react';
import {
  Bookmark,
  Check,
  Copy,
  Download,
  Edit3,
  Heart,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { PROMPT_FORMAT_OPTIONS } from '../lib/promptEngine';
import { downloadTextFile } from '../lib/imageUpload';
import type {
  ChatImageResult,
  GeneratedPromptVariant,
  PromptFormatMode,
} from '../types/app';

interface PromptResultCardProps {
  result: ChatImageResult;
  isFavorite: boolean;
  isSavedInLibrary: boolean;
  onSwitchFormat: (imageId: string, mode: PromptFormatMode) => void;
  onSelectVariant: (imageId: string, variantId: string) => void;
  onSaveEdit: (imageId: string, variantId: string, newText: string) => void;
  onGenerateVariations: (imageId: string) => void;
  onImprovePrompt: (imageId: string, variantId: string) => void;
  onRegenerate: (imageId: string) => void;
  onToggleFavorite: (result: ChatImageResult, activeVariant: GeneratedPromptVariant) => void;
  onToggleLibrary: (result: ChatImageResult, activeVariant: GeneratedPromptVariant) => void;
  onUseInGenerator?: (promptText: string) => void;
}

export const PromptResultCard: React.FC<PromptResultCardProps> = ({
  result,
  isFavorite,
  isSavedInLibrary,
  onSwitchFormat,
  onSelectVariant,
  onSaveEdit,
  onGenerateVariations,
  onImprovePrompt,
  onRegenerate,
  onToggleFavorite,
  onToggleLibrary,
  onUseInGenerator,
}) => {
  const activeVariant =
    result.variants.find((v) => v.id === result.activeVariantId) || result.variants[0];

  const [copied, setCopied] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [draftText, setDraftText] = useState('');
  const [showVisionDetails, setShowVisionDetails] = useState(false);

  const displayedText = activeVariant.editedText ?? activeVariant.fullText;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(displayedText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback textarea copy
      const el = document.createElement('textarea');
      el.value = displayedText;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleDownload = () => {
    const baseName = result.imageName.replace(/\.[^.]+$/, '');
    const safeMode = activeVariant.formatMode;
    downloadTextFile(`${baseName}-${safeMode}-prompt.txt`, displayedText);
  };

  const handleStartEdit = () => {
    setDraftText(displayedText);
    setIsEditing(true);
  };

  const handleConfirmEdit = () => {
    onSaveEdit(result.imageId, activeVariant.id, draftText);
    setIsEditing(false);
  };

  const { analysis } = result;
  const { pixelMetrics } = analysis;

  return (
    <div className="rounded-xl bg-[#0F1320]/90 border border-white/[0.09] overflow-hidden">
      {/* Header summary strip */}
      <div className="px-5 py-4 border-b border-white/[0.07] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs text-indigo-300 font-medium">
            {analysis.imageType}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
            <span className="text-slate-200 font-medium truncate max-w-[240px]">
              {result.imageName}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {result.width}×{result.height}
            </span>
            <span aria-hidden="true">·</span>
            <span>{analysis.modelDisplayName}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums uppercase">{analysis.backend}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {(analysis.inferenceMs / 1000).toFixed(1)}s
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowVisionDetails((v) => !v)}
          className="self-start sm:self-auto flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:text-white bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>{showVisionDetails ? 'Hide Vision Signals' : 'Inspect Vision Signals'}</span>
        </button>
      </div>

      {/* Collapsible raw local model telemetry */}
      {showVisionDetails && (
        <div className="px-5 py-4 bg-[#0A0D16] border-b border-white/[0.07] space-y-4 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <div className="text-slate-400 font-medium mb-1">Local Model Caption</div>
              <p className="text-slate-200 leading-relaxed">
                {analysis.detailedCaption || analysis.caption}
              </p>
              <p className="mt-1.5 text-slate-500">{analysis.imageTypeRationale}</p>
            </div>

            <div className="space-y-3">
              <div>
                <div className="text-slate-400 font-medium mb-1.5">Extracted Color Palette</div>
                <div className="flex flex-wrap items-center gap-3">
                  {pixelMetrics.dominantColors.map((swatch) => (
                    <div key={swatch.hex} className="flex items-center gap-1.5">
                      <span
                        className="w-3.5 h-3.5 rounded-sm border border-white/20 shrink-0"
                        style={{ backgroundColor: swatch.hex }}
                      />
                      <span className="font-mono text-slate-300">{swatch.hex}</span>
                      <span className="text-slate-500 font-mono tabular-nums">
                        {swatch.percentage}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-400">
                <span>Lighting: <strong className="text-slate-200 font-medium">{pixelMetrics.lightingKey}</strong></span>
                <span aria-hidden="true">·</span>
                <span>Focus: <strong className="text-slate-200 font-medium">{pixelMetrics.dofProfile}</strong></span>
                <span aria-hidden="true">·</span>
                <span>Temp: <strong className="text-slate-200 font-medium">{pixelMetrics.colorTemperature}</strong></span>
              </div>

              {analysis.detectedObjects.length > 0 && (
                <div>
                  <div className="text-slate-400 font-medium mb-1">
                    Detected Objects ({analysis.detectedObjects.length})
                  </div>
                  <p className="text-slate-300 leading-relaxed">
                    {analysis.detectedObjects
                      .slice(0, 8)
                      .map((o) => `${o.label} (${o.regionLabel})`)
                      .join(' · ')}
                  </p>
                </div>
              )}

              {analysis.detectedText.length > 0 && (
                <div>
                  <div className="text-slate-400 font-medium mb-1">Visible OCR Text</div>
                  <p className="text-slate-300 font-mono">
                    {analysis.detectedText.join(' · ')}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Format Mode Switcher */}
      <div className="px-5 pt-4 pb-2 flex items-center gap-1.5 overflow-x-auto">
        {PROMPT_FORMAT_OPTIONS.map((opt) => {
          const active = activeVariant.formatMode === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onSwitchFormat(result.imageId, opt.id)}
              title={opt.description}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-white/[0.04] text-slate-400 hover:text-slate-100 hover:bg-white/[0.08]'
              }`}
            >
              {opt.shortLabel}
            </button>
          );
        })}
      </div>

      {/* Variation tabs (if user generated variations) */}
      {result.variants.length > 1 && (
        <div className="px-5 py-2 flex items-center gap-2 overflow-x-auto border-b border-white/[0.05]">
          <span className="text-xs text-slate-500 shrink-0">Variations:</span>
          {result.variants.map((variant) => {
            const isActive = variant.id === activeVariant.id;
            return (
              <button
                key={variant.id}
                type="button"
                onClick={() => onSelectVariant(result.imageId, variant.id)}
                className={`px-2.5 py-1 rounded-md text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-violet-500/20 text-violet-200 border border-violet-400/30'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.04]'
                }`}
              >
                {variant.variationLabel}
              </button>
            );
          })}
        </div>
      )}

      {/* Prompt Body */}
      <div className="p-5">
        {isEditing ? (
          <div className="space-y-3">
            <textarea
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              rows={14}
              aria-label="Edit generated prompt"
              className="w-full rounded-lg bg-[#090B12] border border-indigo-500/40 px-4 py-3 text-sm text-slate-100 leading-relaxed focus:outline-none focus:ring-2 focus:ring-indigo-500/40 font-sans resize-y"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="px-4 py-2 rounded-lg text-xs font-medium text-slate-300 hover:text-white bg-white/[0.05] hover:bg-white/[0.1] transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmEdit}
                className="px-4 py-2 rounded-lg text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-500 transition-colors cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </div>
        ) : activeVariant.formatMode === 'master' && !activeVariant.editedText && !activeVariant.isImproved ? (
          <div className="space-y-5 text-sm leading-relaxed">
            <section>
              <h4 className="font-display text-xs font-semibold tracking-wider text-indigo-300 uppercase mb-1.5">
                Image Overview
              </h4>
              <div className="text-slate-200 whitespace-pre-line">{activeVariant.sections.imageOverview}</div>
            </section>

            <div className="border-t border-white/[0.06]" />

            <section>
              <h4 className="font-display text-xs font-semibold tracking-wider text-indigo-300 uppercase mb-1.5">
                Visual Details
              </h4>
              <div className="text-slate-200 whitespace-pre-line">{activeVariant.sections.visualDetails}</div>
            </section>

            <div className="border-t border-white/[0.06]" />

            <section>
              <h4 className="font-display text-xs font-semibold tracking-wider text-indigo-300 uppercase mb-1.5">
                Camera & Perspective
              </h4>
              <div className="text-slate-200 whitespace-pre-line">{activeVariant.sections.cameraAndPerspective}</div>
            </section>

            <div className="border-t border-white/[0.06]" />

            <section>
              <h4 className="font-display text-xs font-semibold tracking-wider text-indigo-300 uppercase mb-1.5">
                Style & Quality
              </h4>
              <div className="text-slate-200 whitespace-pre-line">{activeVariant.sections.styleAndQuality}</div>
            </section>

            <div className="border-t border-white/[0.06]" />

            <section>
              <h4 className="font-display text-xs font-semibold tracking-wider text-indigo-300 uppercase mb-1.5">
                Generation Instructions
              </h4>
              <div className="text-slate-200 whitespace-pre-line">
                {activeVariant.sections.generationInstructions}
              </div>
            </section>
          </div>
        ) : (
          <div className="text-sm text-slate-200 leading-relaxed whitespace-pre-line">
            {displayedText}
          </div>
        )}
      </div>

      {/* Action Toolbar */}
      <div className="px-5 py-3.5 bg-[#0B0E17] border-t border-white/[0.07] flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'Copy Prompt'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownload}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-white/[0.05] hover:bg-white/[0.1] text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download TXT</span>
          </button>

          <button
            type="button"
            onClick={handleStartEdit}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-white/[0.05] hover:bg-white/[0.1] text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>Edit</span>
          </button>

          <button
            type="button"
            onClick={() => onToggleLibrary(result, activeVariant)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              isSavedInLibrary
                ? 'bg-indigo-500/20 text-indigo-200 border border-indigo-400/30'
                : 'bg-white/[0.05] hover:bg-white/[0.1] text-slate-200'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" />
            <span>{isSavedInLibrary ? 'Saved to Library' : 'Save to Library'}</span>
          </button>

          <button
            type="button"
            onClick={() => onToggleFavorite(result, activeVariant)}
            aria-label={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              isFavorite
                ? 'bg-rose-500/20 text-rose-200 border border-rose-400/30'
                : 'bg-white/[0.05] hover:bg-white/[0.1] text-slate-200'
            }`}
          >
            <Heart className={`w-3.5 h-3.5 ${isFavorite ? 'fill-rose-400 text-rose-400' : ''}`} />
            <span>{isFavorite ? 'Favorited' : 'Favorite'}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onGenerateVariations(result.imageId)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-white/[0.05] hover:bg-white/[0.1] text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>Variations (3)</span>
          </button>

          <button
            type="button"
            onClick={() => onImprovePrompt(result.imageId, activeVariant.id)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-white/[0.05] hover:bg-white/[0.1] text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Wand2 className="w-3.5 h-3.5" />
            <span>Improve</span>
          </button>

          <button
            type="button"
            onClick={() => onRegenerate(result.imageId)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-white/[0.05] hover:bg-white/[0.1] text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Regenerate</span>
          </button>

          {onUseInGenerator && (
            <button
              type="button"
              onClick={() => onUseInGenerator(displayedText)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-violet-600/25 hover:bg-violet-600/40 border border-violet-400/30 text-violet-200 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Generate Image</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
