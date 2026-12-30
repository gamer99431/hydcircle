import type { AppTabId } from '@/lib/app-history-core';

// The main app routes through the tab history controller, including deep links.
export const TAB_ROUTES = {
  home: 'public',
  circles: 'circles',
  chat: 'messages',
  profile: 'profile',
} as const satisfies Record<string, AppTabId>;

export type FloatingTabId = keyof typeof TAB_ROUTES;
export type CreateAction = 'post' | 'story';

export interface FloatingGlassNavProps {
  activeTab: FloatingTabId;
  hasUnreadChat: boolean;
  isCollapsed: boolean;
  onExpand: () => void;
  onNavigate: (tab: FloatingTabId) => void;
}

export interface FloatingCreateFabProps {
  onOpenCreate: () => void;
}

export interface CreateSheetProps {
  postHref?: string;
  onClose: () => void;
  onCreate: (action: CreateAction) => void;
}

export interface FloatingNavShellProps extends FloatingCreateFabProps, CreateSheetProps {
  activeTab: AppTabId;
  onNavigate: (tab: AppTabId) => void;
  onRefreshHome: () => void;
  hasUnreadChat: boolean;
  createOpen: boolean;
  hidden?: boolean;
}
