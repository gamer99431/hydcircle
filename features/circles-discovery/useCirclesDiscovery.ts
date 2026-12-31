'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_CITY } from '@/lib/constants';
import type { CircleDiscussion, CircleMember } from '@/lib/types';
import {
  CIRCLES_DISCOVERY_DEBOUNCE_MS,
  fetchCircleInterestSignals,
  fetchCirclesDiscoveryData,
  isAbortError,
  normalizeCircleInterestSignal,
  readLocalInterestSignals,
  recordCircleInterestSignal,
  searchDiscoveryCircles,
  toggleCircleMembership as defaultToggleCircleMembership,
} from './discoveryService';
import {
  SIGNAL_WEIGHTS,
  formatMemberCount,
  getJoinedCirclesInSnapshot,
  rankSuggestedCircles,
  resolveShowMatureContent,
  sanitizeCircleQuery,
  searchCirclesInSnapshot,
} from './interestScorer';
import type {
  CircleInterestSignal,
  CirclesDiscoveryState,
  DiscoveryCircle,
  RecordCircleInterestSignalInput,
  SignalType,
  ToggleCircleMembershipInput,
  UseCirclesDiscoveryOptions,
} from './types';

const EMPTY_SIGNALS: CircleInterestSignal[] = [];

function memberKey(circleId: string, userId: string): string {
  return `${circleId}::${userId}`;
}

function signalKey(signal: CircleInterestSignal): string {
  if (signal.id) return `id:${signal.id}`;
  return [
    signal.user_id,
    signal.city_slug,
    signal.signal_type,
    signal.circle_id ?? '',
    signal.category ?? '',
    signal.keyword ?? '',
    signal.created_at,
  ].join('|');
}

function normalizeSignalList(
  signals: readonly CircleInterestSignal[]
): CircleInterestSignal[] {
  return signals
    .map(normalizeCircleInterestSignal)
    .filter((signal): signal is CircleInterestSignal => Boolean(signal));
}

