'use client';

import { Motion } from '@/components/Motion';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { User } from '@supabase/supabase-js';
import {
  ArrowRight,
  Camera,
  Hash,
  Loader2,
  MessageCircle,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import BrandMark from '@/components/BrandMark';
import InstallLanding from '@/components/InstallLanding';
import ThemeToggle from '@/components/ThemeToggle';
import HydCircleApp from './components/HydCircleApp';
import { DEFAULT_CHANNELS, INTERESTS } from '@/lib/constants';
import { isProfileComplete } from '@/lib/auth-providers';
import {
  isPreviewShellAllowed,
  LOCAL_PREVIEW_PROFILE,
  LOCAL_PREVIEW_USER,
} from '@/lib/preview-fixtures';
import { isStandalonePwa, usePwaInstallGate } from '@/lib/pwa';
import { supabase } from '@/lib/supabase';
import type { Profile } from '@/lib/types';

export default function HomePage() {
  const router = useRouter();
  const pwaGate = usePwaInstallGate();

  const [checkingAuth, setCheckingAuth] = useState(true);
  const [sessionUser, setSessionUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [localPreviewActive, setLocalPreviewActive] = useState(false);
  const [legalModal, setLegalModal] = useState<'privacy' | 'terms' | null>(
    null
  );

  useEffect(() => {
    if (pwaGate !== 'app') return;

    let active = true;

    const wantsPreview = isPreviewShellAllowed(
      window.location.hostname,
      window.location.search
    );

    if (wantsPreview) {
      const timer = window.setTimeout(() => {
        if (!active) return;
        setLocalPreviewActive(true);
        setCheckingAuth(false);
      }, 0);
      return () => {
        active = false;
        window.clearTimeout(timer);
      };
    }

    async function syncUser(user: User | null) {
      if (!user) {
        if (active) {
          setSessionUser(null);
          setProfile(null);
          setCheckingAuth(false);
          if (isStandalonePwa()) {
            router.replace('/signup');
          }
        }
        return;
      }

      const { data } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .maybeSingle();

      if (!active) return;

      const row = (data as Profile | null) ?? null;
      if (!row || (!row.is_suspended && !isProfileComplete(row))) {
        setCheckingAuth(false);
        router.replace('/signup?onboarding=1');
        return;
      }

      setSessionUser(user);
      setProfile(row);
      setCheckingAuth(false);
    }

    void supabase.auth.getSession().then(({ data: { session } }) => {
      void syncUser(session?.user ?? null);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      void syncUser(session?.user ?? null);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [pwaGate, router]);

  useEffect(() => {
    if (!legalModal) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setLegalModal(null);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [legalModal]);

  if (pwaGate === 'loading') {
    return <div className="min-h-screen bg-[var(--bg)]" aria-hidden="true" />;
  }

  if (pwaGate === 'install') {
    return <InstallLanding />;
  }

  if (localPreviewActive) {
    return (
      <HydCircleApp
        user={LOCAL_PREVIEW_USER}
        initialProfile={LOCAL_PREVIEW_PROFILE}
        isLocalPreview
      />
    );
  }

  if (sessionUser && profile) {
    return <HydCircleApp user={sessionUser} initialProfile={profile} />;
  }

  if (isStandalonePwa()) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg)] text-[var(--text)]">
        <Loader2 className="h-7 w-7 animate-spin" />
        <p className="mt-3 text-xs font-medium text-zinc-500">
          Opening CityCircle…
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] flex flex-col">
      {/* Sticky Non-Shifting Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--surface)]/90 backdrop-blur-md safe-pt safe-px">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-3">
          <Link href="/" className="inline-flex shrink-0 items-center">
            <BrandMark size="sm" />
          </Link>

          <div className="flex items-center gap-2">
            <ThemeToggle showPalettes />

            {checkingAuth && (
              <Loader2 className="h-4 w-4 animate-spin text-[var(--text-muted)]" />
            )}

            <Link
              href="/signup?mode=login"
              className="inline-flex min-h-[40px] items-center rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs sm:text-sm font-semibold text-[var(--text)] hover:border-[var(--accent)]"
            >
              Log In
            </Link>
            <Link
              href="/signup"
              className="hidden sm:inline-flex min-h-[40px] items-center rounded-xl bg-[var(--accent)] px-3.5 text-xs sm:text-sm font-semibold text-[var(--accent-contrast)] hover:opacity-95"
            >
              Join CityCircle
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:py-14 space-y-10 sm:space-y-14">
        {/* Hero Section — Immediate BrandMark, Zero Duplicate Tagline */}
        <section className="relative overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-10 lg:p-12 shadow-sm">
          <div className="max-w-2xl space-y-5">
            <div className="flex items-center gap-3.5">
              <BrandMark size="lg" showWordmark={false} />
              <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/12 px-3 py-1 text-xs font-semibold text-[var(--success)]">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <span>Launching in Hyderabad</span>
              </span>
            </div>

            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.12]">
              Your City. Your Circle.
            </h1>

            <p className="text-base sm:text-lg leading-relaxed text-[var(--text-muted)]">
              Share tech referrals, hunt down the best biryani &amp; Irani chai,
              post 24-hour stories, and hang out with friends—while keeping your
              personal details private.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/signup"
                className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-3 text-sm font-bold text-[var(--accent-contrast)] transition hover:opacity-95"
              >
                <span>Join CityCircle Free</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/signup?mode=login"
                className="inline-flex min-h-[46px] items-center rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-5 py-3 text-sm font-semibold text-[var(--text)] transition hover:border-[var(--accent)]"
              >
                Log In
              </Link>
            </div>

            {/* Interest Preview Chips */}
            <div className="flex flex-wrap gap-2 pt-2">
              {INTERESTS.slice(0, 8).map((interest) => (
                <span
                  key={interest.id}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1 text-xs font-medium text-[var(--text)]"
                >
                  <span>{interest.emoji}</span>
                  <span>{interest.label}</span>
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* Plain-English Feature Cards */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-2.5">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-text)]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h2 className="text-base font-bold">Private by Default</h2>
            <p className="text-sm leading-relaxed text-[var(--text-muted)]">
              Your real name, email, date of birth, and phone stay private—only
              your @username, avatar, and interests are public.
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-2.5">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-text)]">
              <Users className="h-5 w-5" />
            </div>
            <h2 className="text-base font-bold">Public &amp; Friends Feeds</h2>
            <p className="text-sm leading-relaxed text-[var(--text-muted)]">
              Explore city-wide conversations or switch to your Friends-only
              feed for weekend plans, photos, and honest discussions.
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-2.5">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-text)]">
              <Camera className="h-5 w-5" />
            </div>
            <h2 className="text-base font-bold">24-Hour City Stories</h2>
            <p className="text-sm leading-relaxed text-[var(--text-muted)]">
              Snap live photos or record 30-second video moments from cafes,
              hackathons, and late-night food trails.
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-2.5">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-text)]">
              <MessageCircle className="h-5 w-5" />
            </div>
            <h2 className="text-base font-bold">Spam-Free Direct Messages</h2>
            <p className="text-sm leading-relaxed text-[var(--text-muted)]">
              Chat instantly with friends while new messages from strangers go
              neatly into your DM Requests inbox until you accept.
            </p>
          </div>
        </section>

        {/* Hyderabad Channels Preview */}
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg sm:text-xl font-bold">
                Popular Hyderabad Channels
              </h2>
              <p className="text-sm text-[var(--text-muted)]">
                Tag any post with a #channel to reach people who share your
                vibe.
              </p>
            </div>
            <Link
              href="/signup"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--accent-soft)] px-3.5 text-xs font-semibold text-[var(--accent-text)] hover:opacity-90"
            >
              <span>Explore all channels</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {DEFAULT_CHANNELS.map((ch) => (
              <Link
                key={ch.slug}
                href="/signup"
                className="group rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 p-4 transition hover:border-[var(--accent)]"
              >
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent-text)]">
                    <Hash className="h-4 w-4" />
                  </span>
                  <span className="text-sm font-bold group-hover:text-[var(--accent-text)]">
                    {ch.slug}
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">
                  {ch.description}
                </p>
              </Link>
            ))}
          </div>
        </section>
      </main>

      {/* Compact Footer with In-Page Privacy & Terms Modals */}
      <footer className="border-t border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 text-xs text-[var(--text-muted)]">
          <span>&copy; 2026 CityCircle &middot; Your City. Your Circle.</span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setLegalModal('privacy')}
              className="min-h-[36px] font-semibold hover:text-[var(--text)] cursor-pointer"
            >
              Privacy
            </button>
            <button
              type="button"
              onClick={() => setLegalModal('terms')}
              className="min-h-[36px] font-semibold hover:text-[var(--text)] cursor-pointer"
            >
              Terms
            </button>
            <Link
              href="/signup"
              className="min-h-[36px] inline-flex items-center font-semibold text-[var(--accent-text)] hover:underline"
            >
              Get Started
            </Link>
          </div>
        </div>
      </footer>

      {/* Accessible In-Page Privacy / Terms Dialog */}
      <Motion kind="modal">{legalModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="hc-legal-modal-title"
          onClick={() => setLegalModal(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-xl"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 id="hc-legal-modal-title" className="text-lg font-bold">
                {legalModal === 'privacy'
                  ? 'CityCircle Privacy Promise'
                  : 'CityCircle Community Terms'}
              </h2>
              <button
                type="button"
                aria-label="Close dialog"
                onClick={() => setLegalModal(null)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {legalModal === 'privacy' ? (
              <div className="mt-4 space-y-3 text-sm leading-relaxed text-[var(--text-muted)]">
                <p>
                  <strong className="text-[var(--text)]">
                    Public identity by @username:
                  </strong>{' '}
                  Other community members only see your @username, chosen avatar,
                  short bio, interests, and optional social links.
                </p>
                <p>
                  <strong className="text-[var(--text)]">
                    Private details stay locked:
                  </strong>{' '}
                  Your full name, email address, date of birth, and mobile
                  number are never shown on public profiles or in search.
                </p>
                <p>
                  <strong className="text-[var(--text)]">
                    You control your circle:
                  </strong>{' '}
                  Friends-only posts are visible strictly to accepted friends,
                  and you can block or report any account at any time.
                </p>
              </div>
            ) : (
              <div className="mt-4 space-y-3 text-sm leading-relaxed text-[var(--text-muted)]">
                <p>
                  <strong className="text-[var(--text)]">
                    Keep your city welcoming:
                  </strong>{' '}
                  Treat fellow builders, students, foodies, and newcomers with
                  respect. Harassment, hate speech, doxxing, and scams lead to
                  immediate account suspension.
                </p>
                <p>
                  <strong className="text-[var(--text)]">
                    Authentic sharing:
                  </strong>{' '}
                  Only upload photos, videos, referrals, and files you have the
                  right to share. Public stories automatically expire after 24
                  hours.
                </p>
                <p>
                  <strong className="text-[var(--text)]">
                    Active moderation:
                  </strong>{' '}
                  CityCircle community admins review member reports and keep
                  channels clean and helpful for everyone.
                </p>
              </div>
            )}

            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                className="min-h-[42px] rounded-xl bg-[var(--accent)] px-5 text-sm font-semibold text-[var(--accent-contrast)] cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}</Motion>
    </div>
  );
}
