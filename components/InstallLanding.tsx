'use client';

import {
  useEffect,
  useState,
  useSyncExternalStore,
  type MouseEvent,
} from 'react';
import Image from 'next/image';
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Hash,
  History,
  Lock,
  MessageCircle,
  MoreVertical,
  Plus,
  Settings,
  Smartphone,
  SquarePlus,
  Timer,
  Users,
} from 'lucide-react';
import { usePwaInstallPrompt } from '@/lib/pwa';

type GuidePlatform = 'ios' | 'android';

interface InstallLandingProps {
  notice?: string;
}

const FEATURES = [
  {
    title: '24h Stories',
    description: 'Share real Hyderabad moments that disappear after 24 hours.',
    icon: Timer,
  },
  {
    title: 'Friends Circle',
    description: 'Keep personal posts inside your private, friends-only feed.',
    icon: Users,
  },
  {
    title: '#Channels & Polls',
    description: 'Follow city topics, vote in polls, and join channel chats.',
    icon: Hash,
  },
  {
    title: 'Private DMs',
    description: 'Send real-time private messages with spam-free requests.',
    icon: MessageCircle,
  },
] as const;

const subscribeToNothing = () => () => {};

function getDetectedPlatform(): GuidePlatform {
  if (typeof navigator === 'undefined') return 'ios';
  return /android/i.test(navigator.userAgent) ? 'android' : 'ios';
}

function getDetectedPlatformServerSnapshot(): GuidePlatform {
  return 'ios';
}

function IosShareGlyph({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M12 15V3" />
      <path d="m8.5 6.5 3.5-3.5 3.5 3.5" />
      <path d="M8 10.5H6.5A1.5 1.5 0 0 0 5 12v7.5A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V12a1.5 1.5 0 0 0-1.5-1.5H16" />
    </svg>
  );
}

function StepCard({
  step,
  title,
  children,
}: {
  step: number;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <article className="rounded-2xl border border-white/10 bg-[#0b0b0d] p-4 sm:p-5">
      <h3 className="text-sm font-bold leading-snug text-white sm:text-[15px]">
        <span className="text-[#60A5FA]">Step {step}:</span> {title}
      </h3>
      <div className="mt-3 flex min-h-[132px] items-center justify-center rounded-2xl border border-white/[0.07] bg-[#050506] p-3 sm:mt-4 sm:p-4">
        {children}
      </div>
    </article>
  );
}

function IosShareMockup() {
  return (
    <div className="w-full max-w-[310px]">
      <div className="rounded-2xl border border-white/10 bg-[#151518] p-2">
        <div className="mx-auto mb-2 flex h-8 max-w-[210px] items-center justify-center gap-1.5 rounded-xl border border-white/5 bg-white/[0.04] px-3 text-[10px] font-medium text-zinc-400">
          <Lock className="h-2.5 w-2.5" />
          <span className="truncate">hydcircle-nine.vercel.app</span>
        </div>

        <div className="grid grid-cols-5 items-center justify-items-center gap-1 rounded-xl bg-black/35 px-2 pb-1.5 pt-2">
          <ChevronLeft className="h-4 w-4 text-zinc-600" />
          <ChevronRight className="h-4 w-4 text-zinc-700" />

          <div className="flex flex-col items-center">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#0A84FF]/80 bg-[#0A84FF]/25 text-[#4DA3FF] shadow-[0_0_0_4px_rgba(10,132,255,0.14),0_0_24px_rgba(10,132,255,0.32)]">
              <IosShareGlyph className="h-5 w-5" />
            </span>
            <span className="mt-1 text-[9px] font-bold leading-none text-[#4DA3FF]">
              Share
            </span>
          </div>

          <Bookmark className="h-4 w-4 text-zinc-500" />
          <Copy className="h-4 w-4 text-zinc-500" />
        </div>
      </div>
    </div>
  );
}

