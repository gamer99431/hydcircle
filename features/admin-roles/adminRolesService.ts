import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase as defaultSupabase } from '@/lib/supabase';
import type { Circle, CircleAdmin, PublicProfile, UserRole } from '@/lib/types';
import type { ResolveScopedRoleInput, ScopedRole, ScopedRoleContext } from './types';

type CircleAdminInsert = Omit<CircleAdmin, 'id' | 'created_at'> & {
  id?: string;
  created_at?: string;
};

export interface GrantCircleAdminInput {
  circleId: string;
  userId: string;
  grantedBy?: string | null;
}

function readCircleIdFromContext(
  context: ScopedRoleContext | string | null | undefined,
  keys: readonly string[]
): string | null {
  if (!context) return null;
  if (typeof context === 'string') {
    const trimmed = context.trim();
    if (!trimmed) return null;
    const separator = trimmed.indexOf(':');
    if (separator >= 0) {
      const scoped = trimmed.slice(separator + 1).trim();
      return scoped || null;
    }
    return trimmed;
  }
  if (typeof context !== 'object') return null;

  for (const key of keys) {
    const value = context[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }

  const nestedCircle = context.circle;
  if (nestedCircle && typeof nestedCircle === 'object') {
    const nestedId =
      (nestedCircle as Record<string, unknown>).id ??
      (nestedCircle as Record<string, unknown>).circleId;
    if (typeof nestedId === 'string' && nestedId.trim()) return nestedId.trim();
  }
  return null;
}

const GLOBAL_SURFACES = [
  'feed',
  'global',
  'global-feed',
  'global_feed',
  'people',
  'search',
  'profile',
  'messages',
  'directory',
] as const;

function isGlobalContext(context: ResolveScopedRoleInput['context']): boolean {
  if (!context) return false;
  if (typeof context === 'string') {
    const normalized = context.trim().toLowerCase();
    const scope = normalized.includes(':')
      ? normalized.slice(normalized.indexOf(':') + 1).trim()
      : normalized;
    return (GLOBAL_SURFACES as readonly string[]).includes(scope);
  }
  if (typeof context !== 'object') return false;
  const values = [context.surface, context.scope]
    .filter((value): value is string => typeof value === 'string')
    .map((value) => value.toLowerCase());
  if (values.length === 0) return false;
  return values.some((value) =>
    (GLOBAL_SURFACES as readonly string[]).includes(value)
  );
}

/**
 * Resolve the display role for a user in a specific surface.
 *
 * - Platform Founders always display Founder.
 * - Circle creators display Founder only inside their exact circle.
 * - Delegated circle admins display Admin only inside their exact circle.
 * - Members and any other context display no badge.
 */
export function resolveScopedRole({
  isPlatformFounder = false,
  isCircleCreator = false,
  isCircleAdmin = false,
  context,
}: ResolveScopedRoleInput): ScopedRole {
  if (isPlatformFounder) return 'Founder';
  if (isGlobalContext(context)) return null;

  const targetCircleId = readCircleIdFromContext(context, [
    'circleId',
    'targetCircleId',
    'currentCircleId',
    'activeCircleId',
  ]);
  const roleCircleId = readCircleIdFromContext(context, [
    'scopeCircleId',
    'roleCircleId',
    'adminCircleId',
    'creatorCircleId',
    'activeCircleId',
    'currentCircleId',
    'targetCircleId',
    'circleId',
  ]);

  if (!targetCircleId && !roleCircleId) return null;
  if (
    targetCircleId &&
    roleCircleId &&
    targetCircleId !== roleCircleId
  ) {
    return null;
  }

  if (isCircleCreator) return 'Founder';
  if (isCircleAdmin) return 'Admin';
  return null;
}

export function isPlatformFounderRole(
  role?: string | null,
  username?: string | null
): boolean {
  const cleanUsername = username?.trim().replace(/^@+/, '').toLowerCase();
  return role === 'founder' || cleanUsername === 'luffyxroy';
}

export function getPlatformRoleBadge(
  role?: string | null,
  username?: string | null
): ScopedRole {
  if (isPlatformFounderRole(role, username)) return 'Founder';
  if (role === 'co_founder' || role === 'admin') return 'Admin';
  return null;
}

export function getCircleMemberRoleBadge(input: {
  circle: Pick<Circle, 'id' | 'created_by'>;
  memberUserId: string;
  profile?: Pick<PublicProfile, 'role' | 'username'> | null;
  circleAdmins: readonly CircleAdmin[];
}): ScopedRole {
  const { circle, memberUserId, profile, circleAdmins } = input;
  const scoped = resolveScopedRole({
    isPlatformFounder: isPlatformFounderRole(profile?.role, profile?.username),
    isCircleCreator: Boolean(
      circle.created_by && circle.created_by === memberUserId
    ),
    isCircleAdmin: circleAdmins.some(
      (admin) =>
        admin.circle_id === circle.id && admin.user_id === memberUserId
    ),
    context: { circleId: circle.id, surface: 'circle' },
  });
  return scoped ?? getPlatformRoleBadge(profile?.role, profile?.username);
}

function assertData<T>(
  data: T | null,
  error: { message: string } | null,
  fallbackMessage: string
): T {
  if (error || data === null) {
    throw new Error(error?.message || fallbackMessage);
  }
  return data;
}

export async function getCircleAdmins(
  circleId: string,
  client: SupabaseClient = defaultSupabase
): Promise<CircleAdmin[]> {
  const { data, error } = await client
    .from('circle_admins')
    .select('*')
    .eq('circle_id', circleId)
    .order('created_at', { ascending: true });

  if (error) {
    throw new Error(error.message || 'Could not load circle admins.');
  }
  return (data ?? []) as CircleAdmin[];
}

export async function grantCircleAdmin(
  circleIdOrInput: string | GrantCircleAdminInput,
  userIdArg?: string,
  grantedByArg?: string | null,
  client: SupabaseClient = defaultSupabase
): Promise<CircleAdmin> {
  const input: GrantCircleAdminInput =
    typeof circleIdOrInput === 'string'
      ? {
          circleId: circleIdOrInput,
          userId: userIdArg ?? '',
          grantedBy: grantedByArg ?? null,
        }
      : circleIdOrInput;

  if (!input.circleId || !input.userId) {
    throw new Error('Both circleId and userId are required to grant circle admin.');
  }

  const payload: CircleAdminInsert = {
    circle_id: input.circleId,
    user_id: input.userId,
    granted_by: input.grantedBy ?? null,
  };

  const { data, error } = await client
    .from('circle_admins')
    .upsert(payload, { onConflict: 'circle_id,user_id' })
    .select('*')
    .single();

  return assertData(
    data as CircleAdmin | null,
    error,
    'Could not grant circle admin.'
  );
}

export async function revokeCircleAdmin(
  circleIdOrInput: string | Pick<GrantCircleAdminInput, 'circleId' | 'userId'>,
  userIdArg?: string,
  client: SupabaseClient = defaultSupabase
): Promise<void> {
  const circleId =
    typeof circleIdOrInput === 'string' ? circleIdOrInput : circleIdOrInput.circleId;
  const userId =
    typeof circleIdOrInput === 'string' ? userIdArg ?? '' : circleIdOrInput.userId;

  if (!circleId || !userId) {
    throw new Error('Both circleId and userId are required to revoke circle admin.');
  }

  const { error } = await client
    .from('circle_admins')
    .delete()
    .eq('circle_id', circleId)
    .eq('user_id', userId);

  if (error) {
    throw new Error(error.message || 'Could not remove circle admin.');
  }
}

export function getRoleLabel(role?: UserRole | string | null): string {
  switch (role) {
    case 'founder':
      return 'Founder';
    case 'co_founder':
      return 'Co-Founder';
    case 'admin':
      return 'Admin';
    default:
      return 'Member';
  }
}
