import React, { useMemo } from 'react';
import {
  ArrowRight,
  Bookmark,
  Compass,
  FolderKanban,
  Heart,
  Images,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { AI_TOOL_DEFINITIONS, CREATIVE_PRESETS } from '../data/presets';
import type { SavedPromptItem } from '../types/app';
import type {
  AIToolId,
  CreativePreset,
  CreativeProject,
  GeneratedImageItem,
  StudioPage,
} from '../types/generator';

interface DashboardViewProps {
  images: GeneratedImageItem[];
  projects: CreativeProject[];
  savedPrompts: SavedPromptItem[];
  onNavigate: (page: StudioPage) => void;
  onLaunchTool: (toolId: AIToolId) => void;
  onLaunchPreset: (preset: CreativePreset) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  images,
  projects,
  savedPrompts,
  onNavigate,
  onLaunchTool,
  onLaunchPreset,
}) => {
  const favoritesCount = useMemo(
    () => images.filter((i) => i.isFavorite).length,
    [images]
  );

  const styleBreakdown = useMemo(() => {
    const counts = new Map<string, number>();
    for (const img of images) {
      counts.set(img.style, (counts.get(img.style) || 0) + 1);
    }
    const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
    const total = Math.max(1, images.length);
    return sorted.slice(0, 5).map(([style, count]) => ({
      style,
      count,
      pct: Math.round((count / total) * 100),
    }));
  }, [images]);

  const recentCreations = images.slice(0, 6);

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-8">
      <div className="max-w-7xl mx-auto space-y-8 pb-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-white/[0.08] pb-5">
          <div>
            <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
              Creative Studio Dashboard
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Overview of your generated artworks, project folders, favorite prompts, and quick-launch tools.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('generator')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4" />
            <span>Open Generator</span>
          </button>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              label: 'Total Generated Images',
              value: images.length,
              icon: <Images className="w-5 h-5 text-indigo-500" />,
              page: 'gallery' as StudioPage,
            },
            {
              label: 'Favorite Artworks',
              value: favoritesCount,
              icon: <Heart className="w-5 h-5 text-rose-500" />,
              page: 'favorites' as StudioPage,
            },
            {
              label: 'Active Projects',
              value: projects.length,
              icon: <FolderKanban className="w-5 h-5 text-emerald-500" />,
              page: 'projects' as StudioPage,
            },
            {
              label: 'Analyzed Prompts',
              value: savedPrompts.length,
              icon: <Bookmark className="w-5 h-5 text-violet-500" />,
              page: 'prompt-library' as StudioPage,
            },
          ].map((stat) => (
            <button
              key={stat.label}
              type="button"
              onClick={() => onNavigate(stat.page)}
              className="text-left rounded-2xl p-5 bg-white dark:bg-[#0E1322] border border-slate-200 dark:border-white/[0.08] hover:border-indigo-400/50 transition-all cursor-pointer flex items-center justify-between gap-4 shadow-sm"
            >
              <div>
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {stat.label}
                </div>
                <div className="font-display text-3xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                  {stat.value}
                </div>
              </div>
              <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-white/[0.05] flex items-center justify-center shrink-0">
                {stat.icon}
              </div>
            </button>
          ))}
        </div>

        {/* Style Breakdown + Recent Creations */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#0E1322] border border-slate-200 dark:border-white/[0.08] p-5 space-y-4 shadow-sm">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Style Distribution
            </h2>
            {styleBreakdown.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-6">
                Generate images in the studio to see your visual style breakdown here.
              </p>
            ) : (
              <div className="space-y-3">
                {styleBreakdown.map((item) => (
                  <div key={item.style} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {item.style}
                      </span>
                      <span className="font-mono text-slate-500">
                        {item.count} ({item.pct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-white/[0.06] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500"
                        style={{ width: `${item.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#0E1322] border border-slate-200 dark:border-white/[0.08] p-5 space-y-4 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Recent Creations
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('gallery')}
                className="text-xs font-medium text-indigo-600 dark:text-indigo-300 hover:underline cursor-pointer inline-flex items-center gap-1"
              >
                <span>View Gallery</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {recentCreations.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                Your generated visuals will appear here automatically.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {recentCreations.map((img) => (
                  <button
                    key={img.id}
                    type="button"
                    onClick={() => onNavigate('gallery')}
                    className="group relative aspect-square rounded-xl overflow-hidden bg-slate-900 border border-slate-200 dark:border-white/[0.08] cursor-pointer"
                  >
                    <img
                      src={img.thumbnailDataUrl || img.dataUrl}
                      alt={img.prompt}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/80 to-transparent text-left">
                      <div className="text-[11px] font-medium text-white truncate">
                        {img.style}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Quick-Access AI Tools */}
        <div className="space-y-3">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Wand2 className="w-4 h-4 text-indigo-500" />
            <span>Quick-Access AI Tools</span>
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {AI_TOOL_DEFINITIONS.slice(0, 6).map((tool) => (
              <button
                key={tool.id}
                type="button"
                onClick={() => onLaunchTool(tool.id)}
                className="p-3 rounded-xl bg-white dark:bg-[#0E1322] border border-slate-200 dark:border-white/[0.08] hover:border-indigo-400/50 text-left cursor-pointer"
              >
                <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                  {tool.label}
                </div>
                <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                  {tool.shortDesc}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Popular Presets */}
        <div className="space-y-3">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Compass className="w-4 h-4 text-violet-500" />
            <span>Popular Creative Presets</span>
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {CREATIVE_PRESETS.slice(0, 3).map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => onLaunchPreset(preset)}
                className="text-left p-4 rounded-xl bg-white dark:bg-[#0E1322] border border-slate-200 dark:border-white/[0.08] hover:border-indigo-400/50 cursor-pointer space-y-1.5"
              >
                <div className="text-xs font-medium text-indigo-600 dark:text-indigo-300">
                  {preset.category} · {preset.style}
                </div>
                <div className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  {preset.title}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                  {preset.prompt}
                </p>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
