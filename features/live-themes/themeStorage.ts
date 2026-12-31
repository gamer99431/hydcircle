import type { LiveThemePreferences, LiveThemeSelection } from './types';
import { isLiveThemeId } from './renderers';

export const LIVE_THEME_STORAGE_KEY = 'citycircle_live_theme_v1';
export const MIN_LIVE_THEME_OPACITY = 0.25;
export const MAX_LIVE_THEME_OPACITY = 0.85;
export const DEFAULT_LIVE_THEME_OPACITY = 0.55;

export const DEFAULT_LIVE_THEME_PREFERENCES: LiveThemePreferences = {
  enabled: false,
  themeId: 'none',
  opacity: DEFAULT_LIVE_THEME_OPACITY,
};

export interface LiveThemeStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export { isLiveThemeId };
export const isValidLiveThemeId = isLiveThemeId;
export const clampOpacity = clampLiveThemeOpacity;

export function clampLiveThemeOpacity(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return DEFAULT_LIVE_THEME_OPACITY;
  }
  return Math.min(
    MAX_LIVE_THEME_OPACITY,
    Math.max(MIN_LIVE_THEME_OPACITY, value)
  );
}

export function normalizeLiveThemePreferences(
  raw: unknown
): LiveThemePreferences {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_LIVE_THEME_PREFERENCES };
  }
  const record = raw as Record<string, unknown>;
  const themeId: LiveThemeSelection = isLiveThemeId(record.themeId)
    ? record.themeId
    : 'none';
  const opacity = clampLiveThemeOpacity(record.opacity);
  const enabled = record.enabled === true && themeId !== 'none';
  return { enabled, themeId, opacity };
}

export function parseLiveThemePreferences(
  serialized: string | null | undefined
): LiveThemePreferences {
  if (!serialized) return { ...DEFAULT_LIVE_THEME_PREFERENCES };
  try {
    return normalizeLiveThemePreferences(JSON.parse(serialized));
  } catch {
    return { ...DEFAULT_LIVE_THEME_PREFERENCES };
  }
}

function resolveStorage(
  storage?: LiveThemeStorageLike | null
): LiveThemeStorageLike | null {
  if (storage !== undefined) return storage;
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadLiveThemePreferences(
  storage?: LiveThemeStorageLike | null
): LiveThemePreferences {
  const target = resolveStorage(storage);
  if (!target) return { ...DEFAULT_LIVE_THEME_PREFERENCES };
  try {
    return parseLiveThemePreferences(
      target.getItem(LIVE_THEME_STORAGE_KEY)
    );
  } catch {
    return { ...DEFAULT_LIVE_THEME_PREFERENCES };
  }
}

export function saveLiveThemePreferences(
  preferences: unknown,
  storage?: LiveThemeStorageLike | null
): LiveThemePreferences {
  const normalized = normalizeLiveThemePreferences(preferences);
  const target = resolveStorage(storage);
  if (target) {
    try {
      target.setItem(LIVE_THEME_STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // Storage can be unavailable in private mode or restricted embeds.
    }
  }
  return normalized;
}

export function clearLiveThemePreferences(
  storage?: LiveThemeStorageLike | null
): void {
  const target = resolveStorage(storage);
  if (!target) return;
  try {
    target.removeItem?.(LIVE_THEME_STORAGE_KEY);
  } catch {
    // Ignore storage failures.
  }
}

export const readLiveThemePreferences = loadLiveThemePreferences;
export const writeLiveThemePreferences = saveLiveThemePreferences;
export const resetLiveThemePreferences = clearLiveThemePreferences;
