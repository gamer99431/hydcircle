import { NextResponse } from 'next/server';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { isSupabaseAdminConfigured } from '@/lib/supabase-admin';
import { bridgeExternalAuthToSupabase } from '@/lib/supabase-session-bridge';

const MAX_ID_TOKEN_LENGTH = 8192;
const JWT_THREE_SEGMENT_RE =
  /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

const FIREBASE_JWKS = createRemoteJWKSet(
  new URL(
    'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'
  )
);

function jsonNoStore(payload: Record<string, unknown>, status = 200) {
  return NextResponse.json(payload, {
    status,
    headers: {
      'Cache-Control': 'no-store, max-age=0',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export async function POST(request: Request) {
  let body: { idToken?: unknown };
  try {
    body = (await request.json()) as { idToken?: unknown };
  } catch {
    return jsonNoStore({ error: 'Invalid JSON request body.' }, 400);
  }

  const idToken = typeof body?.idToken === 'string' ? body.idToken.trim() : '';
  if (!idToken) {
    return jsonNoStore({ error: 'Missing verification token.' }, 400);
  }

  if (
    idToken.length >= MAX_ID_TOKEN_LENGTH ||
    !JWT_THREE_SEGMENT_RE.test(idToken)
  ) {
    return jsonNoStore(
      { error: 'Malformed or oversized verification token.' },
      400
    );
  }

  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() ?? '';
  if (!projectId || !isSupabaseAdminConfigured()) {
    return jsonNoStore(
      {
        error:
          'Phone verification is temporarily unavailable. Please sign in with email.',
      },
      503
    );
  }

  try {
    const { payload } = await jwtVerify(idToken, FIREBASE_JWKS, {
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
    });

    const sub = typeof payload.sub === 'string' ? payload.sub.trim() : '';
    const phone =
      typeof payload.phone_number === 'string'
        ? payload.phone_number.trim()
        : '';

    if (!sub || !phone.startsWith('+')) {
      return jsonNoStore(
        { error: 'Verified mobile number was not found on token.' },
        401
      );
    }

    const bridged = await bridgeExternalAuthToSupabase({
      provider: 'phone',
      externalId: sub,
      phone,
    });

    return jsonNoStore({
      tokenHash: bridged.tokenHash,
      email: bridged.email,
      needsOnboarding: bridged.needsOnboarding,
      phone,
    });
  } catch {
    return jsonNoStore(
      {
        error:
          'Invalid or expired phone verification token. Please request a fresh OTP.',
      },
      401
    );
  }
}
