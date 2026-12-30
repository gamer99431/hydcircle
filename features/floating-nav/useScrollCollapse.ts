'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export function useScrollCollapse(routeKey: string) {
  const [collapsedOn, setCollapsedOn] = useState<string | null>(null);
  const isCollapsed = collapsedOn === routeKey;
  if (collapsedOn !== null && !isCollapsed) setCollapsedOn(null);
  const source = useRef<HTMLElement | null>(null);
  const expand = useCallback(() => setCollapsedOn(null), []);

  useEffect(() => {
    source.current = null;
  }, [routeKey]);

  useEffect(() => {
    const position = () => Math.max(0, source.current?.scrollTop ?? window.scrollY);
    let anchor = position();
    let frame = 0;

    function measure() {
      frame = 0;
      if (document.documentElement.dataset.scrollLocked) return;
      const y = position();
      // Track the last valley/peak, so small scroll events accumulate.
      if (isCollapsed) {
        anchor = Math.max(anchor, y);
        if (y === 0 || anchor - y >= 12) expand();
      } else {
        anchor = Math.min(anchor, y);
        if (y > 48 && y - anchor >= 24) setCollapsedOn(routeKey);
      }
    }

    function onScroll(event: Event) {
      const target = event.target;
      // The inbox scrolls independently. Ignore horizontal rails and modals.
      const element = target instanceof window.HTMLElement ? target : null;
      if (element && !element.matches('.cc-inbox > .cc-tab')) return;
      if (source.current !== element) {
        source.current = element;
        anchor = 0;
      }
      if (!frame) frame = window.requestAnimationFrame(measure);
    }

    window.addEventListener('scroll', onScroll, { passive: true, capture: true });
    return () => {
      window.removeEventListener('scroll', onScroll, true);
      window.cancelAnimationFrame(frame);
    };
  }, [routeKey, isCollapsed, expand]);

  return { isCollapsed, expand };
}
