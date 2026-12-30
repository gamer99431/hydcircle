'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, AtSign, Hash, Lock, Search, X } from 'lucide-react';
import { FollowActionButton } from '@/components/FollowListModal';
import UserAvatar from '@/components/UserAvatar';
import { deriveEffectivePresence } from '@/lib/presence';
import {
  applyGlobalSearchPrefix,
  parseGlobalSearchQuery,
  searchCommunitiesForPrefix,
  searchUsersForPrefix,
} from '@/lib/search-utils';
import { useAppBackLayer } from '@/lib/use-app-history';
import { useBodyScrollLock } from '@/lib/use-body-scroll-lock';
import type { Channel, Follow, Post, PublicProfile } from '@/lib/types';

interface GlobalSearchScreenProps {
  open: boolean;
  activeCity: string;
  cityName: string;
  currentUserId: string;
  profilesById: Record<string, PublicProfile>;
  channels: readonly Channel[];
  posts: readonly Post[];
  follows: readonly Follow[];
  blockedIds: ReadonlySet<string>;
  nowMs?: number;
  isLocalPreview?: boolean;
  initialQuery?: string;
  onClose: () => void;
  onOpenUserPopup: (userId: string) => void;
  onOpenCommunity: (slug: string) => void;
  onFollowUpserted: (follow: Follow) => void;
  onFollowRemoved: (followId: string) => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export default function GlobalSearchScreen({
  open,
  activeCity,
  cityName,
  currentUserId,
  profilesById,
  channels,
  posts,
  follows,
  blockedIds,
  nowMs = 1798300000000,
  isLocalPreview = false,
  initialQuery = '',
  onClose,
  onOpenUserPopup,
  onOpenCommunity,
  onFollowUpserted,
  onFollowRemoved,
  onNotify,
}: GlobalSearchScreenProps) {
  const [query, setQuery] = useState(initialQuery);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useBodyScrollLock(open);

  useAppBackLayer({
    kind: 'global-search',
    active: open,
    onClose,
  });

  useEffect(() => {
    if (!open) return;
    const focusTimer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 30);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  const parsed = useMemo(() => parseGlobalSearchQuery(query), [query]);

  const matchedUsers = useMemo(() => {
    if (parsed.mode !== 'users') return [];
    return searchUsersForPrefix({
      term: parsed.term,
      profilesById,
      currentUserId,
      activeCity,
      blockedIds,
    });
  }, [activeCity, blockedIds, currentUserId, parsed.mode, parsed.term, profilesById]);

  const matchedCommunities = useMemo(() => {
    if (parsed.mode !== 'communities') return [];
    return searchCommunitiesForPrefix({
      term: parsed.term,
      channels,
      posts,
      activeCity,
      blockedIds,
    });
  }, [activeCity, blockedIds, channels, parsed.mode, parsed.term, posts]);

  function handleSelectPrefix(prefix: '@' | '#') {
    const next = applyGlobalSearchPrefix(query, prefix);
    setQuery(next);
    window.requestAnimationFrame(() => {
      const el = inputRef.current;
      if (!el) return;
      el.focus();
      const len = next.length;
      el.setSelectionRange(len, len);
    });
  }

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Global Search"
      data-testid="global-search-screen"
      className="cc-panel fixed inset-0 z-40 flex flex-col bg-[var(--bg)] text-[var(--text)]"
    >
      {/* Top Search Header */}
      <div className="border-b border-[var(--border)] bg-[var(--bg)]/95 backdrop-blur-md safe-pt safe-px">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-2.5 px-3 py-3 sm:px-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back from search"
              data-testid="global-search-back"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] transition hover:bg-[var(--surface-2)] cursor-pointer"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>

            <div className="relative flex min-w-0 flex-1 items-center">
              <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-[var(--text-muted)]" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="@ or #"
                aria-label="Search @ users or # communities"
                data-testid="global-search-input"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                className="min-h-[42px] w-full rounded-full border border-[var(--border)] bg-[var(--surface)] pl-10 pr-9 text-sm font-medium text-[var(--text)] placeholder:text-[var(--text-muted)] outline-none transition focus:border-[var(--text)]"
              />
              {query.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    inputRef.current?.focus();
                  }}
                  aria-label="Clear search query"
                  className="absolute right-2.5 inline-flex h-6 w-6 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Prefix Quick-Tap Chips + Hint */}
          <div className="flex flex-col gap-1.5 pl-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="search-chip-users"
                onClick={() => handleSelectPrefix('@')}
                aria-pressed={parsed.mode === 'users'}
                className={`inline-flex min-h-[34px] items-center justify-center rounded-full border px-3.5 text-xs font-extrabold transition cursor-pointer ${
                  parsed.mode === 'users'
                    ? 'border-[var(--text)] bg-[var(--text)] text-[var(--bg)]'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-2)]'
                }`}
              >
                <span>@ Users</span>
              </button>

              <button
                type="button"
                data-testid="search-chip-communities"
                onClick={() => handleSelectPrefix('#')}
                aria-pressed={parsed.mode === 'communities'}
                className={`inline-flex min-h-[34px] items-center justify-center rounded-full border px-3.5 text-xs font-extrabold transition cursor-pointer ${
                  parsed.mode === 'communities'
                    ? 'border-[var(--text)] bg-[var(--text)] text-[var(--bg)]'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-2)]'
                }`}
              >
                <span># Communities</span>
              </button>
            </div>

            <p className="text-[11px] font-medium text-[var(--text-muted)]">
              Type @ to find people · Type # to find communities
            </p>
          </div>
        </div>
      </div>

