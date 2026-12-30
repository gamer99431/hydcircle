import { FramelessPostItem } from './FramelessPostItem';
import type { ProfilePost, ProfileStreamProps } from './types';

function newestPinsFirst(a: ProfilePost, b: ProfilePost) {
  if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1;
  if (a.is_pinned) {
    const pinned = Date.parse(b.pinned_at ?? b.created_at) - Date.parse(a.pinned_at ?? a.created_at);
    if (pinned) return pinned;
  }
  return Date.parse(b.created_at) - Date.parse(a.created_at);
}

export function ProfileFeed({ posts, ...props }: ProfileStreamProps & { posts: readonly ProfilePost[] }) {
  const ordered = posts.filter(post => post.author_id === props.author.id).sort(newestPinsFirst);
  return (
    <section aria-label="Profile posts" className="border-t border-white/10">
      {ordered.map(post => <FramelessPostItem key={post.id} post={post} {...props} />)}
      {!ordered.length && <p className="py-8 text-center text-xs text-white/60">No posts yet.</p>}
    </section>
  );
}
