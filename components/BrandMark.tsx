'use client';

interface BrandMarkProps {
  size?: number;
  className?: string;
}

/**
 * Crisp transparent HC + Charminar + Circuit vector emblem.
 * Automatically adapts to Light Mode, Dark Mode, and all 4 HydCircle color palettes.
 */
export function BrandMark({ size = 34, className = '' }: BrandMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 128 128"
      fill="none"
      aria-label="HydCircle logo mark"
      className={className}
    >
      <circle
        cx="64"
        cy="64"
        r="58"
        stroke="var(--hc-accent)"
        strokeWidth="4"
        strokeDasharray="18 8"
        opacity="0.45"
      />
      {/* Charminar Minarets */}
      <path d="M40 24 L43 16 L46 24 V44 H40 Z" fill="var(--hc-accent)" />
      <rect x="38" y="30" width="10" height="3" rx="1.5" fill="var(--hc-accent)" />
      <rect x="38" y="38" width="10" height="3" rx="1.5" fill="var(--hc-accent)" />
      <path d="M82 24 L85 16 L88 24 V44 H82 Z" fill="var(--hc-accent)" />
      <rect x="80" y="30" width="10" height="3" rx="1.5" fill="var(--hc-accent)" />
      <rect x="80" y="38" width="10" height="3" rx="1.5" fill="var(--hc-accent)" />
      {/* Bold H with Charminar Arch */}
      <path
        d="M22 44 H36 V60 H52 V44 H64 V100 H52 V76 C52 70 46 66 44 65 C42 66 36 70 36 76 V100 H22 V44 Z"
        fill="var(--hc-accent)"
      />
      {/* Bold C */}
      <path
        d="M106 54 C99 45 86 42 75 48 C64 54 60 68 64 81 C68 94 82 102 96 98 C101 96 105 93 108 89 L99 81 C95 86 87 88 81 84 C75 80 73 71 77 64 C81 57 91 55 98 62 L106 54 Z"
        fill="var(--hc-accent)"
      />
      {/* Circuit trace nodes */}
      <circle cx="29" cy="54" r="3" fill="var(--hc-surface)" />
      <circle cx="58" cy="54" r="3" fill="var(--hc-surface)" />
      <circle cx="96" cy="56" r="3" fill="var(--hc-surface)" />
      <circle cx="96" cy="88" r="3" fill="var(--hc-surface)" />
      <circle cx="71" cy="72" r="3" fill="var(--hc-surface)" />
      <path
        d="M84 72 H107"
        stroke="var(--hc-accent)"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <circle cx="109" cy="72" r="4" fill="var(--hc-accent)" />
    </svg>
  );
}
