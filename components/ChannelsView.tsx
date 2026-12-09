'use client';

import { useState } from 'react';
import { Hash, Plus, ArrowLeft, Check, X } from 'lucide-react';
import type { Channel, Post, PostAttachment, PostVisibility, Profile } from '@/lib/types';
import { INTERESTS, getInterestMeta } from '@/lib/constants';
import { Composer } from './Composer';

interface ChannelsViewProps {
  currentUser: Profile;
  channels: Channel[];
  joinedChannelIds: string[];
  activeChannelId: string | null;
  posts: Post[];
  onSelectChannel: (id: string | null) => void;
  onToggleJoin: (id: string) => void;
  onCreateChannel: (payload: {
    slug: string;
    interest: string;
    description: string;
  }) => Promise<void>;
  onPublishPost: (payload: {
    content: string;
    interest: string;
    visibility: PostVisibility;
    channel_id: string | null;
    attachments: PostAttachment[];
  }) => Promise<void>;
  renderPost: (post: Post) => React.ReactNode;
}

export function ChannelsView({
  currentUser,
  channels,
  joinedChannelIds,
  activeChannelId,
  posts,
  onSelectChannel,
  onToggleJoin,
  onCreateChannel,
  onPublishPost,
  renderPost,
}: ChannelsViewProps) {
  const [creating, setCreating] = useState(false);
  const [slug, setSlug] = useState('');
  const [interest, setInterest] = useState('food');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const activeChannel = channels.find((c) => c.id === activeChannelId) ?? null;

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const cleanSlug = slug
      .trim()
      .replace(/^#+/, '')
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');

    if (cleanSlug.length < 2) {
      setError('Channel name needs at least 2 characters.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      await onCreateChannel({
        slug: cleanSlug,
        interest,
        description: description.trim(),
      });
      setSlug('');
      setDescription('');
      setCreating(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create channel.');
    } finally {
      setSaving(false);
    }
  }

  if (activeChannel) {
    const channelPosts = posts.filter((p) => p.channel_id === activeChannel.id);
    const meta = getInterestMeta(activeChannel.interest);
    const joined = joinedChannelIds.includes(activeChannel.id);

    return (
      <div className="space-y-4">
        <div className="bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-2xl p-4 space-y-2.5">
          <button
            type="button"
            onClick={() => onSelectChannel(null)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--hc-muted)] hover:text-[var(--hc-text)] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> All Channels
          </button>

          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold flex items-center gap-1.5">
                <Hash className="w-5 h-5 text-[var(--hc-accent)]" />
                {activeChannel.slug}
              </h2>
              <p className="text-xs text-[var(--hc-muted)] mt-0.5">
                {activeChannel.description || 'Hyderabad community space'}
              </p>
              <span className="inline-block mt-2 text-[11px] px-2 py-0.5 rounded-full bg-[var(--hc-surface-2)] border border-[var(--hc-border)]">
                {meta.emoji} {meta.label}
              </span>
            </div>

            <button
              type="button"
              onClick={() => onToggleJoin(activeChannel.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                joined
                  ? 'bg-[var(--hc-accent-soft)] text-[var(--hc-accent)] border border-[var(--hc-accent-border)]'
                  : 'bg-[var(--hc-accent)] text-white hover:opacity-90'
              }`}
            >
              {joined ? '✓ Joined' : 'Join Channel'}
            </button>
          </div>
        </div>

        {!currentUser.is_suspended && (
          <Composer
            currentUser={currentUser}
            visibility="public"
            channels={channels}
            activeChannel={activeChannel}
            placeholder={`Post in #${activeChannel.slug}...`}
            onPublish={onPublishPost}
          />
        )}

        {channelPosts.length === 0 ? (
          <div className="bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-2xl p-8 text-center">
            <p className="text-sm font-semibold">No posts in #{activeChannel.slug} yet</p>
            <p className="text-xs text-[var(--hc-muted)] mt-1">
              Kick off the conversation above!
            </p>
          </div>
        ) : (
          <div className="space-y-3">{channelPosts.map(renderPost)}</div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold">Hyderabad Channels</h2>
          <p className="text-xs text-[var(--hc-muted)]">
            Join spaces for biryani hunts, HITEC referrals, AI builds, and weekend runs.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreating((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--hc-accent)] text-white text-xs font-semibold hover:opacity-90 transition cursor-pointer shrink-0"
        >
          {creating ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
          {creating ? 'Close' : 'New Channel'}
        </button>
      </div>

      {creating && (
        <form
          onSubmit={handleCreate}
          className="bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-2xl p-4 space-y-3"
        >
          <h3 className="text-sm font-bold">Create a Channel</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              required
              placeholder="Channel slug (e.g. hyd-builders)"
              className="rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] px-3 py-2 text-xs outline-none focus:border-[var(--hc-accent)]"
            />
            <select
              value={interest}
              onChange={(e) => setInterest(e.target.value)}
              className="rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] px-3 py-2 text-xs outline-none focus:border-[var(--hc-accent)]"
            >
              {INTERESTS.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.emoji} {i.label}
                </option>
              ))}
            </select>
          </div>
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What is this channel about?"
            className="w-full rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] px-3 py-2 text-xs outline-none focus:border-[var(--hc-accent)]"
          />
          {error && <p className="text-xs text-rose-500">{error}</p>}
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-xl bg-[var(--hc-accent)] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
          >
            {saving ? 'Creating...' : 'Create Channel'}
          </button>
        </form>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {channels.map((ch) => {
          const meta = getInterestMeta(ch.interest);
          const joined = joinedChannelIds.includes(ch.id);
          const postCount = posts.filter((p) => p.channel_id === ch.id).length;

          return (
            <div
              key={ch.id}
              className="bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-2xl p-4 flex flex-col justify-between gap-3 hover:border-[var(--hc-accent-border)] transition"
            >
              <button
                type="button"
                onClick={() => onSelectChannel(ch.id)}
                className="text-left space-y-1.5 cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[var(--hc-accent)] flex items-center gap-1">
                    <Hash className="w-4 h-4" />
                    {ch.slug}
                  </span>
                  <span className="text-[11px] text-[var(--hc-muted)]">
                    {postCount} {postCount === 1 ? 'post' : 'posts'}
                  </span>
                </div>
                <p className="text-xs text-[var(--hc-muted)] line-clamp-2">
                  {ch.description || 'Hyderabad topic channel'}
                </p>
              </button>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--hc-border)]">
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--hc-surface-2)] border border-[var(--hc-border)]">
                  {meta.emoji} {meta.label}
                </span>
                <button
                  type="button"
                  onClick={() => onToggleJoin(ch.id)}
                  className={`inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    joined
                      ? 'bg-[var(--hc-accent-soft)] text-[var(--hc-accent)]'
                      : 'bg-[var(--hc-surface-2)] border border-[var(--hc-border)] hover:border-[var(--hc-accent)]'
                  }`}
                >
                  {joined && <Check className="w-3 h-3" />}
                  {joined ? 'Joined' : 'Join'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
