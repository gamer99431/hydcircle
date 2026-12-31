'use client';

import { useEffect } from 'react';
import type { MatureAgeGateModalProps } from './types';

export function MatureAgeGateModal({
  open,
  onConfirm,
  onCancel,
  title = 'Confirm you are 18+',
  description = 'This area contains mature content intended for adults only. Confirm that you are at least 18 years old to continue.',
  confirmLabel = 'I am 18 or older',
  cancelLabel = 'Cancel',
}: MatureAgeGateModalProps) {
  useEffect(() => {
    if (!open || typeof window === 'undefined') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onCancel, open]);

  if (!open) return null;

  return (
    <div
      data-testid="mature-age-gate"
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <button
        type="button"
        aria-label="Close age confirmation"
        onClick={onCancel}
        className="absolute inset-0 h-full w-full cursor-default border-0 bg-transparent"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="mature-age-gate-title"
        aria-describedby="mature-age-gate-description"
        data-testid="mature-age-gate-modal"
        className="relative z-10 w-full max-w-sm rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 text-[var(--text)] shadow-2xl"
      >
        <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] text-xs font-extrabold tracking-[0.08em] text-[var(--text)]">
          18+
        </div>
        <h2
          id="mature-age-gate-title"
          className="text-lg font-extrabold tracking-tight text-[var(--text)]"
        >
          {title}
        </h2>
        <p
          id="mature-age-gate-description"
          className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]"
        >
          {description}
        </p>
        <div className="mt-6 flex flex-col gap-2">
          <button
            type="button"
            data-testid="mature-age-gate-confirm"
            onClick={() => onConfirm(new Date().toISOString())}
            className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-full bg-[var(--text)] px-4 text-sm font-extrabold text-[var(--bg)] transition hover:opacity-90"
          >
            {confirmLabel}
          </button>
          <button
            type="button"
            data-testid="mature-age-gate-cancel"
            onClick={onCancel}
            className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-full border border-[var(--border)] bg-transparent px-4 text-sm font-bold text-[var(--text-muted)] transition hover:border-[var(--text)]/40 hover:text-[var(--text)]"
          >
            {cancelLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export default MatureAgeGateModal;
