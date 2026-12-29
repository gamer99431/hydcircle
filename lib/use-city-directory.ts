'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { PREVIEW_CITIES } from './constants';
import { supabase } from './supabase';
import type { City } from './types';

const previewKey = 'hydcircle:preview:live-cities';

export function useCityDirectory(preview: boolean) {
  const [cities, setCities] = useState<City[]>([]);
  const [error, setError] = useState('');
  const generation = useRef(0);
  const refresh = useCallback(async () => {
    const request = ++generation.current;
    if (preview) {
      const stored = localStorage.getItem(previewKey);
      const live = stored === null ? null : stored.split(',');
      setCities(PREVIEW_CITIES.map(city => ({
        ...city, is_live: live?.includes(city.slug) ?? city.is_live,
      })));
      return;
    }
    const result = await supabase.from('cities').select('slug,name,is_live,sort_order')
      .order('sort_order').order('slug');
    if (request !== generation.current) return;
    setError(result.error?.message ?? '');
    if (result.data) setCities(result.data);
  }, [preview]);

  useEffect(() => {
    const timer = window.setTimeout(() => void refresh(), 0);
    window.addEventListener('focus', refresh);
    const channel = preview ? null : supabase.channel('city-server-directory')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'cities' }, refresh)
      .subscribe();
    if (preview) window.addEventListener('storage', refresh);
    return () => {
      window.clearTimeout(timer);
      if (channel) void supabase.removeChannel(channel);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('storage', refresh);
    };
  }, [preview, refresh]);

  async function setLive(city: City) {
    if (preview) {
      const next = cities.map(c => c.slug === city.slug ? { ...c, is_live: !c.is_live } : c);
      localStorage.setItem(previewKey, next.filter(c => c.is_live).map(c => c.slug).join(','));
      setCities(next);
      return;
    }
    const result = await supabase.from('cities').update({ is_live: !city.is_live })
      .eq('slug', city.slug).eq('is_live', city.is_live).select('slug').single();
    await refresh();
    if (result.error) throw new Error(result.error.message);
  }
  return { cities, error, refresh, setLive };
}
