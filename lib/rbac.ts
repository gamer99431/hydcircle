import type { UserRole } from './types';

export const ROLE_RANK: Record<UserRole, number> = {
  founder: 4,
  co_founder: 3,
  admin: 2,
  member: 1,
};

export interface RoleMeta {
  id: UserRole;
  label: string;
  shortLabel: string;
  emoji: string;
  badgeClass: string;
  description: string;
}

export const ROLE_META: Record<UserRole, RoleMeta> = {
  founder: {
    id: 'founder',
    label: 'Founder',
    shortLabel: 'Founder',
    emoji: '👑',
    badgeClass:
      'bg-amber-500/15 text-amber-600 border border-amber-500/35 [html[data-mode=dark]_&]:text-amber-300',
    description:
      'Full platform control. Can promote/revoke Co-Founders & Admins, moderate all content, and audit all actions.',
  },
  co_founder: {
    id: 'co_founder',
    label: 'Co-Founder',
    shortLabel: 'Co-Founder',
    emoji: '⭐',
    badgeClass:
      'bg-violet-500/15 text-violet-600 border border-violet-500/35 [html[data-mode=dark]_&]:text-violet-300',
    description:
      'Executive control. Can add/remove Admins, moderate content, suspend Admins or Members, and view audit logs.',
  },
  admin: {
    id: 'admin',
    label: 'Admin',
    shortLabel: 'Admin',
    emoji: '🛡️',
    badgeClass:
      'bg-emerald-500/15 text-emerald-700 border border-emerald-500/35 [html[data-mode=dark]_&]:text-emerald-300',
    description:
      'Platform moderator. Can review reports, remove violating posts/stories/comments, manage channels, and suspend Members.',
  },
  member: {
    id: 'member',
    label: 'Member',
    shortLabel: 'Member',
    emoji: '👤',
    badgeClass:
      'bg-[var(--hc-surface-2)] text-[var(--hc-muted)] border border-[var(--hc-border)]',
    description: 'Standard HydCircle community member.',
  },
};

export function normalizeRole(role?: string | null): UserRole {
  if (
    role === 'founder' ||
    role === 'co_founder' ||
    role === 'admin' ||
    role === 'member'
  ) {
    return role;
  }
  return 'member';
}

export function isStaffRole(role?: string | null): boolean {
  const normalized = normalizeRole(role);
  return (
    normalized === 'founder' ||
    normalized === 'co_founder' ||
    normalized === 'admin'
  );
}

export function canManageAdminTeam(role?: string | null): boolean {
  const normalized = normalizeRole(role);
  return normalized === 'founder' || normalized === 'co_founder';
}

/**
 * Checks whether `actorRole` is allowed to change a user's role from `targetCurrentRole` to `nextRole`.
 * Mirrors the exact PostgreSQL `admin_set_user_role` RPC hierarchy:
 * - `founder`: can promote/demote `co_founder`, `admin`, and `member` (cannot modify another founder;
 *   cannot demote self if `founderCount <= 1`; cannot assign `founder` from UI).
 * - `co_founder`: can promote/demote `admin` and `member` only (cannot touch `founder` or `co_founder`
 *   accounts, and cannot assign `founder` or `co_founder`).
 * - `admin` and `member`: cannot manage any roles.
 */
export function canManageRole(
  actorRole: UserRole | string | null | undefined,
  targetCurrentRole: UserRole | string | null | undefined,
  nextRole: UserRole,
  options?: { isSelf?: boolean; founderCount?: number }
): boolean {
  const actor = normalizeRole(actorRole);
  const current = normalizeRole(targetCurrentRole);
  const isSelf = options?.isSelf ?? false;
  const founderCount = options?.founderCount ?? 1;

  if (current === nextRole) return false;

  if (actor === 'founder') {
    if (nextRole === 'founder') return false;
    if (isSelf) {
      return founderCount > 1;
    }
    if (current === 'founder') return false;
    return nextRole === 'co_founder' || nextRole === 'admin' || nextRole === 'member';
  }

  if (actor === 'co_founder') {
    if (isSelf) return false;
    if (current === 'founder' || current === 'co_founder') return false;
    return nextRole === 'admin' || nextRole === 'member';
  }

  return false;
}

export function getAssignableRoles(
  actorRole: UserRole | string | null | undefined,
  targetCurrentRole: UserRole | string | null | undefined,
  options?: { isSelf?: boolean; founderCount?: number }
): UserRole[] {
  const candidates: UserRole[] = ['co_founder', 'admin', 'member'];
  return candidates.filter((nextRole) =>
    canManageRole(actorRole, targetCurrentRole, nextRole, options)
  );
}

/**
 * Checks whether `actorRole` can suspend or restore `targetRole`.
 * Mirrors PostgreSQL `admin_set_suspension`: strictly requires active staff and higher rank than target.
 */
export function canSuspendUser(
  actorRole: UserRole | string | null | undefined,
  targetRole: UserRole | string | null | undefined,
  isSelf = false
): boolean {
  if (isSelf) return false;
  const actor = normalizeRole(actorRole);
  const target = normalizeRole(targetRole);
  if (!isStaffRole(actor)) return false;
  return ROLE_RANK[actor] > ROLE_RANK[target];
}

export function getRoleMeta(role?: string | null): RoleMeta {
  return ROLE_META[normalizeRole(role)];
}
