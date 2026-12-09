'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Flame,
  Lock,
  Hash,
  Users,
  MessageCircle,
  User as UserIcon,
  Search,
  Bell,
  Sun,
  Moon,
  Sparkles,
  TrendingUp,
  RefreshCw,
  Shield,
  ShieldAlert,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { isStaffRole } from '@/lib/rbac';
import { isProfileComplete } from '@/lib/auth-providers';
import type {
  ActiveTab,
  BlockRecord,
  Channel,
  ColorMode,
  Comment,
  DirectMessage,
  Friendship,
  GifItem,
  MessageAttachment,
  Moment,
  MomentMediaType,
  Post,
  PostAttachment,
  PostVisibility,
  PresenceStatus,
  Profile,
  ThemePaletteId,
} from '@/lib/types';
import { extractHashtags, getInterestMeta } from '@/lib/constants';
import { Avatar } from './Avatar';
import { BrandMark } from './BrandMark';
import { MomentsBar } from './MomentsBar';
import { Composer } from './Composer';
import { PostCard } from './PostCard';
import { ChannelsView } from './ChannelsView';
import { PeopleView } from './PeopleView';
import { MessagesView } from './MessagesView';
import { ProfileView } from './ProfileView';
import {
  PfpLightbox,
  ReportPostModal,
  UserActionPopup,
  UserProfileModal,
} from './UserPopups';

