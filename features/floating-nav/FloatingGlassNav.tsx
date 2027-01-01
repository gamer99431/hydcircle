'use client';

import { House, UserRound } from 'lucide-react';
import { DarkTitaniumDiamondButton } from './DarkTitaniumDiamondButton';
import type { FloatingGlassNavProps, FloatingNavTab } from './types';

const navPillBase =
  'pointer-events-auto grid h-[60px] w-[calc(100%-24px)] max-w-[356px] grid-cols-5 items-center rounded-full transition-opacity duration-200 ease-[cubic-bezier(0.2,0.9,0.3,1)] motion-reduce:transition-none';
const orbBase =
  'absolute left-3 inline-flex size-12 cursor-pointer items-center justify-center rounded-full transition-opacity duration-200 ease-out motion-reduce:transition-none';
const bottomOffset = 'calc(14px + env(safe-area-inset-bottom))';

const navSurfaceStyle = {
  backgroundColor: 'var(--floating-nav-bg, rgba(14, 14, 16, 0.78))',
};

function CirclesGlyph({
  size,
  strokeWidth,
  active,
}: {
  size: number;
  strokeWidth: number;
  active: boolean;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      strokeWidth={strokeWidth}
      aria-hidden="true"
      style={{ display: 'block' }}
    >
      <circle
        cx="12"
        cy="12"
        r="9.25"
        stroke="currentColor"
        strokeWidth={strokeWidth}
      />
      <circle
        cx="12"
        cy="12"
        r="5.5"
        stroke="currentColor"
        strokeWidth={strokeWidth}
      />
      <circle cx="12" cy="12" r={active ? 2.3 : 1.9} fill="currentColor" />
    </svg>
  );
}

