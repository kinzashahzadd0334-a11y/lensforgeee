import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollToPlugin } from 'gsap/ScrollToPlugin';
import {
  Bookmark,
  Compass,
  FolderKanban,
  Heart,
  Home,
  Images,
  LayoutDashboard,
  Paintbrush,
  Settings,
  Sparkles,
} from 'lucide-react';
import type { StudioPage } from '../types/generator';

gsap.registerPlugin(ScrollToPlugin);

export interface DrawerOptionItem {
  id: StudioPage;
  label: string;
  verb: string;
  icon: React.ReactNode;
  count?: number;
}

interface DrawerActionSelectProps {
  activePage: StudioPage;
  onSelectPage: (page: StudioPage) => void;
  onCloseMobile: () => void;
  counts: {
    gallery: number;
    projects: number;
    favorites: number;
    prompts: number;
  };
}

const getScrollTopToCenterElement = (
  container: HTMLElement | null,
  element: HTMLElement | null
): number => {
  if (!container || !element) return 0;

  const style = getComputedStyle(container);
  const paddingTop = Number.parseFloat(style.paddingTop) || 0;
  const paddingBottom = Number.parseFloat(style.paddingBottom) || 0;

  const containerScrollTop = container.scrollTop;
  const containerTop = container.getBoundingClientRect().top;
  const elementTop = element.getBoundingClientRect().top;

  const offsetInsideContainer = elementTop - containerTop + containerScrollTop;
  const containerHeight = container.clientHeight;
  const elementHeight = element.offsetHeight;

  const target =
    offsetInsideContainer -
    (containerHeight - paddingTop - paddingBottom) / 2 +
    elementHeight / 2 -
    paddingTop;

  const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
  return Math.max(0, Math.min(maxScroll, target));
};

const isCentered = (
  el: HTMLElement | null,
  container: HTMLElement | null
): boolean => {
  if (!el || !container) return true;
  const elRect = el.getBoundingClientRect();
  const containerRect = container.getBoundingClientRect();

  const elCenter = elRect.top + elRect.height / 2;
  const containerCenter = containerRect.top + containerRect.height / 2;

  return Math.abs(elCenter - containerCenter) <= 2;
};

const assignProximityValues = (items: HTMLElement[], selectedIndex: number) => {
  items.forEach((item, index) => {
    const distance = Math.min(3, Math.abs(index - selectedIndex));
    item.style.setProperty('--proximity', String(distance));
  });
};

