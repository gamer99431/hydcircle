'use client';

import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Flag,
  MessageCircle,
  Trash2,
  XCircle,
} from 'lucide-react';
import { formatRelativeTime } from '@/lib/feed-utils';
import { supabase } from '@/lib/supabase';
import type {
  AdminAuditLog,
  Comment,
  Post,
  Profile,
  Report,
  ReportStatus,
  Story,
} from '@/lib/types';

interface AdminModerationTabProps {
  actorId: string;
  reports: Report[];
  posts: Post[];
  stories: Story[];
  comments: Comment[];
  profilesById: Record<string, Profile>;
  nowMs: number;
  isLocalPreview?: boolean;
  onReportUpdated: (updated: Report) => void;
  onPostRemoved: (postId: string) => void;
  onStoryRemoved: (storyId: string) => void;
  onCommentRemoved: (commentId: string) => void;
  onAuditLogged: (entry: AdminAuditLog) => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export default function AdminModerationTab({
  actorId,
  reports,
  posts,
  stories,
  comments,
  profilesById,
  nowMs,
  isLocalPreview = false,
  onReportUpdated,
  onPostRemoved,
  onStoryRemoved,
  onCommentRemoved,
  onAuditLogged,
  onNotify,
}: AdminModerationTabProps) {
  const [statusFilter, setStatusFilter] = useState<'open' | 'resolved' | 'dismissed' | 'all'>('open');
  const [notesByReport, setNotesByReport] = useState<Record<string, string>>({});
  const [proactiveTab, setProactiveTab] = useState<'posts' | 'stories' | 'comments'>('posts');
  const [confirmRemoveKey, setConfirmRemoveKey] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const filteredReports = useMemo(() => {
    return reports
      .filter((r) => (statusFilter === 'all' ? true : r.status === statusFilter))
      .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  }, [reports, statusFilter]);

  async function appendAudit(
    action: string,
    targetType: string,
    targetId: string,
    details: Record<string, unknown>
  ) {
    const localEntry: AdminAuditLog = {
      id: `local-audit-${crypto.randomUUID()}`,
      actor_id: actorId,
      action,
      target_type: targetType,
      target_id: targetId,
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
        target_type: targetType,
        target_id: targetId,
        details,
      })
      .select('*')
      .single();

    if (data) {
      onAuditLogged(data as AdminAuditLog);
    } else {
      onAuditLogged(localEntry);
    }
  }

  async function handleResolveReport(
    report: Report,
    nextStatus: ReportStatus,
    removeTarget: boolean
  ) {
    setBusyId(report.id);
    const note = (notesByReport[report.id] ?? '').trim();
    const reviewedAt = new Date().toISOString();

    if (removeTarget) {
      if (!isLocalPreview) {
        const table =
          report.target_type === 'post'
            ? 'posts'
            : report.target_type === 'story'
              ? 'stories'
              : report.target_type === 'comment'
                ? 'comments'
                : null;
        if (table) {
          const { data: deletedRows, error: deleteError } = await supabase
            .from(table)
            .delete()
            .eq('id', report.target_id)
            .select('id');
          if (deleteError || !deletedRows || deletedRows.length === 0) {
            setBusyId(null);
            onNotify(
              deleteError?.message ||
                `Could not delete ${report.target_type}. It may already be removed or blocked by policy.`,
              'error'
            );
            return;
          }
        }
      }

      if (report.target_type === 'post') onPostRemoved(report.target_id);
      if (report.target_type === 'story') onStoryRemoved(report.target_id);
      if (report.target_type === 'comment') onCommentRemoved(report.target_id);
    }

    const updatedLocal: Report = {
      ...report,
      status: nextStatus,
      reviewed_by: actorId,
      reviewed_at: reviewedAt,
      resolution_note: note,
    };

    if (!isLocalPreview) {
      const { data, error } = await supabase
        .from('reports')
        .update({
          status: nextStatus,
          reviewed_by: actorId,
          reviewed_at: reviewedAt,
          resolution_note: note,
        })
        .eq('id', report.id)
        .select('*')
        .single();

      if (error || !data) {
        setBusyId(null);
        onNotify(error?.message || 'Could not update report.', 'error');
        return;
      }
      onReportUpdated(data as Report);
    } else {
      onReportUpdated(updatedLocal);
    }

    await appendAudit(
      nextStatus === 'dismissed' ? 'report_dismissed' : 'report_resolved',
      report.target_type,
      report.target_id,
      {
        report_id: report.id,
        removed_content: removeTarget,
        note,
      }
    );

    setBusyId(null);
    onNotify(
      nextStatus === 'dismissed'
        ? 'Report dismissed.'
        : removeTarget
          ? 'Violating content removed & report resolved.'
          : 'Report marked resolved.',
      'success'
    );
  }

