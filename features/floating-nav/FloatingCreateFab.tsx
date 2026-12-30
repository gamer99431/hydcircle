'use client';

import { Plus } from 'lucide-react';
import { glass } from './FloatingGlassNav';
import type { FloatingCreateFabProps } from './types';

export function FloatingCreateFab({ onOpenCreate }: FloatingCreateFabProps) {
  return (
    <button
      type="button"
      aria-label="Create post or story"
      aria-haspopup="dialog"
      onClick={onOpenCreate}
      className={`pointer-events-auto absolute bottom-[68px] right-[calc(12.5%_-_17px)] grid size-[48px] cursor-pointer place-items-center transition-transform duration-180 active:scale-95 motion-reduce:transition-none ${glass}`}
    >
      <Plus aria-hidden size={25} strokeWidth={2} />
    </button>
  );
}