function localSignalId(): string {
  return `local-signal-${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
}

export function useCirclesDiscovery(
  options: UseCirclesDiscoveryOptions = {}
) {
  const {
    activeCity = DEFAULT_CITY,
    cityName,
    currentUserId = '',
    circles: circlesProp,
    circleMembers: circleMembersProp,
    discussions: discussionsProp,
    signals: signalsProp,
    showMatureContent,
    viewer,
    nowMs,
    pinnedCircleIds,
    isLocalPreview = false,
    client,
    storage,
    autoLoad = true,
    search: customSearch,
    toggleMembership: customToggleMembership,
    onOpenCircle,
    onJoinedCircle,
    onLeftCircle,
    onNotify,
  } = options;

  const [fetchedCircles, setFetchedCircles] = useState<DiscoveryCircle[]>([]);
  const [fetchedMembers, setFetchedMembers] = useState<CircleMember[]>([]);
  const [fetchedDiscussions, setFetchedDiscussions] = useState<
    CircleDiscussion[]
  >([]);
  const [fetchedSignals, setFetchedSignals] = useState<CircleInterestSignal[]>(
    () =>
      signalsProp === undefined && isLocalPreview
        ? readLocalInterestSignals(storage, {
            userId: currentUserId || undefined,
            citySlug: activeCity,
          })
        : EMPTY_SIGNALS
  );
  const [recordedSignals, setRecordedSignals] = useState<
    CircleInterestSignal[]
  >([]);
  const [circlePatches, setCirclePatches] = useState<
    Record<string, Partial<DiscoveryCircle>>
  >({});
  const [memberOverrides, setMemberOverrides] = useState<
    Record<string, CircleMember | null>
  >({});
  const [optimisticJoinIds, setOptimisticJoinIds] = useState<string[]>([]);
  const [pendingCircleIds, setPendingCircleIds] = useState<string[]>([]);
  const [mutationError, setMutationError] = useState<string | null>(null);

  const shouldFetch = Boolean(
    autoLoad && !isLocalPreview && circlesProp === undefined && currentUserId
  );
  const requestKey = `${activeCity}|${currentUserId}|${
    showMatureContent ? '1' : '0'
  }`;
  const [loadedRequestKey, setLoadedRequestKey] = useState<string | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const loading = shouldFetch && loadedRequestKey !== requestKey;
  const error = loadedRequestKey === requestKey ? fetchError : null;

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQueryState] = useState('');
  const [searchResults, setSearchResults] = useState<DiscoveryCircle[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const pendingRef = useRef<Set<string>>(new Set());
  const searchRequestIdRef = useRef(0);
  const [initialNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!shouldFetch) return;
    let active = true;
    const controller = new AbortController();
    void fetchCirclesDiscoveryData({
      activeCity,
      currentUserId,
      circles: undefined,
      showMatureContent,
      viewer,
      isLocalPreview: false,
      client,
      storage,
      signal: controller.signal,
    })
      .then((bundle) => {
        if (!active || controller.signal.aborted) return;
        setFetchedCircles(bundle.circles);
        setFetchedMembers(bundle.circleMembers);
        setFetchedDiscussions(bundle.discussions);
        if (signalsProp === undefined) {
          setFetchedSignals(bundle.signals);
        }
        setFetchError(null);
        setLoadedRequestKey(requestKey);
      })
      .catch((cause) => {
        if (!active || controller.signal.aborted || isAbortError(cause)) {
          return;
        }
        setFetchError(
          cause instanceof Error ? cause.message : 'Could not load circles.'
        );
        setLoadedRequestKey(requestKey);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [
    activeCity,
    client,
    currentUserId,
    requestKey,
    shouldFetch,
    showMatureContent,
    signalsProp,
    storage,
    viewer,
  ]);

  useEffect(() => {
    if (signalsProp !== undefined || !currentUserId || isLocalPreview) return;
    let active = true;
    const controller = new AbortController();
    void fetchCircleInterestSignals({
      activeCity,
      currentUserId,
      isLocalPreview: false,
      client,
      storage,
      signal: controller.signal,
    })
      .then((next) => {
        if (!active || controller.signal.aborted) return;
        setFetchedSignals(next);
      })
      .catch(() => {
        if (!active || controller.signal.aborted) return;
        setFetchedSignals(
          readLocalInterestSignals(storage, {
            userId: currentUserId,
            citySlug: activeCity,
          })
        );
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [
    activeCity,
    client,
    currentUserId,
    isLocalPreview,
    signalsProp,
    storage,
  ]);

  const baseCircles =
    circlesProp !== undefined ? circlesProp : fetchedCircles;
  const circleState = useMemo(
    () =>
      baseCircles.map((circle) => {
        const patch = circlePatches[circle.id];
        return patch ? { ...circle, ...patch } : circle;
      }),
    [baseCircles, circlePatches]
  );

  const baseMembers =
    circleMembersProp !== undefined ? circleMembersProp : fetchedMembers;
  const memberState = useMemo(() => {
    const result: CircleMember[] = [];
    const seen = new Set<string>();
    for (const member of baseMembers) {
      const key = memberKey(member.circle_id, member.user_id);
      seen.add(key);
      if (key in memberOverrides) {
        const override = memberOverrides[key];
        if (override) result.push(override);
      } else {
        result.push(member);
      }
    }
    for (const [key, override] of Object.entries(memberOverrides)) {
      if (!override || seen.has(key)) continue;
      result.push(override);
    }
    return result;
  }, [baseMembers, memberOverrides]);

  const discussionState =
    discussionsProp !== undefined ? discussionsProp : fetchedDiscussions;
  const propSignals = useMemo(
    () =>
      signalsProp !== undefined ? normalizeSignalList(signalsProp) : null,
    [signalsProp]
  );
  const signalState = useMemo(() => {
    const base = propSignals ?? fetchedSignals;
    const merged: CircleInterestSignal[] = [];
    const seen = new Set<string>();
    for (const raw of [...recordedSignals, ...base]) {
      const signal = normalizeCircleInterestSignal(raw);
      if (!signal) continue;
      if (currentUserId && signal.user_id !== currentUserId) continue;
      if ((signal.city_slug || DEFAULT_CITY) !== activeCity) continue;
      const key = signalKey(signal);
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(signal);
    }
    merged.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
    return merged.slice(0, 200);
  }, [activeCity, currentUserId, fetchedSignals, propSignals, recordedSignals]);

  const circleStateRef = useRef<DiscoveryCircle[]>(circleState);
  const memberStateRef = useRef<CircleMember[]>(memberState);
  useEffect(() => {
    circleStateRef.current = circleState;
    memberStateRef.current = memberState;
  }, [circleState, memberState]);

  const sanitizedSearchQuery = useMemo(
    () => sanitizeCircleQuery(searchQuery),
    [searchQuery]
  );
  const effectiveNowMs = nowMs ?? initialNowMs;
  const showMature = resolveShowMatureContent(viewer, showMatureContent);
  const resolvedCityName =
    cityName ||
    (activeCity === DEFAULT_CITY
      ? 'Hyderabad'
      : activeCity
          .split('-')
          .filter(Boolean)
          .map((part) => part[0].toUpperCase() + part.slice(1))
          .join(' '));

  const joinedCircles = useMemo(
    () =>
      getJoinedCirclesInSnapshot(circleState, memberState, {
        activeCity,
        currentUserId,
        discussions: discussionState,
        showMatureContent,
        viewer,
        pinnedCircleIds,
        nowMs: effectiveNowMs,
      }),
    [
      activeCity,
      circleState,
      currentUserId,
      discussionState,
      effectiveNowMs,
      memberState,
      pinnedCircleIds,
      showMatureContent,
      viewer,
    ]
  );

  const joinedIds = useMemo(() => {
    const ids = new Set<string>();
    for (const circle of joinedCircles) ids.add(circle.id);
    for (const member of memberState) {
      if (member.user_id === currentUserId) ids.add(member.circle_id);
    }
    for (const circle of circleState) {
      if (circle.created_by === currentUserId) ids.add(circle.id);
      if (circle.isJoined === true) ids.add(circle.id);
    }
    return ids;
  }, [circleState, currentUserId, joinedCircles, memberState]);

  const rankedSuggestions = useMemo(
    () =>
      rankSuggestedCircles(circleState, {
        activeCity,
        cityName: resolvedCityName,
        currentUserId,
        joinedCircleIds: joinedIds,
        signals: signalState,
        showMatureContent,
        viewer,
        nowMs: effectiveNowMs,
      }),
    [
      activeCity,
      circleState,
      currentUserId,
      effectiveNowMs,
      joinedIds,
      resolvedCityName,
      showMatureContent,
      signalState,
      viewer,
    ]
  );

  const suggestedCircles = useMemo(() => {
    if (optimisticJoinIds.length === 0) return rankedSuggestions;
    const pending = new Set(optimisticJoinIds);
    let changed = false;
    const next = rankedSuggestions.map((circle) => {
      if (!pending.has(circle.id)) return circle;
      changed = true;
      return {
        ...circle,
        member_count: circle.member_count + 1,
        isJoined: true,
      };
    });
    return changed ? next : rankedSuggestions;
  }, [optimisticJoinIds, rankedSuggestions]);

  const recordSignal = useCallback(
    (
      input: Omit<RecordCircleInterestSignalInput, 'signal_type'> & {
        signal_type?: SignalType;
        signalType?: SignalType;
      }
    ): CircleInterestSignal | null => {
      const signalType = input.signal_type ?? input.signalType;
      if (!signalType || !(signalType in SIGNAL_WEIGHTS)) return null;
      const userId =
        input.user_id ?? input.userId ?? (currentUserId || 'local-user');
      const citySlug = input.city_slug ?? input.citySlug ?? activeCity;
      const signal: CircleInterestSignal = {
        id: localSignalId(),
        user_id: userId,
        city_slug: citySlug,
        signal_type: signalType,
        category: input.category ?? null,
        keyword: input.keyword ? input.keyword.trim().toLowerCase() : null,
        circle_id: input.circle_id ?? input.circleId ?? null,
        weight: SIGNAL_WEIGHTS[signalType],
        created_at:
          input.created_at ?? input.createdAt ?? new Date().toISOString(),
      };
      setRecordedSignals((previous) => [signal, ...previous].slice(0, 200));
      void recordCircleInterestSignal(
        {
          user_id: signal.user_id,
          city_slug: signal.city_slug,
          signal_type: signal.signal_type,
          category: signal.category,
          keyword: signal.keyword,
          circle_id: signal.circle_id,
          weight: signal.weight,
          created_at: signal.created_at,
        },
        { isLocalPreview, client, storage }
      );
      return signal;
    },
    [activeCity, client, currentUserId, isLocalPreview, storage]
  );

  const recordView = useCallback(
    (circle: DiscoveryCircle) =>
      recordSignal({
        signal_type: 'view',
        circle_id: circle.id,
        category: circle.category,
      }),
    [recordSignal]
  );

  const recordLike = useCallback(
    (circle: DiscoveryCircle) =>
      recordSignal({
        signal_type: 'like',
        circle_id: circle.id,
        category: circle.category,
      }),
    [recordSignal]
  );

  const recordSearch = useCallback(
    (circle: DiscoveryCircle, query: string) =>
      recordSignal({
        signal_type: 'search',
        circle_id: circle.id,
        category: circle.category,
        keyword: query,
      }),
    [recordSignal]
  );

  const openCircle = useCallback(
    (circle: DiscoveryCircle) => {
      recordView(circle);
      onOpenCircle?.(circle);
    },
    [onOpenCircle, recordView]
  );

  const toggleMembership = useCallback(
    async (
      circleOrId: DiscoveryCircle | string,
      forceJoin?: boolean
    ): Promise<boolean> => {
      const circleId =
        typeof circleOrId === 'string' ? circleOrId : circleOrId.id;
      if (!circleId || pendingRef.current.has(circleId)) return false;
      const circleFromArg =
        typeof circleOrId === 'string' ? null : circleOrId;
      const previousCircle =
        circleStateRef.current.find((circle) => circle.id === circleId) ??
        circleFromArg;
      if (!previousCircle) return false;
      const userId = currentUserId || 'local-user';
      const previousMember =
        memberStateRef.current.find(
          (member) =>
            member.circle_id === circleId && member.user_id === userId
        ) ?? null;
      const currentlyJoined =
        Boolean(previousMember) ||
        previousCircle.isJoined === true ||
        (Boolean(currentUserId) &&
          previousCircle.created_by === currentUserId);
      const targetJoin = forceJoin ?? !currentlyJoined;
      const optimisticMember: CircleMember = {
        circle_id: circleId,
        user_id: userId,
        role: 'member',
        joined_at: new Date().toISOString(),
      };
      const key = memberKey(circleId, userId);

      pendingRef.current.add(circleId);
      setPendingCircleIds((previous) =>
        previous.includes(circleId) ? previous : [...previous, circleId]
      );
      setMutationError(null);

      if (targetJoin) {
        setOptimisticJoinIds((previous) =>
          previous.includes(circleId) ? previous : [...previous, circleId]
        );
      } else {
        setMemberOverrides((previous) => ({ ...previous, [key]: null }));
        setCirclePatches((previous) => ({
          ...previous,
          [circleId]: {
            ...previous[circleId],
            member_count: Math.max(0, previousCircle.member_count - 1),
            isJoined: false,
          },
        }));
      }

      try {
        const runner = customToggleMembership ?? defaultToggleCircleMembership;
        const result = await runner({
          circleId,
          userId,
          join: targetJoin,
          isLocalPreview,
          client,
        } as ToggleCircleMembershipInput);

        if (result && result.joined !== targetJoin) {
          throw new Error(
            targetJoin
              ? 'Could not join circle.'
              : 'Could not leave circle.'
          );
        }

        if (targetJoin) {
          const member = result?.member ?? optimisticMember;
          setMemberOverrides((previous) => ({ ...previous, [key]: member }));
          setCirclePatches((previous) => ({
            ...previous,
            [circleId]: {
              ...previous[circleId],
              member_count: Math.max(0, previousCircle.member_count + 1),
              isJoined: true,
            },
          }));
          setOptimisticJoinIds((previous) =>
            previous.filter((id) => id !== circleId)
          );
          const updatedCircle: DiscoveryCircle = {
            ...previousCircle,
            member_count: Math.max(0, previousCircle.member_count + 1),
            isJoined: true,
          };
          onJoinedCircle?.(updatedCircle, member);
          recordSignal({
            signal_type: 'join',
            circle_id: circleId,
            category: previousCircle.category,
            keyword: previousCircle.name,
          });
        } else {
          onLeftCircle?.(circleId, userId);
        }
        return true;
      } catch (cause) {
        if (targetJoin) {
          setOptimisticJoinIds((previous) =>
            previous.filter((id) => id !== circleId)
          );
        } else {
          setMemberOverrides((previous) => {
            const next = { ...previous };
            if (previousMember) next[key] = previousMember;
            else delete next[key];
            return next;
          });
          setCirclePatches((previous) => ({
            ...previous,
            [circleId]: {
              ...previous[circleId],
              member_count: previousCircle.member_count,
              isJoined: previousCircle.isJoined,
            },
          }));
        }
        const message =
          cause instanceof Error
            ? cause.message
            : targetJoin
              ? 'Could not join circle.'
              : 'Could not leave circle.';
        setMutationError(message);
        onNotify?.(message, 'error');
        return false;
      } finally {
        pendingRef.current.delete(circleId);
        setPendingCircleIds((previous) =>
          previous.filter((id) => id !== circleId)
        );
      }
    },
    [
      client,
      currentUserId,
      customToggleMembership,
      isLocalPreview,
      onJoinedCircle,
      onLeftCircle,
      onNotify,
      recordSignal,
    ]
  );

  const joinCircle = useCallback(
    (circle: DiscoveryCircle | string) => toggleMembership(circle, true),
    [toggleMembership]
  );
  const leaveCircle = useCallback(
    (circle: DiscoveryCircle | string) => toggleMembership(circle, false),
    [toggleMembership]
  );

  const setSearchQuery = useCallback((next: string) => {
    searchRequestIdRef.current += 1;
    setSearchQueryState(next);
    setSearchError(null);
    if (!sanitizeCircleQuery(next)) {
      setSearchResults([]);
      setSearchLoading(false);
    } else {
      setSearchLoading(true);
    }
  }, []);

  const clearSearchQuery = useCallback(() => {
    searchRequestIdRef.current += 1;
    setSearchQueryState('');
    setSearchResults([]);
    setSearchLoading(false);
    setSearchError(null);
  }, []);

  const openSearch = useCallback(() => {
    searchRequestIdRef.current += 1;
    setSearchOpen(true);
    setSearchQueryState('');
    setSearchResults([]);
    setSearchLoading(false);
    setSearchError(null);
  }, []);

  const closeSearch = useCallback(() => {
    searchRequestIdRef.current += 1;
    setSearchOpen(false);
    setSearchQueryState('');
    setSearchResults([]);
    setSearchLoading(false);
    setSearchError(null);
  }, []);

  const toggleSearch = useCallback(() => {
    if (searchOpen) closeSearch();
    else openSearch();
  }, [closeSearch, openSearch, searchOpen]);

  useEffect(() => {
    if (!searchOpen || !sanitizedSearchQuery) return;

    const controller = new AbortController();
    const requestId = searchRequestIdRef.current + 1;
    searchRequestIdRef.current = requestId;

    const timer = window.setTimeout(() => {
      const runner = customSearch ?? searchDiscoveryCircles;
      void Promise.resolve()
        .then(() =>
          runner(sanitizedSearchQuery, {
            activeCity,
            currentUserId,
            circles: circleStateRef.current,
            circleMembers: memberStateRef.current,
            showMatureContent,
            viewer,
            isLocalPreview,
            client,
            signal: controller.signal,
          })
        )
        .then((next) => {
          if (
            controller.signal.aborted ||
            requestId !== searchRequestIdRef.current
          ) {
            return;
          }
          setSearchResults(Array.isArray(next) ? next : []);
          setSearchLoading(false);
        })
        .catch((cause) => {
          if (
            controller.signal.aborted ||
            requestId !== searchRequestIdRef.current ||
            isAbortError(cause)
          ) {
            return;
          }
          setSearchResults([]);
          setSearchLoading(false);
          setSearchError(
            cause instanceof Error ? cause.message : 'Search failed.'
          );
        });
    }, CIRCLES_DISCOVERY_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [
    activeCity,
    client,
    customSearch,
    currentUserId,
    isLocalPreview,
    sanitizedSearchQuery,
    searchOpen,
    showMatureContent,
    viewer,
  ]);

  const selectSearchCircle = useCallback(
    (circle: DiscoveryCircle) => {
      recordSignal({
        signal_type: 'search',
        circle_id: circle.id,
        category: circle.category,
        keyword: sanitizedSearchQuery,
      });
      recordView(circle);
      closeSearch();
      onOpenCircle?.(circle);
    },
    [closeSearch, onOpenCircle, recordSignal, recordView, sanitizedSearchQuery]
  );

  const state: CirclesDiscoveryState = {
    joinedCircles,
    suggestedCircles,
    signals: signalState,
    loading,
    error,
    mutationError,
    searchOpen,
    searchQuery,
    sanitizedSearchQuery,
    searchResults,
    searchLoading,
    searchError,
    pendingCircleIds,
  };

  return {
    ...state,
    circles: circleState,
    activeCity,
    cityName: resolvedCityName,
    showMatureContent: showMature,
    isPending: (circleId: string) => pendingCircleIds.includes(circleId),
    setSearchQuery,
    clearSearchQuery,
    openSearch,
    closeSearch,
    toggleSearch,
    selectSearchCircle,
    openCircle,
    recordSignal,
    recordView,
    recordLike,
    recordSearch,
    joinCircle,
    leaveCircle,
    toggleMembership,
    searchCirclesInSnapshot,
    formatMemberCount,
  };
}

export type UseCirclesDiscoveryResult = ReturnType<typeof useCirclesDiscovery>;
