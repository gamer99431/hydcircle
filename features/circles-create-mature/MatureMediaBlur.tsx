'use client';

import { useState } from 'react';
import type { MatureMediaBlurProps } from './types';

export const MATURE_MEDIA_REVEAL_LABEL = '18+ · Tap to reveal';

export function MatureMediaBlur({
  children,
  isMature,
  mature,
  blurMatureMedia,
  blur,
  className = '',
  label = MATURE_MEDIA_REVEAL_LABEL,
  onReveal,
}: MatureMediaBlurProps) {
  const [revealed, setRevealed] = useState(false);
  const matureFlag = isMature ?? mature ?? false;
  const shouldBlur = blurMatureMedia ?? blur ?? true;

  if (!matureFlag || !shouldBlur) {
    return (
      <div
        data-testid="mature-media-safe"
        data-mature-media={matureFlag ? 'unblurred' : 'safe'}
        className={className}
      >
        {children}
      </div>
    );
  }

  return (
    <div
      data-testid="mature-media-blur"
      data-revealed={revealed ? 'true' : 'false'}
      className={`relative overflow-hidden rounded-2xl ${className}`}
    >
      <div
        data-testid="mature-media-content"
        aria-hidden={revealed ? undefined : true}
        className={revealed ? '' : 'pointer-events-none select-none'}
        style={
          revealed
            ? undefined
            : {
                filter: 'blur(16px)',
                transform: 'scale(1.045)',
              }
        }
      >
        {children}
      </div>
      {!revealed && (
        <button
          type="button"
          data-testid="mature-media-reveal"
          aria-label="Reveal mature media"
          onClick={() => {
            setRevealed(true);
            onReveal?.();
          }}
          className="absolute inset-0 z-10 flex cursor-pointer items-center justify-center border-0 bg-black/20 p-2"
        >
          <span className="rounded-full border border-white/25 bg-black/80 px-3 py-1 text-[11px] font-semibold tracking-wide text-white backdrop-blur-sm">
            {label}
          </span>
        </button>
      )}
    </div>
  );
}

export default MatureMediaBlur;
