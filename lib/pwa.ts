'use client';

import { useCallback, useSyncExternalStore } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export type PwaInstallGate = 'loading' | 'install' | 'app';

type InstallPromptWindow = Window & {
  __hydcircleInstallPrompt?: BeforeInstallPromptEvent | null;
};

let deferredInstallPrompt: BeforeInstallPromptEvent | null = null;
const installPromptListeners = new Set<() => void>();
let installPromptCaptureReady = false;

function notifyInstallPromptListeners() {
  installPromptListeners.forEach((listener) => listener());
}

function initInstallPromptCapture() {
  if (typeof window === 'undefined' || installPromptCaptureReady) return;
  installPromptCaptureReady = true;

  const installWindow = window as InstallPromptWindow;
  if (installWindow.__hydcircleInstallPrompt) {
    deferredInstallPrompt = installWindow.__hydcircleInstallPrompt;
  }

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstallPrompt = event as BeforeInstallPromptEvent;
    installWindow.__hydcircleInstallPrompt = deferredInstallPrompt;
    notifyInstallPromptListeners();
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    installWindow.__hydcircleInstallPrompt = null;
    notifyInstallPromptListeners();
  });
}

if (typeof window !== 'undefined') {
  initInstallPromptCapture();
}

/** True when CityCircle is running as an installed Home Screen / standalone PWA. */
export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;

  const displayModeStandalone =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  const iosStandalone =
    (window.navigator as Navigator & { standalone?: boolean }).standalone ===
    true;

  return displayModeStandalone || iosStandalone;
}

/**
 * Local development bypass:
 * - localhost / 127.0.0.1 always bypass the install gate
 * - ?preview=app bypasses in development builds only
 */
export function isLocalhostOrDevPreviewBypass(
  hostname?: string,
  search?: string
): boolean {
  if (typeof window === 'undefined') return false;

  const host = hostname ?? window.location.hostname;
  const query = search ?? window.location.search;
  const isLocalHost = host === 'localhost' || host === '127.0.0.1';
  const isDevPreview =
    process.env.NODE_ENV !== 'production' &&
    new URLSearchParams(query).get('preview') === 'app';

  return isLocalHost || isDevPreview;
}

/** Standalone PWA or a local dev bypass may open the auth screen and app. */
export function shouldBypassPwaInstallGate(): boolean {
  return isStandalonePwa() || isLocalhostOrDevPreviewBypass();
}

function subscribePwaGate(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};

  const mediaQuery =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(display-mode: standalone)')
      : null;

  mediaQuery?.addEventListener?.('change', onStoreChange);
  window.addEventListener('appinstalled', onStoreChange);

  return () => {
    mediaQuery?.removeEventListener?.('change', onStoreChange);
    window.removeEventListener('appinstalled', onStoreChange);
  };
}

function getPwaGateSnapshot(): 'app' | 'install' {
  return shouldBypassPwaInstallGate() ? 'app' : 'install';
}

function getPwaGateServerSnapshot(): 'loading' {
  return 'loading';
}

/**
 * Client-only install gate state.
 * "loading" until hydration, then "install" for normal web browsers or "app"
 * for standalone PWA / localhost / ?preview=app in development.
 */
export function usePwaInstallGate(): PwaInstallGate {
  return useSyncExternalStore(
    subscribePwaGate,
    getPwaGateSnapshot,
    getPwaGateServerSnapshot
  );
}

function subscribeStandaloneMode(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};

  const mediaQuery =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(display-mode: standalone)')
      : null;

  mediaQuery?.addEventListener?.('change', onStoreChange);
  return () => {
    mediaQuery?.removeEventListener?.('change', onStoreChange);
  };
}

export function useIsStandalonePwa(): boolean {
  return useSyncExternalStore(
    subscribeStandaloneMode,
    isStandalonePwa,
    () => false
  );
}

function subscribeInstallPrompt(onStoreChange: () => void): () => void {
  initInstallPromptCapture();
  installPromptListeners.add(onStoreChange);
  return () => {
    installPromptListeners.delete(onStoreChange);
  };
}

function getInstallPromptSnapshot(): BeforeInstallPromptEvent | null {
  return deferredInstallPrompt;
}

function getInstallPromptServerSnapshot(): null {
  return null;
}

/** Shares the browser's one-shot `beforeinstallprompt` event across screens. */
export function usePwaInstallPrompt() {
  const promptEvent = useSyncExternalStore(
    subscribeInstallPrompt,
    getInstallPromptSnapshot,
    getInstallPromptServerSnapshot
  );

  const promptInstall = useCallback(async () => {
    if (!deferredInstallPrompt) return 'unavailable' as const;

    const event = deferredInstallPrompt;
    deferredInstallPrompt = null;
    if (typeof window !== 'undefined') {
      (window as InstallPromptWindow).__hydcircleInstallPrompt = null;
    }
    notifyInstallPromptListeners();

    try {
      await event.prompt();
      const choice = await event.userChoice;
      return choice.outcome;
    } catch {
      return 'dismissed' as const;
    }
  }, []);

  return {
    canInstall: promptEvent !== null,
    promptInstall,
  };
}
