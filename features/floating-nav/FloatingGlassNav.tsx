'use client';

import { House, UserRound } from 'lucide-react';
import {
  CirclesNavIcon,
  DirectMessageNavIcon,
} from '@/components/circles/CircleCategoryMeta';
import type { FloatingGlassNavProps, FloatingTabId } from './types';

const tabs = [
  { id: 'home', label: 'Home' },
  { id: 'circles', label: 'Circles' },
  { id: 'chat', label: 'Chat' },
  { id: 'profile', label: 'Profile' },
] as const;

const morph = 'transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.2,0.9,0.3,1)] motion-reduce:transition-none';
export const glass = 'rounded-full border border-white/15 bg-[rgba(14,14,18,0.72)] text-white shadow-[0_6px_24px_rgba(0,0,0,0.35)] backdrop-blur-xl';
// Leave room for the Next.js dev indicator's touch target in local previews.
const orbInset = process.env.NODE_ENV === 'development' ? 64 : 16;

function TabIcon({ id, active, unread }: {
  id: FloatingTabId;
  active: boolean;
  unread: boolean;
}) {
  const Icon = id === 'home' ? House : UserRound;
  return (
    <span aria-hidden className="relative grid size-6 place-items-center">
      {id === 'circles' ? (
        <CirclesNavIcon active={active} />
      ) : id === 'chat' ? (
        <DirectMessageNavIcon active={active} />
      ) : (
        <Icon strokeWidth={1.9} fill={active ? 'currentColor' : 'none'} />
      )}
      {id === 'chat' && unread && (
        <span className="absolute -right-1 -top-0.5 size-1.5 rounded-full bg-white" />
      )}
    </span>
  );
}

export function FloatingGlassNav({
  activeTab, hasUnreadChat, isCollapsed, onExpand, onNavigate,
}: FloatingGlassNavProps) {
  return (
    <nav
      aria-label="Mobile bottom navigation"
      data-collapsed={isCollapsed}
      className={`relative h-14 ${morph}`}
      style={{
        transform: isCollapsed
          ? `translate3d(calc(50% - 50vw + ${orbInset}px + env(safe-area-inset-left)), 0, 0)`
          : 'translate3d(0, 0, 0)',
      }}
    >
      <div
        inert={isCollapsed}
        aria-hidden={isCollapsed}
        className={`grid h-full origin-bottom-left grid-cols-4 px-2 ${glass} ${morph} ${
          isCollapsed ? 'pointer-events-none opacity-0' : 'pointer-events-auto'
        }`}
        style={{ transform: isCollapsed ? 'scale(0.16, 0.82)' : 'scale(1)' }}
      >
        {tabs.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-label={label}
            aria-current={id === activeTab ? 'page' : undefined}
            data-testid={`bottom-nav-${id}`}
            onClick={() => onNavigate(id)}
            className={`grid cursor-pointer place-items-center rounded-full transition-transform duration-180 active:scale-90 ${
              id === activeTab ? 'text-white' : 'text-white/70 hover:text-white'
            }`}
          >
            <TabIcon id={id} active={id === activeTab} unread={hasUnreadChat} />
          </button>
        ))}
      </div>
      <button
        type="button"
        aria-label="Expand navigation"
        aria-hidden={!isCollapsed}
        disabled={!isCollapsed}
        onClick={onExpand}
        className={`absolute bottom-0 left-0 grid size-[46px] cursor-pointer place-items-center ${glass} ${morph} ${
          isCollapsed ? 'pointer-events-auto' : 'pointer-events-none opacity-0'
        }`}
      >
        <TabIcon id={activeTab} active unread={hasUnreadChat} />
      </button>
    </nav>
  );
}
