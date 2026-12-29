'use client';

import { useSyncExternalStore } from 'react';
import { Moon, Sun } from 'lucide-react';
import { PALETTES, THEME_STORAGE_KEYS } from '@/lib/constants';
import type { PaletteId, ThemeMode } from '@/lib/types';
import {
  isValidMode,
  isValidPalette,
  setHydCircleMode,
  setHydCirclePalette,
} from './ThemeHydrator';

function subscribeTheme(onStoreChange: () => void) {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('storage', onStoreChange);
  window.addEventListener(THEME_STORAGE_KEYS.event, onStoreChange);
  return () => {
    window.removeEventListener('storage', onStoreChange);
    window.removeEventListener(THEME_STORAGE_KEYS.event, onStoreChange);
  };
}

function getPaletteSnapshot(): PaletteId {
  if (typeof document === 'undefined') return 'mono';
  const attr = document.documentElement.dataset.palette;
  return isValidPalette(attr) ? attr : 'mono';
}

function getModeSnapshot(): ThemeMode {
  if (typeof document === 'undefined') return 'light';
  const attr = document.documentElement.dataset.mode;
  return isValidMode(attr) ? attr : 'light';
}

interface ThemeToggleProps {
  showPalettes?: boolean;
  compact?: boolean;
  denseHeader?: boolean;
  className?: string;
}

export function ThemeToggle({
  showPalettes,
  compact = false,
  denseHeader = false,
  className = '',
}: ThemeToggleProps) {
  const shouldShowPalettes = showPalettes ?? !compact;
  const paletteVisibilityClass = denseHeader
    ? 'hidden 2xl:inline-flex'
    : 'hidden sm:inline-flex';
  const palette = useSyncExternalStore(
    subscribeTheme,
    getPaletteSnapshot,
    () => 'mono'
  );
  const mode = useSyncExternalStore(
    subscribeTheme,
    getModeSnapshot,
    () => 'light'
  );

  const isDark = mode === 'dark';

  return (
    <div className={`inline-flex items-center gap-1.5 ${className}`}>
      {shouldShowPalettes && (
        <div
          role="group"
          aria-label="Color palette picker"
          className={`${paletteVisibilityClass} items-center gap-1 px-2 min-h-[40px] rounded-xl bg-[var(--surface-2)] border border-[var(--border)]`}
        >
          {PALETTES.map((p) => {
            const active = palette === p.id;
            const swatch = isDark ? p.darkSwatch : p.lightSwatch;
            return (
              <button
                key={p.id}
                type="button"
                title={p.name}
                aria-label={`Switch palette to ${p.name}`}
                aria-pressed={active}
                onClick={() => setHydCirclePalette(p.id)}
                className={`w-6 h-6 rounded-full flex items-center justify-center transition cursor-pointer ${
                  active
                    ? 'ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--surface)] scale-105'
                    : 'opacity-75 hover:opacity-100'
                }`}
              >
                <span
                  className="w-4 h-4 rounded-full block border border-[var(--border)]"
                  style={{ backgroundColor: swatch }}
                />
              </button>
            );
          })}
        </div>
      )}

      <button
        type="button"
        onClick={() => setHydCircleMode(isDark ? 'light' : 'dark')}
        title={isDark ? 'Switch to Light mode' : 'Switch to Dark mode'}
        aria-label={isDark ? 'Switch to Light mode' : 'Switch to Dark mode'}
        className="min-h-[40px] min-w-[40px] px-2.5 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-[var(--text)] hover:border-[var(--accent)] text-xs font-semibold transition cursor-pointer"
      >
        {isDark ? (
          <Sun className="w-4 h-4 text-amber-400" />
        ) : (
          <Moon className="w-4 h-4 text-[var(--text-muted)]" />
        )}
        <span className="hidden sm:inline">{isDark ? 'Light' : 'Dark'}</span>
      </button>
    </div>
  );
}

export default ThemeToggle;
