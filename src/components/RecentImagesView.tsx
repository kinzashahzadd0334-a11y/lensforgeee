import React from 'react';
import { Image as ImageIcon, Play, Trash2 } from 'lucide-react';
import { formatBytes } from '../lib/imageUpload';
import type { StoredImageRecord } from '../types/app';

interface RecentImagesViewProps {
  images: StoredImageRecord[];
  onAnalyzeImage: (image: StoredImageRecord) => void;
  onDeleteImage: (imageId: string) => void;
  onGoToUpload: () => void;
}

export const RecentImagesView: React.FC<RecentImagesViewProps> = ({
  images,
  onAnalyzeImage,
  onDeleteImage,
  onGoToUpload,
}) => {
  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/[0.08] pb-5">
          <div>
            <h1 className="font-display text-2xl font-semibold text-white">Recent Images</h1>
            <p className="mt-1 text-sm text-slate-400">
              Uploaded images stored privately in your browser&apos;s IndexedDB.
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-400">
            {images.length} stored {images.length === 1 ? 'image' : 'images'}
          </span>
        </div>

        {images.length === 0 ? (
          <div className="rounded-2xl bg-[#0E1322] border border-white/[0.08] p-12 text-center space-y-4">
            <div className="w-12 h-12 rounded-xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center mx-auto">
              <ImageIcon className="w-6 h-6 text-slate-400" />
            </div>
            <div className="space-y-1">
              <h2 className="font-display text-base font-medium text-white">
                No uploaded images stored yet
              </h2>
              <p className="text-sm text-slate-400 max-w-md mx-auto">
                Upload an image in the workspace to generate a prompt and keep its preview saved locally for quick re-analysis.
              </p>
            </div>
            <button
              type="button"
              onClick={onGoToUpload}
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium transition-colors cursor-pointer"
            >
              Upload First Image
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {images.map((img) => (
              <div
                key={img.id}
                className="rounded-xl bg-[#0F1320] border border-white/[0.08] overflow-hidden flex flex-col"
              >
                <div className="aspect-[4/3] bg-black/50 overflow-hidden">
                  <img
                    src={img.thumbnailDataUrl}
                    alt={img.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div className="space-y-1">
                    <div className="text-sm font-medium text-white truncate" title={img.name}>
                      {img.name}
                    </div>
                    <div className="text-xs text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono tabular-nums">
                      <span>
                        {img.width}×{img.height}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatBytes(img.sizeBytes)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{new Date(img.createdAt).toLocaleDateString()}</span>
                    </div>
                    {img.lastAnalyzedType && (
                      <div className="text-xs text-indigo-300 pt-0.5">
                        {img.lastAnalyzedType}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
                    <button
                      type="button"
                      onClick={() => onAnalyzeImage(img)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Analyze Again</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteImage(img.id)}
                      aria-label={`Delete ${img.name}`}
                      className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-white/[0.05] transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