function IosMenuMockup() {
  return (
    <div className="w-full max-w-[310px] overflow-hidden rounded-2xl border border-white/10 bg-[#1c1c1e]">
      <div className="flex items-center justify-between border-b border-white/10 px-3.5 py-2.5">
        <span className="text-[11px] font-semibold text-zinc-300">
          Safari Share Menu
        </span>
        <span className="text-[10px] font-medium text-zinc-500">iOS</span>
      </div>

      <div className="p-1.5">
        <div className="flex items-center gap-2.5 px-2.5 py-2 text-zinc-400">
          <Copy className="h-3.5 w-3.5" />
          <span className="text-xs">Copy</span>
        </div>

        <div className="my-1 flex items-center gap-1.5 rounded-xl border border-[#0A84FF]/70 bg-[#0A84FF]/15 px-1.5 py-2.5 shadow-[0_0_20px_rgba(10,132,255,0.16)]">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#0A84FF] text-white shadow-sm">
            <SquarePlus className="h-4 w-4" />
          </span>
          <span className="min-w-0 flex-1 text-[11px] font-bold leading-tight text-white sm:text-xs">
            Add to Home Screen
          </span>
          <Plus className="h-3 w-3 shrink-0 text-[#7CC0FF]" />
        </div>

        <div className="flex items-center gap-2.5 px-2.5 py-2 text-zinc-400">
          <Bookmark className="h-3.5 w-3.5" />
          <span className="text-xs">Add to Reading List</span>
        </div>
      </div>
    </div>
  );
}

function HomeScreenMockup() {
  return (
    <div className="flex w-full max-w-[260px] flex-col items-center justify-center py-1 text-center">
      <div className="relative">
        <div className="absolute -inset-3 rounded-[28px] bg-white/10 blur-xl" />
        <Image
          src="/icons/icon-192.png"
          alt="HydCircle app icon"
          width={72}
          height={72}
          loading="eager"
          className="relative h-[72px] w-[72px] rounded-[18px] border border-white/15 shadow-2xl"
        />
      </div>
      <p className="mt-3 text-sm font-bold text-white">HydCircle</p>
      <p className="mt-1 text-xs font-medium text-zinc-400">
        Sign up &amp; log in inside the app
      </p>
    </div>
  );
}

