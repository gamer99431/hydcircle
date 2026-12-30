'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import { MotionStage } from '@/components/Motion';
import EditProfileView from '@/components/profile/EditProfileView';
import ProfileOverview from '@/components/profile/ProfileOverview';
import ProfileSettingsView from '@/components/profile/ProfileSettingsView';
import { useAppBackLayer } from '@/lib/use-app-history';
import type {
  Follow,
  Post,
  PresenceStatus,
  Profile,
  PublicProfile,
} from '@/lib/types';

type ProfileViewMode = 'profile' | 'edit' | 'settings';

interface ProfileViewProps {
  profile: Profile;
  posts: Post[];
  follows: Follow[];
  nowMs: number;
  isLocalPreview?: boolean;
  blockedIds?: string[];
  profilesById?: Record<string, PublicProfile>;
  onProfileUpdated: (next: Profile) => void;
  onPresenceChange: (next: PresenceStatus) => void;
  onPostUpdated: (updated: Post) => void;
  onPostDeleted: (postId: string) => void;
  onFollowUpserted: (follow: Follow) => void;
  onFollowRemoved: (followId: string) => void;
  onOpenUserPopup?: (userId: string) => void;
  onUserUnblocked?: (userId: string) => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const PROFILE_OLED_THEME = {
  '--bg': '#000000',
  '--surface': '#000000',
  '--surface-2': '#0a0a0a',
  '--border': 'rgba(255, 255, 255, 0.12)',
  '--text': '#ffffff',
  '--text-muted': '#a1a1aa',
  '--accent': '#ffffff',
  '--accent-soft': 'rgba(255, 255, 255, 0.1)',
  '--accent-text': '#ffffff',
  '--accent-contrast': '#000000',
  '--brand-end': '#a1a1aa',
  '--danger': '#f87171',
  '--success': '#34d399',
  '--warning': '#fbbf24',
  colorScheme: 'dark',
} as CSSProperties;

export default function ProfileView({
  profile,
  posts,
  follows,
  nowMs,
  isLocalPreview = false,
  blockedIds = [],
  profilesById = {},
  onProfileUpdated,
  onPresenceChange,
  onPostUpdated,
  onPostDeleted,
  onFollowUpserted,
  onFollowRemoved,
  onOpenUserPopup,
  onUserUnblocked,
  onNotify,
}: ProfileViewProps) {
  const [view, setView] = useState<ProfileViewMode>('profile');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('settings') !== '1' && params.get('view') !== 'settings') {
      return;
    }
    const timer = window.setTimeout(() => {
      setView('settings');
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useAppBackLayer({
    kind: 'profile-edit',
    active: view === 'edit',
    onClose: () => setView('profile'),
  });
  useAppBackLayer({
    kind: 'profile-settings',
    active: view === 'settings',
    onClose: () => setView('profile'),
  });

  return (
    <div
      style={PROFILE_OLED_THEME}
      className="-mx-3 -mb-24 -mt-3 min-h-[calc(100vh-8rem)] bg-[#000000] px-3 pb-28 pt-3 text-white sm:-mx-4 sm:px-4 lg:-mb-12 lg:pb-16 [color-scheme:dark]"
    >
      <MotionStage scene={view} base="profile">
      {view === 'profile' && (
        <ProfileOverview
          profile={profile}
          posts={posts}
          follows={follows}
          blockedIds={blockedIds}
          profilesById={profilesById}
          nowMs={nowMs}
          isLocalPreview={isLocalPreview}
          onEditProfile={() => setView('edit')}
          onOpenSettings={() => setView('settings')}
          onPostUpdated={onPostUpdated}
          onPostDeleted={onPostDeleted}
          onFollowUpserted={onFollowUpserted}
          onFollowRemoved={onFollowRemoved}
          onOpenUserPopup={onOpenUserPopup}
          onNotify={onNotify}
        />
      )}

      {view === 'edit' && (
        <EditProfileView
          profile={profile}
          isLocalPreview={isLocalPreview}
          onBack={() => setView('profile')}
          onProfileUpdated={onProfileUpdated}
          onNotify={onNotify}
        />
      )}

      {view === 'settings' && (
        <ProfileSettingsView
          profile={profile}
          isLocalPreview={isLocalPreview}
          blockedIds={blockedIds}
          profilesById={profilesById}
          onBack={() => setView('profile')}
          onProfileUpdated={onProfileUpdated}
          onPresenceChange={onPresenceChange}
          onUserUnblocked={onUserUnblocked}
          onNotify={onNotify}
        />
      )}
      </MotionStage>
    </div>
  );
}
