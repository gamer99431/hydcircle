import type { Follow, Message, PostVisibility, PublicProfile } from './types';

export type FollowButtonState =
  | 'following'
  | 'requested'
  | 'follow_back'
  | 'follow';

export interface FollowPair {
  outgoing: Follow | null;
  incoming: Follow | null;
}

export interface DerivedFollowSets {
  acceptedFollowingIds: Set<string>;
  acceptedFollowerIds: Set<string>;
  mutualFollowIds: Set<string>;
  outgoingPendingIds: Set<string>;
  incomingFollowRequests: Follow[];
}

export interface DmThreadAccess {
  viewerFollowsPartner: boolean;
  partnerFollowsViewer: boolean;
  isMutualFollow: boolean;
  hasAcceptedDmThread: boolean;
  isIncomingRequest: boolean;
  shouldSendAsRequest: boolean;
  outgoingInvitePending: boolean;
  canSendRichMedia: boolean;
}

export function getFollowPair(
  follows: readonly Follow[],
  viewerId: string,
  targetId: string
): FollowPair {
  let outgoing: Follow | null = null;
  let incoming: Follow | null = null;

  for (const row of follows) {
    if (row.follower_id === viewerId && row.following_id === targetId) {
      outgoing = row;
    } else if (row.follower_id === targetId && row.following_id === viewerId) {
      incoming = row;
    }
  }

  return { outgoing, incoming };
}

export function getFollowButtonState(pair: FollowPair): FollowButtonState {
  if (pair.outgoing?.status === 'accepted') return 'following';
  if (pair.outgoing?.status === 'pending') return 'requested';
  if (!pair.outgoing && pair.incoming?.status === 'accepted') {
    return 'follow_back';
  }
  return 'follow';
}

export function deriveFollowSets(
  follows: readonly Follow[],
  currentUserId: string,
  blockedSet: ReadonlySet<string>
): DerivedFollowSets {
  const acceptedFollowingIds = new Set<string>();
  const acceptedFollowerIds = new Set<string>();
  const outgoingPendingIds = new Set<string>();
  const incomingFollowRequests: Follow[] = [];

  for (const row of follows) {
    if (row.follower_id === currentUserId) {
      if (blockedSet.has(row.following_id)) continue;
      if (row.status === 'accepted') {
        acceptedFollowingIds.add(row.following_id);
      } else if (row.status === 'pending') {
        outgoingPendingIds.add(row.following_id);
      }
    } else if (row.following_id === currentUserId) {
      if (blockedSet.has(row.follower_id)) continue;
      if (row.status === 'accepted') {
        acceptedFollowerIds.add(row.follower_id);
      } else if (row.status === 'pending') {
        incomingFollowRequests.push(row);
      }
    }
  }

  const mutualFollowIds = new Set<string>();
  for (const uid of acceptedFollowingIds) {
    if (acceptedFollowerIds.has(uid)) {
      mutualFollowIds.add(uid);
    }
  }

  incomingFollowRequests.sort(
    (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)
  );

  return {
    acceptedFollowingIds,
    acceptedFollowerIds,
    mutualFollowIds,
    outgoingPendingIds,
    incomingFollowRequests,
  };
}

export function isProfileLockedForViewer(params: {
  targetUser: Pick<PublicProfile, 'id' | 'is_private'>;
  viewerId: string;
  acceptedFollowingIds: ReadonlySet<string>;
}): boolean {
  const { targetUser, viewerId, acceptedFollowingIds } = params;
  if (targetUser.id === viewerId) return false;
  if (!targetUser.is_private) return false;
  return !acceptedFollowingIds.has(targetUser.id);
}

export function canViewAuthorContent(params: {
  authorId: string;
  authorIsPrivate?: boolean;
  visibility: PostVisibility;
  viewerId: string;
  acceptedFollowingIds: ReadonlySet<string>;
  blockedSet: ReadonlySet<string>;
}): boolean {
  const {
    authorId,
    authorIsPrivate = false,
    visibility,
    viewerId,
    acceptedFollowingIds,
    blockedSet,
  } = params;

  if (blockedSet.has(authorId)) return false;
  if (authorId === viewerId) return true;

  if (visibility === 'private') {
    return acceptedFollowingIds.has(authorId);
  }

  if (authorIsPrivate) {
    return acceptedFollowingIds.has(authorId);
  }

  return true;
}

export function computeDmThreadAccess(params: {
  currentUserId: string;
  partnerId: string;
  threadMessages: readonly Message[];
  acceptedFollowingIds: ReadonlySet<string>;
  acceptedFollowerIds: ReadonlySet<string>;
}): DmThreadAccess {
  const {
    currentUserId,
    partnerId,
    threadMessages,
    acceptedFollowingIds,
    acceptedFollowerIds,
  } = params;

  const viewerFollowsPartner = acceptedFollowingIds.has(partnerId);
  const partnerFollowsViewer = acceptedFollowerIds.has(partnerId);
  const isMutualFollow = viewerFollowsPartner && partnerFollowsViewer;

  const hasAcceptedDmThread = threadMessages.some((m) => m.is_request === false);

  const hasUnacceptedIncoming = threadMessages.some(
    (m) => m.recipient_id === currentUserId && m.is_request === true
  );

  const isIncomingRequest =
    hasUnacceptedIncoming && !viewerFollowsPartner && !hasAcceptedDmThread;

  const shouldSendAsRequest = !partnerFollowsViewer && !hasAcceptedDmThread;

  const outgoingInvitePending =
    shouldSendAsRequest &&
    threadMessages.some(
      (m) =>
        m.sender_id === currentUserId &&
        m.recipient_id === partnerId &&
        m.is_request === true
    );

  const canSendRichMedia =
    !isIncomingRequest && (isMutualFollow || hasAcceptedDmThread);

  return {
    viewerFollowsPartner,
    partnerFollowsViewer,
    isMutualFollow,
    hasAcceptedDmThread,
    isIncomingRequest,
    shouldSendAsRequest,
    outgoingInvitePending,
    canSendRichMedia,
  };
}
