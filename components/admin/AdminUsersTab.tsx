'use client';

import { Motion } from '@/components/Motion';

import { useMemo, useState } from 'react';
import {
  RotateCcw,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import UserAvatar from '@/components/UserAvatar';
import { PRESENCE_OPTIONS } from '@/lib/constants';
import { canSuspendUser, ROLE_RANK } from '@/lib/rbac';
import { getPlatformRoleBadge, RoleBadge } from '@/features/admin-roles';
import { supabase } from '@/lib/supabase';
import type { AdminAuditLog, Profile, UserRole } from '@/lib/types';

interface AdminUsersTabProps {
  actorId: string;
  actorRole: UserRole;
  users: Profile[];
  isLocalPreview?: boolean;
  onUserUpdated: (updated: Profile) => void;
  onAuditLogged: (entry: AdminAuditLog) => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export default function AdminUsersTab({
  actorId,
  actorRole,
  users,
  isLocalPreview = false,
  onUserUpdated,
  onAuditLogged,
  onNotify,
}: AdminUsersTabProps) {
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<
    'all' | 'founder' | 'admin' | 'member'
  >('all');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'active' | 'suspended'
  >('all');

  const [suspendTarget, setSuspendTarget] = useState<Profile | null>(null);
  const [suspendReason, setSuspendReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const filteredUsers = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/^@/, '');
    return users
      .filter((u) => {
        if (roleFilter === 'founder' && u.role !== 'founder') return false;
        if (
          roleFilter === 'admin' &&
          u.role !== 'admin' &&
          u.role !== 'co_founder'
        ) {
          return false;
        }
        if (roleFilter === 'member' && u.role !== 'member') return false;
        if (statusFilter === 'active' && u.is_suspended) return false;
        if (statusFilter === 'suspended' && !u.is_suspended) return false;
        if (!q) return true;
        return (
          u.username.toLowerCase().includes(q) ||
          u.bio.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => ROLE_RANK[b.role] - ROLE_RANK[a.role]);
  }, [query, roleFilter, statusFilter, users]);

  async function handleSuspendSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!suspendTarget) return;

    const cleanReason =
      suspendReason.trim() || 'Community guidelines violation';
    setSubmitting(true);

    if (isLocalPreview) {
      const updated: Profile = {
        ...suspendTarget,
        is_suspended: true,
        suspended_reason: cleanReason,
        suspended_at: new Date().toISOString(),
      };
      onUserUpdated(updated);
      onAuditLogged({
        id: `local-audit-${crypto.randomUUID()}`,
        actor_id: actorId,
        action: 'user_suspended',
        target_type: 'user',
        target_id: suspendTarget.id,
        details: {
          actor_role: actorRole,
          target_username: suspendTarget.username,
          reason: cleanReason,
        },
        created_at: new Date().toISOString(),
      });
      setSubmitting(false);
      setSuspendTarget(null);
      setSuspendReason('');
      onNotify(`Suspended @${suspendTarget.username}.`, 'info');
      return;
    }

    const { data, error } = await supabase.rpc('admin_set_suspension', {
      target_user_id: suspendTarget.id,
      suspend: true,
      reason: cleanReason,
    });
    setSubmitting(false);

    if (error || !data) {
      onNotify(error?.message || 'Could not suspend user.', 'error');
      return;
    }

    onUserUpdated(data as Profile);
    setSuspendTarget(null);
    setSuspendReason('');
    onNotify(`Suspended @${suspendTarget.username}.`, 'info');
  }

  async function handleRestore(target: Profile) {
    setSubmitting(true);
    if (isLocalPreview) {
      const updated: Profile = {
        ...target,
        is_suspended: false,
        suspended_reason: '',
        suspended_at: null,
      };
      onUserUpdated(updated);
      onAuditLogged({
        id: `local-audit-${crypto.randomUUID()}`,
        actor_id: actorId,
        action: 'user_restored',
        target_type: 'user',
        target_id: target.id,
        details: {
          actor_role: actorRole,
          target_username: target.username,
        },
        created_at: new Date().toISOString(),
      });
      setSubmitting(false);
      onNotify(`Restored @${target.username}.`, 'success');
      return;
    }

    const { data, error } = await supabase.rpc('admin_set_suspension', {
      target_user_id: target.id,
      suspend: false,
      reason: 'Restored by moderator',
    });
    setSubmitting(false);

    if (error || !data) {
      onNotify(error?.message || 'Could not restore account.', 'error');
      return;
    }

    onUserUpdated(data as Profile);
    onNotify(`Restored @${target.username}.`, 'success');
  }

  return (
    <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-extrabold">
            Community Users ({users.length})
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Search members by @username or bio and manage account suspensions by
            role rank.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            aria-label="Filter by role"
            value={roleFilter}
            onChange={(e) =>
              setRoleFilter(
                e.target.value as 'all' | 'founder' | 'admin' | 'member'
              )
            }
            className="min-h-[38px] rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs font-bold text-[var(--text)] outline-none focus:border-[var(--accent)]"
          >
            <option value="all">All Roles</option>
            <option value="founder">Founder</option>
            <option value="admin">Admin</option>
            <option value="member">Member</option>
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(
                e.target.value as 'all' | 'active' | 'suspended'
              )
            }
            className="min-h-[38px] rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs font-bold text-[var(--text)] outline-none focus:border-[var(--accent)]"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
          </select>
        </div>
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-muted)]" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search @username or bio…"
          className="min-h-[42px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] pl-10 pr-3.5 text-xs sm:text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
        />
      </div>

      <div className="space-y-2.5">
        {filteredUsers.map((u) => {
          const presenceOpt =
            PRESENCE_OPTIONS.find((p) => p.id === u.presence) ??
            PRESENCE_OPTIONS[2];
          const allowedToModerate = canSuspendUser(
            actorRole,
            u.role,
            u.id === actorId
          );

          return (
            <div
              key={u.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/65 p-3.5"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="relative shrink-0">
                  <UserAvatar
                    avatarUrl={u.avatar_url}
                    avatarIcon={u.avatar_icon}
                    username={u.username}
                    size="md"
                  />
                  <span
                    className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full ring-2 ring-[var(--surface)] ${presenceOpt.dotClass}`}
                  />
                </span>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-sm font-extrabold text-[var(--text)]">
                      @{u.username}
                    </span>
                    <RoleBadge
                      role={getPlatformRoleBadge(u.role, u.username)}
                    />
                    <span className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-muted)]">
                      {u.is_private ? 'Private' : 'Public'}
                    </span>
                    {u.is_suspended && (
                      <span className="rounded-full border border-rose-500/35 bg-rose-500/14 px-2 py-0.5 text-[10px] font-bold text-[var(--danger)]">
                        Suspended
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-xs text-[var(--text-muted)]">
                    {u.is_suspended && u.suspended_reason
                      ? `Reason: ${u.suspended_reason}`
                      : u.bio || 'CityCircle member'}
                  </p>
                </div>
              </div>

              <div>
                {allowedToModerate ? (
                  u.is_suspended ? (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleRestore(u)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/14 px-3 text-xs font-bold text-[var(--success)] cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Restore</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setSuspendTarget(u);
                        setSuspendReason('');
                      }}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 text-xs font-bold text-[var(--danger)] cursor-pointer"
                    >
                      <ShieldAlert className="h-3.5 w-3.5" />
                      <span>Suspend</span>
                    </button>
                  )
                ) : (
                  <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                    {u.id === actorId ? 'You' : 'Protected rank'}
                  </span>
                )}
              </div>
            </div>
          );
        })}

        {filteredUsers.length === 0 && (
          <p className="py-6 text-center text-xs text-[var(--text-muted)]">
            No matching users found.
          </p>
        )}
      </div>

      {/* In-Page Suspend Modal */}
      <Motion kind="modal">{suspendTarget && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setSuspendTarget(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => void handleSuspendSubmit(e)}
            className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[var(--text)]">
                Suspend @{suspendTarget.username}?
              </h3>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setSuspendTarget(null)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Suspension Reason (shown to account owner &amp; audit log)
              </label>
              <textarea
                rows={3}
                required
                value={suspendReason}
                onChange={(e) => setSuspendReason(e.target.value)}
                placeholder="Explain why this account is being suspended…"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-xs sm:text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSuspendTarget(null)}
                className="min-h-[40px] rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-4 text-xs font-semibold text-[var(--text)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[40px] rounded-xl bg-rose-600 px-4 text-xs font-bold text-white disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Suspending…' : 'Confirm Suspend'}
              </button>
            </div>
          </form>
        </div>
      )}</Motion>
    </section>
  );
}
