'use client';

import { Motion, MotionStage } from '@/components/Motion';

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
  Gamepad2,
  Hash,
  Home,
  Image as ImageIcon,
  Infinity as InfinityIcon,
  Loader2,
  LogOut,
  MapPin,
  ChevronDown,
  Mic,
  Plus,
  Search,
  Shield,
  ShieldAlert,
  Users,
  Utensils,
  X,
} from 'lucide-react';
import BrandMark from '@/components/BrandMark';
import CirclesView, {
  type CircleRouteRequest,
} from '@/components/CirclesView';
import {
  CirclesNavIcon,
  DirectMessageNavIcon,
} from '@/components/circles/CircleCategoryMeta';
import CitySwitcherModal from '@/components/CitySwitcherModal';
import GlobalSearchScreen from '@/components/GlobalSearchScreen';
import NotificationsPage from '@/components/NotificationsPage';
import {
  countCityOnlineUsers,
  inCity,
  inFeed,
  joinedCities,
} from '@/lib/cities';
import {
  applyApproveCircleJoinRequest,
  applyCircleVisibilityChange,
} from '@/lib/circles';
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
import { mergePosts } from '@/lib/feed-utils';
import { canViewAuthorContent, deriveFollowSets } from '@/lib/follows';
import {
  formatStoryReplyDmContent,
  toggleStoryLikeList,
} from '@/lib/notifications-utils';
import {
  LOCAL_PREVIEW_CIRCLES,
  LOCAL_PREVIEW_CIRCLE_ADMINS,
  LOCAL_PREVIEW_CIRCLE_DISCUSSIONS,
  LOCAL_PREVIEW_CIRCLE_MEMBERS,
  LOCAL_PREVIEW_CIRCLE_REQUESTS,
  LOCAL_PREVIEW_COMMENTS,
  LOCAL_PREVIEW_FOLLOWS,
  LOCAL_PREVIEW_MESSAGES,
  LOCAL_PREVIEW_NOTIFICATIONS,
  LOCAL_PREVIEW_PEERS,
  LOCAL_PREVIEW_POSTS,
  LOCAL_PREVIEW_STORIES,
  LOCAL_PREVIEW_STORY_LIKES,
} from '@/lib/preview-fixtures';
import { isStaffRole } from '@/lib/rbac';
import { supabase } from '@/lib/supabase';
import { getPlatformRoleBadge, RoleBadge } from '@/features/admin-roles';
import {
  AppHistoryProvider,
  useAppBackLayer,
  useAppHistoryController,
} from '@/lib/use-app-history';
import { useFeedComments } from '@/lib/use-feed-comments';
import { useMessageRealtimeSync } from '@/lib/use-message-sync';
import { useLocalIds } from '@/lib/use-local-ids';
import { usePresenceHeartbeat } from '@/lib/use-presence-heartbeat';
import type {
  AppNotification,
  Channel,
  Circle,
  CircleAdmin,
  CircleDiscussion,
  CircleJoinRequest,
  CircleMember,
  CircleVisibility,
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
  StoryLike,
  StoryVisibility,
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
  const [citySheetOpen, setCitySheetOpen] = useState(false);
  const [pendingCity, setPendingCity] = useState<string | null>(null);
  const switchingCity = useRef(false);
  const feedRequest = useRef<{ created: Post[] } | null>(null);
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
    audience: StoryVisibility;
  } | null>(null);
  const [openStoryRequest, setOpenStoryRequest] = useState<{
    id: string;
    storyId: string;
  } | null>(null);
  const [homeRefreshing, setHomeRefreshing] = useState(false);
  const [composerModalOpen, setComposerModalOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [globalSearchInitialQuery, setGlobalSearchInitialQuery] = useState('');
  const [circleRouteRequest, setCircleRouteRequest] =
    useState<CircleRouteRequest | null>(null);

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
    isLocalPreview ? mergePosts(LOCAL_PREVIEW_POSTS) : []
  );
  const [stories, setStories] = useState<Story[]>(() =>
    isLocalPreview ? LOCAL_PREVIEW_STORIES : []
  );
  const [storyLikes, setStoryLikes] = useState<StoryLike[]>(() =>
    isLocalPreview ? LOCAL_PREVIEW_STORY_LIKES : []
  );
  const [postLikes, setPostLikes] = useState<PostLike[]>([]);
  const [pollVotes, setPollVotes] = useState<PollVote[]>([]);
  const [meetupRsvps, setMeetupRsvps] = useState<MeetupRsvp[]>([]);
  const { comments, actions: commentActions } = useFeedComments(
    posts,
    user.id,
    isLocalPreview,
    profile.is_suspended,
    notify,
    isLocalPreview ? LOCAL_PREVIEW_COMMENTS : []
  );
  const [follows, setFollows] = useState<Follow[]>(() =>
    isLocalPreview ? LOCAL_PREVIEW_FOLLOWS : []
  );
  const [messages, setMessages] = useState<Message[]>(() =>
    isLocalPreview ? LOCAL_PREVIEW_MESSAGES : []
  );
  const [circles, setCircles] = useState<Circle[]>(() =>
    isLocalPreview ? LOCAL_PREVIEW_CIRCLES : []
  );
  const [circleMembers, setCircleMembers] = useState<CircleMember[]>(() =>
    isLocalPreview ? LOCAL_PREVIEW_CIRCLE_MEMBERS : []
  );
  const [circleAdmins, setCircleAdmins] = useState<CircleAdmin[]>(() =>
    isLocalPreview ? LOCAL_PREVIEW_CIRCLE_ADMINS : []
  );
  const [circleJoinRequests, setCircleJoinRequests] = useState<
    CircleJoinRequest[]
  >(() => (isLocalPreview ? LOCAL_PREVIEW_CIRCLE_REQUESTS : []));
  const [circleDiscussions, setCircleDiscussions] = useState<
    CircleDiscussion[]
  >(() => (isLocalPreview ? LOCAL_PREVIEW_CIRCLE_DISCUSSIONS : []));
  const [appNotifications, setAppNotifications] = useState<AppNotification[]>(
    () => (isLocalPreview ? LOCAL_PREVIEW_NOTIFICATIONS : [])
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

  const handleLocalPresenceSynced = useCallback(
    (patch: {
      presence: PresenceStatus;
      presence_state: PresenceStatus;
      last_seen_at: string;
    }) => {
      setProfile((prev) => ({ ...prev, ...patch }));
      setPublicProfiles((prev) =>
        prev.map((p) => (p.id === user.id ? { ...p, ...patch } : p))
      );
    },
    [user.id]
  );

  usePresenceHeartbeat({
    userId: user.id,
    manualOffline: Boolean(profile.manual_offline),
    enabled: !isLocalPreview && !profile.is_suspended,
    onLocalPresenceSynced: handleLocalPresenceSynced,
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
    const timeout = window.setTimeout(() => {
      const currentMs = Date.now();
      setNowMs(currentMs);
      if (isLocalPreview) {
        const freshOnlineIso = new Date(currentMs - 12_000).toISOString();
        const freshAwayIso = new Date(currentMs - 140_000).toISOString();
        const todayIso1 = new Date(currentMs - 18 * 60_000).toISOString();
        const todayIso2 = new Date(currentMs - 55 * 60_000).toISOString();
        const earlierIso = new Date(
          currentMs - 36 * 60 * 60_000
        ).toISOString();
        setProfile((prev) => ({
          ...prev,
          last_seen_at: freshOnlineIso,
        }));
        setPublicProfiles((prev) =>
          prev.map((p) => ({
            ...p,
            last_seen_at:
              (p.presence_state ?? p.presence) === 'away'
                ? freshAwayIso
                : freshOnlineIso,
          }))
        );
        setAppNotifications((prev) =>
          prev.map((item, idx) => ({
            ...item,
            created_at:
              idx === 0 ? todayIso1 : idx === 1 ? todayIso2 : earlierIso,
          }))
        );
      }
    }, 0);
    const interval = window.setInterval(updateClock, 30000);
    return () => {
      window.clearTimeout(timeout);
      window.clearInterval(interval);
    };
  }, [isLocalPreview]);

  const fetchCommunityData = useCallback(async () => {
    if (isLocalPreview || profile.is_suspended) {
      setLoadingFeed(false);
      return;
    }

    if (switchingCity.current) return;
    const request = { created: [] as Post[] };
    feedRequest.current = request;
    setLoadingFeed(true);
    const nowIso = new Date().toISOString();
    const latestPosts = () => supabase.from('posts').select('*')
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(120);
    const [
      meRes,
      channelsRes,
      profilesRes,
      publicPostsRes,
      privatePostsRes,
      ownPostsRes,
      storiesRes,
      storyLikesRes,
      likesRes,
      votesRes,
      rsvpsRes,
      followsRes,
      messagesRes,
      blocksRes,
      circlesRes,
      circleMembersRes,
      circleAdminsRes,
      circleRequestsRes,
      circleDiscussionsRes,
      notificationsRes,
    ] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
      supabase.from('channels').select('*').eq('city_slug', storedCity).order('slug', { ascending: true }),
      supabase.from('public_profiles').select('*'),
      latestPosts().eq('visibility', 'public').eq('city_slug', storedCity),
      latestPosts().eq('visibility', 'private'),
      latestPosts().eq('author_id', user.id),
      supabase
        .from('stories')
        .select('*')
        .or(`visibility.eq.followers,and(visibility.eq.public,city_slug.eq.${storedCity})`)
        .gt('expires_at', nowIso)
        .order('created_at', { ascending: true }),
      supabase.from('story_likes').select('*'),
      supabase.from('post_likes').select('*'),
      supabase.from('poll_votes').select('*'),
      supabase.from('meetup_rsvps').select('*'),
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
      supabase
        .from('circles')
        .select('*')
        .eq('city_slug', storedCity)
        .order('created_at', { ascending: false }),
      supabase.from('circle_members').select('*'),
      supabase
        .from('circle_admins')
        .select('*')
        .order('created_at', { ascending: true }),
      supabase
        .from('circle_join_requests')
        .select('*')
        .order('created_at', { ascending: false }),
      supabase
        .from('circle_discussions')
        .select('*')
        .order('created_at', { ascending: true }),
      supabase
        .from('notifications')
        .select('*')
        .eq('recipient_id', user.id)
        .order('created_at', { ascending: false })
        .limit(40),
    ]);

    if (request !== feedRequest.current) return;
    feedRequest.current = null;
    if (meRes.data) {
      if (meRes.data.active_city !== storedCity) setChannelFilter(null);
      setProfile(meRes.data as Profile);
    }
    if (channelsRes.data) {
      setChannels(channelsRes.data as Channel[]);
    }
    if (profilesRes.data) setPublicProfiles(profilesRes.data as PublicProfile[]);
    // Replace the snapshot so deleted posts disappear, retaining only concurrent creations.
    if (publicPostsRes.data && privatePostsRes.data && ownPostsRes.data) {
      setPosts(mergePosts(publicPostsRes.data, privatePostsRes.data, ownPostsRes.data, request.created));
    }
    if (storiesRes.data) setStories(storiesRes.data as Story[]);
    if (storyLikesRes.data) setStoryLikes(storyLikesRes.data as StoryLike[]);
    if (likesRes.data) setPostLikes(likesRes.data as PostLike[]);
    if (votesRes.data) setPollVotes(votesRes.data as PollVote[]);
    if (rsvpsRes.data) setMeetupRsvps(rsvpsRes.data as MeetupRsvp[]);
    if (followsRes.data) setFollows(followsRes.data as Follow[]);
    if (messagesRes.data) {
      setMessages((prev) => mergeMessages(prev, messagesRes.data as Message[]));
    }
    if (blocksRes.data) {
      setBlockedIds(
        (blocksRes.data as { blocked_id: string }[]).map((b) => b.blocked_id)
      );
    }
    if (circlesRes.data) setCircles(circlesRes.data as Circle[]);
    if (circleMembersRes.data) {
      setCircleMembers(circleMembersRes.data as CircleMember[]);
    }
    if (circleAdminsRes.data) {
      setCircleAdmins(circleAdminsRes.data as CircleAdmin[]);
    }
    if (circleRequestsRes.data) {
      setCircleJoinRequests(circleRequestsRes.data as CircleJoinRequest[]);
    }
    if (circleDiscussionsRes.data) {
      setCircleDiscussions(circleDiscussionsRes.data as CircleDiscussion[]);
    }
    if (notificationsRes.data) {
      setAppNotifications(notificationsRes.data as AppNotification[]);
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

    // Supabase rejects the entire channel if any table isn't in supabase_realtime.
    const channel = supabase
      .channel('hydcircle-v2-shell')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'posts' },
        (event) => {
          if (event.eventType === 'INSERT' && !switchingCity.current) {
            const post = event.new as Post;
            if (post.author_id === user.id || inFeed(post, post.visibility, storedCity)) {
              setPosts((prev) => mergePosts(prev, [post]));
            }
          }
          void fetchCommunityData();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'stories' },
        () => void fetchCommunityData()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'story_likes' },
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
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'circles' },
        () => void fetchCommunityData()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'circle_members' },
        () => void fetchCommunityData()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'circle_admins' },
        () => void fetchCommunityData()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'circle_join_requests' },
        () => void fetchCommunityData()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'circle_discussions' },
        () => void fetchCommunityData()
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: `recipient_id=eq.${user.id}`,
        },
        () => void fetchCommunityData()
      )
      .subscribe((status) => {
        // Reconcile posts committed while connecting or reconnecting.
        if (status === 'SUBSCRIBED') void fetchCommunityData();
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [fetchCommunityData, isLocalPreview, profile.is_suspended, storedCity, user.id]);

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
        setGlobalSearchInitialQuery(`@${clean}`);
        setGlobalSearchOpen(true);
      }
    },
    [blockedSet, profilesById]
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
        tabParam === 'circles' ||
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
    feedRequest.current = null;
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

  async function triggerHomeFeedRefresh() {
    if (homeRefreshing) return;
    setActiveChannel(null);
    setSearchQuery('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setHomeRefreshing(true);
    try {
      await Promise.all([
        fetchCommunityData(),
        new Promise<void>((resolve) => window.setTimeout(resolve, 480)),
      ]);
    } finally {
      setHomeRefreshing(false);
    }
  }

  function handleBrandRefresh() {
    if (activeTab !== 'public' && activeTab !== 'private') {
      navigateTab('public');
    }
    void triggerHomeFeedRefresh();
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
      const storyVis: StoryVisibility =
        createVisibility === 'private' ? 'followers' : 'public';
      navigateTab(storyVis === 'followers' ? 'private' : 'public');
      setStoryCreatorRequest({
        id: crypto.randomUUID(),
        audience: storyVis,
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
    const nowIso = new Date().toISOString();
    const manualOff = nextPresence === 'offline';
    const patch = {
      presence: nextPresence,
      presence_state: nextPresence,
      manual_offline: manualOff,
      last_seen_at: nowIso,
    };
    setProfile((prev) => ({ ...prev, ...patch }));
    setPublicProfiles((prev) =>
      prev.map((p) => (p.id === user.id ? { ...p, ...patch } : p))
    );

    if (isLocalPreview) {
      notify(`Status set to ${nextPresence}.`, 'info');
      return;
    }

    const { error } = await supabase
      .from('profiles')
      .update(patch)
      .eq('id', user.id);

    if (error) {
      notify(error.message, 'error');
    } else {
      notify(`Status set to ${nextPresence}.`, 'info');
    }
  }

  function handleMessageUser(targetUserId: string) {
    setGlobalSearchOpen(false);
    setSelectedDmPartnerId(targetUserId);
    navigateTab('messages');
  }

  const cityOnlineCount = useMemo(
    () =>
      countCityOnlineUsers({
        profilesById,
        currentProfile: profile,
        city: activeCity,
        blockedIds: blockedSet,
        nowMs,
      }),
    [activeCity, blockedSet, nowMs, profile, profilesById]
  );

  const unreadNotificationsCount = useMemo(
    () =>
      appNotifications.filter(
        (n) =>
          n.recipient_id === user.id &&
          !n.read_at &&
          (!n.actor_id || !blockedSet.has(n.actor_id))
      ).length,
    [appNotifications, blockedSet, user.id]
  );

  async function handleMarkAllNotificationsRead() {
    const nowIso = new Date().toISOString();
    setAppNotifications((prev) =>
      prev.map((item) =>
        item.recipient_id === user.id && !item.read_at
          ? { ...item, read_at: nowIso }
          : item
      )
    );
    if (!isLocalPreview) {
      await supabase
        .from('notifications')
        .update({ read_at: nowIso })
        .eq('recipient_id', user.id)
        .is('read_at', null);
    }
  }

  async function handleOpenAppNotification(notif: AppNotification) {
    const nowIso = new Date().toISOString();
    setAppNotifications((prev) =>
      prev.map((item) =>
        item.id === notif.id ? { ...item, read_at: item.read_at ?? nowIso } : item
      )
    );
    setNotificationsOpen(false);

    if (!isLocalPreview && !notif.read_at) {
      void supabase
        .from('notifications')
        .update({ read_at: nowIso })
        .eq('id', notif.id);
    }

    if (notif.circle_id) {
      navigateTab('circles');
      setCircleRouteRequest({
        id: crypto.randomUUID(),
        circleId: notif.circle_id,
        openAdmin: notif.kind === 'circle_join_request',
      });
      return;
    }

    if (notif.kind === 'story_reply') {
      if (notif.actor_id) setSelectedDmPartnerId(notif.actor_id);
      navigateTab('messages');
      return;
    }

    if (notif.story_id) {
      const targetStory = stories.find((s) => s.id === notif.story_id);
      if (targetStory) {
        const isFollowers =
          targetStory.visibility === 'followers' ||
          targetStory.visibility === 'private';
        navigateTab(isFollowers ? 'private' : 'public');
        setOpenStoryRequest({
          id: crypto.randomUUID(),
          storyId: targetStory.id,
        });
        return;
      }
    }

    if (notif.post_id) {
      const targetPost = posts.find((p) => p.id === notif.post_id);
      setActiveChannel(null);
      setSearchQuery('');
      navigateTab(targetPost?.visibility === 'private' ? 'private' : 'public');
      window.setTimeout(() => {
        const el = document.querySelector<HTMLElement>(
          `[data-post-id="${notif.post_id}"]`
        );
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 140);
      return;
    }

    if (
      (notif.kind === 'follow_request' || notif.kind === 'follow_accepted') &&
      notif.actor_id
    ) {
      setSelectedPopupUserId(notif.actor_id);
    }
  }

  const { acceptedFollowingIds, mutualFollowIds, incomingFollowRequests } =
    useMemo(
      () => deriveFollowSets(follows, user.id, blockedSet),
      [blockedSet, follows, user.id]
    );

  const handleToggleStoryLike = useCallback(
    async (story: Story) => {
      const nowIso = new Date().toISOString();
      const prevSnapshot = storyLikes;
      const { nextLikes, liked } = toggleStoryLikeList(
        storyLikes,
        story.id,
        profile.id,
        nowIso
      );
      setStoryLikes(nextLikes);

      if (isLocalPreview) return;

      const { error } = liked
        ? await supabase
            .from('story_likes')
            .insert({ story_id: story.id, user_id: profile.id })
        : await supabase
            .from('story_likes')
            .delete()
            .match({ story_id: story.id, user_id: profile.id });

      if (error) {
        setStoryLikes(prevSnapshot);
        notify(error.message, 'error');
      }
    },
    [isLocalPreview, notify, profile.id, storyLikes]
  );

  const handleSendStoryReply = useCallback(
    async (story: Story, replyText: string): Promise<boolean> => {
      const clean = replyText.trim();
      if (!clean) return false;
      const dmContent = formatStoryReplyDmContent(story.caption, clean);
      const authorProfile = profilesById[story.author_id];
      const authorHandle = authorProfile?.username || 'member';
      const isRequest =
        story.author_id !== profile.id &&
        !mutualFollowIds.has(story.author_id) &&
        authorProfile?.dm_policy !== 'everyone';
      const nowIso = new Date().toISOString();

      if (isLocalPreview) {
        const localMsg: Message = {
          id: `local-story-reply-${crypto.randomUUID()}`,
          sender_id: profile.id,
          recipient_id: story.author_id,
          content: dmContent,
          media_url: null,
          media_type: null,
          is_request: isRequest,
          read_at: null,
          created_at: nowIso,
        };
        setMessages((prev) => upsertMessage(prev, localMsg));
        if (story.author_id !== profile.id) {
          setAppNotifications((prev) => [
            {
              id: `local-notif-${crypto.randomUUID()}`,
              recipient_id: story.author_id,
              actor_id: profile.id,
              kind: 'story_reply',
              circle_id: null,
              post_id: null,
              comment_id: null,
              story_id: story.id,
              message: `@${profile.username} replied to your story`,
              read_at: null,
              created_at: nowIso,
            },
            ...prev,
          ]);
        }
        notify(`Sent reply to @${authorHandle}`, 'success');
        return true;
      }

      const { data, error } = await supabase
        .from('messages')
        .insert({
          sender_id: profile.id,
          recipient_id: story.author_id,
          content: dmContent,
          is_request: isRequest,
        })
        .select('*')
        .single();

      if (error || !data) {
        notify(error?.message || 'Could not send story reply.', 'error');
        return false;
      }

      setMessages((prev) => upsertMessage(prev, data as Message));

      if (story.author_id !== profile.id) {
        await supabase.from('notifications').insert({
          recipient_id: story.author_id,
          actor_id: profile.id,
          kind: 'story_reply',
          story_id: story.id,
          message: `@${profile.username} replied to your story`,
        });
      }

      notify(`Sent reply to @${authorHandle}`, 'success');
      return true;
    },
    [
      isLocalPreview,
      mutualFollowIds,
      notify,
      profile.id,
      profile.username,
      profilesById,
    ]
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
    return posts.filter((p) => {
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
  }, [
    acceptedFollowingIds,
    activeChannel,
    blockedSet,
    activeCity,
    posts,
    profilesById,
    searchQuery,
    user.id,
  ]);

  const visibleFollowingPosts = useMemo(() => {
    return posts.filter(
      (p) =>
        p.visibility === 'private' &&
        canViewAuthorContent({
          authorId: p.author_id,
          visibility: 'private',
          viewerId: user.id,
          acceptedFollowingIds,
          blockedSet,
        })
    );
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
            Your CityCircle account (@{profile.username}) is currently suspended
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
      {/* Top Header: Optically Dead-Center For You | Following + Left City Pill + Right Search & Bell */}
      <header
        className={`sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--bg)]/95 backdrop-blur-md safe-pt safe-px ${
          activeTab === 'messages' ? 'hidden md:block' : ''
        }`}
      >
        <div className="mx-auto grid max-w-7xl grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1 px-2 py-2.5 sm:gap-2 sm:px-4">
          {/* Left Track (1fr): City Pill + Desktop BrandMark */}
          <div className="flex min-w-0 items-center justify-self-start gap-1.5 sm:gap-3">
            <button
              type="button"
              aria-label={`Switch city server: ${cityName}`}
              aria-haspopup="dialog"
              data-testid="city-switcher-pill"
              disabled={pendingCity !== null}
              onClick={() => {
                setCitySheetOpen(true);
                void directory.refresh();
              }}
              className="flex min-h-8 sm:min-h-9 max-w-full shrink-0 items-center gap-1 sm:gap-1.5 rounded-full border border-zinc-700 bg-black px-1.5 min-[420px]:px-2.5 sm:px-3 text-[10.5px] min-[420px]:text-xs font-bold text-white cursor-pointer"
            >
              <MapPin size={12} className="hidden sm:block shrink-0 text-blue-400" />
              <span className="truncate">{cityName}</span>
              <span
                data-testid="city-online-count"
                className="font-extrabold tabular-nums text-[#22C55E]"
              >
                {cityOnlineCount}
              </span>
              <ChevronDown size={10} className="shrink-0" />
            </button>
            <div className="hidden xl:flex items-center gap-2 shrink-0">
              <BrandMark size="sm" onClick={handleBrandRefresh} />
            </div>
          </div>

          {/* Center Track (auto): Optically Dead-Center For You | Following */}
          <div
            role="tablist"
            aria-label="Feed switcher"
            data-testid="home-feed-tablist"
            className="flex shrink-0 items-center justify-self-center gap-1.5 whitespace-nowrap min-[420px]:gap-2.5 sm:gap-4"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'public'}
              onClick={() => navigateTab('public')}
              className={`relative py-1.5 text-[12.5px] min-[420px]:text-sm sm:text-base font-extrabold tracking-tight transition cursor-pointer ${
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
              className={`relative py-1.5 text-[12.5px] min-[420px]:text-sm sm:text-base font-extrabold tracking-tight transition cursor-pointer ${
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

          {/* Right Track (1fr): Search, Notifications & Desktop Nav */}
          <div className="flex min-w-0 shrink-0 items-center justify-self-end gap-0.5 min-[380px]:gap-1 sm:gap-1.5">
            <button
              type="button"
              data-testid="header-global-search-btn"
              onClick={() => {
                setGlobalSearchInitialQuery('');
                setGlobalSearchOpen(true);
              }}
              aria-label="Open global search"
              className={`inline-flex h-8 w-8 min-[380px]:h-10 min-[380px]:w-10 items-center justify-center rounded-full transition cursor-pointer ${
                globalSearchOpen
                  ? 'bg-[var(--surface-2)] text-[var(--text)]'
                  : 'text-[var(--text)] hover:bg-[var(--surface-2)]'
              }`}
            >
              <Search className="h-[18px] w-[18px] min-[380px]:h-5 min-[380px]:w-5" />
            </button>

            <button
              type="button"
              data-testid="header-circles-btn"
              onClick={() => navigateTab('circles')}
              aria-label="Circles"
              className={`hidden lg:inline-flex h-10 w-10 items-center justify-center rounded-full transition cursor-pointer ${
                activeTab === 'circles'
                  ? 'bg-[var(--surface-2)] text-[var(--text)]'
                  : 'text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]'
              }`}
            >
              <CirclesNavIcon
                active={activeTab === 'circles'}
                className="h-5 w-5"
              />
            </button>

            <button
              type="button"
              data-testid="header-notifications-btn"
              onClick={() => setNotificationsOpen((prev) => !prev)}
              aria-label="Notifications and requests"
              className="relative inline-flex h-8 w-8 min-[380px]:h-10 min-[380px]:w-10 items-center justify-center rounded-full text-[var(--text)] hover:bg-[var(--surface-2)] transition cursor-pointer"
            >
              <Bell className="h-[18px] w-[18px] min-[380px]:h-5 min-[380px]:w-5" />
              {(incomingFollowRequests.length > 0 ||
                unreadNotificationsCount > 0) && (
                <span
                  data-testid="notifications-unread-dot"
                  className="absolute right-1.5 top-1.5 min-[380px]:right-2 min-[380px]:top-2 h-2 w-2 rounded-full bg-rose-500"
                />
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
              <DirectMessageNavIcon
                active={activeTab === 'messages'}
                className="h-5 w-5"
              />
              {unreadMessageCount > 0 && (
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[var(--accent)]" />
              )}
            </button>

            <div className="hidden 2xl:block">
              <ThemeToggle showPalettes={false} denseHeader />
            </div>

            {isStaffRole(profile.role) && (
              <Link
                href={isLocalPreview ? '/admin?preview_shell=1' : '/admin'}
                aria-label="Open CityCircle Admin Portal"
                className="hidden 2xl:inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-xs font-bold text-[var(--text)] transition hover:border-[var(--text)]/40"
              >
                <Shield className="h-3.5 w-3.5" />
                <RoleBadge
                  role={getPlatformRoleBadge(profile.role, profile.username)}
                />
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
              <span className="max-w-[88px] truncate">@{profile.username}</span>
            </button>
          </div>
        </div>
      </header>

      <Motion kind="sheet">
        {citySheetOpen && (
          <CitySwitcherModal
            cities={directory.cities}
            error={directory.error}
            joined={joinedCities(profile)}
            active={activeCity}
            onClose={() => setCitySheetOpen(false)}
            onSwitch={switchCity}
          />
        )}
      </Motion>

      {/* Dedicated Full-Screen Notifications Page (Inline Comment Like & Reply) */}
      <Motion kind="screen" scrollLock>
        {notificationsOpen && (
          <NotificationsPage
            open
            currentUserId={profile.id}
            cityName={cityName}
            cityOnlineCount={cityOnlineCount}
            notifications={appNotifications}
            incomingFollowRequests={incomingFollowRequests}
            posts={posts}
            stories={stories}
            comments={comments}
            profilesById={profilesById}
            blockedIds={blockedSet}
            nowMs={nowMs}
            isLocalPreview={isLocalPreview}
            commentActions={commentActions}
            onClose={() => setNotificationsOpen(false)}
            onOpenNotification={(notif) => void handleOpenAppNotification(notif)}
            onMarkAllRead={() => void handleMarkAllNotificationsRead()}
            onFollowUpserted={handleFollowUpserted}
            onFollowRemoved={handleFollowRemoved}
            onOpenUserPopup={(uid) => setSelectedPopupUserId(uid)}
            onNotify={notify}
          />
        )}
      </Motion>

      {/* Main Content Container */}
      <MotionStage scene={activeTab} className="flex-1">
      <main
        data-main-feed-scroll
        className={`relative mx-auto w-full flex-1 ${
          activeTab === 'messages'
            ? 'max-w-none px-0 pt-0 pb-20 md:max-w-4xl md:px-4 md:pt-3 md:pb-24 lg:pb-12'
            : 'max-w-2xl px-3 sm:px-4 pt-2.5 pb-24 lg:pb-12'
        }`}
      >
        {/* Tap-Home-to-Refresh Rotating Circular Spinner */}
        {isFeedTab && (
          <div
            data-testid="home-refresh-spinner"
            data-refreshing={homeRefreshing ? 'true' : 'false'}
            aria-hidden={!homeRefreshing}
            className={`pointer-events-none absolute inset-x-0 top-1.5 z-10 flex h-11 items-center justify-center transition-opacity duration-200 ${
              homeRefreshing ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] shadow-md">
              <Loader2
                className={`h-4 w-4 text-[var(--text)] ${
                  homeRefreshing ? 'animate-spin' : ''
                }`}
              />
            </span>
          </div>
        )}

        <div
          data-testid="main-feed-shift-wrapper"
          style={
            isFeedTab
              ? {
                  transform: homeRefreshing
                    ? 'translateY(48px)'
                    : 'translateY(0px)',
                }
              : undefined
          }
          className={`space-y-4 ${
            isFeedTab
              ? 'transition-transform duration-200 ease-out will-change-transform'
              : ''
          }`}
        >
        {isFeedTab && (activeTab === 'private' || city?.is_live) && (
          <MomentsBar
            stories={stories}
            storyLikes={storyLikes}
            key={`${activeCity}:${activeTab}`}
            activeCity={activeCity}
            acceptedFollowingIds={acceptedFollowingIds}
            visibility={activeTab === 'private' ? 'followers' : 'public'}
            openCreatorRequest={storyCreatorRequest}
            onOpenCreatorRequestHandled={() => setStoryCreatorRequest(null)}
            openStoryRequest={openStoryRequest}
            onOpenStoryRequestHandled={() => setOpenStoryRequest(null)}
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
            onToggleStoryLike={(story) => void handleToggleStoryLike(story)}
            onSendStoryReply={(story, text) => handleSendStoryReply(story, text)}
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
          <MotionStage scene={activeChannel ?? ''} base="" className="cc-channel">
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

            {loadingFeed && posts.length === 0 ? (
              <FeedSkeleton count={3} />
            ) : visiblePublicPosts.length === 0 ? (
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8 text-center space-y-4">
                <div className="space-y-1.5">
                  <p className="text-base font-extrabold text-[var(--text)]">
                    {activeChannel
                      ? `No posts in #${activeChannel} yet`
                      : 'Welcome to Day One on CityCircle!'}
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
                    follows={follows}
                    nowMs={nowMs}
                    isLocalPreview={isLocalPreview}
                    onFollowUpserted={handleFollowUpserted}
                    onFollowRemoved={handleFollowRemoved}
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
                    commentActions={commentActions}
                    onUserBlocked={handleUserBlockedWithPurge}
                    onNotify={notify}
                  />
                ))}
              </div>
            )}
          </MotionStage>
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
                    follows={follows}
                    nowMs={nowMs}
                    isLocalPreview={isLocalPreview}
                    onFollowUpserted={handleFollowUpserted}
                    onFollowRemoved={handleFollowRemoved}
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
                    commentActions={commentActions}
                    onUserBlocked={handleUserBlockedWithPurge}
                    onNotify={notify}
                  />
                ))}
              </div>
            )}
          </>
        )}

        {activeTab === 'circles' && (
          <CirclesView
            key={activeCity}
            activeCity={activeCity}
            cityName={cityName}
            currentUserId={profile.id}
            currentUsername={profile.username}
            circles={circles}
            members={circleMembers}
            circleAdmins={circleAdmins}
            joinRequests={circleJoinRequests}
            discussions={circleDiscussions}
            profilesById={profilesById}
            blockedIds={blockedSet}
            nowMs={nowMs}
            isLocalPreview={isLocalPreview}
            routeRequest={circleRouteRequest}
            onRouteRequestHandled={() => setCircleRouteRequest(null)}
            onOpenUserPopup={(uid) => setSelectedPopupUserId(uid)}
            onCircleCreated={(createdCircle, creatorMember) => {
              setCircles((prev) => [
                createdCircle,
                ...prev.filter((c) => c.id !== createdCircle.id),
              ]);
              setCircleMembers((prev) => [
                ...prev.filter(
                  (m) =>
                    !(
                      m.circle_id === creatorMember.circle_id &&
                      m.user_id === creatorMember.user_id
                    )
                ),
                creatorMember,
              ]);
            }}
            onCircleUpdated={(updated) =>
              setCircles((prev) =>
                prev.map((c) => (c.id === updated.id ? updated : c))
              )
            }
            onCircleAdminsChanged={(circleId, nextAdmins) => {
              setCircleAdmins((prev) => [
                ...prev.filter((admin) => admin.circle_id !== circleId),
                ...nextAdmins.filter((admin) => admin.circle_id === circleId),
              ]);
            }}
            onVisibilityChanged={(circleId: string, nextVis: CircleVisibility) => {
              const nowIso = new Date().toISOString();
              const next = applyCircleVisibilityChange({
                circles,
                members: circleMembers,
                joinRequests: circleJoinRequests,
                notifications: appNotifications,
                circleId,
                nextVisibility: nextVis,
                actorId: profile.id,
                nowIso,
              });
              setCircles(next.circles);
              setCircleMembers(next.members);
              setCircleJoinRequests(next.joinRequests);
              if (isLocalPreview) {
                setAppNotifications(next.notifications);
              }
            }}
            onJoinedPublic={(member) => {
              setCircleMembers((prev) => [
                ...prev.filter(
                  (m) =>
                    !(
                      m.circle_id === member.circle_id &&
                      m.user_id === member.user_id
                    )
                ),
                member,
              ]);
              setCircles((prev) =>
                prev.map((c) =>
                  c.id === member.circle_id
                    ? { ...c, member_count: c.member_count + 1 }
                    : c
                )
              );
            }}
            onLeftCircle={(circleId, uid) => {
              setCircleMembers((prev) =>
                prev.filter(
                  (m) => !(m.circle_id === circleId && m.user_id === uid)
                )
              );
              setCircleAdmins((prev) =>
                prev.filter(
                  (admin) =>
                    !(admin.circle_id === circleId && admin.user_id === uid)
                )
              );
              setCircles((prev) =>
                prev.map((c) =>
                  c.id === circleId
                    ? { ...c, member_count: Math.max(0, c.member_count - 1) }
                    : c
                )
              );
            }}
            onApplicationSubmitted={(req, localNotifs) => {
              setCircleJoinRequests((prev) => [
                req,
                ...prev.filter((r) => r.id !== req.id),
              ]);
              if (localNotifs.length > 0) {
                setAppNotifications((prev) => [...localNotifs, ...prev]);
              }
            }}
            onApplicationCancelled={(requestId) =>
              setCircleJoinRequests((prev) =>
                prev.filter((r) => r.id !== requestId)
              )
            }
            onRequestApproved={(requestId) => {
              const nowIso = new Date().toISOString();
              const next = applyApproveCircleJoinRequest({
                circles,
                members: circleMembers,
                joinRequests: circleJoinRequests,
                notifications: appNotifications,
                requestId,
                actorId: profile.id,
                nowIso,
              });
              setCircles(next.circles);
              setCircleMembers(next.members);
              setCircleJoinRequests(next.joinRequests);
              if (isLocalPreview) {
                setAppNotifications(next.notifications);
              }
            }}
            onRequestDeclined={(requestId) => {
              const nowIso = new Date().toISOString();
              setCircleJoinRequests((prev) =>
                prev.map((r) =>
                  r.id === requestId
                    ? { ...r, status: 'declined', reviewed_at: nowIso }
                    : r
                )
              );
            }}
            onMemberRemoved={(circleId, targetUserId) => {
              setCircleMembers((prev) =>
                prev.filter(
                  (m) =>
                    !(m.circle_id === circleId && m.user_id === targetUserId)
                )
              );
              setCircleAdmins((prev) =>
                prev.filter(
                  (admin) =>
                    !(
                      admin.circle_id === circleId &&
                      admin.user_id === targetUserId
                    )
                )
              );
              setCircles((prev) =>
                prev.map((c) =>
                  c.id === circleId
                    ? { ...c, member_count: Math.max(0, c.member_count - 1) }
                    : c
                )
              );
            }}
            onDiscussionCreated={(disc) =>
              setCircleDiscussions((prev) => [...prev, disc])
            }
            onDiscussionDeleted={(discId) =>
              setCircleDiscussions((prev) =>
                prev.filter(
                  (d) => d.id !== discId && d.parent_id !== discId
                )
              )
            }
            onNotify={notify}
          />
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
            nowMs={nowMs}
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
        </div>
      </main>
      </MotionStage>

      {/* Option G 5-Icon Bottom Navigation Bar */}
      <nav
        aria-label="Mobile bottom navigation"
        className="lg:hidden fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border)] bg-[var(--bg)]/95 backdrop-blur-md safe-pb safe-px"
      >
        <div className="mx-auto grid max-w-md grid-cols-5 items-center px-2 pt-2 pb-1">
          <button
            type="button"
            aria-label="Home feed"
            data-testid="bottom-nav-home"
            onClick={() => {
              if (isFeedTab) {
                void triggerHomeFeedRefresh();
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
            aria-label="Circles"
            data-testid="bottom-nav-circles"
            onClick={() => navigateTab('circles')}
            className={`flex min-h-[44px] items-center justify-center rounded-xl transition cursor-pointer ${
              activeTab === 'circles'
                ? 'text-[var(--text)]'
                : 'text-[var(--text-muted)]'
            }`}
          >
            <CirclesNavIcon
              active={activeTab === 'circles'}
              className="h-6 w-6"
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
            data-testid="bottom-nav-chat"
            onClick={() => navigateTab('messages')}
            className={`relative flex min-h-[44px] items-center justify-center rounded-xl transition cursor-pointer ${
              activeTab === 'messages'
                ? 'text-[var(--text)]'
                : 'text-[var(--text-muted)]'
            }`}
          >
            <DirectMessageNavIcon
              active={activeTab === 'messages'}
              className="h-6 w-6"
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
      <Motion kind="sheet">{createSheetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Create in CityCircle"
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
      )}</Motion>

      {/* Composer Modal */}
      <Motion kind="sheet">{composerModalOpen && (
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
              onPostsCreated={(created) => {
                feedRequest.current?.created.push(...created);
                setPosts((prev) => mergePosts(prev, created));
                setComposerModalOpen(false);
                const publicPost = created.find((post) => post.visibility === 'public');
                if (publicPost) {
                  setSearchQuery('');
                  if (activeChannel && !publicPost.hashtags.includes(activeChannel)) {
                    setActiveChannel(null);
                  }
                }
                navigateTab(publicPost ? 'public' : 'private');
                window.scrollTo({ top: 0, behavior: 'instant' });
              }}
              onNotify={notify}
            />
          </div>
        </div>
      )}</Motion>

      {/* Dedicated Full-Screen @ / # Global Search */}
      <Motion kind="screen">
        {globalSearchOpen && (
          <GlobalSearchScreen
            key={globalSearchInitialQuery}
            open
            activeCity={activeCity}
            cityName={cityName}
            currentUserId={profile.id}
            profilesById={profilesById}
            channels={cityChannels}
            posts={posts}
            follows={follows}
            blockedIds={blockedSet}
            isLocalPreview={isLocalPreview}
            initialQuery={globalSearchInitialQuery}
            onClose={() => setGlobalSearchOpen(false)}
            onOpenUserPopup={(uid) => setSelectedPopupUserId(uid)}
            onOpenCommunity={(slug) => {
              navigateTab('public');
              setActiveChannel(slug);
            }}
            onFollowUpserted={handleFollowUpserted}
            onFollowRemoved={handleFollowRemoved}
            onNotify={notify}
          />
        )}
      </Motion>

      {/* Global `@username` Quick-Action Popup & Profile Sheet */}
      <Motion kind="modal">{popupTargetUser && (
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
      )}</Motion>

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
