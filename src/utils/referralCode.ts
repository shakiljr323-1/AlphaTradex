import { UserProfile } from '../types/platform';

export const REFERRAL_CODE_MIN_LENGTH = 4;
export const REFERRAL_CODE_MAX_LENGTH = 12;
export const REFERRAL_CODE_REGEX = /^[A-Z0-9]{4,12}$/;
export const REFERRAL_CODE_TAKEN_ERROR =
  'This referral code is already taken. Please try another.';

export function sanitizeReferralCodeInput(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, REFERRAL_CODE_MAX_LENGTH);
}

export function validateCustomReferralCode(raw: string): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const trimmed = raw.trim().toUpperCase();
  if (!trimmed) {
    return {
      valid: false,
      normalized: '',
      error: 'Please enter a referral code (4–12 letters or numbers).',
    };
  }
  if (/[^A-Z0-9]/.test(trimmed)) {
    return {
      valid: false,
      normalized: sanitizeReferralCodeInput(trimmed),
      error: 'Only uppercase letters (A–Z) and numbers (0–9) are allowed. No spaces or symbols.',
    };
  }
  if (trimmed.length < REFERRAL_CODE_MIN_LENGTH || trimmed.length > REFERRAL_CODE_MAX_LENGTH) {
    return {
      valid: false,
      normalized: trimmed.slice(0, REFERRAL_CODE_MAX_LENGTH),
      error: `Referral code must be ${REFERRAL_CODE_MIN_LENGTH}–${REFERRAL_CODE_MAX_LENGTH} characters long.`,
    };
  }
  return { valid: true, normalized: trimmed };
}

export function getEffectiveReferralCode(
  userProfile?: Pick<UserProfile, 'referralCode' | 'handle'> | null
): string {
  const custom = (userProfile?.referralCode || '').trim().toUpperCase();
  if (custom) return custom;
  return (userProfile?.handle || '').trim().toUpperCase();
}

export function buildReferralLink(code: string): string {
  const cleanCode = code.trim().toUpperCase();
  const configuredOrigin =
    typeof import.meta !== 'undefined' &&
    typeof import.meta.env?.VITE_APP_URL === 'string' &&
    import.meta.env.VITE_APP_URL.trim().startsWith('http')
      ? import.meta.env.VITE_APP_URL.trim().replace(/\/+$/, '')
      : 'https://alphatrdx.com';
  return `${configuredOrigin}/?ref=${encodeURIComponent(cleanCode)}`;
}
