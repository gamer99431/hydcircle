'use client';

import { useEffect } from 'react';

let activeLockCount = 0;
let savedWindowScrollY = 0;
let prevHtmlOverflow = '';
let prevHtmlOverscroll = '';
let prevBodyOverflow = '';
let prevBodyOverscroll = '';
let prevBodyPosition = '';
let prevBodyTop = '';
let prevBodyLeft = '';
let prevBodyRight = '';
let prevBodyWidth = '';

function acquireBodyScrollLock() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  activeLockCount += 1;
  if (activeLockCount > 1) return;

  const html = document.documentElement;
  const body = document.body;

  savedWindowScrollY = window.scrollY || window.pageYOffset || 0;
  prevHtmlOverflow = html.style.overflow;
  prevHtmlOverscroll = html.style.overscrollBehavior;
  prevBodyOverflow = body.style.overflow;
  prevBodyOverscroll = body.style.overscrollBehavior;
  prevBodyPosition = body.style.position;
  prevBodyTop = body.style.top;
  prevBodyLeft = body.style.left;
  prevBodyRight = body.style.right;
  prevBodyWidth = body.style.width;

  html.dataset.scrollLocked = 'true';
  html.style.overflow = 'hidden';
  html.style.overscrollBehavior = 'contain';

  body.style.overflow = 'hidden';
  body.style.overscrollBehavior = 'contain';
  body.style.position = 'fixed';
  body.style.top = `-${savedWindowScrollY}px`;
  body.style.left = '0';
  body.style.right = '0';
  body.style.width = '100%';

  const mainContainer = document.querySelector<HTMLElement>(
    '[data-main-feed-scroll]'
  );
  if (mainContainer) {
    mainContainer.dataset.scrollLocked = 'true';
  }
}

function releaseBodyScrollLock() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (activeLockCount <= 0) return;
  activeLockCount -= 1;
  if (activeLockCount > 0) return;

  const html = document.documentElement;
  const body = document.body;
  const targetY = savedWindowScrollY;

  delete html.dataset.scrollLocked;
  html.style.overflow = prevHtmlOverflow;
  html.style.overscrollBehavior = prevHtmlOverscroll;

  body.style.overflow = prevBodyOverflow;
  body.style.overscrollBehavior = prevBodyOverscroll;
  body.style.position = prevBodyPosition;
  body.style.top = prevBodyTop;
  body.style.left = prevBodyLeft;
  body.style.right = prevBodyRight;
  body.style.width = prevBodyWidth;

  const mainContainer = document.querySelector<HTMLElement>(
    '[data-main-feed-scroll]'
  );
  if (mainContainer) {
    delete mainContainer.dataset.scrollLocked;
  }

  window.scrollTo(0, targetY);
}

/**
 * Reference-counted strict background scroll lock for modals, bottom sheets,
 * dialogs, and full-screen overlays. Preserves and restores exact `window.scrollY`.
 */
export function useBodyScrollLock(isLocked: boolean): void {
  useEffect(() => {
    if (!isLocked) return;
    acquireBodyScrollLock();
    return () => {
      releaseBodyScrollLock();
    };
  }, [isLocked]);
}
