import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  Check,
  Copy,
  Download,
  ExternalLink,
  Heart,
  Search,
  Trash2,
} from 'lucide-react';
import { downloadTextFile } from '../lib/imageUpload';
import { PROMPT_FORMAT_OPTIONS, SPECIALIZED_TYPES } from '../lib/promptEngine';
import type { SavedPromptItem } from '../types/app';

interface LibraryViewProps {
  mode: 'generated-prompts' | 'favorites' | 'library';
  items: SavedPromptItem[];
  onToggleFavorite: (itemId: string) => void;
  onToggleLibrary: (itemId: string) => void;
  onDeleteItem: (itemId: string) => void;
  onOpenChat: (chatId: string) => void;
  onGoToUpload: () => void;
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  mode,
  items,
  onToggleFavorite,
  onToggleLibrary,
  onDeleteItem,
  onOpenChat,
  onGoToUpload,
}) => {
  const [query, setQuery] = useState('');
  const [selectedType, setSelectedType] = useState<string>('all');
  const [selectedFormat, setSelectedFormat] = useState<string>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const viewHeader =
    mode === 'favorites'
      ? {
          title: 'Favorites',
          subtitle: 'Prompts you marked as favorites across local sessions.',
        }
      : mode === 'library'
      ? {
          title: 'Prompt Library',
          subtitle: 'Curated master prompts saved locally to your personal prompt collection.',
        }
      : {
          title: 'Generated Prompts',
          subtitle: 'Complete local history of every generated prompt across all conversations.',
        };

  const baseItems = useMemo(() => {
    if (mode === 'favorites') return items.filter((i) => i.isFavorite);
    if (mode === 'library') return items.filter((i) => i.inLibrary);
    return items;
  }, [items, mode]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return baseItems.filter((item) => {
      if (selectedType !== 'all' && item.imageType !== selectedType) return false;
      if (selectedFormat !== 'all' && item.formatMode !== selectedFormat) return false;
      if (!q) return true;
      return (
        item.imageName.toLowerCase().includes(q) ||
        item.promptText.toLowerCase().includes(q) ||
        item.imageType.toLowerCase().includes(q)
      );
    });
  }, [baseItems, query, selectedType, selectedFormat]);

  const handleCopy = async (item: SavedPromptItem) => {
    try {
      await navigator.clipboard.writeText(item.promptText);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      setCopiedId(null);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/[0.08] pb-5">
          <div>
            <h1 className="font-display text-2xl font-semibold text-white">{viewHeader.title}</h1>
            <p className="mt-1 text-sm text-slate-400">{viewHeader.subtitle}</p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-400">
            {filteredItems.length} {filteredItems.length === 1 ? 'prompt' : 'prompts'}
          </span>
        </div>

        {/* Search & Filters */}
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search prompts, subjects, or filenames..."
              className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-[#0E1322] border border-white/[0.09] text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
            />
          </div>

          <select
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            aria-label="Filter by image category"
            className="px-3 py-2.5 rounded-lg bg-[#0E1322] border border-white/[0.09] text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
          >
            <option value="all">All Image Types</option>
            {SPECIALIZED_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select
            value={selectedFormat}
            onChange={(e) => setSelectedFormat(e.target.value)}
            aria-label="Filter by prompt format"
            className="px-3 py-2.5 rounded-lg bg-[#0E1322] border border-white/[0.09] text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
          >
            <option value="all">All Formats</option>
            {PROMPT_FORMAT_OPTIONS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
        </div>

        {filteredItems.length === 0 ? (
          <div className="rounded-2xl bg-[#0E1322] border border-white/[0.08] p-12 text-center space-y-4">
            <div className="space-y-1">
              <h2 className="font-display text-base font-medium text-white">
                {baseItems.length === 0 ? `No items in ${viewHeader.title}` : 'No matching prompts found'}
              </h2>
              <p className="text-sm text-slate-400 max-w-md mx-auto">
                {baseItems.length === 0
                  ? 'Generate a prompt from any image and save or favorite it to keep it organized here.'
                  : 'Try clearing your search query or adjusting the category and format filters.'}
              </p>
            </div>
            {baseItems.length === 0 && (
              <button
                type="button"
                onClick={onGoToUpload}
                className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium transition-colors cursor-pointer"
              >
                Analyze an Image
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {filteredItems.map((item) => (
              <div
                key={item.id}
                className="rounded-xl bg-[#0F1320] border border-white/[0.08] p-5 flex flex-col sm:flex-row gap-4"
              >
                <div className="w-full sm:w-32 h-32 rounded-lg overflow-hidden bg-black/50 border border-white/[0.07] shrink-0">
                  <img
                    src={item.imageThumbnailUrl}
                    alt={item.imageName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="flex-1 min-w-0 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-sm font-semibold text-white truncate">
                        {item.imageName}
                      </div>
                      <div className="text-xs text-slate-400 flex items-center gap-2">
                        <span className="text-indigo-300">{item.imageType}</span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{item.formatMode}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {new Date(item.updatedAt).toLocaleDateString()}
                        </span>
                      </div>
                    </div>

                    <p className="mt-2 text-xs sm:text-sm text-slate-300 leading-relaxed line-clamp-4 whitespace-pre-line">
                      {item.promptText}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopy(item)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium transition-colors cursor-pointer"
                      >
                        {copiedId === item.id ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedId === item.id ? 'Copied' : 'Copy'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          downloadTextFile(
                            `${item.imageName.replace(/\.[^.]+$/, '')}-${item.formatMode}.txt`,
                            item.promptText
                          )
                        }
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-slate-200 text-xs font-medium transition-colors cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>TXT</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenChat(item.chatId)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-slate-200 text-xs font-medium transition-colors cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Open Chat</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onToggleFavorite(item.id)}
                        aria-label="Toggle favorite"
                        className={`p-2 rounded-lg transition-colors cursor-pointer ${
                          item.isFavorite
                            ? 'text-rose-400 bg-rose-500/15'
                            : 'text-slate-400 hover:text-white hover:bg-white/[0.06]'
                        }`}
                      >
                        <Heart className={`w-4 h-4 ${item.isFavorite ? 'fill-rose-400' : ''}`} />
                      </button>

                      <button
                        type="button"
                        onClick={() => onToggleLibrary(item.id)}
                        aria-label="Toggle library bookmark"
                        className={`p-2 rounded-lg transition-colors cursor-pointer ${
                          item.inLibrary
                            ? 'text-indigo-300 bg-indigo-500/15'
                            : 'text-slate-400 hover:text-white hover:bg-white/[0.06]'
                        }`}
                      >
                        <Bookmark className={`w-4 h-4 ${item.inLibrary ? 'fill-indigo-400' : ''}`} />
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteItem(item.id)}
                        aria-label={`Delete prompt ${item.imageName}`}
                        className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-white/[0.06] transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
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
