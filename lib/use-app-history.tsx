'use client';

import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  addLayer,
  createNavModel,
  getNavDepth,
  handleBackToDepth,
  navigateTab as navigateTabModel,
  removeLayer,
  type AppTabId,
  type NavModelState,
} from './app-history-core';
import { useIsPresent } from './use-animated-presence';

interface LayerEntry {
  id: string;
  kind: string;
  onClose: () => void;
}

export interface AppHistoryController {
  registerLayer: (input: {
    id: string;
    kind?: string;
    onClose: () => void;
  }) => () => void;
  navigateTab: (tab: AppTabId) => void;
}

export interface UseAppHistoryControllerOptions {
  onHomeBackToast?: (
    message: string,
    tone?: 'success' | 'error' | 'info'
  ) => void;
}

export interface UseAppHistoryControllerResult {
  controller: AppHistoryController;
  activeTab: AppTabId;
  navigateTab: (tab: AppTabId) => void;
}

const AppHistoryContext = createContext<AppHistoryController | null>(null);

function isOnAppRootPath(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.pathname === '/';
}

function getBaseHistoryState(): Record<string, unknown> {
  if (typeof window === 'undefined') return {};
  const raw = window.history.state;
  if (!raw || typeof raw !== 'object') return {};
  const next: Record<string, unknown> = {
    ...(raw as Record<string, unknown>),
  };
  delete next.hydRoot;
  delete next.hydGuard;
  delete next.__hydIndex;
  delete next.__hydNav;
  return next;
}

function makeRootState(): Record<string, unknown> {
  return {
    ...getBaseHistoryState(),
    hydRoot: true,
    __hydIndex: 0,
  };
}

function makeGuardState(): Record<string, unknown> {
  return {
    ...getBaseHistoryState(),
    hydRoot: true,
    hydGuard: true,
    __hydIndex: 0,
  };
}

function makeAppState(index: number): Record<string, unknown> {
  return {
    ...getBaseHistoryState(),
    __hydNav: true,
    __hydIndex: index,
  };
}

