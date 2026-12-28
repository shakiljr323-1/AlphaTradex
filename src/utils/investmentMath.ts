import { BoosterNode, BoosterTierConfig, Investment, InvestmentPackage } from '../types/platform';

export const DEFAULT_MIN_CLAIM_DAYS_BY_PACKAGE_ID: Record<string, number> = {
  starter: 0,
  growth: 0,
  pro: 0,
  elite: 0,
  'spark-core': 0,
  spark_core: 0,
  'pulse-node': 0,
  pulse_node: 0,
  'vector-array': 0,
  vector_array: 0,
  'sovereign-cluster': 0,
  sovereign_cluster: 0,
  mentor_gifted: 0,
};

export const FALLBACK_MIN_CLAIM_DAYS = 0;
export const WEEKLY_CLAIM_DAY_UTC = 5; // Friday (0=Sun ... 5=Fri ... 6=Sat)
export const MIN_CAPITAL_WITHDRAWAL_DAYS = 30; // Minimum 1 month (30 calendar days)

export interface WeeklyFridayWindow {
  isFriday: boolean;
  daysUntilFriday: number;
  nextFridayMs: number;
  nextFridayLabel: string;
}

export function getWeeklyFridayWindow(nowMs: number = Date.now()): WeeklyFridayWindow {
  const now = new Date(nowMs);
  const utcDay = now.getUTCDay();
  const isFriday = utcDay === WEEKLY_CLAIM_DAY_UTC;
  if (isFriday) {
    return {
      isFriday: true,
      daysUntilFriday: 0,
      nextFridayMs: nowMs,
      nextFridayLabel: 'Today (Friday UTC)',
    };
  }
  const daysUntilFriday = (WEEKLY_CLAIM_DAY_UTC - utcDay + 7) % 7;
  const nextFriday = new Date(nowMs);
  nextFriday.setUTCHours(0, 0, 0, 0);
  nextFriday.setUTCDate(nextFriday.getUTCDate() + daysUntilFriday);
  const nextFridayLabel = nextFriday.toLocaleDateString('en-US', {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
  return {
    isFriday: false,
    daysUntilFriday,
    nextFridayMs: nextFriday.getTime(),
    nextFridayLabel,
  };
}

export interface InvestmentScheduleMetrics {
  completedProfitDays: number;
  remainingProfitDays: number;
  calendarDaysElapsed: number;
  estimatedCompletionDate: Date;
  estimatedCompletionLabel: string;
  isWeekendRest: boolean;
  dayScheduleStatus: 'Active Earning (Mon–Fri)' | 'Weekend Rest (Sat–Sun)' | 'Platform Paused' | 'Completed (200/200)';
  dailyDollarTarget: number;
  totalProfitGenerated: number;
  unclaimedProfit: number;
  minClaimDays: number;
  daysRemainingForProfitClaim: number;
  isProfitClaimDateEligible: boolean;
  profitClaimUnlockDateLabel: string;
  claimableNowProfit: number;
  isCapitalUnlockEligible: boolean;
  daysRemainingForCapital: number;
  capitalUnlockDateLabel: string;
  progressPercent: number;
}

export interface ProfitClaimEligibility {
  eligible: boolean;
  reason: string | null;
  claimableAmount: number;
  minClaimDays: number;
  calendarDaysElapsed: number;
  daysRemainingForProfitClaim: number;
  profitClaimUnlockDateLabel: string;
  metrics: InvestmentScheduleMetrics;
}

const MS_PER_DAY = 86_400_000;

/**
 * Resolves the authoritative minimum elapsed calendar days required before a
 * specific package or booster tier allows profit claims.
 * Priority: contract snapshot -> live admin package/tier config -> built-in default map -> fallback (7d).
 */
export function resolveMinClaimDays(params: {
  packageId?: string;
  minClaimDays?: number;
  packages?: ReadonlyArray<Pick<InvestmentPackage, 'id' | 'minClaimDays'>>;
  boosterTiers?: ReadonlyArray<Pick<BoosterTierConfig, 'id' | 'minClaimDays'>>;
}): number {
  if (
    typeof params.minClaimDays === 'number' &&
    Number.isFinite(params.minClaimDays) &&
    params.minClaimDays >= 0
  ) {
    return Math.min(1000, Math.round(params.minClaimDays));
  }

  const rawId = String(params.packageId || '').trim().toLowerCase();
  if (rawId) {
    const matchedPkg = params.packages?.find(
      (p) => p.id.trim().toLowerCase() === rawId
    );
    if (
      matchedPkg &&
      typeof matchedPkg.minClaimDays === 'number' &&
      Number.isFinite(matchedPkg.minClaimDays) &&
      matchedPkg.minClaimDays >= 0
    ) {
      return Math.min(1000, Math.round(matchedPkg.minClaimDays));
    }

    const normalizedId = rawId.replace(/_/g, '-');
    const matchedTier = params.boosterTiers?.find((t) => {
      const tid = t.id.trim().toLowerCase();
      return tid === rawId || tid.replace(/_/g, '-') === normalizedId;
    });
    if (
      matchedTier &&
      typeof matchedTier.minClaimDays === 'number' &&
      Number.isFinite(matchedTier.minClaimDays) &&
      matchedTier.minClaimDays >= 0
    ) {
      return Math.min(1000, Math.round(matchedTier.minClaimDays));
    }

    if (rawId in DEFAULT_MIN_CLAIM_DAYS_BY_PACKAGE_ID) {
      return DEFAULT_MIN_CLAIM_DAYS_BY_PACKAGE_ID[rawId];
    }
    if (normalizedId in DEFAULT_MIN_CLAIM_DAYS_BY_PACKAGE_ID) {
      return DEFAULT_MIN_CLAIM_DAYS_BY_PACKAGE_ID[normalizedId];
    }
  }

  return FALLBACK_MIN_CLAIM_DAYS;
}

/**
 * Adapts a BoosterNode into an Investment contract shape so both AI Trading Packages
 * and ATX Booster Packages share a single profit schedule and claim eligibility engine.
 */
export function boosterNodeToInvestment(node: BoosterNode): Investment {
  return {
    id: node.id,
    uid: node.uid,
    packageNumber: 1,
    packageId: node.tierId,
    packageName: node.tierName,
    capital: node.capital,
    dailyPercent: node.dailyPercent,
    aiMode: node.boostPowerLabel,
    totalProfitDays: node.totalProfitDays || 200,
    capitalLockDays: node.capitalLockDays || 70,
    minClaimDays: node.minClaimDays,
    isMentorGifted: false,
    claimedProfit: node.claimedProfit || 0,
    status: node.status,
    startedAtMs: node.startedAtMs,
  };
}

export function isWeekendDate(date: Date): boolean {
  const day = date.getDay();
  return day === 0 || day === 6;
}

/**
 * Counts completed Mon-Fri profit days after startedAtMs up to nowMs,
 * capped at totalProfitDays (default 200).
 */
export function countWeekdaysBetween(startMs: number, endMs: number, maxProfitDays: number): number {
  if (endMs <= startMs) return 0;
  const start = new Date(startMs);
  start.setHours(0, 0, 0, 0);
  const end = new Date(endMs);
  end.setHours(0, 0, 0, 0);

  let count = 0;
  const cursor = new Date(start.getTime() + MS_PER_DAY);
  while (cursor.getTime() <= end.getTime() && count < maxProfitDays) {
    if (!isWeekendDate(cursor)) {
      count += 1;
    }
    cursor.setTime(cursor.getTime() + MS_PER_DAY);
  }
  return count;
}

/**
 * Estimates completion date by advancing Mon-Fri days until totalProfitDays are reached (~280 calendar days for 200 profit days).
 */
export function estimateCompletionDate(startMs: number, totalProfitDays: number): Date {
  const cursor = new Date(startMs);
  cursor.setHours(12, 0, 0, 0);
  let counted = 0;
  while (counted < totalProfitDays) {
    cursor.setTime(cursor.getTime() + MS_PER_DAY);
    if (!isWeekendDate(cursor)) {
      counted += 1;
    }
  }
  return cursor;
}

export function computeInvestmentMetrics(
  investment: Investment,
  globalPaused: boolean,
  nowMs: number = Date.now(),
  minClaimDaysOverride?: number
): InvestmentScheduleMetrics {
  const totalProfitDays = investment.totalProfitDays || 200;
  const completedProfitDays = countWeekdaysBetween(investment.startedAtMs, nowMs, totalProfitDays);
  const remainingProfitDays = Math.max(0, totalProfitDays - completedProfitDays);
  const calendarDaysElapsed = Math.max(0, Math.floor((nowMs - investment.startedAtMs) / MS_PER_DAY));
  const estDate = estimateCompletionDate(investment.startedAtMs, totalProfitDays);

  const nowDate = new Date(nowMs);
  const weekend = isWeekendDate(nowDate);

  let dayScheduleStatus: InvestmentScheduleMetrics['dayScheduleStatus'] = 'Active Earning (Mon–Fri)';
  if (completedProfitDays >= totalProfitDays || investment.status === 'completed') {
    dayScheduleStatus = 'Completed (200/200)';
  } else if (globalPaused) {
    dayScheduleStatus = 'Platform Paused';
  } else if (weekend) {
    dayScheduleStatus = 'Weekend Rest (Sat–Sun)';
  }

  const dailyDollarTarget = Number(((investment.capital * investment.dailyPercent) / 100).toFixed(2));
  const totalProfitGenerated = Number((completedProfitDays * dailyDollarTarget).toFixed(2));
  const unclaimedProfit = Math.max(0, Number((totalProfitGenerated - (investment.claimedProfit || 0)).toFixed(2)));

  const fridayWindow = getWeeklyFridayWindow(nowMs);
  const minClaimDays = resolveMinClaimDays({
    packageId: investment.packageId,
    minClaimDays:
      typeof minClaimDaysOverride === 'number' && Number.isFinite(minClaimDaysOverride) && minClaimDaysOverride >= 0
        ? minClaimDaysOverride
        : 0,
  });
  const daysRemainingForProfitClaim = fridayWindow.daysUntilFriday;
  const isProfitClaimDateEligible = fridayWindow.isFriday;
  const claimableNowProfit = isProfitClaimDateEligible ? unclaimedProfit : 0;

  const lockDays = MIN_CAPITAL_WITHDRAWAL_DAYS;
  const daysRemainingForCapital = Math.max(0, lockDays - calendarDaysElapsed);
  // Capital withdrawal requires at least 30 calendar days (1 month) after purchase.
  const isCapitalUnlockEligible =
    !investment.isMentorGifted && calendarDaysElapsed >= lockDays;
  const unlockDate = new Date(investment.startedAtMs + lockDays * MS_PER_DAY);

  return {
    completedProfitDays,
    remainingProfitDays,
    calendarDaysElapsed,
    estimatedCompletionDate: estDate,
    estimatedCompletionLabel: estDate.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    }),
    isWeekendRest: weekend,
    dayScheduleStatus,
    dailyDollarTarget,
    totalProfitGenerated,
    unclaimedProfit,
    minClaimDays,
    daysRemainingForProfitClaim,
    isProfitClaimDateEligible,
    profitClaimUnlockDateLabel: fridayWindow.nextFridayLabel,
    claimableNowProfit,
    isCapitalUnlockEligible,
    daysRemainingForCapital,
    capitalUnlockDateLabel: unlockDate.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    }),
    progressPercent: Math.min(100, Math.round((completedProfitDays / totalProfitDays) * 100))
  };
}

