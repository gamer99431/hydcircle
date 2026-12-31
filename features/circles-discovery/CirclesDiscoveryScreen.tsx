'use client';

import {
  useEffect,
  useRef,
  type CSSProperties,
} from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ChevronRight, Plus, Search, X } from 'lucide-react';
import { useAppBackLayer } from '@/lib/use-app-history';
import { useBodyScrollLock } from '@/lib/use-body-scroll-lock';
import { formatMemberCount } from './interestScorer';
import type {
  CirclesDiscoveryScreenProps,
  DiscoveryCircle,
  SuggestedCircle,
} from './types';
import { useCirclesDiscovery } from './useCirclesDiscovery';

export const circlesDiscoveryTheme = {
  '--bg': '#000000',
  '--surface': '#000000',
  '--surface-2': '#0a0a0a',
  '--border': 'rgba(255, 255, 255, 0.12)',
  '--text': '#ffffff',
  '--text-muted': '#a1a1aa',
  '--accent': '#ffffff',
  '--accent-soft': 'rgba(255, 255, 255, 0.1)',
  '--accent-text': '#ffffff',
  '--accent-contrast': '#000000',
  colorScheme: 'dark',
} as CSSProperties;

function circleMonogram(circle: DiscoveryCircle): string {
  const source = circle.name || circle.slug || 'C';
  const match = source.match(/[a-z0-9]/i);
  return (match?.[0] ?? 'C').toUpperCase();
}

function CircleAvatar({ circle }: { circle: DiscoveryCircle }) {
  const avatarUrl = circle.avatar_url || circle.image_url;
  if (avatarUrl) {
    return (
      <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--accent-soft)]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={avatarUrl} alt="" className="h-full w-full object-cover" />
      </span>
    );
  }
  return (
    <span
      aria-hidden="true"
      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[14px] font-semibold uppercase text-[var(--text)]"
    >
      {circleMonogram(circle)}
    </span>
  );
}

function memberCountLabel(count: number): string {
  const formatted = formatMemberCount(count);
  return `${formatted} ${Math.max(0, Math.floor(count)) === 1 ? 'member' : 'members'}`;
}

export function JoinedCircleRow({
  circle,
  onOpen,
}: {
  circle: DiscoveryCircle;
  onOpen: (circle: DiscoveryCircle) => void;
}) {
  return (
    <button
      type="button"
      data-testid={`joined-circle-${circle.slug}`}
      data-result-kind="joined-circle"
      onClick={() => onOpen(circle)}
      className="flex w-full cursor-pointer items-center gap-3 border-0 bg-transparent px-1 py-3 text-left outline-none transition-opacity hover:opacity-80 focus-visible:opacity-80 active:opacity-70"
    >
      <CircleAvatar circle={circle} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold leading-tight text-[var(--text)]">
          {circle.name}
        </span>
        <span className="mt-1 block text-[12px] leading-tight text-[var(--text-muted)]">
          {memberCountLabel(circle.member_count)}
        </span>
      </span>
      <ChevronRight
        aria-hidden="true"
        className="h-4 w-4 shrink-0 text-[var(--text-muted)]"
      />
    </button>
  );
}

export function SuggestedCircleRow({
  circle,
  pending = false,
  onOpen,
  onToggleMembership,
}: {
  circle: SuggestedCircle;
  pending?: boolean;
  onOpen: (circle: DiscoveryCircle) => void;
  onToggleMembership: (circle: DiscoveryCircle) => void;
}) {
  const joined = circle.isJoined === true;
  return (
    <article
      data-testid={`suggested-circle-${circle.slug}`}
      data-result-kind="suggested-circle"
      className="flex w-full items-center gap-3 border-0 bg-transparent px-1 py-3"
    >
      <button
        type="button"
        data-testid={`suggested-circle-open-${circle.slug}`}
        onClick={() => onOpen(circle)}
        className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 border-0 bg-transparent text-left outline-none transition-opacity hover:opacity-80 focus-visible:opacity-80 active:opacity-70"
      >
        <CircleAvatar circle={circle} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold leading-tight text-[var(--text)]">
            {circle.name}
          </span>
          {circle.description && (
            <span className="mt-0.5 block truncate text-[12.5px] leading-tight text-[var(--text-muted)]">
              {circle.description}
            </span>
          )}
          <span className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] leading-tight text-[var(--text-muted)]">
            <span className="tabular-nums">
              {memberCountLabel(circle.member_count)}
            </span>
            {circle.reason && (
              <span
                data-testid={`suggestion-reason-${circle.slug}`}
                className="text-[11.5px] text-[var(--text-muted)] opacity-80"
              >
                · {circle.reason}
              </span>
            )}
          </span>
        </span>
      </button>
      <button
        type="button"
        data-testid={`circle-join-btn-${circle.slug}`}
        aria-pressed={joined}
        disabled={pending}
        onClick={() => onToggleMembership(circle)}
        className={`inline-flex min-h-[32px] shrink-0 cursor-pointer items-center justify-center rounded-full px-3.5 text-[12px] font-semibold transition disabled:opacity-60 ${
          joined
            ? 'border-0 bg-transparent text-[var(--text-muted)]'
            : 'border border-[var(--border)] bg-transparent text-[var(--text)] hover:bg-[var(--accent-soft)]'
        }`}
      >
        {joined ? 'Joined' : 'Join'}
      </button>
    </article>
  );
}