export const DrawerActionSelect: React.FC<DrawerActionSelectProps> = ({
  activePage,
  onSelectPage,
  onCloseMobile,
  counts,
}) => {
  const [optionsOpen, setOptionsOpen] = useState(true);
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const optionsRef = useRef<HTMLDivElement | null>(null);
  const tweenRef = useRef<gsap.core.Tween | null>(null);

  const drawerOptions: DrawerOptionItem[] = [
    {
      id: 'home',
      label: 'Home',
      verb: 'explore',
      icon: <Home className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'generator',
      label: 'AI Image Generator',
      verb: 'create',
      icon: <Sparkles className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'editor',
      label: 'AI Image Editor',
      verb: 'transform',
      icon: <Paintbrush className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'gallery',
      label: 'Image Gallery',
      verb: 'curate',
      icon: <Images className="w-4 h-4 shrink-0" />,
      count: counts.gallery,
    },
    {
      id: 'styles',
      label: 'Explore Styles',
      verb: 'design',
      icon: <Compass className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'prompt-library',
      label: 'Prompt Library',
      verb: 'prompt',
      icon: <Bookmark className="w-4 h-4 shrink-0" />,
      count: counts.prompts,
    },
    {
      id: 'projects',
      label: 'My Projects',
      verb: 'prototype',
      icon: <FolderKanban className="w-4 h-4 shrink-0" />,
      count: counts.projects,
    },
    {
      id: 'favorites',
      label: 'Favorites',
      verb: 'collect',
      icon: <Heart className="w-4 h-4 shrink-0" />,
      count: counts.favorites,
    },
    {
      id: 'dashboard',
      label: 'Dashboard',
      verb: 'optimize',
      icon: <LayoutDashboard className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'settings',
      label: 'Settings',
      verb: 'configure',
      icon: <Settings className="w-4 h-4 shrink-0" />,
    },
  ];

  const activeIndex = Math.max(
    0,
    drawerOptions.findIndex((item) => item.id === activePage)
  );
  const activeOption = drawerOptions[activeIndex] || drawerOptions[0];

  useEffect(() => {
    const scroller = scrollerRef.current;
    const options = optionsRef.current;
    if (!scroller || !options) return;

    const children = Array.from(options.children) as HTMLElement[];
    assignProximityValues(children, activeIndex);

    const activeEl = children[activeIndex];
    if (optionsOpen && activeEl && !isCentered(activeEl, scroller)) {
      const top = getScrollTopToCenterElement(scroller, activeEl);
      if (tweenRef.current?.isActive()) tweenRef.current.kill();
      tweenRef.current = gsap.to(scroller, {
        scrollTo: top,
        duration: 0.28,
        overwrite: 'auto',
        ease: 'power2.out',
      });
    }

    return () => {
      if (tweenRef.current?.isActive()) tweenRef.current.kill();
    };
  }, [activeIndex, optionsOpen]);

  const handleSelectOption = (page: StudioPage) => {
    onSelectPage(page);
    onCloseMobile();
  };

  const handleOptionKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    index: number
  ) => {
    const options = optionsRef.current;
    if (!options) return;
    const buttons = Array.from(
      options.querySelectorAll<HTMLButtonElement>('button[data-drawer-option]')
    );
    if (buttons.length === 0) return;

    let nextIndex = -1;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      nextIndex = (index + 1) % buttons.length;
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      nextIndex = (index - 1 + buttons.length) % buttons.length;
    } else if (e.key === 'Home') {
      e.preventDefault();
      nextIndex = 0;
    } else if (e.key === 'End') {
      e.preventDefault();
      nextIndex = buttons.length - 1;
    }

    if (nextIndex >= 0) {
      const nextBtn = buttons[nextIndex];
      nextBtn.focus();
      assignProximityValues(buttons, nextIndex);
      const scroller = scrollerRef.current;
      if (scroller && !isCentered(nextBtn, scroller)) {
        const top = getScrollTopToCenterElement(scroller, nextBtn);
        if (tweenRef.current?.isActive()) tweenRef.current.kill();
        tweenRef.current = gsap.to(scroller, {
          scrollTo: top,
          duration: 0.24,
          overwrite: 'auto',
          ease: 'power2.out',
        });
      }
    }
  };

  return (
    <div
      className="drawer-options-shell flex-1 flex flex-col min-h-0"
      data-open={optionsOpen ? 'true' : 'false'}
    >
      {/* Interactive "you [verb]" Morphing Chevron Trigger Header */}
      <div className="px-4 py-2.5 border-b border-slate-200 dark:border-white/[0.07] shrink-0">
        <button
          type="button"
          onClick={() => setOptionsOpen((prev) => !prev)}
          aria-expanded={optionsOpen}
          aria-controls="studio-drawer-options"
          className="drawer-verb-trigger w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-left cursor-pointer transition-colors hover:bg-slate-100 dark:hover:bg-white/[0.06]"
        >
          <span className="drawer-verb-prefix text-lg font-medium text-slate-500 dark:text-slate-400">
            you
          </span>
          <span className="flex-1 min-w-0 truncate text-lg font-semibold text-slate-900 dark:text-white">
            {activeOption.verb}
          </span>
          <svg
            viewBox="0 0 24 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            stroke="currentColor"
            aria-hidden="true"
            className="drawer-morph-chevron w-5 h-5 shrink-0 text-slate-500 dark:text-slate-400"
          >
            <path
              className="chevron-top"
              d="M7 9L12 4"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <path
              className="chevron-top--left"
              d="M17 9L12 4"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <path
              className="chevron-bottom"
              d="M7 15L12 20"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <path
              className="chevron-bottom--right"
              d="M17 15L12 20"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
        </button>
      </div>

      {/* Options as Side Drawer Scroll List */}
      <nav
        id="studio-drawer-options"
        aria-label="Creative studio options"
        className={`drawer-options-nav flex-1 min-h-0 flex flex-col transition-opacity duration-300 ${
          optionsOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div
          ref={scrollerRef}
          className="drawer-options-scroller flex-1 overflow-y-auto px-3 py-5"
        >
          <div ref={optionsRef} className="drawer-options-list space-y-1">
            {drawerOptions.map((item, index) => {
              const isActive = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-drawer-option={item.id}
                  data-active={isActive ? 'true' : 'false'}
                  onClick={() => handleSelectOption(item.id)}
                  onKeyDown={(e) => handleOptionKeyDown(e, index)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`drawer-option-item w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-indigo-600/12 dark:bg-indigo-500/18 text-indigo-700 dark:text-indigo-200 font-semibold'
                      : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={
                        isActive
                          ? 'text-indigo-600 dark:text-indigo-300'
                          : 'text-slate-400 dark:text-slate-500'
                      }
                    >
                      {item.icon}
                    </span>
                    <span className="truncate">{item.label}</span>
                  </span>

                  <span className="ml-2 shrink-0 text-xs font-mono tabular-nums text-slate-400 dark:text-slate-500">
                    {typeof item.count === 'number' ? item.count : item.verb}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </nav>
    </div>
  );
};
