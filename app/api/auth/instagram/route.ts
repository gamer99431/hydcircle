import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { INSTAGRAM_CSRF_COOKIE } from '@/lib/supabase-session-bridge';

export async function GET(request: NextRequest) {
  const origin =
    process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, '') ||
    request.nextUrl.origin;

  const clientId = process.env.INSTAGRAM_CLIENT_ID?.trim();
  const clientSecret = process.env.INSTAGRAM_CLIENT_SECRET?.trim();

  if (!clientId || !clientSecret) {
    return NextResponse.redirect(
      new URL('/signup?auth_error=instagram_not_configured', origin)
    );
  }

  const redirectUri =
    process.env.INSTAGRAM_REDIRECT_URI?.trim() ||
    `${origin}/api/auth/instagram/callback`;

  const state = crypto.randomBytes(24).toString('hex');

  const authorizeUrl = new URL('https://www.instagram.com/oauth/authorize');
  authorizeUrl.searchParams.set('client_id', clientId);
  authorizeUrl.searchParams.set('redirect_uri', redirectUri);
  authorizeUrl.searchParams.set('response_type', 'code');
  authorizeUrl.searchParams.set('scope', 'instagram_business_basic');
  authorizeUrl.searchParams.set('state', state);

  const response = NextResponse.redirect(authorizeUrl);
  response.cookies.set({
    name: INSTAGRAM_CSRF_COOKIE,
    value: state,
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 600,
  });

  return response;
}