export interface MentorVolumeUnlockStatus {
  unlocked: boolean;
  giftedCapital: number;
  requiredVolume: number;
  broughtVolume: number;
  remainingVolume: number;
  progressPct: number;
}

export function isMentorVolumeUnlockedForProfile(
  profile?: {
    mentorGiftedCapital?: number;
    mentorRequiredVolume?: number;
    mentorBroughtVolume?: number;
  } | null,
  volumeMultiplier = 4
): MentorVolumeUnlockStatus {
  const safeMult = Number.isFinite(volumeMultiplier) && volumeMultiplier > 0 ? volumeMultiplier : 4;
  const giftedCapital = Math.max(0, Number(profile?.mentorGiftedCapital || 0));
  const rawRequired = Math.max(0, Number(profile?.mentorRequiredVolume || 0));
  const requiredVolume =
    rawRequired > 0
      ? rawRequired
      : giftedCapital > 0
      ? Number((giftedCapital * safeMult).toFixed(2))
      : 0;
  const broughtVolume = Math.max(0, Number(profile?.mentorBroughtVolume || 0));
  const remainingVolume = Math.max(0, Number((requiredVolume - broughtVolume).toFixed(2)));
  const unlocked = giftedCapital <= 0 || broughtVolume >= requiredVolume;
  const progressPct =
    requiredVolume > 0 ? Math.min(100, (broughtVolume / requiredVolume) * 100) : 100;

  return {
    unlocked,
    giftedCapital,
    requiredVolume,
    broughtVolume,
    remainingVolume,
    progressPct,
  };
}

