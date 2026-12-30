import type { RoleBadgeValue } from './types';

export const ROLE_BADGE_CLASS =
  'inline-flex items-center px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-white border border-white/35 rounded-[3px] bg-transparent leading-none';

interface RoleBadgeProps {
  role?: RoleBadgeValue;
}

/**
 * Plain monochrome role badge. Only Founder and Admin ever render; Member
 * badges are intentionally removed across the app.
 */
export function RoleBadge({ role }: RoleBadgeProps) {
  if (role !== 'Founder' && role !== 'Admin') return null;

  return (
    <span
      data-role-badge={role.toLowerCase()}
      className={ROLE_BADGE_CLASS}
    >
      {role}
    </span>
  );
}

export default RoleBadge;
