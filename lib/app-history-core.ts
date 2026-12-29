export type AppTabId =
  | 'public'
  | 'private'
  | 'circles'
  | 'channels'
  | 'people'
  | 'messages'
  | 'profile';

export const HOME_TAB: AppTabId = 'public';
export const DOUBLE_BACK_WINDOW_MS = 2000;

export interface NavModelState {
  activeTab: AppTabId;
  tabHistory: AppTabId[];
  /** Active overlay / sub-screen layer IDs, bottom -> top. */
  layers: string[];
  /** Timestamp until which a second Home Back press is allowed to exit. */
  homeBackArmedUntil: number | null;
}

export type HomeBackAction = 'none' | 'go-home' | 'toast' | 'exit';

export interface BackTransition {
  state: NavModelState;
  /** Layers that must be closed, top -> bottom. */
  closedLayerIds: string[];
  /** Tabs restored while unwinding (may be multiple when jumping). */
  restoredTabs: AppTabId[];
  homeAction: HomeBackAction;
}

export function createNavModel(initialTab: AppTabId = HOME_TAB): NavModelState {
  return {
    activeTab: initialTab,
    tabHistory: [],
    layers: [],
    homeBackArmedUntil: null,
  };
}

export function getNavDepth(state: NavModelState): number {
  return state.tabHistory.length + state.layers.length;
}

export function isHomeRoot(state: NavModelState): boolean {
  return (
    state.activeTab === HOME_TAB &&
    state.tabHistory.length === 0 &&
    state.layers.length === 0
  );
}

/**
 * Forward tab navigation with a deduplicated previous-tab stack.
 * Consecutive repeats are ignored; revisiting a tab removes its older entry.
 */
export function navigateTab(
  state: NavModelState,
  nextTab: AppTabId
): NavModelState {
  if (nextTab === state.activeTab) return state;
  const tabHistory = state.tabHistory.filter((tab) => tab !== nextTab);
  tabHistory.push(state.activeTab);
  return {
    ...state,
    activeTab: nextTab,
    tabHistory,
    homeBackArmedUntil: null,
  };
}

export function addLayer(state: NavModelState, layerId: string): NavModelState {
  if (!layerId || state.layers.includes(layerId)) return state;
  return {
    ...state,
    layers: [...state.layers, layerId],
    homeBackArmedUntil: null,
  };
}

export function removeLayer(
  state: NavModelState,
  layerId: string
): NavModelState {
  if (!state.layers.includes(layerId)) return state;
  return {
    ...state,
    layers: state.layers.filter((id) => id !== layerId),
  };
}

export function clearHomeBackArm(state: NavModelState): NavModelState {
  if (state.homeBackArmedUntil === null) return state;
  return { ...state, homeBackArmedUntil: null };
}

/**
 * Apply a browser popstate landing at `targetDepth` (number of app history
 * steps above the root entry).
 *
 * LIFO hierarchy: overlays/sub-screens (layers) are closed before unwinding
 * previous tabs. At depth 0, Home Back uses a two-press exit guard.
 */
export function handleBackToDepth(
  state: NavModelState,
  targetDepth: number,
  now: number
): BackTransition {
  const depth = getNavDepth(state);
  const closedLayerIds: string[] = [];
  const restoredTabs: AppTabId[] = [];

  if (targetDepth < depth) {
    let remaining = depth - targetDepth;
    let layers = [...state.layers];
    let tabHistory = [...state.tabHistory];
    let activeTab = state.activeTab;

    while (remaining > 0 && layers.length > 0) {
      const closed = layers[layers.length - 1];
      layers = layers.slice(0, -1);
      closedLayerIds.push(closed);
      remaining -= 1;
    }

    while (remaining > 0 && tabHistory.length > 0) {
      const restored = tabHistory[tabHistory.length - 1];
      tabHistory = tabHistory.slice(0, -1);
      activeTab = restored;
      restoredTabs.push(restored);
      remaining -= 1;
    }

    return {
      state: {
        ...state,
        activeTab,
        tabHistory,
        layers,
        homeBackArmedUntil: null,
      },
      closedLayerIds,
      restoredTabs,
      homeAction: 'none',
    };
  }

  if (targetDepth === depth) {
    if (depth === 0) {
      if (state.activeTab !== HOME_TAB) {
        return {
          state: {
            ...state,
            activeTab: HOME_TAB,
            tabHistory: [],
            homeBackArmedUntil: null,
          },
          closedLayerIds,
          restoredTabs: [HOME_TAB],
          homeAction: 'go-home',
        };
      }

      if (
        state.homeBackArmedUntil !== null &&
        now <= state.homeBackArmedUntil
      ) {
        return {
          state: { ...state, homeBackArmedUntil: null },
          closedLayerIds,
          restoredTabs,
          homeAction: 'exit',
        };
      }

      return {
        state: {
          ...state,
          homeBackArmedUntil: now + DOUBLE_BACK_WINDOW_MS,
        },
        closedLayerIds,
        restoredTabs,
        homeAction: 'toast',
      };
    }

    // Programmatic history.go landing (in-app close reconciliation).
    return {
      state,
      closedLayerIds,
      restoredTabs,
      homeAction: 'none',
    };
  }

  // Forward navigation or stale entry: keep model, let the browser sync.
  return {
    state,
    closedLayerIds,
    restoredTabs,
    homeAction: 'none',
  };
}
