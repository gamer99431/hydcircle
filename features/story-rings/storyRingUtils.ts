import type {
  StoryAuthorProfileLike,
  StoryItem,
  StoryRingState,
  StoryRingUser,
} from './types';

export interface GroupStoriesByAuthorOptions {
  authorsById?: Record<string, StoryAuthorProfileLike | undefined>;
  currentUserProfile?: StoryAuthorProfileLike | null;
  includeEmptyCurrentUser?: boolean;
}

function parseTimestampMs(iso: string | undefined): number {
  if (!iso) return 0;
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : 0;
}

function cleanHandle(raw: string | null | undefined, fallback = 'member'): string {
  const trimmed = (raw ?? '').trim().replace(/^@+/, '');
  return trimmed || fallback;
}

export function markAuthorStoriesViewed(
  viewedSet: ReadonlySet<string> | readonly string[],
  authorStoryIds: readonly string[]
): Set<string> {
  const next = new Set<string>(viewedSet);
  for (const id of authorStoryIds) {
    const clean = typeof id === 'string' ? id.trim() : '';
    if (clean) next.add(clean);
  }
  return next;
}

export function groupStoriesByAuthor<TStory extends StoryItem = StoryItem>(
  stories: readonly TStory[],
  viewedStoryIds: ReadonlySet<string> | readonly string[],
  currentUserId: string,
  options: GroupStoriesByAuthorOptions = {}
): StoryRingUser<TStory>[] {
  const viewed =
    viewedStoryIds instanceof Set ? viewedStoryIds : new Set(viewedStoryIds);
  const {
    authorsById = {},
    currentUserProfile = null,
    includeEmptyCurrentUser = true,
  } = options;

  const grouped = new Map<string, TStory[]>();
  for (const story of stories) {
    if (!story || !story.author_id || !story.id) continue;
    const list = grouped.get(story.author_id);
    if (list) {
      list.push(story);
    } else {
      grouped.set(story.author_id, [story]);
    }
  }

  const normalizedCurrentUserId = currentUserId.trim();
  if (
    normalizedCurrentUserId &&
    includeEmptyCurrentUser &&
    !grouped.has(normalizedCurrentUserId)
  ) {
    grouped.set(normalizedCurrentUserId, []);
  }

  const rings: StoryRingUser<TStory>[] = [];

  for (const [authorId, rawList] of grouped.entries()) {
    const sortedStories = [...rawList].sort((a, b) => {
      const diff = parseTimestampMs(a.created_at) - parseTimestampMs(b.created_at);
      if (diff !== 0) return diff;
      return a.id.localeCompare(b.id);
    });

    const isCurrentUser =
      Boolean(normalizedCurrentUserId) && authorId === normalizedCurrentUserId;
    const profile = isCurrentUser
      ? (currentUserProfile ?? authorsById[authorId] ?? null)
      : (authorsById[authorId] ?? null);
    const latestStory = sortedStories[sortedStories.length - 1] ?? null;

    const username = cleanHandle(
      profile?.username ?? latestStory?.author_username,
      isCurrentUser ? 'you' : 'member'
    );
    const avatarUrl =
      profile?.avatar_url ??
      profile?.avatarUrl ??
      latestStory?.author_avatar_url ??
      null;
    const avatarIcon =
      profile?.avatar_icon ??
      profile?.avatarIcon ??
      latestStory?.author_avatar_icon ??
      '🦊';

    const storyIds = sortedStories.map((story) => story.id);
    let unseenCount = 0;
    let firstUnseenIndex = -1;
    for (let idx = 0; idx < sortedStories.length; idx += 1) {
      if (!viewed.has(sortedStories[idx].id)) {
        unseenCount += 1;
        if (firstUnseenIndex === -1) {
          firstUnseenIndex = idx;
        }
      }
    }

    const totalCount = sortedStories.length;
    const hasActiveStories = totalCount > 0;
    const hasUnseen = unseenCount > 0;
    const ringState: StoryRingState = !hasActiveStories
      ? 'empty'
      : hasUnseen
        ? 'unseen'
        : 'seen';

    rings.push({
      authorId,
      username,
      displayLabel: isCurrentUser ? 'Your story' : username,
      avatarUrl,
      avatarIcon,
      isCurrentUser,
      stories: sortedStories,
      storyIds,
      totalCount,
      unseenCount,
      hasActiveStories,
      hasUnseen,
      firstUnseenIndex: firstUnseenIndex >= 0 ? firstUnseenIndex : 0,
      ringState,
      latestCreatedAt: latestStory?.created_at ?? '',
      latestTimestampMs: latestStory
        ? parseTimestampMs(latestStory.created_at)
        : 0,
    });
  }

  rings.sort((a, b) => {
    if (a.isCurrentUser && !b.isCurrentUser) return -1;
    if (!a.isCurrentUser && b.isCurrentUser) return 1;
    if (a.hasUnseen !== b.hasUnseen) return a.hasUnseen ? -1 : 1;
    if (b.latestTimestampMs !== a.latestTimestampMs) {
      return b.latestTimestampMs - a.latestTimestampMs;
    }
    return a.authorId.localeCompare(b.authorId);
  });

  return rings;
}