      {/* Results Area */}
      <div className="flex-1 overflow-y-auto safe-pb">
        <div className="mx-auto w-full max-w-2xl px-3 py-4 sm:px-4">
          {parsed.mode === 'empty' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => handleSelectPrefix('@')}
                className="flex flex-col items-start gap-1.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-left transition hover:border-[var(--text)]/40 cursor-pointer"
              >
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)]">
                  <AtSign className="h-4 w-4" />
                </span>
                <span className="text-sm font-extrabold text-[var(--text)]">
                  Find People (@username)
                </span>
                <span className="text-xs leading-relaxed text-[var(--text-muted)]">
                  Tap to start with <strong>@</strong> and browse people in{' '}
                  {cityName} and across CityCircle.
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleSelectPrefix('#')}
                className="flex flex-col items-start gap-1.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-left transition hover:border-[var(--text)]/40 cursor-pointer"
              >
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)]">
                  <Hash className="h-4 w-4" />
                </span>
                <span className="text-sm font-extrabold text-[var(--text)]">
                  Find Communities (#topic)
                </span>
                <span className="text-xs leading-relaxed text-[var(--text-muted)]">
                  Tap to start with <strong>#</strong> and jump into {cityName}{' '}
                  community feeds.
                </span>
              </button>
            </div>
          )}

          {parsed.mode === 'unprefixed' && (
            <div
              data-testid="search-unprefixed-prompt"
              className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3"
            >
              <div className="space-y-1">
                <p className="text-sm font-extrabold text-[var(--text)]">
                  Choose where to search &ldquo;{parsed.term}&rdquo;
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  Tap a prefix below to search people or {cityName} communities:
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="unprefixed-choose-users"
                  onClick={() => handleSelectPrefix('@')}
                  className="inline-flex min-h-[38px] items-center justify-center rounded-full bg-[var(--text)] px-4 text-xs font-extrabold text-[var(--bg)] transition hover:opacity-90 cursor-pointer"
                >
                  <span>@ Users (@{parsed.term})</span>
                </button>

                <button
                  type="button"
                  data-testid="unprefixed-choose-communities"
                  onClick={() => handleSelectPrefix('#')}
                  className="inline-flex min-h-[38px] items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-4 text-xs font-extrabold text-[var(--text)] transition hover:border-[var(--text)] cursor-pointer"
                >
                  <span># Communities (#{parsed.term})</span>
                </button>
              </div>
            </div>
          )}

          {parsed.mode === 'users' && (
            <div className="space-y-2" data-testid="search-users-results">
              {matchedUsers.length === 0 ? (
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center space-y-1.5">
                  <p className="text-sm font-bold text-[var(--text)]">
                    No users matching &ldquo;@{parsed.term}&rdquo;
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">
                    Check the @username spelling or try another handle.
                  </p>
                </div>
              ) : (
                matchedUsers.map((person) => (
                  <div
                    key={person.id}
                    data-testid={`search-user-row-${person.username}`}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-3 transition hover:border-[var(--text)]/30"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenUserPopup(person.id)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer"
                    >
                      <div className="relative shrink-0">
                        <UserAvatar
                          avatarUrl={person.avatar_url}
                          avatarIcon={person.avatar_icon}
                          username={person.username}
                          size="md"
                        />
                        {deriveEffectivePresence(person, nowMs) === 'online' && (
                          <span
                            aria-label="Online"
                            className="absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full bg-[#22C55E] ring-2 ring-[var(--surface)]"
                          />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-extrabold text-[var(--text)]">
                            @{person.username}
                          </span>
                          {person.is_private && (
                            <Lock
                              aria-label="Private account"
                              className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]"
                            />
                          )}
                        </div>
                        <p className="line-clamp-1 text-xs text-[var(--text-muted)]">
                          {person.bio ||
                            person.status_text ||
                            'CityCircle member'}
                        </p>
                      </div>
                    </button>

                    <div className="shrink-0">
                      <FollowActionButton
                        currentUserId={currentUserId}
                        targetUser={person}
                        follows={follows}
                        isLocalPreview={isLocalPreview}
                        size="sm"
                        onFollowUpserted={onFollowUpserted}
                        onFollowRemoved={onFollowRemoved}
                        onNotify={onNotify}
                      />
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {parsed.mode === 'communities' && (
            <div className="space-y-2" data-testid="search-communities-results">
              {matchedCommunities.length === 0 ? (
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center space-y-1.5">
                  <p className="text-sm font-bold text-[var(--text)]">
                    No communities matching &ldquo;#{parsed.term}&rdquo; in{' '}
                    {cityName}
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">
                    Tag #{parsed.term || 'community'} in a public post to start
                    it in {cityName}.
                  </p>
                </div>
              ) : (
                matchedCommunities.map((community) => (
                  <button
                    key={community.slug}
                    type="button"
                    data-testid={`search-community-row-${community.slug}`}
                    onClick={() => {
                      onOpenCommunity(community.slug);
                      onClose();
                    }}
                    className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5 text-left transition hover:border-[var(--text)]/40 cursor-pointer"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)]">
                        <Hash className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-extrabold text-[var(--text)]">
                          #{community.slug}
                        </p>
                        <p className="line-clamp-1 text-xs text-[var(--text-muted)]">
                          {community.description || community.name}
                        </p>
                      </div>
                    </div>

                    <span className="shrink-0 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-[11px] font-bold tabular-nums text-[var(--text-muted)]">
                      {community.postCount}{' '}
                      {community.postCount === 1 ? 'post' : 'posts'}
                    </span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
