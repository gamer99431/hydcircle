'use client';

import { useMemo, useState } from 'react';
import { Crown, Search, UserPlus, ShieldCheck, X } from 'lucide-react';
import type { Profile, UserRole } from '@/lib/types';
import {
  canManageAdminTeam,
  getAssignableRoles,
  getRoleMeta,
  isStaffRole,
  normalizeRole,
  ROLE_RANK,
} from '@/lib/rbac';
import { Avatar } from '@/components/Avatar';

interface AdminTeamTabProps {
  currentStaff: Profile;
  profiles: Profile[];
  busyId: string | null;
  onSetUserRole: (target: Profile, newRole: UserRole) => Promise<void>;
}

export function AdminTeamTab({
  currentStaff,
  profiles,
  busyId,
  onSetUserRole,
}: AdminTeamTabProps) {
  const actorRole = normalizeRole(currentStaff.role);
  const canManage = canManageAdminTeam(actorRole);

  const [memberSearch, setMemberSearch] = useState('');
  const [selectedRolesByUser, setSelectedRolesByUser] = useState<
    Record<string, UserRole>
  >({});
  const [pendingRoleChange, setPendingRoleChange] = useState<{
    target: Profile;
    nextRole: UserRole;
  } | null>(null);

  const founderCount = useMemo(
    () =>
      profiles.filter(
        (p) => normalizeRole(p.role) === 'founder' && !p.is_suspended
      ).length,
    [profiles]
  );

  const staffMembers = useMemo(
    () =>
      profiles
        .filter((p) => isStaffRole(p.role))
        .sort((a, b) => {
          const rankDiff =
            ROLE_RANK[normalizeRole(b.role)] - ROLE_RANK[normalizeRole(a.role)];
          if (rankDiff !== 0) return rankDiff;
          return a.username.localeCompare(b.username);
        }),
    [profiles]
  );

  const promotableRolesForMembers = useMemo(
    () => getAssignableRoles(actorRole, 'member'),
    [actorRole]
  );

  const candidateMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return profiles
      .filter((p) => !isStaffRole(p.role) && !p.is_suspended)
      .filter((p) => {
        if (!q) return true;
        return (
          p.username.toLowerCase().includes(q) ||
          (p.bio ?? '').toLowerCase().includes(q)
        );
      })
      .slice(0, 12);
  }, [profiles, memberSearch]);

  return (
    <div className="space-y-5">
      {/* Add to Admin Team (Strictly for Founder & Co-Founder) */}
      {canManage ? (
        <section className="bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-[var(--hc-accent)]" />
                Add to Admin Team
              </h2>
              <p className="text-xs text-[var(--hc-muted)]">
                {actorRole === 'founder'
                  ? 'As Founder, you can promote trusted members to Co-Founder or Admin, and manage existing staff roles.'
                  : 'As Co-Founder, you can add or revoke Admins to help moderate and monitor HydCircle.'}
              </p>
            </div>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-[var(--hc-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={memberSearch}
              onChange={(e) => setMemberSearch(e.target.value)}
              placeholder="Search members by @username to promote..."
              className="w-full rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] pl-9 pr-3 py-2 text-xs outline-none focus:border-[var(--hc-accent)]"
            />
          </div>

          {candidateMembers.length === 0 ? (
            <div className="p-5 text-center rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs text-[var(--hc-muted)]">
              No eligible active members match &ldquo;{memberSearch}&rdquo;.
            </div>
          ) : (
            <div className="divide-y divide-[var(--hc-border)]">
              {candidateMembers.map((member) => {
                const defaultRole = promotableRolesForMembers.includes('admin')
                  ? 'admin'
                  : promotableRolesForMembers[0];
                const chosenRole = selectedRolesByUser[member.id] ?? defaultRole;
                const isBusy = busyId === member.id;

                return (
                  <div
                    key={member.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar profile={member} size="xs" showPresence />
                      <div className="min-w-0">
                        <p className="text-xs font-bold truncate">
                          @{member.username}
                        </p>
                        <p className="text-[11px] text-[var(--hc-muted)] truncate">
                          {member.bio || 'HydCircle member'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        aria-label={`Select role for @${member.username}`}
                        value={chosenRole}
                        onChange={(e) =>
                          setSelectedRolesByUser((prev) => ({
                            ...prev,
                            [member.id]: e.target.value as UserRole,
                          }))
                        }
                        className="rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] px-2.5 py-1.5 text-xs font-semibold outline-none"
                      >
                        {promotableRolesForMembers.map((r) => (
                          <option key={r} value={r}>
                            {getRoleMeta(r).emoji} {getRoleMeta(r).label}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        disabled={isBusy || !chosenRole}
                        onClick={() =>
                          setPendingRoleChange({
                            target: member,
                            nextRole: chosenRole,
                          })
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[var(--hc-accent)] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Add
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : (
        <div className="p-4 rounded-2xl bg-[var(--hc-surface)] border border-[var(--hc-border)] text-xs text-[var(--hc-muted)] flex items-center gap-2.5">
          <Crown className="w-4 h-4 text-amber-500 shrink-0" />
          <span>
            Read-only staff directory. Only <strong>Founders</strong> and{' '}
            <strong>Co-Founders</strong> can add, promote, or revoke Admin team roles.
          </span>
        </div>
      )}

      {/* Current Staff Roster */}
      <section className="bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-2xl p-4 sm:p-5 space-y-3">
        <div>
          <h2 className="text-base font-bold">
            Current Staff Roster ({staffMembers.length})
          </h2>
          <p className="text-xs text-[var(--hc-muted)]">
            Sorted by authority rank: Founder → Co-Founder → Admin.
          </p>
        </div>

        <div className="divide-y divide-[var(--hc-border)]">
          {staffMembers.map((member) => {
            const role = normalizeRole(member.role);
            const meta = getRoleMeta(role);
            const isSelf = member.id === currentStaff.id;
            const transitions = canManage
              ? getAssignableRoles(actorRole, role, { isSelf, founderCount })
              : [];
            const isBusy = busyId === member.id;

            return (
              <div
                key={member.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <Avatar profile={member} size="sm" showPresence />
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="font-bold">@{member.username}</span>
                      {isSelf && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[var(--hc-accent-soft)] text-[var(--hc-accent)]">
                          You
                        </span>
                      )}
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${meta.badgeClass}`}
                      >
                        {meta.emoji} {meta.label}
                      </span>
                      {member.is_suspended && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-500 border border-rose-500/35">
                          Suspended
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[var(--hc-muted)]">
                      {meta.description}
                    </p>
                  </div>
                </div>

                {transitions.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {transitions.map((nextRole) => {
                      const isRevoke = nextRole === 'member';
                      return (
                        <button
                          key={nextRole}
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            setPendingRoleChange({ target: member, nextRole })
                          }
                          className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold transition disabled:opacity-50 cursor-pointer ${
                            isRevoke
                              ? 'border border-rose-500/35 bg-rose-500/10 text-rose-500 hover:bg-rose-500 hover:text-white'
                              : 'border border-[var(--hc-border)] bg-[var(--hc-surface-2)] hover:border-[var(--hc-accent)]'
                          }`}
                        >
                          {isRevoke
                            ? 'Revoke Access'
                            : `Set ${getRoleMeta(nextRole).label}`}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* In-Page Role Change Confirmation Modal */}
      {pendingRoleChange && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPendingRoleChange(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[90dvh] overflow-y-auto bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-2xl p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold">Confirm Role Change</h3>
              <button
                type="button"
                onClick={() => setPendingRoleChange(null)}
                className="p-1.5 rounded-lg hover:bg-[var(--hc-surface-2)] cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[var(--hc-muted)] leading-relaxed">
              Change <strong>@{pendingRoleChange.target.username}</strong> from{' '}
              <strong>{getRoleMeta(pendingRoleChange.target.role).label}</strong> to{' '}
              <strong>{getRoleMeta(pendingRoleChange.nextRole).label}</strong>? This
              change takes effect immediately via database RBAC and is recorded in the
              Admin Audit Log.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingRoleChange(null)}
                className="px-3.5 py-2 rounded-xl border border-[var(--hc-border)] bg-[var(--hc-surface-2)] text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === pendingRoleChange.target.id}
                onClick={async () => {
                  const req = pendingRoleChange;
                  setPendingRoleChange(null);
                  await onSetUserRole(req.target, req.nextRole);
                }}
                className="px-4 py-2 rounded-xl bg-[var(--hc-accent)] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                Confirm Change
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
