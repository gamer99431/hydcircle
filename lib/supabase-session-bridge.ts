import { getSupabaseAdminClient } from './supabase-admin';
import { isProfileComplete } from './auth-providers';
import type { Profile } from './types';

export const INSTAGRAM_CSRF_COOKIE = 'hc_ig_oauth_state';

export interface BridgeExternalAuthParams {
  provider: 'phone' | 'instagram';
  externalId: string;
  syntheticEmail: string;
  phone?: string;
  instagramUsername?: string;
}

export interface BridgeExternalAuthResult {
  tokenHash: string;
  email: string;
  userId: string;
  needsOnboarding: boolean;
}

/**
 * Server-only helper that maps a verified external identity (Firebase Phone OTP or Instagram OAuth)
 * into a confirmed Supabase Auth user and returns a one-time magic-link `tokenHash` so the client
 * can establish a genuine Supabase session (compatible with all HydCircle RLS policies).
 */
export async function bridgeExternalAuthToSupabase(
  params: BridgeExternalAuthParams
): Promise<BridgeExternalAuthResult> {
  const admin = getSupabaseAdminClient();
  if (!admin) {
    throw new Error(
      'Supabase Admin client is not configured (missing SUPABASE_SERVICE_ROLE_KEY).'
    );
  }

  const { provider, externalId, syntheticEmail, phone, instagramUsername } =
    params;

  let targetEmail = syntheticEmail.toLowerCase();
  let existingProfile: Partial<Profile> | null = null;

  // 1. Check whether an existing HydCircle profile already owns this verified phone or Instagram ID
  if (provider === 'instagram') {
    const { data } = await admin
      .from('profiles')
      .select('*')
      .eq('instagram_id', externalId)
      .maybeSingle();
    if (data) existingProfile = data as Profile;
  } else if (provider === 'phone' && phone) {
    const { data } = await admin
      .from('profiles')
      .select('*')
      .eq('phone', phone)
      .maybeSingle();
    if (data) existingProfile = data as Profile;
  }

  if (existingProfile?.id) {
    const { data: userLookup } = await admin.auth.admin.getUserById(
      existingProfile.id
    );
    if (userLookup?.user?.email) {
      targetEmail = userLookup.user.email.toLowerCase();
    }
  } else {
    // 2. Provision a confirmed Supabase Auth user if one does not already exist for targetEmail
    const { error: createError } = await admin.auth.admin.createUser({
      email: targetEmail,
      email_confirm: true,
      phone: phone || undefined,
      phone_confirm: Boolean(phone),
      user_metadata: {
        auth_provider: provider,
        external_id: externalId,
        phone: phone ?? null,
        instagram_id: provider === 'instagram' ? externalId : null,
        instagram_username: instagramUsername ?? null,
      },
    });

    // Ignore "already registered" errors so returning users who haven't finished onboarding still bridge cleanly
    if (
      createError &&
      !/already|registered|exists|duplicate/i.test(createError.message)
    ) {
      throw new Error(`Could not provision auth user: ${createError.message}`);
    }
  }

  // 3. Generate a one-time magiclink token_hash to mint a genuine Supabase Auth session on the client
  const { data: linkData, error: linkError } =
    await admin.auth.admin.generateLink({
      type: 'magiclink',
      email: targetEmail,
    });

  const tokenHash = linkData?.properties?.hashed_token;
  const userId = linkData?.user?.id ?? existingProfile?.id;

  if (linkError || !tokenHash || !userId) {
    throw new Error(
      `Could not issue Supabase session link: ${linkError?.message ?? 'missing token_hash'}`
    );
  }

  // 4. Determine whether this user still needs HydCircle profile onboarding
  if (!existingProfile) {
    const { data: profileRow } = await admin
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();
    if (profileRow) existingProfile = profileRow as Profile;
  }

  const needsOnboarding = !isProfileComplete(existingProfile);

  return {
    tokenHash,
    email: targetEmail,
    userId,
    needsOnboarding,
  };
}
