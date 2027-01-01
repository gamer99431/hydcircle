'use client';

import type { SupabaseClient } from '@supabase/supabase-js';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  fetchChatThreadPreferences,
  fetchConversationReactions,
  persistMessageReactionToggle,
  readLocalChatPreferences,
  readLocalMessageReactions,
  upsertChatThreadPreference,
} from './chatExperienceService';
import {
  CHAT_SEARCH_DEBOUNCE_MS,
  aggregateMessageReactions,
  createDefaultThreadPreference,
  filterInboxThreadsAndUsers,
  getChatThemeMeta,
  partitionAndSortInboxThreads,
  toggleMessageReactionInList,
} from './chatExperienceUtils';
import {
  DOUBLE_TAP_HEART_EMOJI,
  type AggregatedMessageReaction,
  type ChatLabelId,
  type ChatStorageLike,
  type ChatThemeId,
  type ChatThemeMeta,
  type ChatThreadPreference,
  type InboxPeerCandidate,
  type InboxThreadItem,
  type MessageReaction,
} from './types';

export interface UseChatExperienceOptions {
  currentUserId: string;
  threads: readonly InboxThreadItem[];
  users?: readonly InboxPeerCandidate[];
  blockedUserIds?: ReadonlySet<string>;
  activeConversationId?: string | null;
  isLocalPreview?: boolean;
  supabaseClient?: Pick<SupabaseClient, 'from'>;
  storage?: ChatStorageLike | null;
  debounceMs?: number;
  onBlockPeer?: (partnerId: string, username: string) => void;
  onMarkConversationRead?: (conversationId: string) => void;
  onNotify?: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export interface UseChatExperienceResult {
  preferencesByConversationId: Record<string, ChatThreadPreference>;
  reactions: MessageReaction[];
  inboxFolder: 'active' | 'restricted';
  setInboxFolder: (folder: 'active' | 'restricted') => void;
  searchInput: string;
  debouncedSearchQuery: string;
  setSearchInput: (value: string) => void;
  clearSearch: () => void;
  activeThreads: InboxThreadItem[];
  restrictedThreads: InboxThreadItem[];
  visibleThreads: InboxThreadItem[];
  matchedUsers: InboxPeerCandidate[];
  unlockedConversationIds: ReadonlySet<string>;
  isConversationLockedForSession: (conversationId: string) => boolean;
  unlockConversationForSession: (conversationId: string) => void;
  getThreadPreference: (conversationId: string) => ChatThreadPreference;
  getChatTheme: (conversationId?: string | null) => ChatThemeMeta;
  togglePin: (conversationId: string) => void;
  toggleMute: (conversationId: string) => void;
  toggleMarkUnread: (conversationId: string) => void;
  clearMarkedUnread: (conversationId: string) => void;
  setChatTheme: (conversationId: string, themeId: ChatThemeId) => void;
  setChatLabel: (conversationId: string, label: ChatLabelId | null) => void;
  toggleRestrict: (conversationId: string) => void;
  toggleLockChat: (conversationId: string) => void;
  toggleBlockChat: (
    conversationId: string,
    partner?: { id: string; username: string }
  ) => void;
  softDeleteChat: (conversationId: string) => void;
  restoreDeletedChat: (conversationId: string) => void;
  getMessageReactions: (messageId: string) => AggregatedMessageReaction[];
  toggleMessageReaction: (
    conversationId: string,
    messageId: string,
    emoji?: string
  ) => void;
  toggleDoubleTapHeart: (conversationId: string, messageId: string) => void;
}

export function useChatExperience(
  options: UseChatExperienceOptions
): UseChatExperienceResult {
  const {
    currentUserId,
    threads,
    users = [],
    blockedUserIds,
    activeConversationId = null,
    isLocalPreview = false,
    supabaseClient,
    storage,
    debounceMs = CHAT_SEARCH_DEBOUNCE_MS,
    onBlockPeer,
    onMarkConversationRead,
    onNotify,
  } = options;

  const [preferencesByConversationId, setPreferencesByConversationId] =
    useState<Record<string, ChatThreadPreference>>(() =>
      readLocalChatPreferences(storage, currentUserId)
    );
  const [reactions, setReactions] = useState<MessageReaction[]>(() =>
    readLocalMessageReactions(storage)
  );
  const [inboxFolder, setInboxFolder] = useState<'active' | 'restricted'>(
    'active'
  );
  const [searchInput, setSearchInputState] = useState('');
  const [debouncedQueryState, setDebouncedQueryState] = useState('');
  const [unlockedIds, setUnlockedIds] = useState<Set<string>>(() => new Set());
  const [readBaselines, setReadBaselines] = useState<Record<string, number>>(
    {}
  );

  const prefsRef = useRef(preferencesByConversationId);
  const reactionsRef = useRef(reactions);

  useEffect(() => {
    prefsRef.current = preferencesByConversationId;
  }, [preferencesByConversationId]);

  useEffect(() => {
    reactionsRef.current = reactions;
  }, [reactions]);

  // Debounce non-empty inbox search by 220ms; clearing resets immediately.
  useEffect(() => {
    const trimmed = searchInput.trim();
    if (!trimmed) return;
    const timer = setTimeout(() => {
      setDebouncedQueryState(trimmed);
    }, debounceMs);
    return () => clearTimeout(timer);
  }, [debounceMs, searchInput]);

  const debouncedSearchQuery = searchInput.trim() ? debouncedQueryState : '';

  const setSearchInput = useCallback(
    (value: string) => {
      setSearchInputState(value);
      if (!value.trim() || debounceMs <= 0) {
        setDebouncedQueryState(value.trim());
      }
    },
    [debounceMs]
  );

  const clearSearch = useCallback(() => {
    setSearchInputState('');
    setDebouncedQueryState('');
  }, []);

  // Load persisted thread preferences from Supabase on mount / user switch.
  useEffect(() => {
    if (!currentUserId) return;
    let active = true;
    void fetchChatThreadPreferences({
      userId: currentUserId,
      supabaseClient,
      storage,
      isLocalPreview,
    }).then((loaded) => {
      if (!active) return;
      setPreferencesByConversationId((prev) => ({ ...prev, ...loaded }));
    });
    return () => {
      active = false;
    };
  }, [currentUserId, isLocalPreview, storage, supabaseClient]);

  // Load message reactions for the active conversation.
  useEffect(() => {
    if (!activeConversationId) return;
    let active = true;
    void fetchConversationReactions({
      conversationId: activeConversationId,
      supabaseClient,
      storage,
      isLocalPreview,
    }).then((convReactions) => {
      if (!active) return;
      setReactions((prev) => {
        const others = prev.filter(
          (r) => r.conversationId !== activeConversationId
        );
        return [...others, ...convReactions];
      });
    });
    return () => {
      active = false;
    };
  }, [activeConversationId, isLocalPreview, storage, supabaseClient]);

  const getThreadPreference = useCallback(
    (conversationId: string): ChatThreadPreference => {
      return (
        prefsRef.current[conversationId] ??
        preferencesByConversationId[conversationId] ??
        createDefaultThreadPreference(currentUserId, conversationId)
      );
    },
    [currentUserId, preferencesByConversationId]
  );

  const updatePreference = useCallback(
    (
      conversationId: string,
      updater: (current: ChatThreadPreference) => ChatThreadPreference
    ): ChatThreadPreference => {
      const base =
        prefsRef.current[conversationId] ??
        createDefaultThreadPreference(currentUserId, conversationId);
      const next: ChatThreadPreference = {
        ...updater(base),
        userId: currentUserId,
        conversationId,
        updatedAt: new Date().toISOString(),
      };
      prefsRef.current = { ...prefsRef.current, [conversationId]: next };
      setPreferencesByConversationId((prev) => ({
        ...prev,
        [conversationId]: next,
      }));
      void upsertChatThreadPreference({
        preference: next,
        supabaseClient,
        storage,
        isLocalPreview,
      });
      return next;
    },
    [currentUserId, isLocalPreview, storage, supabaseClient]
  );

  const togglePin = useCallback(
    (conversationId: string) => {
      const updated = updatePreference(conversationId, (curr) => ({
        ...curr,
        isPinned: !curr.isPinned,
      }));
      onNotify?.(
        updated.isPinned ? 'Conversation pinned.' : 'Conversation unpinned.',
        'info'
      );
    },
    [onNotify, updatePreference]
  );

  const toggleMute = useCallback(
    (conversationId: string) => {
      const updated = updatePreference(conversationId, (curr) => ({
        ...curr,
        isMuted: !curr.isMuted,
      }));
      onNotify?.(
        updated.isMuted ? 'Notifications muted.' : 'Notifications unmuted.',
        'info'
      );
    },
    [onNotify, updatePreference]
  );

  const findRawThread = useCallback(
    (conversationId: string) =>
      threads.find((thread) => thread.conversationId === conversationId) ??
      null,
    [threads]
  );

  const isRawUnreadCleared = useCallback(
    (thread: InboxThreadItem) => {
      const baseline = readBaselines[thread.conversationId];
      return (
        typeof baseline === 'number' &&
        (thread.lastActivityMs || 0) <= baseline
      );
    },
    [readBaselines]
  );

  const toggleMarkUnread = useCallback(
    (conversationId: string) => {
      const rawThread = findRawThread(conversationId);
      const currentPreference =
        prefsRef.current[conversationId] ??
        preferencesByConversationId[conversationId];
      const hasActualUnread = Boolean(
        rawThread &&
          (rawThread.unreadCount ?? 0) > 0 &&
          !isRawUnreadCleared(rawThread)
      );
      const isCurrentlyUnread =
        Boolean(currentPreference?.isMarkedUnread) || hasActualUnread;

      if (isCurrentlyUnread) {
        updatePreference(conversationId, (curr) => ({
          ...curr,
          isMarkedUnread: false,
        }));
        if (hasActualUnread && rawThread) {
          setReadBaselines((prev) => ({
            ...prev,
            [conversationId]: rawThread.lastActivityMs || 0,
          }));
          if (!rawThread.isIncomingRequest) {
            onMarkConversationRead?.(conversationId);
          }
        }
      } else {
        updatePreference(conversationId, (curr) => ({
          ...curr,
          isMarkedUnread: true,
        }));
      }
    },
    [
      findRawThread,
      isRawUnreadCleared,
      onMarkConversationRead,
      preferencesByConversationId,
      updatePreference,
    ]
  );

  const clearMarkedUnread = useCallback(
    (conversationId: string) => {
      const current = prefsRef.current[conversationId];
      const rawThread = findRawThread(conversationId);
      const hasActualUnread = Boolean(
        rawThread &&
          (rawThread.unreadCount ?? 0) > 0 &&
          !isRawUnreadCleared(rawThread)
      );
      if (!current?.isMarkedUnread && !hasActualUnread) return;

      if (current?.isMarkedUnread) {
        updatePreference(conversationId, (curr) => ({
          ...curr,
          isMarkedUnread: false,
        }));
      }
      if (hasActualUnread && rawThread) {
        setReadBaselines((prev) => ({
          ...prev,
          [conversationId]: rawThread.lastActivityMs || 0,
        }));
        if (!rawThread.isIncomingRequest) {
          onMarkConversationRead?.(conversationId);
        }
      }
    },
    [
      findRawThread,
      isRawUnreadCleared,
      onMarkConversationRead,
      updatePreference,
    ]
  );

  const setChatTheme = useCallback(
    (conversationId: string, themeId: ChatThemeId) => {
      updatePreference(conversationId, (curr) => ({
        ...curr,
        chatTheme: themeId,
      }));
    },
    [updatePreference]
  );

  const setChatLabel = useCallback(
    (conversationId: string, label: ChatLabelId | null) => {
      updatePreference(conversationId, (curr) => ({
        ...curr,
        label,
      }));
    },
    [updatePreference]
  );

  const toggleRestrict = useCallback(
    (conversationId: string) => {
      // Silent restrict/unrestrict: moves between Active and Restricted without alerting peer.
      updatePreference(conversationId, (curr) => ({
        ...curr,
        isRestricted: !curr.isRestricted,
      }));
    },
    [updatePreference]
  );

  const toggleLockChat = useCallback(
    (conversationId: string) => {
      const updated = updatePreference(conversationId, (curr) => ({
        ...curr,
        isLocked: !curr.isLocked,
      }));
      setUnlockedIds((prev) => {
        const next = new Set(prev);
        if (updated.isLocked) {
          next.delete(conversationId);
        } else {
          next.add(conversationId);
        }
        return next;
      });
    },
    [updatePreference]
  );

  const toggleBlockChat = useCallback(
    (
      conversationId: string,
      partner?: { id: string; username: string }
    ) => {
      const updated = updatePreference(conversationId, (curr) => ({
        ...curr,
        isBlocked: !curr.isBlocked,
      }));
      if (updated.isBlocked && partner) {
        onBlockPeer?.(partner.id, partner.username);
      }
    },
    [onBlockPeer, updatePreference]
  );

  const softDeleteChat = useCallback(
    (conversationId: string) => {
      updatePreference(conversationId, (curr) => ({
        ...curr,
        deletedAt: new Date().toISOString(),
      }));
    },
    [updatePreference]
  );

  const restoreDeletedChat = useCallback(
    (conversationId: string) => {
      const current = prefsRef.current[conversationId];
      if (!current?.deletedAt) return;
      updatePreference(conversationId, (curr) => ({
        ...curr,
        deletedAt: null,
      }));
    },
    [updatePreference]
  );

  const unlockConversationForSession = useCallback((conversationId: string) => {
    setUnlockedIds((prev) => {
      const next = new Set(prev);
      next.add(conversationId);
      return next;
    });
  }, []);

  const isConversationLockedForSession = useCallback(
    (conversationId: string) => {
      const pref = preferencesByConversationId[conversationId];
      if (!pref?.isLocked) return false;
      return !unlockedIds.has(conversationId);
    },
    [preferencesByConversationId, unlockedIds]
  );

  const getChatTheme = useCallback(
    (conversationId?: string | null): ChatThemeMeta => {
      if (!conversationId) return getChatThemeMeta('default');
      const pref = preferencesByConversationId[conversationId];
      return getChatThemeMeta(pref?.chatTheme);
    },
    [preferencesByConversationId]
  );

  const threadsForPartition = useMemo(
    () =>
      threads.map((thread) =>
        isRawUnreadCleared(thread)
          ? { ...thread, unreadCount: 0 }
          : thread
      ),
    [isRawUnreadCleared, threads]
  );

  const { activeThreads, restrictedThreads } = useMemo(
    () =>
      partitionAndSortInboxThreads(
        threadsForPartition,
        preferencesByConversationId
      ),
    [preferencesByConversationId, threadsForPartition]
  );

  const folderThreads =
    inboxFolder === 'active' ? activeThreads : restrictedThreads;

  const { matchedThreads: visibleThreads, matchedUsers } = useMemo(
    () =>
      filterInboxThreadsAndUsers({
        threads: folderThreads,
        users,
        query: debouncedSearchQuery,
        currentUserId,
        blockedUserIds,
      }),
    [
      blockedUserIds,
      currentUserId,
      debouncedSearchQuery,
      folderThreads,
      users,
    ]
  );

  const reactionsByMessageId = useMemo(() => {
    const map = new Map<string, MessageReaction[]>();
    for (const item of reactions) {
      const arr = map.get(item.messageId);
      if (arr) {
        arr.push(item);
      } else {
        map.set(item.messageId, [item]);
      }
    }
    return map;
  }, [reactions]);

  const getMessageReactions = useCallback(
    (messageId: string): AggregatedMessageReaction[] => {
      const list = reactionsByMessageId.get(messageId) ?? [];
      return aggregateMessageReactions(list, currentUserId);
    },
    [currentUserId, reactionsByMessageId]
  );

  const toggleMessageReaction = useCallback(
    (
      conversationId: string,
      messageId: string,
      emoji = DOUBLE_TAP_HEART_EMOJI
    ) => {
      if (!currentUserId || !conversationId || !messageId) return;
      const { nextReactions, action, record } = toggleMessageReactionInList(
        reactionsRef.current,
        {
          conversationId,
          messageId,
          userId: currentUserId,
          emoji,
        }
      );
      reactionsRef.current = nextReactions;
      setReactions(nextReactions);
      void persistMessageReactionToggle({
        reaction: record,
        action,
        supabaseClient,
        storage,
        isLocalPreview,
      });
    },
    [currentUserId, isLocalPreview, storage, supabaseClient]
  );

  const toggleDoubleTapHeart = useCallback(
    (conversationId: string, messageId: string) => {
      toggleMessageReaction(conversationId, messageId, DOUBLE_TAP_HEART_EMOJI);
    },
    [toggleMessageReaction]
  );

  return {
    preferencesByConversationId,
    reactions,
    inboxFolder,
    setInboxFolder,
    searchInput,
    debouncedSearchQuery,
    setSearchInput,
    clearSearch,
    activeThreads,
    restrictedThreads,
    visibleThreads,
    matchedUsers,
    unlockedConversationIds: unlockedIds,
    isConversationLockedForSession,
    unlockConversationForSession,
    getThreadPreference,
    getChatTheme,
    togglePin,
    toggleMute,
    toggleMarkUnread,
    clearMarkedUnread,
    setChatTheme,
    setChatLabel,
    toggleRestrict,
    toggleLockChat,
    toggleBlockChat,
    softDeleteChat,
    restoreDeletedChat,
    getMessageReactions,
    toggleMessageReaction,
    toggleDoubleTapHeart,
  };
}
