import { NextResponse } from 'next/server';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { isSupabaseAdminConfigured } from '@/lib/supabase-admin';
import { bridgeExternalAuthToSupabase } from '@/lib/supabase-session-bridge';

const FIREBASE_JWKS = createRemoteJWKSet(
  new URL(
    'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'
  )
);

export async function POST(request: Request) {
  let body: { idToken?: unknown } = {};
  try {
    body = (await request.json()) as { idToken?: unknown };
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON request body.' },
      { status: 400 }
    );
  }

  const idToken =
    typeof body.idToken === 'string' ? body.idToken.trim() : '';
  if (!idToken) {
    return NextResponse.json(
      { error: 'Missing required Firebase idToken.' },
      { status: 400 }
    );
  }

  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim();
  if (!projectId || !isSupabaseAdminConfigured()) {
    return NextResponse.json(
      {
        error:
          'Firebase Phone Auth server bridge is not configured yet. Set NEXT_PUBLIC_FIREBASE_PROJECT_ID and SUPABASE_SERVICE_ROLE_KEY.',
        code: 'firebase_phone_bridge_unconfigured',
      },
      { status: 503 }
    );
  }

  try {
    const { payload } = await jwtVerify(idToken, FIREBASE_JWKS, {
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
      algorithms: ['RS256'],
    });

    const firebaseUid = typeof payload.sub === 'string' ? payload.sub : '';
    const phoneNumber =
      typeof payload.phone_number === 'string' ? payload.phone_number : '';

    if (!firebaseUid || !phoneNumber.startsWith('+')) {
      return NextResponse.json(
        { error: 'Verified Firebase token does not contain a valid phone number.' },
        { status: 401 }
      );
    }

    const digits = phoneNumber.replace(/\D/g, '');
    const syntheticEmail = `phone.${digits}@phone.hydcircle.app`;

    const bridged = await bridgeExternalAuthToSupabase({
      provider: 'phone',
      externalId: firebaseUid,
      phone: phoneNumber,
      syntheticEmail,
    });

    return NextResponse.json({
      tokenHash: bridged.tokenHash,
      email: bridged.email,
      needsOnboarding: bridged.needsOnboarding,
      phone: phoneNumber,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Firebase token verification failed.';
    return NextResponse.json(
      { error: `Invalid or expired Firebase phone token: ${message}` },
      { status: 401 }
    );
  }
}
