'use client';

import { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import {
  GIF_MOODS,
  filterFallbackGifs,
  resolveGifUrl,
  type GifMood,
  type GifResult,
} from '@/lib/gif-utils';
import { useAppBackLayer } from '@/lib/use-app-history';

interface GifPickerSheetProps {
  open: boolean;
  onClose: () => void;
  onSelectGif: (gifUrl: string) => void;
  actionLabel?: 'Send' | 'Use';
}

function normalizeApiGifs(payload: unknown): GifResult[] {
  if (!Array.isArray(payload)) return [];
  const results: GifResult[] = [];
  for (const raw of payload) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Partial<GifResult>;
    if (
      typeof item.id !== 'string' ||
      typeof item.title !== 'string' ||
      typeof item.previewUrl !== 'string' ||
      typeof item.gifUrl !== 'string'
    ) {
      continue;
    }
    const gifUrl = resolveGifUrl(item.gifUrl);
    const previewUrl = resolveGifUrl(item.previewUrl);
    if (!gifUrl) continue;
    results.push({
      id: item.id,
      title: item.title,
      previewUrl: previewUrl ?? gifUrl,
      gifUrl,
    });
  }
  return results;
}

export default function GifPickerSheet({
  open,
  onClose,
  onSelectGif,
  actionLabel = 'Use',
}: GifPickerSheetProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeMood, setActiveMood] = useState<GifMood>('Trending');
  const [remoteResult, setRemoteResult] = useState<{
    query: string;
    gifs: GifResult[];
  } | null>(null);
  const [loadingQuery, setLoadingQuery] = useState<string | null>(null);
  const [pasteValue, setPasteValue] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);

  useAppBackLayer({
    kind: 'gif-picker',
    active: open,
    onClose,
  });

  const effectiveQuery = useMemo(() => {
    const clean = searchQuery.trim();
    if (clean) return clean;
    return activeMood === 'Trending' ? '' : activeMood;
  }, [activeMood, searchQuery]);

  const fallbackGifs = useMemo(
    () => filterFallbackGifs(effectiveQuery),
    [effectiveQuery]
  );
  const gifs =
    remoteResult?.query === effectiveQuery && remoteResult.gifs.length > 0
      ? remoteResult.gifs
      : fallbackGifs;
  const loading = loadingQuery === effectiveQuery;

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    const controller = new AbortController();

    const timer = window.setTimeout(async () => {
      if (cancelled) return;
      setLoadingQuery(effectiveQuery);
      try {
        const response = await fetch(
          `/api/gifs?q=${encodeURIComponent(effectiveQuery)}`,
          {
            method: 'GET',
            headers: { Accept: 'application/json' },
            signal: controller.signal,
          }
        );
        if (!response.ok) {
          throw new Error('GIF service unavailable');
        }
        const payload: unknown = await response.json();
        const remoteGifs = normalizeApiGifs(payload);
        if (!cancelled && remoteGifs.length > 0) {
          setRemoteResult({ query: effectiveQuery, gifs: remoteGifs });
        }
      } catch (error) {
        if (
          !cancelled &&
          !(error instanceof DOMException && error.name === 'AbortError')
        ) {
          setRemoteResult({ query: effectiveQuery, gifs: [] });
        }
      } finally {
        if (!cancelled) {
          setLoadingQuery((current) =>
            current === effectiveQuery ? null : current
          );
        }
      }
    }, 160);

    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [effectiveQuery, open]);

  if (!open) return null;

  function chooseGif(gifUrl: string) {
    const resolved = resolveGifUrl(gifUrl);
    if (!resolved) {
      setLinkError('That GIF link is not valid. Try another https:// GIPHY link.');
      return;
    }
    setLinkError(null);
    onSelectGif(resolved);
    onClose();
  }

  function handlePasteSubmit(event: React.FormEvent) {
    event.preventDefault();
    const resolved = resolveGifUrl(pasteValue);
    if (!resolved) {
      setLinkError(
        'Paste a valid https:// GIPHY link or a direct .gif / .webp URL.'
      );
      return;
    }
    setPasteValue('');
    setLinkError(null);
    onSelectGif(resolved);
    onClose();
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="GIF picker"
      className="fixed inset-0 z-[90] flex items-end justify-center bg-black/75 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border-t border-white/10 bg-[#000000] text-white shadow-2xl sm:rounded-3xl sm:border sm:border-white/10"
      >
        <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-white/20 sm:hidden" />

        {/* Header: GIFs + Browse Free on GIPHY + close */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-4 pb-3 pt-2.5">
          <h2 className="text-base font-extrabold tracking-tight text-white">
            GIFs
          </h2>
          <div className="flex items-center gap-2">
            <a
              href="https://giphy.com/explore/free"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[32px] items-center rounded-full border border-white/15 bg-white/[0.06] px-3 text-[11px] font-bold text-white transition hover:bg-white/[0.12]"
            >
              Browse Free on GIPHY ↗
            </a>
            <button
              type="button"
              aria-label="Close GIF picker"
              title="Close"
              onClick={onClose}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-lg leading-none text-white/70 transition hover:bg-white/10 hover:text-white cursor-pointer"
            >
              ×
            </button>
          </div>
        </div>

        {/* Search + mood chips */}
        <div className="shrink-0 space-y-2.5 border-b border-white/10 px-4 py-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/45" />
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => {
                setSearchQuery(event.target.value);
                setLinkError(null);
              }}
              placeholder="Search GIFs..."
              aria-label="Search GIFs"
              className="min-h-[42px] w-full rounded-full border border-white/10 bg-white/[0.06] pl-9 pr-3.5 text-xs text-white placeholder:text-white/45 outline-none focus:border-white/35 sm:text-sm"
            />
          </div>

          <div
            role="group"
            aria-label="GIF moods"
            className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5"
          >
            {GIF_MOODS.map((mood) => {
              const active = !searchQuery.trim() && activeMood === mood;
              return (
                <button
                  key={mood}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setSearchQuery('');
                    setActiveMood(mood);
                    setLinkError(null);
                  }}
                  className={`min-h-[32px] shrink-0 rounded-full px-3.5 text-xs font-bold transition cursor-pointer ${
                    active
                      ? 'bg-white text-black'
                      : 'border border-white/15 bg-white/[0.05] text-white/70 hover:text-white'
                  }`}
                >
                  {mood}
                </button>
              );
            })}
          </div>
        </div>

        {/* 2-column animated GIF grid */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
          {gifs.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-1.5 py-10 text-center">
              <p className="text-sm font-bold text-white">
                {loading ? 'Loading GIFs…' : 'No GIFs found'}
              </p>
              {!loading && (
                <p className="text-xs text-white/50">
                  Try another search or paste a GIPHY link below.
                </p>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {gifs.map((gif) => (
                <button
                  key={gif.id}
                  type="button"
                  aria-label={`Select ${gif.title}`}
                  onClick={() => chooseGif(gif.gifUrl)}
                  className="group relative aspect-square overflow-hidden rounded-xl border border-white/10 bg-white/[0.04] transition hover:border-white/35 active:scale-[0.98] cursor-pointer"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={gif.previewUrl || gif.gifUrl}
                    alt={gif.title}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Paste GIPHY link + attribution */}
        <form
          onSubmit={handlePasteSubmit}
          className="shrink-0 space-y-2 border-t border-white/10 bg-[#000000] px-4 pb-[max(0.9rem,env(safe-area-inset-bottom))] pt-3"
        >
          <div className="flex items-center gap-2">
            <input
              type="text"
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={pasteValue}
              onChange={(event) => {
                setPasteValue(event.target.value);
                if (linkError) setLinkError(null);
              }}
              placeholder="Paste GIPHY link..."
              aria-label="Paste GIPHY link"
              className="min-h-[42px] min-w-0 flex-1 rounded-full border border-white/15 bg-white/[0.06] px-4 text-xs text-white placeholder:text-white/45 outline-none focus:border-white/40 sm:text-sm"
            />
            <button
              type="submit"
              className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-full bg-blue-600 px-4 text-xs font-extrabold text-white transition hover:bg-blue-500 active:scale-[0.98] cursor-pointer"
            >
              <span>{actionLabel}</span>
            </button>
          </div>
          {linkError && (
            <p
              role="alert"
              className="px-2 text-[11px] font-semibold leading-snug text-rose-400"
            >
              {linkError}
            </p>
          )}
          <p className="text-center text-[10px] font-medium tracking-wide text-white/35">
            Powered by GIPHY
          </p>
        </form>
      </div>
    </div>
  );
}
