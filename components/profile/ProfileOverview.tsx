'use client';

import { useMemo, useState } from 'react';
import { Settings } from 'lucide-react';
import FollowListModal from '@/components/FollowListModal';
import { Motion } from '@/components/Motion';
import { EditProfileSheet, ProfileFeed, ProfileHeader, useProfileCounts } from '@/features/profile-and-posts';
import { deriveFollowSets } from '@/lib/follows';
import type { Follow, Post, Profile, PublicProfile } from '@/lib/types';

interface ProfileOverviewProps {
  profile: Profile;
  posts: Post[];
  follows: Follow[];
  blockedIds: string[];
  profilesById: Record<string, PublicProfile>;
  nowMs: number;
  isLocalPreview: boolean;
  onProfileUpdated: (profile: Profile) => void;
  onOpenSettings: () => void;
  onPostUpdated: (updated: Post) => void;
  onPostDeleted: (postId: string) => void;
  onFollowUpserted: (follow: Follow) => void;
  onFollowRemoved: (followId: string) => void;
  onOpenUserPopup?: (userId: string) => void;
  onSelectCircle: (id: string) => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export default function ProfileOverview({
  profile, posts, follows, blockedIds, profilesById, nowMs, isLocalPreview,
  onProfileUpdated, onOpenSettings, onPostUpdated, onPostDeleted, onFollowUpserted,
  onFollowRemoved, onOpenUserPopup, onSelectCircle, onNotify,
}: ProfileOverviewProps) {
  const [editing, setEditing] = useState(false);
  const [list, setList] = useState<'followers' | 'following' | null>(null);
  const blocked = useMemo(() => new Set(blockedIds), [blockedIds]);
  const { acceptedFollowerIds, acceptedFollowingIds } = useMemo(
    () => deriveFollowSets(follows, profile.id, blocked), [follows, profile.id, blocked]
  );
  const counts = useProfileCounts(profile.id, isLocalPreview, {
    posts_count: posts.filter(post => post.author_id === profile.id).length,
    followers_count: acceptedFollowerIds.size,
    following_count: acceptedFollowingIds.size,
  });

  return (
    <>
      <ProfileHeader profile={profile} postCount={counts.posts_count}
        followerCount={counts.followers_count} followingCount={counts.following_count}
        onEdit={() => setEditing(true)} onOpenList={setList}
        trailing={
          <button type="button" aria-label="Open settings" onClick={onOpenSettings}
            className="grid size-10 shrink-0 place-items-center rounded-full text-white/85 hover:bg-white/10">
            <Settings size={20} />
          </button>
        }
      />
      <div className="-mx-3 mt-5 sm:-mx-4">
        <ProfileFeed author={profile} posts={posts} nowMs={nowMs} currentUserId={profile.id}
          profilesById={profilesById} isLocalPreview={isLocalPreview}
          onSelectPerson={onOpenUserPopup} onSelectCircle={onSelectCircle}
          onPostUpdated={onPostUpdated} onPostDeleted={onPostDeleted} />
      </div>
      <Motion kind="sheet">{editing && (
        <EditProfileSheet profile={profile} isLocalPreview={isLocalPreview}
          onSave={onProfileUpdated} onClose={() => setEditing(false)} />
      )}</Motion>
      <Motion kind="screen">{list && (
        <FollowListModal mode={list} targetUser={profile} currentUserId={profile.id}
          follows={follows} profilesById={profilesById} blockedIds={blocked}
          isLocalPreview={isLocalPreview} onClose={() => setList(null)}
          onFollowUpserted={onFollowUpserted} onFollowRemoved={onFollowRemoved}
          onOpenUserPopup={onOpenUserPopup} onNotify={onNotify} />
      )}</Motion>
    </>
  );
}
