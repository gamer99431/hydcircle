'use client';

import { useMemo, useSyncExternalStore } from 'react';

type ListName = 'followed_channels' | 'muted_dms' | 'starred_dms';
const changeEvent = 'hydcircle:local-ids';

function subscribe(onChange: () => void) {
  window.addEventListener('storage', onChange);
  window.addEventListener(changeEvent, onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener(changeEvent, onChange);
  };
}

export function useLocalIds(name: ListName, userId: string) {
  const key = `hydcircle_${name}:${userId}`;
  const raw = useSyncExternalStore(
    subscribe,
    () => {
      try {
        return window.localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    () => null
  );
  const ids = useMemo(() => {
    try {
      const list = JSON.parse(raw ?? '[]');
      if (Array.isArray(list)) {
        return new Set<string>(list.filter((id) => typeof id === 'string'));
      }
    } catch {
      // A malformed preference should not prevent the view from loading.
    }
    return new Set<string>();
  }, [raw]);

  function toggle(id: string) {
    const next = new Set(ids);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    try {
      window.localStorage.setItem(key, JSON.stringify([...next]));
    } catch {
      return false;
    }
    // The native storage event only reaches other tabs.
    window.dispatchEvent(new Event(changeEvent));
    return true;
  }

  return [ids, toggle] as const;
}
