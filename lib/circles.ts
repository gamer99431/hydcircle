import { DEFAULT_CITY } from './constants';
import type {
  AppNotification,
  Circle,
  CircleAdmin,
  CircleCategory,
  CircleDiscussion,
  CircleJoinRequest,
  CircleMember,
  CircleVisibility,
} from './types';

export const CIRCLE_CATEGORIES: readonly CircleCategory[] = [
  'Bike Rides',
  'Events',
  'Parties',
  'Companies & Jobs',
  'Sports',
  'Food & Chai',
] as const;

export type CircleCategoryFilter = 'All' | CircleCategory;

export const CIRCLE_CATEGORY_FILTERS: readonly CircleCategoryFilter[] = [
  'All',
  ...CIRCLE_CATEGORIES,
] as const;

export const DEFAULT_CIRCLE_JOIN_QUESTION =
  'Why do you want to join this circle?';

export function slugifyCircleName(name: string, existingSlugs?: ReadonlySet<string>): string {
  const base =
    name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'circle';
  const normalizedBase = base.length >= 2 ? base : `${base}-circle`;

  if (!existingSlugs || !existingSlugs.has(normalizedBase)) {
    return normalizedBase;
  }

  let counter = 2;
  while (existingSlugs.has(`${normalizedBase}-${counter}`)) {
    counter += 1;
  }
  return `${normalizedBase}-${counter}`;
}

