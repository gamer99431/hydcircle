'use client';

import { Motion } from '@/components/Motion';

import { inFeed } from '@/lib/cities';
import { useMemo, useState } from 'react';
import { Check, Hash, Loader2, Plus, Search, X } from 'lucide-react';
import { DEFAULT_CITY, INTERESTS } from '@/lib/constants';
import { supabase } from '@/lib/supabase';
import { useAppBackLayer } from '@/lib/use-app-history';
import { useLocalIds } from '@/lib/use-local-ids';
import type { Channel, Post } from '@/lib/types';

export function sanitizeChannelSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^#+/, '')
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
}

interface ChannelsViewProps {
  activeCity?: string;
  channels: Channel[];
  posts: Post[];
  currentUserId: string;
  blockedIds: Set<string>;
  isLocalPreview?: boolean;
  onSelectChannel: (slug: string) => void;
  onChannelCreated: (channel: Channel) => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export default function ChannelsView({
  activeCity = DEFAULT_CITY,
  channels,
  posts,
  currentUserId,
  blockedIds,
  isLocalPreview = false,
  onSelectChannel,
  onChannelCreated,
  onNotify,
}: ChannelsViewProps) {
  const [query, setQuery] = useState('');
  const [viewFilter, setViewFilter] = useState<'all' | 'following' | 'trending'>(
    'all'
  );
  const [topicFilter, setTopicFilter] = useState<string>('all');
  const [followedSlugs, toggleFollow] = useLocalIds('followed_channels', activeCity === DEFAULT_CITY ? currentUserId : `${currentUserId}:${activeCity}`);

  function toggleFollowChannel(slug: string) {
    const exists = followedSlugs.has(slug);
    if (!toggleFollow(slug)) {
      onNotify('Could not update followed channels on this device.', 'error');
      return;
    }
    onNotify(
      exists ? `Unfollowed #${slug}` : `Following #${slug}!`,
      exists ? 'info' : 'success'
    );
  }

  // Create Channel modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [channelName, setChannelName] = useState('');
  const [slugInput, setSlugInput] = useState('');
  const [topic, setTopic] = useState<string>(INTERESTS[0].id);
  const [description, setDescription] = useState('');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  useAppBackLayer({
    kind: 'create-channel',
    active: modalOpen,
    onClose: () => setModalOpen(false),
  });

  const postCountsBySlug = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const p of posts) {
      if (!inFeed(p, 'public', activeCity) || blockedIds.has(p.author_id)) continue;
      for (const tag of p.hashtags) {
        counts[tag] = (counts[tag] ?? 0) + 1;
      }
    }
    return counts;
  }, [activeCity, blockedIds, posts]);

  const filteredChannels = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/^#/, '');
    const list = channels.filter((ch) => {
      if (viewFilter === 'following' && !followedSlugs.has(ch.slug)) {
        return false;
      }
      if (topicFilter !== 'all' && ch.topic !== topicFilter) return false;
      if (!q) return true;
      return (
        ch.slug.toLowerCase().includes(q) ||
        ch.name.toLowerCase().includes(q) ||
        ch.description.toLowerCase().includes(q)
      );
    });
    if (viewFilter === 'trending') {
      return [...list].sort(
        (a, b) => (postCountsBySlug[b.slug] ?? 0) - (postCountsBySlug[a.slug] ?? 0)
      );
    }
    return list;
  }, [channels, followedSlugs, postCountsBySlug, query, topicFilter, viewFilter]);

  const effectiveSlug = sanitizeChannelSlug(slugInput || channelName);

  async function handleCreateChannel(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (!channelName.trim()) {
      setError('Enter a channel display name.');
      return;
    }

    if (effectiveSlug.length < 2) {
      setError('Channel slug must be at least 2 lowercase letters or numbers.');
      return;
    }

    const duplicate = channels.some(
      (c) => c.slug.toLowerCase() === effectiveSlug
    );
    if (duplicate) {
      setError(`#${effectiveSlug} already exists — tap it in the directory!`);
      return;
    }

    if (isLocalPreview) {
      const created: Channel = {
        id: `local-ch-${crypto.randomUUID()}`,
        city_slug: activeCity,
        slug: effectiveSlug,
        name: channelName.trim(),
        topic,
        description:
          description.trim() || `#${effectiveSlug} community channel`,
        created_by: currentUserId,
        created_at: new Date().toISOString(),
      };
      onChannelCreated(created);
      onNotify(`Created #${effectiveSlug}!`, 'success');
      setModalOpen(false);
      setChannelName('');
      setSlugInput('');
      setDescription('');
      return;
    }

    setCreating(true);
    const { data, error: insertErr } = await supabase
      .from('channels')
      .insert({
        city_slug: activeCity,
        slug: effectiveSlug,
        name: channelName.trim(),
        topic,
        description:
          description.trim() || `#${effectiveSlug} community channel`,
        created_by: currentUserId,
      })
      .select('*')
      .single();
    setCreating(false);

    if (insertErr || !data) {
      if (insertErr?.code === '23505') {
        setError(`#${effectiveSlug} already exists.`);
      } else {
        setError(insertErr?.message || 'Could not create channel.');
      }
      return;
    }

    onChannelCreated(data as Channel);
    onNotify(`Created #${effectiveSlug}!`, 'success');
    setModalOpen(false);
    setChannelName('');
    setSlugInput('');
    setDescription('');
  }

  return (
    <section className="space-y-4">
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold">
              City Channels
            </h1>
            <p className="text-xs text-[var(--text-muted)]">
              Tap any #channel to jump into its Public Feed stream, or create a
              new one.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setError('');
              setModalOpen(true);
            }}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 text-xs font-bold text-[var(--accent-contrast)] hover:opacity-95 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Create Channel</span>
          </button>
        </div>

        {/* Search + Filter Switcher */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-muted)]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search #channels, topics, or keywords…"
            className="min-h-[42px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] pl-10 pr-3.5 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
          />
        </div>

        <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-1">
          {(
            [
              { id: 'all', label: 'All #Channels' },
              { id: 'trending', label: 'Trending' },
              { id: 'following', label: `Following (${followedSlugs.size})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-pressed={viewFilter === tab.id}
              onClick={() => setViewFilter(tab.id)}
              className={`min-h-[34px] rounded-lg px-2 sm:px-3 text-xs font-bold transition cursor-pointer ${
                viewFilter === tab.id
                  ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => setTopicFilter('all')}
            className={`min-h-[34px] shrink-0 rounded-full border px-3 text-xs font-bold transition cursor-pointer ${
              topicFilter === 'all'
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            All Topics
          </button>
          {INTERESTS.map((item) => {
            const active = topicFilter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTopicFilter(active ? 'all' : item.id)}
                className={`inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-full border px-3 text-xs font-bold transition cursor-pointer ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                    : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                <span>{item.emoji}</span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Channels Grid */}
      {filteredChannels.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center space-y-2">
          <p className="text-sm font-bold">No matching channels found</p>
          <p className="text-xs text-[var(--text-muted)]">
            Create a new channel above to kick off the topic!
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {filteredChannels.map((ch) => {
            const count = postCountsBySlug[ch.slug] ?? 0;
            const interestMeta = INTERESTS.find((i) => i.id === ch.topic);
            const isFollowing = followedSlugs.has(ch.slug);

            return (
              <div
                key={ch.slug}
                className="group flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-left transition hover:border-[var(--accent)] shadow-xs"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectChannel(ch.slug)}
                      className="inline-flex min-w-0 items-center gap-1.5 text-sm font-extrabold text-[var(--accent-text)] hover:underline cursor-pointer"
                    >
                      <Hash className="h-4 w-4 shrink-0" />
                      <span className="truncate">{ch.slug}</span>
                    </button>

                    <button
                      type="button"
                      aria-pressed={isFollowing}
                      onClick={() => toggleFollowChannel(ch.slug)}
                      className={`inline-flex min-h-[30px] items-center gap-1 rounded-full px-2.5 text-[11px] font-bold transition cursor-pointer ${
                        isFollowing
                          ? 'border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                          : 'bg-[var(--accent)] text-[var(--accent-contrast)] hover:opacity-90'
                      }`}
                    >
                      {isFollowing ? (
                        <>
                          <Check className="h-3 w-3" />
                          <span>Following</span>
                        </>
                      ) : (
                        <>
                          <Plus className="h-3 w-3" />
                          <span>Follow</span>
                        </>
                      )}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectChannel(ch.slug)}
                    className="block w-full text-left space-y-1 cursor-pointer"
                  >
                    <p className="text-sm font-bold text-[var(--text)]">
                      {ch.name}
                    </p>
                    <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                      {ch.description}
                    </p>
                  </button>
                </div>

                <div className="mt-3 pt-2.5 border-t border-[var(--border)] flex items-center justify-between text-[11px] font-semibold text-[var(--text-muted)]">
                  <span>
                    {interestMeta
                      ? `${interestMeta.emoji} ${interestMeta.label}`
                      : 'City channel'}
                    {' · '}
                    {count} {count === 1 ? 'post' : 'posts'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectChannel(ch.slug)}
                    className="font-bold text-[var(--accent-text)] hover:underline cursor-pointer"
                  >
                    Open &rarr;
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Channel Modal */}
      <Motion kind="modal">{modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Create channel"
          onClick={() => setModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => void handleCreateChannel(e)}
            className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold">
                Create a City Channel
              </h2>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setModalOpen(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {error && (
              <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs font-medium text-[var(--danger)]">
                {error}
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Channel Name
              </label>
              <input
                type="text"
                value={channelName}
                onChange={(e) => setChannelName(e.target.value)}
                placeholder="e.g., Weekend Badminton"
                required
                className="min-h-[42px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Channel #slug
              </label>
              <input
                type="text"
                value={slugInput}
                onChange={(e) => setSlugInput(e.target.value)}
                placeholder={effectiveSlug || 'weekend-badminton'}
                className="min-h-[42px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
              />
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Tag inline as:{' '}
                <strong className="text-[var(--accent-text)]">
                  #{effectiveSlug || 'channel-slug'}
                </strong>
              </p>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Topic
              </label>
              <select
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
              >
                {INTERESTS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.emoji} {item.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Description
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What is this channel about?"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[40px] rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-4 text-xs font-semibold text-[var(--text)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 text-xs font-bold text-[var(--accent-contrast)] disabled:opacity-60 cursor-pointer"
              >
                {creating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Create #{effectiveSlug || 'channel'}</span>
              </button>
            </div>
          </form>
        </div>
      )}</Motion>
    </section>
  );
}
