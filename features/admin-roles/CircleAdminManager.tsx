'use client';

import { useMemo, useState } from 'react';
import { Lock, ShieldCheck, UserPlus, UserMinus } from 'lucide-react';
import UserAvatar from '@/components/UserAvatar';
import type { CircleAdmin } from '@/lib/types';
import {
  grantCircleAdmin,
  isPlatformFounderRole,
  resolveScopedRole,
  revokeCircleAdmin,
} from './adminRolesService';
import { RoleBadge } from './RoleBadge';
import type { CircleAdminManagerProps } from './types';

interface MemberRow {
  circle_id: string;
  user_id: string;
  role: 'admin' | 'member';
  joined_at: string;
}

export default function CircleAdminManager({
  circle,
  currentUserId,
  currentUserRole = null,
  currentUsername = null,
  members,
  admins = [],
  profilesById = {},
  isLocalPreview = false,
  onAdminsChange,
  onNotify,
}: CircleAdminManagerProps) {
  const [adminRows, setAdminRows] = useState<CircleAdmin[]>(() => [...admins]);
  const [syncedAdmins, setSyncedAdmins] = useState<readonly CircleAdmin[]>(
    () => admins
  );
  const [workingUserId, setWorkingUserId] = useState<string | null>(null);
  const [inlineError, setInlineError] = useState<string | null>(null);

  if (admins !== syncedAdmins) {
    setSyncedAdmins(admins);
    setAdminRows([...admins]);
  }

  const scopedAdmins = useMemo(
    () => adminRows.filter((row) => row.circle_id === circle.id),
    [adminRows, circle.id]
  );

  const circleMembers = useMemo<MemberRow[]>(() => {
    const scoped = members
      .filter((member) => member.circle_id === circle.id)
      .map((member) => ({ ...member }));

    if (
      circle.created_by &&
      !scoped.some((member) => member.user_id === circle.created_by)
    ) {
      scoped.push({
        circle_id: circle.id,
        user_id: circle.created_by,
        role: 'admin',
        joined_at: '',
      });
    }

    const adminIds = new Set(scopedAdmins.map((admin) => admin.user_id));
    const rank = (member: MemberRow) => {
      if (circle.created_by === member.user_id) return 0;
      const profile = profilesById[member.user_id];
      if (isPlatformFounderRole(profile?.role, profile?.username)) return 0;
      if (adminIds.has(member.user_id) || member.role === 'admin') return 1;
      return 2;
    };

    return scoped.sort((a, b) => {
      const rankDiff = rank(a) - rank(b);
      if (rankDiff !== 0) return rankDiff;
      const aTime = Date.parse(a.joined_at || '') || 0;
      const bTime = Date.parse(b.joined_at || '') || 0;
      return aTime - bTime;
    });
  }, [circle.created_by, circle.id, members, profilesById, scopedAdmins]);

  const viewerProfile = profilesById[currentUserId];
  const viewerIsPlatformFounder =
    isPlatformFounderRole(currentUserRole, currentUsername) ||
    isPlatformFounderRole(viewerProfile?.role, viewerProfile?.username);
  const viewerIsCreator =
    Boolean(circle.created_by) && circle.created_by === currentUserId;
  const viewerIsCircleAdmin = scopedAdmins.some(
    (admin) => admin.user_id === currentUserId
  );
  const canManage =
    viewerIsPlatformFounder || viewerIsCreator || viewerIsCircleAdmin;

  function publish(next: CircleAdmin[]) {
    setAdminRows(next);
    onAdminsChange?.(circle.id, next);
  }

  async function handleGrant(targetUserId: string) {
    if (
      !canManage ||
      workingUserId ||
      targetUserId === circle.created_by ||
      scopedAdmins.some((admin) => admin.user_id === targetUserId)
    ) {
      return;
    }

    const handle = profilesById[targetUserId]?.username || 'member';
    const previous = adminRows;
    const nowIso = new Date().toISOString();
    const optimisticRow: CircleAdmin = {
      id: `optimistic-${circle.id}-${targetUserId}`,
      circle_id: circle.id,
      user_id: targetUserId,
      granted_by: currentUserId,
      created_at: nowIso,
    };

    setInlineError(null);
    setWorkingUserId(targetUserId);
    publish([...previous, optimisticRow]);

    try {
      if (!isLocalPreview) {
        const saved = await grantCircleAdmin({
          circleId: circle.id,
          userId: targetUserId,
          grantedBy: currentUserId,
        });
        publish(
          [...previous, saved].filter(
            (row, index, list) =>
              list.findIndex(
                (candidate) =>
                  candidate.circle_id === row.circle_id &&
                  candidate.user_id === row.user_id
              ) === index
          )
        );
      }
      onNotify?.(`Made @${handle} an Admin of ${circle.name}.`, 'success');
    } catch (error) {
      publish(previous);
      const message =
        error instanceof Error
          ? error.message
          : 'Could not grant circle admin.';
      setInlineError(message);
      onNotify?.(message, 'error');
    } finally {
      setWorkingUserId(null);
    }
  }

  async function handleRevoke(targetUserId: string) {
    const targetProfile = profilesById[targetUserId];
    const targetIsProtected =
      targetUserId === circle.created_by ||
      isPlatformFounderRole(targetProfile?.role, targetProfile?.username);
    if (
      !canManage ||
      workingUserId ||
      targetIsProtected ||
      !scopedAdmins.some((admin) => admin.user_id === targetUserId)
    ) {
      return;
    }

    const handle = targetProfile?.username || 'member';
    const previous = adminRows;
    const next = previous.filter(
      (admin) =>
        !(admin.circle_id === circle.id && admin.user_id === targetUserId)
    );

    setInlineError(null);
    setWorkingUserId(targetUserId);
    publish(next);

    try {
      if (!isLocalPreview) {
        await revokeCircleAdmin(circle.id, targetUserId);
      }
      onNotify?.(`Removed @${handle} as Admin of ${circle.name}.`, 'info');
    } catch (error) {
      publish(previous);
      const message =
        error instanceof Error
          ? error.message
          : 'Could not remove circle admin.';
      setInlineError(message);
      onNotify?.(message, 'error');
    } finally {
      setWorkingUserId(null);
    }
  }

  return (
    <section
      aria-label="Circle Admins"
      data-testid="circle-admin-manager"
      className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--text)]" />
            <h2 className="text-sm font-extrabold text-[var(--text)]">
              Circle Admins
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            Scoped to {circle.name}. The circle Founder is locked.
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-[var(--surface-2)] px-2.5 py-0.5 text-xs font-bold tabular-nums text-[var(--text-muted)]">
          {scopedAdmins.length + (circle.created_by ? 1 : 0)} admins
        </span>
      </div>

      {inlineError && (
        <p
          role="alert"
          className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-[var(--danger)]"
        >
          {inlineError}
        </p>
      )}

      <div className="space-y-2">
        {circleMembers.map((member) => {
          const person = profilesById[member.user_id];
          const handle = person?.username || 'member';
          const isCreator = circle.created_by === member.user_id;
          const isPlatformFounder = isPlatformFounderRole(
            person?.role,
            person?.username
          );
          const isFounderLocked = isCreator || isPlatformFounder;
          const isAdmin = scopedAdmins.some(
            (admin) => admin.user_id === member.user_id
          );
          const badgeRole = resolveScopedRole({
            isPlatformFounder,
            isCircleCreator: isCreator,
            isCircleAdmin: isAdmin,
            context: { circleId: circle.id, surface: 'circle' },
          });
          const busy = workingUserId === member.user_id;

          return (
            <div
              key={member.user_id}
              data-testid={`circle-admin-member-${handle}`}
              className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <UserAvatar
                  avatarUrl={person?.avatar_url}
                  avatarIcon={person?.avatar_icon}
                  username={handle}
                  size="sm"
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-xs font-extrabold text-[var(--text)]">
                      @{handle}
                    </span>
                    <RoleBadge role={badgeRole} />
                    {isFounderLocked && (
                      <Lock
                        aria-label="Circle Founder role is locked"
                        className="h-3 w-3 shrink-0 text-[var(--text-muted)]"
                      />
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                    {isCreator
                      ? 'Circle founder · locked'
                      : isPlatformFounder
                        ? 'Platform founder · locked'
                        : isAdmin
                          ? 'Scoped circle admin'
                          : 'Circle member'}
                  </p>
                </div>
              </div>

              {canManage && !isFounderLocked && (
                <div className="shrink-0">
                  {isAdmin ? (
                    <button
                      type="button"
                      disabled={busy}
                      data-testid={`circle-admin-revoke-${handle}`}
                      onClick={() => void handleRevoke(member.user_id)}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[11px] font-bold text-[var(--text-muted)] transition hover:border-[var(--text)]/40 hover:text-[var(--text)] disabled:opacity-50 cursor-pointer"
                    >
                      <UserMinus className="h-3.5 w-3.5" />
                      <span>{busy ? 'Removing…' : 'Remove Admin'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      data-testid={`circle-admin-grant-${handle}`}
                      onClick={() => void handleGrant(member.user_id)}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-[var(--text)] bg-[var(--text)] px-2.5 text-[11px] font-bold text-[var(--bg)] transition hover:opacity-90 disabled:opacity-50 cursor-pointer"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      <span>{busy ? 'Making…' : 'Make Admin'}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
