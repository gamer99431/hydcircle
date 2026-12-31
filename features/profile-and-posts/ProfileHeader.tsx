'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Lock } from 'lucide-react';
import UserAvatar from '@/components/UserAvatar';
import { CloudedBlackTick } from './CloudedBlackTick';
import type { ProfileHeaderData } from './types';

interface Props extends ProfileHeaderData {
  onEdit?: () => void;
  onOpenList?: (list: 'followers' | 'following') => void;
  onAvatar?: () => void;
  trailing?: ReactNode;
}

const actionClass = 'h-7 flex-1 rounded-[8px] border-0 bg-[#262626] text-[12px] font-semibold text-white transition-colors hover:bg-[#333333]';

export function ShareProfile({ username, children, className = actionClass }: {
  username: string;
  children?: ReactNode;
  className?: string;
}) {
  const [notice, setNotice] = useState('');
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 2200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  async function share() {
    const url = `${location.origin}/?u=${encodeURIComponent(username)}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: `@${username} · CityCircle`, url });
        return;
      } catch (error) {
        if (error instanceof Error && error.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setNotice('Profile link copied');
    } catch {
      setNotice(url);
    }
  }

  return (
    <>
      <button type="button" aria-label="Share profile" onClick={share} className={className}>
        {children ?? 'Share profile'}
      </button>
      {notice && (
        <span role="status" className="fixed bottom-28 left-1/2 z-[80] w-max max-w-[90vw] -translate-x-1/2 rounded-2xl border border-white/15 bg-neutral-900/95 px-4 py-2 text-xs text-white shadow-lg backdrop-blur-md">
          {notice}
        </span>
      )}
    </>
  );
}

export function ProfileHeader({ profile, postCount, followerCount, followingCount, onEdit, onOpenList, onAvatar, trailing }: Props) {
  const avatar = (
    <UserAvatar size="xl" username={profile.username} avatarUrl={profile.avatar_url}
      avatarIcon={profile.avatar_icon} className="size-[74px]! rounded-full" />
  );
  return (
    <header className="space-y-3 bg-transparent text-white">
      <div className="flex items-center gap-3.5">
        {onAvatar ? (
          <button type="button" aria-label="View enlarged profile picture" onClick={onAvatar} className="flex shrink-0">{avatar}</button>
        ) : avatar}
        <h1 className="flex min-w-0 flex-1 items-center gap-1.5 text-lg font-semibold tracking-tight">
          <span className="min-w-0 break-all">@{profile.username}</span>
          <CloudedBlackTick followerCount={followerCount} isBlackTickVerified={profile.is_black_tick_verified} />
          {profile.is_private && <Lock aria-label="Private account" className="size-3.5 shrink-0 text-white/60" />}
        </h1>
        {trailing}
      </div>
      <div aria-label="Profile statistics" role="group"
        className="grid grid-cols-3 divide-x divide-white/10 rounded-xl border border-white/12 bg-white/[0.04] py-2.5 text-center backdrop-blur-md">
        {(['Posts', 'Followers', 'Following'] as const).map((label, i) => (
          <button key={label} type="button" disabled={i === 0 || !onOpenList}
            className="flex flex-col items-center gap-0.5 enabled:hover:opacity-75"
            onClick={() => onOpenList?.(i === 1 ? 'followers' : 'following')}>
            <span className="text-[15px] font-semibold tabular-nums">{[postCount, followerCount, followingCount][i].toLocaleString('en-US')}</span>
            <span className="text-[11px] text-white/70">{label}</span>
          </button>
        ))}
      </div>
      {profile.bio && <p className="text-[13px] leading-[1.45] whitespace-pre-wrap break-words text-white/90">{profile.bio}</p>}
      {onEdit && (
        <div className="flex gap-2">
          <button type="button" className={actionClass} onClick={onEdit}>Edit profile</button>
          <ShareProfile username={profile.username} />
        </div>
      )}
    </header>
  );
}
