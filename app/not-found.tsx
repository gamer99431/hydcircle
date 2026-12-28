import Link from 'next/link';
import { ArrowLeft, Compass } from 'lucide-react';
import BrandMark from '@/components/BrandMark';
import ThemeToggle from '@/components/ThemeToggle';

export default function NotFoundPage() {
  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] flex flex-col">
      <header className="border-b border-[var(--border)] bg-[var(--surface)]/92 backdrop-blur-md safe-pt safe-px">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <Link href="/" className="inline-flex items-center">
            <BrandMark size="sm" />
          </Link>
          <ThemeToggle compact />
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-7 text-center shadow-sm space-y-4">
          <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-text)]">
            <Compass className="h-6 w-6" />
          </div>

          <span className="inline-block rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-[var(--accent-text)]">
            404 · Page Not Found
          </span>

          <div className="space-y-1.5">
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[var(--text)]">
              Wrong turn off Necklace Road
            </h1>
            <p className="text-sm leading-relaxed text-[var(--text-muted)]">
              We couldn&apos;t find that HydCircle page or channel link. Head
              back to Hyderabad&apos;s live community feed to catch up.
            </p>
          </div>

          <div className="pt-2">
            <Link
              href="/"
              className="inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-6 text-sm font-bold text-[var(--accent-contrast)] hover:opacity-95"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back to HydCircle</span>
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
