'use client';

import { useEffect, useState } from 'react';
import { MatureAgeGateModal } from './MatureAgeGateModal';
import {
  readLocalMaturePreferences,
  saveMaturePreferences,
} from './matureService';
import type {
  MatureContentPreferences,
  MatureContentSettingsProps,
} from './types';
import { normalizeMaturePreferences } from './validation';

function Switch({
  checked,
  disabled,
  label,
  testId,
  onToggle,
}: {
  checked: boolean;
  disabled?: boolean;
  label: string;
  testId: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      data-testid={testId}
      disabled={disabled}
      onClick={onToggle}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 ${
        checked
          ? 'border-[var(--text)] bg-[var(--text)]'
          : 'border-[var(--border)] bg-[var(--surface-2)]'
      }`}
    >
      <span
        aria-hidden="true"
        className={`inline-block h-4 w-4 rounded-full transition-transform ${
          checked
            ? 'translate-x-6 bg-[var(--bg)]'
            : 'translate-x-1 bg-[var(--text-muted)]'
        }`}
      />
    </button>
  );
}

export function MatureContentSettings({
  preferences,
  onChange,
  onSave,
  userId,
  isLocalPreview = false,
  client,
  storage,
  persist = true,
  className = '',
  title = 'Mature Content (18+)',
  showHeader = true,
}: MatureContentSettingsProps) {
  const isControlled = preferences !== undefined && preferences !== null;
  const [internal, setInternal] = useState<MatureContentPreferences>(() =>
    isControlled
      ? normalizeMaturePreferences(preferences)
      : readLocalMaturePreferences(storage)
  );
  const [ageGateOpen, setAgeGateOpen] = useState(false);

  useEffect(() => {
    if (isControlled) return;
    const timer = setTimeout(() => {
      setInternal(readLocalMaturePreferences(storage));
    }, 0);
    return () => clearTimeout(timer);
  }, [isControlled, storage]);

  const current = isControlled
    ? normalizeMaturePreferences(preferences)
    : normalizeMaturePreferences(internal);

  async function commit(next: MatureContentPreferences) {
    const normalized = normalizeMaturePreferences(next);
    if (!isControlled) setInternal(normalized);
    if (persist) {
      if (!isLocalPreview && userId) {
        // Wait for Postgres to commit `show_mature_content` before notifying
        // parent state so `get_safe_circles` does not read stale `false`.
        await saveMaturePreferences(normalized, {
          userId,
          isLocalPreview,
          client,
          storage,
        });
      } else {
        void saveMaturePreferences(normalized, {
          userId,
          isLocalPreview,
          client,
          storage,
        });
      }
    }
    onChange?.(normalized);
    if (onSave) {
      void Promise.resolve(onSave(normalized)).catch(() => undefined);
    }
  }

  function handleShowToggle() {
    if (current.showMatureContent) {
      void commit({ ...current, showMatureContent: false });
      return;
    }
    if (!current.matureAgeConfirmedAt) {
      setAgeGateOpen(true);
      return;
    }
    void commit({ ...current, showMatureContent: true });
  }

  function handleAgeConfirmed(confirmedAt: string) {
    setAgeGateOpen(false);
    void commit({
      ...current,
      showMatureContent: true,
      matureAgeConfirmedAt:
        confirmedAt && confirmedAt.trim()
          ? confirmedAt.trim()
          : new Date().toISOString(),
    });
  }

  function handleBlurToggle() {
    if (!current.showMatureContent) return;
    void commit({
      ...current,
      blurMatureMedia: !current.blurMatureMedia,
    });
  }

  return (
    <section
      data-testid="mature-content-settings"
      className={`space-y-3 text-[var(--text)] ${className}`}
    >
      {showHeader && (
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-8 min-w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-1.5 text-[10px] font-extrabold tracking-wide text-[var(--text)]">
            18+
          </span>
          <div>
            <h3 className="text-sm font-bold text-[var(--text)]">{title}</h3>
            <p className="text-xs text-[var(--text-muted)]">
              Hidden by default. Fully controlled in monochrome.
            </p>
          </div>
        </div>
      )}

      <div className="divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] bg-[var(--surface)]/85">
        <div className="flex items-start justify-between gap-3 p-3.5">
          <div className="min-w-0">
            <p className="text-sm font-bold text-[var(--text)]">
              Show Mature (18+) Content
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
              Off by default. Age confirmation is required before turning this
              on.
            </p>
          </div>
          <Switch
            checked={current.showMatureContent}
            label="Show Mature (18+) Content"
            testId="mature-show-toggle"
            onToggle={handleShowToggle}
          />
        </div>

        <div
          className={`flex items-start justify-between gap-3 p-3.5 ${
            current.showMatureContent ? '' : 'opacity-50'
          }`}
        >
          <div className="min-w-0">
            <p className="text-sm font-bold text-[var(--text)]">Blur 18+ Media</p>
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
              On by default. Blurs mature media until you tap to reveal it.
            </p>
          </div>
          <Switch
            checked={current.blurMatureMedia}
            disabled={!current.showMatureContent}
            label="Blur 18+ Media"
            testId="mature-blur-toggle"
            onToggle={handleBlurToggle}
          />
        </div>
      </div>

      {current.showMatureContent && current.matureAgeConfirmedAt && (
        <p
          data-testid="mature-age-confirmed-note"
          className="px-1 text-[11px] text-[var(--text-muted)]"
        >
          Age confirmed · Mature circles can now appear in discovery and
          search.
        </p>
      )}

      <MatureAgeGateModal
        open={ageGateOpen}
        onCancel={() => setAgeGateOpen(false)}
        onConfirm={handleAgeConfirmed}
      />
    </section>
  );
}

export default MatureContentSettings;
