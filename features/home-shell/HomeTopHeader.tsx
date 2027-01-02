'use client';

import type { CSSProperties } from 'react';
import type { HomeFeedTab, HomeTopHeaderProps } from './types';

const glassSurfaceStyle: CSSProperties = {
  backgroundColor: 'var(--floating-nav-bg, rgba(14, 14, 16, 0.78))',
  border: '1px solid var(--floating-nav-border, rgba(255, 255, 255, 0.18))',
  boxShadow:
    'var(--floating-nav-shadow, 0 12px 36px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.12))',
  backdropFilter: 'blur(20px) saturate(160%)',
  WebkitBackdropFilter: 'blur(20px) saturate(160%)',
  color: 'var(--floating-nav-icon, #ffffff)',
};

const orbStyle: CSSProperties = {
  ...glassSurfaceStyle,
  width: '40px',
  height: '40px',
  borderRadius: '9999px',
  padding: 0,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
};

const searchPillStyle: CSSProperties = {
  ...glassSurfaceStyle,
  height: '40px',
  borderRadius: '9999px',
};

const rightSlotStyle: CSSProperties = {
  width: '40px',
  height: '40px',
  flexShrink: 0,
};

function normalizeFeedTab(value: unknown): HomeFeedTab | null {
  if (value === null) return null;
  if (value === 'following' || value === 'private') return 'following';
  if (value === 'for_you' || value === 'public' || value === 'foryou') {
    return 'for_you';
  }
  return 'for_you';
}

function RadarPulseLogo() {
  return (
    <span
      data-testid="home-search-logo"
      aria-hidden="true"
      className="pointer-events-none absolute left-2 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center overflow-hidden rounded-[7px] bg-[#000000] ring-1 ring-white/15"
    >
      <svg
        viewBox="0 0 128 128"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="h-full w-full"
        role="img"
        aria-label="CityCircle"
      >
        <rect width="128" height="128" fill="#000000" />
        <path
          d="M 103.5 55.2 A 40 40 0 1 1 72.8 24.5"
          stroke="#FFFFFF"
          strokeWidth="7.5"
          strokeLinecap="round"
        />
        <path
          d="M 90.2 58.6 A 27 27 0 1 1 69.4 37.8"
          stroke="#FFFFFF"
          strokeWidth="7.5"
          strokeLinecap="round"
        />
        <path
          d="M 77.1 61.9 A 14 14 0 1 1 66.1 50.9"
          stroke="#FFFFFF"
          strokeWidth="7.5"
          strokeLinecap="round"
        />
        <circle cx="92" cy="36" r="9.5" fill="#2563EB" />
      </svg>
    </span>
  );
}