function AndroidChromeBarMockup() {
  return (
    <div className="w-full max-w-[320px]">
      <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-[#1c1c1e] p-2">
        <div className="flex items-center gap-0.5 pl-0.5 text-zinc-600">
          <ChevronLeft className="h-4 w-4" />
          <ChevronRight className="h-4 w-4 text-zinc-700" />
        </div>

        <div className="flex min-w-0 flex-1 items-center gap-1.5 rounded-full border border-white/10 bg-black/50 px-2.5 py-2">
          <Lock className="h-3 w-3 shrink-0 text-emerald-400" />
          <span className="truncate text-[10px] font-medium text-zinc-300">
            hydcircle-nine.vercel.app
          </span>
        </div>

        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#0A84FF]/80 bg-[#0A84FF]/25 text-[#4DA3FF] shadow-[0_0_0_4px_rgba(10,132,255,0.14),0_0_20px_rgba(10,132,255,0.3)]">
          <MoreVertical className="h-4 w-4" />
        </span>
      </div>
      <p className="mt-2 text-center text-[10px] font-medium text-zinc-500">
        Tap the highlighted 3-dot menu
      </p>
    </div>
  );
}

function AndroidChromeMenuMockup() {
  return (
    <div className="w-full max-w-[310px] overflow-hidden rounded-2xl border border-white/10 bg-[#1c1c1e]">
      <div className="flex items-center justify-between border-b border-white/10 px-3.5 py-2">
        <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-500">
          Chrome Menu
        </span>
        <MoreVertical className="h-3.5 w-3.5 text-zinc-500" />
      </div>

      <div className="space-y-0.5 p-1.5">
        <div className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-zinc-400">
          <Plus className="h-3.5 w-3.5" />
          <span className="text-xs">New tab</span>
        </div>

        <div className="flex items-center gap-2.5 rounded-xl border border-[#0A84FF]/70 bg-[#0A84FF]/15 px-2.5 py-2.5 shadow-[0_0_20px_rgba(10,132,255,0.16)]">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#0A84FF] text-white">
            <Download className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold leading-tight text-white sm:text-xs">
              Install app
            </p>
            <p className="mt-0.5 text-[10px] font-semibold leading-tight text-[#9CCBFF]">
              or Add to Home Screen
            </p>
            <p className="mt-0.5 text-[9px] leading-tight text-blue-100/55">
              Adds HydCircle to your Home Screen
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-zinc-400">
          <History className="h-3.5 w-3.5" />
          <span className="text-xs">History</span>
        </div>
        <div className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-zinc-400">
          <Settings className="h-3.5 w-3.5" />
          <span className="text-xs">Settings</span>
        </div>
      </div>
    </div>
  );
}

function IosGuide() {
  return (
    <div className="space-y-3">
      <StepCard step={1} title="Tap the Share button">
        <IosShareMockup />
      </StepCard>
      <StepCard step={2} title="Tap Add to Home Screen">
        <IosMenuMockup />
      </StepCard>
      <StepCard step={3} title="Open HydCircle from Home Screen">
        <HomeScreenMockup />
      </StepCard>
    </div>
  );
}

function AndroidGuide() {
  const { canInstall, promptInstall } = usePwaInstallPrompt();
  const [installFeedback, setInstallFeedback] = useState('');

  async function handleInstall() {
    const outcome = await promptInstall();
    if (outcome === 'accepted') {
      setInstallFeedback(
        'Installing HydCircle — open it from your Home Screen.'
      );
    } else if (outcome === 'unavailable') {
      setInstallFeedback('Use the Chrome menu steps below to install.');
    }
  }

  return (
    <div className="space-y-3">
      {(canInstall || installFeedback) && (
        <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-3">
          {canInstall && (
            <button
              type="button"
              onClick={() => void handleInstall()}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-white px-4 text-sm font-extrabold text-black transition hover:bg-zinc-100 active:scale-[0.99] cursor-pointer"
            >
              <Download className="h-4 w-4" strokeWidth={2.5} />
              <span>Install HydCircle App</span>
            </button>
          )}
          {installFeedback && (
            <p className="text-center text-[11px] font-medium text-zinc-400">
              {installFeedback}
            </p>
          )}
        </div>
      )}

      <StepCard step={1} title="Tap the 3-dot Menu (⋮)">
        <AndroidChromeBarMockup />
      </StepCard>
      <StepCard step={2} title="Tap Install App / Add to Home Screen">
        <AndroidChromeMenuMockup />
      </StepCard>
      <StepCard step={3} title="Launch from Home Screen">
        <HomeScreenMockup />
      </StepCard>
    </div>
  );
}

export default function InstallLanding({ notice }: InstallLandingProps) {
  const [selectedPlatform, setSelectedPlatform] =
    useState<GuidePlatform | null>(null);
  const detectedPlatform = useSyncExternalStore(
    subscribeToNothing,
    getDetectedPlatform,
    getDetectedPlatformServerSnapshot
  );
  const activePlatform = selectedPlatform ?? detectedPlatform;

  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const previousHtmlBg = html.style.backgroundColor;
    const previousBodyBg = body.style.backgroundColor;

    html.style.backgroundColor = '#000000';
    body.style.backgroundColor = '#000000';

    return () => {
      html.style.backgroundColor = previousHtmlBg;
      body.style.backgroundColor = previousBodyBg;
    };
  }, []);

  function scrollToGuide(event: MouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    const guide = document.getElementById('install-guide');
    if (!guide) return;

    const reduceMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    guide.scrollIntoView({
      behavior: reduceMotion ? 'auto' : 'smooth',
      block: 'start',
    });
  }

  return (
    <div className="relative flex min-h-screen w-full flex-col overflow-x-hidden bg-[#000000] text-white [color-scheme:dark]">
      {/* Top Bar */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#000000]/88 backdrop-blur-xl safe-pt safe-px">
        <div className="mx-auto flex w-full max-w-2xl items-center justify-between gap-1.5 px-4 py-3 sm:gap-2 sm:px-6">
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <Image
              src="/icons/icon-192.png"
              alt=""
              width={36}
              height={36}
              loading="eager"
              className="h-9 w-9 rounded-xl border border-white/10"
            />
            <span className="text-xs font-extrabold tracking-tight text-white min-[350px]:text-sm sm:text-base">
              HydCircle
            </span>
          </div>

          <span className="inline-flex min-w-0 items-center gap-1 rounded-full border border-white/15 bg-white/[0.06] px-2 py-1 text-[9px] font-semibold leading-none text-zinc-300 min-[350px]:text-[10px] sm:gap-1.5 sm:px-3 sm:text-[11px]">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
            <span className="truncate">Hyderabad&apos;s Community App</span>
          </span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-2xl flex-1 px-4 pb-16 sm:px-6 sm:pb-20">
        {notice && (
          <div
            role="status"
            className="mt-5 flex items-center justify-center gap-2.5 rounded-2xl border border-white/15 bg-white/[0.06] px-4 py-3 text-center text-xs font-semibold leading-relaxed text-white sm:text-sm"
          >
            <Smartphone className="h-4 w-4 shrink-0 text-zinc-300" />
            <span>{notice}</span>
          </div>
        )}

        {/* Hero */}
        <section className="pb-8 pt-10 text-center sm:pb-10 sm:pt-14">
          <h1 className="mx-auto max-w-lg text-balance text-[2.4rem] font-extrabold leading-[1.04] tracking-[-0.045em] text-white sm:text-6xl">
            Hyderabad&apos;s Community App
          </h1>

          <p className="mx-auto mt-4 max-w-lg text-pretty text-sm leading-6 text-zinc-400 sm:text-base sm:leading-7">
            Public{' '}
            <span className="font-semibold text-zinc-200">#channels</span>, a{' '}
            <span className="font-semibold text-zinc-200">
              Friends-only circle
            </span>
            , 24h Stories, and real-time DMs — built exclusively as a mobile
            app.
          </p>

          <div className="mt-7 flex flex-col items-center gap-2.5">
            <a
              href="#install-guide"
              onClick={scrollToGuide}
              className="inline-flex min-h-[52px] w-full max-w-xs items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-white px-4 text-sm font-extrabold text-black shadow-[0_16px_40px_-18px_rgba(255,255,255,0.45)] transition hover:bg-zinc-100 active:scale-[0.99] sm:w-auto sm:px-6 sm:text-[15px]"
            >
              <Download className="h-4 w-4 shrink-0" strokeWidth={2.5} />
              <span>Install App to Get Started</span>
              <span aria-hidden="true" className="text-base leading-none">
                ↓
              </span>
            </a>
            <p className="text-[11px] font-medium text-zinc-500">
              No web sign-up · Install to open HydCircle
            </p>
          </div>
        </section>

        {/* Feature Cards 2x2 */}
        <section
          aria-label="HydCircle features"
          className="grid grid-cols-2 gap-3 sm:gap-4"
        >
          {FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <div
                key={feature.title}
                className="flex h-full flex-col rounded-2xl border border-white/10 bg-[#0b0b0d] p-4 sm:p-5"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.06] text-white">
                  <Icon className="h-[18px] w-[18px]" />
                </div>
                <h2 className="mt-3 text-sm font-bold tracking-tight text-white sm:text-base">
                  {feature.title}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-400 sm:text-[13px]">
                  {feature.description}
                </p>
              </div>
            );
          })}
        </section>

        {/* Install Guide */}
        <section
          id="install-guide"
          aria-labelledby="install-guide-title"
          className="mt-12 scroll-mt-24 sm:mt-16"
        >
          <div className="text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-400">
              <Smartphone className="h-3 w-3" />
              2-minute setup
            </span>
            <h2
              id="install-guide-title"
              className="mt-3 text-2xl font-extrabold tracking-tight text-white sm:text-3xl"
            >
              Install HydCircle Guide
            </h2>
            <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-zinc-400">
              Add HydCircle to your Home Screen. It opens full-screen like a
              native app.
            </p>
          </div>

          <div className="mt-6 rounded-3xl border border-white/10 bg-[#08080a] p-3 shadow-[0_24px_80px_-40px_rgba(255,255,255,0.18)] sm:p-5">
            <div
              role="tablist"
              aria-label="Choose your phone platform"
              className="grid grid-cols-2 gap-1 rounded-2xl border border-white/10 bg-black p-1"
            >
              <button
                type="button"
                role="tab"
                id="install-tab-ios"
                aria-selected={activePlatform === 'ios'}
                aria-controls="install-panel-ios"
                onClick={() => setSelectedPlatform('ios')}
                className={`inline-flex min-h-[44px] items-center justify-center rounded-xl text-xs font-bold transition cursor-pointer sm:text-sm ${
                  activePlatform === 'ios'
                    ? 'bg-white text-black shadow-sm'
                    : 'text-zinc-400 hover:bg-white/[0.05] hover:text-white'
                }`}
              >
                iOS Safari
              </button>
              <button
                type="button"
                role="tab"
                id="install-tab-android"
                aria-selected={activePlatform === 'android'}
                aria-controls="install-panel-android"
                onClick={() => setSelectedPlatform('android')}
                className={`inline-flex min-h-[44px] items-center justify-center rounded-xl text-xs font-bold transition cursor-pointer sm:text-sm ${
                  activePlatform === 'android'
                    ? 'bg-white text-black shadow-sm'
                    : 'text-zinc-400 hover:bg-white/[0.05] hover:text-white'
                }`}
              >
                Android Chrome
              </button>
            </div>

            <div
              id={
                activePlatform === 'ios'
                  ? 'install-panel-ios'
                  : 'install-panel-android'
              }
              role="tabpanel"
              aria-labelledby={
                activePlatform === 'ios'
                  ? 'install-tab-ios'
                  : 'install-tab-android'
              }
              className="mt-4"
            >
              {activePlatform === 'ios' ? <IosGuide /> : <AndroidGuide />}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/10 px-4 py-6 text-center text-[11px] font-medium text-zinc-600">
        &copy; 2026 HydCircle · Made for Hyderabad
      </footer>
    </div>
  );
}
