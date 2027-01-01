'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ScrollCollapseOptions } from './types';

const DEFAULT_COLLAPSE_THRESHOLD = 24;
const DEFAULT_EXPAND_THRESHOLD = 14;

function resolveOptions(
  routeKeyOrOptions: string | ScrollCollapseOptions,
  maybeOptions?: ScrollCollapseOptions
): { routeKey: string; collapseThreshold: number; expandThreshold: number } {
  const options =
    typeof routeKeyOrOptions === 'string'
      ? maybeOptions ?? {}
      : routeKeyOrOptions;
  const routeKey =
    typeof routeKeyOrOptions === 'string'
      ? routeKeyOrOptions
      : routeKeyOrOptions.routeKey ?? '';

  return {
    routeKey,
    collapseThreshold:
      options.collapseThreshold ??
      options.collapseDelta ??
      options.downThreshold ??
      DEFAULT_COLLAPSE_THRESHOLD,
    expandThreshold:
      options.expandThreshold ??
      options.expandDelta ??
      options.upThreshold ??
      DEFAULT_EXPAND_THRESHOLD,
  };
}

/**
 * Deterministic scroll-collapse hook with hysteresis.
 *
 * - Scrolling down more than `collapseThreshold` px (default 24) collapses.
 * - Scrolling up more than `expandThreshold` px (default 14) expands.
 * - Small scroll jitter within the hysteresis band does not flicker.
 * - Supports main-window scrolling and the independently scrolling chat inbox.
 */
export function useScrollCollapse(
  routeKeyOrOptions: string | ScrollCollapseOptions,
  maybeOptions?: ScrollCollapseOptions
) {
  const { routeKey, collapseThreshold, expandThreshold } = resolveOptions(
    routeKeyOrOptions,
    maybeOptions
  );
  const [collapsedOn, setCollapsedOn] = useState<string | null>(null);
  const isCollapsed = collapsedOn === routeKey;

  if (collapsedOn !== null && !isCollapsed) setCollapsedOn(null);

  const sourceRef = useRef<HTMLElement | null>(null);
  const anchorRef = useRef(0);
  const collapsedRef = useRef(isCollapsed);

  useEffect(() => {
    collapsedRef.current = false;
  }, [routeKey]);

  const currentPosition = useCallback(() => {
    if (typeof window === 'undefined') return 0;
    return Math.max(0, sourceRef.current?.scrollTop ?? window.scrollY);
  }, []);

  const expand = useCallback(() => {
    collapsedRef.current = false;
    anchorRef.current = currentPosition();
    setCollapsedOn(null);
  }, [currentPosition]);

  const collapse = useCallback(() => {
    collapsedRef.current = true;
    anchorRef.current = currentPosition();
    setCollapsedOn(routeKey);
  }, [currentPosition, routeKey]);

  useEffect(() => {
    sourceRef.current = null;
    anchorRef.current = 0;
    let frame = 0;

    function measure() {
      frame = 0;
      if (document.documentElement.dataset.scrollLocked) return;
      const y = currentPosition();

      if (collapsedRef.current) {
        // Track the highest point so only a real upward gesture expands.
        anchorRef.current = Math.max(anchorRef.current, y);
        if (y === 0 || anchorRef.current - y > expandThreshold) {
          collapsedRef.current = false;
          anchorRef.current = y;
          setCollapsedOn(null);
        }
      } else {
        // Track the lowest point so jitter never accumulates into a collapse.
        anchorRef.current = Math.min(anchorRef.current, y);
        if (y - anchorRef.current > collapseThreshold) {
          collapsedRef.current = true;
          anchorRef.current = y;
          setCollapsedOn(routeKey);
        }
      }
    }

    function onScroll(event: Event) {
      const target = event.target;
      // The inbox scrolls independently. Ignore horizontal rails and modals.
      const element = target instanceof window.HTMLElement ? target : null;
      if (element && !element.matches('.cc-inbox > .cc-tab')) return;
      if (sourceRef.current !== element) {
        sourceRef.current = element;
        anchorRef.current = 0;
      }
      if (!frame) frame = window.requestAnimationFrame(measure);
    }

    window.addEventListener('scroll', onScroll, { passive: true, capture: true });
    return () => {
      window.removeEventListener('scroll', onScroll, true);
      window.cancelAnimationFrame(frame);
    };
  }, [routeKey, collapseThreshold, expandThreshold, currentPosition]);

  return { isCollapsed, expand, collapse };
}
