'use client';

import { useEffect, useState } from 'react';
import { Check, Search } from 'lucide-react';
import { LOCAL_PREVIEW_CIRCLES, LOCAL_PREVIEW_PEERS } from '@/lib/preview-fixtures';
import { supabase } from '@/lib/supabase';
import { ComposerDialog } from './ComposerDialog';
import { PostTagsAndCirclePromo } from './PostTagsAndCirclePromo';
import type { ComposerSession, TaggedCircle, TaggedPerson } from './types';

type Tab = 'people' | 'circle';
type Match = TaggedPerson | TaggedCircle;

async function searchTags(tab: Tab, query: string, session: ComposerSession, signal: AbortSignal): Promise<Match[]> {
  const term = query.trim().toLowerCase().replace(/^@/, '');
  if (session.preview) {
    return tab === 'people'
      ? LOCAL_PREVIEW_PEERS.filter(p => p.username.includes(term))
      : LOCAL_PREVIEW_CIRCLES.filter(c =>
          c.city_slug === session.city &&
          (session.showMatureContent === true || !c.is_mature) &&
          `${c.name} ${c.description}`.toLowerCase().includes(term));
  }

  // public_profiles exposes the searchable fields without private account data.
  const pattern = `%${term.replace(/[\\%_]/g, '\\$&')}%`;
  const quoted = JSON.stringify(pattern);
  const circleRequest = supabase.from('circles').select('id,name,description')
    .eq('city_slug', session.city)
    .or(`name.ilike.${quoted},description.ilike.${quoted}`).order('name');
  if (session.showMatureContent !== true) {
    circleRequest.eq('is_mature', false);
  }
  const request = tab === 'people'
    ? supabase.from('public_profiles').select('id,username')
        .neq('id', session.userId).eq('is_suspended', false)
        .ilike('username', pattern).order('username')
    : circleRequest;
  const { data, error } = await request.limit(24).abortSignal(signal);
  if (error) throw error;
  return data ?? [];
}

interface Props {
  session: ComposerSession;
  people: TaggedPerson[];
  circle: TaggedCircle | null;
  onPeople: (people: TaggedPerson[]) => void;
  onCircle: (circle: TaggedCircle | null) => void;
  onClose: () => void;
}

export function TagSheet({ session, people, circle, onPeople, onCircle, onClose }: Props) {
  const [tab, setTab] = useState<Tab>('people');
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<{ key: string; rows: Match[]; failed?: boolean }>();
  const key = `${tab}:${query}`;
  const isPeople = tab === 'people';

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const rows = await searchTags(tab, query, session, controller.signal);
        if (!controller.signal.aborted) setResult({ key, rows });
      } catch {
        if (!controller.signal.aborted) setResult({ key, rows: [], failed: true });
      }
    }, 200);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [key, query, session, tab]);

  function togglePerson(person: TaggedPerson) {
    onPeople(people.some(p => p.id === person.id)
      ? people.filter(p => p.id !== person.id)
      : [...people, person]);
  }

  return (
    <ComposerDialog label="Tag" onClose={onClose}>
      <div className="flex items-center justify-between gap-2">
        <div role="tablist" aria-label="Tag type" className="flex rounded-full bg-white/5 p-1">
          {(['people', 'circle'] as const).map(id => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => { setTab(id); setQuery(''); }}
              className="min-h-9 rounded-full px-3 text-sm font-medium text-white/70 aria-selected:bg-white aria-selected:text-black"
            >
              {id === 'people' ? 'Tag People' : 'Tag Circle'}
            </button>
          ))}
        </div>
        <button type="button" onClick={onClose} className="min-h-11 px-2 text-sm font-semibold">Done</button>
      </div>
      <label className="my-4 flex items-center gap-2 rounded-full border border-white/15 px-4 focus-within:border-white/60">
        <Search aria-hidden size={18} className="text-white/60" />
        <input
          type="search"
          value={query}
          onInput={event => setQuery(event.currentTarget.value)}
          aria-label={isPeople ? 'Search people' : 'Search circles'}
          placeholder={isPeople ? 'Search by username' : 'Search circles'}
          className="min-h-11 w-full bg-transparent text-base outline-none placeholder:text-white/50"
        />
      </label>
      <PostTagsAndCirclePromo editing people={isPeople ? people : []} circle={isPeople ? null : circle}
        onPerson={togglePerson} onCircle={() => onCircle(null)} />
      <div className="mt-2 h-[36dvh] overflow-y-auto overscroll-contain">
        {result?.key !== key || !result.rows.length ? (
          <p role="status" className="py-6 text-center text-sm text-white/60">
            {result?.key !== key ? 'Searching…' : result.failed ? 'Search unavailable. Try again.' : 'No matches'}
          </p>
        ) : result.rows.map(match => {
          const selected = 'username' in match
            ? people.some(person => person.id === match.id)
            : circle?.id === match.id;
          return (
            <button
              key={match.id}
              type="button"
              aria-pressed={selected}
              onClick={() => 'username' in match ? togglePerson(match) : onCircle(selected ? null : match)}
              className="flex min-h-12 w-full items-center justify-between gap-2 rounded-xl px-2 py-3 text-left text-sm hover:bg-white/5"
            >
              {'username' in match ? `@${match.username}` : (
                <span className="min-w-0">
                  <span className="block font-semibold">{match.name}</span>
                  <span className="mt-1 line-clamp-2 text-xs text-white/60">{match.description}</span>
                </span>
              )}
              {selected && <Check aria-hidden className="size-5 shrink-0" />}
            </button>
          );
        })}
      </div>
    </ComposerDialog>
  );
}
