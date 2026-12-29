'use client';

import { Motion } from '@/components/Motion';

import { useMemo, useState } from 'react';
import { Edit3, Hash, Plus, Trash2, X } from 'lucide-react';
import { sanitizeChannelSlug } from '@/components/ChannelsView';
import { DEFAULT_CITY, INTERESTS } from '@/lib/constants';
import { supabase } from '@/lib/supabase';
import type { AdminAuditLog, Channel, Post } from '@/lib/types';

interface AdminChannelsTabProps {
  activeCity?: string;
  actorId: string;
  channels: Channel[];
  posts: Post[];
  isLocalPreview?: boolean;
  onChannelCreated: (created: Channel) => void;
  onChannelUpdated: (updated: Channel) => void;
  onChannelDeleted: (channelId: string) => void;
  onAuditLogged: (entry: AdminAuditLog) => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export default function AdminChannelsTab({
  activeCity = DEFAULT_CITY,
  actorId,
  channels,
  posts,
  isLocalPreview = false,
  onChannelCreated,
  onChannelUpdated,
  onChannelDeleted,
  onAuditLogged,
  onNotify,
}: AdminChannelsTabProps) {
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [slugInput, setSlugInput] = useState('');
  const [topic, setTopic] = useState<string>(INTERESTS[0].id);
  const [description, setDescription] = useState('');

  const [editingChannel, setEditingChannel] = useState<Channel | null>(null);
  const [editDesc, setEditDesc] = useState('');
  const [editTopic, setEditTopic] = useState<string>(INTERESTS[0].id);

  const [deleteTarget, setDeleteTarget] = useState<Channel | null>(null);

  const postCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const p of posts) {
      if (p.visibility !== 'public') continue;
      for (const tag of p.hashtags) {
        const key = `${p.city_slug ?? DEFAULT_CITY}:${tag}`;
        map[key] = (map[key] ?? 0) + 1;
      }
    }
    return map;
  }, [posts]);

  const effectiveSlug = sanitizeChannelSlug(slugInput || name);

  async function logChannelAudit(
    action: 'channel_created' | 'channel_updated' | 'channel_deleted',
    slug: string,
    details: Record<string, unknown>
  ) {
    const localEntry: AdminAuditLog = {
      id: `local-audit-${crypto.randomUUID()}`,
      actor_id: actorId,
      action,
      target_type: 'channel',
      target_id: slug,
      details,
      created_at: new Date().toISOString(),
    };
    if (isLocalPreview) {
      onAuditLogged(localEntry);
      return;
    }
    const { data } = await supabase
      .from('admin_audit_logs')
      .insert({
        actor_id: actorId,
        action,
        target_type: 'channel',
        target_id: slug,
        details,
      })
      .select('*')
      .single();
    onAuditLogged((data as AdminAuditLog | null) ?? localEntry);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || effectiveSlug.length < 2) {
      onNotify('Enter a valid channel name and slug.', 'error');
      return;
    }
    if (channels.some((c) => (c.city_slug ?? DEFAULT_CITY) === activeCity && c.slug === effectiveSlug)) {
      onNotify(`#${effectiveSlug} already exists.`, 'error');
      return;
    }

    if (isLocalPreview) {
      const created: Channel = {
        id: `local-ch-${crypto.randomUUID()}`,
        city_slug: activeCity,
        slug: effectiveSlug,
        name: name.trim(),
        topic,
        description: description.trim(),
        created_by: actorId,
        created_at: new Date().toISOString(),
      };
      onChannelCreated(created);
      await logChannelAudit('channel_created', effectiveSlug, {
        city_slug: activeCity,
        name: created.name,
        topic: created.topic,
      });
      setCreateOpen(false);
      setName('');
      setSlugInput('');
      setDescription('');
      onNotify(`Created #${effectiveSlug}!`, 'success');
      return;
    }

    const { data, error } = await supabase
      .from('channels')
      .insert({
        city_slug: activeCity,
        slug: effectiveSlug,
        name: name.trim(),
        topic,
        description: description.trim(),
        created_by: actorId,
      })
      .select('*')
      .single();

    if (error || !data) {
      onNotify(error?.message || 'Could not create channel.', 'error');
      return;
    }

    onChannelCreated(data as Channel);
    await logChannelAudit('channel_created', effectiveSlug, {
      city_slug: activeCity,
      name: name.trim(),
      topic,
    });
    setCreateOpen(false);
    setName('');
    setSlugInput('');
    setDescription('');
    onNotify(`Created #${effectiveSlug}!`, 'success');
  }

  async function handleSaveEdit(ch: Channel) {
    const updatedLocal: Channel = {
      ...ch,
      description: editDesc.trim(),
      topic: editTopic,
    };

    if (!isLocalPreview) {
      const { data, error } = await supabase
        .from('channels')
        .update({
          description: updatedLocal.description,
          topic: updatedLocal.topic,
        })
        .eq('id', ch.id)
        .select('*')
        .single();
      if (error || !data) {
        onNotify(error?.message || 'Could not update channel.', 'error');
        return;
      }
      onChannelUpdated(data as Channel);
    } else {
      onChannelUpdated(updatedLocal);
    }

    await logChannelAudit('channel_updated', ch.slug, {
      city_slug: ch.city_slug ?? DEFAULT_CITY,
      topic: editTopic,
      description: editDesc.trim(),
    });
    setEditingChannel(null);
    onNotify(`Updated #${ch.slug}.`, 'success');
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    if (!isLocalPreview) {
      const { error } = await supabase
        .from('channels')
        .delete()
        .eq('id', deleteTarget.id);
      if (error) {
        onNotify(error.message, 'error');
        return;
      }
    }

    const removedSlug = deleteTarget.slug;
    onChannelDeleted(deleteTarget.id);
    await logChannelAudit('channel_deleted', removedSlug, { city_slug: deleteTarget.city_slug ?? DEFAULT_CITY });
    setDeleteTarget(null);
    onNotify(`Deleted #${removedSlug}.`, 'info');
  }

  return (
    <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-extrabold">
            Channels Management ({channels.length})
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Create, edit, or retire community channels—every change is recorded
            in the audit log.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 text-xs font-bold text-[var(--accent-contrast)] cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>Create Channel</span>
        </button>
      </div>

      <div className="space-y-3">
        {channels.map((ch) => {
          const isEditing = editingChannel?.id === ch.id;
          const count = postCounts[`${ch.city_slug ?? DEFAULT_CITY}:${ch.slug}`] ?? 0;

          return (
            <div
              key={ch.id}
              className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/65 p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 text-sm font-extrabold text-[var(--accent-text)]">
                    <Hash className="h-4 w-4" />
                    <span>{ch.slug}</span>
                  </span>
                  <span className="text-xs font-bold text-[var(--text)]">
                    {ch.name} · {ch.city_slug ?? DEFAULT_CITY}
                  </span>
                  <span className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--text-muted)]">
                    {count} {count === 1 ? 'post' : 'posts'}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingChannel(ch);
                      setEditDesc(ch.description);
                      setEditTopic(ch.topic);
                    }}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-bold text-[var(--text)] cursor-pointer"
                  >
                    <Edit3 className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                    <span>Edit</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeleteTarget(ch)}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 text-xs font-bold text-[var(--danger)] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>

              {isEditing ? (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <select
                      value={editTopic}
                      onChange={(e) => setEditTopic(e.target.value)}
                      className="min-h-[38px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--text)]"
                    >
                      {INTERESTS.map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.emoji} {i.label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={editDesc}
                      onChange={(e) => setEditDesc(e.target.value)}
                      placeholder="Channel description"
                      className="min-h-[38px] sm:col-span-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingChannel(null)}
                      className="min-h-[34px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--text-muted)] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSaveEdit(ch)}
                      className="min-h-[34px] rounded-xl bg-[var(--accent)] px-3.5 text-xs font-bold text-[var(--accent-contrast)] cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[var(--text-muted)]">
                  {ch.description}
                </p>
              )}
            </div>
          );
        })}
      </div>

      {/* Create Channel Modal */}
      <Motion kind="modal">{createOpen && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setCreateOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => void handleCreate(e)}
            className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold">Create Channel</h3>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setCreateOpen(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Channel name (e.g., Startup Hiring)"
              className="min-h-[42px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
            />
            <input
              type="text"
              value={slugInput}
              onChange={(e) => setSlugInput(e.target.value)}
              placeholder={effectiveSlug || 'startup-hiring'}
              className="min-h-[42px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
            />
            <select
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="min-h-[42px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 text-sm text-[var(--text)]"
            >
              {INTERESTS.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.emoji} {i.label}
                </option>
              ))}
            </select>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short description"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="min-h-[40px] rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-4 text-xs font-semibold text-[var(--text)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[40px] rounded-xl bg-[var(--accent)] px-4 text-xs font-bold text-[var(--accent-contrast)] cursor-pointer"
              >
                Create #{effectiveSlug || 'channel'}
              </button>
            </div>
          </form>
        </div>
      )}</Motion>

      {/* Delete Channel Confirmation Modal */}
      <Motion kind="modal">{deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setDeleteTarget(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl space-y-4"
          >
            <h3 className="text-base font-extrabold text-[var(--text)]">
              Delete #{deleteTarget.slug}?
            </h3>
            <p className="text-xs leading-relaxed text-[var(--text-muted)]">
              Existing posts tagged with #{deleteTarget.slug} stay intact, but
              the channel will be removed from the directory.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="min-h-[40px] rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-4 text-xs font-semibold text-[var(--text)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                className="min-h-[40px] rounded-xl bg-rose-600 px-4 text-xs font-bold text-white cursor-pointer"
              >
                Delete Channel
              </button>
            </div>
          </div>
        </div>
      )}</Motion>
    </section>
  );
}
