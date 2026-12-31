'use client';

import { useEffect, useId, useRef } from 'react';
import { Check } from 'lucide-react';
import type { LiveThemeMeta, LiveThemeSelection } from './types';
import {
  LIVE_THEME_METADATA,
  OFF_LIVE_THEME_META,
  createLiveThemeRenderer,
} from './renderers';
import {
  MAX_LIVE_THEME_OPACITY,
  MIN_LIVE_THEME_OPACITY,
} from './themeStorage';
import { useLiveTheme } from './useLiveTheme';

const PREVIEW_WIDTH = 64;
const PREVIEW_HEIGHT = 40;

export interface LiveThemePickerProps {
  className?: string;
  showHeader?: boolean;
}

function ThemePreviewBadge({ themeId }: { themeId: LiveThemeSelection }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (themeId === 'none') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext('2d');
    } catch {
      ctx = null;
    }
    if (!ctx) return;
    const renderer = createLiveThemeRenderer(themeId);
    if (!renderer) return;
    const dpr =
      typeof window !== 'undefined'
        ? Math.min(window.devicePixelRatio || 1, 2)
        : 1;
    canvas.width = Math.round(PREVIEW_WIDTH * dpr);
    canvas.height = Math.round(PREVIEW_HEIGHT * dpr);
    renderer.init(PREVIEW_WIDTH, PREVIEW_HEIGHT, dpr);
    if (typeof ctx.setTransform === 'function') {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    if (typeof ctx.clearRect === 'function') {
      ctx.clearRect(0, 0, PREVIEW_WIDTH, PREVIEW_HEIGHT);
    }
    const sampleTime =
      themeId === 'thunderstorm'
        ? 5600
        : themeId === 'chai-rain'
          ? 2400
          : 1800;
    renderer.render(ctx, 16, sampleTime, {
      colorScheme: 'dark',
      opacity: 0.8,
      width: PREVIEW_WIDTH,
      height: PREVIEW_HEIGHT,
      dpr,
    });
  }, [themeId]);

  if (themeId === 'none') {
    return (
      <span
        aria-hidden="true"
        className="relative flex h-[40px] w-[64px] shrink-0 items-center justify-center overflow-hidden rounded-md border border-white/10 bg-black"
      >
        <span className="h-1.5 w-1.5 rounded-full border border-white/35" />
        <span className="absolute h-px w-7 rotate-[-32deg] bg-white/20" />
      </span>
    );
  }

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-live-preview={themeId}
      className="h-[40px] w-[64px] shrink-0 rounded-md border border-white/10 bg-black"
      style={{ width: PREVIEW_WIDTH, height: PREVIEW_HEIGHT }}
    />
  );
}

function ThemeOption({
  meta,
  selected,
  onSelect,
}: {
  meta: LiveThemeMeta;
  selected: boolean;
  onSelect: (themeId: LiveThemeSelection) => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      aria-label={meta.name}
      data-testid={`live-theme-option-${meta.id}`}
      data-theme-id={meta.id}
      onClick={() => onSelect(meta.id)}
      className={`flex min-h-[56px] w-full items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
        selected
          ? 'border-[var(--text)]/45 bg-[var(--surface-2)]'
          : 'border-[var(--border)] bg-transparent hover:border-[var(--text)]/25'
      }`}
    >
      <ThemePreviewBadge themeId={meta.id} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-xs font-bold text-[var(--text)]">
            {meta.name}
          </span>
          {selected && (
            <Check
              aria-hidden="true"
              className="h-3.5 w-3.5 shrink-0 text-[var(--text)]"
            />
          )}
        </span>
        <span className="mt-0.5 block truncate text-[10px] leading-tight text-[var(--text-muted)]">
          {meta.tagline}
        </span>
      </span>
    </button>
  );
}

export function LiveThemePicker({
  className = '',
  showHeader = true,
}: LiveThemePickerProps = {}) {
  const { themeId, isActive, opacity, setTheme, setOpacity } = useLiveTheme();
  const sliderId = useId();
  const options: LiveThemeMeta[] = [
    OFF_LIVE_THEME_META,
    ...LIVE_THEME_METADATA,
  ];

  return (
    <div
      className={`space-y-3 ${className}`}
      data-testid="live-theme-picker"
    >
      {showHeader && (
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-bold text-[var(--text)]">
              Live background
            </p>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Ambient canvas motion behind the app. Pauses automatically.
            </p>
          </div>
          <span className="mt-0.5 shrink-0 rounded-full border border-[var(--border)] px-2 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--text-muted)]">
            {isActive ? 'Live' : 'Static'}
          </span>
        </div>
      )}

      <div
        role="radiogroup"
        aria-label="Live background theme"
        className="grid grid-cols-1 gap-1.5 sm:grid-cols-2"
      >
        {options.map((meta) => (
          <ThemeOption
            key={meta.id}
            meta={meta}
            selected={
              meta.id === 'none'
                ? !isActive
                : isActive && themeId === meta.id
            }
            onSelect={setTheme}
          />
        ))}
      </div>

      <div className="border-t border-[var(--border)] pt-3">
        <div className="flex items-center gap-3">
          <label
            htmlFor={sliderId}
            className="shrink-0 text-[11px] font-semibold text-[var(--text-muted)]"
          >
            Background opacity
          </label>
          <input
            id={sliderId}
            data-testid="live-theme-opacity"
            type="range"
            min={MIN_LIVE_THEME_OPACITY}
            max={MAX_LIVE_THEME_OPACITY}
            step={0.05}
            value={opacity}
            onChange={(event) => setOpacity(Number(event.target.value))}
            onInput={(event) => setOpacity(Number(event.currentTarget.value))}
            aria-label="Live background opacity"
            className="h-1.5 min-w-0 flex-1 cursor-pointer accent-[var(--accent)]"
          />
          <span className="w-9 shrink-0 text-right text-xs font-bold tabular-nums text-[var(--text)]">
            {Math.round(opacity * 100)}%
          </span>
        </div>
      </div>
    </div>
  );
}

export default LiveThemePicker;
