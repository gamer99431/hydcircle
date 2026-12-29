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
        strokeWidth={active ? 2.25 : 1.8}
      />
      <circle
        cx="12"
        cy="12"
        r="5.5"
        stroke="currentColor"
        strokeWidth={active ? 2.25 : 1.8}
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
