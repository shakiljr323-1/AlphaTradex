import { MlmCommission, ReferralLinkRecord, UserProfile } from '../types/platform';

export const REFERRAL_CODE_MIN_LENGTH = 4;
export const REFERRAL_CODE_MAX_LENGTH = 12;
export const REFERRAL_CODE_REGEX = /^[A-Z0-9]{4,12}$/;
export const REFERRAL_CODE_TAKEN_ERROR =
  'This referral code is already taken. Please try another.';

function getRecordCreatedAtSeconds(value: unknown): number {
  if (!value || typeof value !== 'object') return 0;
  const v = value as { seconds?: number; toMillis?: () => number };
  if (typeof v.seconds === 'number' && Number.isFinite(v.seconds)) return v.seconds;
  if (typeof v.toMillis === 'function') {
    const ms = v.toMillis();
    return Number.isFinite(ms) ? Math.floor(ms / 1000) : 0;
  }
  return 0;
}

/**
 * Strictly scopes referral records to a single mentor/owner UID:
 * - Only rows where `referrerUid === ownerUid`
 * - Excludes self-referrals (`refereeUid === ownerUid`) and invalid levels outside 1–3
 * - Deduplicates by `refereeUid`, keeping the closest tier (lowest level), then highest invested volume
 * - Sorts by level ascending (L1 → L2 → L3), then newest join date first
 */
export function getScopedDownlineForUser(
  records: ReferralLinkRecord[],
  ownerUid?: string | null
): ReferralLinkRecord[] {
  const cleanOwnerUid = (ownerUid || '').trim();
  if (!cleanOwnerUid || !Array.isArray(records) || records.length === 0) {
    return [];
  }

  const byReferee = new Map<string, ReferralLinkRecord>();

  for (const r of records) {
    if (!r) continue;
    const referrerUid = typeof r.referrerUid === 'string' ? r.referrerUid.trim() : '';
    const refereeUid = typeof r.refereeUid === 'string' ? r.refereeUid.trim() : '';
    const level = Number(r.level);

    if (referrerUid !== cleanOwnerUid) continue;
    if (!refereeUid || refereeUid === cleanOwnerUid) continue;
    if (level !== 1 && level !== 2 && level !== 3) continue;

    const normalized: ReferralLinkRecord = { ...r, referrerUid, refereeUid, level };
    const existing = byReferee.get(refereeUid);
    if (!existing) {
      byReferee.set(refereeUid, normalized);
      continue;
    }

    const existingLevel = Number(existing.level);
    if (level < existingLevel) {
      byReferee.set(refereeUid, normalized);
    } else if (level === existingLevel) {
      const nextVol = Number(normalized.totalInvestedUsd || 0);
      const prevVol = Number(existing.totalInvestedUsd || 0);
      if (nextVol > prevVol) {
        byReferee.set(refereeUid, normalized);
      }
    }
  }

  return Array.from(byReferee.values()).sort((a, b) => {
    const levelDiff = Number(a.level) - Number(b.level);
    if (levelDiff !== 0) return levelDiff;
    return getRecordCreatedAtSeconds(b.createdAt) - getRecordCreatedAtSeconds(a.createdAt);
  });
}

/**
 * Strictly scopes MLM / Mentor commission entries to `beneficiaryUid === ownerUid`.
 */
export function getScopedCommissionsForUser(
  commissions: MlmCommission[],
  ownerUid?: string | null
): MlmCommission[] {
  const cleanOwnerUid = (ownerUid || '').trim();
  if (!cleanOwnerUid || !Array.isArray(commissions) || commissions.length === 0) {
    return [];
  }
  return commissions.filter((c) => {
    if (!c) return false;
    const beneficiaryUid = typeof c.beneficiaryUid === 'string' ? c.beneficiaryUid.trim() : '';
    return beneficiaryUid === cleanOwnerUid;
  });
}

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
