'use client';

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { THEME_STORAGE_KEYS } from '@/lib/constants';
import type {
  LiveThemeColorScheme,
  LiveThemeContextValue,
  LiveThemePreferences,
  LiveThemeSelection,
} from './types';
import {
  DEFAULT_LIVE_THEME_PREFERENCES,
  LIVE_THEME_STORAGE_KEY,
  clearLiveThemePreferences,
  loadLiveThemePreferences,
  normalizeLiveThemePreferences,
  saveLiveThemePreferences,
} from './themeStorage';

type Listener = () => void;

const listeners = new Set<Listener>();
let storageBridgeWindow: Window | null = null;
let storageBridgeListener: ((event: StorageEvent) => void) | null = null;

let cacheLoaded = false;
let cachedStorage: Storage | null = null;
let cachedRaw: string | null = null;
let cachedSnapshot: LiveThemePreferences = { ...DEFAULT_LIVE_THEME_PREFERENCES };

function getClientStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function readRaw(storage: Storage | null): string | null {
  if (!storage) return null;
  try {
    return storage.getItem(LIVE_THEME_STORAGE_KEY);
  } catch {
    return null;
  }
}

function getSnapshot(): LiveThemePreferences {
  const storage = getClientStorage();
  if (!storage) {
    if (!cacheLoaded) {
      cacheLoaded = true;
      cachedStorage = null;
      cachedRaw = null;
      cachedSnapshot = { ...DEFAULT_LIVE_THEME_PREFERENCES };
    }
    return cachedSnapshot;
  }
  const raw = readRaw(storage);
  if (
    !cacheLoaded ||
    cachedStorage !== storage ||
    cachedRaw !== raw
  ) {
    cacheLoaded = true;
    cachedStorage = storage;
    cachedRaw = raw;
    cachedSnapshot =
      raw === null
        ? { ...DEFAULT_LIVE_THEME_PREFERENCES }
        : normalizeLiveThemePreferences(
            (() => {
              try {
                return JSON.parse(raw);
              } catch {
                return null;
              }
            })()
          );
  }
  return cachedSnapshot;
}

function getServerSnapshot(): LiveThemePreferences {
  return DEFAULT_LIVE_THEME_PREFERENCES;
}

function emit() {
  for (const listener of Array.from(listeners)) {
    listener();
  }
}

function detachStorageBridge() {
  if (
    storageBridgeWindow &&
    storageBridgeListener &&
    typeof storageBridgeWindow.removeEventListener === 'function'
  ) {
    storageBridgeWindow.removeEventListener('storage', storageBridgeListener);
  }
  storageBridgeWindow = null;
  storageBridgeListener = null;
}

function ensureStorageBridge() {
  if (typeof window === 'undefined') return;
  if (storageBridgeWindow === window && storageBridgeListener) return;
  detachStorageBridge();
  storageBridgeWindow = window;
  storageBridgeListener = (event: StorageEvent) => {
    if (event.key !== null && event.key !== LIVE_THEME_STORAGE_KEY) return;
    cacheLoaded = false;
    emit();
  };
  window.addEventListener('storage', storageBridgeListener);
}

function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  ensureStorageBridge();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) detachStorageBridge();
  };
}

function commit(next: unknown): LiveThemePreferences {
  const normalized = normalizeLiveThemePreferences(next);
  const current = getSnapshot();
  if (
    current.enabled === normalized.enabled &&
    current.themeId === normalized.themeId &&
    current.opacity === normalized.opacity
  ) {
    return current;
  }
  const storage = getClientStorage();
  const serialized = JSON.stringify(normalized);
  let rawAfter: string | null = serialized;
  if (storage) {
    try {
      storage.setItem(LIVE_THEME_STORAGE_KEY, serialized);
    } catch {
      rawAfter = readRaw(storage);
    }
  }
  cacheLoaded = true;
  cachedStorage = storage;
  cachedRaw = rawAfter;
  cachedSnapshot = normalized;
  emit();
  return normalized;
}

export function setLiveThemePreferences(
  patch:
    | Partial<LiveThemePreferences>
    | ((current: LiveThemePreferences) => Partial<LiveThemePreferences>)
): LiveThemePreferences {
  const current = getSnapshot();
  const resolved = typeof patch === 'function' ? patch(current) : patch;
  return commit({ ...current, ...resolved });
}

