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
  emoji: string;
  badgeClass: string;
  description: string;
}

export const ROLE_META: Record<UserRole, RoleMeta> = {
  founder: {
    id: 'founder',
    label: 'Founder',
    emoji: '👑',
    badgeClass:
      'bg-amber-500/14 border border-amber-500/35 text-[var(--warning)]',
    description:
      'Full platform owner. Manages Co-Founders & Admins, moderates all content, and audits all staff actions.',
  },
  co_founder: {
    id: 'co_founder',
    label: 'Co-Founder',
    emoji: '⭐',
    badgeClass:
      'bg-[var(--accent-soft)] border border-[var(--accent)]/35 text-[var(--accent-text)]',
    description:
      'Executive lead. Adds and revokes Admins, moderates content, suspends Admins/Members, and views audit logs.',
  },
  admin: {
    id: 'admin',
    label: 'Admin',
    emoji: '🛡️',
    badgeClass:
      'bg-emerald-500/14 border border-emerald-500/35 text-[var(--success)]',
    description:
      'Community moderator. Reviews reports, removes violating content, manages channels, and suspends Members.',
  },
  member: {
    id: 'member',
    label: 'Member',
    emoji: '👤',
    badgeClass:
      'bg-[var(--surface-2)] border border-[var(--border)] text-[var(--text-muted)]',
    description: 'CityCircle community member.',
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
  const r = normalizeRole(role);
  return r === 'founder' || r === 'co_founder' || r === 'admin';
}

export function canManageAdminTeam(role?: string | null): boolean {
  const r = normalizeRole(role);
  return r === 'founder' || r === 'co_founder';
}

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
    if (isSelf) return founderCount > 1;
    if (current === 'founder') return false;
    return (
      nextRole === 'co_founder' || nextRole === 'admin' || nextRole === 'member'
    );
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
  return candidates.filter((next) =>
    canManageRole(actorRole, targetCurrentRole, next, options)
  );
}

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
