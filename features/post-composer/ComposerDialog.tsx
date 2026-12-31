'use client';

import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { useIsPresent } from '@/lib/use-animated-presence';

export function ComposerDialog({ label, onClose, children, modal = false }: {
  label: string;
  onClose: () => void;
  children: ReactNode;
  modal?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const present = useIsPresent();
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog || !present) return;
    if (!dialog.open) dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, [present]);
  useEffect(() => {
    if (!present) return;
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      onClose();
    }
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [onClose, present]);

  return (
    <dialog
      ref={ref}
      aria-label={label}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
      onCancel={event => { event.preventDefault(); onClose(); }}
      className={`fixed max-h-[85dvh] overflow-y-auto overscroll-contain bg-[rgba(14,14,18,0.88)] text-white shadow-2xl backdrop-blur-2xl backdrop:bg-black/55 backdrop:backdrop-blur-sm ${
        modal
          ? 'inset-0 m-auto w-[calc(100%_-_40px)] max-w-sm rounded-3xl border border-white/15'
          : 'inset-x-0 top-auto bottom-0 mx-auto w-full max-w-lg rounded-t-[24px] border-t border-white/15'
      }`}
    >
      <div className={modal ? 'p-6' : 'px-4 pt-3 pb-[calc(16px_+_env(safe-area-inset-bottom))]'}>
        {!modal && <div aria-hidden className="mx-auto mb-4 h-1 w-9 rounded-full bg-white/25" />}
        {children}
      </div>
    </dialog>
  );
}