/**
 * Centralized gatekeeper for package profit claims across AI Trading Packages,
 * Mentor Gifted Vaults, and ATX Booster Packages.
 */
export function evaluateProfitClaimEligibility(params: {
  investment: Investment;
  globalPaused: boolean;
  hasPurchasedPackage?: boolean;
  mentorVolumeUnlocked?: boolean;
  mentorRequiredVolume?: number;
  mentorBroughtVolume?: number;
  packages?: ReadonlyArray<Pick<InvestmentPackage, 'id' | 'minClaimDays'>>;
  boosterTiers?: ReadonlyArray<Pick<BoosterTierConfig, 'id' | 'minClaimDays'>>;
  nowMs?: number;
}): ProfitClaimEligibility {
  const resolvedMinClaimDays = resolveMinClaimDays({
    packageId: params.investment.packageId,
    minClaimDays: params.investment.minClaimDays,
    packages: params.packages,
    boosterTiers: params.boosterTiers,
  });

  const metrics = computeInvestmentMetrics(
    params.investment,
    params.globalPaused,
    params.nowMs ?? Date.now(),
    resolvedMinClaimDays
  );

  if (params.globalPaused) {
    return {
      eligible: false,
      reason: 'Profit claiming is temporarily paused by administration.',
      claimableAmount: 0,
      minClaimDays: metrics.minClaimDays,
      calendarDaysElapsed: metrics.calendarDaysElapsed,
      daysRemainingForProfitClaim: metrics.daysRemainingForProfitClaim,
      profitClaimUnlockDateLabel: metrics.profitClaimUnlockDateLabel,
      metrics,
    };
  }

  if (
    params.investment.status === 'capital_requested' ||
    params.investment.status === 'capital_withdrawn'
  ) {
    return {
      eligible: false,
      reason:
        params.investment.status === 'capital_withdrawn'
          ? 'Capital has already been withdrawn for this package.'
          : 'Profit claiming is paused while your Capital Withdraw Request is pending admin review.',
      claimableAmount: 0,
      minClaimDays: metrics.minClaimDays,
      calendarDaysElapsed: metrics.calendarDaysElapsed,
      daysRemainingForProfitClaim: metrics.daysRemainingForProfitClaim,
      profitClaimUnlockDateLabel: metrics.profitClaimUnlockDateLabel,
      metrics,
    };
  }

  if (params.investment.isMentorGifted && params.mentorVolumeUnlocked === false) {
    const reqVol = Math.max(0, Number(params.mentorRequiredVolume || 0));
    const broughtVol = Math.max(0, Number(params.mentorBroughtVolume || 0));
    const remVol = Math.max(0, Number((reqVol - broughtVol).toFixed(2)));
    return {
      eligible: false,
      reason: `4× Volume Rule Active: Bring $${remVol.toFixed(2)} more in referred investment volume ($${broughtVol.toFixed(2)} / $${reqVol.toFixed(2)}) before profit from your Mentor Gifted Vault unlocks and can be claimed.`,
      claimableAmount: 0,
      minClaimDays: metrics.minClaimDays,
      calendarDaysElapsed: metrics.calendarDaysElapsed,
      daysRemainingForProfitClaim: metrics.daysRemainingForProfitClaim,
      profitClaimUnlockDateLabel: metrics.profitClaimUnlockDateLabel,
      metrics,
    };
  }

  if (params.investment.isMentorGifted && params.hasPurchasedPackage === false) {
    return {
      eligible: false,
      reason:
        'You must purchase and activate at least one AI Trading Package or ATX Booster Package before claiming profit from a Mentor Gifted Vault.',
      claimableAmount: 0,
      minClaimDays: metrics.minClaimDays,
      calendarDaysElapsed: metrics.calendarDaysElapsed,
      daysRemainingForProfitClaim: metrics.daysRemainingForProfitClaim,
      profitClaimUnlockDateLabel: metrics.profitClaimUnlockDateLabel,
      metrics,
    };
  }

  if (!metrics.isProfitClaimDateEligible) {
    const rem = metrics.daysRemainingForProfitClaim;
    return {
      eligible: false,
      reason: `Weekly profit claiming for ${params.investment.packageName} is open on Fridays only (UTC). Next claim window opens ${metrics.profitClaimUnlockDateLabel} (${rem} day${rem === 1 ? '' : 's'} remaining).`,
      claimableAmount: 0,
      minClaimDays: metrics.minClaimDays,
      calendarDaysElapsed: metrics.calendarDaysElapsed,
      daysRemainingForProfitClaim: rem,
      profitClaimUnlockDateLabel: metrics.profitClaimUnlockDateLabel,
      metrics,
    };
  }

  if (metrics.unclaimedProfit < 0.01) {
    return {
      eligible: false,
      reason: 'No unclaimed weekday profit available yet.',
      claimableAmount: 0,
      minClaimDays: metrics.minClaimDays,
      calendarDaysElapsed: metrics.calendarDaysElapsed,
      daysRemainingForProfitClaim: 0,
      profitClaimUnlockDateLabel: metrics.profitClaimUnlockDateLabel,
      metrics,
    };
  }

  return {
    eligible: true,
    reason: null,
    claimableAmount: metrics.unclaimedProfit,
    minClaimDays: metrics.minClaimDays,
    calendarDaysElapsed: metrics.calendarDaysElapsed,
    daysRemainingForProfitClaim: 0,
    profitClaimUnlockDateLabel: metrics.profitClaimUnlockDateLabel,
    metrics,
  };
}

