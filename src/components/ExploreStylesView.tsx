import React, { useMemo, useState } from 'react';
import { ArrowRight, Compass, Sparkles } from 'lucide-react';
import { ALL_IMAGE_STYLES, CREATIVE_PRESETS } from '../data/presets';
import type { CreativePreset, ImageStyleOption } from '../types/generator';

interface ExploreStylesViewProps {
  onSelectStyle: (style: ImageStyleOption) => void;
  onSelectPreset: (preset: CreativePreset) => void;
}

const PRESET_CATEGORIES: Array<'All' | CreativePreset['category']> = [
  'All',
  'Photography',
  'Digital Art',
  'Business',
  'Architecture',
];

export const ExploreStylesView: React.FC<ExploreStylesViewProps> = ({
  onSelectStyle,
  onSelectPreset,
}) => {
  const [selectedCategory, setSelectedCategory] =
    useState<'All' | CreativePreset['category']>('All');

  const visiblePresets = useMemo(() => {
    if (selectedCategory === 'All') return CREATIVE_PRESETS;
    return CREATIVE_PRESETS.filter((p) => p.category === selectedCategory);
  }, [selectedCategory]);

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-8">
      <div className="max-w-7xl mx-auto space-y-10 pb-8">
        <div className="border-b border-slate-200 dark:border-white/[0.08] pb-5">
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
            Explore Styles &amp; Creative Presets
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Jump into any of 16 curated visual aesthetics or launch one of 20 ready-to-use creative presets.
          </p>
        </div>

        {/* 16 Visual Styles */}
        <section className="space-y-4">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Compass className="w-4 h-4 text-indigo-500" />
            <span>16 Studio Visual Styles</span>
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {ALL_IMAGE_STYLES.map((style) => (
              <button
                key={style.id}
                type="button"
                onClick={() => onSelectStyle(style.id)}
                className="group text-left rounded-2xl p-4 bg-white dark:bg-[#0E1322] border border-slate-200 dark:border-white/[0.08] hover:border-indigo-400/60 transition-all cursor-pointer space-y-2.5 shadow-sm"
              >
                <div className={`h-2 w-14 rounded-full bg-gradient-to-r ${style.accent}`} />
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    {style.id}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-500 group-hover:translate-x-0.5 transition-all" />
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {style.tagline}
                </p>
              </button>
            ))}
          </div>
        </section>

        {/* 20 Ready-to-Use Presets */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-violet-500" />
              <span>20 Ready-to-Use Creative Presets</span>
            </h2>

            <div className="flex flex-wrap gap-1.5">
              {PRESET_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                    selectedCategory === cat
                      ? 'bg-indigo-600 text-white'
                      : 'bg-white dark:bg-white/[0.05] border border-slate-200 dark:border-white/[0.08] text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {visiblePresets.map((preset) => (
              <div
                key={preset.id}
                className="rounded-2xl p-5 bg-white dark:bg-[#0E1322] border border-slate-200 dark:border-white/[0.08] flex flex-col justify-between gap-4 shadow-sm"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-indigo-600 dark:text-indigo-300">
                      {preset.category} · {preset.style}
                    </span>
                    <span className="font-mono text-slate-500">{preset.aspectRatio}</span>
                  </div>
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    {preset.title}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-3">
                    {preset.prompt}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectPreset(preset)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-slate-100 dark:bg-white/[0.06] hover:bg-indigo-600 hover:text-white text-xs font-semibold text-slate-800 dark:text-slate-200 transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Use Preset in Generator</span>
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
