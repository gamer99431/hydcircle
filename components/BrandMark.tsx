'use client';

import { useEffect, useState } from 'react';
import { BRAND_GLYPHS } from '@/lib/constants';

type BrandSize = 'sm' | 'md' | 'lg';

interface BrandMarkProps {
  onClick?: () => void;
  size?: BrandSize;
  showWordmark?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<
  BrandSize,
  {
    orbitBox: string;
    innerBox: string;
    textGlyph: string;
    emojiGlyph: string;
    wordmark: string;
  }
> = {
  sm: {
    orbitBox: 'w-9 h-9',
    innerBox: 'w-6.5 h-6.5 rounded-lg',
    textGlyph: 'text-[10px]',
    emojiGlyph: 'text-[13px]',
    wordmark: 'text-sm',
  },
  md: {
    orbitBox: 'w-10 h-10',
    innerBox: 'w-7 h-7 rounded-lg',
    textGlyph: 'text-[11px]',
    emojiGlyph: 'text-[14px]',
    wordmark: 'text-base',
  },
  lg: {
    orbitBox: 'w-12 h-12',
    innerBox: 'w-8.5 h-8.5 rounded-xl',
    textGlyph: 'text-xs',
    emojiGlyph: 'text-base',
    wordmark: 'text-xl',
  },
};

/**
 * Fixed-dimension animated HydCircle emblem:
 * - Orbiting dashed accent ring with glowing amber dot.
 * - Smoothly cycles through ['HC', '💻', '🍛', '🤝', '☕', '🎮'] with zero layout shift.
 */
export function BrandMark({
  onClick,
  size = 'md',
  showWordmark = true,
  className = '',
}: BrandMarkProps) {
  const [glyphIdx, setGlyphIdx] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setGlyphIdx((prev) => (prev + 1) % BRAND_GLYPHS.length);
    }, 2400);
    return () => window.clearInterval(timer);
  }, []);

  const glyph = BRAND_GLYPHS[glyphIdx];
  const isHcText = glyph === 'HC';
  const dims = SIZE_CLASSES[size];

  const content = (
    <>
      <span
        className={`relative ${dims.orbitBox} shrink-0 inline-flex items-center justify-center animate-hc-float`}
        aria-hidden="true"
      >
        {/* Rotating dashed orbit ring + amber satellite */}
        <span
          className="absolute inset-0 rounded-full border border-dashed animate-hc-orbit pointer-events-none"
          style={{ borderColor: 'color-mix(in srgb, var(--accent) 60%, transparent)' }}
        >
          <span
            className="absolute -top-1 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full"
            style={{
              backgroundColor: 'var(--accent)',
              boxShadow:
                '0 0 8px color-mix(in srgb, var(--accent) 70%, transparent)',
            }}
          />
        </span>

        {/* Fixed-size inner HC square */}
        <span
          className={`relative ${dims.innerBox} shrink-0 inline-flex items-center justify-center text-[var(--accent-contrast)] font-black select-none shadow-xs overflow-hidden`}
          style={{
            background:
              'linear-gradient(135deg, var(--accent), var(--brand-end))',
          }}
        >
          <span
            key={glyphIdx}
            data-testid="brand-glyph"
            className={`animate-hc-glyph-pop leading-none ${
              isHcText ? `${dims.textGlyph} tracking-tighter` : dims.emojiGlyph
            }`}
          >
            {glyph}
          </span>
        </span>
      </span>

      {showWordmark && (
        <span
          className={`hc-wordmark-gradient font-extrabold ${dims.wordmark} tracking-tight leading-none select-none`}
        >
          HydCircle
        </span>
      )}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label="HydCircle home and refresh feed"
        className={`min-h-[40px] inline-flex items-center gap-2 shrink-0 rounded-xl cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${className}`}
      >
        {content}
      </button>
    );
  }

  return (
    <span className={`inline-flex items-center gap-2 shrink-0 ${className}`}>
      {content}
    </span>
  );
}

export default BrandMark;
