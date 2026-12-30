'use client';

import { useRef, useState } from 'react';
import { Pin, Play } from 'lucide-react';
import UserAvatar from '@/components/UserAvatar';
import { PostTagsAndCirclePromo } from '@/features/post-composer';
import { formatRelativeTime } from '@/lib/feed-utils';
import { normalizePostMediaItems } from '@/lib/post-media';
import { CloudedBlackTick } from './CloudedBlackTick';
import { PostActionMenu } from './PostActionMenu';
import type { InlineMedia, ProfilePost, ProfileStreamProps } from './types';

export const framelessRow = 'min-w-0 border-b border-white/10 bg-neutral-950/75 text-white backdrop-blur-md [overflow-wrap:anywhere]';

export function PinnedLabel() {
  return <span className="inline-flex items-center gap-1 text-[11px] font-medium text-white/65"><Pin size={12} />Pinned</span>;
}

export function VideoDuration({ seconds }: { seconds?: number }) {
  const duration = seconds && Number.isFinite(seconds) ? Math.ceil(seconds) : 0;
  return (
    <span className="pointer-events-none absolute right-2 bottom-2 rounded-md bg-black/80 px-1.5 py-0.5 text-[11px] font-semibold text-white tabular-nums">
      {duration ? `${Math.floor(duration / 60)}:${String(duration % 60).padStart(2, '0')}` : '–:––'}
    </span>
  );
}

function InlineVideo({ url, durationSec }: { url: string; durationSec?: number }) {
  const video = useRef<HTMLVideoElement>(null);
  const [duration, setDuration] = useState(durationSec);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <div className="relative flex min-h-44 w-full items-center justify-center bg-black">
      <video ref={video} playsInline src={url} preload="metadata" controls={playing}
        onDurationChange={event => {
          if (Number.isFinite(event.currentTarget.duration)) setDuration(event.currentTarget.duration);
        }}
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
        className="max-h-[70dvh] w-full object-contain" />
      {!playing && (
        <>
          <button type="button" aria-label="Play video"
            onClick={() => { void video.current?.play().catch(() => setFailed(true)); }}
            className="absolute grid size-14 place-items-center rounded-full border border-white/30 bg-black/60 text-white backdrop-blur-sm">
            <Play size={24} className="ml-1 fill-white" />
          </button>
          <VideoDuration seconds={duration} />
          {failed && <span role="status" className="absolute bottom-3 text-xs text-white">Unable to play video</span>}
        </>
      )}
    </div>
  );
}

export function FramelessPostItem({ post, author, nowMs, profilesById, onSelectPerson, onSelectCircle, ...actions }:
  ProfileStreamProps & { post: ProfilePost }) {
  const media: InlineMedia[] = normalizePostMediaItems(post);
  const gif = post.post_type === 'gif' ? post.media_url : post.payload.gif_url;
  const voice = post.post_type === 'voice' ? post.media_url : post.payload.voice_url;
  return (
    <article data-post-id={post.id} className={`${framelessRow} space-y-3 py-3`}>
      <div className="flex items-center gap-2 px-4">
        <UserAvatar size="sm" avatarUrl={author.avatar_url} avatarIcon={author.avatar_icon} username={author.username} />
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="inline-flex min-w-0 items-center gap-1 text-[13px] font-semibold">
            <span className="truncate">@{author.username}</span>
            <CloudedBlackTick isBlackTickVerified={author.is_black_tick_verified} />
          </span>
          <time dateTime={post.created_at} className="text-[11px] text-white/55">{formatRelativeTime(post.created_at, nowMs)}</time>
          {post.is_pinned && <PinnedLabel />}
          {post.visibility === 'private' && <span className="text-[11px] text-white/60">Following</span>}
        </div>
        <PostActionMenu post={post} {...actions} />
      </div>
      {post.content && <p className="px-4 text-sm leading-relaxed whitespace-pre-wrap">{post.content}</p>}
      {media.map((item, index) => item.type === 'video'
        ? <InlineVideo key={`${index}:${item.url}`} url={item.url} durationSec={item.duration_sec ?? post.payload.duration_sec} />
        // eslint-disable-next-line @next/next/no-img-element
        : <img key={`${index}:${item.url}`} loading="lazy" alt={`Photo ${index + 1} by @${author.username}`} src={item.url} className="max-h-[75dvh] w-full object-contain" />
      )}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {gif && <img src={gif} loading="lazy" alt="GIF" className="max-h-80 w-full object-contain" />}
      {voice && <audio controls preload="none" className="w-full px-4" src={voice} />}
      {post.post_type === 'file' && post.media_url && (
        <a href={post.media_url} className="block px-4 text-sm underline">{post.payload.file_name || 'Download file'}</a>
      )}
      {!post.content && (post.payload.question || post.payload.title || post.payload.role_title || post.payload.game || post.payload.spot_name) && (
        <p className="px-4 text-sm">{post.payload.question || post.payload.title || post.payload.role_title || post.payload.game || post.payload.spot_name}</p>
      )}
      <div className="px-4 empty:hidden">
        <PostTagsAndCirclePromo
          people={(post.post_user_tags ?? []).map(tag => profilesById[tag.tagged_user_id]).filter(Boolean)}
          circle={post.tagged_circle}
          onPerson={person => onSelectPerson?.(person.id)}
          onCircle={circle => onSelectCircle(circle.id)}
        />
      </div>
    </article>
  );
}
