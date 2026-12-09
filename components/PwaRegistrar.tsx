'use client';

import { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const DISMISS_KEY = 'hc_pwa_install_dismissed';

export function PwaRegistrar() {
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
        // ignore SW registration failure in unsupported/private contexts
      });
    }

    function handleBeforeInstallPrompt(event: Event) {
      event.preventDefault();
      try {
        if (sessionStorage.getItem(DISMISS_KEY) === '1') {
          setDismissed(true);
          return;
        }
      } catch {
        // ignore storage errors
      }
      setInstallPrompt(event as BeforeInstallPromptEvent);
    }

    function handleAppInstalled() {
      setInstallPrompt(null);
    }

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener(
        'beforeinstallprompt',
        handleBeforeInstallPrompt
      );
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  async function handleInstallClick() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    if (outcome === 'accepted') {
      setInstallPrompt(null);
    }
  }

  function handleDismiss() {
    setDismissed(true);
    try {
      sessionStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // ignore
    }
  }

  if (!installPrompt || dismissed) return null;

  return (
    <div
      role="region"
      aria-label="Install HydCircle App"
      className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] lg:bottom-5 left-3 z-40 max-w-[calc(100vw-24px)] flex items-center gap-1.5 px-3 py-1 rounded-2xl bg-[var(--hc-surface)] border border-[var(--hc-accent-border)] shadow-xl"
    >
      <button
        type="button"
        onClick={() => void handleInstallClick()}
        className="min-h-[40px] inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--hc-accent)] hover:opacity-85 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>Install HydCircle App</span>
      </button>
      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Dismiss install prompt"
        className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg text-[var(--hc-muted)] hover:bg-[var(--hc-surface-2)] cursor-pointer"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
