import { NextResponse, type NextRequest } from 'next/server';
import { isSupabaseAdminConfigured } from '@/lib/supabase-admin';

const IG_STATE_COOKIE = 'hc_ig_oauth_state';

export async function GET(request: NextRequest) {
  const enabled = process.env.NEXT_PUBLIC_INSTAGRAM_ENABLED === 'true';
  const clientId = process.env.INSTAGRAM_CLIENT_ID?.trim() ?? '';
  const clientSecret = process.env.INSTAGRAM_CLIENT_SECRET?.trim() ?? '';

  if (!enabled || !clientId || !clientSecret || !isSupabaseAdminConfigured()) {
    const fallbackUrl = new URL('/signup', request.url);
    fallbackUrl.searchParams.set(
      'error',
      'Instagram sign-in is not available right now. Please sign in with email.'
    );
    const res = NextResponse.redirect(fallbackUrl);
    res.headers.set('Cache-Control', 'no-store, max-age=0');
    return res;
  }

  const state = crypto.randomUUID();
  const redirectUri =
    process.env.INSTAGRAM_REDIRECT_URI?.trim() ||
    new URL('/api/auth/instagram/callback', request.url).toString();

  const authorizeUrl = new URL('https://www.instagram.com/oauth/authorize');
  authorizeUrl.searchParams.set('client_id', clientId);
  authorizeUrl.searchParams.set('redirect_uri', redirectUri);
  authorizeUrl.searchParams.set('response_type', 'code');
  authorizeUrl.searchParams.set('scope', 'instagram_business_basic');
  authorizeUrl.searchParams.set('state', state);

  const response = NextResponse.redirect(authorizeUrl);
  response.headers.set('Cache-Control', 'no-store, max-age=0');
  response.cookies.set(IG_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 600,
    path: '/',
  });

  return response;
}
