'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { User } from '@supabase/supabase-js';
import {
  BarChart3,
  Bell,
  Briefcase,
  CalendarHeart,
  CircleDashed,
  Flame,
  Gamepad2,
  Hash,
  Home,
  Image as ImageIcon,
  Infinity as InfinityIcon,
  LogOut,
  MessageCircle,
  MapPin,
  ChevronDown,
  Mic,
  Plus,
  Search,
  Shield,
  ShieldAlert,
  Sparkles,
  Users,
  Utensils,
  X,
} from 'lucide-react';
import BrandMark from '@/components/BrandMark';
import CitySwitcherModal from '@/components/CitySwitcherModal';
import { inCity, inFeed, joinedCities } from '@/lib/cities';
import { useCityDirectory } from '@/lib/use-city-directory';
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
import { DEFAULT_CHANNELS, DEFAULT_CITY } from '@/lib/constants';
import { isProfileComplete } from '@/lib/auth-providers';
import type { AppTabId } from '@/lib/app-history-core';
import { mergeMessages, upsertMessage } from '@/lib/message-sync';
import { scorePostForYou } from '@/lib/feed-utils';
import { canViewAuthorContent, deriveFollowSets } from '@/lib/follows';
import {
  LOCAL_PREVIEW_FOLLOWS,
  LOCAL_PREVIEW_MESSAGES,
  LOCAL_PREVIEW_PEERS,
  LOCAL_PREVIEW_POSTS,
  LOCAL_PREVIEW_STORIES,
} from '@/lib/preview-fixtures';
import { isStaffRole } from '@/lib/rbac';
import { supabase } from '@/lib/supabase';
import {
  AppHistoryProvider,
  useAppBackLayer,
  useAppHistoryController,
} from '@/lib/use-app-history';
import { useMessageRealtimeSync } from '@/lib/use-message-sync';
import { useLocalIds } from '@/lib/use-local-ids';
import type {
  Channel,
  City,
  Comment,
  Follow,
  MeetupRsvp,
  Message,
  PollVote,
  Post,
  PostAudience,
  PostLike,
  PresenceStatus,
  Profile,
  PublicProfile,
  Story,
} from '@/lib/types';

export type { AppTabId };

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

const DAY_ONE_STARTER_PROMPTS = [
  'Best Irani chai & Osmania biscuit spot? #chai-and-cafes',
  'Any AI/startup builders free for coffee this weekend? #hyd-builders',
  'Looking for a weekend gaming or badminton squad #hyd-gamers',
  'Top late-night dum biryani recommendation right now? #biryani-hunt',
] as const;

const CREATE_SHEET_ACTIONS = [
  { id: 'post', label: 'New Post', icon: ImageIcon, prefill: '' },
  { id: 'story', label: '24h Story', icon: CircleDashed, prefill: '' },
  {
    id: 'poll',
    label: 'Poll',
    icon: BarChart3,
    prefill: 'Quick poll for Hyderabad: ',
  },
  {
    id: 'meetup',
    label: 'Meetup RSVP',
    icon: CalendarHeart,
    prefill: 'Who is down for a meetup this weekend? #meetups ',
  },
  {
    id: 'referral',
    label: 'Job Referral',
    icon: Briefcase,
    prefill: 'Hiring / referring in Hyderabad — #tech-jobs ',
  },
  {
    id: 'lfg',
    label: 'Gaming Squad (LFG)',
    icon: Gamepad2,
    prefill: 'Looking for a squad tonight — #hyd-gamers ',
  },
  {
    id: 'food',
    label: 'Food Rating',
    icon: Utensils,
    prefill: 'Tried a new spot today — #biryani-hunt ',
  },
  { id: 'voice', label: 'Voice Note', icon: Mic, prefill: '' },
] as const;

