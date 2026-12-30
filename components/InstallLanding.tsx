'use client';

import {
  useState,
  useSyncExternalStore,
  type MouseEvent,
} from 'react';
import Image from 'next/image';
import {
  ArrowDown,
  ArrowUpRight,
  Bike,
  Bookmark,
  Briefcase,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Compass,
  Copy,
  Download,
  Globe,
  Hash,
  Heart,
  History,
  Layers,
  Lock,
  MessageCircle,
  MoreVertical,
  PartyPopper,
  Search,
  Settings,
  ShieldCheck,
  Smartphone,
  Sparkles,
  SquarePlus,
  Users,
  Zap,
} from 'lucide-react';
import { DirectMessageNavIcon } from '@/components/circles/CircleCategoryMeta';
import {
  detectInstallPlatform,
  LANDING_CONTENT,
  type InstallGuidePlatform,
} from '@/lib/landing-utils';
import { usePwaInstallPrompt } from '@/lib/pwa';

interface InstallLandingProps {
  notice?: string;
}

const subscribeToNothing = () => () => {};

function getClientPlatformSnapshot(): InstallGuidePlatform {
  if (typeof navigator === 'undefined') return 'ios';
  return detectInstallPlatform(navigator.userAgent);
}

function getServerPlatformSnapshot(): InstallGuidePlatform {
  return 'ios';
}

const VERIFIED_LANDING_GIFS = [
  {
    id: 'l1EthufrdtKeqyBeU',
    label: 'Chai Break',
    url: 'https://media.giphy.com/media/l1EthufrdtKeqyBeU/200w.gif',
  },
  {
    id: 'l3q2K5jinAlChoCLS',
    label: 'Mind Blown',
    url: 'https://media.giphy.com/media/l3q2K5jinAlChoCLS/200w.gif',
  },
  {
    id: 'y0NFayaBeiWEU',
    label: 'Game On',
    url: 'https://media.giphy.com/media/y0NFayaBeiWEU/200w.gif',
  },
] as const;

const CIRCLE_CATEGORIES_PREVIEW = [
  { label: 'Bike Rides', icon: Bike, members: '184' },
  { label: 'Events', icon: Calendar, members: '312' },
  { label: 'Parties', icon: PartyPopper, members: '126' },
  { label: 'Companies & Jobs', icon: Briefcase, members: '420' },
] as const;

const REACTION_EMOJIS = ['❤️', '😂', '🔥', '👍', '😮'] as const;

const HOW_TO_USE_STEPS = [
  {
    num: '01',
    title: 'Install & Enter Your City',
    body: 'Add CityCircle to your Home Screen in 5 seconds and enter the live Hyderabad server—with Bengaluru, Mumbai, Delhi NCR, Pune & Chennai unlocking next.',
    tag: 'Hyderabad Live · Multi-City Ready',
  },
  {
    num: '02',
    title: 'Pick Your Feed or Join a Circle',
    body: 'Switch seamlessly between For You (Public + #communities) and Following (Friends + Followers-Only Stories), or tap Circles to join curated local groups.',
    tag: 'For You · Following · Circles',
  },
  {
    num: '03',
    title: 'Post, Discuss & Chat in Real Time',
    body: 'Share up to 10 photos or videos in crisp edge-to-edge OLED frames, react to threaded comments with emojis, and DM your circle with instant GIPHY replies.',
    tag: '10-Media Carousels · Live DMs',
  },
] as const;

const LIVE_TODAY_ITEMS = [
  'Hyderabad Live City Server & Online Count',
  'Public & Approval-Gated Private Circles + Admin Portals',
  'Instagram-Style Edge-to-Edge Feed & 10-Media Carousels',
  '100dvh Full-Screen 24h Stories & Dedicated Notifications',
  'Full-Screen Real-Time Chat + Verified GIPHY Picker',
  'Pure #000000 OLED Theme & 120fps Snappy GPU Motion',
] as const;

const COMING_NEXT_ITEMS = [
  'Pan-India & Global Cities (Bengaluru, Mumbai, Delhi NCR, Pune, Chennai)',
  'One-Tap Event RSVPs, QR Check-Ins & Route Maps',
  'Verified Company Orgs & Warm Referral Pipelines',
  'Native Web Push Alerts for Replies & Circle Approvals',
] as const;

