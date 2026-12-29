'use client';

import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { useAppBackLayer } from '@/lib/use-app-history';
import { useIsPresent } from '@/lib/use-animated-presence';

// Native modal focus handling, with one history layer per open surface.
export default function CommentDialog({
  label,
  anchor,
  children,
  onClose,
}: {
  label: string;
  anchor?: HTMLElement;
  children: ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const present = useIsPresent();
  useAppBackLayer({ kind: label, active: true, onClose });

  useLayoutEffect(() => {
    const dialog = ref.current!;
    if (!present) {
      dialog.close();
      return;
    }
    const viewport = window.visualViewport;
    function position() {
      const top = viewport?.offsetTop ?? 0;
      const left = viewport?.offsetLeft ?? 0;
      const height = viewport?.height ?? window.innerHeight;
      const width = viewport?.width ?? window.innerWidth;
      const box = anchor?.getBoundingClientRect();
      dialog.style.setProperty('--available', `${height}px`);
      dialog.style.width = `${Math.min(anchor ? 284 : 432, width - (anchor ? 24 : 0))}px`;
      const x = box
        ? box.left + (box.width - dialog.offsetWidth) / 2
        : (width - dialog.offsetWidth) / 2;
      dialog.style.left = `${anchor ? Math.max(left + 12, Math.min(x, left + width - dialog.offsetWidth - 12)) : left + x}px`;
      const y = box
        ? box.top - dialog.offsetHeight - 8
        : top + (height - dialog.offsetHeight) * (width >= 640 ? 0.5 : 1);
      dialog.style.top = `clamp(calc(${top + 12}px + env(safe-area-inset-top)), ${y}px, ${top + height - dialog.offsetHeight - (anchor ? 12 : 0)}px)`;
    }
    dialog.showModal();
    position();
    const observer = new ResizeObserver(position);
    observer.observe(dialog);
    viewport?.addEventListener('resize', position);
    viewport?.addEventListener('scroll', position);
    window.addEventListener('resize', position);
    return () => {
      observer.disconnect();
      viewport?.removeEventListener('resize', position);
      viewport?.removeEventListener('scroll', position);
      window.removeEventListener('resize', position);
    };
  }, [anchor, present]);

  return (
    <dialog
      data-comment-dialog
      ref={ref}
      aria-label={label}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className={`fixed inset-auto m-0 max-h-[calc(var(--available)-24px)] max-w-none overscroll-contain bg-[var(--thread-sheet)] text-[var(--text)] shadow-2xl [&_button]:cursor-pointer ${
        anchor
          ? 'rounded-full border border-[var(--border)] backdrop:bg-black/25'
          : 'rounded-t-3xl sm:rounded-3xl backdrop:bg-black/55'
      }`}
    >
      <div className={anchor ? '' : 'px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]'}>
        {children}
      </div>
    </dialog>
  );
}
