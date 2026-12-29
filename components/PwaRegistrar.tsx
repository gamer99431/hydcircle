'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Download, X } from 'lucide-react';
import { usePwaInstallPrompt } from '@/lib/pwa';

const DISMISS_KEY = 'hydcircle_pwa_install_dismissed';

export default function PwaRegistrar() {
  const pathname = usePathname();
  const { canInstall, promptInstall } = usePwaInstallPrompt();
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(DISMISS_KEY) === '1') {
        const t = window.setTimeout(() => setDismissed(true), 0);
        return () => window.clearTimeout(t);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const isSupportedOrigin =
      window.location.protocol === 'https:' ||
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1';

    if ('serviceWorker' in navigator && isSupportedOrigin) {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/', updateViaCache: 'none' })
        .catch(() => {});
    }
  }, []);

  async function handleInstall() {
    await promptInstall();
  }

  function handleDismiss() {
    setDismissed(true);
    try {
      sessionStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // ignore
    }
  }

  // The About & Install landing pages have their own primary install action.
  const hasDedicatedInstallUi = pathname === '/' || pathname === '/signup';

  if (!canInstall || dismissed || hasDedicatedInstallUi) return null;

  return (
    <div className="fixed bottom-20 lg:bottom-5 left-4 z-40 flex items-center gap-2 rounded-2xl border border-[var(--accent)]/40 bg-[var(--surface)]/95 px-3.5 py-2.5 shadow-xl backdrop-blur-md">
      <button
        type="button"
        onClick={() => void handleInstall()}
        className="inline-flex min-h-[36px] items-center gap-2 text-xs font-extrabold text-[var(--text)] hover:text-[var(--accent-text)] cursor-pointer"
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)]">
          <Download className="h-3.5 w-3.5" />
        </span>
        <span>Install CityCircle</span>
      </button>

      <button
        type="button"
        aria-label="Dismiss install prompt"
        onClick={handleDismiss}
        className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
