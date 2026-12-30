import type { CircleAdmin as CircleAdminRow } from '@/lib/types';

export type RoleBadgeValue = 'Founder' | 'Admin' | 'Member' | null | undefined;

export type ScopedRole = 'Founder' | 'Admin' | null;

export type CircleAdmin = CircleAdminRow;

export interface ScopedRoleContext {
  /** Circle currently being rendered, when inside a circle surface. */
  circleId?: string | null;
  /** Alternate names callers may use for the same scope. */
  currentCircleId?: string | null;
  activeCircleId?: string | null;
  targetCircleId?: string | null;
  /** Optional explicit scope for the role-check result itself. */
  scopeCircleId?: string | null;
  roleCircleId?: string | null;
  adminCircleId?: string | null;
  creatorCircleId?: string | null;
  surface?: string | null;
  scope?: string | null;
  [key: string]: unknown;
}

export interface ResolveScopedRoleInput {
  isPlatformFounder?: boolean;
  isCircleCreator?: boolean;
  isCircleAdmin?: boolean;
  context?: ScopedRoleContext | string | null;
}

export interface CircleAdminManagerProps {
  circle: {
    id: string;
    name: string;
    created_by: string | null;
  };
  currentUserId: string;
  currentUserRole?: string | null;
  currentUsername?: string | null;
  members: readonly {
    circle_id: string;
    user_id: string;
    role: 'admin' | 'member';
    joined_at: string;
  }[];
  admins?: readonly CircleAdmin[];
  profilesById?: Record<
    string,
    {
      username?: string | null;
      role?: string | null;
      avatar_url?: string | null;
      avatar_icon?: string | null;
    }
  >;
  isLocalPreview?: boolean;
  onAdminsChange?: (circleId: string, nextAdmins: CircleAdmin[]) => void;
  onNotify?: (
    message: string,
    tone?: 'success' | 'error' | 'info'
  ) => void;
}