function MenuGlyph() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <line
        x1="3.5"
        y1="5.5"
        x2="16.5"
        y2="5.5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <line
        x1="3.5"
        y1="10"
        x2="16.5"
        y2="10"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <line
        x1="3.5"
        y1="14.5"
        x2="16.5"
        y2="14.5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function HomeTopHeader({
  activeFeedTab,
  activeTab,
  feedTab,
  onFeedTabChange,
  onTabChange,
  onSelectTab,
  onTabSelect,
  onOpenMenu,
  onMenuClick,
  onMenuOpen,
  onOpenSidebar,
  onOpenSearch,
  onSearchClick,
  onSearchOpen,
  rightSlot,
  className = '',
}: HomeTopHeaderProps) {
  const active =
    activeFeedTab !== undefined
      ? normalizeFeedTab(activeFeedTab)
      : activeTab !== undefined
        ? normalizeFeedTab(activeTab)
        : feedTab !== undefined
          ? normalizeFeedTab(feedTab)
          : 'for_you';

  const handleMenu =
    onOpenMenu ?? onMenuClick ?? onMenuOpen ?? onOpenSidebar ?? (() => {});
  const handleSearch =
    onOpenSearch ?? onSearchClick ?? onSearchOpen ?? (() => {});
  const handleTab =
    onFeedTabChange ?? onTabChange ?? onSelectTab ?? onTabSelect ?? (() => {});

  const tabBase =
    'relative cursor-pointer border-0 bg-transparent p-0 py-1.5 text-[13px] font-semibold transition-colors tracking-[-0.015em] focus-visible:outline-none focus-visible:underline';
  const tabInactive = 'text-[var(--text-muted)] hover:text-[var(--text)]';
  const tabActive = 'text-[var(--text)]';

  return (
    <header
      data-testid="home-top-header"
      className={`sticky top-0 z-30 border-b border-[var(--floating-nav-border)] bg-[var(--bg)]/80 backdrop-blur-xl safe-pt safe-px ${className}`}
    >
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-1.5 px-3 pb-1.5 pt-2 sm:px-4">
        <div className="grid grid-cols-[40px_minmax(0,1fr)_40px] items-center gap-2">
          <button
            type="button"
            aria-label="Open menu"
            aria-haspopup="dialog"
            data-testid="home-menu-orb"
            onClick={handleMenu}
            style={orbStyle}
            className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full p-0 text-[var(--floating-nav-icon)] transition-opacity hover:opacity-85 active:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--floating-nav-border)]"
          >
            <MenuGlyph />
          </button>

          <div
            role="search"
            data-testid="home-search-pill"
            style={searchPillStyle}
            className="relative mx-auto flex h-10 w-full min-w-0 max-w-[440px] items-center justify-center overflow-hidden rounded-full backdrop-blur-xl"
          >
            <RadarPulseLogo />
            <input
              type="text"
              readOnly
              tabIndex={-1}
              aria-hidden="true"
              inputMode="none"
              placeholder="Search CityCircle"
              data-testid="home-search-placeholder"
              onClick={handleSearch}
              className="pointer-events-none h-full w-full cursor-pointer border-0 bg-transparent px-10 text-center text-[13px] font-medium tracking-[-0.015em] text-[var(--text)] outline-none placeholder:text-[var(--text-muted)]"
              style={{
                height: '40px',
                letterSpacing: '-0.015em',
                paddingLeft: '40px',
                paddingRight: '40px',
                textAlign: 'center',
              }}
            />
            <button
              type="button"
              aria-label="Search CityCircle"
              aria-haspopup="dialog"
              data-testid="home-search-button"
              onClick={handleSearch}
              className="absolute inset-0 cursor-pointer rounded-full border-0 bg-transparent p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--floating-nav-border)]"
            />
          </div>

          <div
            data-testid="home-right-slot"
            style={rightSlotStyle}
            className="flex w-10 h-10 shrink-0 items-center justify-center justify-self-end"
          >
            {rightSlot}
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Feed switcher"
          data-testid="home-feed-tablist"
          className="flex shrink-0 items-center justify-center gap-3 whitespace-nowrap"
        >
          <button
            type="button"
            role="tab"
            aria-selected={active === 'for_you'}
            data-testid="home-feed-tab-for-you"
            onClick={() => handleTab('for_you')}
            style={{ letterSpacing: '-0.015em' }}
            className={`${tabBase} tracking-[-0.015em] ${
              active === 'for_you' ? tabActive : tabInactive
            }`}
          >
            For You
            {active === 'for_you' && (
              <span
                data-testid="home-feed-tab-underline"
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-[2px] bg-[var(--text)]"
              />
            )}
          </button>
          {' '}
          <span
            aria-hidden="true"
            className="text-[11px] font-normal text-[var(--text-muted)]"
          >
            |
          </span>
          {' '}
          <button
            type="button"
            role="tab"
            aria-selected={active === 'following'}
            data-testid="home-feed-tab-following"
            onClick={() => handleTab('following')}
            style={{ letterSpacing: '-0.015em' }}
            className={`${tabBase} tracking-[-0.015em] ${
              active === 'following' ? tabActive : tabInactive
            }`}
          >
            Following
            {active === 'following' && (
              <span
                data-testid="home-feed-tab-underline"
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-[2px] bg-[var(--text)]"
              />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}

export default HomeTopHeader;
