import { getSupabaseAdminClient } from './supabase-admin';
import { isProfileComplete } from './auth-providers';
import type { Profile } from './types';

export interface BridgeExternalAuthParams {
  provider: 'phone' | 'instagram';
  externalId: string;
  phone?: string;
  instagramUsername?: string;
  fullName?: string;
  avatarUrl?: string;
}

export interface BridgeExternalAuthResult {
  userId: string;
  email: string;
  tokenHash: string;
  needsOnboarding: boolean;
}

function buildSyntheticEmail(params: BridgeExternalAuthParams): string {
  if (params.provider === 'phone' && params.phone) {
    const digits = params.phone.replace(/\D/g, '');
    return `phone_${digits}@phone.hydcircle.local`;
  }
  const safeId = params.externalId.replace(/[^a-zA-Z0-9_-]/g, '');
  return `ig_${safeId}@instagram.hydcircle.local`;
}

export async function bridgeExternalAuthToSupabase(
  params: BridgeExternalAuthParams
): Promise<BridgeExternalAuthResult> {
  const admin = getSupabaseAdminClient();
  const syntheticEmail = buildSyntheticEmail(params);

  let existingProfile: Partial<Profile> | null = null;

  if (params.provider === 'phone' && params.phone) {
    const { data } = await admin
      .from('profiles')
      .select('id, email, username, interests, profile_completed')
      .eq('phone', params.phone)
      .maybeSingle();
    existingProfile = data as Partial<Profile> | null;
  } else if (params.provider === 'instagram') {
    const { data } = await admin
      .from('profiles')
      .select('id, email, username, interests, profile_completed')
      .eq('instagram_id', params.externalId)
      .maybeSingle();
    existingProfile = data as Partial<Profile> | null;
  }

  let targetEmail = syntheticEmail;

  if (existingProfile?.id) {
    const { data: userRes } = await admin.auth.admin.getUserById(
      existingProfile.id
    );
    if (userRes?.user?.email) {
      targetEmail = userRes.user.email;
    } else if (userRes?.user) {
      await admin.auth.admin.updateUserById(existingProfile.id, {
        email: syntheticEmail,
        email_confirm: true,
      });
    }
  } else {
    // Attempt creating the user; if already created from an earlier incomplete attempt, continue cleanly.
    const metadata: Record<string, unknown> = {
      auth_provider: params.provider,
      full_name: params.fullName ?? '',
      avatar_url: params.avatarUrl ?? null,
    };
    if (params.phone) metadata.phone = params.phone;
    if (params.provider === 'instagram') {
      metadata.instagram_id = params.externalId;
      if (params.instagramUsername) {
        metadata.instagram_username = params.instagramUsername;
      }
    }

    await admin.auth.admin.createUser({
      email: syntheticEmail,
      email_confirm: true,
      user_metadata: metadata,
    });
  }

  const { data: linkData, error: linkErr } =
    await admin.auth.admin.generateLink({
      type: 'magiclink',
      email: targetEmail,
    });

  const tokenHash = linkData?.properties?.hashed_token;
  const userId = linkData?.user?.id;

  if (linkErr || !tokenHash || !userId) {
    throw new Error(
      linkErr?.message || 'Unable to establish authenticated session.'
    );
  }

  if (!existingProfile) {
    const { data: profileRow } = await admin
      .from('profiles')
      .select('id, username, interests, profile_completed')
      .eq('id', userId)
      .maybeSingle();
    existingProfile = profileRow as Partial<Profile> | null;
  }

  return {
    userId,
    email: targetEmail,
    tokenHash,
    needsOnboarding: !isProfileComplete(existingProfile),
  };
}
