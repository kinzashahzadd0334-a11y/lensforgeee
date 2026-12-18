import React from 'react';
import { Moon, Sparkles, Sun, X } from 'lucide-react';
import { DrawerActionSelect } from './DrawerActionSelect';
import type { StudioPage, ThemeMode } from '../types/generator';

interface SidebarProps {
  activePage: StudioPage;
  onSelectPage: (page: StudioPage) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  counts: {
    gallery: number;
    projects: number;
    favorites: number;
    prompts: number;
  };
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activePage,
  onSelectPage,
  theme,
  onToggleTheme,
  counts,
  mobileOpen,
  onCloseMobile,
}) => {
  const handleNavClick = (page: StudioPage) => {
    onSelectPage(page);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex flex-col h-full w-[264px] bg-white dark:bg-[#0B0E18] border-r border-slate-200 dark:border-white/[0.08] text-slate-800 dark:text-slate-200 select-none transition-colors">
      {/* Brand Header */}
      <div className="p-4 border-b border-slate-200 dark:border-white/[0.07] space-y-3 shrink-0">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => handleNavClick('home')}
            className="flex items-center gap-2.5 min-w-0 cursor-pointer"
          >
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center shadow-sm shadow-indigo-500/25 shrink-0">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="w-4 h-4 text-white"
              >
                <rect x="3" y="3" width="18" height="18" rx="4" />
                <circle cx="12" cy="12" r="3.5" />
                <path d="M16.5 7.5h.01" />
              </svg>
            </div>
            <div className="text-left min-w-0">
              <div className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-white leading-none">
                LensForge
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                AI Creative Studio
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close sidebar"
            className="lg:hidden p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => handleNavClick('generator')}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white text-sm font-medium shadow-md shadow-indigo-600/20 transition-all cursor-pointer whitespace-nowrap"
        >
          <Sparkles className="w-4 h-4 shrink-0" />
          <span>New Creation</span>
        </button>
      </div>

      {/* Options as Side Drawer */}
      <DrawerActionSelect
        activePage={activePage}
        onSelectPage={onSelectPage}
        onCloseMobile={onCloseMobile}
        counts={counts}
      />

      {/* Theme Toggle Footer */}
      <div className="p-3 border-t border-slate-200 dark:border-white/[0.07] shrink-0">
        <button
          type="button"
          onClick={onToggleTheme}
          className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-slate-100 dark:bg-white/[0.04] hover:bg-slate-200 dark:hover:bg-white/[0.08] text-xs font-medium text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2">
            {theme === 'dark' ? (
              <Moon className="w-3.5 h-3.5 text-indigo-400" />
            ) : (
              <Sun className="w-3.5 h-3.5 text-amber-500" />
            )}
            <span>{theme === 'dark' ? 'Dark Mode' : 'Light Mode'}</span>
          </span>
          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
            Switch
          </span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block shrink-0 h-screen sticky top-0">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
};