export default function HydCircleApp({
  user,
  initialProfile,
  isLocalPreview = false,
}: HydCircleAppProps) {
  const router = useRouter();

  const [profile, setProfile] = useState<Profile>(initialProfile);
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
  const {
    controller: appHistory,
    activeTab,
    navigateTab,
  } = useAppHistoryController({ onHomeBackToast: notify });
  const [feedSort, setFeedSort] = useState<'for_you' | 'latest'>('for_you');
  const [citySheetOpen, setCitySheetOpen] = useState(false);
  const [pendingCity, setPendingCity] = useState<string | null>(null);
  const switchingCity = useRef(false);
  const feedRequest = useRef(0);
  const storedCity = profile.active_city ?? DEFAULT_CITY;
  const activeCity = pendingCity ?? storedCity;
  const directory = useCityDirectory(isLocalPreview);
  const city = directory.cities.find(item => item.slug === activeCity);
  const cityName = city?.name ?? (activeCity === DEFAULT_CITY ? 'Hyderabad' : activeCity);
  const [channelFilter, setChannelFilter] = useState<{ city: string; slug: string } | null>(null);
  const activeChannel = channelFilter?.city === activeCity ? channelFilter.slug : null;
  function setActiveChannel(slug: string | null) {
    setChannelFilter(slug ? { city: activeCity, slug } : null);
  }
  const [searchQuery, setSearchQuery] = useState('');

  const [createSheetOpen, setCreateSheetOpen] = useState(false);
  const [createVisibility, setCreateVisibility] =
    useState<PostAudience>('public');
  const [storyCreatorRequest, setStoryCreatorRequest] = useState<{
    id: string;
    audience: PostAudience;
  } | null>(null);
  const [composerModalOpen, setComposerModalOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const [channels, setChannels] = useState<Channel[]>(() =>
    (isLocalPreview ? DEFAULT_CHANNELS : []).map((c, idx) => ({
      city_slug: DEFAULT_CITY,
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
  const [follows, setFollows] = useState<Follow[]>(() =>
    isLocalPreview ? LOCAL_PREVIEW_FOLLOWS : []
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

  useMessageRealtimeSync({
    userId: user.id,
    enabled: !isLocalPreview && !profile.is_suspended,
    pollingActive: activeTab === 'messages',
    setMessages,
  });

  useAppBackLayer({
    kind: 'create-sheet',
    active: createSheetOpen,
    onClose: () => setCreateSheetOpen(false),
    controller: appHistory,
  });
  useAppBackLayer({
    kind: 'composer',
    active: composerModalOpen,
    onClose: () => setComposerModalOpen(false),
    controller: appHistory,
  });
  useAppBackLayer({
    kind: 'notifications',
    active: notificationsOpen,
    onClose: () => setNotificationsOpen(false),
    controller: appHistory,
  });
  useAppBackLayer({
    kind: 'channel-filter',
    active: Boolean(activeChannel),
    onClose: () => setActiveChannel(null),
    controller: appHistory,
  });

  useEffect(() => {
    if (!createSheetOpen && !composerModalOpen && !notificationsOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCreateSheetOpen(false);
        setComposerModalOpen(false);
        setNotificationsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [createSheetOpen, composerModalOpen, notificationsOpen]);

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

    if (switchingCity.current) return;
    const generation = ++feedRequest.current;
    setLoadingFeed(true);
    const nowIso = new Date().toISOString();
    const [
      meRes,
      channelsRes,
      profilesRes,
      publicPostsRes,
      privatePostsRes,
      ownPostsRes,
      storiesRes,
      likesRes,
      votesRes,
      rsvpsRes,
      commentsRes,
      followsRes,
      messagesRes,
      blocksRes,
    ] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
      supabase.from('channels').select('*').eq('city_slug', storedCity).order('slug', { ascending: true }),
      supabase.from('public_profiles').select('*'),
      supabase
        .from('posts')
        .select('*').eq('visibility', 'public').eq('city_slug', storedCity)
        .order('created_at', { ascending: false })
        .limit(120),
      supabase.from('posts').select('*').eq('visibility', 'private').order('created_at', { ascending: false }).limit(120),
      supabase.from('posts').select('*').eq('author_id', user.id).order('created_at', { ascending: false }).limit(120),
      supabase
        .from('stories')
        .select('*')
        .or(`visibility.eq.private,and(visibility.eq.public,city_slug.eq.${storedCity})`)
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
        .from('follows')
        .select('*')
        .or(`follower_id.eq.${user.id},following_id.eq.${user.id}`),
      supabase
        .from('messages')
        .select('*')
        .or(`sender_id.eq.${user.id},recipient_id.eq.${user.id}`)
        .order('created_at', { ascending: true }),
      supabase.from('blocks').select('*').eq('blocker_id', user.id),
    ]);

    if (generation !== feedRequest.current) return;
    if (meRes.data) {
      if (meRes.data.active_city !== storedCity) setChannelFilter(null);
      setProfile(meRes.data as Profile);
    }
    if (channelsRes.data) {
      setChannels(channelsRes.data as Channel[]);
    }
    if (profilesRes.data) setPublicProfiles(profilesRes.data as PublicProfile[]);
    const feedPosts: Post[] = [
      ...(publicPostsRes.data ?? []),
      ...(privatePostsRes.data ?? []),
      ...(ownPostsRes.data ?? []),
    ];
    setPosts([...new Map(feedPosts.map(post => [post.id, post])).values()]);
    if (storiesRes.data) setStories(storiesRes.data as Story[]);
    if (likesRes.data) setPostLikes(likesRes.data as PostLike[]);
    if (votesRes.data) setPollVotes(votesRes.data as PollVote[]);
    if (rsvpsRes.data) setMeetupRsvps(rsvpsRes.data as MeetupRsvp[]);
    if (commentsRes.data) setComments(commentsRes.data as Comment[]);
    if (followsRes.data) setFollows(followsRes.data as Follow[]);
    if (messagesRes.data) {
      setMessages((prev) => mergeMessages(prev, messagesRes.data as Message[]));
    }
    if (blocksRes.data) {
      setBlockedIds(
        (blocksRes.data as { blocked_id: string }[]).map((b) => b.blocked_id)
      );
    }
    setLoadingFeed(false);
  }, [isLocalPreview, profile.is_suspended, storedCity, user.id]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchCommunityData();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchCommunityData]);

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
        { event: '*', schema: 'public', table: 'follows' },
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
        navigateTab('public');
      }
    },
    [blockedSet, navigateTab, profilesById]
  );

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
        navigateTab(tabParam);
      }
      if (uParam) {
        openUserPopupByUsername(uParam);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [deepLinkChecked, loadingFeed, navigateTab, openUserPopupByUsername]);

  async function switchCity(next: City) {
    if (!next.is_live || switchingCity.current) return;
    setCitySheetOpen(false);
    if (next.slug === storedCity) return;
    switchingCity.current = true;
    feedRequest.current++;
    setPendingCity(next.slug);
    setActiveChannel(null);
    setSearchQuery('');
    setComposerPrefill(null);
    setStoryCreatorRequest(null);
    try {
      if (isLocalPreview) {
        setProfile(prev => ({
          ...prev,
          active_city: next.slug,
          joined_cities: [...new Set([...joinedCities(prev), next.slug])],
        }));
      } else {
        const { data, error } = await supabase.rpc('switch_city', { target_city: next.slug }).single<Profile>();
        if (error || !data) throw new Error(error?.message ?? 'Could not switch city.');
        setProfile(data);
      }
      notify(`Switched to ${next.name}`, 'success');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not switch city.', 'error');
      void directory.refresh();
    } finally {
      switchingCity.current = false;
      setPendingCity(null);
      setLoadingFeed(false);
    }
  }

  function handleBrandRefresh() {
    navigateTab('public');
    setActiveChannel(null);
    setSearchQuery('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    void fetchCommunityData();
    notify('Feed refreshed!', 'success');
  }

  function openCreateSheet() {
    if (pendingCity) return;
    setCreateVisibility(activeTab === 'private' || !city?.is_live ? 'private' : 'public');
    setCreateSheetOpen(true);
  }

  function handleSelectCreateAction(
    action: (typeof CREATE_SHEET_ACTIONS)[number]
  ) {
    if (createVisibility !== 'private' && !city?.is_live) {
      notify('Choose a live city before sharing publicly.', 'info');
      return;
    }
    setCreateSheetOpen(false);
    if (action.id === 'story') {
      navigateTab(createVisibility === 'private' ? 'private' : 'public');
      setStoryCreatorRequest({
        id: crypto.randomUUID(),
        audience: createVisibility,
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (action.prefill) {
      setComposerPrefill({
        id: crypto.randomUUID(),
        text: action.prefill.replace('Hyderabad', cityName),
      });
    } else {
      setComposerPrefill(null);
    }
    setComposerModalOpen(true);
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
    navigateTab('messages');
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

  const { acceptedFollowingIds, incomingFollowRequests } = useMemo(
    () => deriveFollowSets(follows, user.id, blockedSet),
    [blockedSet, follows, user.id]
  );

  const handleFollowUpserted = useCallback(
    (row: Follow) => {
      setFollows((prev) => {
        const idx = prev.findIndex(
          (item) =>
            item.id === row.id ||
            (item.follower_id === row.follower_id &&
              item.following_id === row.following_id)
        );
        if (idx === -1) return [...prev, row];
        return prev.map((item, i) => (i === idx ? row : item));
      });
      if (row.status === 'accepted') {
        setMessages((prev) =>
          prev.map((m) =>
            m.sender_id === row.following_id &&
            m.recipient_id === row.follower_id &&
            m.is_request
              ? { ...m, is_request: false }
              : m
          )
        );
      }
    },
    []
  );

  const handleFollowRemoved = useCallback((followId: string) => {
    setFollows((prev) => prev.filter((f) => f.id !== followId));
  }, []);

  const handleUserBlockedWithPurge = useCallback(
    (blockedUserId: string, blockedUsername: string) => {
      setBlockedIds((prev) =>
        prev.includes(blockedUserId) ? prev : [...prev, blockedUserId]
      );
      setFollows((prev) =>
        prev.filter(
          (f) =>
            f.follower_id !== blockedUserId && f.following_id !== blockedUserId
        )
      );
      notify(`Blocked @${blockedUsername}.`, 'info');
    },
    [notify]
  );

  const [mutedPartners] = useLocalIds('muted_dms', user.id);
  const unreadMessageCount = useMemo(
    () =>
      messages.filter(
        (m) =>
          m.recipient_id === user.id &&
          !m.read_at &&
          !mutedPartners.has(m.sender_id) &&
          !blockedSet.has(m.sender_id)
      ).length,
    [blockedSet, messages, mutedPartners, user.id]
  );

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

  const cityChannels = useMemo(
    () => channels.filter(channel => inCity(channel, activeCity)), [channels, activeCity]
  );
  const visiblePublicPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = posts.filter((p) => {
      if (!inFeed(p, 'public', activeCity)) return false;
      if (
        !canViewAuthorContent({
          authorId: p.author_id,
          authorIsPrivate: profilesById[p.author_id]?.is_private,
          visibility: 'public',
          viewerId: user.id,
          acceptedFollowingIds,
          blockedSet,
        })
      ) {
        return false;
      }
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
        cityChannels,
        (likesByPost[b.id] ?? []).length,
        (commentsByPost[b.id] ?? []).length,
        nowMs
      );
      const scoreA = scorePostForYou(
        a,
        profile.interests,
        cityChannels,
        (likesByPost[a.id] ?? []).length,
        (commentsByPost[a.id] ?? []).length,
        nowMs
      );
      return scoreB - scoreA;
    });
  }, [
    acceptedFollowingIds,
    activeChannel,
    blockedSet,
    cityChannels,
    activeCity,
    commentsByPost,
    feedSort,
    likesByPost,
    nowMs,
    posts,
    profile.interests,
    profilesById,
    searchQuery,
    user.id,
  ]);

  const visibleFollowingPosts = useMemo(() => {
    return posts
      .filter(
        (p) =>
          p.visibility === 'private' &&
          canViewAuthorContent({
            authorId: p.author_id,
            visibility: 'private',
            viewerId: user.id,
            acceptedFollowingIds,
            blockedSet,
          })
      )
      .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  }, [acceptedFollowingIds, blockedSet, posts, user.id]);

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

  const isFeedTab = activeTab === 'public' || activeTab === 'private';

  return (
    <AppHistoryProvider controller={appHistory}>
      <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] flex flex-col">
      {/* Option G Top Header: For You | Friends underline tabs + Search & Bell */}
      <header
        className={`sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--bg)]/95 backdrop-blur-md safe-pt safe-px ${
          activeTab === 'messages' ? 'hidden md:block' : ''
        }`}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-1 px-2 py-2.5 sm:gap-2 sm:px-4">
          <div className="flex min-w-0 items-center gap-1 sm:gap-3">
            <button type="button" aria-label={`Switch city server: ${cityName}`} aria-haspopup="dialog"
              disabled={pendingCity !== null} onClick={() => { setCitySheetOpen(true); void directory.refresh(); }}
              className="flex min-h-10 shrink-0 items-center gap-1 rounded-full border border-zinc-700 bg-black px-2.5 text-xs font-bold text-white sm:px-3">
              <MapPin size={15} className="shrink-0 text-blue-400" /><span className="truncate">{cityName}</span><ChevronDown size={12} />
            </button>
            <div className="hidden xl:flex items-center gap-2 shrink-0">
              <BrandMark size="sm" showWordmark={false} onClick={handleBrandRefresh} />
              <span
                data-testid="live-online-pill"
                className="inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/12 px-2 py-0.5 text-[11px] font-bold text-[var(--success)]"
              >
                <span className="relative flex h-2 w-2">
                  <span className="animate-hc-radar absolute inline-flex h-full w-full rounded-full bg-emerald-400" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                </span>
                <span>{onlineCount} online</span>
              </span>
            </div>

            <div
              role="tablist"
              aria-label="Feed switcher"
              className="flex shrink-0 items-center gap-1 whitespace-nowrap min-[380px]:gap-2 sm:gap-3.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'public'}
                onClick={() => navigateTab('public')}
                className={`relative py-1.5 text-xs min-[380px]:text-sm sm:text-base font-extrabold tracking-tight transition cursor-pointer ${
                  activeTab === 'public'
                    ? 'text-[var(--text)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                For You
                {activeTab === 'public' && (
                  <span className="absolute inset-x-0 -bottom-0.5 h-0.5 rounded-full bg-[var(--text)]" />
                )}
              </button>

              <span className="h-3.5 w-px bg-[var(--border)]" aria-hidden />

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'private'}
                onClick={() => navigateTab('private')}
                className={`relative py-1.5 text-xs min-[380px]:text-sm sm:text-base font-extrabold tracking-tight transition cursor-pointer ${
                  activeTab === 'private'
                    ? 'text-[var(--text)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                Following
                {activeTab === 'private' && (
                  <span className="absolute inset-x-0 -bottom-0.5 h-0.5 rounded-full bg-[var(--text)]" />
                )}
              </button>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => navigateTab('channels')}
              aria-label="Search channels and people"
              className={`hidden min-[380px]:inline-flex h-10 w-10 items-center justify-center rounded-full transition cursor-pointer ${
                activeTab === 'channels' || activeTab === 'people'
                  ? 'bg-[var(--surface-2)] text-[var(--text)]'
                  : 'text-[var(--text)] hover:bg-[var(--surface-2)]'
              }`}
            >
              <Search className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={() => setNotificationsOpen((prev) => !prev)}
              aria-label="Notifications and requests"
              className="relative inline-flex h-10 w-10 items-center justify-center rounded-full text-[var(--text)] hover:bg-[var(--surface-2)] transition cursor-pointer"
            >
              <Bell className="h-5 w-5" />
              {incomingFollowRequests.length > 0 && (
                <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-rose-500" />
              )}
            </button>

            <button
              type="button"
              onClick={openCreateSheet}
              className="hidden lg:inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[var(--text)] px-3.5 text-xs font-extrabold text-[var(--bg)] hover:opacity-90 transition cursor-pointer"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              <span>Create</span>
            </button>

            <button
              type="button"
              onClick={() => navigateTab('messages')}
              aria-label="Messages"
              className={`hidden lg:inline-flex relative h-10 w-10 items-center justify-center rounded-full transition cursor-pointer ${
                activeTab === 'messages'
                  ? 'bg-[var(--surface-2)] text-[var(--text)]'
                  : 'text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]'
              }`}
            >
              <MessageCircle className="h-5 w-5" />
              {unreadMessageCount > 0 && (
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[var(--accent)]" />
              )}
            </button>

            <div className="hidden lg:block">
              <ThemeToggle showPalettes denseHeader />
            </div>

            {isStaffRole(profile.role) && (
              <Link
                href="/admin"
                className="hidden md:inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-500/12 px-2.5 text-xs font-bold text-[var(--warning)] hover:opacity-90"
              >
                <Shield className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Admin</span>
              </Link>
            )}

            <button
              type="button"
              onClick={() => navigateTab('profile')}
              aria-label={`Open @${profile.username} profile`}
              className="hidden lg:inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-2)] p-1 pr-2.5 text-xs font-bold text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
            >
              <UserAvatar
                avatarUrl={profile.avatar_url}
                avatarIcon={profile.avatar_icon}
                username={profile.username}
                size="xs"
              />
              <span className="max-w-[96px] truncate">@{profile.username}</span>
            </button>
          </div>
        </div>
      </header>

      {citySheetOpen && <CitySwitcherModal cities={directory.cities} error={directory.error}
        joined={joinedCities(profile)} active={activeCity} onClose={() => setCitySheetOpen(false)} onSwitch={switchCity} />}

      {/* Notifications Popover */}
      {notificationsOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Notifications"
          className="fixed inset-0 z-50 flex items-start justify-end bg-black/60 p-3 pt-16 sm:p-6"
          onClick={() => setNotificationsOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-[var(--text)]">
                Activity & Alerts
              </h2>
              <button
                type="button"
                onClick={() => setNotificationsOpen(false)}
                aria-label="Close notifications"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--surface-2)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5">
                <span className="text-[var(--text)]">
                  <strong>{onlineCount}</strong> people online in HydCircle
                </span>
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
              </div>

              <button
                type="button"
                onClick={() => {
                  setNotificationsOpen(false);
                  navigateTab('people');
                }}
                className="flex w-full items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5 text-left hover:border-[var(--accent)] cursor-pointer"
              >
                <span className="text-[var(--text)]">
                  Follow requests pending
                </span>
                <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 font-bold text-[var(--accent-text)]">
                  {incomingFollowRequests.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setNotificationsOpen(false);
                  navigateTab('messages');
                }}
                className="flex w-full items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5 text-left hover:border-[var(--accent)] cursor-pointer"
              >
                <span className="text-[var(--text)]">Unread messages</span>
                <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 font-bold text-[var(--accent-text)]">
                  {unreadMessageCount}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Container */}
      <main
        className={`mx-auto w-full flex-1 space-y-4 ${
          activeTab === 'messages'
            ? 'max-w-none px-0 pt-0 pb-20 md:max-w-2xl md:px-4 md:pt-3 md:pb-24 lg:pb-12'
            : 'max-w-2xl px-3 sm:px-4 pt-3 pb-24 lg:pb-12'
        }`}
      >
        {isFeedTab && (activeTab === 'private' || city?.is_live) && (
          <MomentsBar
            stories={stories}
            key={`${activeCity}:${activeTab}`}
            activeCity={activeCity}
            acceptedFollowingIds={acceptedFollowingIds}
            visibility={activeTab === 'private' ? 'private' : 'public'}
            openCreatorRequest={storyCreatorRequest}
            onOpenCreatorRequestHandled={() => setStoryCreatorRequest(null)}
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
        )}
        {['public', 'channels', 'people'].includes(activeTab) && !city?.is_live && (
          <p className="rounded-2xl border border-zinc-800 bg-black p-4 text-sm text-zinc-300">
            {directory.error || (city ? `${cityName} is coming soon. Choose a live city above.` : 'Loading city servers…')}
          </p>
        )}
        {activeTab === 'public' && city?.is_live && (
          <>
            <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar pb-0.5">
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setFeedSort('for_you')}
                  className={`inline-flex min-h-[32px] items-center gap-1 rounded-full border px-3 text-xs font-bold transition cursor-pointer ${
                    feedSort === 'for_you'
                      ? 'border-[var(--text)] bg-[var(--text)] text-[var(--bg)]'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)]'
                  }`}
                >
                  <Sparkles className="h-3 w-3" />
                  <span>For You</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFeedSort('latest')}
                  className={`inline-flex min-h-[32px] items-center gap-1 rounded-full border px-3 text-xs font-bold transition cursor-pointer ${
                    feedSort === 'latest'
                      ? 'border-[var(--text)] bg-[var(--text)] text-[var(--bg)]'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)]'
                  }`}
                >
                  <Flame className="h-3 w-3" />
                  <span>Latest</span>
                </button>
              </div>

              {activeChannel && (
                <button
                  type="button"
                  onClick={() => setActiveChannel(null)}
                  className="inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-full border border-[var(--accent)] bg-[var(--accent-soft)] px-3 text-xs font-bold text-[var(--accent-text)] cursor-pointer"
                >
                  <span>#{activeChannel}</span>
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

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
                      : 'Tap a starter prompt below (or hit +) to kick off the conversation:'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2">
                  {(activeCity === DEFAULT_CITY ? DAY_ONE_STARTER_PROMPTS : ['What is happening in our city this weekend?', 'Anyone up for chai? #chai']).map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => {
                        setCreateVisibility('public');
                        setComposerPrefill({
                          id: crypto.randomUUID(),
                          text: prompt,
                        });
                        setComposerModalOpen(true);
                      }}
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
                      navigateTab('public');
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
                    onUserBlocked={handleUserBlockedWithPurge}
                    onNotify={notify}
                  />
                ))}
              </div>
            )}
          </>
        )}

        {activeTab === 'private' && (
          <>
            {visibleFollowingPosts.length === 0 ? (
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center space-y-3">
                <p className="text-base font-bold">
                  Quiet in your Following feed
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  Follow people in Discover People or tap <strong>+</strong> to
                  share a post or 24h story with your followers.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={openCreateSheet}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[var(--text)] px-4 text-xs font-bold text-[var(--bg)] cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>New Following Post</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTab('people')}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-4 text-xs font-bold text-[var(--text)] cursor-pointer"
                  >
                    <Users className="h-3.5 w-3.5" />
                    <span>Discover People</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {visibleFollowingPosts.map((post) => (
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
                      navigateTab('public');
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
                    onUserBlocked={handleUserBlockedWithPurge}
                    onNotify={notify}
                  />
                ))}
              </div>
            )}
          </>
        )}

        {(activeTab === 'channels' || activeTab === 'people') && (
          <div className="flex items-center gap-2 pb-1">
            <button
              type="button"
              onClick={() => navigateTab('channels')}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-4 text-xs font-bold transition cursor-pointer ${
                activeTab === 'channels'
                  ? 'border-[var(--text)] bg-[var(--text)] text-[var(--bg)]'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              <Hash className="h-3.5 w-3.5" />
              <span>Channels</span>
            </button>
            <button
              type="button"
              onClick={() => navigateTab('people')}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-4 text-xs font-bold transition cursor-pointer ${
                activeTab === 'people'
                  ? 'border-[var(--text)] bg-[var(--text)] text-[var(--bg)]'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              <span>Discover People</span>
            </button>
          </div>
        )}

        {activeTab === 'channels' && city?.is_live && (
          <ChannelsView
            key={activeCity}
            activeCity={activeCity}
            channels={cityChannels}
            posts={posts}
            currentUserId={profile.id}
            blockedIds={blockedSet}
            isLocalPreview={isLocalPreview}
            onSelectChannel={(slug) => {
              setActiveChannel(slug);
              navigateTab('public');
            }}
            onChannelCreated={(created) =>
              setChannels((prev) => [...prev, created])
            }
            onNotify={notify}
          />
        )}

        {activeTab === 'people' && city?.is_live && (
          <PeopleView
            key={activeCity}
            activeCity={activeCity}
            currentUserId={profile.id}
            currentPresence={profile.presence}
            currentStatusText={profile.status_text}
            profilesById={profilesById}
            follows={follows}
            blockedIds={blockedIds}
            isLocalPreview={isLocalPreview}
            onPresenceChange={(next) => void handlePresenceChange(next)}
            onStatusTextSaved={(nextText) =>
              setProfile((prev) => ({ ...prev, status_text: nextText }))
            }
            onFollowUpserted={handleFollowUpserted}
            onFollowRemoved={handleFollowRemoved}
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
            follows={follows}
            blockedIds={blockedIds}
            initialPartnerId={selectedDmPartnerId}
            nowMs={nowMs}
            isLocalPreview={isLocalPreview}
            onMessageSent={(msg) =>
              setMessages((prev) => upsertMessage(prev, msg))
            }
            onMessagesUpdated={(updatedList) =>
              setMessages((prev) => mergeMessages(prev, updatedList))
            }
            onMessagesRemovedForPartner={(partnerId) =>
              setMessages((prev) =>
                prev.filter(
                  (m) =>
                    m.sender_id !== partnerId && m.recipient_id !== partnerId
                )
              )
            }
            onUserBlocked={handleUserBlockedWithPurge}
            onOpenUserPopup={(uid) => setSelectedPopupUserId(uid)}
            onFindFriends={() => navigateTab('people')}
            onNotify={notify}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileView
            profile={profile}
            posts={posts}
            follows={follows}
            nowMs={nowMs}
            isLocalPreview={isLocalPreview}
            blockedIds={blockedIds}
            profilesById={profilesById}
            onUserUnblocked={(uid) =>
              setBlockedIds((prev) => prev.filter((item) => item !== uid))
            }
            onProfileUpdated={(updatedProfile) => {
              const flippedToPublic =
                profile.is_private === true &&
                updatedProfile.is_private === false;
              setProfile(updatedProfile);
              setPublicProfiles((prev) =>
                prev.map((p) =>
                  p.id === updatedProfile.id ? updatedProfile : p
                )
              );
              if (flippedToPublic) {
                const nowIso = new Date().toISOString();
                setFollows((prev) =>
                  prev.map((f) =>
                    f.following_id === updatedProfile.id &&
                    f.status === 'pending'
                      ? { ...f, status: 'accepted', updated_at: nowIso }
                      : f
                  )
                );
              }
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
            onFollowUpserted={handleFollowUpserted}
            onFollowRemoved={handleFollowRemoved}
            onOpenUserPopup={(uid) => setSelectedPopupUserId(uid)}
            onNotify={notify}
          />
        )}
      </main>

      {/* Option G 5-Icon Bottom Navigation Bar */}
      <nav
        aria-label="Mobile bottom navigation"
        className="lg:hidden fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border)] bg-[var(--bg)]/95 backdrop-blur-md safe-pb safe-px"
      >
        <div className="mx-auto grid max-w-md grid-cols-5 items-center px-2 pt-2 pb-1">
          <button
            type="button"
            aria-label="Home feed"
            onClick={() => {
              if (activeTab === 'public') {
                handleBrandRefresh();
              } else {
                navigateTab('public');
              }
            }}
            className={`flex min-h-[44px] items-center justify-center rounded-xl transition cursor-pointer ${
              isFeedTab ? 'text-[var(--text)]' : 'text-[var(--text-muted)]'
            }`}
          >
            <Home
              className={`h-6 w-6 ${isFeedTab ? 'fill-current stroke-[1.8]' : ''}`}
            />
          </button>

          <button
            type="button"
            aria-label="Search channels and people"
            onClick={() => navigateTab('channels')}
            className={`flex min-h-[44px] items-center justify-center rounded-xl transition cursor-pointer ${
              activeTab === 'channels' || activeTab === 'people'
                ? 'text-[var(--text)]'
                : 'text-[var(--text-muted)]'
            }`}
          >
            <Search
              className={`h-6 w-6 ${
                activeTab === 'channels' || activeTab === 'people'
                  ? 'stroke-[2.5]'
                  : ''
              }`}
            />
          </button>

          <div className="flex items-center justify-center">
            <button
              type="button"
              aria-label="Create post or story"
              onClick={openCreateSheet}
              className="relative inline-flex h-10 w-12 items-center justify-center rounded-xl bg-gradient-to-r from-sky-400 via-white to-pink-500 p-[2px] shadow-md active:scale-95 transition cursor-pointer"
            >
              <span className="flex h-full w-full items-center justify-center rounded-[10px] bg-white text-black">
                <Plus className="h-5 w-5 stroke-[2.75]" />
              </span>
            </button>
          </div>

          <button
            type="button"
            aria-label="Chat messages"
            onClick={() => navigateTab('messages')}
            className={`relative flex min-h-[44px] items-center justify-center rounded-xl transition cursor-pointer ${
              activeTab === 'messages'
                ? 'text-[var(--text)]'
                : 'text-[var(--text-muted)]'
            }`}
          >
            <MessageCircle
              className={`h-6 w-6 ${
                activeTab === 'messages' ? 'fill-current stroke-[1.8]' : ''
              }`}
            />
            {unreadMessageCount > 0 && (
              <span className="absolute right-3.5 top-2 h-2 w-2 rounded-full bg-[var(--accent)]" />
            )}
          </button>

          <button
            type="button"
            aria-label={`Open @${profile.username} profile`}
            onClick={() => navigateTab('profile')}
            className="flex min-h-[44px] items-center justify-center rounded-xl transition cursor-pointer"
          >
            <span
              className={`rounded-full p-[2px] ${
                activeTab === 'profile'
                  ? 'ring-2 ring-[var(--text)]'
                  : 'ring-1 ring-[var(--border)]'
              }`}
            >
              <UserAvatar
                avatarUrl={profile.avatar_url}
                avatarIcon={profile.avatar_icon}
                username={profile.username}
                size="xs"
              />
            </span>
          </button>
        </div>
      </nav>

      {/* Option G Create (+) Bottom Action Sheet */}
      {createSheetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Create in HydCircle"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-xs p-0 sm:p-4"
          onClick={() => setCreateSheetOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-t-3xl sm:rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 pb-7 safe-pb shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto h-1 w-10 rounded-full bg-[var(--border)] sm:hidden" />

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div
                  role="group"
                  aria-label="Post audience"
                  className="mx-auto inline-flex items-center rounded-full border border-[var(--border)] bg-[var(--surface-2)] p-1"
                >
                  <button
                    type="button"
                    onClick={() => setCreateVisibility('public')}
                    aria-pressed={createVisibility === 'public'}
                    className={`min-h-[34px] rounded-full px-4 text-xs font-bold transition cursor-pointer ${
                      createVisibility === 'public'
                        ? 'bg-[var(--text)] text-[var(--bg)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    Public
                  </button>
                  <button
                    type="button"
                    onClick={() => setCreateVisibility('both')}
                    aria-label="Both Public and Following"
                    title="Post to both Public & Following"
                    aria-pressed={createVisibility === 'both'}
                    className={`inline-flex min-h-[34px] min-w-[38px] items-center justify-center rounded-full px-2.5 text-xs font-bold transition cursor-pointer ${
                      createVisibility === 'both'
                        ? 'bg-[var(--text)] text-[var(--bg)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    <InfinityIcon className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setCreateVisibility('private')}
                    aria-pressed={createVisibility === 'private'}
                    className={`min-h-[34px] rounded-full px-4 text-xs font-bold transition cursor-pointer ${
                      createVisibility === 'private'
                        ? 'bg-[var(--text)] text-[var(--bg)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    Following
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setCreateSheetOpen(false)}
                  aria-label="Close create sheet"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--surface-2)] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {createVisibility === 'both' && (
                <p className="text-center text-[11px] leading-tight text-[var(--text-muted)]">
                  Posts to both Public & Following feeds
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {CREATE_SHEET_ACTIONS.map((action) => {
                const Icon = action.icon;
                return (
                  <button
                    key={action.id}
                    type="button"
                    onClick={() => handleSelectCreateAction(action)}
                    className="flex min-h-[72px] flex-col items-center justify-center gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-3 text-xs font-bold text-[var(--text)] transition hover:border-[var(--text)]/40 active:scale-[0.98] cursor-pointer"
                  >
                    <Icon className="h-5 w-5 text-[var(--text)]" />
                    <span>{action.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Composer Modal */}
      {composerModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Create post"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-xs p-0 sm:p-4"
          onClick={() => setComposerModalOpen(false)}
        >
          <div
            className="w-full max-w-xl max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-[var(--border)] bg-[var(--bg)] p-4 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-extrabold text-[var(--text)]">
                  Create{' '}
                  {createVisibility === 'private'
                    ? 'Following'
                    : createVisibility === 'both'
                      ? 'Public + Following'
                      : 'Public'}{' '}
                  Post
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setComposerModalOpen(false)}
                aria-label="Close composer"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--surface-2)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <Composer
              key={activeCity}
              activeCity={activeCity}
              userId={profile.id}
              username={profile.username}
              avatarUrl={profile.avatar_url}
              avatarIcon={profile.avatar_icon}
              initialAudience={createVisibility}
              onAudienceChange={setCreateVisibility}
              channels={cityChannels}
              activeChannelFilter={
                createVisibility === 'private' ? null : activeChannel
              }
              externalPrefill={composerPrefill}
              isLocalPreview={isLocalPreview}
              onPostCreated={(created) => {
                setPosts((prev) => [created, ...prev]);
                setComposerModalOpen(false);
                navigateTab(createVisibility === 'private' ? 'private' : 'public');
              }}
              onNotify={notify}
            />
          </div>
        </div>
      )}

      {/* Global `@username` Quick-Action Popup & Profile Sheet */}
      {popupTargetUser && (
        <UserPopups
          key={popupTargetUser.id}
          targetUser={popupTargetUser}
          currentUserId={profile.id}
          posts={posts}
          follows={follows}
          profilesById={profilesById}
          blockedIds={blockedSet}
          nowMs={nowMs}
          isLocalPreview={isLocalPreview}
          onClose={() => setSelectedPopupUserId(null)}
          onFollowUpserted={handleFollowUpserted}
          onFollowRemoved={handleFollowRemoved}
          onSelectPopupUser={(uid) => setSelectedPopupUserId(uid)}
          onMessageUser={handleMessageUser}
          onUserBlocked={handleUserBlockedWithPurge}
          onOpenOwnProfileTab={() => navigateTab('profile')}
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
    </AppHistoryProvider>
  );
}
