'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  HOME_SEARCH_DEBOUNCE_MS,
  addRecentSearch,
  clearRecentSearches,
  isAbortError,
  readRecentSearches,
  removeRecentSearch,
  sanitizeSearchQuery,
  searchHome,
  writeRecentSearches,
} from './searchService';
import type {
  HomeSearchResults,
  SearchCircleResult,
  SearchUserResult,
  UseHomeSearchOptions,
} from './types';

const EMPTY_RESULTS: HomeSearchResults = { users: [], circles: [] };

export function useHomeSearch(options: UseHomeSearchOptions = {}) {
  const {
    open = true,
    initialQuery = '',
    activeCity,
    currentUserId,
    blockedIds,
    profiles,
    circles,
    circleMembers,
    follows,
    showMatureContent,
    viewer,
    limitPerSection,
    isLocalPreview,
    client,
    search,
    onSelectUser,
    onSelectCircle,
  } = options;

  const [query, setQueryState] = useState(initialQuery);
  const [results, setResults] = useState<HomeSearchResults>({
    users: [],
    circles: [],
  });
  const [loading, setLoading] = useState(
    Boolean(open && sanitizeSearchQuery(initialQuery))
  );
  const [error, setError] = useState<string | null>(null);
  const [focused, setFocused] = useState(open);
  const [recentSearches, setRecentSearches] = useState<string[]>(() =>
    readRecentSearches()
  );
  const requestIdRef = useRef(0);
  const runner = search ?? searchHome;

  const sanitizedQuery = useMemo(() => sanitizeSearchQuery(query), [query]);

  useEffect(() => {
    if (!open || !sanitizedQuery) {
      requestIdRef.current += 1;
      return;
    }

    const controller = new AbortController();
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;

    const timer = window.setTimeout(() => {
      void Promise.resolve()
        .then(() =>
          runner(sanitizedQuery, {
            activeCity,
            currentUserId,
            blockedIds,
            profiles,
            circles,
            circleMembers,
            follows,
            showMatureContent,
            viewer,
            limitPerSection,
            isLocalPreview,
            client,
            signal: controller.signal,
          })
        )
        .then((next) => {
          if (controller.signal.aborted || requestId !== requestIdRef.current) {
            return;
          }
          setResults({
            users: Array.isArray(next?.users) ? next.users : [],
            circles: Array.isArray(next?.circles) ? next.circles : [],
          });
          setLoading(false);
        })
        .catch((cause) => {
          if (
            controller.signal.aborted ||
            requestId !== requestIdRef.current ||
            isAbortError(cause)
          ) {
            return;
          }
          setResults(EMPTY_RESULTS);
          setLoading(false);
          setError(cause instanceof Error ? cause.message : 'Search failed');
        });
    }, HOME_SEARCH_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [
    open,
    sanitizedQuery,
    activeCity,
    currentUserId,
    blockedIds,
    profiles,
    circles,
    circleMembers,
    follows,
    showMatureContent,
    viewer,
    limitPerSection,
    isLocalPreview,
    client,
    runner,
  ]);

  const setQuery = useCallback((next: string) => {
    requestIdRef.current += 1;
    setQueryState(next);
    setFocused(true);
    setError(null);
    if (!sanitizeSearchQuery(next)) {
      setResults(EMPTY_RESULTS);
      setLoading(false);
    } else {
      setLoading(true);
    }
  }, []);

  const clearQuery = useCallback(() => {
    setQuery('');
  }, [setQuery]);

  const applyRecent = useCallback(
    (term: string) => {
      setQuery(term);
    },
    [setQuery]
  );

  const removeRecent = useCallback((term: string) => {
    setRecentSearches((previous) => {
      const next = removeRecentSearch(previous, term);
      writeRecentSearches(next);
      return next;
    });
  }, []);

  const clearRecent = useCallback(() => {
    setRecentSearches([]);
    clearRecentSearches();
  }, []);

  const recordCurrentQuery = useCallback(() => {
    const clean = sanitizeSearchQuery(query);
    if (!clean) return;
    setRecentSearches((previous) => {
      const next = addRecentSearch(previous, clean);
      writeRecentSearches(next);
      return next;
    });
  }, [query]);

  const selectUser = useCallback(
    (user: SearchUserResult) => {
      recordCurrentQuery();
      onSelectUser?.(user);
    },
    [onSelectUser, recordCurrentQuery]
  );

  const selectCircle = useCallback(
    (circle: SearchCircleResult) => {
      recordCurrentQuery();
      onSelectCircle?.(circle);
    },
    [onSelectCircle, recordCurrentQuery]
  );

  return {
    query,
    setQuery,
    clearQuery,
    sanitizedQuery,
    results: open ? results : EMPTY_RESULTS,
    loading: open ? loading : false,
    error,
    focused,
    setFocused,
    recentSearches,
    showRecent: focused && !sanitizedQuery,
    applyRecent,
    removeRecent,
    clearRecent,
    recordCurrentQuery,
    selectUser,
    selectCircle,
  };
}
