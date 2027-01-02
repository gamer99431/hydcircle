import type { ReactNode } from 'react';

export type HomeFeedTab = 'for_you' | 'following';

export interface CityOption {
  slug: string;
  name: string;
  isLive: boolean;
  /** Compatibility with database-shaped city rows. */
  is_live?: boolean;
  onlineCount?: number;
  liveCount?: number;
  count?: number;
}

export type SidebarActionId =
  | 'explore'
  | 'meetups'
  | 'meetups_events'
  | 'circles'
  | 'your_circles'
  | 'top_voices'
  | 'saved'
  | 'drafts'
  | 'activity_history'
  | 'activity'
  | 'live_themes'
  | 'verification'
  | 'invite_friends'
  | 'invite'
  | 'settings_privacy'
  | 'settings';

export interface SidebarItem {
  id: SidebarActionId;
  label: string;
}

export interface HomeTopHeaderProps {
  activeFeedTab?: HomeFeedTab | null;
  /** Alias kept for callers that name the feed tab simply `activeTab`. */
  activeTab?: HomeFeedTab | null;
  feedTab?: HomeFeedTab | null;
  onFeedTabChange?: (tab: HomeFeedTab) => void;
  onTabChange?: (tab: HomeFeedTab) => void;
  onSelectTab?: (tab: HomeFeedTab) => void;
  onTabSelect?: (tab: HomeFeedTab) => void;
  onOpenMenu?: () => void;
  onMenuClick?: () => void;
  onMenuOpen?: () => void;
  onOpenSidebar?: () => void;
  onOpenSearch?: () => void;
  onSearchClick?: () => void;
  onSearchOpen?: () => void;
  rightSlot?: ReactNode;
  className?: string;
}

export interface HomeSidebarDrawerProps {
  open?: boolean;
  cities?: readonly CityOption[];
  activeCitySlug?: string;
  activeCity?: string | CityOption;
  city?: string | CityOption;
  activeCityName?: string;
  cityName?: string;
  activeCityCount?: number;
  onlineCount?: number;
  cityOnlineCount?: number;
  liveCount?: number;
  liveCounts?: Record<string, number>;
  followerCount?: number;
  followersCount?: number;
  isBlackTickVerified?: boolean;
  isVerified?: boolean;
  onClose: () => void;
  onOpenCitySwitcher?: () => void;
  onOpenCityModal?: () => void;
  onOpenCityPicker?: () => void;
  onCityHeaderClick?: () => void;
  onCityClick?: () => void;
  onInviteFriends?: () => void;
  onSelectAction?: (action: SidebarActionId) => void;
  onAction?: (action: SidebarActionId) => void;
  onSidebarAction?: (action: SidebarActionId) => void;
  className?: string;
}

export interface CitySwitcherModalProps {
  open?: boolean;
  cities?: readonly CityOption[];
  activeCitySlug?: string;
  activeCity?: string | CityOption;
  liveCounts?: Record<string, number>;
  counts?: Record<string, number>;
  onClose: () => void;
  onSelectCity?: (city: CityOption) => void;
  onSwitchCity?: (city: CityOption) => void;
  onCitySelected?: (slug: string) => void;
  onCitySelect?: (city: CityOption) => void;
  onSelect?: (city: CityOption) => void;
  onSwitch?: (city: CityOption) => void;
  className?: string;
}

/**
 * Shared contract for the locked CityCircle Home Shell surfaces.
 */
export interface HomeShellProps {
  activeCity: string | CityOption;
  cities: readonly CityOption[];
  activeCityCount?: number;
  liveCounts?: Record<string, number>;
  activeFeedTab: HomeFeedTab;
  onFeedTabChange: (tab: HomeFeedTab) => void;
  onOpenMenu: () => void;
  onOpenSearch: () => void;
  onOpenCitySwitcher: () => void;
  onSelectCity: (city: CityOption) => void;
  onSidebarAction: (action: SidebarActionId) => void;
  onInviteFriends?: () => void;
  rightSlot?: ReactNode;
  followerCount?: number;
  isBlackTickVerified?: boolean;
}