export const DEFAULT_CAPITAL_WITHDRAWAL_FEE_PERCENT = 20;

export function computeCapitalWithdrawalBreakdown(
  principalUsd: number,
  feePercentInput?: number
): {
  principalUsd: number;
  feePercent: number;
  feeUsd: number;
  netPayoutUsd: number;
} {
  const safePrincipal = Math.max(0, Number(principalUsd) || 0);
  const rawPct =
    typeof feePercentInput === 'number' && Number.isFinite(feePercentInput)
      ? feePercentInput
      : DEFAULT_CAPITAL_WITHDRAWAL_FEE_PERCENT;
  const feePercent = Math.max(0, Math.min(50, Number(rawPct.toFixed(2))));
  const feeUsd = Number(((safePrincipal * feePercent) / 100).toFixed(2));
  const netPayoutUsd = Number(Math.max(0, safePrincipal - feeUsd).toFixed(2));
  return {
    principalUsd: Number(safePrincipal.toFixed(2)),
    feePercent,
    feeUsd,
    netPayoutUsd,
  };
}

export const MENTOR_WITHDRAWAL_FEE_PERCENT = 15;
export const MENTOR_COMMISSION_WITHDRAWAL_FEE_PERCENT = 25;
export const MENTOR_MIN_WITHDRAWAL_USD = 50;

