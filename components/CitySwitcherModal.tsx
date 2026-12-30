'use client';

import { useLayoutEffect, useRef } from 'react';
import { useIsPresent } from '@/lib/use-animated-presence';
import { useBodyScrollLock } from '@/lib/use-body-scroll-lock';
import { Check, X } from 'lucide-react';
import type { City } from '@/lib/types';
import { useAppBackLayer } from '@/lib/use-app-history';

interface Props {
  cities: City[];
  joined: string[];
  active: string;
  error: string;
  onClose: () => void;
  onSwitch: (city: City) => void;
}

export default function CitySwitcherModal({ cities, joined, active, error, onClose, onSwitch }: Props) {
  useAppBackLayer({
    kind: 'city-switcher',
    active: true,
    onClose,
  });
  const dialog = useRef<HTMLDialogElement>(null);
  const present = useIsPresent();
  useBodyScrollLock(present);
  useLayoutEffect(() => {
    const sheet = dialog.current;
    if (present) sheet?.showModal();
    else sheet?.close();
  }, [present]);
  const mine = cities.filter(city => city.is_live && joined.includes(city.slug));
  return (
    <dialog
      ref={dialog}
      data-testid="city-switcher-dialog"
      aria-labelledby="switch-city-title"
      onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
      onTouchMove={event => {
        if (event.target === event.currentTarget) {
          event.preventDefault();
        }
      }}
      className="fixed inset-x-0 top-auto bottom-0 mx-auto max-h-[85dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-t-3xl border border-zinc-800 bg-black text-white backdrop:bg-black/75"
    >
      <div className="space-y-5 p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <header className="flex items-center justify-between">
          <h2 id="switch-city-title" className="text-lg font-bold">Switch City Server</h2>
          <button onClick={onClose} aria-label="Close city switcher" className="rounded-full p-2"><X size={18} /></button>
        </header>
        {error && <p role="alert" className="text-sm text-rose-400">{error}</p>}
        {!cities.length && !error && <p role="status">Loading servers…</p>}
        {[
          { title: 'My cities (tap to switch)', rows: mine, joining: false },
          { title: 'More cities', rows: cities.filter(city => !mine.includes(city)), joining: true },
        ].map(({ title, rows, joining }) => (
          <section key={title} className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-400">{title}</h3>
            {rows.map(city => (
              <button key={city.slug} disabled={!city.is_live} aria-pressed={city.slug === active && city.is_live}
                onClick={() => onSwitch(city)}
                className={`flex min-h-12 w-full items-center justify-between rounded-xl border px-4 text-sm ${city.slug === active && city.is_live ? 'border-blue-500 shadow-[0_0_10px_#2563eb44]' : 'border-zinc-800'}`}>
                <span className="font-semibold">{city.name}</span>
                <span className="flex items-center gap-2">
                  {city.is_live ? <><i className="size-2 rounded-full bg-emerald-400" />Live</> : <span className="rounded-full bg-zinc-900 px-2 py-1 text-xs text-zinc-400">Coming Soon</span>}
                  {city.is_live && joining && <span className="font-bold text-blue-400">+ Join</span>}
                  {city.is_live && city.slug === active && <Check size={16} className="text-blue-400" />}
                </span>
              </button>
            ))}
          </section>
        ))}
        <p className="text-xs text-zinc-400">Your Follows &amp; DMs stay connected across all cities.</p>
      </div>
    </dialog>
  );
}
