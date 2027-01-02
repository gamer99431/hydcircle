'use client';

import { useEffect, type CSSProperties } from 'react';
import { Check } from 'lucide-react';
import { useAppBackLayer } from '@/lib/use-app-history';
import { useBodyScrollLock } from '@/lib/use-body-scroll-lock';
import {
  DEFAULT_CITY_OPTIONS,
  formatCompactLiveCount,
  getCityOnlineCount,
  isLiveCity,
  loadActiveCitySlug,
  normalizeCityOption,
  saveActiveCitySlug,
} from './cityShellUtils';
import type { CityOption, CitySwitcherModalProps } from './types';

const modalGlassStyle: CSSProperties = {
  backgroundColor: 'var(--floating-nav-bg, rgba(14, 14, 16, 0.78))',
  border: '1px solid var(--floating-nav-border, rgba(255, 255, 255, 0.18))',
  boxShadow:
    'var(--floating-nav-shadow, 0 12px 36px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.12))',
  backdropFilter: 'blur(24px) saturate(160%)',
  WebkitBackdropFilter: 'blur(24px) saturate(160%)',
  color: 'var(--floating-nav-icon, #ffffff)',
};

export function CitySwitcherModal({
  open = true,
  cities = DEFAULT_CITY_OPTIONS,
  activeCitySlug,
  activeCity,
  liveCounts,
  counts,
  onClose,
  onSelectCity,
  onSwitchCity,
  onCitySelected,
  onCitySelect,
  onSelect,
  onSwitch,
  className = '',
}: CitySwitcherModalProps) {
  useBodyScrollLock(open);
  useAppBackLayer({
    kind: 'city-switcher',
    active: open,
    onClose,
  });

  useEffect(() => {
    if (!open || typeof window === 'undefined') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const currentSlug =
    (typeof activeCitySlug === 'string' && activeCitySlug) ||
    (typeof activeCity === 'string' && activeCity) ||
    (activeCity && typeof activeCity === 'object' ? activeCity.slug : '') ||
    loadActiveCitySlug();

  const countMap = liveCounts ?? counts;

  function handleSelect(city: CityOption) {
    if (!isLiveCity(city)) return;
    const nextCity =
      typeof city.isLive === 'boolean' ? city : normalizeCityOption(city);
    saveActiveCitySlug(nextCity.slug);
    const callback =
      onSelectCity ?? onSwitchCity ?? onCitySelect ?? onSelect ?? onSwitch;
    callback?.(nextCity);
    onCitySelected?.(nextCity.slug);
    onClose();
  }

  return (
    <div
      data-testid="city-switcher-root"
      className="fixed inset-0 z-[70] flex items-center justify-center p-4"
    >
      <div
        data-testid="city-switcher-backdrop"
        aria-hidden="true"
        onClick={onClose}
        className="absolute inset-0 bg-black/65 backdrop-blur-sm"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="city-switcher-title"
        data-testid="city-switcher-dialog"
        style={modalGlassStyle}
        className={`relative z-10 w-full max-w-sm overflow-hidden rounded-[28px] p-4 text-[var(--text)] backdrop-blur-2xl ${className}`}
      >
        <div className="relative flex items-center justify-center pb-3 pt-1">
          <h2
            id="city-switcher-title"
            className="text-center text-[17px] font-extrabold tracking-[-0.02em] text-[var(--text)]"
          >
            Select City
          </h2>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="absolute right-0 top-0 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-[var(--text-muted)] transition-colors hover:text-[var(--text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--floating-nav-border)]"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M3.5 3.5l9 9M12.5 3.5l-9 9"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>

        <div role="listbox" aria-label="Select City" className="space-y-1">
          {(cities ?? []).map((city) => {
            const live = isLiveCity(city);
            const selected = live && city.slug === currentSlug;
            const onlineCount = getCityOnlineCount(city, countMap);
            const label = city.name || city.slug;
            return (
              <button
                key={city.slug}
                type="button"
                role="option"
                aria-selected={selected}
                aria-disabled={!live}
                disabled={!live}
                data-testid={`city-option-${city.slug}`}
                data-live={live ? 'true' : 'false'}
                data-selected={selected ? 'true' : 'false'}
                onClick={() => handleSelect(city)}
                className={`flex min-h-[52px] w-full items-center justify-between gap-3 rounded-2xl border-0 bg-transparent px-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--floating-nav-border)] ${
                  live
                    ? 'cursor-pointer text-[var(--text)] hover:bg-[var(--accent-soft)]'
                    : 'cursor-not-allowed text-[var(--text-muted)] opacity-55'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  {live && (
                    <span
                      data-testid={`city-live-dot-${city.slug}`}
                      aria-hidden="true"
                      className="inline-block h-2 w-2 shrink-0 rounded-full bg-[#22c55e]"
                      style={{ backgroundColor: '#22c55e' }}
                    />
                  )}
                  <span className="truncate text-sm font-semibold tracking-[-0.01em]">
                    {label}
                  </span>
                  {live && (
                    <span
                      data-testid={`city-live-count-${city.slug}`}
                      className="shrink-0 text-xs font-semibold tabular-nums text-[var(--text-muted)]"
                    >
                      {formatCompactLiveCount(onlineCount)}
                    </span>
                  )}
                </span>

                <span className="flex shrink-0 items-center justify-end gap-2">
                  {live ? (
                    selected ? (
                      <Check
                        data-testid={`city-active-check-${city.slug}`}
                        aria-label="Selected city"
                        className="h-4 w-4 text-[var(--text)]"
                        strokeWidth={2.4}
                      />
                    ) : null
                  ) : (
                    <span
                      data-testid={`city-coming-soon-${city.slug}`}
                      className="text-xs font-medium text-[var(--text-muted)]"
                    >
                      Coming soon
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default CitySwitcherModal;
