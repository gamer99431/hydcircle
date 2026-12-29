'use client';

import { useState } from 'react';
import { useCityDirectory } from '@/lib/use-city-directory';
import type { City } from '@/lib/types';

export default function CityServersCard({ preview, onNotify }: {
  preview: boolean;
  onNotify: (message: string, tone: 'success' | 'error') => void;
}) {
  const { cities, error, setLive } = useCityDirectory(preview);
  const [busy, setBusy] = useState(false);
  async function toggle(city: City) {
    setBusy(true);
    try {
      await setLive(city);
      onNotify(`${city.name} is now ${city.is_live ? 'coming soon' : 'live'}.`, 'success');
    } catch (e) {
      onNotify(e instanceof Error ? e.message : 'Could not update server.', 'error');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="rounded-2xl border border-zinc-800 bg-black p-4 text-white">
      <h2 className="mb-3 font-bold">City Servers</h2>
      {error && <p role="alert">{error}</p>}
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {cities.map(city => <button key={city.slug} disabled={busy} aria-pressed={city.is_live}
          onClick={() => void toggle(city)} className="flex min-h-11 items-center justify-between gap-2 rounded-xl border border-zinc-800 px-3 text-sm">
          <strong>{city.name}</strong><span className={city.is_live ? 'text-emerald-400' : 'text-zinc-400'}>{city.is_live ? 'Live' : 'Coming Soon'}</span>
        </button>)}
      </div>
    </section>
  );
}
