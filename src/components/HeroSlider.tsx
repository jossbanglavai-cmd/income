import React, { useEffect, useState } from 'react';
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
      className="relative w-full overflow-hidden rounded-2xl md:rounded-3xl bg-[#060914] border border-slate-200/20 dark:border-indigo-500/20 soft-glow"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      aria-label="Featured marketplace announcements"
    >
      <div className="relative h-[380px] sm:h-[430px] lg:h-[470px] w-full">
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
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#060914]/95 via-[#060914]/70 to-[#060914]/20" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#060914]/85 via-transparent to-transparent" />
          </div>
        ))}

        {/* Content Overlay */}
        <div className="relative z-20 h-full flex flex-col justify-center px-6 sm:px-10 lg:px-14 max-w-3xl">
          <p className="text-xs sm:text-sm font-semibold tracking-wide text-indigo-300 mb-3">
            Verified Seller-Only Marketplace
          </p>
          <h1
            className="text-2xl sm:text-4xl lg:text-5xl font-bold text-white leading-[1.18] tracking-tight"
            style={{ textWrap: 'balance' }}
          >
            {activeSlide.title}
          </h1>
          {activeSlide.subtitle && (
            <p className="mt-4 text-sm sm:text-base text-slate-200/90 leading-relaxed max-w-xl">
              {activeSlide.subtitle}
            </p>
          )}
          <div className="mt-7 flex flex-wrap items-center gap-4">
            {activeSlide.buttonText && (
              <button
                onClick={handleBtnClick}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl brand-gradient text-white text-sm font-semibold hover:opacity-95 active:scale-[0.98] transition-all whitespace-nowrap cursor-pointer min-h-[44px]"
              >
                {activeSlide.buttonText}
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Manual Slide Controls */}
        {count > 1 && (
          <>
            <button
              type="button"
              onClick={() => setActiveIndex((prev) => (prev - 1 + count) % count)}
              aria-label="Previous slide"
              className="hidden sm:flex absolute left-4 top-1/2 -translate-y-1/2 z-30 w-10 h-10 rounded-full bg-black/45 hover:bg-black/70 text-white border border-white/15 backdrop-blur-md items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setActiveIndex((prev) => (prev + 1) % count)}
              aria-label="Next slide"
              className="hidden sm:flex absolute right-4 top-1/2 -translate-y-1/2 z-30 w-10 h-10 rounded-full bg-black/45 hover:bg-black/70 text-white border border-white/15 backdrop-blur-md items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>

            <div className="absolute bottom-5 left-6 sm:left-10 lg:left-14 z-30 flex items-center gap-2">
              {slides.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  aria-label={`Slide ${idx + 1}`}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    idx === safeIndex
                      ? 'w-8 bg-indigo-400'
                      : 'w-2 bg-white/35 hover:bg-white/60'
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