function ChatGlyph({
  size,
  strokeWidth,
  active,
}: {
  size: number;
  strokeWidth: number;
  active: boolean;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={active ? 'currentColor' : 'none'}
      strokeWidth={strokeWidth}
      aria-hidden="true"
      style={{ display: 'block' }}
    >
      <path
        d="M21.4 3.4a.85.85 0 0 0-1.08-.24L2.95 10.35a.85.85 0 0 0 .06 1.6l7.15 2.42 4.35-4.35-3.32 4.92 2.42 6.08a.85.85 0 0 0 1.59-.02L21.66 4.46a.85.85 0 0 0-.26-1.06Z"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function TabGlyph({
  id,
  active,
  size,
  strokeWidth,
}: {
  id: FloatingNavTab;
  active: boolean;
  size: number;
  strokeWidth: number;
}) {
  if (id === 'circles') {
    return (
      <CirclesGlyph size={size} strokeWidth={strokeWidth} active={active} />
    );
  }
  if (id === 'chat') {
    return <ChatGlyph size={size} strokeWidth={strokeWidth} active={active} />;
  }

  const Icon = id === 'home' ? House : UserRound;
  return (
    <Icon
      aria-hidden="true"
      width={size}
      height={size}
      strokeWidth={strokeWidth}
      fill={active ? 'currentColor' : 'none'}
      style={{ display: 'block' }}
    />
  );
}

function NavTabButton({
  id,
  label,
  active,
  unread,
  onNavigate,
}: {
  id: FloatingNavTab;
  label: string;
  active: boolean;
  unread: boolean;
  onNavigate: (tab: FloatingNavTab) => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      data-testid={`bottom-nav-${id}`}
      data-active={active ? 'true' : undefined}
      onClick={() => onNavigate(id)}
      className="relative flex h-full w-full cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 transition-transform duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/45 active:scale-90 motion-reduce:transition-none motion-reduce:active:scale-100"
      style={{
        color: active
          ? 'var(--floating-nav-icon, #ffffff)'
          : 'var(--floating-nav-icon-muted, rgba(255, 255, 255, 0.68))',
      }}
    >
      <span
        aria-hidden="true"
        className="relative inline-flex items-center justify-center"
        style={{ display: 'inline-flex', lineHeight: 0 }}
      >
        <TabGlyph id={id} active={active} size={24} strokeWidth={2} />
        {id === 'chat' && unread && (
          <span
            aria-hidden="true"
            data-unread-dot="true"
            className="nav-unread-dot absolute size-1.5 rounded-full"
            style={{
              right: '-5px',
              top: '-3px',
              backgroundColor: 'var(--floating-nav-icon, #ffffff)',
            }}
          />
        )}
      </span>
    </button>
  );
}

export function FloatingGlassNav({
  activeTab,
  hasUnreadChat,
  isCollapsed,
  onExpand,
  onNavigate,
  onOpenCreate,
}: FloatingGlassNavProps) {
  return (
    <div className="floating-nav-shell pointer-events-none fixed inset-0 z-30 lg:hidden">
      <nav
        aria-label="Mobile bottom navigation"
        data-collapsed={isCollapsed}
        className="pointer-events-none absolute inset-0"
      >
        <div
          role="presentation"
          inert={isCollapsed}
          aria-hidden={isCollapsed}
          className={`floating-nav-pill ${navPillBase} ${
            isCollapsed
              ? 'pointer-events-none opacity-0'
              : 'pointer-events-auto opacity-100'
          }`}
          style={{
            position: 'absolute',
            display: 'grid',
            gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
            alignItems: 'center',
            left: '12px',
            right: '12px',
            bottom: bottomOffset,
            maxWidth: '356px',
            width: 'calc(100% - 24px)',
            height: '60px',
            marginInline: 'auto',
            borderRadius: '9999px',
            border: '1px solid var(--floating-nav-border, rgba(255, 255, 255, 0.18))',
            backdropFilter: 'blur(20px) saturate(160%)',
            WebkitBackdropFilter: 'blur(20px) saturate(160%)',
            boxShadow:
              'var(--floating-nav-shadow, 0 12px 36px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.12))',
            color: 'var(--floating-nav-icon, #ffffff)',
            ...navSurfaceStyle,
          }}
        >
          <NavTabButton
            id="home"
            label="Home"
            active={activeTab === 'home'}
            unread={false}
            onNavigate={onNavigate}
          />
          <NavTabButton
            id="circles"
            label="Circles"
            active={activeTab === 'circles'}
            unread={false}
            onNavigate={onNavigate}
          />
          <DarkTitaniumDiamondButton onOpenCreate={onOpenCreate} />
          <NavTabButton
            id="chat"
            label="Chat"
            active={activeTab === 'chat'}
            unread={hasUnreadChat}
            onNavigate={onNavigate}
          />
          <NavTabButton
            id="profile"
            label="Profile"
            active={activeTab === 'profile'}
            unread={false}
            onNavigate={onNavigate}
          />
        </div>

        <button
          type="button"
          aria-label="Expand navigation"
          aria-hidden={!isCollapsed}
          disabled={!isCollapsed}
          onClick={onExpand}
          className={`collapsed-nav-orb ${orbBase} ${
            isCollapsed
              ? 'pointer-events-auto opacity-100'
              : 'pointer-events-none opacity-0'
          }`}
          style={{
            left: '12px',
            bottom: bottomOffset,
            width: '48px',
            height: '48px',
            borderRadius: '9999px',
            padding: 0,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            lineHeight: 0,
            border:
              '1px solid var(--floating-nav-border, rgba(255, 255, 255, 0.18))',
            backdropFilter: 'blur(20px) saturate(160%)',
            WebkitBackdropFilter: 'blur(20px) saturate(160%)',
            boxShadow:
              'var(--floating-nav-shadow, 0 10px 28px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.12))',
            color: 'var(--floating-nav-icon, #ffffff)',
            ...navSurfaceStyle,
          }}
        >
          <span
            aria-hidden="true"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              lineHeight: 0,
              width: '19px',
              height: '19px',
            }}
          >
            <TabGlyph id={activeTab} active size={19} strokeWidth={2} />
          </span>
        </button>
      </nav>
    </div>
  );
}
