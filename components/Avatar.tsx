'use client';

import type { PresenceStatus, Profile } from '@/lib/types';

interface AvatarProps {
  profile?: Pick<Profile, 'avatar_emoji' | 'avatar_url' | 'username' | 'presence'> | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showPresence?: boolean;
  onClick?: () => void;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'w-7 h-7 text-sm rounded-xl',
  sm: 'w-9 h-9 text-base rounded-xl',
  md: 'w-11 h-11 text-xl rounded-2xl',
  lg: 'w-14 h-14 text-2xl rounded-2xl',
  xl: 'w-20 h-20 text-4xl rounded-3xl',
};

const PRESENCE_COLOR: Record<PresenceStatus, string> = {
  online: 'bg-emerald-500',
  away: 'bg-amber-400',
  offline: 'bg-slate-400',
};

export function Avatar({
  profile,
  size = 'md',
  showPresence = false,
  onClick,
  className = '',
}: AvatarProps) {
  const presence: PresenceStatus = profile?.presence ?? 'offline';
  const Wrapper = onClick ? 'button' : 'div';

  return (
    <Wrapper
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${
        onClick ? 'cursor-pointer hover:opacity-90 transition' : ''
      } ${className}`}
    >
      <div
        className={`${SIZE_CLASSES[size]} bg-[var(--hc-accent-soft)] border border-[var(--hc-accent-border)] flex items-center justify-center overflow-hidden font-semibold`}
      >
        {profile?.avatar_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={profile.avatar_url}
            alt={`@${profile.username}`}
            className="w-full h-full object-cover"
          />
        ) : (
          <span>{profile?.avatar_emoji || '🦊'}</span>
        )}
      </div>
      {showPresence && (
        <span
          title={presence}
          className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full ring-2 ring-[var(--hc-surface)] ${PRESENCE_COLOR[presence]}`}
        />
      )}
    </Wrapper>
  );
}
