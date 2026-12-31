'use client';

import {
  useEffect,
  useRef,
  type CSSProperties,
  type FocusEvent,
} from 'react';
import { ArrowLeft, ChevronRight, Search, X } from 'lucide-react';
import UserAvatar from '@/components/UserAvatar';
import { CloudedBlackTick } from '@/features/profile-and-posts';
import { useAppBackLayer } from '@/lib/use-app-history';
import { useBodyScrollLock } from '@/lib/use-body-scroll-lock';
import {
  formatMemberCount,
  searchHome,
} from './searchService';
import type {
  HomeSearchOverlayProps,
  SearchCircleResult,
  SearchUserResult,
} from './types';
import { useHomeSearch } from './useHomeSearch';

export const homeSearchTheme = {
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

interface SearchRowProps<T> {
  item: T;
  onSelect: (item: T) => void;
}

export function SearchUserRow({
  item: user,
  onSelect,
}: SearchRowProps<SearchUserResult>) {
  return (
    <button
      type="button"
      data-testid={`home-search-user-${user.username}`}
      data-result-kind="user"
      onClick={() => onSelect(user)}
      className="flex w-full cursor-pointer items-center gap-3 border-0 bg-transparent px-1 py-2.5 text-left outline-none transition-opacity hover:opacity-80 focus-visible:opacity-80 active:opacity-70"
    >
      <UserAvatar
        avatarUrl={user.avatarUrl}
        avatarIcon={user.avatarIcon}
        username={user.username}
        size="md"
      />
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-[15px] font-semibold leading-tight text-[var(--text)]">
            {user.displayName}
          </span>
          <CloudedBlackTick
            followerCount={user.followerCount}
            isBlackTickVerified={user.isBlackTickVerified}
          />
        </span>
        <span className="mt-0.5 block truncate text-[13px] leading-tight text-[var(--text-muted)]">
          @{user.username}
        </span>
      </span>
    </button>
  );
}

export function SearchCircleRow({
  item: circle,
  onSelect,
}: SearchRowProps<SearchCircleResult>) {
  return (
    <button
      type="button"
      data-testid={`home-search-circle-${circle.slug}`}
      data-result-kind="circle"
      onClick={() => onSelect(circle)}
      className="flex w-full cursor-pointer items-center gap-3 border-0 bg-transparent px-1 py-2.5 text-left outline-none transition-opacity hover:opacity-80 focus-visible:opacity-80 active:opacity-70"
    >
      {circle.avatarUrl ? (
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--surface-2)]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={circle.avatarUrl}
            alt=""
            className="h-full w-full object-cover"
          />
        </span>
      ) : (
        <span
          aria-hidden="true"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[13px] font-semibold uppercase text-[var(--text)]"
        >
          {circle.monogram}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold leading-tight text-[var(--text)]">
          {circle.name}
        </span>
        <span className="mt-0.5 block truncate text-[13px] leading-tight text-[var(--text-muted)]">
          {formatMemberCount(circle.memberCount)}
        </span>
      </span>
      <span className="shrink-0 text-[12px] font-medium text-[var(--text-muted)]">
        {circle.isJoined ? 'Joined' : 'Join'}
      </span>
      <ChevronRight
        aria-hidden="true"
        className="h-4 w-4 shrink-0 text-[var(--text-muted)]"
      />
    </button>
  );
}

function SearchSkeleton() {
  return (
    <div
      data-testid="home-search-skeleton"
      aria-hidden="true"
      className="space-y-0.5 pt-2 motion-reduce:animate-none"
    >
      {[0, 1, 2, 3].map((item) => (
        <div key={item} className="flex items-center gap-3 px-1 py-2.5">
          <span className="h-10 w-10 shrink-0 animate-pulse rounded-full bg-[var(--accent-soft)]" />
          <span className="min-w-0 flex-1 space-y-1.5">
            <span className="block h-3 w-32 animate-pulse rounded-full bg-[var(--accent-soft)]" />
            <span className="block h-2.5 w-20 animate-pulse rounded-full bg-[var(--accent-soft)]" />
          </span>
        </div>
      ))}
    </div>
  );
}

export function HomeSearchOverlay({
  open = true,
  initialQuery = '',
  activeCity,
  currentUserId,
  blockedIds,
  profiles,
  circles,
  circleMembers,
  follows,
  showMatureContent,
  viewer,
  limitPerSection,
  isLocalPreview,
  client,
  search = searchHome,
  onClose,
  onSelectUser,
  onSelectCircle,
}: HomeSearchOverlayProps) {
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const {
    query,
    setQuery,
    clearQuery,
    sanitizedQuery,
    results,
    loading,
    setFocused,
    recentSearches,
    showRecent,
    applyRecent,
    removeRecent,
    clearRecent,
    selectUser,
    selectCircle,
  } = useHomeSearch({
    open,
    initialQuery,
    activeCity,
    currentUserId,
    blockedIds,
    profiles,
    circles,
    circleMembers,
    follows,
    showMatureContent,
    viewer,
    limitPerSection,
    isLocalPreview,
    client,
    search,
    onSelectUser,
    onSelectCircle,
  });

  useBodyScrollLock(Boolean(open));
  useAppBackLayer({
    kind: 'home-search',
    active: Boolean(open),
    onClose,
  });

  useEffect(() => {
    if (!open) return;
    const focusTimer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 30);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const hasResults = results.users.length > 0 || results.circles.length > 0;
  const showRecentList = showRecent && recentSearches.length > 0;

  function handleInputBlur(event: FocusEvent<HTMLInputElement>) {
    const nextTarget = event.relatedTarget as Node | null;
    if (nextTarget && overlayRef.current?.contains(nextTarget)) return;
    setFocused(false);
  }

  function handleUserSelect(user: SearchUserResult) {
    selectUser(user);
    onClose();
  }

  function handleCircleSelect(circle: SearchCircleResult) {
    selectCircle(circle);
    onClose();
  }

  return (
    <div
      ref={overlayRef}
      role="dialog"
      aria-modal="true"
      aria-label="Search CityCircle"
      data-testid="home-search-overlay"
      style={homeSearchTheme}
      className="cc-panel fixed inset-0 z-40 flex h-[100dvh] w-full flex-col bg-[var(--bg)] text-[var(--text)]"
    >
      <div className="shrink-0 safe-pt safe-px">
        <div className="mx-auto flex w-full max-w-2xl items-center gap-1.5 px-3 py-3 sm:px-4">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            data-testid="home-search-close"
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
              ref={inputRef}
              type="text"
              value={query}
              onInput={(event) => setQuery(event.currentTarget.value)}
              onFocus={() => setFocused(true)}
              onBlur={handleInputBlur}
              placeholder="Search CityCircle"
              aria-label="Search CityCircle"
              data-testid="home-search-input"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              className="min-h-[42px] w-full border-0 bg-transparent pl-7 pr-8 text-[15px] font-medium tracking-tight text-[var(--text)] outline-none placeholder:text-[var(--text-muted)]"
            />
            {query.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  clearQuery();
                  inputRef.current?.focus();
                }}
                aria-label="Clear search query"
                data-testid="home-search-clear"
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
          {showRecentList && (
            <section
              aria-label="Recent searches"
              data-testid="home-search-recent"
              className="pt-1"
            >
              <div className="flex items-center justify-between px-1 pb-1">
                <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">
                  Recent
                </h2>
                <button
                  type="button"
                  onClick={clearRecent}
                  data-testid="home-search-recent-clear"
                  className="cursor-pointer border-0 bg-transparent text-[12px] font-medium text-[var(--text-muted)] transition-opacity hover:opacity-80"
                >
                  Clear all
                </button>
              </div>
              <ul className="m-0 list-none p-0">
                {recentSearches.map((term) => (
                  <li
                    key={term}
                    className="flex w-full items-center gap-2 px-1 py-1.5"
                  >
                    <button
                      type="button"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => {
                        applyRecent(term);
                        inputRef.current?.focus();
                      }}
                      className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 border-0 bg-transparent text-left text-[14px] font-medium text-[var(--text)] outline-none transition-opacity hover:opacity-80"
                    >
                      <Search
                        aria-hidden="true"
                        className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]"
                      />
                      <span className="truncate">{term}</span>
                    </button>
                    <button
                      type="button"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => removeRecent(term)}
                      aria-label={`Remove ${term} from recent searches`}
                      data-testid={`home-search-recent-remove-${term}`}
                      className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-[var(--text-muted)] transition-opacity hover:opacity-80 active:opacity-60"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {loading && <SearchSkeleton />}

          {!loading && sanitizedQuery && !hasResults && (
            <div
              data-testid="home-search-empty"
              className="px-1 pt-10 text-center"
            >
              <p className="text-[14px] font-medium text-[var(--text-muted)]">
                {`No users or circles found for "${sanitizedQuery}"`}
              </p>
            </div>
          )}

          {!loading && hasResults && (
            <div data-testid="home-search-results">
              {results.users.length > 0 && (
                <section
                  aria-labelledby="home-search-users-heading"
                  data-testid="home-search-users-section"
                  className="pt-2"
                >
                  <h2
                    id="home-search-users-heading"
                    className="px-1 pb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]"
                  >
                    Users
                  </h2>
                  <ul className="m-0 list-none p-0">
                    {results.users.map((user) => (
                      <li key={user.id}>
                        <SearchUserRow
                          item={user}
                          onSelect={handleUserSelect}
                        />
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {results.circles.length > 0 && (
                <section
                  aria-labelledby="home-search-circles-heading"
                  data-testid="home-search-circles-section"
                  className="pt-4"
                >
                  <h2
                    id="home-search-circles-heading"
                    className="px-1 pb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]"
                  >
                    Circles
                  </h2>
                  <ul className="m-0 list-none p-0">
                    {results.circles.map((circle) => (
                      <li key={circle.id}>
                        <SearchCircleRow
                          item={circle}
                          onSelect={handleCircleSelect}
                        />
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default HomeSearchOverlay;
