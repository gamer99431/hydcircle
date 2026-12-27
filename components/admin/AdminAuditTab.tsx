'use client';

import { useMemo, useState } from 'react';
import { ScrollText, Search } from 'lucide-react';
import { formatRelativeTime } from '@/lib/feed-utils';
import type { AdminAuditLog, Profile } from '@/lib/types';

interface AdminAuditTabProps {
  logs: AdminAuditLog[];
  profilesById: Record<string, Profile>;
  nowMs: number;
}

export function getAuditActionBadgeClass(action: string): string {
  if (action.includes('suspended') || action.includes('deleted') || action.includes('removed')) {
    return 'border border-rose-500/35 bg-rose-500/14 text-[var(--danger)]';
  }
  if (action.includes('role_changed')) {
    return 'border border-amber-500/35 bg-amber-500/14 text-[var(--warning)]';
  }
  if (action.includes('restored') || action.includes('resolved') || action.includes('created')) {
    return 'border border-emerald-500/35 bg-emerald-500/14 text-[var(--success)]';
  }
  return 'border border-[var(--accent)]/35 bg-[var(--accent-soft)] text-[var(--accent-text)]';
}

export default function AdminAuditTab({
  logs,
  profilesById,
  nowMs,
}: AdminAuditTabProps) {
  const [query, setQuery] = useState('');
  const [actionFilter, setActionFilter] = useState('all');

  const distinctActions = useMemo(() => {
    const set = new Set<string>();
    for (const l of logs) set.add(l.action);
    return Array.from(set).sort();
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return logs
      .filter((l) => {
        if (actionFilter !== 'all' && l.action !== actionFilter) return false;
        if (!q) return true;
        const actorHandle =
          profilesById[l.actor_id]?.username?.toLowerCase() ?? '';
        const detailJson = JSON.stringify(l.details ?? {}).toLowerCase();
        return (
          l.action.toLowerCase().includes(q) ||
          l.target_type.toLowerCase().includes(q) ||
          l.target_id.toLowerCase().includes(q) ||
          actorHandle.includes(q.replace(/^@/, '')) ||
          detailJson.includes(q)
        );
      })
      .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  }, [actionFilter, logs, profilesById, query]);

  return (
    <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-extrabold">
            Admin Audit Log ({logs.length})
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Immutable timeline of role changes, suspensions, report resolutions,
            and channel updates.
          </p>
        </div>

        <select
          aria-label="Filter audit events by action"
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          className="min-h-[38px] rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs font-bold text-[var(--text)] outline-none focus:border-[var(--accent)]"
        >
          <option value="all">All Actions</option>
          {distinctActions.map((act) => (
            <option key={act} value={act}>
              {act}
            </option>
          ))}
        </select>
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-muted)]" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search actor @username, action, target, or details…"
          className="min-h-[42px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] pl-10 pr-3.5 text-xs sm:text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
        />
      </div>

      {filteredLogs.length === 0 ? (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 p-8 text-center text-xs text-[var(--text-muted)]">
          No audit events match your filter.
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredLogs.map((entry) => {
            const actor = profilesById[entry.actor_id];
            const actorHandle = actor?.username || 'staff';
            const badgeClass = getAuditActionBadgeClass(entry.action);

            return (
              <div
                key={entry.id}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/65 p-3.5 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <ScrollText className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${badgeClass}`}
                    >
                      {entry.action}
                    </span>
                    <span className="font-bold text-[var(--text)]">
                      by @{actorHandle}
                    </span>
                    <span className="text-[var(--text-muted)]">
                      &rarr; {entry.target_type}:{entry.target_id.slice(0, 24)}
                    </span>
                  </div>

                  <span className="text-[11px] text-[var(--text-muted)]">
                    {formatRelativeTime(entry.created_at, nowMs)}
                  </span>
                </div>

                {entry.details && Object.keys(entry.details).length > 0 && (
                  <div className="flex flex-wrap gap-1.5 text-[11px]">
                    {Object.entries(entry.details).map(([k, v]) => {
                      if (v === '' || v === null || v === undefined) {
                        return null;
                      }
                      return (
                        <span
                          key={k}
                          className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[var(--text-muted)]"
                        >
                          <strong className="text-[var(--text)]">{k}:</strong>{' '}
                          {String(v)}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