export function CircleSearchResultRow({
  circle,
  onSelect,
}: {
  circle: DiscoveryCircle;
  onSelect: (circle: DiscoveryCircle) => void;
}) {
  return (
    <button
      type="button"
      data-testid={`circles-search-result-${circle.slug}`}
      data-result-kind="circle-search-result"
      onClick={() => onSelect(circle)}
      className="flex w-full cursor-pointer items-center gap-3 border-0 bg-transparent px-1 py-2.5 text-left outline-none transition-opacity hover:opacity-80 focus-visible:opacity-80 active:opacity-70"
    >
      <CircleAvatar circle={circle} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold leading-tight text-[var(--text)]">
          {circle.name}
        </span>
        <span className="mt-0.5 block truncate text-[12.5px] leading-tight text-[var(--text-muted)]">
          {memberCountLabel(circle.member_count)}
          {circle.category ? ` · ${circle.category}` : ''}
        </span>
      </span>
      <ChevronRight
        aria-hidden="true"
        className="h-4 w-4 shrink-0 text-[var(--text-muted)]"
      />
    </button>
  );
}

function DiscoverySkeleton() {
  return (
    <div
      data-testid="circles-discovery-skeleton"
      aria-hidden="true"
      className="space-y-1 py-2 motion-reduce:animate-none"
    >
      {[0, 1, 2].map((item) => (
        <div key={item} className="flex items-center gap-3 px-1 py-3">
          <span className="h-11 w-11 shrink-0 animate-pulse rounded-full bg-[var(--accent-soft)]" />
          <span className="min-w-0 flex-1 space-y-1.5">
            <span className="block h-3 w-36 animate-pulse rounded-full bg-[var(--accent-soft)]" />
            <span className="block h-2.5 w-24 animate-pulse rounded-full bg-[var(--accent-soft)]" />
          </span>
        </div>
      ))}
    </div>
  );
}

function SearchSkeleton() {
  return (
    <div
      data-testid="circles-search-skeleton"
      aria-hidden="true"
      className="space-y-1 pt-2 motion-reduce:animate-none"
    >
      {[0, 1, 2].map((item) => (
        <div key={item} className="flex items-center gap-3 px-1 py-2.5">
          <span className="h-11 w-11 shrink-0 animate-pulse rounded-full bg-[var(--accent-soft)]" />
          <span className="min-w-0 flex-1 space-y-1.5">
            <span className="block h-3 w-32 animate-pulse rounded-full bg-[var(--accent-soft)]" />
            <span className="block h-2.5 w-20 animate-pulse rounded-full bg-[var(--accent-soft)]" />
          </span>
        </div>
      ))}
    </div>
  );
}

