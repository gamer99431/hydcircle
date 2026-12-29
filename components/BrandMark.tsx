'use client';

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
    box: string;
    wordmark: string;
  }
> = {
  sm: {
    box: 'w-8 h-8 rounded-[9px]',
    wordmark: 'text-sm',
  },
  md: {
    box: 'w-9 h-9 rounded-[10px]',
    wordmark: 'text-base',
  },
  lg: {
    box: 'w-11 h-11 rounded-[12px]',
    wordmark: 'text-xl',
  },
};

/**
 * Canonical Radar Pulse brand emblem — locked identically on both Dark & Light themes:
 * solid #000000 rounded square, crisp #FFFFFF concentric arcs, and #2563EB live pulse dot.
 */
export function BrandMark({
  onClick,
  size = 'md',
  showWordmark = true,
  className = '',
}: BrandMarkProps) {
  const dims = SIZE_CLASSES[size];

  const content = (
    <>
      <span
        className={`relative ${dims.box} shrink-0 inline-flex items-center justify-center overflow-hidden bg-[#000000] ring-1 ring-white/15`}
        aria-hidden={showWordmark}
      >
        <svg
          viewBox="0 0 128 128"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="h-full w-full"
          role="img"
          aria-label="CityCircle"
        >
          <title>CityCircle</title>
          <rect width="128" height="128" fill="#000000" />
          <path
            d="M 103.5 55.2 A 40 40 0 1 1 72.8 24.5"
            stroke="#FFFFFF"
            strokeWidth="7.5"
            strokeLinecap="round"
          />
          <path
            d="M 90.2 58.6 A 27 27 0 1 1 69.4 37.8"
            stroke="#FFFFFF"
            strokeWidth="7.5"
            strokeLinecap="round"
          />
          <path
            d="M 77.1 61.9 A 14 14 0 1 1 66.1 50.9"
            stroke="#FFFFFF"
            strokeWidth="7.5"
            strokeLinecap="round"
          />
          <circle cx="92" cy="36" r="9.5" fill="#2563EB" />
        </svg>
      </span>

      {showWordmark && (
        <span
          className={`font-extrabold ${dims.wordmark} tracking-tight leading-none text-[var(--text)] select-none`}
        >
          CityCircle
        </span>
      )}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label="CityCircle home and refresh feed"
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
