'use client';

import { useMemo, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Motion } from '@/components/Motion';
import type { AppHistoryController } from '@/lib/use-app-history';
import { CreateSheet } from './CreateSheet';
import { FloatingCreateFab } from './FloatingCreateFab';
import { FloatingGlassNav } from './FloatingGlassNav';
import { TAB_ROUTES, type FloatingNavShellProps, type FloatingTabId } from './types';
import { useScrollCollapse } from './useScrollCollapse';

const fullscreenLayers = new Set([
  'chat-thread',
  'chat-call',
  'story-viewer',
  'story-creator',
  'story-camera-settings',
  'circles-discovery-search',
  'home-search',
  'fullscreen-video',
  'notifications',
]);
const fullscreenRoutes = new Set([
  'auth', 'login', 'signup', 'compose', 'call', 'calls', 'story', 'stories', 'camera',
]);

// Conversations and stories live inside tabs. Observe their existing Back
// registrations without changing the screens or adding history entries.
export function useFloatingNavHistory(history: AppHistoryController) {
  const [depth, setDepth] = useState(0);
  const controller = useMemo<AppHistoryController>(() => ({
    ...history,
    registerLayer(layer) {
      const unregister = history.registerLayer(layer);
      if (!layer.kind || !fullscreenLayers.has(layer.kind)) return unregister;
      setDepth((value) => value + 1);
      return () => {
        unregister();
        setDepth((value) => value - 1);
      };
    },
  }), [history]);
  return { controller, hidden: depth > 0 };
}

function FloatingControls({
  activeTab, hasUnreadChat, onNavigate, onRefreshHome, onOpenCreate, pathname,
}: FloatingNavShellProps & { pathname: string }) {
  const { isCollapsed, expand } = useScrollCollapse(`${pathname}:${activeTab}`);
  const current = activeTab === 'messages'
    ? 'chat'
    : activeTab === 'circles' || activeTab === 'profile'
      ? activeTab
      : 'home';

  function navigate(id: FloatingTabId) {
    if (id === 'home' && (activeTab === 'public' || activeTab === 'private')) {
      onRefreshHome();
    } else {
      onNavigate(TAB_ROUTES[id]);
    }
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(16px_+_env(safe-area-inset-bottom))] z-30 mx-auto w-[calc(100%_-_40px)] max-w-[296px] lg:hidden">
      <FloatingGlassNav
        activeTab={current}
        hasUnreadChat={hasUnreadChat}
        isCollapsed={isCollapsed}
        onExpand={expand}
        onNavigate={navigate}
      />
      <FloatingCreateFab onOpenCreate={onOpenCreate} />
    </div>
  );
}

export function FloatingNavShell(props: FloatingNavShellProps) {
  const pathname = usePathname() ?? '/';
  const [, route, child] = pathname.split('/');
  const conversation = (route === 'chat' || route === 'messages') && child;
  if (fullscreenRoutes.has(route) || conversation) return null;

  return (
    <>
      {!props.hidden && <FloatingControls {...props} pathname={pathname} />}
      <Motion kind="sheet">
        {props.createOpen && <CreateSheet postHref={props.postHref} onClose={props.onClose} onCreate={props.onCreate} />}
      </Motion>
    </>
  );
}
