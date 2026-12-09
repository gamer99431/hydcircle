'use client';

import { useState } from 'react';
import {
  Hash,
  Plus,
  Pencil,
  Trash2,
  Check,
  X,
  AlertTriangle,
} from 'lucide-react';
import type { Channel, Post, Profile } from '@/lib/types';
import { INTERESTS, getInterestMeta } from '@/lib/constants';

interface AdminChannelsTabProps {
  channels: Channel[];
  posts: Post[];
  profilesById: Record<string, Profile>;
  busyId: string | null;
  onCreateChannel: (payload: {
    slug: string;
    interest: string;
    description: string;
  }) => Promise<boolean>;
  onUpdateChannel: (
    channel: Channel,
    updates: { interest: string; description: string }
  ) => Promise<boolean>;
  onDeleteChannel: (channel: Channel) => Promise<void>;
}

export function AdminChannelsTab({
  channels,
  posts,
  profilesById,
  busyId,
  onCreateChannel,
  onUpdateChannel,
  onDeleteChannel,
}: AdminChannelsTabProps) {
  // Create form state
  const [slug, setSlug] = useState('');
  const [interest, setInterest] = useState<string>(INTERESTS[0].id);
  const [description, setDescription] = useState('');
  const [creating, setCreating] = useState(false);

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editInterest, setEditInterest] = useState('');
  const [editDesc, setEditDesc] = useState('');

  // In-page delete confirmation modal state
  const [deletingChannel, setDeletingChannel] = useState<Channel | null>(null);

  async function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanSlug = slug
      .trim()
      .toLowerCase()
      .replace(/^#+/, '')
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');
    if (cleanSlug.length < 2) return;

    setCreating(true);
    const ok = await onCreateChannel({
      slug: cleanSlug,
      interest,
      description: description.trim(),
    });
    setCreating(false);
    if (ok) {
      setSlug('');
      setDescription('');
    }
  }

  function startEdit(ch: Channel) {
    setEditingId(ch.id);
    setEditInterest(ch.interest);
    setEditDesc(ch.description || '');
  }

  async function saveEdit(ch: Channel) {
    const ok = await onUpdateChannel(ch, {
      interest: editInterest,
      description: editDesc.trim(),
    });
    if (ok) setEditingId(null);
  }

  return (
    <div className="space-y-5">
      {/* Create Channel Form */}
      <form
        onSubmit={handleCreateSubmit}
        className="bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-2xl p-4 sm:p-5 space-y-3"
      >
        <div>
          <h2 className="text-base font-bold">Create Official Channel</h2>
          <p className="text-xs text-[var(--hc-muted)]">
            Launch a new Hyderabad community channel. Creation is recorded in the Admin Audit Log.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-4 relative">
            <Hash className="w-3.5 h-3.5 text-[var(--hc-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              required
              placeholder="e.g. gachibowli-runners"
              className="w-full rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] pl-8 pr-3 py-2 text-xs outline-none focus:border-[var(--hc-accent)]"
            />
          </div>

          <select
            aria-label="Channel topic"
            value={interest}
            onChange={(e) => setInterest(e.target.value)}
            className="sm:col-span-3 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] px-3 py-2 text-xs font-semibold outline-none focus:border-[var(--hc-accent)]"
          >
            {INTERESTS.map((it) => (
              <option key={it.id} value={it.id}>
                {it.emoji} {it.label}
              </option>
            ))}
          </select>

          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Short channel description..."
            className="sm:col-span-3 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] px-3 py-2 text-xs outline-none focus:border-[var(--hc-accent)]"
          />

          <button
            type="submit"
            disabled={creating || slug.trim().length < 2}
            className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--hc-accent)] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {creating ? 'Creating...' : 'Create'}
          </button>
        </div>
      </form>

      {/* Channel List */}
      <section className="bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-2xl p-4 sm:p-5 space-y-3">
        <div>
          <h2 className="text-base font-bold">
            Active Channels ({channels.length})
          </h2>
          <p className="text-xs text-[var(--hc-muted)]">
            Edit topics/descriptions or remove obsolete channels.
          </p>
        </div>

        {channels.length === 0 ? (
          <div className="p-8 text-center rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs text-[var(--hc-muted)]">
            No channels found.
          </div>
        ) : (
          <div className="divide-y divide-[var(--hc-border)]">
            {channels.map((ch) => {
              const topic = getInterestMeta(ch.interest);
              const postCount = posts.filter((p) => p.channel_id === ch.id).length;
              const creator = ch.created_by ? profilesById[ch.created_by] : null;
              const isEditing = editingId === ch.id;
              const isBusy = busyId === ch.id;

              return (
                <div key={ch.id} className="py-3.5 space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-bold text-[var(--hc-accent)]">
                          #{ch.slug}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--hc-surface-2)] border border-[var(--hc-border)]">
                          {topic.emoji} {topic.label}
                        </span>
                        <span className="text-[11px] text-[var(--hc-muted)]">
                          {postCount} {postCount === 1 ? 'post' : 'posts'}
                        </span>
                        <span className="text-[11px] text-[var(--hc-muted)]">
                          · by {creator ? `@${creator.username}` : 'HydCircle'}
                        </span>
                      </div>
                      {!isEditing && (
                        <p className="text-xs text-[var(--hc-muted)]">
                          {ch.description || 'No description yet.'}
                        </p>
                      )}
                    </div>

                    {!isEditing && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEdit(ch)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-[var(--hc-border)] bg-[var(--hc-surface-2)] text-xs font-semibold hover:border-[var(--hc-accent)] cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" /> Edit
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setDeletingChannel(ch)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 text-rose-500 text-xs font-semibold hover:bg-rose-500 hover:text-white transition disabled:opacity-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Delete
                        </button>
                      </div>
                    )}
                  </div>

                  {isEditing && (
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)]">
                      <select
                        value={editInterest}
                        onChange={(e) => setEditInterest(e.target.value)}
                        className="sm:col-span-3 rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] px-2.5 py-1.5 text-xs font-semibold outline-none"
                      >
                        {INTERESTS.map((it) => (
                          <option key={it.id} value={it.id}>
                            {it.emoji} {it.label}
                          </option>
                        ))}
                      </select>
                      <input
                        value={editDesc}
                        onChange={(e) => setEditDesc(e.target.value)}
                        placeholder="Channel description..."
                        className="sm:col-span-6 rounded-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] px-2.5 py-1.5 text-xs outline-none focus:border-[var(--hc-accent)]"
                      />
                      <div className="sm:col-span-3 flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--hc-border)] bg-[var(--hc-surface)] text-xs font-semibold cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" /> Cancel
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void saveEdit(ch)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--hc-accent)] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" /> Save
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* In-Page Delete Channel Confirmation Modal */}
      {deletingChannel && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setDeletingChannel(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[90dvh] overflow-y-auto bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-2xl p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-rose-500" />
                <h3 className="text-base font-bold">
                  Delete #{deletingChannel.slug}?
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDeletingChannel(null)}
                className="p-1.5 rounded-lg hover:bg-[var(--hc-surface-2)] cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[var(--hc-muted)] leading-relaxed">
              Deleting <strong>#{deletingChannel.slug}</strong> removes the channel from discovery. Existing posts stay on the Public Feed with their channel tag cleared. This action is logged in the Admin Audit Log.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingChannel(null)}
                className="px-3.5 py-2 rounded-xl border border-[var(--hc-border)] bg-[var(--hc-surface-2)] text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === deletingChannel.id}
                onClick={async () => {
                  const target = deletingChannel;
                  setDeletingChannel(null);
                  await onDeleteChannel(target);
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-500 disabled:opacity-50 cursor-pointer"
              >
                Delete Channel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