export function setLiveTheme(themeId: LiveThemeSelection): LiveThemePreferences {
  const current = getSnapshot();
  if (themeId === 'none') {
    return commit({ ...current, themeId: 'none', enabled: false });
  }
  return commit({ ...current, themeId, enabled: true });
}

export function setLiveThemeEnabled(enabled: boolean): LiveThemePreferences {
  const current = getSnapshot();
  if (!enabled) {
    return commit({ ...current, enabled: false });
  }
  return commit({
    ...current,
    enabled: current.themeId !== 'none',
  });
}

export function setLiveThemeOpacity(opacity: number): LiveThemePreferences {
  const current = getSnapshot();
  return commit({ ...current, opacity });
}

export function resetLiveThemePreferences(): LiveThemePreferences {
  const storage = getClientStorage();
  if (storage) {
    try {
      clearLiveThemePreferences(storage);
    } catch {
      // Ignore storage failures.
    }
  }
  cacheLoaded = true;
  cachedStorage = storage;
  cachedRaw = null;
  cachedSnapshot = { ...DEFAULT_LIVE_THEME_PREFERENCES };
  emit();
  return cachedSnapshot;
}

function useLiveThemeStoreValue(): LiveThemeContextValue {
  const preferences = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot
  );

  const setTheme = useCallback((themeId: LiveThemeSelection) => {
    setLiveTheme(themeId);
  }, []);
  const setEnabled = useCallback((enabled: boolean) => {
    setLiveThemeEnabled(enabled);
  }, []);
  const setOpacity = useCallback((opacity: number) => {
    setLiveThemeOpacity(opacity);
  }, []);
  const updatePreferences = useCallback(
    (patch: Partial<LiveThemePreferences>) => {
      setLiveThemePreferences(patch);
    },
    []
  );
  const resetPreferences = useCallback(() => {
    resetLiveThemePreferences();
  }, []);

  return useMemo(
    () => ({
      preferences,
      enabled: preferences.enabled,
      themeId: preferences.themeId,
      opacity: preferences.opacity,
      isActive: preferences.enabled && preferences.themeId !== 'none',
      setTheme,
      selectTheme: setTheme,
      setThemeId: setTheme,
      setEnabled,
      setOpacity,
      updatePreferences,
      setPreferences: updatePreferences,
      resetPreferences,
    }),
    [
      preferences,
      setTheme,
      setEnabled,
      setOpacity,
      updatePreferences,
      resetPreferences,
    ]
  );
}

const LiveThemeContext = createContext<LiveThemeContextValue | null>(null);

export function LiveThemeProvider({ children }: { children: ReactNode }) {
  const value = useLiveThemeStoreValue();
  return (
    <LiveThemeContext.Provider value={value}>
      {children}
    </LiveThemeContext.Provider>
  );
}

export function useLiveTheme(): LiveThemeContextValue {
  const context = useContext(LiveThemeContext);
  const fallback = useLiveThemeStoreValue();
  return context ?? fallback;
}

function subscribeColorScheme(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('storage', listener);
  window.addEventListener(THEME_STORAGE_KEYS.event, listener);
  return () => {
    window.removeEventListener('storage', listener);
    window.removeEventListener(THEME_STORAGE_KEYS.event, listener);
  };
}

function getColorSchemeSnapshot(): LiveThemeColorScheme {
  if (typeof document === 'undefined') return 'dark';
  return document.documentElement?.dataset.mode === 'dark' ? 'dark' : 'light';
}

function getColorSchemeServerSnapshot(): LiveThemeColorScheme {
  return 'dark';
}

/**
 * Reads the app's current light/dark mode from `<html data-mode>` so the live
 * canvas can adapt to both OLED dark and crisp light surfaces.
 */
export function useLiveThemeColorScheme(): LiveThemeColorScheme {
  return useSyncExternalStore(
    subscribeColorScheme,
    getColorSchemeSnapshot,
    getColorSchemeServerSnapshot
  );
}

export function getLiveThemeSnapshot(): LiveThemePreferences {
  return getSnapshot();
}

export function loadLiveThemePreferencesFromWindow(): LiveThemePreferences {
  return loadLiveThemePreferences();
}

export function saveLiveThemePreferencesToWindow(
  preferences: LiveThemePreferences
): LiveThemePreferences {
  const normalized = saveLiveThemePreferences(preferences);
  commit(normalized);
  return normalized;
}