function IosShareGlyph({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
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

function EditorialPhoto({
  src,
  alt,
  eager = false,
  className = '',
  fallbackGradient = 'from-zinc-900 via-[#090d16] to-black',
}: {
  src: string;
  alt: string;
  eager?: boolean;
  className?: string;
  fallbackGradient?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        aria-label={alt}
        className={`bg-gradient-to-br ${fallbackGradient} ${className}`}
      />
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

function GifTile({
  url,
  label,
}: {
  url: string;
  label: string;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-[#222222] bg-[#0B0B0D]">
      {failed ? (
        <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-blue-600/20 via-zinc-900 to-black p-2 text-center">
          <Sparkles className="h-4 w-4 text-blue-400" />
          <span className="mt-1 text-[10px] font-bold text-white/85">
            {label} GIF
          </span>
        </div>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt={`${label} GIF preview`}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      )}
      <span className="pointer-events-none absolute bottom-1.5 left-1.5 rounded-md border border-white/15 bg-black/75 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-white backdrop-blur-xs">
        GIF · {label}
      </span>
    </div>
  );
}

function InstallStepCard({
  step,
  title,
  subtitle,
  children,
}: {
  step: string;
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <article className="flex flex-col justify-between rounded-2xl border border-[#222222] bg-[#070708] p-4 sm:p-5">
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center rounded-full border border-[#262629] bg-[#111113] px-2.5 py-0.5 text-[10px] font-extrabold tracking-[0.14em] text-zinc-300">
            STEP {step}
          </span>
        </div>
        <h3 className="mt-2.5 text-sm font-extrabold leading-snug text-white sm:text-[15px]">
          {title}
        </h3>
        <p className="mt-1 text-xs leading-relaxed text-zinc-400">{subtitle}</p>
      </div>

      <div className="mt-4 flex min-h-[138px] items-center justify-center rounded-2xl border border-[#1E1E22] bg-[#000000] p-3.5">
        {children}
      </div>
    </article>
  );
}

export default function InstallLanding({ notice }: InstallLandingProps) {
  const { canInstall, promptInstall } = usePwaInstallPrompt();
  const [installNotice, setInstallNotice] = useState('');
  const [selectedPlatform, setSelectedPlatform] =
    useState<InstallGuidePlatform | null>(null);

  const detectedPlatform = useSyncExternalStore(
    subscribeToNothing,
    getClientPlatformSnapshot,
    getServerPlatformSnapshot
  );
  const activePlatform = selectedPlatform ?? detectedPlatform;

  // Interactive micro-demo states in Bento Card 3
  const [demoLiked, setDemoLiked] = useState(true);
  const [demoHeartKey, setDemoHeartKey] = useState(0);
  const [demoSlide, setDemoSlide] = useState(0);
  const [demoStoryAudience, setDemoStoryAudience] = useState<
    'public' | 'followers'
  >('public');
  const [demoStoryLiked, setDemoStoryLiked] = useState(true);
  const [demoReaction, setDemoReaction] = useState<string>('🔥');

  function scrollToSection(id: string) {
    const el = document.getElementById(id);
    if (!el) return;
    const reduceMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({
      behavior: reduceMotion ? 'auto' : 'smooth',
      block: 'start',
    });
  }

  async function handlePrimaryDownloadClick(
    e?: MouseEvent<HTMLAnchorElement | HTMLButtonElement>
  ) {
    e?.preventDefault();
    if (canInstall) {
      const outcome = await promptInstall();
      if (outcome === 'accepted') {
        setInstallNotice(
          'Installing CityCircle — launch it directly from your Home Screen.'
        );
        return;
      }
    }
    scrollToSection(LANDING_CONTENT.downloadGuideId);
  }

  return (
    <div
      data-testid="flagship-install-landing"
      className="relative flex min-h-screen w-full flex-col overflow-x-clip bg-[#000000] text-[#FFFFFF] selection:bg-[#2563EB] selection:text-white"
    >
      {/* Subtle Top Radial OLED Aura */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[440px] bg-[radial-gradient(ellipse_70%_45%_at_50%_0%,rgba(37,99,235,0.16),rgba(0,0,0,0))]"
      />

      {/* =====================================================================
          1. STICKY MINIMAL HEADER
         ===================================================================== */}
      <header className="sticky top-0 z-40 border-b border-[#1D1D20] bg-[#000000]/88 backdrop-blur-xl safe-pt safe-px">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-1.5 px-3 py-2.5 sm:gap-2 sm:px-6 sm:py-3">
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-3">
            <Image
              src="/icons/icon-192.png"
              unoptimized
              alt={LANDING_CONTENT.brandName}
              width={34}
              height={34}
              loading="eager"
              className="h-7 w-7 shrink-0 rounded-lg border border-[#26262A] sm:h-9 sm:w-9 sm:rounded-xl"
            />
            <span className="shrink-0 text-sm font-extrabold tracking-tight text-white sm:text-lg">
              {LANDING_CONTENT.brandName}
            </span>

            <span
              data-testid="landing-live-badge"
              className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#222226] bg-[#0B0B0E] px-2 py-0.5 text-[9.5px] font-bold leading-none text-zinc-200 sm:gap-1.5 sm:px-3 sm:py-1 sm:text-[11px]"
            >
              <span className="relative flex h-1.5 w-1.5 sm:h-2 sm:w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#22C55E] opacity-75 motion-reduce:hidden" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-[#22C55E] sm:h-2 sm:w-2" />
              </span>
              <span className="hidden min-[385px]:inline">
                {LANDING_CONTENT.liveBadge}
              </span>
              <span className="min-[385px]:hidden">Hyd · Live</span>
            </span>
          </div>

          <a
            href={LANDING_CONTENT.downloadGuideAnchor}
            data-testid="landing-header-download"
            onClick={(e) => void handlePrimaryDownloadClick(e)}
            className="inline-flex min-h-[34px] shrink-0 items-center justify-center rounded-full bg-white px-3 text-[11px] font-extrabold text-black transition hover:bg-zinc-200 active:scale-[0.98] sm:min-h-[38px] sm:px-4 sm:text-xs cursor-pointer"
          >
            <span>Download App</span>
          </a>
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-6xl flex-1 px-4 pb-20 sm:px-6 sm:pb-28">
        {(notice || installNotice) && (
          <div
            role="status"
            className="mx-auto mt-5 flex max-w-2xl items-center justify-center gap-2.5 rounded-2xl border border-[#242429] bg-[#0A0A0D] px-4 py-3 text-center text-xs font-semibold leading-relaxed text-zinc-200 sm:text-sm"
          >
            <Smartphone className="h-4 w-4 shrink-0 text-[#22C55E]" />
            <span>{installNotice || notice}</span>
          </div>
        )}

        {/* =====================================================================
            2. CINEMATIC HERO SECTION (ABOVE THE FOLD)
           ===================================================================== */}
        <section
          aria-labelledby="hero-headline"
          className="pt-9 pb-12 sm:pt-14 sm:pb-16"
        >
          <div className="mx-auto max-w-3xl text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#222226] bg-[#0A0A0C] px-3.5 py-1.5 text-[11px] font-bold tracking-wide text-zinc-300">
              <span className="h-1.5 w-1.5 rounded-full bg-[#2563EB]" />
              <span>Pure OLED Social Network for Real Cities</span>
            </div>

            <h1
              id="hero-headline"
              className="mt-5 text-balance text-[2.55rem] font-extrabold leading-[1.02] tracking-[-0.045em] text-white min-[400px]:text-5xl sm:text-6xl lg:text-[4.35rem]"
            >
              {LANDING_CONTENT.tagline}
            </h1>

            <p className="mx-auto mt-4 max-w-2xl text-pretty text-sm leading-relaxed text-zinc-400 sm:mt-5 sm:text-lg sm:leading-relaxed">
              {LANDING_CONTENT.subheadline}
            </p>

            <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:mt-8 sm:flex-row">
              <a
                href={LANDING_CONTENT.downloadGuideAnchor}
                data-testid="landing-hero-download"
                onClick={(e) => void handlePrimaryDownloadClick(e)}
                className="inline-flex min-h-[52px] w-full max-w-xs items-center justify-center gap-2 rounded-full bg-white px-6 text-sm font-extrabold text-black shadow-[0_18px_48px_-16px_rgba(255,255,255,0.45)] transition hover:bg-zinc-200 active:scale-[0.98] sm:w-auto sm:px-7 sm:text-[15px] cursor-pointer"
              >
                <Download className="h-4 w-4 shrink-0" strokeWidth={2.5} />
                <span>Download CityCircle</span>
                <ArrowDown className="h-4 w-4 shrink-0" strokeWidth={2.5} />
              </a>

              <a
                href="#features"
                data-testid="landing-explore-features"
                onClick={(e) => {
                  e.preventDefault();
                  scrollToSection('features');
                }}
                className="inline-flex min-h-[52px] w-full max-w-xs items-center justify-center gap-1.5 rounded-full border border-[#26262B] bg-[#0B0B0E] px-6 text-sm font-bold text-zinc-200 transition hover:border-zinc-500 hover:text-white sm:w-auto cursor-pointer"
              >
                <span>Explore Features</span>
                <ArrowUpRight className="h-4 w-4 text-zinc-400" />
              </a>
            </div>
          </div>

          {/* Full-Bleed Dark-Vignetted Editorial Hero Frame */}
          <div className="relative mt-9 overflow-hidden rounded-[28px] border border-[#222222] bg-[#070709] shadow-[0_32px_100px_-36px_rgba(37,99,235,0.28)] sm:mt-12 sm:rounded-[34px]">
            <div className="relative aspect-[4/5] w-full sm:aspect-[16/9]">
              <EditorialPhoto
                src="/landing/hero-rooftop.png"
                alt="Young creators and builders connecting at an evening rooftop social in Hyderabad"
                eager
                className="h-full w-full object-cover"
              />
              {/* OLED Edge Vignettes */}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#000000] via-[#000000]/35 to-[#000000]/20" />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#000000]/55 via-transparent to-[#000000]/55" />

              {/* Top-left floating live server pill */}
              <div className="absolute left-3.5 top-3.5 sm:left-6 sm:top-6">
                <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/70 px-3 py-1.5 text-[11px] font-bold text-white backdrop-blur-md">
                  <span className="h-2 w-2 rounded-full bg-[#22C55E]" />
                  <span>{LANDING_CONTENT.liveBadge} · Active Tonight</span>
                </div>
              </div>

              {/* Bottom Glass Feature Pills */}
              <div className="absolute inset-x-0 bottom-0 flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-end sm:p-7">
                <div className="max-w-md">
                  <p className="text-xs font-bold uppercase tracking-[0.14em] text-zinc-400">
                    Real People · Zero Noise
                  </p>
                  <p className="mt-1 text-base font-extrabold leading-snug text-white sm:text-xl">
                    Rooftop socials, dawn rides, founder referrals &amp; late-night
                    chai runs—all in one city app.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 sm:justify-end sm:gap-2">
                  {[
                    'Pure OLED Black',
                    'Real-Time Chat + GIFs',
                    'Public & Private Circles',
                  ].map((pill) => (
                    <span
                      key={pill}
                      className="inline-flex items-center rounded-full border border-white/15 bg-black/70 px-3 py-1.5 text-[11px] font-bold text-white backdrop-blur-md"
                    >
                      {pill}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* =====================================================================
            3. INTERACTIVE FEATURE BENTO SHOWCASE
           ===================================================================== */}
        <section
          id="features"
          aria-labelledby="features-heading"
          className="scroll-mt-20 space-y-6 pt-4 pb-16 sm:space-y-8 sm:pb-24"
        >
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-[#2563EB]">
                Crafted For Your City
              </p>
              <h2
                id="features-heading"
                className="mt-2 text-2xl font-extrabold tracking-tight text-white sm:text-4xl"
              >
                Every local moment, engineered at 120fps.
              </h2>
            </div>
            <p className="max-w-md text-xs leading-relaxed text-zinc-400 sm:text-sm">
              No infinite rage-bait, no cluttered chrome—just crisp edge-to-edge
              media, approval-gated circles, and instant city discovery.
            </p>
          </div>

          {/* Top 2 Editorial Bento Cards */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Bento Card 1 — City Circles & Discussions */}
            <article
              data-testid="bento-card-circles"
              className="group relative flex flex-col justify-between overflow-hidden rounded-[28px] border border-[#222222] bg-[#070709]"
            >
              <div className="relative aspect-[16/10] w-full overflow-hidden">
                <EditorialPhoto
                  src="/landing/circles-rides.png"
                  alt="Deccan hills dawn motorcycle ride circle near Hyderabad"
                  fallbackGradient="from-amber-950/50 via-zinc-900 to-black"
                  className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.02]"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#070709] via-[#070709]/45 to-transparent" />

                <div className="absolute left-4 top-4 flex flex-wrap gap-1.5">
                  {CIRCLE_CATEGORIES_PREVIEW.map((cat) => {
                    const Icon = cat.icon;
                    return (
                      <span
                        key={cat.label}
                        className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/75 px-2.5 py-1 text-[10px] font-bold text-white backdrop-blur-md"
                      >
                        <Icon className="h-3 w-3 text-zinc-300" />
                        <span>{cat.label}</span>
                      </span>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-4 p-5 pt-2 sm:p-7 sm:pt-3">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.14em] text-emerald-400">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>City Circles &amp; Circle-Only Discussions</span>
                  </div>
                  <h3 className="mt-1.5 text-xl font-extrabold tracking-tight text-white sm:text-2xl">
                    Curated circles with high-signal membership.
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-zinc-400 sm:text-sm">
                    Browse category-wise Circles across Bike Rides, Events,
                    Parties, and Companies &amp; Jobs. Keep Circles open to the
                    city or gate entry with a custom{' '}
                    <span className="font-semibold text-zinc-200">
                      “Why do you want to join?”
                    </span>{' '}
                    application reviewed in a dedicated Circle Admin Portal—with
                    Discussions strictly isolated inside the Circle.
                  </p>
                </div>

                {/* Mini OLED Approval Application UI Preview */}
                <div className="rounded-2xl border border-[#222226] bg-[#000000] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-extrabold">
                        JH
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-extrabold text-white">
                          Jubilee Hills Afterhours
                        </p>
                        <p className="text-[10px] text-zinc-400">
                          Private Circle · Circle Admin Queue
                        </p>
                      </div>
                    </div>
                    <span className="rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-0.5 text-[10px] font-bold text-zinc-200">
                      Discussions · Circle only
                    </span>
                  </div>
                  <div className="rounded-xl border border-[#1E1E22] bg-[#0A0A0D] px-3 py-2 text-[11px] text-zinc-300">
                    <span className="font-bold text-zinc-400">
                      Why do you want to join?
                    </span>{' '}
                    “Product designer in Kondapur — hosting vinyl &amp; espresso
                    sessions!”
                  </div>
                </div>
              </div>
            </article>

            {/* Bento Card 2 — Real-World Meetups & @/# Discovery */}
            <article
              data-testid="bento-card-discovery"
              className="group relative flex flex-col justify-between overflow-hidden rounded-[28px] border border-[#222222] bg-[#070709]"
            >
              <div className="relative aspect-[16/10] w-full overflow-hidden">
                <EditorialPhoto
                  src="/landing/city-meetup.png"
                  alt="Hyderabad tech builders meeting at a dark minimalist specialty coffee shop in HITEC City"
                  fallbackGradient="from-blue-950/50 via-zinc-900 to-black"
                  className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.02]"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#070709] via-[#070709]/45 to-transparent" />

                <div className="absolute left-4 top-4 flex flex-wrap gap-1.5">
                  {['@ Users', '#hyd-builders', '#tech-jobs', '#biryani-hunt'].map(
                    (chip) => (
                      <span
                        key={chip}
                        className="inline-flex items-center rounded-full border border-white/15 bg-black/75 px-2.5 py-1 text-[10px] font-bold text-white backdrop-blur-md"
                      >
                        {chip}
                      </span>
                    )
                  )}
                </div>
              </div>

              <div className="space-y-4 p-5 pt-2 sm:p-7 sm:pt-3">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#60A5FA]">
                    <Compass className="h-3.5 w-3.5" />
                    <span>Real-World Meetups &amp; @ / # Discovery</span>
                  </div>
                  <h3 className="mt-1.5 text-xl font-extrabold tracking-tight text-white sm:text-2xl">
                    Instant prefix search for people &amp; communities.
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-zinc-400 sm:text-sm">
                    From HITEC City AI coffee jams to walk-in hiring referrals,
                    tap Search and type{' '}
                    <span className="font-bold text-white">@</span> to find
                    builders and creators in your city or{' '}
                    <span className="font-bold text-white">#</span> to jump
                    straight into active local community channels.
                  </p>
                </div>

                {/* Mini Prefix Search UI Preview */}
                <div className="rounded-2xl border border-[#222226] bg-[#000000] p-3.5 space-y-2.5">
                  <div className="flex items-center gap-2 rounded-full border border-[#26262B] bg-[#0B0B0F] px-3.5 py-2 text-xs text-zinc-200">
                    <Search className="h-3.5 w-3.5 text-zinc-400" />
                    <span className="font-semibold text-white">
                      @ananya_ai
                    </span>
                    <span className="ml-auto text-[10px] font-bold text-[#22C55E]">
                      ● Online
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#25252A] bg-[#101014] px-2.5 py-1 font-bold text-white">
                      @ Users
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#25252A] bg-[#101014] px-2.5 py-1 font-bold text-zinc-300">
                      <Hash className="h-3 w-3" />
                      <span>Communities</span>
                    </span>
                    <span className="ml-auto text-[10px] font-medium text-zinc-500">
                      Zero algorithmic ranking
                    </span>
                  </div>
                </div>
              </div>
            </article>
          </div>

          {/* Bento Card 3 — Live Animated UI Showcase & Verified GIF Loops (4 Micro-Demos) */}
          <div
            data-testid="bento-card-micro-demos"
            className="rounded-[28px] border border-[#222222] bg-[#050507] p-5 sm:p-7"
          >
            <div className="flex flex-col justify-between gap-2 border-b border-[#19191D] pb-5 sm:flex-row sm:items-center">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-zinc-400">
                  Interactive UI Micro-Demos
                </p>
                <h3 className="mt-1 text-lg font-extrabold text-white sm:text-2xl">
                  Built like a native flagship—tap any preview below.
                </h3>
              </div>
              <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-[#242429] bg-[#0D0D10] px-3 py-1 text-[11px] font-bold text-zinc-300">
                <Zap className="h-3.5 w-3.5 text-amber-400" />
                <span>GPU Transform &amp; Opacity Only</span>
              </span>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
              {/* Micro-Demo 1: Instagram-Style Edge-to-Edge Feed & 10-Media Carousel */}
              <div className="flex flex-col justify-between rounded-2xl border border-[#202024] bg-[#000000] p-4 space-y-3.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-white">
                    <Layers className="h-3.5 w-3.5 text-[#60A5FA]" />
                    <span>Edge-to-Edge Feed &amp; 10-Media Carousels</span>
                  </span>
                  <span className="rounded-full border border-white/15 bg-white/[0.06] px-2 py-0.5 text-[10px] font-extrabold tabular-nums text-white">
                    {demoSlide + 1}/10
                  </span>
                </div>

                <div className="overflow-hidden rounded-xl border border-[#1E1E22] bg-[#09090C]">
                  <div className="flex items-center justify-between px-3 py-2">
                    <div className="flex items-center gap-2">
                      <span className="h-5 w-5 rounded-full bg-gradient-to-tr from-blue-500 to-cyan-300" />
                      <span className="text-[11px] font-extrabold text-white">
                        @luffyxroy
                      </span>
                    </div>
                    <span className="text-[10px] text-zinc-500">•••</span>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setDemoSlide((prev) => (prev + 1) % 3)
                    }
                    className="relative block aspect-[16/9] w-full overflow-hidden bg-zinc-950 text-left cursor-pointer"
                  >
                    <EditorialPhoto
                      src={
                        demoSlide === 0
                          ? '/landing/hero-rooftop.png'
                          : demoSlide === 1
                            ? '/landing/circles-rides.png'
                            : '/landing/city-meetup.png'
                      }
                      alt="Interactive carousel slide preview"
                      className="h-full w-full object-cover transition duration-300"
                    />
                  </button>

                  {/* Centered Carousel Dots + Action Bar */}
                  <div className="space-y-2 px-3 py-2.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          aria-label="Toggle demo heart pop"
                          onClick={() => {
                            setDemoLiked((prev) => !prev);
                            setDemoHeartKey((prev) => prev + 1);
                          }}
                          className="inline-flex items-center gap-1 text-xs font-bold text-white cursor-pointer"
                        >
                          <Heart
                            key={demoHeartKey}
                            className={`h-4 w-4 animate-cc-heart-pop ${
                              demoLiked
                                ? 'fill-[#EF4444] text-[#EF4444]'
                                : 'text-white'
                            }`}
                          />
                          <span className="tabular-nums">
                            {demoLiked ? 128 : 127}
                          </span>
                        </button>
                        <MessageCircle className="h-4 w-4 text-zinc-300" />
                        <DirectMessageNavIcon className="h-4 w-4 text-zinc-300" />
                      </div>

                      <div className="flex items-center gap-1">
                        {[0, 1, 2].map((dot) => (
                          <button
                            key={dot}
                            type="button"
                            aria-label={`Preview slide ${dot + 1}`}
                            onClick={() => setDemoSlide(dot)}
                            className={`h-1.5 rounded-full transition-all cursor-pointer ${
                              demoSlide === dot
                                ? 'w-3.5 bg-white'
                                : 'w-1.5 bg-zinc-600'
                            }`}
                          />
                        ))}
                      </div>

                      <Bookmark className="h-4 w-4 text-zinc-300" />
                    </div>
                    <p className="text-[11px] text-zinc-400">
                      Zero overlays on photos · 9:16 portrait or 1:1 carousels.
                    </p>
                  </div>
                </div>
              </div>

              {/* Micro-Demo 2: 24h Public & Followers-Only Full-Screen Stories */}
              <div className="flex flex-col justify-between rounded-2xl border border-[#202024] bg-[#000000] p-4 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-white">
                    24h Full-Screen Stories
                  </span>
                  <div className="inline-flex rounded-full border border-[#25252A] bg-[#0D0D10] p-0.5 text-[10px] font-bold">
                    <button
                      type="button"
                      onClick={() => setDemoStoryAudience('public')}
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 transition cursor-pointer ${
                        demoStoryAudience === 'public'
                          ? 'bg-white text-black'
                          : 'text-zinc-400'
                      }`}
                    >
                      <Globe className="h-2.5 w-2.5" />
                      <span>Public</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDemoStoryAudience('followers')}
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 transition cursor-pointer ${
                        demoStoryAudience === 'followers'
                          ? 'bg-white text-black'
                          : 'text-zinc-400'
                      }`}
                    >
                      <Lock className="h-2.5 w-2.5" />
                      <span>Followers Only</span>
                    </button>
                  </div>
                </div>

                <div className="flex flex-col justify-between rounded-xl border border-[#1E1E22] bg-gradient-to-b from-[#11131A] via-[#090A0E] to-[#000000] p-3.5 space-y-4">
                  <div className="space-y-2">
                    <div className="flex gap-1">
                      <span className="h-0.5 flex-1 rounded-full bg-white" />
                      <span className="h-0.5 flex-1 rounded-full bg-white/75" />
                      <span className="h-0.5 flex-1 rounded-full bg-white/25" />
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-extrabold text-white">
                        @ananya_ai · 14m
                      </span>
                      <span className="rounded-full border border-white/15 bg-white/10 px-2 py-0.5 text-[9px] font-bold text-white">
                        {demoStoryAudience === 'followers'
                          ? 'Followers Only'
                          : 'Public · For You'}
                      </span>
                    </div>
                  </div>

                  <p className="py-2 text-center text-xs font-bold text-zinc-200">
                    “Irani chai &amp; AI agent demos in HITEC City @ 6 PM ☕🚀”
                  </p>

                  <div className="flex items-center gap-2">
                    <div className="flex flex-1 items-center justify-between rounded-full border border-white/15 bg-white/[0.06] px-3 py-1.5 text-[11px] text-zinc-400">
                      <span>Reply to @ananya_ai...</span>
                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-white text-black">
                        <DirectMessageNavIcon className="h-3 w-3" />
                      </span>
                    </div>
                    <button
                      type="button"
                      aria-label="Like story preview"
                      onClick={() => setDemoStoryLiked((prev) => !prev)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/[0.06] cursor-pointer"
                    >
                      <Heart
                        className={`h-4 w-4 ${
                          demoStoryLiked
                            ? 'fill-[#EF4444] text-[#EF4444]'
                            : 'text-white'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              </div>

              {/* Micro-Demo 3: Frameless Thread-Spine Comments & Long-Press Reactions */}
              <div className="flex flex-col justify-between rounded-2xl border border-[#202024] bg-[#000000] p-4 space-y-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-white">
                    Thread-Spine Comments &amp; Reactions
                  </span>
                  <span className="text-[10px] font-bold text-zinc-500">
                    Tap an emoji
                  </span>
                </div>

                {/* Floating Long-Press Reaction Pill Bar */}
                <div className="inline-flex w-fit items-center gap-1 rounded-full border border-[#26262C] bg-[#0E0E12] px-2.5 py-1 shadow-lg">
                  {REACTION_EMOJIS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => setDemoReaction(emoji)}
                      className={`flex h-7 w-7 items-center justify-center rounded-full text-sm transition hover:scale-110 cursor-pointer ${
                        demoReaction === emoji ? 'bg-white/15 scale-110' : ''
                      }`}
                    >
                      {emoji}
                    </button>
                  ))}
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10 text-xs font-bold text-zinc-300">
                    +
                  </span>
                </div>

                {/* Frameless Hairline Thread Spine */}
                <div className="space-y-2.5 rounded-xl border border-[#1E1E22] bg-[#08080B] p-3 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-extrabold text-white">
                        @karthik_dev
                      </span>{' '}
                      <span className="text-zinc-300">
                        5:45 AM rollup at Narsingi toll this Sunday!
                      </span>
                    </div>
                    <span className="shrink-0 rounded-full border border-white/15 bg-white/[0.07] px-2 py-0.5 text-[10px] font-bold">
                      {demoReaction} 6
                    </span>
                  </div>
                  <div className="ml-2 border-l border-white/18 pl-3 text-[11px] text-zinc-400">
                    <span className="font-extrabold text-white">
                      @meera_ux
                    </span>{' '}
                    Count me in — bringing the 35mm film camera 🎞️
                  </div>
                </div>
              </div>

              {/* Micro-Demo 4: Full-Screen Real-Time Chat + Verified GIPHY Loops */}
              <div className="flex flex-col justify-between rounded-2xl border border-[#202024] bg-[#000000] p-4 space-y-3.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-white">
                    <DirectMessageNavIcon className="h-3.5 w-3.5 text-[#22C55E]" />
                    <span>Full-Screen Real-Time Chat + GIPHY</span>
                  </span>
                  <span className="text-[10px] font-bold text-[#22C55E]">
                    ● Live Sync
                  </span>
                </div>

                <div className="space-y-2.5 rounded-xl border border-[#1E1E22] bg-[#08080B] p-3">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="rounded-2xl rounded-bl-sm bg-[#16161C] px-3 py-1.5 text-zinc-200">
                      Biryani &amp; Valorant 5-stack at 10 PM?
                    </span>
                    <span className="rounded-2xl rounded-br-sm bg-white px-3 py-1.5 font-bold text-black">
                      100% in 🔥
                    </span>
                  </div>

                  {/* 3 Verified Looping media.giphy.com GIF Tiles */}
                  <div
                    data-testid="landing-verified-gifs"
                    className="grid grid-cols-3 gap-2 pt-1"
                  >
                    {VERIFIED_LANDING_GIFS.map((gif) => (
                      <GifTile key={gif.id} url={gif.url} label={gif.label} />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* =====================================================================
            4. HOW TO USE CITYCIRCLE (3-STEP VISUAL GUIDE)
           ===================================================================== */}
        <section
          aria-labelledby="how-to-use-heading"
          className="border-t border-[#18181C] py-16 sm:py-20"
        >
          <div className="max-w-xl">
            <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-zinc-400">
              How To Use CityCircle
            </p>
            <h2
              id="how-to-use-heading"
              className="mt-2 text-2xl font-extrabold tracking-tight text-white sm:text-4xl"
            >
              From install to your first meetup in under a minute.
            </h2>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3">
            {HOW_TO_USE_STEPS.map((item) => (
              <article
                key={item.num}
                className="flex flex-col justify-between rounded-3xl border border-[#222222] bg-[#070709] p-5 sm:p-6"
              >
                <div>
                  <span className="font-mono text-2xl font-extrabold text-white/35">
                    {item.num}
                  </span>
                  <h3 className="mt-3 text-base font-extrabold text-white sm:text-lg">
                    {item.num} · {item.title}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-zinc-400 sm:text-sm">
                    {item.body}
                  </p>
                </div>
                <div className="mt-5 pt-3 border-t border-[#18181C]">
                  <span className="text-[11px] font-bold text-zinc-300">
                    {item.tag}
                  </span>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* =====================================================================
            5. ABOUT CITYCIRCLE & "WHAT WE'RE BUILDING NEXT" ROADMAP
           ===================================================================== */}
        <section
          aria-labelledby="roadmap-heading"
          className="border-t border-[#18181C] py-16 sm:py-20"
        >
          <div className="rounded-[30px] border border-[#222222] bg-gradient-to-b from-[#0B0B0F] to-[#040405] p-6 sm:p-9">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#26262C] bg-[#121217] px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-zinc-300">
                <Users className="h-3 w-3" />
                <span>Founder Mission</span>
              </span>
              <h2
                id="roadmap-heading"
                className="mt-3 text-2xl font-extrabold tracking-tight text-white sm:text-4xl"
              >
                “Built for real cities, not noisy global feeds.”
              </h2>
              <p className="mt-3 text-xs leading-relaxed text-zinc-400 sm:text-base sm:leading-relaxed">
                Legacy social apps bury your own city under viral strangers,
                ads, and algorithmic bait. CityCircle is chronological, pure
                OLED, and scoped to the streets you actually live in—starting in
                Hyderabad and expanding city by city.
              </p>
            </div>

            <div className="mt-8 grid grid-cols-1 gap-4 lg:grid-cols-2">
              {/* Live Today */}
              <div
                data-testid="roadmap-live-today"
                className="rounded-2xl border border-[#222226] bg-[#000000] p-5"
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-sm font-extrabold text-white">
                    <span className="h-2 w-2 rounded-full bg-[#22C55E]" />
                    <span>Live Today</span>
                  </span>
                  <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-extrabold text-[#22C55E]">
                    SHIPPING NOW
                  </span>
                </div>
                <ul className="mt-4 space-y-2.5 text-xs text-zinc-300 sm:text-[13px]">
                  {LIVE_TODAY_ITEMS.map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#22C55E]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Coming Next */}
              <div
                data-testid="roadmap-coming-next"
                className="rounded-2xl border border-[#222226] bg-[#000000] p-5"
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-sm font-extrabold text-white">
                    <span className="h-2 w-2 rounded-full bg-[#2563EB]" />
                    <span>Coming Next</span>
                  </span>
                  <span className="rounded-full border border-blue-500/30 bg-blue-500/10 px-2.5 py-0.5 text-[10px] font-extrabold text-[#60A5FA]">
                    IN FLIGHT
                  </span>
                </div>
                <ul className="mt-4 space-y-2.5 text-xs text-zinc-300 sm:text-[13px]">
                  {COMING_NEXT_ITEMS.map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#60A5FA]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* =====================================================================
            6. INTERACTIVE "HOW TO DOWNLOAD & INSTALL" GUIDE (#download-guide)
           ===================================================================== */}
        <section
          id={LANDING_CONTENT.downloadGuideId}
          aria-labelledby="download-guide-heading"
          className="scroll-mt-20 border-t border-[#18181C] pt-16 sm:pt-20"
        >
          <div className="mx-auto max-w-2xl text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#24242A] bg-[#0B0B0F] px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.16em] text-zinc-300">
              <Smartphone className="h-3.5 w-3.5 text-[#22C55E]" />
              <span>Direct Home Screen Web App</span>
            </span>
            <h2
              id="download-guide-heading"
              className="mt-3 text-2xl font-extrabold tracking-tight text-white sm:text-4xl"
            >
              How to Download &amp; Install CityCircle
            </h2>
            <p className="mx-auto mt-2.5 max-w-lg text-xs leading-relaxed text-zinc-400 sm:text-sm">
              CityCircle installs directly to your phone’s Home Screen and runs
              full-screen in pure OLED—unlocking Sign Up and Log In immediately
              inside the app.
            </p>
          </div>

          <div className="mt-7 rounded-[30px] border border-[#222222] bg-[#050507] p-4 sm:p-6">
            {/* iOS vs Android Segmented Switcher */}
            <div
              role="tablist"
              aria-label="Choose phone platform"
              className="mx-auto grid max-w-md grid-cols-2 gap-1.5 rounded-2xl border border-[#222226] bg-[#000000] p-1.5"
            >
              <button
                type="button"
                role="tab"
                id="download-tab-ios"
                data-testid="download-tab-ios"
                aria-selected={activePlatform === 'ios'}
                aria-controls="download-panel-ios"
                onClick={() => setSelectedPlatform('ios')}
                className={`inline-flex min-h-[44px] items-center justify-center rounded-xl px-3 text-xs font-extrabold transition sm:text-sm cursor-pointer ${
                  activePlatform === 'ios'
                    ? 'bg-white text-black shadow-sm'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                iPhone (Safari)
              </button>
              <button
                type="button"
                role="tab"
                id="download-tab-android"
                data-testid="download-tab-android"
                aria-selected={activePlatform === 'android'}
                aria-controls="download-panel-android"
                onClick={() => setSelectedPlatform('android')}
                className={`inline-flex min-h-[44px] items-center justify-center rounded-xl px-3 text-xs font-extrabold transition sm:text-sm cursor-pointer ${
                  activePlatform === 'android'
                    ? 'bg-white text-black shadow-sm'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                Android (Chrome)
              </button>
            </div>

            {/* Android 1-Tap Native Install Banner when beforeinstallprompt is available */}
            {activePlatform === 'android' && canInstall && (
              <div className="mx-auto mt-5 max-w-lg rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-3.5">
                <button
                  type="button"
                  data-testid="one-tap-install-btn"
                  onClick={() => void handlePrimaryDownloadClick()}
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-white px-5 text-sm font-extrabold text-black transition hover:bg-zinc-200 active:scale-[0.99] cursor-pointer"
                >
                  <Download className="h-4 w-4" strokeWidth={2.5} />
                  <span>Install CityCircle Now</span>
                </button>
              </div>
            )}

            {/* 3 Visual Numbered Steps */}
            <div
              id={
                activePlatform === 'ios'
                  ? 'download-panel-ios'
                  : 'download-panel-android'
              }
              role="tabpanel"
              aria-labelledby={
                activePlatform === 'ios'
                  ? 'download-tab-ios'
                  : 'download-tab-android'
              }
              key={activePlatform}
              className="cc-tab mt-5 grid grid-cols-1 gap-4 lg:grid-cols-3"
            >
              {activePlatform === 'ios' ? (
                <>
                  <InstallStepCard
                    step="01"
                    title="Tap Share ↑ in Safari"
                    subtitle="Open this page in iPhone Safari and tap the Share icon on the bottom bar."
                  >
                    <div className="w-full max-w-[260px] rounded-2xl border border-white/10 bg-[#131317] p-2.5">
                      <div className="mx-auto mb-2 flex h-7 max-w-[180px] items-center justify-center gap-1.5 rounded-lg border border-white/5 bg-black/50 px-2.5 text-[10px] font-semibold text-zinc-400">
                        <Lock className="h-2.5 w-2.5 text-emerald-400" />
                        <span>CityCircle</span>
                      </div>
                      <div className="grid grid-cols-5 items-center justify-items-center rounded-xl bg-black/60 px-2 py-2">
                        <ChevronLeft className="h-4 w-4 text-zinc-600" />
                        <ChevronRight className="h-4 w-4 text-zinc-700" />
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#2563EB] bg-[#2563EB]/25 text-[#60A5FA] shadow-[0_0_20px_rgba(37,99,235,0.4)]">
                          <IosShareGlyph className="h-5 w-5" />
                        </span>
                        <Bookmark className="h-4 w-4 text-zinc-500" />
                        <Copy className="h-4 w-4 text-zinc-500" />
                      </div>
                    </div>
                  </InstallStepCard>

                  <InstallStepCard
                    step="02"
                    title="Choose Add to Home Screen"
                    subtitle="Scroll the Safari share sheet slightly and tap Add to Home Screen."
                  >
                    <div className="w-full max-w-[260px] overflow-hidden rounded-2xl border border-white/10 bg-[#151519] p-2 space-y-1">
                      <div className="flex items-center gap-2 px-2.5 py-1.5 text-xs text-zinc-400">
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy Link</span>
                      </div>
                      <div className="flex items-center gap-2.5 rounded-xl border border-[#2563EB]/80 bg-[#2563EB]/20 px-2.5 py-2.5 text-white">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#2563EB]">
                          <SquarePlus className="h-4 w-4" />
                        </span>
                        <span className="text-xs font-extrabold">
                          Add to Home Screen
                        </span>
                      </div>
                    </div>
                  </InstallStepCard>

                  <InstallStepCard
                    step="03"
                    title="Tap Add & Open CityCircle"
                    subtitle="Launch CityCircle from your Home Screen to Sign Up or Log In."
                  >
                    <div className="flex flex-col items-center text-center">
                      <Image
                        src="/icons/icon-192.png"
                        unoptimized
                        alt="CityCircle Home Screen icon"
                        width={64}
                        height={64}
                        className="h-16 w-16 rounded-2xl border border-[#2A2A2E] shadow-xl"
                      />
                      <span className="mt-2.5 text-xs font-extrabold text-white">
                        CityCircle
                      </span>
                      <span className="mt-0.5 text-[10px] text-zinc-400">
                        Full-screen OLED App
                      </span>
                    </div>
                  </InstallStepCard>
                </>
              ) : (
                <>
                  <InstallStepCard
                    step="01"
                    title="Tap the ⋮ Menu in Chrome"
                    subtitle="Open CityCircle in Android Chrome and tap the top-right 3-dot menu."
                  >
                    <div className="flex w-full max-w-[260px] items-center gap-2 rounded-2xl border border-white/10 bg-[#151519] p-2.5">
                      <div className="flex min-w-0 flex-1 items-center gap-1.5 rounded-full border border-white/10 bg-black/60 px-3 py-1.5 text-[10px] text-zinc-300">
                        <Lock className="h-3 w-3 text-emerald-400" />
                        <span className="truncate">CityCircle</span>
                      </div>
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#2563EB] bg-[#2563EB]/25 text-[#60A5FA] shadow-[0_0_20px_rgba(37,99,235,0.4)]">
                        <MoreVertical className="h-4 w-4" />
                      </span>
                    </div>
                  </InstallStepCard>

                  <InstallStepCard
                    step="02"
                    title="Tap Install app / Add to Home screen"
                    subtitle="Select Install app (or Add to Home screen) from the Chrome menu."
                  >
                    <div className="w-full max-w-[260px] overflow-hidden rounded-2xl border border-white/10 bg-[#151519] p-2 space-y-1">
                      <div className="flex items-center gap-2.5 rounded-xl border border-[#2563EB]/80 bg-[#2563EB]/20 px-2.5 py-2.5 text-white">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#2563EB]">
                          <Download className="h-4 w-4" />
                        </span>
                        <div className="text-left">
                          <p className="text-xs font-extrabold leading-tight">
                            Install app
                          </p>
                          <p className="text-[10px] text-blue-200/80">
                            or Add to Home screen
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 px-2.5 py-1.5 text-xs text-zinc-500">
                        <History className="h-3.5 w-3.5" />
                        <span>History</span>
                        <Settings className="ml-auto h-3.5 w-3.5" />
                      </div>
                    </div>
                  </InstallStepCard>

                  <InstallStepCard
                    step="03"
                    title="Confirm & Launch CityCircle"
                    subtitle="Open CityCircle from your Home Screen to enter your city server."
                  >
                    <div className="flex flex-col items-center text-center">
                      <Image
                        src="/icons/icon-192.png"
                        unoptimized
                        alt="CityCircle Home Screen icon"
                        width={64}
                        height={64}
                        className="h-16 w-16 rounded-2xl border border-[#2A2A2E] shadow-xl"
                      />
                      <span className="mt-2.5 text-xs font-extrabold text-white">
                        CityCircle
                      </span>
                      <span className="mt-0.5 text-[10px] text-zinc-400">
                        Sign up &amp; log in inside
                      </span>
                    </div>
                  </InstallStepCard>
                </>
              )}
            </div>

            {/* Reassurance Strip */}
            <div
              data-testid="download-reassurance-strip"
              className="mt-6 rounded-2xl border border-[#1E1E22] bg-[#000000] px-4 py-3 text-center text-xs font-bold text-zinc-300"
            >
              {LANDING_CONTENT.reassuranceStrip}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#18181C] bg-[#000000] px-4 py-7 text-center text-xs font-medium text-zinc-500">
        &copy; 2026 {LANDING_CONTENT.brandName} · {LANDING_CONTENT.tagline} ·
        Launching in Hyderabad
      </footer>
    </div>
  );
}
