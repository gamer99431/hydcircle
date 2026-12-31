'use client';

import { useEffect, useLayoutEffect, useRef, type PointerEvent } from 'react';
import { CircleDashed, SquarePen } from 'lucide-react';
import Link from 'next/link';
import { useIsPresent } from '@/lib/use-animated-presence';
import { useAppBackLayer } from '@/lib/use-app-history';
import type { CreateSheetProps } from './types';

const actions = [
  { id: 'post', label: 'New Post', Icon: SquarePen },
  { id: 'story', label: 'New Story', Icon: CircleDashed },
] as const;

const rowClass = 'flex min-h-14 w-full cursor-pointer items-center gap-4 rounded-2xl px-4 text-[16px] font-medium hover:bg-white/5 focus-visible:outline-white active:bg-white/10';

export function CreateSheet({ postHref, onCreate, onClose }: CreateSheetProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const drag = useRef<{ id: number; start: number } | null>(null);
  const suppressClick = useRef(false);
  const present = useIsPresent();
  useAppBackLayer({ kind: 'create-sheet', active: present, onClose });

  useLayoutEffect(() => {
    const sheet = dialog.current;
    if (!sheet || !present) return;
    if (!sheet.open) sheet.showModal();
    return () => {
      if (sheet.open) sheet.close();
    };
  }, [present]);

  useEffect(() => {
    if (!present) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [present, onClose]);

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || drag.current) return;
    suppressClick.current = false;
    drag.current = { id: event.pointerId, start: event.clientY };
    // Capture on the initial target so a tap on a row remains a button click.
    (event.target as Element).setPointerCapture?.(event.pointerId);
  }

  function moveDrag(event: PointerEvent<HTMLDivElement>) {
    if (!dialog.current || drag.current?.id !== event.pointerId) return;
    const dy = Math.max(0, event.clientY - drag.current.start);
    if (Math.abs(event.clientY - drag.current.start) > 6) suppressClick.current = true;
    dialog.current.style.transition = 'none';
    dialog.current.style.transform = `translate3d(0, ${dy}px, 0)`;
  }

  function finishDrag(event: PointerEvent<HTMLDivElement>) {
    if (!dialog.current || drag.current?.id !== event.pointerId) return;
    const dy = event.clientY - drag.current.start;
    drag.current = null;
    dialog.current.style.transition = '';
    dialog.current.style.transform = '';
    if (event.type === 'pointerup' && dy >= 56) {
      suppressClick.current = true;
      onClose();
    }
  }

  return (
    <dialog
      ref={dialog}
      aria-label="Create in CityCircle"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-x-0 top-auto bottom-0 mx-auto w-full max-w-md overscroll-contain rounded-t-[24px] border-t border-white/15 bg-[rgba(14,14,18,0.88)] p-0 text-white backdrop-blur-2xl backdrop:bg-black/45 backdrop:backdrop-blur-sm"
    >
      <div
        className="touch-none select-none px-3 pt-3 pb-[calc(16px_+_env(safe-area-inset-bottom))]"
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onClickCapture={(event) => {
          if (suppressClick.current && event.detail > 0) {
            event.preventDefault();
            event.stopPropagation();
          }
        }}
      >
        <div aria-hidden className="mx-auto mb-3 h-[4px] w-[36px] rounded-full bg-white/25" />
        {actions.map(({ id, label, Icon }) => id === 'post' && postHref ? (
          // Replace the sheet's history entry instead of popping it during navigation.
          <Link key={id} href={postHref} replace className={rowClass}>
            <Icon aria-hidden size={22} strokeWidth={1.8} />
            {label}
          </Link>
        ) : (
          <button
            key={id}
            type="button"
            onClick={() => {
              onClose();
              onCreate(id);
            }}
            className={rowClass}
          >
            <Icon aria-hidden size={22} strokeWidth={1.8} />
            {label}
          </button>
        ))}
      </div>
    </dialog>
  );
}
