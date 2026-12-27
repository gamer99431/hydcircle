import { NextResponse, type NextRequest } from 'next/server';
import { isSupabaseAdminConfigured } from '@/lib/supabase-admin';
import { bridgeExternalAuthToSupabase } from '@/lib/supabase-session-bridge';

const IG_STATE_COOKIE = 'hc_ig_oauth_state';

function redirectWithError(request: NextRequest, message: string) {
  const url = new URL('/signup', request.url);
  url.searchParams.set('error', message);
  const res = NextResponse.redirect(url);
  res.headers.set('Cache-Control', 'no-store, max-age=0');
  res.cookies.delete(IG_STATE_COOKIE);
  return res;
}

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const oauthError = searchParams.get('error');
  if (oauthError) {
    return redirectWithError(
      request,
      'Instagram sign-in was cancelled or denied.'
    );
  }

  const code = searchParams.get('code')?.trim() ?? '';
  const state = searchParams.get('state')?.trim() ?? '';
  const cookieState = request.cookies.get(IG_STATE_COOKIE)?.value ?? '';

  if (!code || !state || !cookieState || state !== cookieState) {
    return redirectWithError(
      request,
      'Instagram sign-in session expired. Please try again.'
    );
  }

  const clientId = process.env.INSTAGRAM_CLIENT_ID?.trim() ?? '';
  const clientSecret = process.env.INSTAGRAM_CLIENT_SECRET?.trim() ?? '';
  if (!clientId || !clientSecret || !isSupabaseAdminConfigured()) {
    return redirectWithError(
      request,
      'Instagram sign-in is temporarily unavailable.'
    );
  }

  const redirectUri =
    process.env.INSTAGRAM_REDIRECT_URI?.trim() ||
    new URL('/api/auth/instagram/callback', request.url).toString();

  try {
    const form = new URLSearchParams();
    form.set('client_id', clientId);
    form.set('client_secret', clientSecret);
    form.set('grant_type', 'authorization_code');
    form.set('redirect_uri', redirectUri);
    form.set('code', code);

    const tokenRes = await fetch(
      'https://api.instagram.com/oauth/access_token',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString(),
      }
    );

    if (!tokenRes.ok) {
      return redirectWithError(
        request,
        'Could not verify Instagram authorization code.'
      );
    }

    const tokenData = (await tokenRes.json()) as {
      access_token?: string;
      user_id?: string | number;
    };

    const accessToken = tokenData.access_token;
    if (!accessToken) {
      return redirectWithError(
        request,
        'Instagram did not return an access token.'
      );
    }

    const profileUrl = new URL('https://graph.instagram.com/me');
    profileUrl.searchParams.set('fields', 'id,username,name');
    profileUrl.searchParams.set('access_token', accessToken);

    const profileRes = await fetch(profileUrl.toString());
    if (!profileRes.ok) {
      return redirectWithError(
        request,
        'Could not fetch your Instagram account details.'
      );
    }

    const igUser = (await profileRes.json()) as {
      id?: string;
      username?: string;
      name?: string;
    };

    const externalId = String(igUser.id ?? tokenData.user_id ?? '').trim();
    if (!externalId) {
      return redirectWithError(
        request,
        'Instagram account identifier was missing.'
      );
    }

    const bridged = await bridgeExternalAuthToSupabase({
      provider: 'instagram',
      externalId,
      instagramUsername: igUser.username,
      fullName: igUser.name,
    });

    const callbackUrl = new URL('/auth/callback', request.url);
    callbackUrl.searchParams.set('token_hash', bridged.tokenHash);
    callbackUrl.searchParams.set('type', 'magiclink');
    callbackUrl.searchParams.set('provider', 'instagram');
    if (igUser.username) {
      callbackUrl.searchParams.set('ig_username', igUser.username);
    }

    const res = NextResponse.redirect(callbackUrl);
    res.headers.set('Cache-Control', 'no-store, max-age=0');
    res.cookies.delete(IG_STATE_COOKIE);
    return res;
  } catch {
    return redirectWithError(
      request,
      'Something went wrong completing Instagram sign-in.'
    );
  }
}
