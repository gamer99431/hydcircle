import type { AppTabId } from '@/lib/app-history-core';

// The main app routes through the tab history controller, including deep links.
export const TAB_ROUTES = {
  home: 'public',
  circles: 'circles',
  chat: 'messages',
  profile: 'profile',
} as const satisfies Record<string, AppTabId>;

export type FloatingNavTab = 'home' | 'circles' | 'chat' | 'profile';
/** @deprecated Use FloatingNavTab. */
export type FloatingTabId = FloatingNavTab;
export type CreateAction = 'post' | 'story';

export interface ScrollCollapseOptions {
  /** Route identity used to reset the collapsed state when navigation changes. */
  routeKey?: string;
  /** Downward scroll delta (px) required before collapsing. Defaults to 24. */
  collapseThreshold?: number;
  /** Upward scroll delta (px) required before expanding. Defaults to 14. */
  expandThreshold?: number;
  /** Alias for collapseThreshold. */
  collapseDelta?: number;
  /** Alias for expandThreshold. */
  expandDelta?: number;
  /** Alias for collapseThreshold. */
  downThreshold?: number;
  /** Alias for expandThreshold. */
  upThreshold?: number;
}

export interface FloatingNavProps {
  activeTab: FloatingNavTab;
  hasUnreadChat: boolean;
  isCollapsed: boolean;
  onExpand: () => void;
  onNavigate: (tab: FloatingNavTab) => void;
  onOpenCreate?: () => void;
}

export type FloatingGlassNavProps = FloatingNavProps;

export interface DarkTitaniumDiamondButtonProps {
  onClick?: () => void;
  onOpenCreate?: () => void;
}

export interface CreateSheetProps {
  postHref?: string;
  onClose: () => void;
  onCreate: (action: CreateAction) => void;
}

export interface FloatingNavShellProps extends CreateSheetProps {
  activeTab: AppTabId;
  onNavigate: (tab: AppTabId) => void;
  onRefreshHome: () => void;
  hasUnreadChat: boolean;
  createOpen: boolean;
  hidden?: boolean;
  onOpenCreate: () => void;
}