export function HydCircleApp() {
  const router = useRouter();

  // Theme state (persisted across all routes)
  const [palette, setPalette] = useState<ThemePaletteId>(() => {
    if (typeof window === 'undefined') return 'violet';
    try {
      const saved = localStorage.getItem('hc_palette') as ThemePaletteId | null;
      return saved && ['violet', 'coral', 'gold', 'mint'].includes(saved)
        ? saved
        : 'violet';
    } catch {
      return 'violet';
    }
  });
  const [colorMode, setColorMode] = useState<ColorMode>(() => {
    if (typeof window === 'undefined') return 'light';
    try {
      return localStorage.getItem('hc_mode') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  // Auth & loading
  const [authChecked, setAuthChecked] = useState(false);
  const [currentUser, setCurrentUser] = useState<Profile | null>(null);
  const [dbNotice, setDbNotice] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // App Data
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [friendships, setFriendships] = useState<Friendship[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [comments, setComments] = useState<Comment[]>([]);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [blocks, setBlocks] = useState<BlockRecord[]>([]);
  const [moments, setMoments] = useState<Moment[]>([]);
  const [savedPostIds, setSavedPostIds] = useState<string[]>([]);
  const [hiddenPostIds, setHiddenPostIds] = useState<string[]>([]);
  const [joinedChannelIds, setJoinedChannelIds] = useState<string[]>([]);

  // UI Navigation & Filters
  const [activeTab, setActiveTab] = useState<ActiveTab>('public');
  const [feedMode, setFeedMode] = useState<'for_you' | 'latest'>('for_you');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeChannelId, setActiveChannelId] = useState<string | null>(null);
  const [selectedPeerId, setSelectedPeerId] = useState<string | null>(null);
  const [dmDraft, setDmDraft] = useState('');
  const [showNotifications, setShowNotifications] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Modals
  const [popupUser, setPopupUser] = useState<Profile | null>(null);
  const [pfpUser, setPfpUser] = useState<Profile | null>(null);
  const [profileModalUser, setProfileModalUser] = useState<Profile | null>(null);
  const [reportingPost, setReportingPost] = useState<Post | null>(null);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3200);
  }

  useEffect(() => {
    document.documentElement.dataset.palette = palette;
    document.documentElement.dataset.theme = palette;
    document.documentElement.dataset.mode = colorMode;
    try {
      localStorage.setItem('hc_palette', palette);
      localStorage.setItem('hc_mode', colorMode);
    } catch {
      // ignore
    }
  }, [palette, colorMode]);

  const loadWorkspaceData = useCallback(async (uid: string) => {
    setRefreshing(true);
    setDbNotice(null);

    const [
      pubProfRes,
      chanRes,
      friendRes,
      postRes,
      commRes,
      msgRes,
      blockRes,
    ] = await Promise.all([
      supabase.from('public_profiles').select('*').order('created_at', { ascending: false }),
      supabase.from('channels').select('*').order('created_at', { ascending: true }),
      supabase.from('friendships').select('*'),
      supabase.from('posts').select('*').order('created_at', { ascending: false }),
      supabase.from('comments').select('*').order('created_at', { ascending: true }),
      supabase.from('messages').select('*').order('created_at', { ascending: true }),
      supabase.from('blocks').select('*'),
    ]);

    // Fallback to raw profiles table if user hasn't re-run the upgraded SQL with public_profiles view yet
    const profRes = pubProfRes.error
      ? await supabase.from('profiles').select('*').order('created_at', { ascending: false })
      : pubProfRes;

    if (profRes.error) {
      setDbNotice(
        `Supabase tables look uninitialized (${profRes.error.message}). Run supabase/schema.sql in your Supabase SQL Editor.`
      );
      setRefreshing(false);
      return;
    }

    const loadedProfiles = (profRes.data ?? []) as Profile[];
    let me = loadedProfiles.find((p) => p.id === uid) ?? null;

    // Enforce required HydCircle profile onboarding for Phone OTP & external OAuth users
    if (!me || !isProfileComplete(me)) {
      const { data: ownProfile } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', uid)
        .maybeSingle();

      const resolvedMe = (ownProfile as Profile | null) ?? me;
      if (!resolvedMe || !isProfileComplete(resolvedMe)) {
        setRefreshing(false);
        router.replace('/signup?onboarding=1');
        return;
      }
      me = resolvedMe;
    }

    // If suspended, also fetch own suspended_reason from profiles (public_profiles masks private moderation text)
    if (me?.is_suspended && !me.suspended_reason) {
      const { data: ownRow } = await supabase
        .from('profiles')
        .select('suspended_reason, suspended_at')
        .eq('id', uid)
        .maybeSingle();
      if (ownRow) {
        me = {
          ...me,
          suspended_reason: ownRow.suspended_reason ?? '',
          suspended_at: ownRow.suspended_at ?? null,
        };
      }
    }

    setProfiles(loadedProfiles);
    setCurrentUser(me);

    setChannels((chanRes.data ?? []) as Channel[]);
    setFriendships((friendRes.data ?? []) as Friendship[]);
    setPosts(
      ((postRes.data ?? []) as Post[]).map((p) => ({
        ...p,
        attachments: Array.isArray(p.attachments) ? p.attachments : [],
      }))
    );
    setComments((commRes.data ?? []) as Comment[]);
    setMessages((msgRes.data ?? []) as DirectMessage[]);
    setBlocks((blockRes.data ?? []) as BlockRecord[]);

    // Optional tables: moments, saved_posts, reports (gracefully fallback if user only ran base 8-table SQL)
    const momentsRes = await supabase
      .from('moments')
      .select('*')
      .order('created_at', { ascending: false });
    if (!momentsRes.error && momentsRes.data) {
      setMoments(momentsRes.data as Moment[]);
    } else {
      try {
        const localMoments = JSON.parse(localStorage.getItem('hc_moments') || '[]');
        if (Array.isArray(localMoments)) setMoments(localMoments);
      } catch {
        // ignore
      }
    }

    const savedRes = await supabase
      .from('saved_posts')
      .select('post_id')
      .eq('user_id', uid);
    if (!savedRes.error && savedRes.data) {
      setSavedPostIds(savedRes.data.map((r: { post_id: string }) => r.post_id));
    }

    const repRes = await supabase
      .from('reports')
      .select('post_id')
      .eq('reporter_id', uid);
    if (!repRes.error && repRes.data) {
      setHiddenPostIds((prev) =>
        Array.from(
          new Set([
            ...prev,
            ...repRes.data.map((r: { post_id: string }) => r.post_id),
          ])
        )
      );
    }

    setRefreshing(false);
  }, [router]);

  // Auth listener + initial load
  useEffect(() => {
    let active = true;

    async function bootstrap() {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!active) return;

      try {
        const savedPalette = localStorage.getItem('hc_palette') as ThemePaletteId | null;
        const savedMode = localStorage.getItem('hc_mode') as ColorMode | null;
        if (savedPalette) setPalette(savedPalette);
        if (savedMode) setColorMode(savedMode);

        const savedJoined = JSON.parse(localStorage.getItem('hc_joined_channels') || '[]');
        if (Array.isArray(savedJoined)) setJoinedChannelIds(savedJoined);

        const savedLocalBookmarks = JSON.parse(localStorage.getItem('hc_saved_posts') || '[]');
        if (Array.isArray(savedLocalBookmarks)) setSavedPostIds(savedLocalBookmarks);

        const savedHidden = JSON.parse(localStorage.getItem('hc_hidden_posts') || '[]');
        if (Array.isArray(savedHidden)) setHiddenPostIds(savedHidden);
      } catch {
        // ignore storage errors
      }

      if (session?.user) {
        await loadWorkspaceData(session.user.id);
      } else {
        setCurrentUser(null);
      }
      setAuthChecked(true);
    }

    void bootstrap();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        void loadWorkspaceData(session.user.id);
      } else {
        setCurrentUser(null);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [loadWorkspaceData]);

  // Supabase Realtime sync for posts, comments, messages & friendships
  useEffect(() => {
    if (!currentUser) return;
    const channel = supabase
      .channel('hydcircle-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'posts' },
        () => void loadWorkspaceData(currentUser.id)
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'comments' },
        () => void loadWorkspaceData(currentUser.id)
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'messages' },
        () => void loadWorkspaceData(currentUser.id)
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'friendships' },
        () => void loadWorkspaceData(currentUser.id)
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'moments' },
        () => void loadWorkspaceData(currentUser.id)
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [currentUser, loadWorkspaceData]);

  // Derived maps & sets
  const profilesById = useMemo(() => {
    const map: Record<string, Profile> = {};
    for (const p of profiles) map[p.id] = p;
    return map;
  }, [profiles]);

  const channelsById = useMemo(() => {
    const map: Record<string, Channel> = {};
    for (const c of channels) map[c.id] = c;
    return map;
  }, [channels]);

  const blockedIds = useMemo(
    () => new Set(blocks.map((b) => b.blocked_id)),
    [blocks]
  );

  const friendIds = useMemo(() => {
    const set = new Set<string>();
    if (!currentUser) return set;
    for (const f of friendships) {
      if (f.status === 'accepted') {
        set.add(f.requester_id === currentUser.id ? f.addressee_id : f.requester_id);
      }
    }
    return set;
  }, [friendships, currentUser]);

  const pendingOutgoingFriendIds = useMemo(() => {
    const set = new Set<string>();
    if (!currentUser) return set;
    for (const f of friendships) {
      if (f.status === 'pending' && f.requester_id === currentUser.id) {
        set.add(f.addressee_id);
      }
    }
    return set;
  }, [friendships, currentUser]);

  const incomingFriendRequests = useMemo(() => {
    if (!currentUser) return [];
    return friendships.filter(
      (f) => f.status === 'pending' && f.addressee_id === currentUser.id
    );
  }, [friendships, currentUser]);

  const incomingDmRequests = useMemo(() => {
    if (!currentUser) return [];
    return messages.filter(
      (m) =>
        m.receiver_id === currentUser.id &&
        m.is_request &&
        m.status === 'pending' &&
        !blockedIds.has(m.sender_id)
    );
  }, [messages, currentUser, blockedIds]);

  const notificationCount =
    incomingFriendRequests.length + incomingDmRequests.length;

  const onlineCount = useMemo(() => {
    if (!currentUser) return 0;
    const otherOnline = profiles.filter(
      (p) =>
        p.id !== currentUser.id &&
        !blockedIds.has(p.id) &&
        p.presence === 'online'
    ).length;
    return otherOnline + (currentUser.presence === 'online' ? 1 : 0);
  }, [profiles, blockedIds, currentUser]);

  const visiblePosts = useMemo(() => {
    const hiddenSet = new Set(hiddenPostIds);
    return posts.filter(
      (p) => !blockedIds.has(p.author_id) && !hiddenSet.has(p.id)
    );
  }, [posts, blockedIds, hiddenPostIds]);

  const publicFeedPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = visiblePosts.filter((p) => {
      if (p.visibility !== 'public') return false;
      if (!q) return true;
      const author = profilesById[p.author_id];
      const ch = p.channel_id ? channelsById[p.channel_id] : null;
      return (
        p.content.toLowerCase().includes(q) ||
        p.interest.toLowerCase().includes(q) ||
        (author?.username.toLowerCase().includes(q) ?? false) ||
        (ch?.slug.toLowerCase().includes(q) ?? false)
      );
    });

    if (feedMode === 'for_you' && currentUser) {
      const myInterests = new Set(currentUser.interests ?? []);
      return [...list].sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        const aMatch = myInterests.has(a.interest) ? 1 : 0;
        const bMatch = myInterests.has(b.interest) ? 1 : 0;
        if (aMatch !== bMatch) return bMatch - aMatch;
        return b.created_at.localeCompare(a.created_at);
      });
    }

    return [...list].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.created_at.localeCompare(a.created_at);
    });
  }, [visiblePosts, searchQuery, feedMode, currentUser, profilesById, channelsById]);

  const privateFeedPosts = useMemo(() => {
    if (!currentUser) return [];
    return visiblePosts
      .filter(
        (p) =>
          p.visibility === 'private' &&
          (p.author_id === currentUser.id || friendIds.has(p.author_id))
      )
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }, [visiblePosts, currentUser, friendIds]);

  const trendingTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of visiblePosts) {
      for (const tag of extractHashtags(p.content)) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
      if (p.channel_id && channelsById[p.channel_id]) {
        const slug = channelsById[p.channel_id].slug;
        counts.set(slug, (counts.get(slug) ?? 0) + 1);
      }
    }
    const sorted = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([tag]) => tag);

    return sorted.length
      ? sorted
      : ['biryani-hunt', 'hitech-jobs', 'hyd-builders', 'chai-and-cafes'];
  }, [visiblePosts, channelsById]);

  // ============================================================
  // CRUD Handlers
  // ============================================================
  async function handlePublishPost(payload: {
    content: string;
    interest: string;
    visibility: PostVisibility;
    channel_id: string | null;
    attachments: PostAttachment[];
  }) {
    if (!currentUser) return;
    if (currentUser.is_suspended) {
      showToast('Your account is suspended. Publishing posts is disabled.');
      return;
    }
    const { data, error } = await supabase
      .from('posts')
      .insert({
        author_id: currentUser.id,
        content: payload.content,
        interest: payload.interest,
        visibility: payload.visibility,
        channel_id: payload.channel_id,
        attachments: payload.attachments,
      })
      .select()
      .single();

    if (error) {
      showToast(`Could not publish post: ${error.message}`);
      return;
    }
    if (data) {
      setPosts((prev) => [data as Post, ...prev]);
      showToast(
        payload.visibility === 'private'
          ? 'Posted to Private Friends Feed!'
          : 'Published to HydCircle!'
      );
    }
  }

  async function handleUpdateAttachments(
    postId: string,
    attachments: PostAttachment[]
  ) {
    setPosts((prev) =>
      prev.map((p) => (p.id === postId ? { ...p, attachments } : p))
    );
    await supabase.from('posts').update({ attachments }).eq('id', postId);
  }

  async function handleEditPost(
    postId: string,
    updates: { content: string; interest: string; visibility: PostVisibility }
  ) {
    const { error } = await supabase
      .from('posts')
      .update({ ...updates, edited: true })
      .eq('id', postId);
    if (error) {
      showToast(error.message);
      return;
    }
    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId ? { ...p, ...updates, edited: true } : p
      )
    );
    showToast('Post updated');
  }

  async function handleTogglePin(postId: string, pinned: boolean) {
    await supabase.from('posts').update({ pinned }).eq('id', postId);
    setPosts((prev) =>
      prev.map((p) => (p.id === postId ? { ...p, pinned } : p))
    );
    showToast(pinned ? 'Post pinned to top' : 'Post unpinned');
  }

  async function handleDeletePost(postId: string) {
    const { error } = await supabase.from('posts').delete().eq('id', postId);
    if (error) {
      showToast(error.message);
      return;
    }
    setPosts((prev) => prev.filter((p) => p.id !== postId));
    showToast('Post deleted');
  }

  async function handleToggleSave(postId: string) {
    if (!currentUser) return;
    const exists = savedPostIds.includes(postId);
    const next = exists
      ? savedPostIds.filter((id) => id !== postId)
      : [...savedPostIds, postId];
    setSavedPostIds(next);
    try {
      localStorage.setItem('hc_saved_posts', JSON.stringify(next));
    } catch {
      // ignore
    }

    if (exists) {
      await supabase
        .from('saved_posts')
        .delete()
        .eq('user_id', currentUser.id)
        .eq('post_id', postId);
    } else {
      await supabase
        .from('saved_posts')
        .insert({ user_id: currentUser.id, post_id: postId });
    }
  }

  async function handleReportPost(postId: string, reason: string) {
    if (!currentUser) return;
    await supabase.from('reports').insert({
      reporter_id: currentUser.id,
      post_id: postId,
      reason,
    });
    const next = Array.from(new Set([...hiddenPostIds, postId]));
    setHiddenPostIds(next);
    try {
      localStorage.setItem('hc_hidden_posts', JSON.stringify(next));
    } catch {
      // ignore
    }
    showToast('Post reported and hidden from your feed.');
  }

  async function handleAddComment(
    postId: string,
    content: string,
    gif: GifItem | null
  ) {
    if (!currentUser) return;
    if (currentUser.is_suspended) {
      showToast('Your account is suspended. Commenting is disabled.');
      return;
    }
    const { data, error } = await supabase
      .from('comments')
      .insert({
        post_id: postId,
        author_id: currentUser.id,
        content,
        gif,
      })
      .select()
      .single();
    if (error) {
      showToast(error.message);
      return;
    }
    if (data) setComments((prev) => [...prev, data as Comment]);
  }

  async function handleEditComment(commentId: string, content: string) {
    const { error } = await supabase
      .from('comments')
      .update({ content, edited: true })
      .eq('id', commentId);
    if (error) {
      showToast(error.message);
      return;
    }
    setComments((prev) =>
      prev.map((c) =>
        c.id === commentId ? { ...c, content, edited: true } : c
      )
    );
  }

  async function handleDeleteComment(commentId: string) {
    const { error } = await supabase
      .from('comments')
      .delete()
      .eq('id', commentId);
    if (error) {
      showToast(error.message);
      return;
    }
    setComments((prev) => prev.filter((c) => c.id !== commentId));
  }

  async function handleCreateMoment(payload: {
    caption: string;
    emoji: string;
    bg_gradient: string;
    image_url?: string | null;
    media_url?: string | null;
    media_type?: MomentMediaType;
  }) {
    if (!currentUser) return;
    if (currentUser.is_suspended) {
      showToast('Your account is suspended. Posting Public Stories is disabled.');
      return;
    }
    const { data, error } = await supabase
      .from('moments')
      .insert({
        author_id: currentUser.id,
        caption: payload.caption,
        emoji: payload.emoji,
        bg_gradient: payload.bg_gradient,
        image_url: payload.image_url ?? null,
        media_url: payload.media_url ?? null,
        media_type: payload.media_type ?? '',
      })
      .select()
      .single();

    if (!error && data) {
      setMoments((prev) => [data as Moment, ...prev]);
      showToast('Public Story shared!');
      return;
    }

    // Backward-compatible retry if DB table predates media_url/media_type columns
    if (error && payload.media_type !== 'video') {
      const legacy = await supabase
        .from('moments')
        .insert({
          author_id: currentUser.id,
          caption: payload.caption,
          emoji: payload.emoji,
          bg_gradient: payload.bg_gradient,
          image_url: payload.media_url ?? payload.image_url ?? null,
        })
        .select()
        .single();
      if (!legacy.error && legacy.data) {
        setMoments((prev) => [legacy.data as Moment, ...prev]);
        showToast('Public Story shared!');
        return;
      }
    }

    // Graceful local fallback if optional `moments` table hasn't been created yet
    const localMoment: Moment = {
      id: `local-${Date.now()}`,
      author_id: currentUser.id,
      caption: payload.caption,
      emoji: payload.emoji,
      bg_gradient: payload.bg_gradient,
      image_url: payload.image_url ?? null,
      media_url: payload.media_url ?? null,
      media_type: payload.media_type ?? '',
      created_at: new Date().toISOString(),
    };
    const next = [localMoment, ...moments];
    setMoments(next);
    try {
      localStorage.setItem('hc_moments', JSON.stringify(next));
    } catch {
      // ignore
    }
    showToast('Public Story shared!');
  }

  async function handleDeleteMoment(id: string) {
    if (!id.startsWith('local-')) {
      await supabase.from('moments').delete().eq('id', id);
    }
    const next = moments.filter((m) => m.id !== id);
    setMoments(next);
    try {
      localStorage.setItem('hc_moments', JSON.stringify(next));
    } catch {
      // ignore
    }
  }

  async function handleCreateChannel(payload: {
    slug: string;
    interest: string;
    description: string;
  }) {
    if (!currentUser) return;
    const { data, error } = await supabase
      .from('channels')
      .insert({ ...payload, created_by: currentUser.id })
      .select()
      .single();
    if (error) throw new Error(error.message);
    if (data) {
      const created = data as Channel;
      setChannels((prev) => [...prev, created]);
      handleToggleJoinChannel(created.id);
      setActiveChannelId(created.id);
      showToast(`Created #${created.slug}!`);
    }
  }

  function handleToggleJoinChannel(id: string) {
    setJoinedChannelIds((prev) => {
      const next = prev.includes(id)
        ? prev.filter((x) => x !== id)
        : [...prev, id];
      try {
        localStorage.setItem('hc_joined_channels', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }

  async function handleSendFriendRequest(targetId: string) {
    if (!currentUser) return;
    const { data, error } = await supabase
      .from('friendships')
      .insert({
        requester_id: currentUser.id,
        addressee_id: targetId,
        status: 'pending',
      })
      .select()
      .single();
    if (error) {
      showToast(error.message);
      return;
    }
    if (data) {
      setFriendships((prev) => [...prev, data as Friendship]);
      showToast('Friend request sent!');
    }
  }

  async function handleRespondFriendRequest(
    friendshipId: string,
    accept: boolean
  ) {
    if (accept) {
      const { error } = await supabase
        .from('friendships')
        .update({ status: 'accepted' })
        .eq('id', friendshipId);
      if (error) return showToast(error.message);
      setFriendships((prev) =>
        prev.map((f) =>
          f.id === friendshipId ? { ...f, status: 'accepted' } : f
        )
      );
      showToast('You are now Friends!');
    } else {
      await supabase.from('friendships').delete().eq('id', friendshipId);
      setFriendships((prev) => prev.filter((f) => f.id !== friendshipId));
      showToast('Request declined');
    }
  }

  async function handleSendMessage(
    receiverId: string,
    content: string,
    attachment: MessageAttachment | null
  ) {
    if (!currentUser) return;
    if (currentUser.is_suspended) {
      showToast('Your account is suspended. Sending DMs is disabled.');
      return;
    }
    const receiver = profilesById[receiverId];
    const isFriend = friendIds.has(receiverId);
    const alreadyAcceptedThread = messages.some(
      (m) =>
        m.status === 'accepted' &&
        ((m.sender_id === currentUser.id && m.receiver_id === receiverId) ||
          (m.sender_id === receiverId && m.receiver_id === currentUser.id))
    );

    const needsRequest =
      !isFriend &&
      !alreadyAcceptedThread &&
      (receiver?.dm_policy !== 'everyone');

    const { data, error } = await supabase
      .from('messages')
      .insert({
        sender_id: currentUser.id,
        receiver_id: receiverId,
        content,
        attachment,
        is_request: needsRequest,
        status: needsRequest ? 'pending' : 'accepted',
      })
      .select()
      .single();

    if (error) {
      showToast(error.message);
      return;
    }
    if (data) setMessages((prev) => [...prev, data as DirectMessage]);
  }

  async function handleRespondDmRequest(senderId: string, accept: boolean) {
    if (!currentUser) return;
    const nextStatus = accept ? 'accepted' : 'declined';
    const { error } = await supabase
      .from('messages')
      .update({ status: nextStatus, is_request: false })
      .eq('sender_id', senderId)
      .eq('receiver_id', currentUser.id)
      .eq('status', 'pending');

    if (error) return showToast(error.message);
    setMessages((prev) =>
      prev.map((m) =>
        m.sender_id === senderId &&
        m.receiver_id === currentUser.id &&
        m.status === 'pending'
          ? { ...m, status: nextStatus, is_request: false }
          : m
      )
    );
    showToast(accept ? 'DM request accepted!' : 'DM request declined');
  }

  async function handleUpdateProfile(updates: Partial<Profile>) {
    if (!currentUser) return;
    const { error } = await supabase
      .from('profiles')
      .update(updates)
      .eq('id', currentUser.id);
    if (error) {
      showToast(error.message);
      return;
    }
    const updated = { ...currentUser, ...updates };
    setCurrentUser(updated);
    setProfiles((prev) =>
      prev.map((p) => (p.id === currentUser.id ? updated : p))
    );
  }

  async function handleBlockUser(targetId: string) {
    if (!currentUser) return;
    const { error } = await supabase.from('blocks').insert({
      blocker_id: currentUser.id,
      blocked_id: targetId,
    });
    if (error) return showToast(error.message);
    setBlocks((prev) => [
      ...prev,
      { blocker_id: currentUser.id, blocked_id: targetId },
    ]);
    showToast('User blocked. Their posts & messages are hidden.');
  }

  async function handleUnblockUser(blockedId: string) {
    if (!currentUser) return;
    await supabase
      .from('blocks')
      .delete()
      .eq('blocker_id', currentUser.id)
      .eq('blocked_id', blockedId);
    setBlocks((prev) => prev.filter((b) => b.blocked_id !== blockedId));
    showToast('User unblocked');
  }

  function openDmWith(profile: Profile, prefill = '') {
    setSelectedPeerId(profile.id);
    if (prefill) setDmDraft(prefill);
    setActiveTab('messages');
  }

  async function handleBrandRefresh() {
    if (!currentUser) return;
    setActiveTab('public');
    setActiveChannelId(null);
    setSearchQuery('');
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    await loadWorkspaceData(currentUser.id);
    showToast('Feed refreshed!');
  }

  function renderPostCard(post: Post) {
    if (!currentUser) return null;
    const postComments = comments.filter(
      (c) => c.post_id === post.id && !blockedIds.has(c.author_id)
    );
    return (
      <PostCard
        key={post.id}
        post={post}
        author={profilesById[post.author_id]}
        channel={post.channel_id ? channelsById[post.channel_id] : null}
        currentUser={currentUser}
        comments={postComments}
        profilesById={profilesById}
        isSaved={savedPostIds.includes(post.id)}
        onToggleSave={handleToggleSave}
        onSelectUser={(p) => setPopupUser(p)}
        onSelectChannel={(chId) => {
          setActiveChannelId(chId);
          setActiveTab('channels');
        }}
        onRequestReferral={(author, role, company) =>
          openDmWith(
            author,
            `Hi @${author.username}! I saw your referral post for ${role} at ${company} on HydCircle. Could you please refer me?`
          )
        }
        onUpdateAttachments={handleUpdateAttachments}
        onEditPost={handleEditPost}
        onTogglePin={handleTogglePin}
        onDeletePost={handleDeletePost}
        onReportPost={(p) => setReportingPost(p)}
        onAddComment={handleAddComment}
        onEditComment={handleEditComment}
        onDeleteComment={handleDeleteComment}
      />
    );
  }

  // ============================================================
  // Loading / Signed-Out Landing Screen
  // ============================================================
  if (!authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--hc-bg)] text-[var(--hc-muted)] text-sm">
        Loading HydCircle...
      </div>
    );
  }

  if (!currentUser) {
    return (
      <main className="min-h-screen bg-[var(--hc-bg)] text-[var(--hc-text)] flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-lg bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-3xl p-8 text-center space-y-5 shadow-sm">
          <div className="w-44 h-44 mx-auto flex items-center justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/hydcircle-logo.png"
              alt="HydCircle — Hyderabad's Live Community"
              className="w-full h-full object-contain hc-logo-img"
            />
          </div>
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-1 rounded-full bg-[var(--hc-accent-soft)] text-[var(--hc-accent)]">
              <Sparkles className="w-3.5 h-3.5" /> Hyderabad&apos;s Live Community
            </span>
            <h1 className="text-3xl font-extrabold tracking-tight">
              Welcome to HydCircle
            </h1>
            <p className="text-sm text-[var(--hc-muted)] leading-relaxed">
              Connect with Hyderabad techies, AI builders, startups, foodies, and gamers. Share biryani finds, request HITEC referrals, squad up for gaming, and keep a private circle for real Friends.
            </p>
          </div>

          {dbNotice && (
            <div className="text-left text-xs p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-500">
              {dbNotice}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5 text-left text-xs">
            <div className="p-3 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)]">
              <p className="font-bold">🍛 Public &amp; Private Feeds</p>
              <p className="text-[var(--hc-muted)] mt-0.5">
                Interest-ranked For You feed + Friends-only circle.
              </p>
            </div>
            <div className="p-3 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)]">
              <p className="font-bold">💼 Structured Cards</p>
              <p className="text-[var(--hc-muted)] mt-0.5">
                Job referrals, LFG squads, food ratings, meetups &amp; polls.
              </p>
            </div>
            <div className="p-3 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)]">
              <p className="font-bold">🔒 Privacy First</p>
              <p className="text-[var(--hc-muted)] mt-0.5">
                Private real name, DM requests, RLS-backed privacy.
              </p>
            </div>
            <div className="p-3 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)]">
              <p className="font-bold">🎙️ Rich Media &amp; DMs</p>
              <p className="text-[var(--hc-muted)] mt-0.5">
                Voice notes, GIFs, files, folders &amp; Friend calls.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
            <Link
              href="/signup"
              className="flex-1 py-3 rounded-xl bg-[var(--hc-accent)] text-white text-sm font-semibold hover:opacity-90 transition"
            >
              Join HydCircle / Log In
            </Link>
          </div>
        </div>
      </main>
    );
  }

  // ============================================================
  // Authenticated HydCircle App Shell
  // ============================================================
  const navItems: {
    id: ActiveTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }[] = [
    { id: 'public', label: 'Public Feed', icon: <Flame className="w-4 h-4" /> },
    { id: 'private', label: 'Private Feed', icon: <Lock className="w-4 h-4" /> },
    { id: 'channels', label: 'Channels', icon: <Hash className="w-4 h-4" /> },
    {
      id: 'people',
      label: 'People',
      icon: <Users className="w-4 h-4" />,
      badge: incomingFriendRequests.length || undefined,
    },
    {
      id: 'messages',
      label: 'Messages',
      icon: <MessageCircle className="w-4 h-4" />,
      badge: incomingDmRequests.length || undefined,
    },
    { id: 'profile', label: 'Profile', icon: <UserIcon className="w-4 h-4" /> },
  ];

  const myPosts = posts
    .filter((p) => p.author_id === currentUser.id)
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.created_at.localeCompare(a.created_at);
    });

  const savedPostsList = visiblePosts.filter((p) => savedPostIds.includes(p.id));
  const blockedProfiles = blocks
    .map((b) => profilesById[b.blocked_id])
    .filter((p): p is Profile => Boolean(p));

  return (
    <div className="min-h-screen bg-[var(--hc-bg)] text-[var(--hc-text)] pb-[calc(5.25rem+env(safe-area-inset-bottom))] lg:pb-6 overflow-x-clip">
      {/* Top Sticky Header */}
      <header className="sticky top-0 z-30 bg-[var(--hc-surface)]/90 backdrop-blur-md border-b border-[var(--hc-border)]">
        <div className="max-w-6xl mx-auto px-3 sm:px-4 h-15 flex items-center justify-between gap-1.5 sm:gap-3">
          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 shrink-0">
            <button
              type="button"
              onClick={() => void handleBrandRefresh()}
              title="Back to Public Feed & refresh"
              aria-label="HydCircle home and refresh Public Feed"
              className="flex items-center cursor-pointer shrink-0 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--hc-accent)]"
            >
              <BrandMark />
            </button>
            <span
              data-testid="online-counter"
              title="Live members currently online"
              className="hc-online-pill inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full text-[10px] sm:text-[11px] font-semibold shrink-0 select-none"
            >
              <span className="relative flex h-2 w-2" aria-hidden="true">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
              </span>
              <span>{onlineCount} online</span>
            </span>
          </div>

          {/* Search bar */}
          <div className="flex-1 max-w-md relative hidden sm:block">
            <Search className="w-4 h-4 text-[var(--hc-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (activeTab !== 'public') setActiveTab('public');
              }}
              placeholder="Search posts, #channels, @usernames..."
              className="w-full rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] pl-9 pr-3 py-1.5 text-xs outline-none focus:border-[var(--hc-accent)]"
            />
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {isStaffRole(currentUser.role) && !currentUser.is_suspended && (
              <Link
                href="/admin"
                title="Open HydCircle Admin Portal"
                className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-[var(--hc-accent-soft)] text-[var(--hc-accent)] border border-[var(--hc-accent-border)] hover:opacity-90 transition"
              >
                <Shield className="w-3.5 h-3.5" />
                Admin
              </Link>
            )}
            <Link
              href="/messages"
              className="hidden sm:inline-flex px-3 py-1.5 rounded-xl text-xs font-semibold text-[var(--hc-muted)] hover:text-[var(--hc-accent)] hover:bg-[var(--hc-surface-2)] transition"
            >
              DMs
            </Link>
            <button
              type="button"
              onClick={() => void loadWorkspaceData(currentUser.id)}
              title="Refresh feed"
              className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl hover:bg-[var(--hc-surface-2)] text-[var(--hc-muted)] cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() =>
                setColorMode((m) => (m === 'dark' ? 'light' : 'dark'))
              }
              title="Toggle dark mode"
              className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl hover:bg-[var(--hc-surface-2)] text-[var(--hc-muted)] cursor-pointer"
            >
              {colorMode === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>

            {/* Notification Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowNotifications((v) => !v)}
                className="relative min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl hover:bg-[var(--hc-surface-2)] text-[var(--hc-muted)] cursor-pointer"
                title="Notifications"
              >
                <Bell className="w-4 h-4" />
                {notificationCount > 0 && (
                  <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                    {notificationCount}
                  </span>
                )}
              </button>

              {showNotifications && (
                <div className="absolute right-0 mt-2 w-72 bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-2xl p-3 shadow-xl space-y-2 z-40">
                  <p className="text-xs font-bold">Notifications</p>
                  {notificationCount === 0 ? (
                    <p className="text-xs text-[var(--hc-muted)] py-2">
                      You&apos;re all caught up!
                    </p>
                  ) : (
                    <div className="space-y-1.5 text-xs">
                      {incomingFriendRequests.map((req) => (
                        <button
                          key={req.id}
                          type="button"
                          onClick={() => {
                            setShowNotifications(false);
                            setActiveTab('people');
                          }}
                          className="w-full text-left p-2 rounded-xl bg-[var(--hc-surface-2)] hover:border-[var(--hc-accent)] border border-transparent cursor-pointer"
                        >
                          👤 <strong>@{profilesById[req.requester_id]?.username}</strong> sent a Friend Request
                        </button>
                      ))}
                      {incomingDmRequests.map((dm) => (
                        <button
                          key={dm.id}
                          type="button"
                          onClick={() => {
                            setShowNotifications(false);
                            setSelectedPeerId(dm.sender_id);
                            setActiveTab('messages');
                          }}
                          className="w-full text-left p-2 rounded-xl bg-[var(--hc-surface-2)] hover:border-[var(--hc-accent)] border border-transparent cursor-pointer"
                        >
                          💬 DM request from <strong>@{profilesById[dm.sender_id]?.username}</strong>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className="flex items-center gap-2 pl-1 pr-2 py-1 rounded-xl hover:bg-[var(--hc-surface-2)] cursor-pointer"
            >
              <Avatar profile={currentUser} size="xs" showPresence />
              <span className="text-xs font-semibold hidden md:inline">
                @{currentUser.username}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main 3-Column Layout */}
      <div className="max-w-6xl mx-auto px-4 pt-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Sidebar Nav (Desktop) */}
        <aside className="hidden lg:block lg:col-span-3 space-y-4">
          <nav className="bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-2xl p-2 space-y-1 sticky top-20">
            {navItems.map((item) => {
              if (item.id === 'messages') {
                return (
                  <Link
                    key={item.id}
                    href="/messages"
                    className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition text-[var(--hc-muted)] hover:text-[var(--hc-text)] hover:bg-[var(--hc-surface-2)]"
                  >
                    <span className="flex items-center gap-2.5">
                      {item.icon}
                      {item.label}
                    </span>
                    {item.badge != null && (
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500 text-white">
                        {item.badge}
                      </span>
                    )}
                  </Link>
                );
              }
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    if (item.id !== 'channels') setActiveChannelId(null);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                    active
                      ? 'bg-[var(--hc-accent)] text-white shadow-xs'
                      : 'text-[var(--hc-muted)] hover:text-[var(--hc-text)] hover:bg-[var(--hc-surface-2)]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    {item.icon}
                    {item.label}
                  </span>
                  {item.badge != null && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                        active
                          ? 'bg-white/25 text-white'
                          : 'bg-rose-500 text-white'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}

            <div className="pt-3 mt-2 border-t border-[var(--hc-border)] px-2 space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--hc-muted)] flex items-center gap-1">
                <TrendingUp className="w-3.5 h-3.5 text-[var(--hc-accent)]" />
                Trending Tags
              </p>
              <div className="flex flex-wrap gap-1.5">
                {trendingTags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => {
                      setSearchQuery(tag);
                      setActiveTab('public');
                    }}
                    className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[var(--hc-surface-2)] border border-[var(--hc-border)] hover:border-[var(--hc-accent)] text-[var(--hc-accent)] cursor-pointer"
                  >
                    #{tag}
                  </button>
                ))}
              </div>
            </div>
          </nav>
        </aside>

        {/* Center Main Content */}
        <main className="lg:col-span-6 space-y-4 min-w-0">
          {dbNotice && (
            <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-500">
              {dbNotice}
            </div>
          )}

          {currentUser.is_suspended && (
            <div
              role="alert"
              data-testid="suspended-banner"
              className="p-4 rounded-2xl bg-rose-500/12 border border-rose-500/35 text-rose-600 [html[data-mode=dark]_&]:text-rose-300 flex items-start gap-3"
            >
              <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5 text-rose-500" />
              <div className="space-y-1 text-xs">
                <p className="font-bold text-sm">Account Suspended</p>
                <p className="leading-relaxed">
                  Creating posts, Public Stories, comments, and direct messages is currently disabled on your account.
                </p>
                {currentUser.suspended_reason && (
                  <p className="font-medium">
                    Reason: {currentUser.suspended_reason}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* PUBLIC FEED */}
          {activeTab === 'public' && (
            <>
              <MomentsBar
                currentUser={currentUser}
                moments={moments.filter((m) => !blockedIds.has(m.author_id))}
                profilesById={profilesById}
                onCreateMoment={handleCreateMoment}
                onDeleteMoment={handleDeleteMoment}
                onSelectUser={(p) => setPopupUser(p)}
                onNotify={showToast}
              />

              {!currentUser.is_suspended && (
                <Composer
                  currentUser={currentUser}
                  visibility="public"
                  channels={channels}
                  onPublish={handlePublishPost}
                  onNotify={showToast}
                />
              )}

              {/* For You / Latest + Mobile Search */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex rounded-xl bg-[var(--hc-surface)] border border-[var(--hc-border)] p-1 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setFeedMode('for_you')}
                    className={`px-3 py-1 rounded-lg cursor-pointer ${
                      feedMode === 'for_you'
                        ? 'bg-[var(--hc-accent)] text-white'
                        : 'text-[var(--hc-muted)]'
                    }`}
                  >
                    For You
                  </button>
                  <button
                    type="button"
                    onClick={() => setFeedMode('latest')}
                    className={`px-3 py-1 rounded-lg cursor-pointer ${
                      feedMode === 'latest'
                        ? 'bg-[var(--hc-accent)] text-white'
                        : 'text-[var(--hc-muted)]'
                    }`}
                  >
                    Latest
                  </button>
                </div>

                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="text-xs text-[var(--hc-accent)] font-semibold hover:underline cursor-pointer"
                  >
                    Clear search &ldquo;{searchQuery}&rdquo;
                  </button>
                )}
              </div>

              {publicFeedPosts.length === 0 ? (
                <div className="bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-2xl p-8 text-center space-y-1">
                  <p className="text-sm font-bold">No public posts yet</p>
                  <p className="text-xs text-[var(--hc-muted)]">
                    Be the first to share a biryani spot, job referral, meetup, or poll with Hyderabad!
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {publicFeedPosts.map(renderPostCard)}
                </div>
              )}
            </>
          )}

          {/* PRIVATE FEED (Opens straight into composer — no friends list at top!) */}
          {activeTab === 'private' && (
            <>
              {!currentUser.is_suspended && (
                <Composer
                  currentUser={currentUser}
                  visibility="private"
                  channels={channels}
                  placeholder="Share a private update strictly with your accepted Friends..."
                  onPublish={handlePublishPost}
                  onNotify={showToast}
                />
              )}

              {privateFeedPosts.length === 0 ? (
                <div className="bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-2xl p-8 text-center space-y-2">
                  <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center mx-auto">
                    <Lock className="w-5 h-5" />
                  </div>
                  <p className="text-sm font-bold">Your Friends-Only Private Feed</p>
                  <p className="text-xs text-[var(--hc-muted)] max-w-sm mx-auto">
                    Only you and accepted Friends can see posts shared here (enforced by Supabase RLS). Manage Friends in the People tab.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {privateFeedPosts.map(renderPostCard)}
                </div>
              )}
            </>
          )}

          {/* CHANNELS */}
          {activeTab === 'channels' && (
            <ChannelsView
              currentUser={currentUser}
              channels={channels}
              joinedChannelIds={joinedChannelIds}
              activeChannelId={activeChannelId}
              posts={visiblePosts.filter((p) => p.visibility === 'public')}
              onSelectChannel={setActiveChannelId}
              onToggleJoin={handleToggleJoinChannel}
              onCreateChannel={handleCreateChannel}
              onPublishPost={handlePublishPost}
              renderPost={renderPostCard}
            />
          )}

          {/* PEOPLE & FRIENDS */}
          {activeTab === 'people' && (
            <PeopleView
              currentUser={currentUser}
              profiles={profiles}
              friendships={friendships}
              blockedIds={blockedIds}
              onUpdatePresence={(presence: PresenceStatus) =>
                handleUpdateProfile({ presence })
              }
              onUpdateStatusToday={(status_today: string) =>
                handleUpdateProfile({ status_today })
              }
              onSendFriendRequest={handleSendFriendRequest}
              onRespondFriendRequest={handleRespondFriendRequest}
              onMessageUser={(p) => openDmWith(p)}
              onSelectUser={(p) => setPopupUser(p)}
            />
          )}

          {/* MESSAGES */}
          {activeTab === 'messages' && (
            <MessagesView
              currentUser={currentUser}
              profilesById={profilesById}
              messages={messages}
              friendIds={friendIds}
              blockedIds={blockedIds}
              selectedPeerId={selectedPeerId}
              draftText={dmDraft}
              onSelectPeer={setSelectedPeerId}
              onClearDraft={() => setDmDraft('')}
              onSendMessage={handleSendMessage}
              onRespondRequest={handleRespondDmRequest}
              onSelectUser={(p) => setPopupUser(p)}
              onNotify={showToast}
            />
          )}

          {/* OWN PROFILE & SETTINGS */}
          {activeTab === 'profile' && (
            <ProfileView
              currentUser={currentUser}
              myPosts={myPosts}
              savedPosts={savedPostsList}
              blockedProfiles={blockedProfiles}
              palette={palette}
              colorMode={colorMode}
              onChangePalette={setPalette}
              onToggleColorMode={() =>
                setColorMode((m) => (m === 'dark' ? 'light' : 'dark'))
              }
              onUpdateProfile={handleUpdateProfile}
              onUnblock={handleUnblockUser}
              onSignOut={async () => {
                await supabase.auth.signOut();
                setCurrentUser(null);
              }}
              renderPost={renderPostCard}
              onNotify={showToast}
            />
          )}
        </main>

        {/* Right Info Sidebar (Desktop) */}
        <aside className="hidden lg:block lg:col-span-3 space-y-4">
          <div className="bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-2xl p-4 space-y-3 sticky top-20">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--hc-muted)]">
                Your Interests
              </h3>
              <button
                type="button"
                onClick={() => setActiveTab('profile')}
                className="text-[11px] font-semibold text-[var(--hc-accent)] hover:underline cursor-pointer"
              >
                Edit
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(currentUser.interests ?? []).map((id) => {
                const meta = getInterestMeta(id);
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setSearchQuery(id);
                      setActiveTab('public');
                    }}
                    className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--hc-surface-2)] border border-[var(--hc-border)] hover:border-[var(--hc-accent)] cursor-pointer"
                  >
                    {meta.emoji} {meta.label}
                  </button>
                );
              })}
            </div>

            <div className="pt-3 border-t border-[var(--hc-border)] space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--hc-muted)]">
                  Active Channels
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveTab('channels')}
                  className="text-[11px] font-semibold text-[var(--hc-accent)] hover:underline cursor-pointer"
                >
                  See all
                </button>
              </div>
              <div className="space-y-1">
                {channels.slice(0, 5).map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => {
                      setActiveChannelId(ch.id);
                      setActiveTab('channels');
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-xl hover:bg-[var(--hc-surface-2)] text-xs font-medium flex items-center justify-between cursor-pointer"
                  >
                    <span className="text-[var(--hc-accent)] font-semibold truncate">
                      #{ch.slug}
                    </span>
                    <span className="text-[10px] text-[var(--hc-muted)]">
                      {posts.filter((p) => p.channel_id === ch.id).length}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[var(--hc-surface)]/95 backdrop-blur-md border-t border-[var(--hc-border)] px-1 sm:px-2 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] flex items-center justify-between gap-0.5">
        {navItems.map((item) => {
          if (item.id === 'messages') {
            return (
              <Link
                key={item.id}
                href="/messages"
                className="relative flex-1 min-w-0 min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-1 sm:px-2 py-1 rounded-xl text-[10px] font-semibold text-[var(--hc-muted)]"
              >
                {item.icon}
                <span className="truncate max-w-full">{item.label.split(' ')[0]}</span>
                {item.badge != null && (
                  <span className="absolute top-0.5 right-1 w-3.5 h-3.5 rounded-full bg-rose-500 text-white text-[9px] flex items-center justify-center">
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          }
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                if (item.id !== 'channels') setActiveChannelId(null);
              }}
              className={`relative flex-1 min-w-0 min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-1 sm:px-2 py-1 rounded-xl text-[10px] font-semibold cursor-pointer ${
                active ? 'text-[var(--hc-accent)]' : 'text-[var(--hc-muted)]'
              }`}
            >
              {item.icon}
              <span className="truncate max-w-full">{item.label.split(' ')[0]}</span>
              {item.badge != null && (
                <span className="absolute top-0.5 right-1 w-3.5 h-3.5 rounded-full bg-rose-500 text-white text-[9px] flex items-center justify-center">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      {popupUser && (
        <UserActionPopup
          profile={popupUser}
          currentUserId={currentUser.id}
          isFriend={friendIds.has(popupUser.id)}
          isPendingOut={pendingOutgoingFriendIds.has(popupUser.id)}
          onClose={() => setPopupUser(null)}
          onViewPfp={() => {
            setPfpUser(popupUser);
            setPopupUser(null);
          }}
          onViewProfile={() => {
            setProfileModalUser(popupUser);
            setPopupUser(null);
          }}
          onSendFriendRequest={() => handleSendFriendRequest(popupUser.id)}
          onMessage={() => openDmWith(popupUser)}
          onBlock={() => handleBlockUser(popupUser.id)}
          onToast={showToast}
        />
      )}

      {pfpUser && (
        <PfpLightbox profile={pfpUser} onClose={() => setPfpUser(null)} />
      )}

      {profileModalUser && (
        <UserProfileModal
          profile={profileModalUser}
          currentUserId={currentUser.id}
          isFriend={friendIds.has(profileModalUser.id)}
          posts={visiblePosts}
          onClose={() => setProfileModalUser(null)}
          onSendFriendRequest={() =>
            handleSendFriendRequest(profileModalUser.id)
          }
          onMessage={() => openDmWith(profileModalUser)}
          renderPost={renderPostCard}
        />
      )}

      {reportingPost && (
        <ReportPostModal
          post={reportingPost}
          onClose={() => setReportingPost(null)}
          onSubmit={handleReportPost}
        />
      )}

      {/* Toast Banner */}
      {toast && (
        <div className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] lg:bottom-6 right-4 z-50 max-w-[calc(100vw-2rem)] px-4 py-2.5 rounded-xl bg-[var(--hc-text)] text-[var(--hc-bg)] text-xs font-semibold shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}
