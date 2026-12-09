'use client';

import { useEffect, useState } from 'react';

export const BRAND_GLYPHS = ['HC', '💻', '🍛', '🤝', '☕', '🎮'] as const;

interface BrandMarkProps {
  showWordmark?: boolean;
  className?: string;
}

/**
 * Animated HydCircle badge:
 * - Gently floating square HC badge inside a rotating dashed orbit ring + glowing amber dot.
 * - Cycles every 2.4s through ['HC', '💻', '🍛', '🤝', '☕', '🎮'] with a short pop animation.
 * - Shimmering HydCircle wordmark tuned to the active theme's accent variables.
 */
export function BrandMark({
  showWordmark = true,
  className = '',
}: BrandMarkProps) {
  const [glyphIndex, setGlyphIndex] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setGlyphIndex((prev) => (prev + 1) % BRAND_GLYPHS.length);
    }, 2400);
    return () => window.clearInterval(timer);
  }, []);

  const currentGlyph = BRAND_GLYPHS[glyphIndex];
  const isTextGlyph = currentGlyph === 'HC';

  return (
    <span className={`inline-flex items-center gap-2 shrink-0 ${className}`}>
      {/* Fixed-size floating orbit wrapper prevents layout shift */}
      <span
        className="relative w-10 h-10 shrink-0 inline-flex items-center justify-center hc-brand-float"
        aria-hidden="true"
      >
        {/* Rotating dashed orbit ring + glowing amber satellite dot */}
        <span className="absolute inset-0 rounded-full border border-dashed border-[var(--hc-accent)]/60 hc-orbit-spin pointer-events-none">
          <span
            className="absolute -top-1 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-amber-400"
            style={{ boxShadow: '0 0 8px rgba(251, 191, 36, 0.95)' }}
          />
        </span>

        {/* Square HC / community glyph badge */}
        <span
          className="relative w-7 h-7 rounded-lg flex items-center justify-center text-white font-black shadow-xs select-none overflow-hidden"
          style={{
            background:
              'linear-gradient(135deg, var(--hc-accent), color-mix(in srgb, var(--hc-accent) 72%, #f59e0b))',
          }}
        >
          <span
            key={glyphIndex}
            data-testid="brand-glyph"
            className={`hc-glyph-pop leading-none ${
              isTextGlyph ? 'text-[11px] tracking-tighter' : 'text-[14px]'
            }`}
          >
            {currentGlyph}
          </span>
        </span>
      </span>

      {showWordmark && (
        <span className="hc-wordmark-shimmer font-extrabold text-base tracking-tight leading-none select-none">
          HydCircle
        </span>
      )}
    </span>
  );
}
