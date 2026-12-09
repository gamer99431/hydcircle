'use client';

import { useMemo, useState } from 'react';
import {
  Search,
  UserX,
  UserCheck,
  Lock,
  Globe,
  X,
  AlertTriangle,
} from 'lucide-react';
import type { Profile, UserRole } from '@/lib/types';
import {
  canSuspendUser,
  getRoleMeta,
  normalizeRole,
  ROLE_RANK,
} from '@/lib/rbac';
import { Avatar } from '@/components/Avatar';

interface AdminUsersTabProps {
  currentStaff: Profile;
  profiles: Profile[];
  busyId: string | null;
  onSetSuspension: (
    target: Profile,
    suspend: boolean,
    reason: string
  ) => Promise<void>;
}

type StatusFilter = 'all' | 'active' | 'suspended' | 'online';

export function AdminUsersTab({
  currentStaff,
  profiles,
  busyId,
  onSetSuspension,
}: AdminUsersTabProps) {
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<UserRole | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  // In-page Suspend Reason modal state (no browser prompt())
  const [suspendingTarget, setSuspendingTarget] = useState<Profile | null>(null);
  const [suspendReason, setSuspendReason] = useState('');

  const filteredUsers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...profiles]
      .filter((p) => {
        const role = normalizeRole(p.role);
        if (roleFilter !== 'all' && role !== roleFilter) return false;
        if (statusFilter === 'active' && p.is_suspended) return false;
        if (statusFilter === 'suspended' && !p.is_suspended) return false;
        if (
          statusFilter === 'online' &&
          (p.presence !== 'online' || p.is_suspended)
        ) {
          return false;
        }
        if (!q) return true;
        return (
          p.username.toLowerCase().includes(q) ||
          (p.bio ?? '').toLowerCase().includes(q) ||
          (p.status_today ?? '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const rankDiff =
          ROLE_RANK[normalizeRole(b.role)] - ROLE_RANK[normalizeRole(a.role)];
        if (rankDiff !== 0) return rankDiff;
        return b.created_at.localeCompare(a.created_at);
      });
  }, [profiles, query, roleFilter, statusFilter]);

  async function handleConfirmSuspend(e: React.FormEvent) {
    e.preventDefault();
    if (!suspendingTarget) return;
    await onSetSuspension(suspendingTarget, true, suspendReason.trim());
    setSuspendingTarget(null);
    setSuspendReason('');
  }

  return (
    <section className="bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold">
            User Directory ({filteredUsers.length} / {profiles.length})
          </h2>
          <p className="text-xs text-[var(--hc-muted)]">
            Search members, inspect role &amp; privacy settings, and suspend or restore accounts.
          </p>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
        <div className="sm:col-span-6 relative">
          <Search className="w-4 h-4 text-[var(--hc-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by @username or bio..."
            className="w-full rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] pl-9 pr-3 py-2 text-xs outline-none focus:border-[var(--hc-accent)]"
          />
        </div>

        <select
          aria-label="Filter users by role"
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value as UserRole | 'all')}
          className="sm:col-span-3 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] px-3 py-2 text-xs font-semibold outline-none focus:border-[var(--hc-accent)]"
        >
          <option value="all">All Roles</option>
          <option value="founder">Founder</option>
          <option value="co_founder">Co-Founder</option>
          <option value="admin">Admin</option>
          <option value="member">Member</option>
        </select>

        <select
          aria-label="Filter users by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
          className="sm:col-span-3 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] px-3 py-2 text-xs font-semibold outline-none focus:border-[var(--hc-accent)]"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active</option>
          <option value="online">Online Now</option>
          <option value="suspended">Suspended</option>
        </select>
      </div>

      {/* User Rows */}
      {filteredUsers.length === 0 ? (
        <div className="p-8 text-center rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs text-[var(--hc-muted)]">
          No users match your current search and filters.
        </div>
      ) : (
        <div className="divide-y divide-[var(--hc-border)]">
          {filteredUsers.map((user) => {
            const roleMeta = getRoleMeta(user.role);
            const isSelf = user.id === currentStaff.id;
            const canModerate = canSuspendUser(
              currentStaff.role,
              user.role,
              isSelf
            );
            const isBusy = busyId === user.id;

            return (
              <div
                key={user.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <Avatar profile={user} size="sm" showPresence />
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="font-bold">@{user.username}</span>
                      {isSelf && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[var(--hc-accent-soft)] text-[var(--hc-accent)]">
                          You
                        </span>
                      )}
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${roleMeta.badgeClass}`}
                      >
                        {roleMeta.emoji} {roleMeta.label}
                      </span>
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-[var(--hc-muted)]">
                        {user.account_privacy === 'private' ? (
                          <>
                            <Lock className="w-2.5 h-2.5" /> Private
                          </>
                        ) : (
                          <>
                            <Globe className="w-2.5 h-2.5" /> Public
                          </>
                        )}
                      </span>
                      <span className="text-[10px] capitalize text-[var(--hc-muted)]">
                        · {user.presence || 'offline'}
                      </span>
                      {user.is_suspended && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-500 border border-rose-500/35">
                          Suspended
                        </span>
                      )}
                    </div>

                    {user.bio && (
                      <p className="text-xs text-[var(--hc-muted)] line-clamp-1">
                        {user.bio}
                      </p>
                    )}

                    {user.is_suspended && user.suspended_reason && (
                      <p className="text-[11px] text-rose-500">
                        Reason: {user.suspended_reason}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 sm:self-center">
                  {canModerate ? (
                    user.is_suspended ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void onSetSuspension(user, false, '')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        Restore
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setSuspendingTarget(user);
                          setSuspendReason('');
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 text-rose-500 text-xs font-semibold hover:bg-rose-500 hover:text-white transition disabled:opacity-50 cursor-pointer"
                      >
                        <UserX className="w-3.5 h-3.5" />
                        Suspend
                      </button>
                    )
                  ) : (
                    <span className="text-[11px] text-[var(--hc-muted)]">
                      {isSelf ? 'Current session' : 'Protected rank'}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* In-Page Suspend Reason Modal */}
      {suspendingTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSuspendingTarget(null)}
        >
          <form
            onSubmit={handleConfirmSuspend}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[90dvh] overflow-y-auto bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-2xl p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-rose-500" />
                <h3 className="text-base font-bold">
                  Suspend @{suspendingTarget.username}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSuspendingTarget(null)}
                className="p-1.5 rounded-lg hover:bg-[var(--hc-surface-2)] cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[var(--hc-muted)] leading-relaxed">
              Suspending this account immediately blocks posting, Public Stories, commenting, and sending DMs, and records an entry in the Admin Audit Log.
            </p>

            <div className="space-y-1.5">
              <label
                htmlFor="suspend-reason-input"
                className="block text-xs font-semibold"
              >
                Suspension Reason
              </label>
              <textarea
                id="suspend-reason-input"
                rows={3}
                value={suspendReason}
                onChange={(e) => setSuspendReason(e.target.value)}
                required
                placeholder="e.g., Repeated spam links in #hitech-jobs"
                className="w-full rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] px-3 py-2 text-xs outline-none focus:border-[var(--hc-accent)] resize-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setSuspendingTarget(null)}
                className="px-3.5 py-2 rounded-xl border border-[var(--hc-border)] bg-[var(--hc-surface-2)] text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === suspendingTarget.id || !suspendReason.trim()}
                className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-500 disabled:opacity-50 cursor-pointer"
              >
                Confirm Suspension
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
