'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2, ShieldAlert } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { isProfileComplete } from '@/lib/auth-providers';
import type { Profile } from '@/lib/types';

function AuthCallbackInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function completeAuth() {
      const oauthError =
        searchParams.get('error_description') || searchParams.get('error');
      if (oauthError) {
        if (active) setErrorMessage(oauthError);
        return;
      }

      const code = searchParams.get('code');
      const tokenHash = searchParams.get('token_hash');
      const type = searchParams.get('type');
      const providerParam = searchParams.get('provider') || '';
      const igUser = searchParams.get('ig_user') || '';

      if (tokenHash && type === 'magiclink') {
        const { error } = await supabase.auth.verifyOtp({
          token_hash: tokenHash,
          type: 'magiclink',
        });
        if (error) {
          if (active) setErrorMessage(error.message);
          return;
        }
      } else if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (error) {
          if (active) setErrorMessage(error.message);
          return;
        }
      }

      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!active) return;

      if (!user) {
        router.replace('/signup?auth_error=session_not_found');
        return;
      }

      const { data: profileData } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .maybeSingle();

      if (!active) return;

      const profile = (profileData as Profile | null) ?? null;

      if (isProfileComplete(profile)) {
        router.replace('/');
        router.refresh();
        return;
      }

      const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
      const appMeta = (user.app_metadata ?? {}) as Record<string, unknown>;
      const detectedProvider =
        providerParam ||
        (typeof meta.auth_provider === 'string' ? meta.auth_provider : '') ||
        (typeof appMeta.provider === 'string' ? appMeta.provider : '') ||
        'email';

      const onboardingParams = new URLSearchParams({
        onboarding: '1',
        provider: detectedProvider,
      });
      if (igUser) onboardingParams.set('ig_user', igUser);

      router.replace(`/signup?${onboardingParams.toString()}`);
    }

    void completeAuth();

    return () => {
      active = false;
    };
  }, [router, searchParams]);

  if (errorMessage) {
    return (
      <main className="min-h-screen bg-[var(--hc-bg)] text-[var(--hc-text)] flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-3xl p-7 text-center space-y-4 shadow-sm">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-rose-500/12 border border-rose-500/30 text-rose-500 flex items-center justify-center">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-extrabold">Sign-In Could Not Finish</h1>
            <p className="text-xs text-[var(--hc-muted)] leading-relaxed">
              {errorMessage}
            </p>
          </div>
          <Link
            href="/signup"
            className="inline-flex items-center justify-center w-full min-h-[40px] py-2.5 px-4 rounded-xl bg-[var(--hc-accent)] text-white text-xs font-semibold hover:opacity-90 transition"
          >
            Back to Sign In
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[var(--hc-bg)] text-[var(--hc-text)] flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-[var(--hc-surface)] border border-[var(--hc-border)] rounded-3xl p-7 text-center space-y-3 shadow-sm">
        <Loader2 className="w-7 h-7 mx-auto text-[var(--hc-accent)] animate-spin" />
        <h1 className="text-sm font-bold">Signing you into HydCircle...</h1>
        <p className="text-xs text-[var(--hc-muted)]">
          Completing secure authentication and checking your profile.
        </p>
      </div>
    </main>
  );
}

export default function AuthCallbackPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[var(--hc-bg)] text-[var(--hc-text)] flex items-center justify-center p-4 text-xs text-[var(--hc-muted)]">
          Completing sign-in...
        </main>
      }
    >
      <AuthCallbackInner />
    </Suspense>
  );
}
