'use client';

import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { getAuthProviderAvailability } from '@/lib/auth-providers';

interface SocialAuthButtonsProps {
  onError?: (message: string) => void;
}

export default function SocialAuthButtons({ onError }: SocialAuthButtonsProps) {
  const [loadingProvider, setLoadingProvider] = useState<
    'google' | 'facebook' | null
  >(null);

  const availability = getAuthProviderAvailability();

  // In production, completely hide unconfigured social OAuth providers so
  // visitors never hit 400 errors or see internal configuration badges.
  if (!availability.anySocialEnabled) {
    if (availability.isDevelopment) {
      return (
        <p className="mt-4 rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-2)]/60 px-3 py-2 text-center text-xs text-[var(--text-muted)]">
          Dev mode: Social OAuth buttons render automatically once enabled.
        </p>
      );
    }
    return null;
  }

  async function handleSupabaseOAuth(provider: 'google' | 'facebook') {
    onError?.('');
    setLoadingProvider(provider);
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    if (error) {
      setLoadingProvider(null);
      onError?.(error.message);
    }
  }

  return (
    <div className="mt-5">
      <div className="relative flex items-center py-1">
        <div className="flex-grow border-t border-[var(--border)]" />
        <span className="mx-3 shrink-0 text-xs font-medium text-[var(--text-muted)]">
          or continue with
        </span>
        <div className="flex-grow border-t border-[var(--border)]" />
      </div>

      <div className="mt-3 grid grid-cols-1 gap-2.5">
        {availability.google && (
          <button
            type="button"
            disabled={loadingProvider !== null}
            onClick={() => void handleSupabaseOAuth('google')}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-4 py-2.5 text-sm font-semibold text-[var(--text)] transition hover:border-[var(--accent)] disabled:opacity-60 cursor-pointer"
          >
            {loadingProvider === 'google' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-4 w-4 shrink-0"
              >
                <path
                  fill="#EA4335"
                  d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.8-5.5 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.2.8 3.9 1.5l2.7-2.6C16.9 3.2 14.7 2.2 12 2.2 6.6 2.2 2.2 6.6 2.2 12S6.6 21.8 12 21.8c5.7 0 9.4-4 9.4-9.6 0-.6-.1-1.1-.2-1.6H12z"
                />
              </svg>
            )}
            <span>Continue with Google</span>
          </button>
        )}

        {availability.facebook && (
          <button
            type="button"
            disabled={loadingProvider !== null}
            onClick={() => void handleSupabaseOAuth('facebook')}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-4 py-2.5 text-sm font-semibold text-[var(--text)] transition hover:border-[var(--accent)] disabled:opacity-60 cursor-pointer"
          >
            {loadingProvider === 'facebook' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <span
                aria-hidden="true"
                className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#1877F2] text-[11px] font-bold text-white"
              >
                f
              </span>
            )}
            <span>Continue with Facebook</span>
          </button>
        )}

        {availability.instagram && (
          <a
            href="/api/auth/instagram"
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-4 py-2.5 text-sm font-semibold text-[var(--text)] transition hover:border-[var(--accent)]"
          >
            <span
              aria-hidden="true"
              className="inline-flex h-4 w-4 items-center justify-center rounded bg-gradient-to-tr from-amber-500 via-pink-500 to-purple-600 text-[10px] font-bold text-white"
            >
              IG
            </span>
            <span>Continue with Instagram</span>
          </a>
        )}
      </div>
    </div>
  );
}
