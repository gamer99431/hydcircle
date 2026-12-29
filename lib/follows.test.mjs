import { describe, expect, test } from 'bun:test';
import {
  canViewAuthorContent,
  computeDmThreadAccess,
  deriveFollowSets,
  getFollowButtonState,
  getFollowPair,
  isProfileLockedForViewer,
} from './follows';

const A = 'user-a';
const B = 'user-b';
const C = 'user-c';
const NOW = '2026-12-29T08:00:00.000Z';

describe('Instagram-style directional Follow & DM Request cycle', () => {
  test('1. Public follow: A follows Public B -> instant accepted (Following)', () => {
    const follows = [
      {
        id: 'f1',
        follower_id: A,
        following_id: B,
        status: 'accepted',
        created_at: NOW,
        updated_at: NOW,
      },
    ];
    const pairForA = getFollowPair(follows, A, B);
    expect(getFollowButtonState(pairForA)).toBe('following');

    const setsForA = deriveFollowSets(follows, A, new Set());
    expect(setsForA.acceptedFollowingIds.has(B)).toBe(true);
    expect(setsForA.acceptedFollowerIds.has(B)).toBe(false);
  });

  test('2. Private follow + cancel: A follows Private B -> Requested (pending); cancel resets to Follow', () => {
    const pendingFollows = [
      {
        id: 'f2',
        follower_id: A,
        following_id: B,
        status: 'pending',
        created_at: NOW,
        updated_at: NOW,
      },
    ];
    const pairForA = getFollowPair(pendingFollows, A, B);
    expect(getFollowButtonState(pairForA)).toBe('requested');

    const setsForA = deriveFollowSets(pendingFollows, A, new Set());
    expect(setsForA.acceptedFollowingIds.has(B)).toBe(false);
    expect(
      isProfileLockedForViewer({
        targetUser: { id: B, is_private: true },
        viewerId: A,
        acceptedFollowingIds: setsForA.acceptedFollowingIds,
      })
    ).toBe(true);

    const setsForB = deriveFollowSets(pendingFollows, B, new Set());
    expect(setsForB.incomingFollowRequests.map((r) => r.id)).toEqual(['f2']);

    // Cancel request -> empty
    expect(getFollowButtonState(getFollowPair([], A, B))).toBe('follow');
  });

  test('3. One-way Confirm + Follow Back gate: B confirms A -> A sees B private content, B sees Follow Back and CANNOT see A private content', () => {
    const followsAfterBConfirms = [
      {
        id: 'f3',
        follower_id: A,
        following_id: B,
        status: 'accepted',
        created_at: NOW,
        updated_at: NOW,
      },
    ];

    const setsForA = deriveFollowSets(followsAfterBConfirms, A, new Set());
    const setsForB = deriveFollowSets(followsAfterBConfirms, B, new Set());

    // A can now view B's private profile & followers-only posts
    expect(
      isProfileLockedForViewer({
        targetUser: { id: B, is_private: true },
        viewerId: A,
        acceptedFollowingIds: setsForA.acceptedFollowingIds,
      })
    ).toBe(false);
    expect(
      canViewAuthorContent({
        authorId: B,
        authorIsPrivate: true,
        visibility: 'private',
        viewerId: A,
        acceptedFollowingIds: setsForA.acceptedFollowingIds,
        blockedSet: new Set(),
      })
    ).toBe(true);

    // B sees "Follow Back" on A and still CANNOT view A's private profile or private posts!
    expect(getFollowButtonState(getFollowPair(followsAfterBConfirms, B, A))).toBe(
      'follow_back'
    );
    expect(
      isProfileLockedForViewer({
        targetUser: { id: A, is_private: true },
        viewerId: B,
        acceptedFollowingIds: setsForB.acceptedFollowingIds,
      })
    ).toBe(true);
    expect(
      canViewAuthorContent({
        authorId: A,
        authorIsPrivate: true,
        visibility: 'private',
        viewerId: B,
        acceptedFollowingIds: setsForB.acceptedFollowingIds,
        blockedSet: new Set(),
      })
    ).toBe(false);
    expect(
      canViewAuthorContent({
        authorId: A,
        authorIsPrivate: true,
        visibility: 'public',
        viewerId: B,
        acceptedFollowingIds: setsForB.acceptedFollowingIds,
        blockedSet: new Set(),
      })
    ).toBe(false);
  });

  test('5. DM Request + 1-invite cap + Accept unlocks rich media & Inbox', () => {
    // Neither follows the other yet
    const emptySetsA = deriveFollowSets([], A, new Set());
    const emptySetsB = deriveFollowSets([], B, new Set());

    // Before first message: A -> B must send as request, no rich media
    const beforeSend = computeDmThreadAccess({
      currentUserId: A,
      partnerId: B,
      threadMessages: [],
      acceptedFollowingIds: emptySetsA.acceptedFollowingIds,
      acceptedFollowerIds: emptySetsA.acceptedFollowerIds,
    });
    expect(beforeSend.shouldSendAsRequest).toBe(true);
    expect(beforeSend.outgoingInvitePending).toBe(false);
    expect(beforeSend.canSendRichMedia).toBe(false);

    // After A sends 1 invite message
    const inviteMsg = {
      id: 'm1',
      sender_id: A,
      recipient_id: B,
      content: 'Hey!',
      media_url: null,
      media_type: null,
      is_request: true,
      read_at: null,
      created_at: NOW,
    };

    const forSenderAfter1 = computeDmThreadAccess({
      currentUserId: A,
      partnerId: B,
      threadMessages: [inviteMsg],
      acceptedFollowingIds: emptySetsA.acceptedFollowingIds,
      acceptedFollowerIds: emptySetsA.acceptedFollowerIds,
    });
    expect(forSenderAfter1.outgoingInvitePending).toBe(true);
    expect(forSenderAfter1.canSendRichMedia).toBe(false);

    // Recipient B sees it as an incoming request
    const forRecipientBeforeAccept = computeDmThreadAccess({
      currentUserId: B,
      partnerId: A,
      threadMessages: [inviteMsg],
      acceptedFollowingIds: emptySetsB.acceptedFollowingIds,
      acceptedFollowerIds: emptySetsB.acceptedFollowerIds,
    });
    expect(forRecipientBeforeAccept.isIncomingRequest).toBe(true);
    expect(forRecipientBeforeAccept.canSendRichMedia).toBe(false);

    // Once B taps Accept (is_request -> false, read_at set)
    const acceptedMsg = {
      ...inviteMsg,
      is_request: false,
      read_at: '2026-12-29T08:05:00.000Z',
    };
    const forRecipientAfterAccept = computeDmThreadAccess({
      currentUserId: B,
      partnerId: A,
      threadMessages: [acceptedMsg],
      acceptedFollowingIds: emptySetsB.acceptedFollowingIds,
      acceptedFollowerIds: emptySetsB.acceptedFollowerIds,
    });
    expect(forRecipientAfterAccept.isIncomingRequest).toBe(false);
    expect(forRecipientAfterAccept.canSendRichMedia).toBe(true);

    const forSenderAfterAccept = computeDmThreadAccess({
      currentUserId: A,
      partnerId: B,
      threadMessages: [acceptedMsg],
      acceptedFollowingIds: emptySetsA.acceptedFollowingIds,
      acceptedFollowerIds: emptySetsA.acceptedFollowerIds,
    });
    expect(forSenderAfterAccept.outgoingInvitePending).toBe(false);
    expect(forSenderAfterAccept.shouldSendAsRequest).toBe(false);
    expect(forSenderAfterAccept.canSendRichMedia).toBe(true);
  });

  test('6. Block exclusion & mutual follow rich media', () => {
    const mutualRows = [
      {
        id: 'm-ab',
        follower_id: A,
        following_id: B,
        status: 'accepted',
        created_at: NOW,
        updated_at: NOW,
      },
      {
        id: 'm-ba',
        follower_id: B,
        following_id: A,
        status: 'accepted',
        created_at: NOW,
        updated_at: NOW,
      },
      {
        id: 'm-ac',
        follower_id: A,
        following_id: C,
        status: 'accepted',
        created_at: NOW,
        updated_at: NOW,
      },
    ];

    const unblockedSets = deriveFollowSets(mutualRows, A, new Set());
    expect(unblockedSets.mutualFollowIds.has(B)).toBe(true);

    const mutualDm = computeDmThreadAccess({
      currentUserId: A,
      partnerId: B,
      threadMessages: [],
      acceptedFollowingIds: unblockedSets.acceptedFollowingIds,
      acceptedFollowerIds: unblockedSets.acceptedFollowerIds,
    });
    expect(mutualDm.shouldSendAsRequest).toBe(false);
    expect(mutualDm.canSendRichMedia).toBe(true);

    // Blocking B hides B from all derived sets and content access
    const blockedSets = deriveFollowSets(mutualRows, A, new Set([B]));
    expect(blockedSets.acceptedFollowingIds.has(B)).toBe(false);
    expect(blockedSets.acceptedFollowerIds.has(B)).toBe(false);
    expect(blockedSets.mutualFollowIds.has(B)).toBe(false);
    expect(
      canViewAuthorContent({
        authorId: B,
        visibility: 'public',
        viewerId: A,
        acceptedFollowingIds: blockedSets.acceptedFollowingIds,
        blockedSet: new Set([B]),
      })
    ).toBe(false);
  });
});
