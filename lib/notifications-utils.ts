import type { AppNotification, StoryLike } from './types';

export const ONE_DAY_MS = 24 * 60 * 60 * 1000;

export function groupNotificationsByRecency(
  notifications: readonly AppNotification[],
  nowMs: number
): {
  today: AppNotification[];
  earlier: AppNotification[];
} {
  const sorted = [...notifications].sort(
    (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)
  );
  const today: AppNotification[] = [];
  const earlier: AppNotification[] = [];

  for (const item of sorted) {
    const createdMs = Date.parse(item.created_at);
    if (Number.isFinite(createdMs) && Math.max(0, nowMs - createdMs) < ONE_DAY_MS) {
      today.push(item);
    } else {
      earlier.push(item);
    }
  }

  return { today, earlier };
}

export function toggleStoryLikeList(
  likes: readonly StoryLike[],
  storyId: string,
  userId: string,
  nowIso: string
): { nextLikes: StoryLike[]; liked: boolean } {
  const exists = likes.some(
    (item) => item.story_id === storyId && item.user_id === userId
  );
  if (exists) {
    return {
      nextLikes: likes.filter(
        (item) => !(item.story_id === storyId && item.user_id === userId)
      ),
      liked: false,
    };
  }
  return {
    nextLikes: [
      ...likes,
      { story_id: storyId, user_id: userId, created_at: nowIso },
    ],
    liked: true,
  };
}

export function formatStoryReplyDmContent(
  storyCaption: string | null | undefined,
  replyText: string
): string {
  const cleanReply = replyText.trim();
  const cleanCaption = (storyCaption ?? '').trim();
  if (!cleanCaption) {
    return `Replied to your story: ${cleanReply}`;
  }
  const shortCaption =
    cleanCaption.length > 48 ? `${cleanCaption.slice(0, 45)}…` : cleanCaption;
  return `Replied to your story (“${shortCaption}”): ${cleanReply}`;
}
