'use client';

import { Motion } from '@/components/Motion';

import { useMemo, useState } from 'react';
import { Lock, Search, Shield, UserPlus, X } from 'lucide-react';
import UserAvatar from '@/components/UserAvatar';
import {
  canManageAdminTeam,
  getAssignableRoles,
  getRoleMeta,
  isStaffRole,
  ROLE_RANK,
} from '@/lib/rbac';
import { supabase } from '@/lib/supabase';
import type { AdminAuditLog, Profile, UserRole } from '@/lib/types';

interface AdminTeamTabProps {
  actorId: string;
  actorRole: UserRole;
  users: Profile[];
  isLocalPreview?: boolean;
  onUserUpdated: (updated: Profile) => void;
  onAuditLogged: (entry: AdminAuditLog) => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export default function AdminTeamTab({
  actorId,
  actorRole,
  users,
  isLocalPreview = false,
  onUserUpdated,
  onAuditLogged,
  onNotify,
}: AdminTeamTabProps) {
  const canManageTeam = canManageAdminTeam(actorRole);

  const [memberQuery, setMemberQuery] = useState('');
  const promoteOptions = getAssignableRoles(actorRole, 'member');
  const [selectedPromoteRole, setSelectedPromoteRole] = useState<UserRole>(
    promoteOptions[0] ?? 'admin'
  );

  // In-page Role Change confirmation modal
  const [pendingRoleChange, setPendingRoleChange] = useState<{
    target: Profile;
    nextRole: UserRole;
  } | null>(null);
  const [roleNote, setRoleNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const staffRoster = useMemo(() => {
    return users
      .filter((u) => isStaffRole(u.role))
      .sort((a, b) => ROLE_RANK[b.role] - ROLE_RANK[a.role]);
  }, [users]);

  const founderCount = useMemo(
    () =>
      users.filter((u) => u.role === 'founder' && !u.is_suspended).length,
    [users]
  );

  const candidateMembers = useMemo(() => {
    const q = memberQuery.trim().toLowerCase().replace(/^@/, '');
    return users
      .filter((u) => u.role === 'member' && !u.is_suspended)
      .filter((u) => (!q ? true : u.username.toLowerCase().includes(q)))
      .slice(0, 8);
  }, [memberQuery, users]);

  async function handleConfirmRoleChange(e: React.FormEvent) {
    e.preventDefault();
    if (!pendingRoleChange) return;

    const { target, nextRole } = pendingRoleChange;
    setSubmitting(true);

    if (isLocalPreview) {
      const updated: Profile = {
        ...target,
        role: nextRole,
        updated_at: new Date().toISOString(),
      };
      onUserUpdated(updated);
      onAuditLogged({
        id: `local-audit-${crypto.randomUUID()}`,
        actor_id: actorId,
        action: 'role_changed',
        target_type: 'user',
        target_id: target.id,
        details: {
          actor_role: actorRole,
          target_username: target.username,
          previous_role: target.role,
          new_role: nextRole,
          note: roleNote.trim(),
        },
        created_at: new Date().toISOString(),
      });
      setSubmitting(false);
      setPendingRoleChange(null);
      setRoleNote('');
      onNotify(
        `Updated @${target.username} to ${getRoleMeta(nextRole).label}!`,
        'success'
      );
      return;
    }

    const { data, error } = await supabase.rpc('admin_set_user_role', {
      target_user_id: target.id,
      new_role: nextRole,
      note: roleNote.trim(),
    });
    setSubmitting(false);

    if (error || !data) {
      onNotify(error?.message || 'Could not update staff role.', 'error');
      return;
    }

    onUserUpdated(data as Profile);
    setPendingRoleChange(null);
    setRoleNote('');
    onNotify(
      `Updated @${target.username} to ${getRoleMeta(nextRole).label}!`,
      'success'
    );
  }

  return (
    <div className="space-y-5">
      {/* 1. Staff Roster */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold">
              CityCircle Admin Team ({staffRoster.length})
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Hierarchy: Founder &rarr; Co-Founder &rarr; Admin.
            </p>
          </div>

          {!canManageTeam && (
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-xs font-bold text-[var(--text-muted)]">
              <Lock className="h-3.5 w-3.5 text-[var(--accent-text)]" />
              <span>Read-only roster for Admins</span>
            </span>
          )}
        </div>

        <div className="space-y-2.5">
          {staffRoster.map((staff) => {
            const meta = getRoleMeta(staff.role);
            const assignable = getAssignableRoles(actorRole, staff.role, {
              isSelf: staff.id === actorId,
              founderCount,
            });

            return (
              <div
                key={staff.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/65 p-3.5"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <UserAvatar
                    avatarUrl={staff.avatar_url}
                    avatarIcon={staff.avatar_icon}
                    username={staff.username}
                    size="md"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-extrabold text-[var(--text)]">
                        @{staff.username}
                        {staff.id === actorId ? ' (You)' : ''}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${meta.badgeClass}`}
                      >
                        <span>{meta.emoji}</span>
                        <span>{meta.label}</span>
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                      {meta.description}
                    </p>
                  </div>
                </div>

                {canManageTeam && assignable.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {assignable.map((nextRole) => {
                      const nextMeta = getRoleMeta(nextRole);
                      return (
                        <button
                          key={nextRole}
                          type="button"
                          onClick={() => {
                            setRoleNote('');
                            setPendingRoleChange({ target: staff, nextRole });
                          }}
                          className={`min-h-[36px] rounded-xl border px-3 text-xs font-bold cursor-pointer ${
                            nextRole === 'member'
                              ? 'border-rose-500/35 bg-rose-500/10 text-[var(--danger)]'
                              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--accent)]'
                          }`}
                        >
                          {nextRole === 'member'
                            ? 'Revoke Staff'
                            : `Set ${nextMeta.label}`}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--text-muted)]">
                    <Shield className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                    <span>{meta.label}</span>
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 2. Add to Admin Team (Founders & Co-Founders only) */}
      {canManageTeam && promoteOptions.length > 0 && (
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold">
                Add Member to Admin Team
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                {actorRole === 'founder'
                  ? 'As Founder, you can appoint Co-Founders and Admins.'
                  : 'As Co-Founder, you can appoint and manage Admins.'}
              </p>
            </div>

            <select
              aria-label="Role to grant"
              value={selectedPromoteRole}
              onChange={(e) =>
                setSelectedPromoteRole(e.target.value as UserRole)
              }
              className="min-h-[38px] rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs font-bold text-[var(--text)] outline-none focus:border-[var(--accent)]"
            >
              {promoteOptions.map((r) => {
                const m = getRoleMeta(r);
                return (
                  <option key={r} value={r}>
                    Grant {m.emoji} {m.label}
                  </option>
                );
              })}
            </select>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-muted)]" />
            <input
              type="search"
              value={memberQuery}
              onChange={(e) => setMemberQuery(e.target.value)}
              placeholder="Search active @members to promote…"
              className="min-h-[42px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] pl-10 pr-3.5 text-xs sm:text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div className="space-y-2">
            {candidateMembers.map((m) => {
              const targetRole = promoteOptions.includes(selectedPromoteRole)
                ? selectedPromoteRole
                : promoteOptions[0];
              const targetMeta = getRoleMeta(targetRole);

              return (
                <div
                  key={m.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 p-3"
                >
                  <div className="flex items-center gap-2.5">
                    <UserAvatar
                      avatarUrl={m.avatar_url}
                      avatarIcon={m.avatar_icon}
                      username={m.username}
                      size="sm"
                    />
                    <div>
                      <p className="text-sm font-bold text-[var(--text)]">
                        @{m.username}
                      </p>
                      <p className="text-xs text-[var(--text-muted)]">
                        {m.bio || 'CityCircle member'}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setRoleNote('');
                      setPendingRoleChange({ target: m, nextRole: targetRole });
                    }}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 text-xs font-bold text-[var(--accent-contrast)] cursor-pointer"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>Make {targetMeta.label}</span>
                  </button>
                </div>
              );
            })}

            {candidateMembers.length === 0 && (
              <p className="py-4 text-center text-xs text-[var(--text-muted)]">
                No matching regular members found.
              </p>
            )}
          </div>
        </section>
      )}

      {/* In-Page Confirm Role Change Modal */}
      <Motion kind="modal">{pendingRoleChange && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setPendingRoleChange(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => void handleConfirmRoleChange(e)}
            className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[var(--text)]">
                Confirm Role Change
              </h3>
              <button
                type="button"
                aria-label="Close dialog"
                onClick={() => setPendingRoleChange(null)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs sm:text-sm leading-relaxed text-[var(--text-muted)]">
              Change{' '}
              <strong className="text-[var(--text)]">
                @{pendingRoleChange.target.username}
              </strong>{' '}
              from{' '}
              <strong>
                {getRoleMeta(pendingRoleChange.target.role).label}
              </strong>{' '}
              to{' '}
              <strong className="text-[var(--accent-text)]">
                {getRoleMeta(pendingRoleChange.nextRole).label}
              </strong>
              ? This action is logged in the permanent Admin Audit Log.
            </p>

            <input
              type="text"
              value={roleNote}
              onChange={(e) => setRoleNote(e.target.value)}
              placeholder="Optional audit note (e.g., Moderation lead for tech channels)"
              className="min-h-[40px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingRoleChange(null)}
                className="min-h-[40px] rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-4 text-xs font-semibold text-[var(--text)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[40px] rounded-xl bg-[var(--accent)] px-4 text-xs font-bold text-[var(--accent-contrast)] disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Updating…' : 'Confirm Role Update'}
              </button>
            </div>
          </form>
        </div>
      )}</Motion>
    </div>
  );
}
