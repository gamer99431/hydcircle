'use client';

import { useState } from 'react';
import { Loader2, Info } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { getAuthProviderAvailability } from '@/lib/auth-providers';

interface SocialAuthButtonsProps {
  onError?: (message: string) => void;
}

export function SocialAuthButtons({ onError }: SocialAuthButtonsProps) {
  const availability = getAuthProviderAvailability();
  const [loadingProvider, setLoadingProvider] = useState<
    'google' | 'facebook' | 'instagram' | null
  >(null);
  const [setupHint, setSetupHint] = useState<string | null>(null);

  async function handleSupabaseOAuth(provider: 'google' | 'facebook') {
    setSetupHint(null);

    if (!availability[provider]) {
      const envKey =
        provider === 'google'
          ? 'NEXT_PUBLIC_GOOGLE_AUTH_ENABLED'
          : 'NEXT_PUBLIC_FACEBOOK_AUTH_ENABLED';
      setSetupHint(
        `${provider === 'google' ? 'Google' : 'Facebook'} sign-in is disabled via ${envKey}=false. Enable it in Supabase Authentication -> Providers and .env.local (see .env.example).`
      );
      return;
    }

    setLoadingProvider(provider);
    try {
      const redirectTo = `${window.location.origin}/auth/callback?provider=${provider}`;
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo },
      });
      if (error) {
        const msg =
          /provider is not enabled|unsupported provider/i.test(error.message)
            ? `${provider === 'google' ? 'Google' : 'Facebook'} OAuth is not enabled in your Supabase project yet. Enable it under Supabase Dashboard -> Authentication -> Providers.`
            : error.message;
        setSetupHint(msg);
        onError?.(msg);
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Could not start external sign-in.';
      setSetupHint(msg);
      onError?.(msg);
    } finally {
      setLoadingProvider(null);
    }
  }

  function handleInstagramSetupHint() {
    setSetupHint(
      'Instagram OAuth needs INSTAGRAM_CLIENT_ID, INSTAGRAM_CLIENT_SECRET, NEXT_PUBLIC_INSTAGRAM_AUTH_ENABLED=true, and SUPABASE_SERVICE_ROLE_KEY in .env.local (see .env.example).'
    );
  }

  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-1 gap-2">
        {/* Google OAuth */}
        <button
          type="button"
          disabled={loadingProvider !== null}
          onClick={() => void handleSupabaseOAuth('google')}
          className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--hc-border)] bg-[var(--hc-surface-2)] hover:border-[var(--hc-accent)] text-[var(--hc-text)] text-xs font-semibold flex items-center justify-between gap-2 transition disabled:opacity-60 cursor-pointer"
        >
          <span className="inline-flex items-center gap-2.5">
            {loadingProvider === 'google' ? (
              <Loader2 className="w-4 h-4 animate-spin text-[var(--hc-accent)]" />
            ) : (
              <GoogleGlyph />
            )}
            <span>Continue with Google</span>
          </span>
          {!availability.google && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-600 [html[data-mode=dark]_&]:text-amber-300 border border-amber-500/30">
              Setup needed
            </span>
          )}
        </button>

        {/* Facebook OAuth */}
        <button
          type="button"
          disabled={loadingProvider !== null}
          onClick={() => void handleSupabaseOAuth('facebook')}
          className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--hc-border)] bg-[var(--hc-surface-2)] hover:border-[var(--hc-accent)] text-[var(--hc-text)] text-xs font-semibold flex items-center justify-between gap-2 transition disabled:opacity-60 cursor-pointer"
        >
          <span className="inline-flex items-center gap-2.5">
            {loadingProvider === 'facebook' ? (
              <Loader2 className="w-4 h-4 animate-spin text-[var(--hc-accent)]" />
            ) : (
              <FacebookGlyph />
            )}
            <span>Continue with Facebook</span>
          </span>
          {!availability.facebook && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-600 [html[data-mode=dark]_&]:text-amber-300 border border-amber-500/30">
              Setup needed
            </span>
          )}
        </button>

        {/* Instagram OAuth */}
        {availability.instagram ? (
          <a
            href="/api/auth/instagram"
            className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--hc-border)] bg-[var(--hc-surface-2)] hover:border-[var(--hc-accent)] text-[var(--hc-text)] text-xs font-semibold flex items-center justify-between gap-2 transition"
          >
            <span className="inline-flex items-center gap-2.5">
              <InstagramGlyph />
              <span>Continue with Instagram</span>
            </span>
          </a>
        ) : (
          <button
            type="button"
            disabled={loadingProvider !== null}
            onClick={handleInstagramSetupHint}
            className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--hc-border)] bg-[var(--hc-surface-2)] hover:border-[var(--hc-accent)] text-[var(--hc-text)] text-xs font-semibold flex items-center justify-between gap-2 transition disabled:opacity-60 cursor-pointer"
          >
            <span className="inline-flex items-center gap-2.5">
              <InstagramGlyph />
              <span>Continue with Instagram</span>
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-600 [html[data-mode=dark]_&]:text-amber-300 border border-amber-500/30">
              Setup needed
            </span>
          </button>
        )}
      </div>

      {setupHint && (
        <div
          role="status"
          className="flex items-start gap-2 text-xs px-3 py-2.5 rounded-xl bg-amber-500/12 border border-amber-500/30 text-amber-700 [html[data-mode=dark]_&]:text-amber-300"
        >
          <Info className="w-4 h-4 shrink-0 mt-0.5" />
          <span className="leading-relaxed">{setupHint}</span>
        </div>
      )}
    </div>
  );
}

function GoogleGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.5 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12S6.8 21.5 12 21.5c6.9 0 9.1-4.8 9.1-7.3 0-.5-.1-.9-.1-1.3H12z"
      />
      <path
        fill="#4285F4"
        d="M21 12.9c0-.5-.1-.9-.1-1.3H12v3.9h5.5c-.3 1.4-1.2 2.5-2.4 3.2l3.1 2.4c1.8-1.7 2.8-4.2 2.8-8.2z"
      />
      <path
        fill="#FBBC05"
        d="M6 12c0-.8.2-1.6.5-2.3L3.4 7.3C2.8 8.7 2.5 10.3 2.5 12s.3 3.3.9 4.7l3.1-2.4C6.2 13.6 6 12.8 6 12z"
      />
      <path
        fill="#34A853"
        d="M12 21.5c2.6 0 4.8-.9 6.4-2.4l-3.1-2.4c-.9.6-2 1-3.3 1-2.6 0-4.8-1.7-5.5-4.1l-3.1 2.4c1.6 3.2 4.8 5.5 8.6 5.5z"
      />
    </svg>
  );
}

function FacebookGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#1877F2"
        d="M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073C0 18.1 4.388 23.094 10.125 24v-8.437H7.078v-3.49h3.047V9.41c0-3.025 1.792-4.697 4.533-4.697 1.312 0 2.686.236 2.686.236v2.971h-1.513c-1.491 0-1.956.93-1.956 1.886v2.267h3.328l-.532 3.49h-2.796V24C19.612 23.094 24 18.1 24 12.073z"
      />
    </svg>
  );
}

function InstagramGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <defs>
        <linearGradient id="hc-ig-grad" x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#F58529" />
          <stop offset="50%" stopColor="#DD2A7B" />
          <stop offset="100%" stopColor="#8134AF" />
        </linearGradient>
      </defs>
      <rect width="24" height="24" rx="6" fill="url(#hc-ig-grad)" />
      <circle
        cx="12"
        cy="12"
        r="4.2"
        fill="none"
        stroke="#fff"
        strokeWidth="2"
      />
      <circle cx="17.3" cy="6.7" r="1.2" fill="#fff" />
    </svg>
  );
}
