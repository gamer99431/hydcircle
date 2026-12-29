'use client';

import { useState } from 'react';

export type UserAvatarSize =
  | 'xs'
  | 'sm'
  | 'md'
  | 'lg'
  | 'xl'
  | '2xl'
  | '3xl'
  | 'hero';

interface UserAvatarProps {
  avatarUrl?: string | null;
  avatarIcon?: string | null;
  username?: string;
  size?: UserAvatarSize;
  shape?: 'circle' | 'rounded';
  className?: string;
}

const SIZE_MAP: Record<UserAvatarSize, { box: string; text: string }> = {
  xs: { box: 'h-6 w-6', text: 'text-xs' },
  sm: { box: 'h-8 w-8', text: 'text-sm' },
  md: { box: 'h-10 w-10', text: 'text-lg' },
  lg: { box: 'h-12 w-12', text: 'text-xl' },
  xl: { box: 'h-16 w-16', text: 'text-3xl' },
  '2xl': { box: 'h-20 w-20', text: 'text-4xl' },
  '3xl': { box: 'h-14 w-14', text: 'text-2xl' },
  hero: { box: 'h-56 w-56', text: 'text-7xl' },
};

export default function UserAvatar({
  avatarUrl,
  avatarIcon,
  username,
  size = 'md',
  shape = 'circle',
  className = '',
}: UserAvatarProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const dims = SIZE_MAP[size];
  const radiusClass =
    shape === 'circle'
      ? 'rounded-full'
      : size === 'hero'
        ? 'rounded-3xl'
        : 'rounded-2xl';

  const showImage = Boolean(avatarUrl && failedUrl !== avatarUrl);

  return (
    <span
      className={`inline-flex ${dims.box} shrink-0 items-center justify-center overflow-hidden ${radiusClass} border border-[var(--border)] bg-[var(--surface-2)] ${dims.text} select-none ${className}`}
    >
      {showImage && avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={avatarUrl}
          alt={username ? `@${username} avatar` : 'User avatar'}
          onError={() => setFailedUrl(avatarUrl)}
          className="h-full w-full object-cover"
        />
      ) : (
        <span>{avatarIcon || '🦊'}</span>
      )}
    </span>
  );
}
