'use client';

import {
  Fragment,
  useEffect,
  useState,
  type CSSProperties,
} from 'react';
import {
  Bookmark,
  CalendarDays,
  Compass,
  FileText,
  History,
  Mic2,
  Settings,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';
import { CloudedBlackTick } from '@/features/profile-and-posts';
import { useAppBackLayer } from '@/lib/use-app-history';
import { useBodyScrollLock } from '@/lib/use-body-scroll-lock';
import {
  INVITE_FRIENDS_URL,
  copyOrShareInviteLink,
  formatCompactLiveCount,
  getCityOnlineCount,
  getSidebarItems,
  getVerificationStatus,
  loadActiveCitySlug,
} from './cityShellUtils';
import type {
  HomeSidebarDrawerProps,
  SidebarActionId,
} from './types';

const ITEM_ICONS = {
  explore: Compass,
  meetups: CalendarDays,
  circles: Users,
  top_voices: Mic2,
  saved: Bookmark,
  drafts: FileText,
  activity_history: History,
  live_themes: Sparkles,
  verification: ShieldCheck,
  invite_friends: UserPlus,
  settings_privacy: Settings,
} as const;

function resolveItemIcon(id: SidebarActionId) {
  if (id === 'meetups_events') return ITEM_ICONS.meetups;
  if (id === 'your_circles') return ITEM_ICONS.circles;
  if (id === 'activity') return ITEM_ICONS.activity_history;
  if (id === 'invite') return ITEM_ICONS.invite_friends;
  if (id === 'settings') return ITEM_ICONS.settings_privacy;
  return ITEM_ICONS[id as keyof typeof ITEM_ICONS] ?? Compass;
}

const drawerGlassStyle: CSSProperties = {
  backgroundColor: 'var(--floating-nav-bg, rgba(14, 14, 16, 0.78))',
  borderRight:
    '1px solid var(--floating-nav-border, rgba(255, 255, 255, 0.18))',
  boxShadow:
    'var(--floating-nav-shadow, 0 12px 36px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.12))',
  backdropFilter: 'blur(24px) saturate(160%)',
  WebkitBackdropFilter: 'blur(24px) saturate(160%)',
  color: 'var(--floating-nav-icon, #ffffff)',
  width: 'min(304px, 84vw)',
  maxWidth: '84vw',
  animation: 'cc-home-sidebar-in 220ms cubic-bezier(0.2, 0.9, 0.3, 1)',
};

export function HomeSidebarDrawer({
  open = true,
  cities = [],
  activeCitySlug,
  activeCity,
  city,
  activeCityName,
  cityName,
  activeCityCount,
  onlineCount,
  cityOnlineCount,
  liveCount,
  liveCounts,
  followerCount,
  followersCount,
  isBlackTickVerified,
  isVerified,
  onClose,
  onOpenCitySwitcher,
  onOpenCityModal,
  onOpenCityPicker,
  onCityHeaderClick,
  onCityClick,
  onInviteFriends,
  onSelectAction,
  onAction,
  onSidebarAction,
  className = '',
}: HomeSidebarDrawerProps) {
  const [inviteFeedback, setInviteFeedback] = useState('');

  useBodyScrollLock(open);
  useAppBackLayer({
    kind: 'home-sidebar',
    active: open,
    onClose,
  });

  useEffect(() => {
    if (!open || typeof window === 'undefined') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const cityInput = activeCity ?? city;
  const activeObject =
    cityInput && typeof cityInput === 'object' ? cityInput : undefined;
  const slug =
    (typeof activeCitySlug === 'string' && activeCitySlug.trim()) ||
    activeObject?.slug ||
    (typeof cityInput === 'string' ? cityInput.trim() : '') ||
    loadActiveCitySlug();

  const listedCity = (cities ?? []).find((city) => city.slug === slug);
  const resolvedCityName =
    activeObject?.name?.trim() ||
    activeCityName?.trim() ||
    cityName?.trim() ||
    listedCity?.name?.trim() ||
    slug.replace(/-/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());

  const countFromObjects =
    activeObject !== undefined
      ? getCityOnlineCount(activeObject, liveCounts)
      : listedCity !== undefined
        ? getCityOnlineCount(listedCity, liveCounts)
        : liveCounts && Object.prototype.hasOwnProperty.call(liveCounts, slug)
          ? getCityOnlineCount({ slug, name: resolvedCityName, isLive: true }, liveCounts)
          : 0;
  const resolvedCount =
    activeCityCount ??
    cityOnlineCount ??
    onlineCount ??
    liveCount ??
    countFromObjects;

  const resolvedFollowers = followerCount ?? followersCount ?? 0;
  const resolvedVerified = isBlackTickVerified ?? isVerified ?? false;
  const verification = getVerificationStatus({
    followerCount: resolvedFollowers,
    isBlackTickVerified: resolvedVerified,
  });

  const sidebarItems = getSidebarItems(resolvedCityName);

  function triggerAction(action: SidebarActionId) {
    const callback = onSelectAction ?? onAction ?? onSidebarAction;
    callback?.(action);
  }

  function handleCityHeaderClick() {
    const callback =
      onOpenCitySwitcher ??
      onOpenCityModal ??
      onOpenCityPicker ??
      onCityHeaderClick ??
      onCityClick;
    callback?.();
  }

  async function handleInviteFriends() {
    triggerAction('invite_friends');
    const result = await copyOrShareInviteLink(INVITE_FRIENDS_URL);
    setInviteFeedback(result.feedback);
    onInviteFriends?.();
  }

  function handleItemClick(action: SidebarActionId) {
    if (action === 'invite_friends' || action === 'invite') {
      void handleInviteFriends();
      return;
    }
    triggerAction(action);
  }

  return (
    <div
      data-testid="home-sidebar-root"
      className="fixed inset-0 z-[60]"
    >
      <style>{`
        @keyframes cc-home-sidebar-in {
          from { transform: translateX(-102%); }
          to { transform: translateX(0); }
        }
        @keyframes cc-home-sidebar-backdrop-in {
          from { opacity: 0; }
          to { opacity: 1; }
        }
      `}</style>
      <button
        type="button"
        aria-label="Close menu"
        data-testid="home-sidebar-backdrop"
        onClick={onClose}
        style={{ animation: 'cc-home-sidebar-backdrop-in 180ms ease-out' }}
        className="absolute inset-0 h-full w-full cursor-pointer border-0 bg-black/65 p-0 backdrop-blur-sm"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Home menu"
        data-testid="home-sidebar-drawer"
        style={drawerGlassStyle}
        className={`fixed inset-y-0 left-0 z-10 flex h-full w-[min(304px,84vw)] flex-col overflow-y-auto overscroll-contain border-r border-[var(--floating-nav-border)] bg-[var(--floating-nav-bg)] text-[var(--text)] backdrop-blur-2xl ${className}`}
      >
        <div className="flex min-h-0 flex-1 flex-col px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[calc(1rem+env(safe-area-inset-top))]">
          <button
            type="button"
            aria-haspopup="dialog"
            aria-label={`Change city from ${resolvedCityName}`}
            data-testid="sidebar-city-header"
            onClick={handleCityHeaderClick}
            className="flex min-h-[52px] w-full cursor-pointer items-center justify-between gap-2 border-0 bg-transparent px-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--floating-nav-border)]"
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <span className="relative flex h-2.5 w-2.5 shrink-0 items-center justify-center">
                <span
                  aria-hidden="true"
                  className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60"
                  style={{ backgroundColor: '#22c55e' }}
                />
                <span
                  data-testid="sidebar-city-live-dot"
                  aria-hidden="true"
                  className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#22c55e]"
                  style={{ backgroundColor: '#22c55e' }}
                />
              </span>
              <span className="truncate text-[17px] font-extrabold tracking-[-0.02em] text-[var(--text)]">
                {resolvedCityName} ▾
              </span>
            </span>
            <span
              data-testid="sidebar-city-count"
              className="shrink-0 text-xs font-semibold tabular-nums text-[var(--text-muted)]"
            >
              {formatCompactLiveCount(resolvedCount)}
            </span>
          </button>

          <nav
            aria-label="Home menu items"
            className="mt-2 flex min-h-0 flex-1 flex-col"
          >
            {sidebarItems.map((item) => {
              const Icon = resolveItemIcon(item.id);
              const isVerification = item.id === 'verification';
              return (
                <Fragment key={item.id}>
                  <button
                    type="button"
                    data-testid={`sidebar-item-${item.id}`}
                    data-sidebar-action={item.id}
                    onClick={() => handleItemClick(item.id)}
                    className="flex min-h-[46px] w-full cursor-pointer items-center gap-3 border-0 bg-transparent px-2.5 text-left text-[13.5px] font-medium tracking-[-0.01em] text-[var(--text)] transition-colors hover:bg-[var(--accent-soft)] focus-visible:outline-none focus-visible:bg-[var(--accent-soft)]"
                  >
                    <Icon
                      aria-hidden="true"
                      className="h-[18px] w-[18px] shrink-0 text-[var(--text-muted)]"
                      strokeWidth={1.8}
                    />
                    <span className="min-w-0 flex-1 truncate">{item.label}</span>
                    {isVerification && (
                      <span
                        data-testid="sidebar-verification-status"
                        className="ml-auto flex shrink-0 items-center gap-1.5 text-[10.5px] font-semibold text-[var(--text-muted)]"
                      >
                        {verification.eligible && (
                          <CloudedBlackTick
                            followerCount={resolvedFollowers}
                            isBlackTickVerified={resolvedVerified}
                          />
                        )}
                        <span>{verification.label}</span>
                      </span>
                    )}
                  </button>
                  {item.id === 'invite_friends' && inviteFeedback && (
                    <p
                      role="status"
                      aria-live="polite"
                      data-testid="sidebar-invite-feedback"
                      className="px-3 pb-1.5 pt-0.5 text-[11px] font-medium text-[var(--text-muted)]"
                    >
                      {inviteFeedback}
                    </p>
                  )}
                </Fragment>
              );
            })}
          </nav>
        </div>
      </aside>
    </div>
  );
}

export default HomeSidebarDrawer;
