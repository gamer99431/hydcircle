'use client';

import { useMemo, useState } from 'react';
import { Hash, Loader2, Plus, Search, X } from 'lucide-react';
import { INTERESTS } from '@/lib/constants';
import { supabase } from '@/lib/supabase';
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
  const [topicFilter, setTopicFilter] = useState<string>('all');

  // Create Channel modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [channelName, setChannelName] = useState('');
  const [slugInput, setSlugInput] = useState('');
  const [topic, setTopic] = useState<string>(INTERESTS[0].id);
  const [description, setDescription] = useState('');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  const postCountsBySlug = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const p of posts) {
      if (p.visibility !== 'public' || blockedIds.has(p.author_id)) continue;
      for (const tag of p.hashtags) {
        counts[tag] = (counts[tag] ?? 0) + 1;
      }
    }
    return counts;
  }, [blockedIds, posts]);

  const filteredChannels = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/^#/, '');
    return channels.filter((ch) => {
      if (topicFilter !== 'all' && ch.topic !== topicFilter) return false;
      if (!q) return true;
      return (
        ch.slug.toLowerCase().includes(q) ||
        ch.name.toLowerCase().includes(q) ||
        ch.description.toLowerCase().includes(q)
      );
    });
  }, [channels, query, topicFilter]);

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
        slug: effectiveSlug,
        name: channelName.trim(),
        topic,
        description:
          description.trim() || `Hyderabad #${effectiveSlug} community channel`,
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
        slug: effectiveSlug,
        name: channelName.trim(),
        topic,
        description:
          description.trim() || `Hyderabad #${effectiveSlug} community channel`,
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
              Hyderabad Channels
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

        {/* Search + Topic Filter Pills */}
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
            Create a new Hyderabad channel above to kick off the topic!
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {filteredChannels.map((ch) => {
            const count = postCountsBySlug[ch.slug] ?? 0;
            const interestMeta = INTERESTS.find((i) => i.id === ch.topic);

            return (
              <button
                key={ch.slug}
                type="button"
                onClick={() => onSelectChannel(ch.slug)}
                className="group flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-left transition hover:border-[var(--accent)] shadow-xs cursor-pointer"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[var(--accent-text)]">
                      <Hash className="h-4 w-4" />
                      <span>{ch.slug}</span>
                    </span>
                    <span className="rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--text-muted)]">
                      {count} {count === 1 ? 'post' : 'posts'}
                    </span>
                  </div>

                  <p className="text-sm font-bold text-[var(--text)]">
                    {ch.name}
                  </p>
                  <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                    {ch.description}
                  </p>
                </div>

                {interestMeta && (
                  <div className="mt-3 pt-2.5 border-t border-[var(--border)] flex items-center justify-between text-[11px] font-semibold text-[var(--text-muted)]">
                    <span>
                      {interestMeta.emoji} {interestMeta.label}
                    </span>
                    <span className="text-[var(--accent-text)] group-hover:underline">
                      Open feed &rarr;
                    </span>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Create Channel Modal */}
      {modalOpen && (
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
                Create a Hyderabad Channel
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
      )}
    </section>
  );
}
