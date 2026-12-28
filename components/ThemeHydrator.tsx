'use client';

import { useEffect } from 'react';
import { THEME_STORAGE_KEYS } from '@/lib/constants';
import type { PaletteId, ThemeMode } from '@/lib/types';

const VALID_PALETTES = new Set<PaletteId>([
  'mono',
  'violet',
  'coral',
  'gold',
  'mint',
]);

export function isValidPalette(val: unknown): val is PaletteId {
  return typeof val === 'string' && VALID_PALETTES.has(val as PaletteId);
}

export function isValidMode(val: unknown): val is ThemeMode {
  return val === 'light' || val === 'dark';
}

export function readStoredTheme(): { palette: PaletteId; mode: ThemeMode } {
  if (typeof window === 'undefined') {
    return { palette: 'mono', mode: 'light' };
  }

  let palette: PaletteId = 'mono';
  let mode: ThemeMode = 'light';

  try {
    const savedPalette = localStorage.getItem(THEME_STORAGE_KEYS.palette);
    if (isValidPalette(savedPalette)) {
      palette = savedPalette;
    }

    const savedMode = localStorage.getItem(THEME_STORAGE_KEYS.mode);
    if (isValidMode(savedMode)) {
      mode = savedMode;
    } else if (
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches
    ) {
      mode = 'dark';
    }
  } catch {
    // fallback safely when localStorage is restricted
  }

  return { palette, mode };
}

export function applyThemeToDom(palette: PaletteId, mode: ThemeMode) {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.palette = palette;
  document.documentElement.dataset.mode = mode;
}

export function setHydCirclePalette(palette: PaletteId) {
  const current = readStoredTheme();
  try {
    localStorage.setItem(THEME_STORAGE_KEYS.palette, palette);
  } catch {
    // ignore
  }
  applyThemeToDom(palette, current.mode);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(THEME_STORAGE_KEYS.event));
  }
}

export function setHydCircleMode(mode: ThemeMode) {
  const current = readStoredTheme();
  try {
    localStorage.setItem(THEME_STORAGE_KEYS.mode, mode);
  } catch {
    // ignore
  }
  applyThemeToDom(current.palette, mode);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(THEME_STORAGE_KEYS.event));
  }
}

/**
 * Keeps `data-palette` and `data-mode` on `<html>` synchronized across routes,
 * in-page toggles, and cross-tab `storage` updates.
 */
export function ThemeHydrator() {
  useEffect(() => {
    const sync = () => {
      const { palette, mode } = readStoredTheme();
      applyThemeToDom(palette, mode);
    };

    sync();

    const handleStorage = (e: StorageEvent) => {
      if (
        !e.key ||
        e.key === THEME_STORAGE_KEYS.palette ||
        e.key === THEME_STORAGE_KEYS.mode
      ) {
        sync();
      }
    };

    window.addEventListener('storage', handleStorage);
    window.addEventListener(THEME_STORAGE_KEYS.event, sync);

    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener(THEME_STORAGE_KEYS.event, sync);
    };
  }, []);

  return null;
}