export function filterCirclesForDirectory(
  circles: readonly Circle[],
  options: {
    citySlug: string;
    category?: CircleCategoryFilter;
    query?: string;
  }
): Circle[] {
  const targetCity = options.citySlug || DEFAULT_CITY;
  const category = options.category ?? 'All';
  const q = (options.query ?? '').trim().toLowerCase();

  return circles
    .filter((circle) => {
      if ((circle.city_slug || DEFAULT_CITY) !== targetCity) return false;
      if (category !== 'All' && circle.category !== category) return false;
      if (!q) return true;
      return (
        circle.name.toLowerCase().includes(q) ||
        circle.description.toLowerCase().includes(q) ||
        circle.category.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      if (b.member_count !== a.member_count) {
        return b.member_count - a.member_count;
      }
      return Date.parse(b.created_at) - Date.parse(a.created_at);
    });
}

export interface CircleAccessState {
  isMember: boolean;
  isAdmin: boolean;
  pendingRequest: CircleJoinRequest | null;
  canReadDiscussions: boolean;
  canPostDiscussions: boolean;
  ctaState: 'joined' | 'pending' | 'join_public' | 'apply_private';
}

export function getCircleAccessState(input: {
  circle: Circle;
  userId: string;
  members: readonly CircleMember[];
  joinRequests: readonly CircleJoinRequest[];
  circleAdmins?: readonly CircleAdmin[];
}): CircleAccessState {
  const { circle, userId, members, joinRequests, circleAdmins } = input;
  const membership = members.find(
    (m) => m.circle_id === circle.id && m.user_id === userId
  );
  const isCreator = Boolean(
    circle.created_by && circle.created_by === userId
  );
  const isMember = Boolean(membership) || isCreator;
  const isAdmin =
    isCreator ||
    (circleAdmins
      ? circleAdmins.some(
          (admin) =>
            admin.circle_id === circle.id && admin.user_id === userId
        )
      : membership?.role === 'admin');
  const pendingRequest =
    !isMember
      ? (joinRequests.find(
          (r) =>
            r.circle_id === circle.id &&
            r.user_id === userId &&
            r.status === 'pending'
        ) ?? null)
      : null;

  const canReadDiscussions = circle.visibility === 'public' || isMember;
  const canPostDiscussions = isMember;

  let ctaState: CircleAccessState['ctaState'] = 'join_public';
  if (isMember) {
    ctaState = 'joined';
  } else if (pendingRequest) {
    ctaState = 'pending';
  } else if (circle.visibility === 'private') {
    ctaState = 'apply_private';
  }

  return {
    isMember,
    isAdmin,
    pendingRequest,
    canReadDiscussions,
    canPostDiscussions,
    ctaState,
  };
}

export interface CircleDiscussionThread {
  root: CircleDiscussion;
  replies: CircleDiscussion[];
}

/**
 * Groups discussions strictly belonging to `circleId` (never main feed posts).
 */
export function groupCircleDiscussions(
  discussions: readonly CircleDiscussion[],
  circleId: string,
  blockedIds?: ReadonlySet<string>
): CircleDiscussionThread[] {
  const scoped = discussions.filter(
    (d) => d.circle_id === circleId && !blockedIds?.has(d.user_id)
  );
  const byId = new Map<string, CircleDiscussion>();
  for (const d of scoped) byId.set(d.id, d);

  const roots: CircleDiscussion[] = [];
  const repliesByRoot = new Map<string, CircleDiscussion[]>();

  const resolveRootId = (item: CircleDiscussion): string | null => {
    if (!item.parent_id) return null;
    let cursorId: string | null = item.parent_id;
    let hops = 0;
    while (cursorId && hops < 12) {
      const parent = byId.get(cursorId);
      if (!parent) return null;
      if (!parent.parent_id) return parent.id;
      cursorId = parent.parent_id;
      hops += 1;
    }
    return null;
  };

  for (const item of scoped) {
    const rootId = resolveRootId(item);
    if (!rootId) {
      roots.push(item);
    } else {
      const list = repliesByRoot.get(rootId) ?? [];
      list.push(item);
      repliesByRoot.set(rootId, list);
    }
  }

  roots.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  return roots.map((root) => ({
    root,
    replies: (repliesByRoot.get(root.id) ?? []).sort(
      (a, b) => Date.parse(a.created_at) - Date.parse(b.created_at)
    ),
  }));
}

export function applyApproveCircleJoinRequest(input: {
  circles: readonly Circle[];
  members: readonly CircleMember[];
  joinRequests: readonly CircleJoinRequest[];
  notifications: readonly AppNotification[];
  requestId: string;
  actorId: string;
  nowIso: string;
}): {
  circles: Circle[];
  members: CircleMember[];
  joinRequests: CircleJoinRequest[];
  notifications: AppNotification[];
} {
  const target = input.joinRequests.find((r) => r.id === input.requestId);
  if (!target) {
    return {
      circles: [...input.circles],
      members: [...input.members],
      joinRequests: [...input.joinRequests],
      notifications: [...input.notifications],
    };
  }

  const circle = input.circles.find((c) => c.id === target.circle_id);
  const alreadyMember = input.members.some(
    (m) => m.circle_id === target.circle_id && m.user_id === target.user_id
  );

  const nextMembers: CircleMember[] = alreadyMember
    ? [...input.members]
    : [
        ...input.members,
        {
          circle_id: target.circle_id,
          user_id: target.user_id,
          role: 'member',
          joined_at: input.nowIso,
        },
      ];

  const countForCircle = nextMembers.filter(
    (m) => m.circle_id === target.circle_id
  ).length;

  const nextCircles = input.circles.map((c) =>
    c.id === target.circle_id
      ? { ...c, member_count: Math.max(c.member_count, countForCircle) }
      : c
  );

  const nextRequests = input.joinRequests.map((r) =>
    r.id === target.id
      ? { ...r, status: 'approved' as const, reviewed_at: input.nowIso }
      : r
  );

  const approvalNotification: AppNotification = {
    id: `notif-approve-${target.id}-${Date.parse(input.nowIso) || 0}`,
    recipient_id: target.user_id,
    actor_id: input.actorId,
    kind: 'circle_join_approved',
    circle_id: target.circle_id,
    message: `Your request to join ${circle?.name ?? 'the circle'} was approved`,
    read_at: null,
    created_at: input.nowIso,
  };

  return {
    circles: nextCircles,
    members: nextMembers,
    joinRequests: nextRequests,
    notifications: [approvalNotification, ...input.notifications],
  };
}

export function applyCircleVisibilityChange(input: {
  circles: readonly Circle[];
  members: readonly CircleMember[];
  joinRequests: readonly CircleJoinRequest[];
  notifications: readonly AppNotification[];
  circleId: string;
  nextVisibility: CircleVisibility;
  actorId: string;
  nowIso: string;
}): {
  circles: Circle[];
  members: CircleMember[];
  joinRequests: CircleJoinRequest[];
  notifications: AppNotification[];
} {
  let state = {
    circles: input.circles.map((c) =>
      c.id === input.circleId
        ? { ...c, visibility: input.nextVisibility, updated_at: input.nowIso }
        : c
    ),
    members: [...input.members],
    joinRequests: [...input.joinRequests],
    notifications: [...input.notifications],
  };

  const targetCircle = input.circles.find((c) => c.id === input.circleId);
  if (targetCircle?.visibility === 'private' && input.nextVisibility === 'public') {
    const pendingForCircle = state.joinRequests.filter(
      (r) => r.circle_id === input.circleId && r.status === 'pending'
    );
    for (const req of pendingForCircle) {
      state = applyApproveCircleJoinRequest({
        ...state,
        requestId: req.id,
        actorId: input.actorId,
        nowIso: input.nowIso,
      });
    }
  }

  return state;
}
