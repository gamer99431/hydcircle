import { NextRequest, NextResponse } from 'next/server';
import { isSupabaseAdminConfigured } from '@/lib/supabase-admin';
import {
  bridgeExternalAuthToSupabase,
  INSTAGRAM_CSRF_COOKIE,
} from '@/lib/supabase-session-bridge';

function redirectWithClearedCookie(url: URL) {
  const res = NextResponse.redirect(url);
  res.cookies.set({
    name: INSTAGRAM_CSRF_COOKIE,
    value: '',
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
  return res;
}

export async function GET(request: NextRequest) {
  const origin =
    process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, '') ||
    request.nextUrl.origin;

  const { searchParams } = request.nextUrl;
  const oauthError = searchParams.get('error');
  const code = searchParams.get('code')?.trim() || '';
  const state = searchParams.get('state')?.trim() || '';
  const expectedState = request.cookies.get(INSTAGRAM_CSRF_COOKIE)?.value || '';

  if (oauthError) {
    return redirectWithClearedCookie(
      new URL('/signup?auth_error=instagram_cancelled', origin)
    );
  }

  // Strict CSRF state verification
  if (!state || !expectedState || state !== expectedState) {
    return redirectWithClearedCookie(
      new URL('/signup?auth_error=instagram_csrf_invalid', origin)
    );
  }

  const clientId = process.env.INSTAGRAM_CLIENT_ID?.trim();
  const clientSecret = process.env.INSTAGRAM_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret || !isSupabaseAdminConfigured()) {
    return redirectWithClearedCookie(
      new URL('/signup?auth_error=instagram_not_configured', origin)
    );
  }

  if (!code) {
    return redirectWithClearedCookie(
      new URL('/signup?auth_error=instagram_missing_code', origin)
    );
  }

  const redirectUri =
    process.env.INSTAGRAM_REDIRECT_URI?.trim() ||
    `${origin}/api/auth/instagram/callback`;

  try {
    // 1. Exchange authorization code for an Instagram access token
    const tokenBody = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: 'authorization_code',
      redirect_uri: redirectUri,
      code,
    });

    const tokenRes = await fetch('https://api.instagram.com/oauth/access_token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: tokenBody.toString(),
    });

    if (!tokenRes.ok) {
      return redirectWithClearedCookie(
        new URL('/signup?auth_error=instagram_token_exchange_failed', origin)
      );
    }

    const tokenJson = (await tokenRes.json()) as {
      access_token?: string;
      user_id?: string | number;
    };

    const accessToken = tokenJson.access_token;
    if (!accessToken) {
      return redirectWithClearedCookie(
        new URL('/signup?auth_error=instagram_token_missing', origin)
      );
    }

    // 2. Fetch Instagram user id and @username
    const profileUrl = new URL('https://graph.instagram.com/me');
    profileUrl.searchParams.set('fields', 'id,username');
    profileUrl.searchParams.set('access_token', accessToken);

    const profileRes = await fetch(profileUrl);
    if (!profileRes.ok) {
      return redirectWithClearedCookie(
        new URL('/signup?auth_error=instagram_profile_failed', origin)
      );
    }

    const igUser = (await profileRes.json()) as {
      id?: string;
      username?: string;
    };

    const igId = String(igUser.id ?? tokenJson.user_id ?? '').trim();
    if (!igId) {
      return redirectWithClearedCookie(
        new URL('/signup?auth_error=instagram_profile_incomplete', origin)
      );
    }

    // 3. Bridge into Supabase Auth and redirect to unified /auth/callback
    const bridged = await bridgeExternalAuthToSupabase({
      provider: 'instagram',
      externalId: igId,
      syntheticEmail: `ig.${igId}@instagram.hydcircle.app`,
      instagramUsername: igUser.username,
    });

    const callbackUrl = new URL('/auth/callback', origin);
    callbackUrl.searchParams.set('token_hash', bridged.tokenHash);
    callbackUrl.searchParams.set('type', 'magiclink');
    callbackUrl.searchParams.set('provider', 'instagram');
    if (igUser.username) {
      callbackUrl.searchParams.set('ig_user', igUser.username);
    }

    return redirectWithClearedCookie(callbackUrl);
  } catch {
    return redirectWithClearedCookie(
      new URL('/signup?auth_error=instagram_bridge_failed', origin)
    );
  }
}
