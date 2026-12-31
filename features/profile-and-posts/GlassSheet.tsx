'use client';

import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { useAppBackLayer } from '@/lib/use-app-history';
import { useIsPresent } from '@/lib/use-animated-presence';

export function GlassSheet({ label, onClose, children }: {
  label: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const present = useIsPresent();
  useAppBackLayer({ kind: 'profile-sheet', active: present, onClose });
  useLayoutEffect(() => {
    const sheet = ref.current;
    if (!present || !sheet) return;
    if (!sheet.open) sheet.showModal();
    return () => {
      if (sheet.open) sheet.close();
    };
  }, [present]);
  const start = useRef<number | null>(null);
  return (
    <dialog ref={ref} aria-label={label}
      onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => { event.stopPropagation(); if (event.target === event.currentTarget) onClose(); }}
      className="fixed inset-x-0 top-auto bottom-0 mx-auto max-h-[90dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-t-3xl border-t border-white/15 bg-neutral-950/90 text-white shadow-xl backdrop-blur-2xl [color-scheme:dark] backdrop:bg-black/60 backdrop:backdrop-blur-sm">
      <div className="px-4 pb-[calc(16px_+_env(safe-area-inset-bottom))]">
        <div aria-hidden className="flex h-7 touch-none items-center justify-center"
          onPointerDown={event => {
            start.current = event.clientY;
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerUp={event => {
            if (start.current !== null && event.clientY - start.current > 48) onClose();
            start.current = null;
          }}>
          <span className="h-1 w-9 rounded-full bg-white/25" />
        </div>
        {children}
      </div>
    </dialog>
  );
}
