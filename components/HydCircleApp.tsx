'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { User } from '@supabase/supabase-js';
import {
  Flame,
  Globe,
  Hash,
  Lock,
  LogOut,
  MessageCircle,
  Search,
  Shield,
  ShieldAlert,
  Sparkles,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import BrandMark from '@/components/BrandMark';
import ThemeToggle from '@/components/ThemeToggle';
import UserAvatar from '@/components/UserAvatar';
import Composer from '@/components/Composer';
import PostCard from '@/components/PostCard';
import MomentsBar from '@/components/MomentsBar';
import ChannelsView from '@/components/ChannelsView';
import PeopleView from '@/components/PeopleView';
import UserPopups from '@/components/UserPopups';
import MessagesView from '@/components/MessagesView';
import ProfileView from '@/components/ProfileView';
import { FeedSkeleton } from '@/components/Skeletons';
import { DEFAULT_CHANNELS } from '@/lib/constants';
import { isProfileComplete } from '@/lib/auth-providers';
import { scorePostForYou } from '@/lib/feed-utils';
import {
  LOCAL_PREVIEW_FRIENDSHIPS,
  LOCAL_PREVIEW_MESSAGES,
  LOCAL_PREVIEW_PEERS,
  LOCAL_PREVIEW_POSTS,
  LOCAL_PREVIEW_STORIES,
} from '@/lib/preview-fixtures';
import { isStaffRole } from '@/lib/rbac';
import { supabase } from '@/lib/supabase';
import type {
  Channel,
  Comment,
  Friendship,
  MeetupRsvp,
  Message,
  PollVote,
  Post,
  PostLike,
  PresenceStatus,
  Profile,
  PublicProfile,
  Story,
} from '@/lib/types';

export type AppTabId =
  | 'public'
  | 'private'
  | 'channels'
  | 'people'
  | 'messages'
  | 'profile';

interface HydCircleAppProps {
  user: User;
  initialProfile: Profile;
  isLocalPreview?: boolean;
}

interface ToastItem {
  id: number;
  message: string;
  tone: 'success' | 'error' | 'info';
}

const NAV_TABS: readonly {
  id: AppTabId;
  label: string;
  icon: typeof Globe;
}[] = [
  { id: 'public', label: 'Public', icon: Globe },
  { id: 'private', label: 'Private', icon: Lock },
  { id: 'channels', label: 'Channels', icon: Hash },
  { id: 'people', label: 'People', icon: Users },
  { id: 'messages', label: 'Messages', icon: MessageCircle },
  { id: 'profile', label: 'Profile', icon: UserIcon },
] as const;

const DAY_ONE_STARTER_PROMPTS = [
  'Best Irani chai & Osmania biscuit spot? #chai-and-cafes',
  'Any AI/startup builders free for coffee this weekend? #hyd-builders',
  'Looking for a weekend gaming or badminton squad #hyd-gamers',
  'Top late-night dum biryani recommendation right now? #biryani-hunt',
] as const;

export default function HydCircleApp({
  user,
  initialProfile,
  isLocalPreview = false,
}: HydCircleAppProps) {
  const router = useRouter();

  const [profile, setProfile] = useState<Profile>(initialProfile);
  const [activeTab, setActiveTab] = useState<AppTabId>('public');
  const [feedSort, setFeedSort] = useState<'for_you' | 'latest'>('for_you');
  const [activeChannel, setActiveChannel] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const [channels, setChannels] = useState<Channel[]>(() =>
    DEFAULT_CHANNELS.map((c, idx) => ({
      id: `seed-${idx}`,
      slug: c.slug,
      name: c.name,
      topic: c.topic,
      description: c.description,
      created_by: null,
      created_at: '2026-01-01T00:00:00.000Z',
    }))
  );
  const [publicProfiles, setPublicProfiles] = useState<PublicProfile[]>(() =>
    isLocalPreview
      ? [initialProfile, ...LOCAL_PREVIEW_PEERS]
      : [initialProfile]
  );
  const [posts, setPosts] = useState<Post[]>(() =>
    isLocalPreview ? LOCAL_PREVIEW_POSTS : []
  );
  const [stories, setStories] = useState<Story[]>(() =>
    isLocalPreview ? LOCAL_PREVIEW_STORIES : []
  );
  const [postLikes, setPostLikes] = useState<PostLike[]>([]);
  const [pollVotes, setPollVotes] = useState<PollVote[]>([]);
  const [meetupRsvps, setMeetupRsvps] = useState<MeetupRsvp[]>([]);
  const [comments, setComments] = useState<Comment[]>([]);
  const [friendships, setFriendships] = useState<Friendship[]>(() =>
    isLocalPreview ? LOCAL_PREVIEW_FRIENDSHIPS : []
  );
  const [messages, setMessages] = useState<Message[]>(() =>
    isLocalPreview ? LOCAL_PREVIEW_MESSAGES : []
  );
  const [blockedIds, setBlockedIds] = useState<string[]>([]);

  const [selectedPopupUserId, setSelectedPopupUserId] = useState<string | null>(
    null
  );
  const [selectedDmPartnerId, setSelectedDmPartnerId] = useState<string | null>(
    null
  );
  const [composerPrefill, setComposerPrefill] = useState<{
    id: string;
    text: string;
  } | null>(null);
  const [deepLinkChecked, setDeepLinkChecked] = useState(false);

  const [loadingFeed, setLoadingFeed] = useState(!isLocalPreview);
  const [nowMs, setNowMs] = useState(() => 1798300000000);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const notify = useCallback(
    (message: string, tone: 'success' | 'error' | 'info' = 'info') => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3200);
    },
    []
  );

  // Guard: redirect incomplete profile to onboarding
  useEffect(() => {
    if (!isLocalPreview && !isProfileComplete(profile)) {
      router.replace('/signup?onboarding=1');
    }
  }, [isLocalPreview, profile, router]);

  useEffect(() => {
    const updateClock = () => setNowMs(Date.now());
    const timeout = window.setTimeout(updateClock, 0);
    const interval = window.setInterval(updateClock, 30000);
    return () => {
      window.clearTimeout(timeout);
      window.clearInterval(interval);
    };
  }, []);

  const fetchCommunityData = useCallback(async () => {
    if (isLocalPreview || profile.is_suspended) {
      setLoadingFeed(false);
      return;
    }

    setLoadingFeed(true);
    const nowIso = new Date().toISOString();
    const [
      meRes,
      channelsRes,
      profilesRes,
      postsRes,
      storiesRes,
      likesRes,
      votesRes,
      rsvpsRes,
      commentsRes,
      friendsRes,
      messagesRes,
      blocksRes,
    ] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
      supabase.from('channels').select('*').order('slug', { ascending: true }),
      supabase.from('public_profiles').select('*'),
      supabase
        .from('posts')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(120),
      supabase
        .from('stories')
        .select('*')
        .gt('expires_at', nowIso)
        .order('created_at', { ascending: true }),
      supabase.from('post_likes').select('*'),
      supabase.from('poll_votes').select('*'),
      supabase.from('meetup_rsvps').select('*'),
      supabase
        .from('comments')
        .select('*')
        .order('created_at', { ascending: true }),
      supabase
        .from('friendships')
        .select('*')
        .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`),
      supabase
        .from('messages')
        .select('*')
        .or(`sender_id.eq.${user.id},recipient_id.eq.${user.id}`)
        .order('created_at', { ascending: true }),
      supabase.from('blocks').select('*').eq('blocker_id', user.id),
    ]);

    if (meRes.data) setProfile(meRes.data as Profile);
    if (channelsRes.data && channelsRes.data.length > 0) {
      setChannels(channelsRes.data as Channel[]);
    }
    if (profilesRes.data) setPublicProfiles(profilesRes.data as PublicProfile[]);
    if (postsRes.data) setPosts(postsRes.data as Post[]);
    if (storiesRes.data) setStories(storiesRes.data as Story[]);
    if (likesRes.data) setPostLikes(likesRes.data as PostLike[]);
    if (votesRes.data) setPollVotes(votesRes.data as PollVote[]);
    if (rsvpsRes.data) setMeetupRsvps(rsvpsRes.data as MeetupRsvp[]);
    if (commentsRes.data) setComments(commentsRes.data as Comment[]);
    if (friendsRes.data) setFriendships(friendsRes.data as Friendship[]);
    if (messagesRes.data) setMessages(messagesRes.data as Message[]);
    if (blocksRes.data) {
      setBlockedIds(
        (blocksRes.data as { blocked_id: string }[]).map((b) => b.blocked_id)
      );
    }
    setLoadingFeed(false);
  }, [isLocalPreview, profile.is_suspended, user.id]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchCommunityData();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchCommunityData]);

  // Realtime subscriptions (including stories & friendships)
  useEffect(() => {
    if (isLocalPreview || profile.is_suspended) return;

    const channel = supabase
      .channel('hydcircle-v2-shell')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'posts' },
        () => void fetchCommunityData()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'stories' },
        () => void fetchCommunityData()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'comments' },
        () => void fetchCommunityData()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'post_likes' },
        () => void fetchCommunityData()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'poll_votes' },
        () => void fetchCommunityData()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'meetup_rsvps' },
        () => void fetchCommunityData()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'friendships' },
        () => void fetchCommunityData()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'messages' },
        () => void fetchCommunityData()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'profiles' },
        () => void fetchCommunityData()
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [fetchCommunityData, isLocalPreview, profile.is_suspended]);

  const blockedSet = useMemo(() => new Set(blockedIds), [blockedIds]);

  const profilesById = useMemo(() => {
    const map: Record<string, PublicProfile> = {
      [profile.id]: profile,
    };
    for (const p of publicProfiles) {
      map[p.id] = p;
    }
    map[profile.id] = profile;
    return map;
  }, [profile, publicProfiles]);

  const openUserPopupByUsername = useCallback(
    (username: string) => {
      const clean = username.trim().toLowerCase().replace(/^@+/, '');
      const match = Object.values(profilesById).find(
        (p) => p.username.toLowerCase() === clean && !blockedSet.has(p.id)
      );
      if (match) {
        setSelectedPopupUserId(match.id);
      } else {
        setSearchQuery(`@${clean}`);
        setActiveTab('public');
      }
    },
    [blockedSet, profilesById]
  );

  // Support `?u=<username>` profile deep-link & `?tab=people` navigation
  useEffect(() => {
    if (deepLinkChecked || loadingFeed) return;
    const params = new URLSearchParams(window.location.search);
    const uParam = params.get('u');
    const tabParam = params.get('tab');
    const timer = window.setTimeout(() => {
      setDeepLinkChecked(true);
      if (
        tabParam === 'public' ||
        tabParam === 'private' ||
        tabParam === 'channels' ||
        tabParam === 'people' ||
        tabParam === 'messages' ||
        tabParam === 'profile'
      ) {
        setActiveTab(tabParam);
      }
      if (uParam) {
        openUserPopupByUsername(uParam);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [deepLinkChecked, loadingFeed, openUserPopupByUsername]);

  function handleBrandRefresh() {
    setActiveTab('public');
    setActiveChannel(null);
    setSearchQuery('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    void fetchCommunityData();
    notify('Feed refreshed!', 'success');
  }

  async function handlePresenceChange(nextPresence: PresenceStatus) {
    setProfile((prev) => ({ ...prev, presence: nextPresence }));
    setPublicProfiles((prev) =>
      prev.map((p) => (p.id === user.id ? { ...p, presence: nextPresence } : p))
    );

    if (isLocalPreview) {
      notify(`Status set to ${nextPresence}.`, 'info');
      return;
    }

    const { error } = await supabase
      .from('profiles')
      .update({
        presence: nextPresence,
        last_seen_at: new Date().toISOString(),
      })
      .eq('id', user.id);

    if (error) {
      notify(error.message, 'error');
    } else {
      notify(`Status set to ${nextPresence}.`, 'info');
    }
  }

  function handleMessageUser(targetUserId: string) {
    setSelectedDmPartnerId(targetUserId);
    setActiveTab('messages');
  }

  const onlineCount = useMemo(() => {
    const onlineIds = new Set<string>();
    for (const p of Object.values(profilesById)) {
      if (!blockedSet.has(p.id) && !p.is_suspended && p.presence === 'online') {
        onlineIds.add(p.id);
      }
    }
    if (profile.presence === 'online' && !profile.is_suspended) {
      onlineIds.add(profile.id);
    } else {
      onlineIds.delete(profile.id);
    }
    return onlineIds.size;
  }, [
    blockedSet,
    profile.id,
    profile.is_suspended,
    profile.presence,
    profilesById,
  ]);

  const acceptedFriendIds = useMemo(() => {
    const ids = new Set<string>();
    for (const f of friendships) {
      if (f.status === 'accepted') {
        const other =
          f.requester_id === user.id ? f.addressee_id : f.requester_id;
        if (!blockedSet.has(other)) ids.add(other);
      }
    }
    return ids;
  }, [blockedSet, friendships, user.id]);

  const likesByPost = useMemo(() => {
    const map: Record<string, PostLike[]> = {};
    for (const l of postLikes) {
      if (!map[l.post_id]) map[l.post_id] = [];
      map[l.post_id].push(l);
    }
    return map;
  }, [postLikes]);

  const votesByPost = useMemo(() => {
    const map: Record<string, PollVote[]> = {};
    for (const v of pollVotes) {
      if (!map[v.post_id]) map[v.post_id] = [];
      map[v.post_id].push(v);
    }
    return map;
  }, [pollVotes]);

  const rsvpsByPost = useMemo(() => {
    const map: Record<string, MeetupRsvp[]> = {};
    for (const r of meetupRsvps) {
      if (!map[r.post_id]) map[r.post_id] = [];
      map[r.post_id].push(r);
    }
    return map;
  }, [meetupRsvps]);

  const commentsByPost = useMemo(() => {
    const map: Record<string, Comment[]> = {};
    for (const c of comments) {
      if (blockedSet.has(c.author_id)) continue;
      if (!map[c.post_id]) map[c.post_id] = [];
      map[c.post_id].push(c);
    }
    return map;
  }, [blockedSet, comments]);

  const visiblePublicPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = posts.filter((p) => {
      if (p.visibility !== 'public') return false;
      if (blockedSet.has(p.author_id)) return false;
      if (activeChannel && !p.hashtags.includes(activeChannel)) return false;
      if (q) {
        const authorHandle =
          profilesById[p.author_id]?.username?.toLowerCase() ?? '';
        const inText = p.content.toLowerCase().includes(q);
        const inTags = p.hashtags.some((t) => t.includes(q));
        const inHandle = authorHandle.includes(q.replace(/^@/, ''));
        if (!inText && !inTags && !inHandle) return false;
      }
      return true;
    });

    if (feedSort === 'latest') {
      return [...filtered].sort((a, b) => {
        if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1;
        return Date.parse(b.created_at) - Date.parse(a.created_at);
      });
    }

    return [...filtered].sort((a, b) => {
      const scoreB = scorePostForYou(
        b,
        profile.interests,
        channels,
        (likesByPost[b.id] ?? []).length,
        (commentsByPost[b.id] ?? []).length,
        nowMs
      );
      const scoreA = scorePostForYou(
        a,
        profile.interests,
        channels,
        (likesByPost[a.id] ?? []).length,
        (commentsByPost[a.id] ?? []).length,
        nowMs
      );
      return scoreB - scoreA;
    });
  }, [
    activeChannel,
    blockedSet,
    channels,
    commentsByPost,
    feedSort,
    likesByPost,
    nowMs,
    posts,
    profile.interests,
    profilesById,
    searchQuery,
  ]);

  const visibleFriendsPosts = useMemo(() => {
    return posts
      .filter(
        (p) =>
          p.visibility === 'private' &&
          !blockedSet.has(p.author_id) &&
          (p.author_id === user.id || acceptedFriendIds.has(p.author_id))
      )
      .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  }, [acceptedFriendIds, blockedSet, posts, user.id]);

  // Guard: Suspended Account Screen
  if (profile.is_suspended) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg)] px-4 text-[var(--text)]">
        <div className="w-full max-w-md rounded-2xl border border-rose-500/35 bg-[var(--surface)] p-6 text-center shadow-sm space-y-4">
          <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/14 text-[var(--danger)]">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-extrabold">Account Suspended</h1>
          <p className="text-sm leading-relaxed text-[var(--text-muted)]">
            Your HydCircle account (@{profile.username}) is currently suspended
            by community moderators.
          </p>
          {profile.suspended_reason && (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-xs text-[var(--text)]">
              <strong>Reason:</strong> {profile.suspended_reason}
            </div>
          )}
          <button
            type="button"
            onClick={() => void supabase.auth.signOut()}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 text-sm font-bold text-[var(--accent-contrast)] cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            <span>Log Out</span>
          </button>
        </div>
      </div>
    );
  }

  const popupTargetUser =
    selectedPopupUserId && !blockedSet.has(selectedPopupUserId)
      ? profilesById[selectedPopupUserId] ?? null
      : null;

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] flex flex-col">
      {/* Clean Top Bar — Single-header shell with iPhone/Android safe-area clearance */}
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-md safe-pt safe-px">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-1.5 sm:gap-3 px-3 sm:px-4 py-2.5">
          {/* Left: Orbiting HC BrandMark + Live Radar Online Counter */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <BrandMark size="sm" onClick={handleBrandRefresh} />

            <span
              data-testid="live-online-pill"
              className="inline-flex shrink-0 whitespace-nowrap items-center gap-1 sm:gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/12 px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs font-bold text-[var(--success)]"
            >
              <span className="relative flex h-2 w-2">
                <span className="animate-hc-radar absolute inline-flex h-full w-full rounded-full bg-emerald-400" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              </span>
              <span>
                {onlineCount}
                <span className="hidden min-[380px]:inline"> online</span>
              </span>
            </span>
          </div>

          {/* Center Desktop Navigation Tabs */}
          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex shrink-0 items-center gap-1 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-1"
          >
            {NAV_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-2.5 text-xs font-bold transition cursor-pointer ${
                    active
                      ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right: Theme Toggle + Optional Staff /admin Link + Avatar Profile Shortcut */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <ThemeToggle showPalettes denseHeader />

            {isStaffRole(profile.role) && (
              <Link
                href="/admin"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-amber-500/35 bg-amber-500/12 px-2.5 sm:px-3 text-xs font-bold text-[var(--warning)] hover:opacity-90"
              >
                <Shield className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Admin</span>
              </Link>
            )}

            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              aria-label={`Open @${profile.username} profile`}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-2 text-xs font-bold text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
            >
              <UserAvatar
                avatarUrl={profile.avatar_url}
                avatarIcon={profile.avatar_icon}
                username={profile.username}
                size="xs"
              />
              <span className="hidden xl:inline max-w-[104px] truncate">
                @{profile.username}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="mx-auto w-full max-w-2xl flex-1 px-3 sm:px-4 pt-4 pb-24 lg:pb-12 space-y-4">
        {activeTab === 'public' && (
          <>
            {/* 24h Public Stories Bar (Instagram-style tray + full-screen camera) */}
            <MomentsBar
              stories={stories}
              visibility="public"
              currentUserId={profile.id}
              currentUsername={profile.username}
              currentUserAvatarUrl={profile.avatar_url}
              currentUserAvatarIcon={profile.avatar_icon}
              currentUserRole={profile.role}
              profilesById={profilesById}
              blockedIds={blockedSet}
              nowMs={nowMs}
              isLocalPreview={isLocalPreview}
              onStoryCreated={(created) =>
                setStories((prev) => [...prev, created])
              }
              onStoryDeleted={(storyId) =>
                setStories((prev) => prev.filter((s) => s.id !== storyId))
              }
              onOpenUserPopup={(uid) => setSelectedPopupUserId(uid)}
              onNotify={notify}
            />

            {/* Rich-Media Inline Public Composer */}
            <Composer
              userId={profile.id}
              username={profile.username}
              avatarUrl={profile.avatar_url}
              avatarIcon={profile.avatar_icon}
              visibility="public"
              channels={channels}
              activeChannelFilter={activeChannel}
              externalPrefill={composerPrefill}
              isLocalPreview={isLocalPreview}
              onPostCreated={(created) =>
                setPosts((prev) => [created, ...prev])
              }
              onNotify={notify}
            />

            {/* Feed Controls: For You / Latest + Search + #channel chips */}
            <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 space-y-3">
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="grid w-full grid-cols-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-1 sm:inline-flex sm:w-auto sm:shrink-0">
                  <button
                    type="button"
                    onClick={() => setFeedSort('for_you')}
                    className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-bold transition cursor-pointer ${
                      feedSort === 'for_you'
                        ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>For You</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFeedSort('latest')}
                    className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-bold transition cursor-pointer ${
                      feedSort === 'latest'
                        ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    <Flame className="h-3.5 w-3.5" />
                    <span>Latest</span>
                  </button>
                </div>

                <div className="relative w-full sm:flex-1 sm:max-w-xs">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--text-muted)]" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search posts, #tags, @people"
                    className="min-h-[40px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] pl-8 pr-3 text-base sm:text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
                  />
                </div>
              </div>

              {/* Horizontal #channel filter chips */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 pr-1">
                <button
                  type="button"
                  onClick={() => setActiveChannel(null)}
                  className={`min-h-[32px] shrink-0 rounded-full border px-3 text-xs font-bold transition cursor-pointer ${
                    activeChannel === null
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                      : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-muted)] hover:text-[var(--text)]'
                  }`}
                >
                  All
                </button>
                {channels.map((ch) => {
                  const active = activeChannel === ch.slug;
                  return (
                    <button
                      key={ch.slug}
                      type="button"
                      onClick={() =>
                        setActiveChannel(active ? null : ch.slug)
                      }
                      className={`min-h-[32px] shrink-0 rounded-full border px-3 text-xs font-bold transition cursor-pointer ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                          : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-muted)] hover:text-[var(--text)]'
                      }`}
                    >
                      #{ch.slug}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Public Feed Stream */}
            {loadingFeed ? (
              <FeedSkeleton count={3} />
            ) : visiblePublicPosts.length === 0 ? (
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8 text-center space-y-4">
                <div className="space-y-1.5">
                  <p className="text-base font-extrabold text-[var(--text)]">
                    {activeChannel
                      ? `No posts in #${activeChannel} yet`
                      : 'Welcome to Day One on HydCircle!'}
                  </p>
                  <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                    {activeChannel || searchQuery
                      ? 'No matching posts yet — tap a starter prompt below or clear your filter.'
                      : 'Tap any Hyderabad starter prompt below to prefill your post and kick off the conversation:'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2">
                  {DAY_ONE_STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() =>
                        setComposerPrefill({
                          id: crypto.randomUUID(),
                          text: prompt,
                        })
                      }
                      className="min-h-[38px] rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-2 text-left text-xs font-semibold text-[var(--text)] transition hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>

                {(activeChannel || searchQuery) && (
                  <div>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveChannel(null);
                        setSearchQuery('');
                      }}
                      className="inline-flex min-h-[38px] items-center rounded-xl bg-[var(--accent-soft)] px-3.5 text-xs font-bold text-[var(--accent-text)] cursor-pointer"
                    >
                      Clear filters
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {visiblePublicPosts.map((post) => (
                  <PostCard
                    key={post.id}
                    post={post}
                    author={profilesById[post.author_id]}
                    currentUserId={profile.id}
                    currentUsername={profile.username}
                    currentUserRole={profile.role}
                    profilesById={profilesById}
                    likes={likesByPost[post.id] ?? []}
                    pollVotes={votesByPost[post.id] ?? []}
                    meetupRsvps={rsvpsByPost[post.id] ?? []}
                    comments={commentsByPost[post.id] ?? []}
                    nowMs={nowMs}
                    isLocalPreview={isLocalPreview}
                    onSelectHashtag={(slug) => {
                      setActiveTab('public');
                      setActiveChannel(slug);
                    }}
                    onSelectMention={(handle) =>
                      openUserPopupByUsername(handle)
                    }
                    onPostUpdated={(updated) =>
                      setPosts((prev) =>
                        prev.map((p) => (p.id === updated.id ? updated : p))
                      )
                    }
                    onPostDeleted={(postId) =>
                      setPosts((prev) => prev.filter((p) => p.id !== postId))
                    }
                    onLikeToggled={(postId, liked) => {
                      setPostLikes((prev) =>
                        liked
                          ? [
                              ...prev.filter(
                                (l) =>
                                  !(
                                    l.post_id === postId &&
                                    l.user_id === profile.id
                                  )
                              ),
                              {
                                post_id: postId,
                                user_id: profile.id,
                                created_at: new Date().toISOString(),
                              },
                            ]
                          : prev.filter(
                              (l) =>
                                !(
                                  l.post_id === postId &&
                                  l.user_id === profile.id
                                )
                            )
                      );
                    }}
                    onPollVoted={(postId, optionIndex) => {
                      setPollVotes((prev) => [
                        ...prev.filter(
                          (v) =>
                            !(
                              v.post_id === postId && v.user_id === profile.id
                            )
                        ),
                        {
                          post_id: postId,
                          user_id: profile.id,
                          option_index: optionIndex,
                          created_at: new Date().toISOString(),
                        },
                      ]);
                    }}
                    onMeetupRsvped={(postId, status) => {
                      setMeetupRsvps((prev) => {
                        const rest = prev.filter(
                          (r) =>
                            !(
                              r.post_id === postId && r.user_id === profile.id
                            )
                        );
                        if (!status) return rest;
                        return [
                          ...rest,
                          {
                            post_id: postId,
                            user_id: profile.id,
                            status,
                            created_at: new Date().toISOString(),
                          },
                        ];
                      });
                    }}
                    onCommentAdded={(comment) =>
                      setComments((prev) => [...prev, comment])
                    }
                    onCommentUpdated={(comment) =>
                      setComments((prev) =>
                        prev.map((c) => (c.id === comment.id ? comment : c))
                      )
                    }
                    onCommentDeleted={(commentId) =>
                      setComments((prev) =>
                        prev.filter((c) => c.id !== commentId)
                      )
                    }
                    onUserBlocked={(blockedUserId, blockedUsername) => {
                      setBlockedIds((prev) =>
                        prev.includes(blockedUserId)
                          ? prev
                          : [...prev, blockedUserId]
                      );
                      notify(`Blocked @${blockedUsername}.`, 'info');
                    }}
                    onNotify={notify}
                  />
                ))}
              </div>
            )}
          </>
        )}

        {activeTab === 'private' && (
          <>
            {/* 24h Friends-Only Private Stories Bar */}
            <MomentsBar
              stories={stories}
              visibility="private"
              acceptedFriendIds={acceptedFriendIds}
              currentUserId={profile.id}
              currentUsername={profile.username}
              currentUserAvatarUrl={profile.avatar_url}
              currentUserAvatarIcon={profile.avatar_icon}
              currentUserRole={profile.role}
              profilesById={profilesById}
              blockedIds={blockedSet}
              nowMs={nowMs}
              isLocalPreview={isLocalPreview}
              onStoryCreated={(created) =>
                setStories((prev) => [...prev, created])
              }
              onStoryDeleted={(storyId) =>
                setStories((prev) => prev.filter((s) => s.id !== storyId))
              }
              onOpenUserPopup={(uid) => setSelectedPopupUserId(uid)}
              onNotify={notify}
            />

            {/* Private Feed opens directly into Rich-Media Composer (strictly NO friends list at top) */}
            <Composer
              userId={profile.id}
              username={profile.username}
              avatarUrl={profile.avatar_url}
              avatarIcon={profile.avatar_icon}
              visibility="private"
              channels={channels}
              isLocalPreview={isLocalPreview}
              onPostCreated={(created) =>
                setPosts((prev) => [created, ...prev])
              }
              onNotify={notify}
            />

            <div className="flex items-center justify-between px-1">
              <h2 className="text-sm font-bold text-[var(--text)]">
                Friends Feed
              </h2>
              <span className="text-xs text-[var(--text-muted)]">
                Visible only to you and your Friends
              </span>
            </div>

            {visibleFriendsPosts.length === 0 ? (
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center space-y-2.5">
                <p className="text-base font-bold">
                  Quiet in your Friends circle
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  Share a private photo, poll, or weekend plan above—only your
                  Friends can see posts here.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('people')}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--accent-soft)] px-4 text-xs font-bold text-[var(--accent-text)] cursor-pointer"
                >
                  <Users className="h-3.5 w-3.5" />
                  <span>Discover People</span>
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {visibleFriendsPosts.map((post) => (
                  <PostCard
                    key={post.id}
                    post={post}
                    author={profilesById[post.author_id]}
                    currentUserId={profile.id}
                    currentUsername={profile.username}
                    currentUserRole={profile.role}
                    profilesById={profilesById}
                    likes={likesByPost[post.id] ?? []}
                    pollVotes={votesByPost[post.id] ?? []}
                    meetupRsvps={rsvpsByPost[post.id] ?? []}
                    comments={commentsByPost[post.id] ?? []}
                    nowMs={nowMs}
                    isLocalPreview={isLocalPreview}
                    onSelectHashtag={(slug) => {
                      setActiveTab('public');
                      setActiveChannel(slug);
                    }}
                    onSelectMention={(handle) =>
                      openUserPopupByUsername(handle)
                    }
                    onPostUpdated={(updated) =>
                      setPosts((prev) =>
                        prev.map((p) => (p.id === updated.id ? updated : p))
                      )
                    }
                    onPostDeleted={(postId) =>
                      setPosts((prev) => prev.filter((p) => p.id !== postId))
                    }
                    onLikeToggled={(postId, liked) => {
                      setPostLikes((prev) =>
                        liked
                          ? [
                              ...prev,
                              {
                                post_id: postId,
                                user_id: profile.id,
                                created_at: new Date().toISOString(),
                              },
                            ]
                          : prev.filter(
                              (l) =>
                                !(
                                  l.post_id === postId &&
                                  l.user_id === profile.id
                                )
                            )
                      );
                    }}
                    onPollVoted={(postId, optionIndex) => {
                      setPollVotes((prev) => [
                        ...prev.filter(
                          (v) =>
                            !(
                              v.post_id === postId && v.user_id === profile.id
                            )
                        ),
                        {
                          post_id: postId,
                          user_id: profile.id,
                          option_index: optionIndex,
                          created_at: new Date().toISOString(),
                        },
                      ]);
                    }}
                    onMeetupRsvped={(postId, status) => {
                      setMeetupRsvps((prev) => {
                        const rest = prev.filter(
                          (r) =>
                            !(
                              r.post_id === postId && r.user_id === profile.id
                            )
                        );
                        if (!status) return rest;
                        return [
                          ...rest,
                          {
                            post_id: postId,
                            user_id: profile.id,
                            status,
                            created_at: new Date().toISOString(),
                          },
                        ];
                      });
                    }}
                    onCommentAdded={(comment) =>
                      setComments((prev) => [...prev, comment])
                    }
                    onCommentUpdated={(comment) =>
                      setComments((prev) =>
                        prev.map((c) => (c.id === comment.id ? comment : c))
                      )
                    }
                    onCommentDeleted={(commentId) =>
                      setComments((prev) =>
                        prev.filter((c) => c.id !== commentId)
                      )
                    }
                    onUserBlocked={(blockedUserId, blockedUsername) => {
                      setBlockedIds((prev) =>
                        prev.includes(blockedUserId)
                          ? prev
                          : [...prev, blockedUserId]
                      );
                      notify(`Blocked @${blockedUsername}.`, 'info');
                    }}
                    onNotify={notify}
                  />
                ))}
              </div>
            )}
          </>
        )}

        {activeTab === 'channels' && (
          <ChannelsView
            channels={channels}
            posts={posts}
            currentUserId={profile.id}
            blockedIds={blockedSet}
            isLocalPreview={isLocalPreview}
            onSelectChannel={(slug) => {
              setActiveChannel(slug);
              setActiveTab('public');
            }}
            onChannelCreated={(created) =>
              setChannels((prev) => [...prev, created])
            }
            onNotify={notify}
          />
        )}

        {activeTab === 'people' && (
          <PeopleView
            currentUserId={profile.id}
            currentPresence={profile.presence}
            currentStatusText={profile.status_text}
            profilesById={profilesById}
            friendships={friendships}
            blockedIds={blockedIds}
            isLocalPreview={isLocalPreview}
            onPresenceChange={(next) => void handlePresenceChange(next)}
            onStatusTextSaved={(nextText) =>
              setProfile((prev) => ({ ...prev, status_text: nextText }))
            }
            onFriendshipAdded={(created) =>
              setFriendships((prev) => [...prev, created])
            }
            onFriendshipUpdated={(updated) =>
              setFriendships((prev) =>
                prev.map((f) => (f.id === updated.id ? updated : f))
              )
            }
            onFriendshipRemoved={(id) =>
              setFriendships((prev) => prev.filter((f) => f.id !== id))
            }
            onUserUnblocked={(uid) =>
              setBlockedIds((prev) => prev.filter((item) => item !== uid))
            }
            onOpenUserPopup={(uid) => setSelectedPopupUserId(uid)}
            onMessageUser={handleMessageUser}
            onNotify={notify}
          />
        )}

        {activeTab === 'messages' && (
          <MessagesView
            currentUserId={profile.id}
            currentUsername={profile.username}
            profilesById={profilesById}
            messages={messages}
            friendships={friendships}
            blockedIds={blockedIds}
            initialPartnerId={selectedDmPartnerId}
            nowMs={nowMs}
            isLocalPreview={isLocalPreview}
            onMessageSent={(msg) => setMessages((prev) => [...prev, msg])}
            onMessagesUpdated={(updatedList) => {
              const map = new Map(updatedList.map((u) => [u.id, u]));
              setMessages((prev) => prev.map((m) => map.get(m.id) ?? m));
            }}
            onMessagesRemovedForPartner={(partnerId) =>
              setMessages((prev) =>
                prev.filter(
                  (m) =>
                    m.sender_id !== partnerId && m.recipient_id !== partnerId
                )
              )
            }
            onUserBlocked={(blockedUserId, blockedUsername) => {
              setBlockedIds((prev) =>
                prev.includes(blockedUserId) ? prev : [...prev, blockedUserId]
              );
              notify(`Blocked @${blockedUsername}.`, 'info');
            }}
            onOpenUserPopup={(uid) => setSelectedPopupUserId(uid)}
            onFindFriends={() => setActiveTab('people')}
            onNotify={notify}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileView
            profile={profile}
            posts={posts}
            nowMs={nowMs}
            isLocalPreview={isLocalPreview}
            onProfileUpdated={(updatedProfile) => {
              setProfile(updatedProfile);
              setPublicProfiles((prev) =>
                prev.map((p) =>
                  p.id === updatedProfile.id ? updatedProfile : p
                )
              );
            }}
            onPresenceChange={(next) => void handlePresenceChange(next)}
            onPostUpdated={(updated) =>
              setPosts((prev) =>
                prev.map((p) => (p.id === updated.id ? updated : p))
              )
            }
            onPostDeleted={(postId) =>
              setPosts((prev) => prev.filter((p) => p.id !== postId))
            }
            onNotify={notify}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation (< lg) with iOS & Android safe-area-inset-bottom */}
      <nav
        aria-label="Mobile bottom navigation"
        className="lg:hidden fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-md safe-pb safe-px"
      >
        <div className="grid grid-cols-6 gap-0.5 px-1.5 pt-1.5">
          {NAV_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex min-h-[50px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[10px] font-bold transition cursor-pointer ${
                  active
                    ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span className="truncate max-w-full">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Global `@username` Quick-Action Popup & Profile Sheet */}
      {popupTargetUser && (
        <UserPopups
          key={popupTargetUser.id}
          targetUser={popupTargetUser}
          currentUserId={profile.id}
          posts={posts}
          friendships={friendships}
          nowMs={nowMs}
          isLocalPreview={isLocalPreview}
          onClose={() => setSelectedPopupUserId(null)}
          onFriendshipAdded={(created) =>
            setFriendships((prev) => [...prev, created])
          }
          onFriendshipUpdated={(updated) =>
            setFriendships((prev) =>
              prev.map((f) => (f.id === updated.id ? updated : f))
            )
          }
          onMessageUser={handleMessageUser}
          onUserBlocked={(blockedUserId, blockedUsername) => {
            setBlockedIds((prev) =>
              prev.includes(blockedUserId) ? prev : [...prev, blockedUserId]
            );
            notify(`Blocked @${blockedUsername}.`, 'info');
          }}
          onOpenOwnProfileTab={() => setActiveTab('profile')}
          onNotify={notify}
        />
      )}

      {/* In-Page Toast Notifications */}
      {toasts.length > 0 && (
        <div className="pointer-events-none fixed bottom-20 lg:bottom-5 right-4 z-50 flex flex-col gap-2">
          {toasts.map((t) => (
            <div
              key={t.id}
              role="status"
              className={`pointer-events-auto flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-bold shadow-lg ${
                t.tone === 'error'
                  ? 'border-rose-500/40 bg-[var(--surface)] text-[var(--danger)]'
                  : t.tone === 'success'
                    ? 'border-emerald-500/40 bg-[var(--surface)] text-[var(--success)]'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)]'
              }`}
            >
              <span>{t.message}</span>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() =>
                  setToasts((prev) => prev.filter((item) => item.id !== t.id))
                }
                className="text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
