import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { SliderItem } from '../lib/types';
import { SafeImage } from './SafeImage';
import { sanitizeUrl } from '../lib/utils';

interface HeroSliderProps {
  slides: SliderItem[];
  onAction: (url?: string) => void;
}

export const HeroSlider: React.FC<HeroSliderProps> = ({ slides, onAction }) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);

  const count = slides.length;
  const safeIndex = count > 0 ? activeIndex % count : 0;

  useEffect(() => {
    if (count <= 1 || paused) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % count);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [count, paused]);

  if (count === 0) return null;

  const activeSlide = slides[safeIndex];

  const goPrev = () => setActiveIndex((prev) => (prev - 1 + count) % count);
  const goNext = () => setActiveIndex((prev) => (prev + 1) % count);

  const handleTouchStart = (e: React.TouchEvent) => {
    setPaused(true);
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current !== null && count > 1) {
      const delta = e.changedTouches[0].clientX - touchStartX.current;
      if (delta > 45) goPrev();
      else if (delta < -45) goNext();
    }
    touchStartX.current = null;
    setPaused(false);
  };

  const handleBtnClick = () => {
    const raw = activeSlide.buttonUrl || '#buying-requests';
    if (raw.startsWith('#')) {
      onAction(raw);
      return;
    }
    const clean = sanitizeUrl(raw);
    if (clean) {
      onAction(clean);
    }
  };

  return (
    <section
      className="relative w-full max-w-[820px] mx-auto overflow-hidden rounded-2xl md:rounded-3xl bg-[#060914] border border-indigo-500/25 soft-glow"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      aria-label="Featured marketplace announcements"
    >
      <div className="relative aspect-[16/9] w-full flex flex-col justify-end">
        {slides.map((slide, idx) => (
          <div
            key={slide.id}
            className={`absolute inset-0 transition-opacity duration-700 ease-out ${
              idx === safeIndex ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'
            }`}
          >
            <SafeImage
              src={slide.imageUrl}
              alt={slide.title}
              fallbackLabel={slide.title}
              className="w-full h-full object-cover object-center"
            />
            {/* Balanced scrim for legible copy without overpowering the 16:9 artwork */}
            <div className="absolute inset-0 bg-gradient-to-t from-[#060914]/92 via-[#060914]/45 to-[#060914]/15 sm:bg-gradient-to-r sm:from-[#060914]/88 sm:via-[#060914]/48 sm:to-[#060914]/10" />
          </div>
        ))}

        {/* Compact Content Overlay sized for 16:9 on mobile & PC */}
        <div className="relative z-20 flex flex-col justify-center sm:justify-center h-full px-4 pt-3 pb-9 sm:px-8 sm:py-8 md:px-10 max-w-[88%] sm:max-w-[74%]">
          <p className="text-[10px] sm:text-xs font-semibold tracking-wide text-indigo-300 mb-1 sm:mb-2">
            Verified Seller-Only Marketplace
          </p>
          <h1
            className="text-base leading-tight sm:text-2xl md:text-3xl font-bold text-white tracking-tight line-clamp-2"
            style={{ textWrap: 'balance' }}
          >
            {activeSlide.title}
          </h1>
          {activeSlide.subtitle && (
            <p className="mt-1 sm:mt-2 text-[11px] sm:text-sm text-slate-200/90 leading-snug sm:leading-relaxed max-w-md line-clamp-2">
              {activeSlide.subtitle}
            </p>
          )}
          {activeSlide.buttonText && (
            <div className="mt-2.5 sm:mt-5">
              <button
                type="button"
                onClick={handleBtnClick}
                className="inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3.5 py-1.5 sm:px-5 sm:py-2.5 rounded-xl brand-gradient text-white text-[11px] sm:text-xs font-bold hover:opacity-95 active:scale-[0.98] transition-all whitespace-nowrap cursor-pointer min-h-[32px] sm:min-h-[40px]"
              >
                {activeSlide.buttonText}
                <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Manual Slide Controls */}
        {count > 1 && (
          <>
            <button
              type="button"
              onClick={goPrev}
              aria-label="Previous slide"
              className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 z-30 w-8 h-8 rounded-full bg-black/45 hover:bg-purple-600/80 text-white border border-white/15 backdrop-blur-md items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Next slide"
              className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 z-30 w-8 h-8 rounded-full bg-black/45 hover:bg-purple-600/80 text-white border border-white/15 backdrop-blur-md items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            {/* Centered translucent pill indicator matching compact 16:9 banner style */}
            <div className="absolute bottom-2.5 sm:bottom-3.5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-black/45 border border-white/10 backdrop-blur-md">
              {slides.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  aria-label={`Slide ${idx + 1}`}
                  className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                    idx === safeIndex
                      ? 'w-5 sm:w-6 bg-white'
                      : 'w-1.5 bg-white/40 hover:bg-white/70'
                  }`}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
};
