'use client';

import { useEffect, useState } from 'react';
import { MotionStage } from '@/components/Motion';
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

type ProfileViewMode = 'profile' | 'settings';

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
  onSelectCircle: (id: string) => void;
  onUserUnblocked?: (userId: string) => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
  openSettingsRequest?: number | string | null;
}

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
  onSelectCircle,
  onUserUnblocked,
  onNotify,
  openSettingsRequest = null,
}: ProfileViewProps) {
  const [view, setView] = useState<ProfileViewMode>('profile');

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    const params = new URLSearchParams(window.location.search);
    if (params.get('settings') !== '1' && params.get('view') !== 'settings') {
      return;
    }
    const timer = window.setTimeout(() => {
      setView('settings');
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (openSettingsRequest === null || openSettingsRequest === undefined) {
      return;
    }
    const timer = window.setTimeout(() => {
      setView('settings');
    }, 0);
    return () => window.clearTimeout(timer);
  }, [openSettingsRequest]);

  useAppBackLayer({
    kind: 'profile-settings',
    active: view === 'settings',
    onClose: () => setView('profile'),
  });

  return (
    <MotionStage scene={view} base="profile" className="-mx-3 bg-transparent px-3 pt-1 text-white sm:-mx-4 sm:px-4">
      {view === 'profile' && (
        <ProfileOverview
          profile={profile}
          posts={posts}
          follows={follows}
          blockedIds={blockedIds}
          profilesById={profilesById}
          nowMs={nowMs}
          isLocalPreview={isLocalPreview}
          onProfileUpdated={onProfileUpdated}
          onSelectCircle={onSelectCircle}
          onOpenSettings={() => setView('settings')}
          onPostUpdated={onPostUpdated}
          onPostDeleted={onPostDeleted}
          onFollowUpserted={onFollowUpserted}
          onFollowRemoved={onFollowRemoved}
          onOpenUserPopup={onOpenUserPopup}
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
  );
}
