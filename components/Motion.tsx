'use client';

import { useState, type ReactNode } from 'react';
import { PresentContext, useAnimatedPresence } from '@/lib/use-animated-presence';
import { useBodyScrollLock } from '@/lib/use-body-scroll-lock';

type MotionKind = 'sheet' | 'modal' | 'screen' | 'tab' | 'base';

/** Wrap the conditional, not just its contents: Back and in-app close share an exit. */
export function Motion({
  kind,
  children,
  panel = false,
  scrollLock,
}: {
  kind: MotionKind;
  children: ReactNode;
  panel?: boolean;
  scrollLock?: boolean;
}) {
  const { container, present, content } = useAnimatedPresence(children);
  const lockActive =
    scrollLock ?? (!panel && (kind === 'sheet' || kind === 'modal'));
  useBodyScrollLock(Boolean(content) && present && lockActive);
  if (!content) return null;
  return (
    <PresentContext.Provider value={present}>
      <div ref={container} data-motion={kind} data-exit={!children || undefined} inert={!present}>
        {panel ? <div className="cc-panel">{content}</div> : content}
      </div>
    </PresentContext.Provider>
  );
}

/** Keep at most the incoming and outgoing scenes. Keys preserve live component state. */
export function MotionStage({
  scene,
  base,
  children,
  className = '',
}: {
  scene: string;
  base?: string;
  children: ReactNode;
  className?: string;
}) {
  const [active, setActive] = useState(scene);
  const [scenes, setScenes] = useState([scene]);
  if (active !== scene) {
    // Moving an exiting DOM node cancels its CSS transitions in WebKit/Chrome.
    // Keep both nodes in place on reversal, otherwise append the new scene.
    if (!scenes.includes(scene)) setScenes([active, scene]);
    setActive(scene);
  }
  return (
    <div className={`cc-stage ${className}`}>
      {scenes.map((key) => (
        <Motion key={key} panel kind={base === undefined ? 'tab' : key === base ? 'base' : 'screen'}>
          {key === scene && children}
        </Motion>
      ))}
    </div>
  );
}
