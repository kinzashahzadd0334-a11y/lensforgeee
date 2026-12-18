import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FolderPlus,
  Heart,
  Image as ImageIcon,
  Maximize2,
  Paintbrush,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { imageDownloadManager } from '../services/ImageDownloadManager';
import type { CreativeProject, GeneratedImageItem } from '../types/generator';

type GalleryFilterChip =
  | 'Recent'
  | 'Favorites'
  | 'Photorealistic'
  | '3D'
  | 'Anime'
  | 'Product Photography'
  | 'Landscape'
  | 'Portrait';

const FILTER_CHIPS: GalleryFilterChip[] = [
  'Recent',
  'Favorites',
  'Photorealistic',
  '3D',
  'Anime',
  'Product Photography',
  'Landscape',
  'Portrait',
];

interface GalleryViewProps {
  items: GeneratedImageItem[];
  projects: CreativeProject[];
  favoritesOnly?: boolean;
  onToggleFavorite: (item: GeneratedImageItem) => Promise<void>;
  onDeleteItem: (id: string) => Promise<void>;
  onAssignProject: (item: GeneratedImageItem, projectId: string) => Promise<void>;
  onRegenerate: (item: GeneratedImageItem) => void;
  onCreateVariations: (item: GeneratedImageItem) => void;
  onOpenInEditor: (dataUrl: string, title?: string) => void;
  onGoToGenerator: () => void;
}

