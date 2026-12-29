'use client';

import { createContext, useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

export const PresentContext = createContext(true);

export function useIsPresent() {
  return useContext(PresentContext);
}

// The browser owns the duration, including shorter reversals and reduced motion.
// Wait only for our panel, never for nested spinners or a looping child animation.
export function afterMotion(animations: Animation[], done: () => void) {
  let cancelled = false;
  const transitions = animations.filter((animation) =>
    'transitionProperty' in animation &&
    (animation.transitionProperty === 'opacity' || animation.transitionProperty === 'transform')
  );
  void Promise.allSettled(transitions.map((animation) => animation.finished)).then(() => {
    if (!cancelled) done();
  });
  return () => { cancelled = true; };
}

export function useAnimatedPresence(children: ReactNode) {
  const container = useRef<HTMLDivElement>(null);
  const [retained, setRetained] = useState<ReactNode>(null);
  const open = Boolean(children);
  const present = useIsPresent() && open;
  // Keep the last complete element (including its props) while the owner clears
  // the selected user, comment, etc. Reopening reconciles the same keyed tree.
  if (open && retained !== children) setRetained(children);

  useLayoutEffect(() => {
    if (open || !retained) return;
    const panel = container.current?.querySelector(
      ':scope > .cc-panel, :scope > dialog, :scope > [role="dialog"] > :first-child'
    );
    return afterMotion(panel?.getAnimations?.() ?? [], () => setRetained(null));
  }, [open, retained]);

  return { container, present, content: open ? children : retained };
}
