'use client';

import { useEffect, useRef } from 'react';
import type {
  LiveThemeCanvasProps,
  LiveThemeRenderOptions,
} from './types';
import { createLiveThemeRenderer } from './renderers';
import { clampLiveThemeOpacity } from './themeStorage';
import { useLiveTheme } from './useLiveTheme';

export const MAX_CANVAS_DPR = 2;
export const MAX_FRAME_DELTA_MS = 50;

function isDocumentHidden(): boolean {
  if (typeof document === 'undefined') return false;
  return document.hidden === true || document.visibilityState === 'hidden';
}

function requestFrame(callback: FrameRequestCallback): number {
  if (typeof window === 'undefined') return 0;
  if (typeof window.requestAnimationFrame === 'function') {
    return window.requestAnimationFrame(callback);
  }
  return 0;
}

function cancelFrame(id: number): void {
  if (!id || typeof window === 'undefined') return;
  if (typeof window.cancelAnimationFrame === 'function') {
    window.cancelAnimationFrame(id);
  }
}

export function LiveThemeCanvas({
  enabled,
  themeId,
  opacity,
  colorScheme = 'dark',
  className = '',
}: LiveThemeCanvasProps = {}) {
  const liveTheme = useLiveTheme();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const resolvedThemeId = themeId ?? liveTheme.themeId;
  const resolvedEnabled =
    enabled ??
    (themeId !== undefined ? resolvedThemeId !== 'none' : liveTheme.enabled);
  const resolvedOpacity = clampLiveThemeOpacity(opacity ?? liveTheme.opacity);
  const active = resolvedEnabled && resolvedThemeId !== 'none';

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    let context: CanvasRenderingContext2D | null = null;
    try {
      context = canvas.getContext('2d');
    } catch {
      context = null;
    }
    if (!context) return;

    const renderer = createLiveThemeRenderer(resolvedThemeId);
    if (!renderer) return;

    const ctx = context;
    const mediaQuery =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;

    let prefersReduced = Boolean(mediaQuery?.matches);
    let disposed = false;
    let running = false;
    let rafId = 0;
    let lastTimestamp = 0;
    let elapsed = 0;
    let width = 0;
    let height = 0;
    let dpr = 1;
    let pointerPressed = false;
    let lastPointerX = 0;
    let lastPointerY = 0;

    const renderOptions: LiveThemeRenderOptions = {
      colorScheme,
      opacity: resolvedOpacity,
      width: 0,
      height: 0,
      dpr: 1,
      reducedMotion: prefersReduced,
    };

    const applySize = (initial: boolean) => {
      const rawWidth =
        (typeof window !== 'undefined' && window.innerWidth) ||
        canvas.clientWidth ||
        canvas.width ||
        1;
      const rawHeight =
        (typeof window !== 'undefined' && window.innerHeight) ||
        canvas.clientHeight ||
        canvas.height ||
        1;
      const nextWidth = Math.max(1, Math.floor(rawWidth));
      const nextHeight = Math.max(1, Math.floor(rawHeight));
      const rawDpr =
        typeof window !== 'undefined' ? Number(window.devicePixelRatio) || 1 : 1;
      const nextDpr = Math.min(rawDpr, MAX_CANVAS_DPR);
      const changed =
        nextWidth !== width || nextHeight !== height || nextDpr !== dpr;
      width = nextWidth;
      height = nextHeight;
      dpr = nextDpr;

      if (initial) {
        renderer.init(width, height, dpr);
      } else if (changed) {
        renderer.resize(width, height, dpr);
      } else {
        return;
      }

      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      renderOptions.width = width;
      renderOptions.height = height;
      renderOptions.dpr = dpr;
      renderOptions.colorScheme = colorScheme;
      renderOptions.opacity = resolvedOpacity;
      renderOptions.reducedMotion = prefersReduced;
    };

    const drawFrame = (dtMs: number, frameElapsed: number) => {
      if (disposed) return;
      const safeDt = Number.isFinite(dtMs)
        ? Math.min(Math.max(dtMs, 0), MAX_FRAME_DELTA_MS)
        : 0;
      const safeElapsed = Number.isFinite(frameElapsed)
        ? Math.max(0, frameElapsed)
        : 0;
      renderOptions.width = width;
      renderOptions.height = height;
      renderOptions.dpr = dpr;
      renderOptions.colorScheme = colorScheme;
      renderOptions.opacity = resolvedOpacity;
      renderOptions.reducedMotion = prefersReduced;
      if (typeof ctx.setTransform === 'function') {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      if (typeof ctx.clearRect === 'function') {
        ctx.clearRect(0, 0, width, height);
      }
      renderer.render(ctx, safeDt, safeElapsed, renderOptions);
    };

    const step = (timestamp: number) => {
      if (!running || disposed) return;
      const now = Number.isFinite(timestamp) ? timestamp : lastTimestamp;
      const rawDt = lastTimestamp > 0 ? now - lastTimestamp : 0;
      const dt = Math.min(Math.max(rawDt, 0), MAX_FRAME_DELTA_MS);
      lastTimestamp = now;
      elapsed += dt;
      drawFrame(dt, elapsed);
      if (running && !disposed) {
        rafId = requestFrame(step);
      }
    };

    const stop = () => {
      running = false;
      if (rafId) {
        cancelFrame(rafId);
        rafId = 0;
      }
    };

    const start = () => {
      if (disposed || running || isDocumentHidden()) return;
      if (prefersReduced) {
        drawFrame(0, elapsed);
        return;
      }
      running = true;
      lastTimestamp = 0;
      rafId = requestFrame(step);
    };

    const handleVisibilityChange = () => {
      if (isDocumentHidden()) {
        stop();
      } else {
        start();
      }
    };

    const handleMotionChange = () => {
      prefersReduced = Boolean(mediaQuery?.matches);
      renderOptions.reducedMotion = prefersReduced;
      if (prefersReduced) {
        stop();
        if (!isDocumentHidden()) drawFrame(0, elapsed);
      } else {
        start();
      }
    };

    const handleResize = () => {
      applySize(false);
      if (prefersReduced && !isDocumentHidden()) {
        drawFrame(0, elapsed);
      }
    };

    const handlePointerMove = (event: Event) => {
      const pointerEvent = event as PointerEvent;
      const x = Number.isFinite(pointerEvent.clientX) ? pointerEvent.clientX : 0;
      const y = Number.isFinite(pointerEvent.clientY) ? pointerEvent.clientY : 0;
      lastPointerX = x;
      lastPointerY = y;
      renderer.onPointer?.(x, y, pointerPressed);
      if (prefersReduced && !isDocumentHidden()) {
        drawFrame(0, elapsed);
      }
    };

    const handlePointerDown = (event: Event) => {
      const pointerEvent = event as PointerEvent;
      const x = Number.isFinite(pointerEvent.clientX) ? pointerEvent.clientX : 0;
      const y = Number.isFinite(pointerEvent.clientY) ? pointerEvent.clientY : 0;
      lastPointerX = x;
      lastPointerY = y;
      pointerPressed = true;
      renderer.onPointer?.(x, y, true);
      if (prefersReduced && !isDocumentHidden()) {
        drawFrame(0, elapsed);
      }
    };

    const handlePointerUp = () => {
      if (!pointerPressed) return;
      pointerPressed = false;
      renderer.onPointer?.(lastPointerX, lastPointerY, false);
      if (prefersReduced && !isDocumentHidden()) {
        drawFrame(0, elapsed);
      }
    };

    applySize(true);

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('resize', handleResize, { passive: true });
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    window.addEventListener('pointerup', handlePointerUp, { passive: true });
    window.addEventListener('pointercancel', handlePointerUp, { passive: true });

    if (mediaQuery) {
      if (typeof mediaQuery.addEventListener === 'function') {
        mediaQuery.addEventListener('change', handleMotionChange);
      } else if (typeof mediaQuery.addListener === 'function') {
        mediaQuery.addListener(handleMotionChange);
      }
    }

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver === 'function') {
      resizeObserver = new ResizeObserver(() => handleResize());
      resizeObserver.observe(canvas);
    }

    start();

    return () => {
      disposed = true;
      stop();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
      if (mediaQuery) {
        if (typeof mediaQuery.removeEventListener === 'function') {
          mediaQuery.removeEventListener('change', handleMotionChange);
        } else if (typeof mediaQuery.removeListener === 'function') {
          mediaQuery.removeListener(handleMotionChange);
        }
      }
      resizeObserver?.disconnect();
    };
  }, [active, resolvedThemeId, resolvedOpacity, colorScheme]);

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="live-theme-canvas"
      data-live-theme={resolvedThemeId}
      className={`pointer-events-none fixed inset-0 z-0 h-full w-full ${className}`}
      style={{ opacity: resolvedOpacity }}
    />
  );
}

export default LiveThemeCanvas;
