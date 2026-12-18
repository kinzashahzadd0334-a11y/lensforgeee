import React, { useCallback, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  ArrowRight,
  ChevronDown,
  Compass,
  FolderKanban,
  Layers,
  Paintbrush,
  Sparkles,
  Wand2,
} from 'lucide-react';
import {
  AI_TOOL_DEFINITIONS,
  CREATIVE_PRESETS,
  HERO_SHOWCASE_ITEMS,
} from '../data/presets';
import type {
  AIToolId,
  CreativePreset,
  StudioPage,
} from '../types/generator';

gsap.registerPlugin(ScrollTrigger);

const SLIDE_DUR = 940;
const SLIDE_EASE = 'cubic-bezier(0.76,0,0.24,1)';

interface HomeHeroViewProps {
  onNavigate: (page: StudioPage) => void;
  onLaunchPreset: (preset: CreativePreset) => void;
  onLaunchTool: (toolId: AIToolId) => void;
}

export const HomeHeroView: React.FC<HomeHeroViewProps> = ({
  onNavigate,
  onLaunchPreset,
  onLaunchTool,
}) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const heroSectionRef = useRef<HTMLElement>(null);
  const slideRefs = useRef<Array<HTMLDivElement | null>>([]);
  const photoRefs = useRef<Array<HTMLDivElement | null>>([]);
  const cursorRef = useRef<HTMLDivElement>(null);
  const autoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const busyRef = useRef(false);
  const idxRef = useRef(0);
  const touchStartXRef = useRef(0);

  const [activeIdx, setActiveIdx] = useState(0);
  const [glassContentIdx, setGlassContentIdx] = useState(0);
  const [loadedSlides, setLoadedSlides] = useState<boolean[]>(() =>
    HERO_SHOWCASE_ITEMS.map(() => false)
  );
  const [loadProgress, setLoadProgress] = useState(0);
  const [loadbarHidden, setLoadbarHidden] = useState(false);
  const [glassVisible, setGlassVisible] = useState(false);
  const [isFadingText, setIsFadingText] = useState(false);
  const [heroCursorVisible, setHeroCursorVisible] = useState(false);
  const [heroCursorLarge, setHeroCursorLarge] = useState(false);

  const totalCount = HERO_SHOWCASE_ITEMS.length;
  const totalLabel = `/ ${String(totalCount).padStart(2, '0')}`;
  const currentAmbient = HERO_SHOWCASE_ITEMS[glassContentIdx];

  const handleUseHeroPrompt = useCallback(
    (item: (typeof HERO_SHOWCASE_ITEMS)[number]) => {
      onLaunchPreset({
        id: item.id,
        category: 'Digital Art',
        title: item.title,
        style: item.style,
        aspectRatio:
          item.aspectLabel === '16:9' ||
          item.aspectLabel === '4:3' ||
          item.aspectLabel === '1:1'
            ? (item.aspectLabel as '16:9' | '4:3' | '1:1')
            : '1:1',
        prompt: item.prompt,
        negativePrompt: '',
      });
    },
    [onLaunchPreset]
  );

  const goToSlide = useCallback(
    (to: number) => {
      const from = idxRef.current;
      if (busyRef.current || to === from) return;
      const outS = slideRefs.current[from];
      const inS = slideRefs.current[to];
      const outBg = photoRefs.current[from];
      const inBg = photoRefs.current[to];
      if (!outS || !inS || !outBg || !inBg) return;

      busyRef.current = true;
      if (autoTimerRef.current) clearTimeout(autoTimerRef.current);

      const dir = to > from ? 1 : -1;

      // Crossfade ambient & persistent glass content while photos slide
      setIsFadingText(true);
      setTimeout(() => {
        setGlassContentIdx(to);
        setIsFadingText(false);
      }, 260);

      // Prepare incoming slide off-screen with opposite photo parallax offset
      inS.style.transition = 'none';
      inBg.style.transition = 'none';
      inS.style.transform = `translateX(${dir * 100}%)`;
      inBg.style.transform = `translateX(${dir * -18}%)`;
      inS.style.zIndex = '3';
      outS.style.zIndex = '2';
      inS.getBoundingClientRect();

      const transitionSpec = `transform ${SLIDE_DUR}ms ${SLIDE_EASE}`;
      outS.style.transition = transitionSpec;
      outBg.style.transition = transitionSpec;
      inS.style.transition = transitionSpec;
      inBg.style.transition = transitionSpec;

      outS.style.transform = `translateX(${dir * -100}%)`;
      outBg.style.transform = `translateX(${dir * 18}%)`;
      inS.style.transform = 'translateX(0)';
      inBg.style.transform = 'translateX(0)';

      idxRef.current = to;
      setActiveIdx(to);

      setTimeout(() => {
        [outS, outBg, inS, inBg].forEach((el) => {
          el.style.transform = '';
          el.style.transition = '';
        });
        outS.style.zIndex = '';
        inS.style.zIndex = '';
        busyRef.current = false;
      }, SLIDE_DUR + 80);
    },
    []
  );

  const nextSlide = useCallback(() => {
    goToSlide((idxRef.current + 1) % totalCount);
  }, [goToSlide, totalCount]);

  const prevSlide = useCallback(() => {
    goToSlide((idxRef.current - 1 + totalCount) % totalCount);
  }, [goToSlide, totalCount]);

  // Auto-advance timer
  useEffect(() => {
    if (autoTimerRef.current) clearTimeout(autoTimerRef.current);
    autoTimerRef.current = setTimeout(() => {
      nextSlide();
    }, 6500);
    return () => {
      if (autoTimerRef.current) clearTimeout(autoTimerRef.current);
    };
  }, [activeIdx, nextSlide]);

  // Keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.key === 'ArrowRight') nextSlide();
      if (e.key === 'ArrowLeft') prevSlide();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [nextSlide, prevSlide]);

  // Entrance glass panel reveal safety fallback
  useEffect(() => {
    const fallback = setTimeout(() => setGlassVisible(true), 450);
    return () => clearTimeout(fallback);
  }, []);

  // Scroll-reveal GSAP animations for lower Studio sections
  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.utils.toArray<HTMLElement>('.scroll-reveal-section').forEach((section) => {
        gsap.from(section, {
          y: 26,
          opacity: 0,
          duration: 0.65,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: section,
            scroller: rootRef.current,
            start: 'top 86%',
            once: true,
          },
        });
      });
    }, rootRef);
    return () => ctx.revert();
  }, []);

  const handleImageSettled = (slideIndex: number) => {
    setLoadedSlides((prev) => {
      if (prev[slideIndex]) return prev;
      const next = [...prev];
      next[slideIndex] = true;
      const doneCount = next.filter(Boolean).length;
      setLoadProgress((doneCount / totalCount) * 100);
      if (doneCount === totalCount) {
        setTimeout(() => setLoadbarHidden(true), 500);
      }
      return next;
    });
    if (slideIndex === 0) {
      setTimeout(() => setGlassVisible(true), 150);
    }
  };

  const handleHeroMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    if (cursorRef.current) {
      cursorRef.current.style.left = `${e.clientX}px`;
      cursorRef.current.style.top = `${e.clientY}px`;
    }
    if (!heroCursorVisible) setHeroCursorVisible(true);
  };

  return (
    <div ref={rootRef} className="flex-1 overflow-y-auto overflow-x-hidden scroll-smooth">
      {/* =====================================================================
          HERO SECTION — Editorial Full-Bleed Slider + Persistent Curved Glass
         ===================================================================== */}
      <section
        ref={heroSectionRef}
        onMouseMove={handleHeroMouseMove}
        onMouseEnter={() => setHeroCursorVisible(true)}
        onMouseLeave={() => {
          setHeroCursorVisible(false);
          setHeroCursorLarge(false);
        }}
        onTouchStart={(e) => {
          touchStartXRef.current = e.touches[0].clientX;
        }}
        onTouchEnd={(e) => {
          const dx = e.changedTouches[0].clientX - touchStartXRef.current;
          if (Math.abs(dx) > 50) {
            if (dx < 0) nextSlide();
            else prevSlide();
          }
        }}
        className="relative w-full h-[calc(100vh-3.5rem)] min-h-[620px] max-h-[960px] overflow-hidden bg-[#0a0a0a] select-none md:cursor-none"
      >
        {/* Custom cursor dot (scoped to hero hover on desktop pointers) */}
        <div
          ref={cursorRef}
          aria-hidden="true"
          className={`hidden md:block fixed z-[9999] pointer-events-none rounded-full bg-white -translate-x-1/2 -translate-y-1/2 transition-[width,height,opacity] duration-300 ${
            heroCursorVisible ? 'opacity-100' : 'opacity-0'
          } ${heroCursorLarge ? 'w-10 h-10 bg-white/30 backdrop-blur-sm border border-white/60' : 'w-2.5 h-2.5'}`}
        />

        {/* Thin top loadbar tracking initial image preload */}
        <div
          aria-hidden="true"
          className="absolute top-0 left-0 h-[2px] z-[60] bg-white/40 transition-[width,opacity] duration-300 pointer-events-none"
          style={{
            width: `${loadProgress}%`,
            opacity: loadbarHidden ? 0 : 1,
          }}
        />

        {/* Persistent Backdrop Gradient */}
        <div
          aria-hidden="true"
          className="absolute inset-0 z-0 transition-[background] duration-[1100ms] ease-out"
          style={{ background: HERO_SHOWCASE_ITEMS[activeIdx].bg }}
        />

        {/* Ambient Typography Layer (below photos z:2) */}
        <div aria-hidden="true" className="absolute inset-0 z-[2] pointer-events-none">
          <div
            className={`absolute top-[4.5vh] left-[5vw] text-[10px] font-light tracking-[0.42em] uppercase text-white/35 transition-opacity duration-500`}
          >
            lensforge · journeys
          </div>

          <div className="absolute top-[4vh] right-[5vw] text-right">
            <div
              className={`font-[var(--font-serif)] italic font-light text-[clamp(44px,6.5vw,92px)] leading-none text-white/15 tracking-[-0.02em] transition-opacity duration-300 ${
                isFadingText ? 'opacity-0' : 'opacity-100'
              }`}
              style={{ fontFamily: 'var(--font-serif)' }}
            >
              {String(glassContentIdx + 1).padStart(2, '0')}
            </div>
            <div
              className={`text-[10px] font-light tracking-[0.2em] text-white/25 -mt-1 transition-opacity duration-300 ${
                isFadingText ? 'opacity-0' : 'opacity-100'
              }`}
            >
              {totalLabel}
            </div>
          </div>

          {/* Right-side italic ambient caption */}
          <div
            className={`hidden lg:block absolute top-[30%] right-[5vw] -translate-y-1/2 text-right max-w-[240px] italic font-light text-[clamp(13px,1.25vw,17px)] leading-[1.7] text-white/40 transition-opacity duration-300 ${
              isFadingText ? 'opacity-0' : 'opacity-100'
            }`}
            style={{ fontFamily: 'var(--font-serif)' }}
          >
            {currentAmbient.captionLines.map((line, i) => (
              <React.Fragment key={i}>
                {line}
                {i < currentAmbient.captionLines.length - 1 && <br />}
              </React.Fragment>
            ))}
          </div>

          {/* Left vertical region label */}
          <div className="hidden md:block absolute top-[46%] left-[2.4vw] -translate-y-1/2">
            <div
              className={`italic font-light text-[11px] text-white/25 tracking-[0.08em] [writing-mode:vertical-rl] rotate-180 transition-opacity duration-300 ${
                isFadingText ? 'opacity-0' : 'opacity-100'
              }`}
              style={{ fontFamily: 'var(--font-serif)' }}
            >
              {currentAmbient.region}
            </div>
          </div>
        </div>

        {/* Horizontally-Sliding Photo Layer (z:3) */}
        <div className="absolute inset-0 overflow-hidden z-[3]">
          {HERO_SHOWCASE_ITEMS.map((cfg, i) => {
            const isActive = i === activeIdx;
            const isLoaded = loadedSlides[i];
            return (
              <div
                key={cfg.id}
                ref={(el) => {
                  slideRefs.current[i] = el;
                }}
                className={`absolute inset-0 overflow-hidden will-change-transform ${
                  isActive ? 'z-[2] pointer-events-auto' : 'z-[1] pointer-events-none'
                }`}
              >
                {/* Ghost giant title while loading */}
                <div
                  className={`absolute inset-0 z-[2] flex items-center px-[4vw] pointer-events-none transition-opacity duration-700 overflow-hidden ${
                    isLoaded ? 'opacity-0' : 'opacity-100'
                  }`}
                >
                  <span
                    className="italic font-black text-[clamp(80px,17vw,220px)] leading-[0.85] tracking-[-0.04em] text-white/[0.04] select-none whitespace-nowrap"
                    style={{ fontFamily: 'var(--font-serif)' }}
                  >
                    {cfg.shortTitle}
                  </span>
                </div>

                {/* Parallax photo layer */}
                <div
                  ref={(el) => {
                    photoRefs.current[i] = el;
                  }}
                  className="absolute inset-0 z-[1] w-[115%] -ml-[7.5%] will-change-transform"
                >
                  <img
                    src={cfg.imageSrc}
                    alt={cfg.title}
                    onLoad={() => handleImageSettled(i)}
                    onError={() => handleImageSettled(i)}
                    style={{ filter: cfg.filter }}
                    className={`w-full h-full object-cover transition-[transform,opacity] duration-[10000ms] ease-out ${
                      isActive ? 'scale-100' : 'scale-[1.06]'
                    } ${isLoaded ? 'opacity-100' : 'opacity-0'}`}
                  />
                </div>

                {/* Top & bottom subtle vignette */}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 z-[3] pointer-events-none"
                  style={{
                    background:
                      'linear-gradient(to bottom, rgba(0,0,0,0.48) 0%, rgba(0,0,0,0.22) 32%, transparent 56%), linear-gradient(to top, rgba(0,0,0,0.12) 0%, transparent 28%)',
                  }}
                />
              </div>
            );
          })}
        </div>

        {/* Studio Headline & Action CTAs Overlay (positioned cleanly above glass panel) */}
        <div className="relative z-[25] pt-[9vh] px-[6vw] max-w-3xl pointer-events-none">
          <h1 className="font-display text-3xl sm:text-5xl xl:text-[54px] font-bold tracking-tight leading-[1.06] text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.45)]">
            Imagine It.{' '}
            <span className="bg-gradient-to-r from-indigo-300 via-violet-200 to-sky-300 bg-clip-text text-transparent">
              Describe It.
            </span>{' '}
            Create It.
          </h1>

          <p className="mt-3 text-sm sm:text-base text-white/85 leading-relaxed max-w-xl drop-shadow-[0_2px_12px_rgba(0,0,0,0.55)]">
            Turn your imagination into extraordinary visuals. Generate stunning AI artwork,
            transform images, and bring your creative ideas to life.
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-3 pointer-events-auto">
            <button
              type="button"
              onClick={() => onNavigate('generator')}
              onMouseEnter={() => setHeroCursorLarge(true)}
              onMouseLeave={() => setHeroCursorLarge(false)}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white text-sm font-semibold shadow-xl shadow-black/35 transition-all cursor-pointer md:cursor-none whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4" />
              <span>Start Creating</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('gallery')}
              onMouseEnter={() => setHeroCursorLarge(true)}
              onMouseLeave={() => setHeroCursorLarge(false)}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white/12 hover:bg-white/22 backdrop-blur-md border border-white/25 text-white text-sm font-semibold transition-all cursor-pointer md:cursor-none whitespace-nowrap"
            >
              <span>Explore Gallery</span>
            </button>
          </div>
        </div>

        {/* Ambient Aspect Stat just above curved glass panel */}
        <div
          aria-hidden="true"
          className={`hidden sm:block absolute left-[5vw] bottom-[calc(42vh+18px)] z-[15] pointer-events-none transition-opacity duration-300 ${
            isFadingText ? 'opacity-0' : 'opacity-100'
          }`}
        >
          <div
            className="italic font-light text-[clamp(24px,3vw,42px)] text-white/25 leading-none tracking-[-0.02em]"
            style={{ fontFamily: 'var(--font-serif)' }}
          >
            {currentAmbient.aspectLabel}
          </div>
          <div className="text-[9px] font-light tracking-[0.2em] uppercase text-white/30 mt-0.5">
            {currentAmbient.style}
          </div>
        </div>

        {/* Persistent Curved Glass Panel (z:20 — never moves on horizontal transition) */}
        <div
          className={`group absolute bottom-0 left-0 right-0 z-[20] h-[42vh] min-h-[240px] [border-radius:30%_70%_0_0_/_5%_7%_0_0] overflow-hidden transition-[transform,opacity] duration-[900ms] ease-[cubic-bezier(0.16,1,0.3,1)] delay-75 ${
            glassVisible ? 'translate-y-0 opacity-100' : 'translate-y-full opacity-0'
          }`}
        >
          {/* Backdrop blur layer (clears on hover to reveal underlying photo) */}
          <div className="absolute inset-0 backdrop-blur-[36px] backdrop-saturate-[1.7] backdrop-brightness-[0.8] group-hover:backdrop-blur-[4px] group-hover:backdrop-saturate-100 group-hover:backdrop-brightness-[0.97] transition-[backdrop-filter] duration-500" />

          {/* Glass gradient tint */}
          <div
            className="absolute inset-0 transition-opacity duration-500 group-hover:opacity-15"
            style={{
              background:
                'linear-gradient(170deg, rgba(255,255,255,0.14) 0%, rgba(255,255,255,0.05) 35%, rgba(255,255,255,0.02) 65%, rgba(255,255,255,0.07) 100%)',
            }}
          />

          {/* Top specular rim glow */}
          <div
            className="absolute -top-[80%] -left-[20%] -right-[20%] h-[90%] rounded-full pointer-events-none transition-opacity duration-500 group-hover:opacity-0"
            style={{
              background:
                'radial-gradient(ellipse at 50% 95%, rgba(255,255,255,0.09) 0%, transparent 60%)',
            }}
          />

          {/* Glass Content Grid */}
          <div className="relative z-[2] h-full grid grid-cols-1 sm:grid-cols-[1fr_auto] grid-rows-[1fr_auto] items-end px-[clamp(20px,4vw,52px)] pt-[clamp(18px,3vh,36px)] pb-[clamp(18px,2.8vh,30px)]">
            <div
              className={`sm:col-span-2 row-1 self-end italic font-black leading-[0.85] tracking-[-0.04em] text-white drop-shadow-[0_2px_24px_rgba(0,0,0,0.18)] group-hover:drop-shadow-none whitespace-nowrap transition-opacity duration-[400ms] ${
                isFadingText ? 'opacity-0' : 'opacity-100'
              }`}
              style={{
                fontFamily: 'var(--font-serif)',
                fontSize: currentAmbient.titleSize || 'clamp(54px,12.5vw,168px)',
              }}
            >
              {currentAmbient.shortTitle}
            </div>

            <div
              className={`col-1 row-2 flex flex-wrap gap-1.5 items-center pt-3 transition-opacity duration-[400ms] ${
                isFadingText ? 'opacity-0' : 'opacity-100'
              }`}
            >
              {currentAmbient.tags.map((tag) => (
                <span
                  key={tag.t}
                  className={`text-[9px] font-normal tracking-[0.2em] uppercase px-3 py-1 rounded-full border transition-all duration-500 ${
                    tag.hi
                      ? 'bg-white/20 text-white border-white/35 group-hover:bg-white/10 group-hover:text-white/75'
                      : 'bg-white/[0.08] text-white/65 border-white/20 group-hover:bg-white/[0.03] group-hover:text-white/35 group-hover:border-white/10'
                  }`}
                >
                  {tag.t}
                </span>
              ))}

              <button
                type="button"
                onClick={() => handleUseHeroPrompt(currentAmbient)}
                onMouseEnter={() => setHeroCursorLarge(true)}
                onMouseLeave={() => setHeroCursorLarge(false)}
                className="ml-1 inline-flex items-center gap-1.5 text-[10px] font-medium tracking-[0.16em] uppercase px-3 py-1 rounded-full bg-indigo-500/80 hover:bg-indigo-500 text-white transition-colors cursor-pointer md:cursor-none"
              >
                <Sparkles className="w-3 h-3" />
                <span>Try Prompt</span>
              </button>
            </div>

            <div
              className={`hidden sm:block col-2 row-2 text-right transition-opacity duration-[400ms] ${
                isFadingText ? 'opacity-0' : 'opacity-100'
              }`}
            >
              <div
                className="italic font-light text-[clamp(18px,2.4vw,32px)] text-white/90 group-hover:text-white/40 leading-none transition-colors duration-500"
                style={{ fontFamily: 'var(--font-serif)' }}
              >
                {currentAmbient.title}
              </div>
              <div className="text-[9px] font-light tracking-[0.18em] uppercase text-white/40 group-hover:text-white/20 mt-1.5 transition-colors duration-500">
                {currentAmbient.category}
              </div>
            </div>
          </div>
        </div>

        {/* Left & Right Full-Height Click Zones for Previous / Next */}
        <button
          type="button"
          onClick={prevSlide}
          onMouseEnter={() => setHeroCursorLarge(true)}
          onMouseLeave={() => setHeroCursorLarge(false)}
          aria-label="Previous showcase slide"
          className="absolute top-0 bottom-0 left-0 w-[10%] z-[24] cursor-pointer md:cursor-none bg-transparent"
        />
        <button
          type="button"
          onClick={nextSlide}
          onMouseEnter={() => setHeroCursorLarge(true)}
          onMouseLeave={() => setHeroCursorLarge(false)}
          aria-label="Next showcase slide"
          className="absolute top-0 bottom-0 right-0 w-[10%] z-[24] cursor-pointer md:cursor-none bg-transparent"
        />

        {/* Vertical Navigation Dots on Right Edge */}
        <div
          className="absolute right-[2.2vw] top-1/2 -translate-y-1/2 z-[30] flex flex-col gap-[9px]"
          aria-label="Hero showcase pagination"
        >
          {HERO_SHOWCASE_ITEMS.map((item, i) => (
            <button
              key={item.id}
              type="button"
              onClick={() => goToSlide(i)}
              onMouseEnter={() => setHeroCursorLarge(true)}
              onMouseLeave={() => setHeroCursorLarge(false)}
              aria-label={`View ${item.title}`}
              className={`w-[3px] rounded-full transition-all duration-400 cursor-pointer md:cursor-none ${
                activeIdx === i
                  ? 'h-[18px] rounded-[2px] bg-white/75'
                  : 'h-[4px] bg-white/25 hover:bg-white/50'
              }`}
            />
          ))}
        </div>

        {/* Scroll Down Hint */}
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-[30] pointer-events-none hidden md:flex items-center gap-1 text-[10px] tracking-[0.2em] uppercase text-white/40">
          <ChevronDown className="w-3.5 h-3.5 animate-bounce" />
          <span>Scroll Studio</span>
        </div>

        {/* Bottom Progress Bar */}
        <div
          aria-hidden="true"
          className="absolute bottom-0 left-0 right-0 h-[2px] z-[35] bg-white/[0.08]"
        >
          <div
            className="h-full bg-white/45 transition-[width] duration-[600ms] ease-[cubic-bezier(0.16,1,0.3,1)]"
            style={{ width: `${((activeIdx + 1) / totalCount) * 100}%` }}
          />
        </div>
      </section>

      {/* =====================================================================
          SIX-CATEGORY SHOWCASE GRID
         ===================================================================== */}
      <section className="scroll-reveal-section px-4 sm:px-8 lg:px-12 py-12 border-t border-slate-200/80 dark:border-white/[0.07]">
        <div className="max-w-7xl mx-auto space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
                Studio Showcase Across Disciplines
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Click any artwork below to load its prompt directly into the AI Image Generator.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('styles')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-300 hover:underline cursor-pointer whitespace-nowrap"
            >
              <span>Explore 16 Styles &amp; 20 Presets</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {HERO_SHOWCASE_ITEMS.map((item) => (
              <div
                key={item.id}
                onClick={() => handleUseHeroPrompt(item)}
                className="group rounded-2xl overflow-hidden bg-white dark:bg-[#0E1322] border border-slate-200 dark:border-white/[0.08] hover:border-indigo-400/50 transition-all cursor-pointer shadow-sm hover:shadow-xl"
              >
                <div className="aspect-[16/10] overflow-hidden relative bg-slate-900">
                  <img
                    src={item.imageSrc}
                    alt={item.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                  <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-white/95">{item.category}</span>
                    <span className="text-[11px] font-mono text-indigo-200">{item.aspectLabel}</span>
                  </div>
                </div>
                <div className="p-4 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                      {item.title}
                    </h3>
                    <span className="text-xs text-indigo-600 dark:text-indigo-300 font-medium">
                      {item.style}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                    {item.prompt}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* =====================================================================
          COMPLETE STUDIO WORKFLOWS & 11 AI TOOLS
         ===================================================================== */}
      <section className="scroll-reveal-section px-4 sm:px-8 lg:px-12 py-12 border-t border-slate-200/80 dark:border-white/[0.07] bg-slate-50/70 dark:bg-[#0B0E18]/60">
        <div className="max-w-7xl mx-auto space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                page: 'generator' as StudioPage,
                icon: <Sparkles className="w-5 h-5 text-indigo-500" />,
                title: 'AI Image Generator',
                desc: '16 curated styles, multi-model controls, Prompt Assistant, Inpainting & Outpainting.',
              },
              {
                page: 'editor' as StudioPage,
                icon: <Paintbrush className="w-5 h-5 text-violet-500" />,
                title: 'Interactive Image Editor',
                desc: 'Crop, rotate, color-grade, apply filters, compare Before/After, and export.',
              },
              {
                page: 'prompt-library' as StudioPage,
                icon: <Layers className="w-5 h-5 text-sky-500" />,
                title: 'Image-to-Prompt Studio',
                desc: 'Analyze any uploaded image locally on-device with ONNX vision models.',
              },
              {
                page: 'projects' as StudioPage,
                icon: <FolderKanban className="w-5 h-5 text-emerald-500" />,
                title: 'Projects & Asset Vault',
                desc: 'Organize generated visuals into client or campaign folders with batch export.',
              },
            ].map((card) => (
              <button
                key={card.page}
                type="button"
                onClick={() => onNavigate(card.page)}
                className="text-left rounded-2xl p-5 bg-white dark:bg-[#0E1322] border border-slate-200 dark:border-white/[0.08] hover:border-indigo-400/50 transition-all cursor-pointer space-y-3 shadow-sm"
              >
                <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-white/[0.05] flex items-center justify-center">
                  {card.icon}
                </div>
                <div>
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    {card.title}
                  </h3>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {card.desc}
                  </p>
                </div>
              </button>
            ))}
          </div>

          {/* 11 AI Tools Quick Grid */}
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Wand2 className="w-4 h-4 text-indigo-500" />
                <span>11 Creative AI Tools</span>
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('generator')}
                className="text-xs font-medium text-indigo-600 dark:text-indigo-300 hover:underline cursor-pointer"
              >
                Open Generator Workspace
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {AI_TOOL_DEFINITIONS.map((tool) => (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => onLaunchTool(tool.id)}
                  className="text-left p-3.5 rounded-xl bg-white dark:bg-[#0F1322] border border-slate-200 dark:border-white/[0.08] hover:border-indigo-400/50 transition-colors cursor-pointer"
                >
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                    {tool.label}
                  </div>
                  <div className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-snug">
                    {tool.shortDesc}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Featured Creative Presets */}
          <div className="space-y-4 pb-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Compass className="w-4 h-4 text-violet-500" />
                <span>Quick-Start Creative Presets</span>
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('styles')}
                className="text-xs font-medium text-indigo-600 dark:text-indigo-300 hover:underline cursor-pointer"
              >
                Browse all 20 Presets
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {CREATIVE_PRESETS.slice(0, 3).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onLaunchPreset(preset)}
                  className="text-left p-4 rounded-xl bg-white dark:bg-[#0E1322] border border-slate-200 dark:border-white/[0.08] hover:border-indigo-400/50 transition-all cursor-pointer space-y-2"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-indigo-600 dark:text-indigo-300">
                      {preset.category} · {preset.style}
                    </span>
                    <span className="font-mono text-slate-500">{preset.aspectRatio}</span>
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
      </section>
    </div>
  );
};