export function CirclesDiscoveryScreen(
  props: CirclesDiscoveryScreenProps
) {
  const { onCreateCircle, onRequestPrivateJoin, ...hookOptions } = props;
  const discovery = useCirclesDiscovery(hookOptions);
  const { closeSearch, searchOpen } = discovery;
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useBodyScrollLock(searchOpen);
  useAppBackLayer({
    kind: 'circles-discovery-search',
    active: searchOpen,
    onClose: closeSearch,
  });

  useEffect(() => {
    if (!searchOpen) return;
    const focusTimer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 30);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeSearch();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [closeSearch, searchOpen]);

  const overlay = discovery.searchOpen
    ? createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Search circles"
          data-testid="circles-search-overlay"
          className="cc-panel fixed inset-0 z-40 flex h-[100dvh] w-full flex-col bg-[var(--bg)] text-[var(--text)]"
        >
          <div className="shrink-0 safe-pt safe-px">
            <div className="mx-auto flex w-full max-w-2xl items-center gap-1.5 px-3 py-3 sm:px-4">
              <button
                type="button"
                onClick={discovery.closeSearch}
                aria-label="Close circle search"
                data-testid="circles-search-close"
                className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-[var(--text)] transition-opacity hover:opacity-70 active:opacity-60"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <div className="relative flex min-w-0 flex-1 items-center">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-1 h-4 w-4 text-[var(--text-muted)]"
                />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={discovery.searchQuery}
                  onInput={(event) =>
                    discovery.setSearchQuery(event.currentTarget.value)
                  }
                  placeholder="Search circles"
                  aria-label="Search circles"
                  data-testid="circles-search-input"
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  className="min-h-[42px] w-full border-0 bg-transparent pl-7 pr-8 text-[15px] font-medium tracking-tight text-[var(--text)] outline-none placeholder:text-[var(--text-muted)]"
                />
                {discovery.searchQuery.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      discovery.clearSearchQuery();
                      searchInputRef.current?.focus();
                    }}
                    aria-label="Clear circle search"
                    data-testid="circles-search-clear"
                    className="absolute right-0 inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-[var(--text-muted)] transition-opacity hover:opacity-80 active:opacity-60"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto overscroll-contain safe-pb">
            <div className="mx-auto w-full max-w-2xl px-3 pb-10 sm:px-4">
              {discovery.searchLoading && <SearchSkeleton />}

              {!discovery.searchLoading &&
                discovery.sanitizedSearchQuery &&
                discovery.searchResults.length === 0 && (
                  <div
                    data-testid="circles-search-empty"
                    className="px-1 pt-10 text-center"
                  >
                    <p className="text-[14px] font-medium text-[var(--text-muted)]">
                      {discovery.searchError ??
                        `No circles found for "${discovery.sanitizedSearchQuery}"`}
                    </p>
                  </div>
                )}

              {!discovery.searchLoading &&
                discovery.searchResults.length > 0 && (
                  <ul
                    data-testid="circles-search-results"
                    className="m-0 list-none p-0 pt-1"
                  >
                    {discovery.searchResults.map((circle) => (
                      <li key={circle.id}>
                        <CircleSearchResultRow
                          circle={circle}
                          onSelect={discovery.selectSearchCircle}
                        />
                      </li>
                    ))}
                  </ul>
                )}

              {!discovery.searchLoading &&
                !discovery.sanitizedSearchQuery && (
                  <p
                    data-testid="circles-search-hint"
                    className="px-1 pt-8 text-center text-[13px] text-[var(--text-muted)]"
                  >
                    Search circles in {discovery.cityName}
                  </p>
                )}
            </div>
          </div>
        </div>,
        document.body
      )
    : null;

  return (
    <section
      aria-label="My Circles"
      data-testid="circles-discovery-screen"
      className="space-y-6 text-[var(--text)]"
    >
      <header
        data-testid="circles-discovery-header"
        className="flex items-center justify-between gap-3"
      >
        <h1 className="text-xl font-extrabold tracking-tight text-[var(--text)]">
          My Circles
        </h1>
        <div className="flex items-center gap-0.5">
          {onCreateCircle && (
            <button
              type="button"
              data-testid="circles-create-btn"
              aria-label="Create Circle"
              onClick={onCreateCircle}
              className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-full border-0 bg-transparent px-2.5 text-[12px] font-medium text-[var(--text-muted)] transition-opacity hover:text-[var(--text)] hover:opacity-90"
            >
              <Plus className="h-4 w-4" />
              <span>Create</span>
            </button>
          )}
          <button
            type="button"
            data-testid="circles-search-btn"
            aria-label="Search circles"
            onClick={discovery.openSearch}
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-[var(--text)] transition-opacity hover:bg-[var(--accent-soft)] hover:opacity-90 active:opacity-70"
          >
            <Search className="h-[18px] w-[18px]" />
          </button>
        </div>
      </header>

      {discovery.loading ? (
        <DiscoverySkeleton />
      ) : (
        <>
          <section
            aria-labelledby="my-circles-heading"
            data-testid="my-circles-section"
            className="space-y-0.5"
          >
            <h2
              id="my-circles-heading"
              className="px-1 pb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]"
            >
              Joined Circles
            </h2>
            {discovery.joinedCircles.length === 0 ? (
              <p
                data-testid="my-circles-empty"
                className="px-1 py-4 text-[13px] leading-relaxed text-[var(--text-muted)]"
              >
                You haven&apos;t joined any circles yet — explore local picks
                below.
              </p>
            ) : (
              <ul className="m-0 list-none p-0">
                {discovery.joinedCircles.map((circle) => (
                  <li key={circle.id}>
                    <JoinedCircleRow
                      circle={circle}
                      onOpen={discovery.openCircle}
                    />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section
            aria-labelledby="suggested-circles-heading"
            data-testid="suggested-circles-section"
            className="space-y-0.5"
          >
            <h2
              id="suggested-circles-heading"
              className="px-1 pb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]"
            >
              Suggested for You
            </h2>
            {discovery.suggestedCircles.length === 0 ? (
              <p
                data-testid="suggested-circles-empty"
                className="px-1 py-4 text-[13px] leading-relaxed text-[var(--text-muted)]"
              >
                No circle suggestions right now — check back soon.
              </p>
            ) : (
              <ul className="m-0 list-none p-0">
                {discovery.suggestedCircles.map((circle) => (
                  <li key={circle.id}>
                    <SuggestedCircleRow
                      circle={circle}
                      pending={discovery.isPending(circle.id)}
                      onOpen={discovery.openCircle}
                      onToggleMembership={(target) => {
                        if (target.isJoined) {
                          void discovery.leaveCircle(target);
                        } else if (
                          target.visibility === 'private' &&
                          onRequestPrivateJoin
                        ) {
                          onRequestPrivateJoin(target);
                        } else {
                          void discovery.joinCircle(target);
                        }
                      }}
                    />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      {discovery.mutationError && (
        <p
          role="status"
          data-testid="circles-discovery-notice"
          className="px-1 text-[12px] text-[var(--text-muted)]"
        >
          {discovery.mutationError}
        </p>
      )}

      {overlay}
    </section>
  );
}

export default CirclesDiscoveryScreen;