export const GalleryView: React.FC<GalleryViewProps> = ({
  items,
  projects,
  favoritesOnly = false,
  onToggleFavorite,
  onDeleteItem,
  onAssignProject,
  onRegenerate,
  onCreateVariations,
  onOpenInEditor,
  onGoToGenerator,
}) => {
  const [activeFilter, setActiveFilter] = useState<GalleryFilterChip>(
    favoritesOnly ? 'Favorites' : 'Recent'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | '7d' | '30d'>('all');
  const [lightboxItem, setLightboxItem] = useState<GeneratedImageItem | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filteredItems = useMemo(() => {
    const now = Date.now();
    const effectiveFilter = favoritesOnly ? 'Favorites' : activeFilter;
    const q = searchQuery.trim().toLowerCase();

    return items.filter((item) => {
      if (effectiveFilter === 'Favorites' && !item.isFavorite) return false;
      if (effectiveFilter === 'Photorealistic' && item.style !== 'Photorealistic') return false;
      if (effectiveFilter === '3D' && item.style !== '3D Render') return false;
      if (effectiveFilter === 'Anime' && item.style !== 'Anime') return false;
      if (effectiveFilter === 'Product Photography' && item.style !== 'Product Photography') {
        return false;
      }
      if (
        effectiveFilter === 'Landscape' &&
        item.aspectRatio !== '16:9' &&
        item.aspectRatio !== '4:3' &&
        item.aspectRatio !== '3:2'
      ) {
        return false;
      }
      if (effectiveFilter === 'Portrait' && item.aspectRatio !== '9:16') return false;

      if (dateFilter === 'today' && now - item.createdAt > 86_400_000) return false;
      if (dateFilter === '7d' && now - item.createdAt > 7 * 86_400_000) return false;
      if (dateFilter === '30d' && now - item.createdAt > 30 * 86_400_000) return false;

      if (!q) return true;
      return (
        item.prompt.toLowerCase().includes(q) ||
        item.style.toLowerCase().includes(q) ||
        item.model.toLowerCase().includes(q)
      );
    });
  }, [items, favoritesOnly, activeFilter, searchQuery, dateFilter]);

  const handleCopyPrompt = async (item: GeneratedImageItem) => {
    await imageDownloadManager.copyPrompt(item.prompt);
    setCopiedId(item.id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-white/[0.08] pb-5">
          <div>
            <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
              {favoritesOnly ? 'Favorite Creations' : 'Image Gallery'}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {favoritesOnly
                ? 'Your pinned AI-generated artworks ready for download, remixing, or editing.'
                : 'Browse all generated artwork in a responsive masonry grid with instant filters and actions.'}
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {filteredItems.length} {filteredItems.length === 1 ? 'image' : 'images'}
          </span>
        </div>

        {/* Search, Date & Category Filters */}
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search prompts, styles, or models..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white dark:bg-[#0E1322] border border-slate-200 dark:border-white/[0.09] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              />
            </div>

            <select
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value as any)}
              aria-label="Filter by date"
              className="px-3 py-2.5 rounded-xl bg-white dark:bg-[#0E1322] border border-slate-200 dark:border-white/[0.09] text-sm text-slate-800 dark:text-slate-200"
            >
              <option value="all">All Dates</option>
              <option value="today">Today</option>
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
            </select>
          </div>

          {!favoritesOnly && (
            <div className="flex flex-wrap gap-1.5">
              {FILTER_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setActiveFilter(chip)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    activeFilter === chip
                      ? 'bg-indigo-600 text-white'
                      : 'bg-white dark:bg-white/[0.05] border border-slate-200 dark:border-white/[0.08] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.1]'
                  }`}
                >
                  {chip === 'Recent' ? 'Recently Generated' : chip}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Masonry Grid */}
        {filteredItems.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-[#0E1322] border border-slate-200 dark:border-white/[0.08] p-12 text-center space-y-4">
            <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-white/[0.04] flex items-center justify-center mx-auto">
              <ImageIcon className="w-6 h-6 text-slate-400" />
            </div>
            <div className="space-y-1">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {items.length === 0
                  ? 'No generated images yet'
                  : 'No matching images found'}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                {items.length === 0
                  ? 'Head over to the AI Image Generator to create and save your first artwork.'
                  : 'Try clearing your search query or switching category filters.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onGoToGenerator}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>Open AI Image Generator</span>
            </button>
          </div>
        ) : (
          <div className="columns-1 sm:columns-2 lg:columns-3 xl:columns-4 gap-4 space-y-4 pb-8">
            {filteredItems.map((item) => (
              <div
                key={item.id}
                className="break-inside-avoid rounded-2xl overflow-hidden bg-white dark:bg-[#0F1320] border border-slate-200 dark:border-white/[0.08] shadow-sm group"
              >
                <div className="relative bg-slate-900 overflow-hidden">
                  <img
                    src={item.dataUrl}
                    alt={item.prompt}
                    referrerPolicy="no-referrer"
                    onClick={() => setLightboxItem(item)}
                    className="w-full h-auto block object-cover cursor-pointer group-hover:scale-[1.02] transition-transform duration-300"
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

                <div className="p-3.5 space-y-2.5">
                  <p className="text-xs text-slate-800 dark:text-slate-200 line-clamp-2 leading-relaxed">
                    {item.prompt}
                  </p>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between gap-2">
                    <span className="text-indigo-600 dark:text-indigo-300 font-medium truncate">
                      {item.style} · {item.aspectRatio}
                    </span>
                    <span className="font-mono">
                      {new Date(item.createdAt).toLocaleDateString()}
                    </span>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-white/[0.06]">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => imageDownloadManager.downloadImage(item)}
                        title="Download"
                        className="p-1.5 rounded-lg text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.08] cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopyPrompt(item)}
                        title="Copy prompt"
                        className="p-1.5 rounded-lg text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.08] cursor-pointer"
                      >
                        {copiedId === item.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onRegenerate(item)}
                        title="Regenerate"
                        className="p-1.5 rounded-lg text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.08] cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenInEditor(item.dataUrl, item.prompt.slice(0, 32))}
                        title="Open in Editor"
                        className="p-1.5 rounded-lg text-slate-500 dark:text-slate-300 hover:text-violet-500 hover:bg-slate-100 dark:hover:bg-white/[0.08] cursor-pointer"
                      >
                        <Paintbrush className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onToggleFavorite(item)}
                        aria-label="Toggle favorite"
                        className={`p-1.5 rounded-lg cursor-pointer ${
                          item.isFavorite
                            ? 'text-rose-500 bg-rose-500/15'
                            : 'text-slate-400 hover:text-rose-500'
                        }`}
                      >
                        <Heart className={`w-3.5 h-3.5 ${item.isFavorite ? 'fill-rose-500' : ''}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteItem(item.id)}
                        aria-label="Delete image"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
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
            aria-label="Close modal"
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
              <div>Created: {new Date(lightboxItem.createdAt).toLocaleString()}</div>
            </div>

            {projects.length > 0 && (
              <div className="space-y-1.5 border-t border-white/[0.08] pt-3">
                <label className="text-xs text-slate-400 flex items-center gap-1.5">
                  <FolderPlus className="w-3.5 h-3.5" />
                  <span>Assign to Project</span>
                </label>
                <select
                  value={lightboxItem.projectId || ''}
                  onChange={async (e) => {
                    await onAssignProject(lightboxItem, e.target.value);
                    setLightboxItem({ ...lightboxItem, projectId: e.target.value || undefined });
                  }}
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
                onClick={() => {
                  onCreateVariations(lightboxItem);
                  setLightboxItem(null);
                }}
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
                <span>Open Editor</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
