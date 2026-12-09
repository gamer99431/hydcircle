import { isFirebasePhoneConfigured } from './firebase';
import type { Profile } from './types';

export interface CountryCodeOption {
  code: string;
  label: string;
  flag: string;
}

export const COUNTRY_CODES: readonly CountryCodeOption[] = [
  { code: '+91', label: 'India (+91)', flag: '🇮🇳' },
  { code: '+1', label: 'US / Canada (+1)', flag: '🇺🇸' },
  { code: '+44', label: 'UK (+44)', flag: '🇬🇧' },
  { code: '+971', label: 'UAE (+971)', flag: '🇦🇪' },
  { code: '+61', label: 'Australia (+61)', flag: '🇦🇺' },
  { code: '+65', label: 'Singapore (+65)', flag: '🇸🇬' },
  { code: '+49', label: 'Germany (+49)', flag: '🇩🇪' },
] as const;

export interface AuthProviderAvailability {
  phone: boolean;
  google: boolean;
  facebook: boolean;
  instagram: boolean;
}

export function getAuthProviderAvailability(): AuthProviderAvailability {
  const googleEnv = process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED;
  const facebookEnv = process.env.NEXT_PUBLIC_FACEBOOK_AUTH_ENABLED;
  const instagramEnv = process.env.NEXT_PUBLIC_INSTAGRAM_AUTH_ENABLED;

  return {
    phone: isFirebasePhoneConfigured(),
    google: googleEnv !== 'false',
    facebook: facebookEnv !== 'false',
    instagram: instagramEnv === 'true',
  };
}

export type PhoneNormalizationResult =
  | { ok: true; e164: string }
  | { ok: false; error: string };

/**
 * Normalizes a country code (default `+91`) and user-entered mobile number into strict E.164 format.
 * Example: `normalizePhoneNumber('+91', '98765 43210')` -> `{ ok: true, e164: '+919876543210' }`.
 */
export function normalizePhoneNumber(
  countryCode = '+91',
  rawPhone = ''
): PhoneNormalizationResult {
  const trimmedInput = rawPhone.trim();
  if (!trimmedInput) {
    return { ok: false, error: 'Please enter your mobile number.' };
  }

  // Reject letters or unexpected symbols
  if (/[^0-9+\s\-().]/.test(trimmedInput)) {
    return {
      ok: false,
      error: 'Mobile number can only contain digits, spaces, or hyphens.',
    };
  }

  // If user pasted a full E.164 number starting with '+'
  if (trimmedInput.startsWith('+')) {
    const digitsOnly = trimmedInput.slice(1).replace(/\D/g, '');
    if (digitsOnly.length < 8 || digitsOnly.length > 15) {
      return {
        ok: false,
        error: 'Enter a valid international phone number (8–15 digits).',
      };
    }
    return { ok: true, e164: `+${digitsOnly}` };
  }

  const cleanCodeDigits = (countryCode || '+91').replace(/\D/g, '') || '91';
  let localDigits = trimmedInput.replace(/\D/g, '');

  // Strip a single trunk leading zero (e.g., 09876543210 -> 9876543210)
  if (localDigits.startsWith('0') && localDigits.length > 7) {
    localDigits = localDigits.replace(/^0+/, '');
  }

  if (cleanCodeDigits === '91' && localDigits.length !== 10) {
    return {
      ok: false,
      error: 'Indian (+91) mobile numbers must be exactly 10 digits.',
    };
  }

  const combined = `${cleanCodeDigits}${localDigits}`;
  if (localDigits.length < 6 || combined.length < 8 || combined.length > 15) {
    return {
      ok: false,
      error: 'Enter a valid mobile number (8–15 digits including country code).',
    };
  }

  return { ok: true, e164: `+${combined}` };
}

/**
 * Checks whether a user's HydCircle profile has completed all required onboarding fields:
 * public `@username` (>= 3 chars), private `full_name`, `dob`, `gender`, and at least 1 interest.
 */
export function isProfileComplete(
  profile: Partial<Profile> | null | undefined
): boolean {
  if (!profile) return false;

  const username = (profile.username ?? '').trim();
  const fullName = (profile.full_name ?? '').trim();
  const dob = (profile.dob ?? '').trim();
  const gender = (profile.gender ?? '').trim();
  const interests = Array.isArray(profile.interests) ? profile.interests : [];

  return (
    username.length >= 3 &&
    fullName.length > 0 &&
    dob.length > 0 &&
    gender.length > 0 &&
    interests.length > 0
  );
}
