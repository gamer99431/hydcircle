'use client';

import { useEffect, useState } from 'react';
import { filterFallbackGifs, resolveGifUrl, type GifResult } from '@/lib/gif-utils';
import { ComposerDialog } from './ComposerDialog';

export function GifSheet({ onClose, onSelect }: {
  onClose: () => void;
  onSelect: (url: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<{ query: string; gifs: GifResult[] }>();
  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/gifs?q=${encodeURIComponent(query)}`, { signal: controller.signal });
        if (!response.ok) return;
        const gifs: GifResult[] = await response.json();
        if (!controller.signal.aborted && gifs.length) setResults({ query, gifs });
      } catch {
        // The built-in library remains searchable offline.
      }
    }, 180);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [query]);

  const gifs = results?.query === query ? results.gifs : filterFallbackGifs(query);
  return (
    <ComposerDialog label="Choose GIF" onClose={onClose}>
      <div className="mb-4 flex items-center gap-3">
        <input type="search" aria-label="Search GIFs" placeholder="Search GIFs" value={query}
          onChange={event => setQuery(event.target.value)}
          className="min-h-11 min-w-0 flex-1 rounded-full border border-white/15 bg-transparent px-4" />
        <button type="button" onClick={onClose} className="text-sm font-medium">Cancel</button>
      </div>
      <div className="grid h-[45dvh] grid-cols-2 content-start gap-2 overflow-y-auto">
        {gifs.map(gif => {
          const url = resolveGifUrl(gif.gifUrl);
          if (!url) return null;
          return (
            <button key={gif.id} type="button" onClick={() => onSelect(url)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={gif.previewUrl} alt={gif.title} loading="lazy" className="aspect-video w-full rounded-xl object-cover" />
            </button>
          );
        })}
        {!gifs.length && <p className="col-span-2 text-center text-sm text-white/60">No GIFs found</p>}
      </div>
    </ComposerDialog>
  );
}
