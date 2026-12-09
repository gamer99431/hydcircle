'use client';

import { useEffect } from 'react';

const VALID_PALETTES = new Set(['violet', 'coral', 'gold', 'mint']);

function applyStoredTheme() {
  try {
    const savedPalette = localStorage.getItem('hc_palette');
    const savedMode = localStorage.getItem('hc_mode');
    if (savedPalette && VALID_PALETTES.has(savedPalette)) {
      document.documentElement.dataset.palette = savedPalette;
      document.documentElement.dataset.theme = savedPalette;
    }
    if (savedMode === 'dark' || savedMode === 'light') {
      document.documentElement.dataset.mode = savedMode;
    }
  } catch {
    // ignore storage errors in private browsing
  }
}

/**
 * Hydrates persisted HydCircle color palette and light/dark mode across every route
 * (`/`, `/signup`, `/messages`, `/admin`) and keeps multiple tabs in sync.
 */
export function ThemeHydrator() {
  useEffect(() => {
    applyStoredTheme();
    function handleStorage(e: StorageEvent) {
      if (e.key === 'hc_palette' || e.key === 'hc_mode') {
        applyStoredTheme();
      }
    }
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  return null;
}