export function useAppHistoryController(
  options: UseAppHistoryControllerOptions = {}
): UseAppHistoryControllerResult {
  const [activeTab, setActiveTabState] = useState<AppTabId>('public');
  const modelRef = useRef<NavModelState>(createNavModel());
  const layerEntriesRef = useRef<Map<string, LayerEntry>>(new Map());
  const readyRef = useRef(false);
  const physicalIndexRef = useRef(0);
  const isGuardRef = useRef(false);
  const ignoreGoTargetRef = useRef<number | null>(null);
  const suppressGuardRef = useRef(false);
  const exitingRef = useRef(false);
  const scheduledRef = useRef(false);
  const disposedRef = useRef(false);
  const toastRef = useRef(options.onHomeBackToast);

  useEffect(() => {
    toastRef.current = options.onHomeBackToast;
  }, [options.onHomeBackToast]);

  const pushGuard = useCallback(() => {
    window.history.pushState(makeGuardState(), '', window.location.href);
    physicalIndexRef.current = 1;
    isGuardRef.current = true;
  }, []);

  const replaceWithGuard = useCallback(() => {
    window.history.replaceState(makeGuardState(), '', window.location.href);
    physicalIndexRef.current = 1;
    isGuardRef.current = true;
  }, []);

  const replaceGuardWithApp = useCallback((index: number) => {
    window.history.replaceState(
      makeAppState(index),
      '',
      window.location.href
    );
    physicalIndexRef.current = index;
    isGuardRef.current = false;
  }, []);

  const pushAppState = useCallback((index: number) => {
    window.history.pushState(makeAppState(index), '', window.location.href);
    physicalIndexRef.current = index;
    isGuardRef.current = false;
  }, []);

  const syncNow = useCallback(() => {
    if (
      !readyRef.current ||
      disposedRef.current ||
      typeof window === 'undefined' ||
      !isOnAppRootPath()
    ) {
      return;
    }
    const depth = getNavDepth(modelRef.current);
    let physical = physicalIndexRef.current;

    if (depth === 0) {
      if (suppressGuardRef.current && physical === 0) return;
      if (physical === 1) {
        if (!isGuardRef.current) replaceWithGuard();
        return;
      }
      if (physical === 0) {
        pushGuard();
        return;
      }
      ignoreGoTargetRef.current = 0;
      window.history.go(-physical);
      return;
    }

    if (physical === 1 && isGuardRef.current) {
      replaceGuardWithApp(1);
      physical = 1;
    }

    if (physical < depth) {
      for (let index = physical + 1; index <= depth; index += 1) {
        pushAppState(index);
      }
      return;
    }

    if (physical > depth) {
      ignoreGoTargetRef.current = depth;
      window.history.go(depth - physical);
    }
  }, [
    pushAppState,
    pushGuard,
    replaceGuardWithApp,
    replaceWithGuard,
  ]);

  const scheduleSync = useCallback(() => {
    if (scheduledRef.current) return;
    scheduledRef.current = true;
    queueMicrotask(() => {
      scheduledRef.current = false;
      syncNow();
    });
  }, [syncNow]);

  const handlePopState = useCallback(
    (event: PopStateEvent) => {
      if (!readyRef.current || disposedRef.current) return;
      if (!isOnAppRootPath()) return;
      if (exitingRef.current) {
        exitingRef.current = false;
        return;
      }

      const state =
        event.state && typeof event.state === 'object'
          ? (event.state as Record<string, unknown>)
          : null;
      const targetIsGuard = Boolean(state?.hydGuard);
      const targetIndex =
        typeof state?.__hydIndex === 'number' ? state.__hydIndex : 0;
      const targetPhysical = targetIsGuard ? 1 : targetIndex;

      if (ignoreGoTargetRef.current !== null) {
        ignoreGoTargetRef.current = null;
        physicalIndexRef.current = targetPhysical;
        isGuardRef.current = targetIsGuard;
        syncNow();
        return;
      }

      const transition = handleBackToDepth(
        modelRef.current,
        targetIndex,
        Date.now()
      );
      modelRef.current = transition.state;
      setActiveTabState(transition.state.activeTab);

      for (const layerId of transition.closedLayerIds) {
        const entry = layerEntriesRef.current.get(layerId);
        layerEntriesRef.current.delete(layerId);
        entry?.onClose();
      }

      physicalIndexRef.current = targetPhysical;
      isGuardRef.current = targetIsGuard;

      if (transition.homeAction === 'toast') {
        toastRef.current?.('Press back again to exit', 'info');
        syncNow();
        return;
      }

      if (transition.homeAction === 'exit') {
        suppressGuardRef.current = true;
        exitingRef.current = true;
        window.history.back();
        return;
      }

      if (transition.homeAction === 'go-home') {
        syncNow();
        return;
      }

      syncNow();
    },
    [syncNow]
  );

  const navigateTab = useCallback(
    (nextTab: AppTabId) => {
      if (disposedRef.current || !isOnAppRootPath()) return;
      const current = modelRef.current;
      const nextModel = navigateTabModel(current, nextTab);
      if (nextModel === current) return;
      suppressGuardRef.current = false;
      modelRef.current = nextModel;
      setActiveTabState(nextModel.activeTab);
      scheduleSync();
    },
    [scheduleSync]
  );

  const registerLayer = useCallback(
    (input: {
      id: string;
      kind?: string;
      onClose: () => void;
    }): (() => void) => {
      if (!input.id || disposedRef.current) return () => {};
      suppressGuardRef.current = false;
      const existing = layerEntriesRef.current.get(input.id);
      if (existing) {
        existing.onClose = input.onClose;
        return () => {};
      }

      const entry: LayerEntry = {
        id: input.id,
        kind: input.kind ?? 'overlay',
        onClose: input.onClose,
      };
      layerEntriesRef.current.set(entry.id, entry);
      modelRef.current = addLayer(modelRef.current, entry.id);
      scheduleSync();

      return () => {
        const current = layerEntriesRef.current.get(entry.id);
        if (current !== entry) return;
        layerEntriesRef.current.delete(entry.id);
        modelRef.current = removeLayer(modelRef.current, entry.id);
        if (!disposedRef.current && isOnAppRootPath()) {
          scheduleSync();
        }
      };
    },
    [scheduleSync]
  );

  const controller = useMemo<AppHistoryController>(
    () => ({
      registerLayer,
      navigateTab,
    }),
    [navigateTab, registerLayer]
  );

  useEffect(() => {
    disposedRef.current = false;
    if (!readyRef.current) {
      window.history.replaceState(
        makeRootState(),
        '',
        window.location.href
      );
      physicalIndexRef.current = 0;
      isGuardRef.current = false;
      readyRef.current = true;
      syncNow();
    }

    window.addEventListener('popstate', handlePopState);
    return () => {
      disposedRef.current = true;
      window.removeEventListener('popstate', handlePopState);
    };
  }, [handlePopState, syncNow]);

  return { controller, activeTab, navigateTab };
}

export function AppHistoryProvider({
  controller,
  children,
}: {
  controller: AppHistoryController;
  children: ReactNode;
}) {
  return createElement(
    AppHistoryContext.Provider,
    { value: controller },
    children
  );
}

export function useAppBackLayer({
  active,
  onClose,
  kind = 'overlay',
  id,
  controller: explicitController,
}: {
  active: boolean;
  onClose: () => void;
  kind?: string;
  id?: string;
  controller?: AppHistoryController | null;
}) {
  const contextController = useContext(AppHistoryContext);
  const present = useIsPresent();
  const controller = explicitController ?? contextController;
  const reactId = useId();
  const layerId = id ?? `${kind}:${reactId}`;
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!present || !active || !controller) return;
    return controller.registerLayer({
      id: layerId,
      kind,
      onClose: () => onCloseRef.current(),
    });
  }, [active, controller, kind, layerId, present]);
}
