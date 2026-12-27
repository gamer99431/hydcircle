import type { Profile } from './types';
import { isFirebasePhoneConfigured } from './firebase';

export interface CountryCodeOption {
  code: string;
  country: string;
  flag: string;
}

export const COUNTRY_CODES: CountryCodeOption[] = [
  { code: '+91', country: 'India', flag: '🇮🇳' },
  { code: '+1', country: 'US / Canada', flag: '🇺🇸' },
  { code: '+44', country: 'UK', flag: '🇬🇧' },
  { code: '+971', country: 'UAE', flag: '🇦🇪' },
  { code: '+65', country: 'Singapore', flag: '🇸🇬' },
  { code: '+61', country: 'Australia', flag: '🇦🇺' },
];

export function sanitizeUsername(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24);
}

export function validateUsername(
  raw: string
): { ok: true; username: string } | { ok: false; error: string } {
  const username = sanitizeUsername(raw);
  if (username.length < 3) {
    return {
      ok: false,
      error: 'Username must be at least 3 characters (letters, numbers, or _).',
    };
  }
  if (!/^[a-z0-9_]{3,24}$/.test(username)) {
    return {
      ok: false,
      error: 'Username can only use lowercase letters, numbers, and underscores.',
    };
  }
  return { ok: true, username };
}

export function normalizePhoneNumber(
  countryCode: string,
  localInput: string
): { ok: true; e164: string } | { ok: false; error: string } {
  const trimmed = localInput.trim();
  if (!trimmed) {
    return { ok: false, error: 'Enter your mobile number to receive an OTP.' };
  }

  const cleanPrefix = countryCode.startsWith('+')
    ? countryCode
    : `+${countryCode.replace(/\D/g, '')}`;
  const prefixDigits = cleanPrefix.slice(1);

  let digits = trimmed.replace(/\D/g, '');

  // If user pasted full international number like +919876543210 while +91 is selected
  if (trimmed.startsWith('+')) {
    const fullE164 = `+${digits}`;
    if (!/^\+[1-9]\d{7,14}$/.test(fullE164)) {
      return {
        ok: false,
        error: 'Enter a valid mobile number with country code.',
      };
    }
    if (fullE164.startsWith('+91') && fullE164.length !== 13) {
      return {
        ok: false,
        error: 'Enter a valid 10-digit Indian mobile number.',
      };
    }
    return { ok: true, e164: fullE164 };
  }

  // Strip leading 0 trunk prefix for local numbers
  if (digits.startsWith('0')) {
    digits = digits.replace(/^0+/, '');
  }

  if (cleanPrefix === '+91') {
    if (digits.length === 12 && digits.startsWith('91')) {
      digits = digits.slice(2);
    }
    if (!/^[6-9]\d{9}$/.test(digits)) {
      return {
        ok: false,
        error: 'Enter a valid 10-digit Indian mobile number.',
      };
    }
    return { ok: true, e164: `+91${digits}` };
  }

  if (digits.length > 10 && digits.startsWith(prefixDigits)) {
    digits = digits.slice(prefixDigits.length);
  }

  const e164 = `${cleanPrefix}${digits}`;
  if (!/^\+[1-9]\d{7,14}$/.test(e164)) {
    return {
      ok: false,
      error: 'Enter a valid mobile number.',
    };
  }

  return { ok: true, e164 };
}

export function isProfileComplete(
  profile: Partial<Profile> | null | undefined
): boolean {
  if (!profile) return false;
  if (!profile.profile_completed) return false;
  if (!profile.username || profile.username.trim().length < 3) return false;
  if (!Array.isArray(profile.interests) || profile.interests.length < 1) {
    return false;
  }
  return true;
}

export function sanitizeInternalRedirect(
  next: string | null | undefined,
  fallback = '/'
): string {
  if (typeof next !== 'string') return fallback;
  const trimmed = next.trim();
  if (!trimmed) return fallback;

  // Must begin with a single leading slash, never `//`, `/\`, control chars, or backslashes
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.includes('\\') ||
    /[\u0000-\u001F\u007F]/.test(trimmed)
  ) {
    return fallback;
  }

  try {
    const parsed = new URL(trimmed, 'https://hydcircle.local');
    if (parsed.origin !== 'https://hydcircle.local') {
      return fallback;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

export interface AuthProviderAvailability {
  google: boolean;
  facebook: boolean;
  instagram: boolean;
  phone: boolean;
  anySocialEnabled: boolean;
  isDevelopment: boolean;
}

export function getAuthProviderAvailability(): AuthProviderAvailability {
  const google = process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED === 'true';
  const facebook = process.env.NEXT_PUBLIC_FACEBOOK_AUTH_ENABLED === 'true';
  const instagram = process.env.NEXT_PUBLIC_INSTAGRAM_ENABLED === 'true';
  const phone = isFirebasePhoneConfigured();
  const isDevelopment = process.env.NODE_ENV === 'development';

  return {
    google,
    facebook,
    instagram,
    phone,
    anySocialEnabled: google || facebook || instagram,
    isDevelopment,
  };
}
