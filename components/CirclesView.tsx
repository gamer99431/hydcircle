'use client';

import { useEffect, useMemo, useState } from 'react';
import CircleAdminPortal from '@/components/circles/CircleAdminPortal';
import CircleDetailScreen from '@/components/circles/CircleDetailScreen';
import CreateCircleScreen from '@/components/circles/CreateCircleScreen';
import { MotionStage } from '@/components/Motion';
import { CirclesDiscoveryScreen } from '@/features/circles-discovery';
import { getCircleAccessState } from '@/lib/circles';
import { useAppBackLayer } from '@/lib/use-app-history';
import type {
  AppNotification,
  Circle,
  CircleAdmin,
  CircleDiscussion,
  CircleJoinRequest,
  CircleMember,
  CircleVisibility,
  PublicProfile,
} from '@/lib/types';

export interface CircleRouteRequest {
  id: string;
  circleId: string;
  openAdmin?: boolean;
}

interface CirclesViewProps {
  activeCity: string;
  cityName: string;
  currentUserId: string;
  currentUsername: string;
  circles: readonly Circle[];
  members: readonly CircleMember[];
  circleAdmins: readonly CircleAdmin[];
  joinRequests: readonly CircleJoinRequest[];
  discussions: readonly CircleDiscussion[];
  profilesById: Record<string, PublicProfile>;
  blockedIds: ReadonlySet<string>;
  nowMs: number;
  isLocalPreview?: boolean;
  showMatureContent?: boolean;
  routeRequest?: CircleRouteRequest | null;
  onRouteRequestHandled?: () => void;
  onOpenUserPopup: (userId: string) => void;
  onCircleCreated: (circle: Circle, creatorMember: CircleMember) => void;
  onCircleUpdated: (circle: Circle) => void;
  onCircleAdminsChanged: (
    circleId: string,
    nextAdmins: CircleAdmin[]
  ) => void;
  onVisibilityChanged: (
    circleId: string,
    nextVisibility: CircleVisibility
  ) => void;
  onJoinedPublic: (member: CircleMember) => void;
  onLeftCircle: (circleId: string, userId: string) => void;
  onApplicationSubmitted: (
    request: CircleJoinRequest,
    localAdminNotifications: AppNotification[]
  ) => void;
  onApplicationCancelled: (requestId: string) => void;
  onRequestApproved: (requestId: string) => void;
  onRequestDeclined: (requestId: string) => void;
  onMemberRemoved: (circleId: string, targetUserId: string) => void;
  onDiscussionCreated: (discussion: CircleDiscussion) => void;
  onDiscussionDeleted: (discussionId: string) => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export default function CirclesView({
  activeCity,
  cityName,
  currentUserId,
  currentUsername,
  circles,
  members,
  circleAdmins,
  joinRequests,
  discussions,
  profilesById,
  blockedIds,
  nowMs,
  isLocalPreview = false,
  showMatureContent = false,
  routeRequest = null,
  onRouteRequestHandled,
  onOpenUserPopup,
  onCircleCreated,
  onCircleUpdated,
  onCircleAdminsChanged,
  onVisibilityChanged,
  onJoinedPublic,
  onLeftCircle,
  onApplicationSubmitted,
  onApplicationCancelled,
  onRequestApproved,
  onRequestDeclined,
  onMemberRemoved,
  onDiscussionCreated,
  onDiscussionDeleted,
  onNotify,
}: CirclesViewProps) {
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedCircleId, setSelectedCircleId] = useState<string | null>(null);
  const [adminOpen, setAdminOpen] = useState(false);

