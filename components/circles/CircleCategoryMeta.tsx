'use client';

import {
  Bike,
  Briefcase,
  Calendar,
  Coffee,
  Layers,
  Sparkles,
  Trophy,
} from 'lucide-react';
import type { CircleCategoryFilter } from '@/lib/circles';
import type { CircleCategory } from '@/lib/types';

export function CircleCategoryIcon({
  category,
  className = 'h-3.5 w-3.5',
}: {
  category: CircleCategory | CircleCategoryFilter;
  className?: string;
}) {
  switch (category) {
    case 'Bike Rides':
      return <Bike className={className} />;
    case 'Events':
      return <Calendar className={className} />;
    case 'Parties':
      return <Sparkles className={className} />;
    case 'Companies & Jobs':
      return <Briefcase className={className} />;
    case 'Sports':
      return <Trophy className={className} />;
    case 'Food & Chai':
      return <Coffee className={className} />;
    default:
      return <Layers className={className} />;
  }
}

/**
 * Crisp concentric Circles symbol for Bottom Navigation Slot 2 & Desktop Header.
 */
export function CirclesNavIcon({
  active = false,
  className = 'h-6 w-6',
}: {
  active?: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <circle
        cx="12"
        cy="12"
        r="9.25"
        stroke="currentColor"
        strokeWidth={active ? 2.25 : 2}
      />
      <circle
        cx="12"
        cy="12"
        r="5.5"
        stroke="currentColor"
        strokeWidth={active ? 2.25 : 2}
      />
      <circle
        cx="12"
        cy="12"
        r={active ? 2.3 : 1.9}
        fill="currentColor"
      />
    </svg>
  );
}

/**
 * Clean, modern paper-plane / direct-message arrow icon (2px stroke)
 * matching the 5-icon OLED bottom navigation bar.
 */
export function DirectMessageNavIcon({
  active = false,
  className = 'h-6 w-6',
}: {
  active?: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill={active ? 'currentColor' : 'none'}
      aria-hidden="true"
      className={className}
    >
      <path
        d="M21.4 3.4a.85.85 0 0 0-1.08-.24L2.95 10.35a.85.85 0 0 0 .06 1.6l7.15 2.42 4.35-4.35-3.32 4.92 2.42 6.08a.85.85 0 0 0 1.59-.02L21.66 4.46a.85.85 0 0 0-.26-1.06Z"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