export function computeWithdrawalFeeBreakdown(params: {
  amountUsd: number;
  configuredFeePercent?: number;
  flatFeeUsd?: number;
  isMentorWithdrawal?: boolean;
  source?: 'package_profit' | 'mlm_commission' | 'mentor_profit';
  promoDiscountPercent?: number;
}): {
  grossUsd: number;
  feePercent: number;
  isMentorFee: boolean;
  isMentorCommissionFee: boolean;
  percentFeeUsd: number;
  flatFeeUsd: number;
  rawFeeUsd: number;
  discountUsd: number;
  totalFeeUsd: number;
  netPayoutUsd: number;
} {
  const grossUsd = Number(Math.max(0, Number(params.amountUsd) || 0).toFixed(2));
  const isMentorFee = Boolean(params.isMentorWithdrawal);
  const isMentorCommissionFee = isMentorFee && params.source === 'mlm_commission';
  const configuredPct = Math.max(0, Math.min(15, Number(params.configuredFeePercent || 0)));
  const feePercent = isMentorCommissionFee
    ? MENTOR_COMMISSION_WITHDRAWAL_FEE_PERCENT
    : isMentorFee
    ? MENTOR_WITHDRAWAL_FEE_PERCENT
    : configuredPct;
  const flatFeeUsd = Number(Math.max(0, Math.min(50, Number(params.flatFeeUsd || 0))).toFixed(2));
  const percentFeeUsd = Number(((grossUsd * feePercent) / 100).toFixed(2));
  const rawFeeUsd = Number((percentFeeUsd + (grossUsd > 0 ? flatFeeUsd : 0)).toFixed(2));
  const discountPct = Math.max(0, Math.min(100, Number(params.promoDiscountPercent || 0)));
  const discountUsd = Number(((rawFeeUsd * discountPct) / 100).toFixed(2));
  const totalFeeUsd = Number(Math.max(0, rawFeeUsd - discountUsd).toFixed(2));
  const netPayoutUsd = Number(Math.max(0, grossUsd - totalFeeUsd).toFixed(2));

  return {
    grossUsd,
    feePercent,
    isMentorFee,
    isMentorCommissionFee,
    percentFeeUsd,
    flatFeeUsd: grossUsd > 0 ? flatFeeUsd : 0,
    rawFeeUsd,
    discountUsd,
    totalFeeUsd,
    netPayoutUsd,
  };
}

export function formatTimestamp(value: unknown, fallbackMs?: number): string {
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    const d = (value as { toDate: () => Date }).toDate();
    return formatDateSqlStyle(d);
  }
  if (typeof fallbackMs === 'number' && fallbackMs > 0) {
    return formatDateSqlStyle(new Date(fallbackMs));
  }
  return formatDateSqlStyle(new Date());
}

export function formatDateSqlStyle(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function generateHandleFromUid(uid: string): string {
  const clean = uid.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6);
  return `VTV${clean || 'CLIENT'}`;
}

export async function sha256Hex(input: string): Promise<string> {
  const normalized = input.trim().toLowerCase();
  const data = new TextEncoder().encode(normalized);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function compressImageToDataUrl(file: File, maxDim = 480, quality = 0.68): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image format'));
      img.onload = () => {
        const ratio = Math.min(maxDim / img.width, maxDim / img.height, 1);
        const w = Math.max(1, Math.round(img.width * ratio));
        const h = Math.max(1, Math.round(img.height * ratio));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