  // Handle incoming deep-link / notification navigation (e.g. join request -> Circle Admin Portal)
  useEffect(() => {
    if (!routeRequest) return;
    const timer = window.setTimeout(() => {
      setCreateOpen(false);
      setSelectedCircleId(routeRequest.circleId);
      setAdminOpen(Boolean(routeRequest.openAdmin));
      onRouteRequestHandled?.();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [onRouteRequestHandled, routeRequest]);

  useAppBackLayer({
    kind: 'circle-create',
    active: createOpen,
    onClose: () => setCreateOpen(false),
  });
  useAppBackLayer({
    kind: 'circle-detail',
    active: Boolean(selectedCircleId),
    onClose: () => {
      setAdminOpen(false);
      setSelectedCircleId(null);
    },
  });
  useAppBackLayer({
    kind: 'circle-admin',
    active: Boolean(selectedCircleId && adminOpen),
    onClose: () => setAdminOpen(false),
  });

  const existingCitySlugs = useMemo(() => {
    const set = new Set<string>();
    for (const c of circles) {
      if (c.city_slug === activeCity) set.add(c.slug);
    }
    return set;
  }, [activeCity, circles]);

  const selectedCircle = useMemo(
    () => circles.find((c) => c.id === selectedCircleId) ?? null,
    [circles, selectedCircleId]
  );

  const selectedAccess = useMemo(
    () =>
      selectedCircle
        ? getCircleAccessState({
            circle: selectedCircle,
            userId: currentUserId,
            members,
            joinRequests,
            circleAdmins,
          })
        : null,
    [circleAdmins, currentUserId, joinRequests, members, selectedCircle]
  );

  const activeScene = createOpen
    ? 'create'
    : selectedCircle
      ? adminOpen && selectedAccess?.isAdmin
        ? `admin:${selectedCircle.id}`
        : `detail:${selectedCircle.id}`
      : 'directory';

  return (
    <MotionStage scene={activeScene} base="directory">
      {activeScene === 'directory' && (
        <CirclesDiscoveryScreen
          activeCity={activeCity}
          cityName={cityName}
          currentUserId={currentUserId}
          circles={circles}
          circleMembers={members}
          discussions={discussions}
          showMatureContent={showMatureContent}
          isLocalPreview={isLocalPreview}
          onOpenCircle={(circle) => {
            setAdminOpen(false);
            setSelectedCircleId(circle.id);
          }}
          onCreateCircle={() => setCreateOpen(true)}
          onJoinedCircle={(_circle, member) => onJoinedPublic(member)}
          onLeftCircle={(circleId, userId) => onLeftCircle(circleId, userId)}
          onNotify={onNotify}
        />
      )}

      {activeScene === 'create' && (
        <CreateCircleScreen
          activeCity={activeCity}
          cityName={cityName}
          currentUserId={currentUserId}
          existingSlugs={existingCitySlugs}
          isLocalPreview={isLocalPreview}
          onBack={() => setCreateOpen(false)}
          onCreated={(createdCircle, creatorMember) => {
            onCircleCreated(createdCircle, creatorMember);
            setCreateOpen(false);
            setAdminOpen(false);
            setSelectedCircleId(createdCircle.id);
          }}
          onNotify={onNotify}
        />
      )}

      {selectedCircle && activeScene === `detail:${selectedCircle.id}` && (
        <CircleDetailScreen
          circle={selectedCircle}
          currentUserId={currentUserId}
          currentUsername={currentUsername}
          members={members}
          circleAdmins={circleAdmins}
          joinRequests={joinRequests}
          discussions={discussions}
          profilesById={profilesById}
          blockedIds={blockedIds}
          nowMs={nowMs}
          isLocalPreview={isLocalPreview}
          onBack={() => {
            setAdminOpen(false);
            setSelectedCircleId(null);
          }}
          onOpenAdmin={() => setAdminOpen(true)}
          onOpenUserPopup={onOpenUserPopup}
          onJoinedPublic={onJoinedPublic}
          onLeftCircle={onLeftCircle}
          onApplicationSubmitted={onApplicationSubmitted}
          onApplicationCancelled={onApplicationCancelled}
          onDiscussionCreated={onDiscussionCreated}
          onDiscussionDeleted={onDiscussionDeleted}
          onNotify={onNotify}
        />
      )}

      {selectedCircle &&
        selectedAccess?.isAdmin &&
        activeScene === `admin:${selectedCircle.id}` && (
          <CircleAdminPortal
            circle={selectedCircle}
            currentUserId={currentUserId}
            currentUsername={currentUsername}
            members={members}
            circleAdmins={circleAdmins}
            joinRequests={joinRequests}
            profilesById={profilesById}
            nowMs={nowMs}
            isLocalPreview={isLocalPreview}
            onBack={() => setAdminOpen(false)}
            onOpenUserPopup={onOpenUserPopup}
            onCircleUpdated={onCircleUpdated}
            onCircleAdminsChanged={onCircleAdminsChanged}
            onVisibilityChanged={onVisibilityChanged}
            onRequestApproved={onRequestApproved}
            onRequestDeclined={onRequestDeclined}
            onMemberRemoved={onMemberRemoved}
            onNotify={onNotify}
          />
        )}
    </MotionStage>
  );
}
