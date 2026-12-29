'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { City } from '@/lib/types';

export default function StartingCityPicker({ value, onChange }: {
  value: string;
  onChange: (slug: string) => void;
}) {
  const [cities, setCities] = useState<Pick<City, 'slug' | 'name'>[]>([]);
  const [status, setStatus] = useState('Loading cities…');
  useEffect(() => {
    let mounted = true;
    async function load() {
      const { data, error } = await supabase.rpc('starting_cities');
      if (!mounted) return;
      setCities(data ?? []);
      setStatus(error ? 'Could not load city servers.' : 'No live city servers.');
    }
    void load();
    window.addEventListener('focus', load);
    return () => { mounted = false; window.removeEventListener('focus', load); };
  }, []);
  useEffect(() => {
    if (cities.length && !cities.some(city => city.slug === value)) onChange(cities[0].slug);
  }, [cities, value, onChange]);
  return (
    <label className="block text-xs font-semibold">Starting city
      <select required value={cities.length ? value : ''} onChange={e => onChange(e.target.value)}
        className="mt-2 block min-h-11 w-full rounded-xl border border-zinc-700 bg-black px-3 text-white">
        {!cities.length && <option value="">{status}</option>}
        {cities.map(city => <option key={city.slug} value={city.slug}>{city.name} — Live</option>)}
      </select>
    </label>
  );
}