  async function handleProactiveRemove(
    kind: 'post' | 'story' | 'comment',
    targetId: string,
    authorHandle: string
  ) {
    setBusyId(targetId);
    if (!isLocalPreview) {
      const table =
        kind === 'post' ? 'posts' : kind === 'story' ? 'stories' : 'comments';
      const { data: deletedRows, error } = await supabase
        .from(table)
        .delete()
        .eq('id', targetId)
        .select('id');
      if (error || !deletedRows || deletedRows.length === 0) {
        setBusyId(null);
        onNotify(
          error?.message ||
            `Could not delete ${kind}. It may already be removed or blocked by policy.`,
          'error'
        );
        return;
      }
    }

    if (kind === 'post') onPostRemoved(targetId);
    if (kind === 'story') onStoryRemoved(targetId);
    if (kind === 'comment') onCommentRemoved(targetId);

    await appendAudit('content_removed', kind, targetId, {
      author_username: authorHandle,
      proactive: true,
    });

    setConfirmRemoveKey(null);
    setBusyId(null);
    onNotify(`Removed ${kind} by @${authorHandle}.`, 'info');
  }

  function renderStatusBadge(status: ReportStatus) {
    if (status === 'open') {
      return (
        <span className="rounded-full border border-amber-500/35 bg-amber-500/14 px-2.5 py-0.5 text-[11px] font-bold text-[var(--warning)]">
          Open
        </span>
      );
    }
    if (status === 'resolved') {
      return (
        <span className="rounded-full border border-emerald-500/35 bg-emerald-500/14 px-2.5 py-0.5 text-[11px] font-bold text-[var(--success)]">
          Resolved
        </span>
      );
    }
    return (
      <span className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--text-muted)]">
        Dismissed
      </span>
    );
  }

  return (
    <div className="space-y-5">
      {/* 1. Reports Queue */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold">
              Community Reports Queue
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Review flagged posts, stories, comments, and accounts.
            </p>
          </div>

          <div className="flex flex-wrap gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-1">
            {(['open', 'resolved', 'dismissed', 'all'] as const).map((st) => {
              const count =
                st === 'all'
                  ? reports.length
                  : reports.filter((r) => r.status === st).length;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`min-h-[34px] rounded-lg px-2.5 text-xs font-bold capitalize cursor-pointer ${
                    statusFilter === st
                      ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                  }`}
                >
                  {st} ({count})
                </button>
              );
            })}
          </div>
        </div>

        {filteredReports.length === 0 ? (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 p-8 text-center text-xs text-[var(--text-muted)]">
            No {statusFilter === 'all' ? '' : statusFilter} reports in the queue.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredReports.map((r) => {
              const reporter = profilesById[r.reporter_id];
              const targetPost =
                r.target_type === 'post'
                  ? posts.find((p) => p.id === r.target_id)
                  : null;
              const targetStory =
                r.target_type === 'story'
                  ? stories.find((s) => s.id === r.target_id)
                  : null;
              const targetComment =
                r.target_type === 'comment'
                  ? comments.find((c) => c.id === r.target_id)
                  : null;

              const previewSnippet =
                targetPost?.content ||
                targetStory?.caption ||
                targetComment?.content ||
                `Target ID: ${r.target_id}`;

              return (
                <div
                  key={r.id}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/65 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <Flag className="h-3.5 w-3.5 text-[var(--warning)]" />
                      <span className="rounded-lg bg-[var(--accent-soft)] px-2 py-0.5 font-extrabold uppercase text-[var(--accent-text)]">
                        {r.target_type}
                      </span>
                      <span className="text-[var(--text-muted)]">
                        Reported by{' '}
                        <strong className="text-[var(--text)]">
                          @{reporter?.username || 'member'}
                        </strong>
                      </span>
                      <span className="text-[var(--text-muted)]">
                        &middot; {formatRelativeTime(r.created_at, nowMs)}
                      </span>
                    </div>
                    {renderStatusBadge(r.status)}
                  </div>

                  <p className="text-xs sm:text-sm font-semibold text-[var(--text)]">
                    Reason: {r.reason}
                  </p>

                  <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-xs text-[var(--text-muted)]">
                    {previewSnippet}
                  </div>

                  {r.status === 'open' ? (
                    <div className="space-y-2.5">
                      <input
                        type="text"
                        value={notesByReport[r.id] ?? ''}
                        onChange={(e) =>
                          setNotesByReport((prev) => ({
                            ...prev,
                            [r.id]: e.target.value,
                          }))
                        }
                        placeholder="Resolution note for audit log (optional)…"
                        className="min-h-[38px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
                      />
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={busyId === r.id}
                          onClick={() =>
                            void handleResolveReport(r, 'dismissed', false)
                          }
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-xs font-bold text-[var(--text)] cursor-pointer"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>Dismiss Report</span>
                        </button>

                        {r.target_type !== 'user' && (
                          <button
                            type="button"
                            disabled={busyId === r.id}
                            onClick={() =>
                              void handleResolveReport(r, 'resolved', true)
                            }
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 text-xs font-bold text-white cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Remove Content &amp; Resolve</span>
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={busyId === r.id}
                          onClick={() =>
                            void handleResolveReport(r, 'resolved', false)
                          }
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 text-xs font-bold text-[var(--accent-contrast)] cursor-pointer"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Resolve</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    r.resolution_note && (
                      <p className="text-xs text-[var(--text-muted)]">
                        Resolution note: {r.resolution_note}
                      </p>
                    )
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 2. Proactive Recent Content Moderation */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold">
              Recent Content Stream
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Proactively remove violating posts, stories, or comments.
            </p>
          </div>

          <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-1">
            {(
              [
                { id: 'posts', label: `Posts (${posts.length})` },
                { id: 'stories', label: `Stories (${stories.length})` },
                { id: 'comments', label: `Comments (${comments.length})` },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setProactiveTab(item.id)}
                className={`min-h-[34px] rounded-lg px-2.5 text-xs font-bold cursor-pointer ${
                  proactiveTab === item.id
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {proactiveTab === 'posts' && (
          <div className="space-y-2.5">
            {posts.slice(0, 20).map((p) => {
              const handle = profilesById[p.author_id]?.username || 'member';
              const key = `post:${p.id}`;
              return (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/65 p-3.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-[var(--text)]">
                      @{handle} &middot;{' '}
                      <span className="uppercase text-[var(--accent-text)]">
                        {p.post_type}
                      </span>{' '}
                      &middot; {formatRelativeTime(p.created_at, nowMs)}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-[var(--text-muted)]">
                      {p.content || '(Media post)'}
                    </p>
                  </div>

                  {confirmRemoveKey === key ? (
                    <span className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busyId === p.id}
                        onClick={() =>
                          void handleProactiveRemove('post', p.id, handle)
                        }
                        className="min-h-[34px] rounded-lg bg-rose-600 px-3 text-xs font-bold text-white cursor-pointer"
                      >
                        Confirm Remove
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRemoveKey(null)}
                        className="min-h-[34px] rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-semibold text-[var(--text-muted)] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmRemoveKey(key)}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 text-xs font-bold text-[var(--danger)] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>
              );
            })}
            {posts.length === 0 && (
              <p className="py-4 text-center text-xs text-[var(--text-muted)]">
                No recent posts.
              </p>
            )}
          </div>
        )}

        {proactiveTab === 'stories' && (
          <div className="space-y-2.5">
            {stories.slice(0, 20).map((s) => {
              const handle = profilesById[s.author_id]?.username || 'member';
              const key = `story:${s.id}`;
              return (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/65 p-3.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-[var(--text)]">
                      @{handle} &middot; {s.media_type} story &middot;{' '}
                      {formatRelativeTime(s.created_at, nowMs)}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-[var(--text-muted)]">
                      {s.caption || '(No caption)'}
                    </p>
                  </div>

                  {confirmRemoveKey === key ? (
                    <span className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busyId === s.id}
                        onClick={() =>
                          void handleProactiveRemove('story', s.id, handle)
                        }
                        className="min-h-[34px] rounded-lg bg-rose-600 px-3 text-xs font-bold text-white cursor-pointer"
                      >
                        Confirm Remove
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRemoveKey(null)}
                        className="min-h-[34px] rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-semibold text-[var(--text-muted)] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmRemoveKey(key)}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 text-xs font-bold text-[var(--danger)] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>
              );
            })}
            {stories.length === 0 && (
              <p className="py-4 text-center text-xs text-[var(--text-muted)]">
                No active stories.
              </p>
            )}
          </div>
        )}

        {proactiveTab === 'comments' && (
          <div className="space-y-2.5">
            {comments.slice(0, 20).map((c) => {
              const handle = profilesById[c.author_id]?.username || 'member';
              const key = `comment:${c.id}`;
              return (
                <div
                  key={c.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/65 p-3.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="inline-flex items-center gap-1 text-xs font-bold text-[var(--text)]">
                      <MessageCircle className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                      <span>@{handle}</span>
                    </p>
                    <p className="mt-0.5 truncate text-xs text-[var(--text-muted)]">
                      {c.content || '(GIF comment)'}
                    </p>
                  </div>

                  {confirmRemoveKey === key ? (
                    <span className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busyId === c.id}
                        onClick={() =>
                          void handleProactiveRemove('comment', c.id, handle)
                        }
                        className="min-h-[34px] rounded-lg bg-rose-600 px-3 text-xs font-bold text-white cursor-pointer"
                      >
                        Confirm Remove
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRemoveKey(null)}
                        className="min-h-[34px] rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-semibold text-[var(--text-muted)] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmRemoveKey(key)}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 text-xs font-bold text-[var(--danger)] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>
              );
            })}
            {comments.length === 0 && (
              <p className="py-4 text-center text-xs text-[var(--text-muted)]">
                No recent comments.
              </p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
