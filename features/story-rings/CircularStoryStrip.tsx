'use client';

import { Plus } from 'lucide-react';
import { useState } from 'react';
import {
  RING_GAP_DARK,
  RING_GAP_LIGHT,
  SEEN_RING_DARK,
  SEEN_RING_LIGHT,
  UNSEEN_RING_GRADIENT,
  type StoryItem,
  type StoryRingUser,
} from './types';

export interface CircularStoryStripProps<TStory extends StoryItem = StoryItem> {
  rings: readonly StoryRingUser<TStory>[];
  onSelectRing: (ring: StoryRingUser<TStory>) => void;
  onAddStory?: () => void;
  ariaLabel?: string;
  colorScheme?: 'dark' | 'light';
  className?: string;
}

interface StoryRingBubbleProps<TStory extends StoryItem = StoryItem> {
  ring: StoryRingUser<TStory>;
  seenColor: string;
  gapColor: string;
  onSelectRing: (ring: StoryRingUser<TStory>) => void;
  onAddStory?: () => void;
}

function StoryRingBubble<TStory extends StoryItem = StoryItem>({
  ring,
  seenColor,
  gapColor,
  onSelectRing,
  onAddStory,
}: StoryRingBubbleProps<TStory>) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showImage = Boolean(ring.avatarUrl && failedUrl !== ring.avatarUrl);
  const showAddBadge = ring.isCurrentUser && !ring.hasActiveStories;

  const ringStyle =
    ring.ringState === 'unseen'
      ? { background: UNSEEN_RING_GRADIENT }
      : ring.ringState === 'seen'
        ? { background: seenColor }
        : undefined;

  const accessibleLabel = showAddBadge
    ? 'Add to your story'
    : ring.isCurrentUser
      ? `View your story (${ring.hasUnseen ? 'unseen' : 'seen'})`
      : `View @${ring.username}'s story (${ring.hasUnseen ? 'unseen' : 'seen'})`;

  const handleClick = () => {
    if (showAddBadge) {
      if (onAddStory) {
        onAddStory();
      } else {
        onSelectRing(ring);
      }
      return;
    }
    onSelectRing(ring);
  };

  return (
    <div
      role="listitem"
      data-testid={`story-ring-item-${ring.isCurrentUser ? 'self' : ring.authorId}`}
      data-ring-state={ring.ringState}
      data-has-unseen={String(ring.hasUnseen)}
      className="flex shrink-0 snap-start flex-col items-center gap-1.5"
    >
      <div className="relative h-16 w-16 shrink-0">
        <button
          type="button"
          onClick={handleClick}
          aria-label={accessibleLabel}
          data-testid={`story-ring-button-${ring.isCurrentUser ? 'self' : ring.authorId}`}
          data-ring-state={ring.ringState}
          style={ringStyle}
          className={`flex h-16 w-16 items-center justify-center rounded-full p-[2.5px] transition-transform duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg)] cursor-pointer ${
            ring.ringState === 'empty'
              ? 'border border-[var(--border)] bg-transparent'
              : ''
          }`}
        >
          <span
            style={{ backgroundColor: gapColor }}
            className="flex h-full w-full items-center justify-center rounded-full p-[2px]"
          >
            <span className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-[var(--surface-2)] text-xl select-none">
              {showImage && ring.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={ring.avatarUrl}
                  alt={
                    ring.isCurrentUser
                      ? 'Your story avatar'
                      : `@${ring.username} avatar`
                  }
                  onError={() => setFailedUrl(ring.avatarUrl)}
                  className="h-full w-full rounded-full object-cover"
                />
              ) : (
                <span>{ring.avatarIcon || '🦊'}</span>
              )}
            </span>
          </span>
        </button>

        {showAddBadge && (
          <span
            data-testid="story-ring-add-badge"
            aria-hidden="true"
            style={{ boxShadow: `0 0 0 2px ${gapColor}` }}
            className="pointer-events-none absolute bottom-0 right-0 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--text)] text-[var(--bg)]"
          >
            <Plus className="h-3 w-3 stroke-[3]" />
          </span>
        )}
      </div>

      <span
        data-testid={`story-ring-label-${ring.isCurrentUser ? 'self' : ring.authorId}`}
        className={`w-[70px] truncate text-center text-[11px] leading-tight ${
          ring.hasUnseen
            ? 'font-semibold text-[var(--text)]'
            : 'font-medium text-[var(--text-muted)]'
        }`}
      >
        {ring.displayLabel}
      </span>
    </div>
  );
}

export function CircularStoryStrip<TStory extends StoryItem = StoryItem>({
  rings,
  onSelectRing,
  onAddStory,
  ariaLabel = 'Stories',
  colorScheme,
  className = '',
}: CircularStoryStripProps<TStory>) {
  const seenColor =
    colorScheme === 'light'
      ? SEEN_RING_LIGHT
      : colorScheme === 'dark'
        ? SEEN_RING_DARK
        : `var(--story-ring-seen, ${SEEN_RING_DARK})`;

  const gapColor =
    colorScheme === 'light'
      ? RING_GAP_LIGHT
      : colorScheme === 'dark'
        ? RING_GAP_DARK
        : `var(--story-ring-gap, var(--bg, ${RING_GAP_DARK}))`;

  return (
    <div
      role="list"
      aria-label={ariaLabel}
      data-testid="circular-story-strip"
      className={`flex w-full items-start gap-3.5 overflow-x-auto no-scrollbar [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden [-webkit-overflow-scrolling:touch] [scroll-snap-type:x_proximity] px-0.5 py-1 ${className}`.trim()}
    >
      {rings.map((ring) => (
        <StoryRingBubble
          key={ring.authorId}
          ring={ring}
          seenColor={seenColor}
          gapColor={gapColor}
          onSelectRing={onSelectRing}
          onAddStory={onAddStory}
        />
      ))}
    </div>
  );
}
