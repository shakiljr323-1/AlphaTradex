import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Award,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Lock,
  Receipt,
  Search,
  ShieldCheck,
  Tag,
  Unlock,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { useTheme } from '../context/ThemeContext';
import { CryptoNetwork } from '../types/platform';
import {
  computeWithdrawalFeeBreakdown,
  formatTimestamp,
  getWeeklyFridayWindow,
  isMentorVolumeUnlockedForProfile,
  MENTOR_MIN_WITHDRAWAL_USD,
} from '../utils/investmentMath';

interface PayoutManagementProps {
  onSwitchToClientVault: () => void;
  onNotify?: (type: 'ok' | 'err', text: string) => void;
}

type PayoutSourceOption = 'mentor_profit' | 'mlm_commission';
type CommissionFilter = 'all' | 'mentor' | 'level1' | 'level2' | 'level3';
type SettlementFilter = 'all' | 'pending' | 'processed' | 'rejected';

function formatUsd(val: number): string {
  return `$${(Number(val) || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export const PayoutManagement: React.FC<PayoutManagementProps> = ({
  onSwitchToClientVault,
  onNotify,
}) => {
  const {
    userProfile,
    platformConfig,
    mlmCommissions,
    withdrawals,
    savedPaymentMethods,
    whitelistedWallets,
    withdrawInstantProfit,
    addUserPaymentMethod,
  } = usePlatform();
  const { isWhiteGlass } = useTheme();

  // Settlement withdrawal request form state
  const enabledWithdrawMethods = useMemo(
    () => (platformConfig.paymentMethods || []).filter((m) => m.enabled && m.allowWithdrawal),
    [platformConfig.paymentMethods]
  );

  const [payoutSource, setPayoutSource] = useState<PayoutSourceOption>('mentor_profit');
  const [wdNetwork, setWdNetwork] = useState<CryptoNetwork>(
    () => enabledWithdrawMethods[0]?.id || 'USDT_TRC20'
  );
  const [wdAmount, setWdAmount] = useState(String(MENTOR_MIN_WITHDRAWAL_USD));
  const [wdAddress, setWdAddress] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [saveMethodAfter, setSaveMethodAfter] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [localBanner, setLocalBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [lastReceipt, setLastReceipt] = useState<{
    withdrawalId: string;
    sourceLabel: string;
    channelLabel: string;
    destinationAddress: string;
    amountUsd: number;
    feePercent: number;
    feeUsd: number;
    feeDiscountUsd: number;
    promoCode: string;
    netPayoutUsd: number;
    submittedAt: string;
    isCommissionFee?: boolean;
  } | null>(null);
  const [expandedReceiptId, setExpandedReceiptId] = useState<string | null>(null);

  // Commission tracker filters
  const [commFilter, setCommFilter] = useState<CommissionFilter>('all');
  const [commSearch, setCommSearch] = useState('');

  // Settlement tracker filters
  const [settlementFilter, setSettlementFilter] = useState<SettlementFilter>('all');
  const [settlementSearch, setSettlementSearch] = useState('');
  const [copiedKey, setCopiedKey] = useState('');

  const fridayWindow = getWeeklyFridayWindow();
  const activeNetworkId = enabledWithdrawMethods.some((m) => m.id === wdNetwork)
    ? wdNetwork
    : enabledWithdrawMethods[0]?.id || 'USDT_TRC20';

  const selectedMethod =
    enabledWithdrawMethods.find((m) => m.id === activeNetworkId) || enabledWithdrawMethods[0];

  const minWithdrawUsd = Math.max(
    Number(platformConfig.minWithdrawalUsd || 10),
    Number(selectedMethod?.minWithdrawalUsd || 0),
    MENTOR_MIN_WITHDRAWAL_USD
  );

  const flatFeeUsd = Math.max(
    0,
    Math.min(50, Number(platformConfig.web3PaymentConfig?.withdrawalFlatFeeUsd || 0))
  );

  // Live Mentor earnings, commissions, volume unlock, and settlement totals
  const summary = useMemo(() => {
    const availableBalance = Number(userProfile?.profitBalance || 0);
    const volStatus = isMentorVolumeUnlockedForProfile(
      userProfile,
      platformConfig.mentorConfig?.volumeMultiplier || 4
    );
    const mentorGifted = volStatus.giftedCapital;
    const mentorRequired = volStatus.requiredVolume;
    const mentorBrought = volStatus.broughtVolume;
    const mentorRemaining = volStatus.remainingVolume;
    const isVolumeUnlocked = volStatus.unlocked;
    const volumeProgressPct = volStatus.progressPct;

    let mentorOverrideUsd = 0;
    let level1Usd = 0;
    let level2Usd = 0;
    let level3Usd = 0;
    let totalCommissionsUsd = 0;

    for (const c of mlmCommissions) {
      const amt = Number(c.commissionUsd || 0);
      totalCommissionsUsd += amt;
      if (c.commissionType === 'mentor') {
        mentorOverrideUsd += amt;
      } else if (c.level === 1) {
        level1Usd += amt;
      } else if (c.level === 2) {
        level2Usd += amt;
      } else if (c.level === 3) {
        level3Usd += amt;
      }
    }

    const pendingRows = withdrawals.filter((w) => w.status === 'pending');
    const processedRows = withdrawals.filter(
      (w) => w.status === 'approved' || w.status === 'completed'
    );
    const pendingUsd = pendingRows.reduce((s, w) => s + Number(w.amountUsd || 0), 0);
    const processedUsd = processedRows.reduce((s, w) => s + Number(w.amountUsd || 0), 0);

    return {
      availableBalance,
      mentorRequired,
      mentorBrought,
      mentorRemaining,
      isVolumeUnlocked,
      volumeProgressPct,
      mentorOverrideUsd,
      level1Usd,
      level2Usd,
      level3Usd,
      totalCommissionsUsd,
      pendingCount: pendingRows.length,
      pendingUsd,
      processedCount: processedRows.length,
      processedUsd,
    };
  }, [userProfile, mlmCommissions, withdrawals]);

  const feeBreakdown = useMemo(
    () =>
      computeWithdrawalFeeBreakdown({
        amountUsd: Number(wdAmount) || 0,
        configuredFeePercent: platformConfig.web3PaymentConfig?.withdrawalFeePercent,
        flatFeeUsd,
        isMentorWithdrawal: true,
        source: payoutSource,
      }),
    [wdAmount, platformConfig.web3PaymentConfig?.withdrawalFeePercent, flatFeeUsd, payoutSource]
  );
  const feePercent = feeBreakdown.feePercent;
  const parsedAmount = feeBreakdown.grossUsd;
  const estimatedFeeUsd = feeBreakdown.totalFeeUsd;
  const estimatedNetUsd = feeBreakdown.netPayoutUsd;

  const kycBlocked =
    Boolean(platformConfig.kycSettings?.enabled) &&
    Boolean(platformConfig.kycSettings?.requireKycForWithdrawals) &&
    userProfile?.kycStatus !== 'approved';

  const filteredCommissions = useMemo(() => {
    const q = commSearch.trim().toLowerCase();
    return mlmCommissions.filter((c) => {
      if (commFilter === 'mentor' && c.commissionType !== 'mentor') return false;
      if (commFilter === 'level1' && (c.commissionType === 'mentor' || c.level !== 1)) return false;
      if (commFilter === 'level2' && (c.commissionType === 'mentor' || c.level !== 2)) return false;
      if (commFilter === 'level3' && (c.commissionType === 'mentor' || c.level !== 3)) return false;
      if (!q) return true;
      return (
        c.fromName.toLowerCase().includes(q) ||
        (c.commissionType === 'mentor' ? 'mentor override' : `level ${c.level}`).includes(q)
      );
    });
  }, [mlmCommissions, commFilter, commSearch]);

  const filteredWithdrawals = useMemo(() => {
    const q = settlementSearch.trim().toLowerCase();
    return withdrawals.filter((w) => {
      if (settlementFilter === 'pending' && w.status !== 'pending') return false;
      if (
        settlementFilter === 'processed' &&
        w.status !== 'approved' &&
        w.status !== 'completed'
      ) {
        return false;
      }
      if (settlementFilter === 'rejected' && w.status !== 'rejected') return false;
      if (!q) return true;
      return (
        w.id.toLowerCase().includes(q) ||
        w.network.toLowerCase().includes(q) ||
        w.destinationAddress.toLowerCase().includes(q) ||
        (w.adminNote || '').toLowerCase().includes(q)
      );
    });
  }, [withdrawals, settlementFilter, settlementSearch]);

  const emitFeedback = (type: 'ok' | 'err', text: string) => {
    setLocalBanner({ type, text });
    onNotify?.(type, text);
  };

  const copyValue = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? '' : prev));
      }, 1800);
    } catch {
      emitFeedback('err', 'Clipboard access is unavailable in this browser.');
    }
  };

  const handleSubmitSettlement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile) return;
    if (!fridayWindow.isFriday) {
      emitFeedback(
        'err',
        `Weekly withdrawal requests are open on Fridays only (UTC). Next window: ${fridayWindow.nextFridayLabel} (${fridayWindow.daysUntilFriday}d remaining).`
      );
      return;
    }

    const amt = Number(wdAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      emitFeedback('err', 'Enter a valid withdrawal amount in USD.');
      return;
    }
    if (amt < minWithdrawUsd) {
      emitFeedback(
        'err',
        `Minimum withdrawal for Mentor accounts is ${formatUsd(minWithdrawUsd)}.`
      );
      return;
    }
    if (amt > summary.availableBalance) {
      emitFeedback(
        'err',
        `Requested amount exceeds your available Income Vault balance (${formatUsd(summary.availableBalance)}).`
      );
      return;
    }
    const cleanAddr = wdAddress.trim();
    if (!cleanAddr) {
      emitFeedback('err', 'Enter your receiving payout wallet address or account.');
      return;
    }

    setSubmitting(true);
    setLocalBanner(null);
    try {
      const submission = await withdrawInstantProfit({
        amountUsd: amt,
        network: activeNetworkId,
        destinationAddress: cleanAddr,
        source: payoutSource,
        settlementMode: 'pending',
        promoCode: promoCode.trim() ? promoCode.trim().toUpperCase() : undefined,
      });

      const methodName = selectedMethod?.name || activeNetworkId.replace(/_/g, ' ');
      const sourceLabel =
        payoutSource === 'mlm_commission' ? 'Commission Payout' : 'Mentor Profit';

      if (
        saveMethodAfter &&
        !savedPaymentMethods.some(
          (pm) => pm.methodId === activeNetworkId && pm.accountAddress === cleanAddr
        )
      ) {
        await addUserPaymentMethod({
          label: `${methodName} Mentor Payout`,
          methodId: activeNetworkId,
          methodName,
          accountAddress: cleanAddr,
          accountHolder: userProfile.fullName,
          isDefault: savedPaymentMethods.length === 0,
        });
      }

      setLastReceipt({
        withdrawalId: submission.withdrawalId,
        sourceLabel,
        channelLabel: methodName,
        destinationAddress: cleanAddr,
        amountUsd: submission.amountUsd,
        feePercent: submission.feePercent || feePercent,
        feeUsd: submission.feeUsd,
        feeDiscountUsd: submission.feeDiscountUsd,
        promoCode: submission.promoCode,
        netPayoutUsd: submission.netPayoutUsd,
        submittedAt: formatTimestamp(null, Date.now()),
        isCommissionFee: payoutSource === 'mlm_commission',
      });

      setWdAddress('');
      setPromoCode('');
      setSaveMethodAfter(false);
      emitFeedback(
        'ok',
        `Withdrawal request submitted: ${formatUsd(submission.amountUsd)} gross − ${formatUsd(
          submission.feeUsd
        )} fee (${submission.feePercent || feePercent}%) = ${formatUsd(
          submission.netPayoutUsd
        )} net payout.`
      );
    } catch (err) {
      emitFeedback(
        'err',
        err instanceof Error ? err.message : 'Unable to submit settlement withdrawal request.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (!userProfile) return null;

  const mentorRatePct = platformConfig.mentorConfig?.enabled
    ? platformConfig.mentorConfig.mentorCommissionPercent
    : 0;

  return (
    <div className="space-y-6">
      {/* Section Header */}
      <div
        className={`rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
          isWhiteGlass
            ? 'wg-glass-panel'
            : 'pb-4 border-b border-slate-800/80 rounded-none p-0 sm:p-0'
        }`}
      >
        <div>
          <h2
            className={`font-display font-bold text-xl flex items-center gap-2 ${
              isWhiteGlass ? 'text-slate-900' : 'text-white'
            }`}
          >
            <Wallet className={`w-5 h-5 ${isWhiteGlass ? 'text-amber-700' : 'text-amber-400'}`} />
            <span>Payout Management &amp; Commission Settlement</span>
          </h2>
          <p className={`text-xs mt-1 ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
            Track earned Mentor Override and L1–L3 referral commissions and trigger withdrawal requests directly through the vault settlement system.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 text-xs font-semibold shrink-0">
          {summary.isVolumeUnlocked ? (
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border ${
                isWhiteGlass
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                  : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
              }`}
            >
              <Unlock className="w-3.5 h-3.5" />
              <span>Settlement Unlocked</span>
            </span>
          ) : (
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border ${
                isWhiteGlass
                  ? 'border-amber-300 bg-amber-50 text-amber-900'
                  : 'border-amber-500/35 bg-amber-500/10 text-amber-300'
              }`}
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Volume Unlock: {summary.volumeProgressPct.toFixed(0)}%</span>
            </span>
          )}
        </div>
      </div>

      {localBanner && (
        <div
          role="status"
          className={`p-3.5 rounded-2xl border text-xs flex items-center gap-2.5 font-medium ${
            localBanner.type === 'ok'
              ? isWhiteGlass
                ? 'border-emerald-300 bg-emerald-50/95 text-emerald-900'
                : 'border-emerald-700/70 bg-emerald-950/60 text-emerald-200'
              : isWhiteGlass
              ? 'border-red-300 bg-red-50/95 text-red-900'
              : 'border-red-700/70 bg-red-950/60 text-red-200'
          }`}
        >
          {localBanner.type === 'ok' ? (
            <CheckCircle2 className={`w-4 h-4 shrink-0 ${isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'}`} />
          ) : (
            <AlertTriangle className={`w-4 h-4 shrink-0 ${isWhiteGlass ? 'text-red-700' : 'text-red-400'}`} />
          )}
          <span>{localBanner.text}</span>
        </div>
      )}

      {lastReceipt && (
        <div
          role="region"
          aria-label="Submitted Mentor Withdrawal Fee Receipt"
          className={`rounded-2xl border p-5 space-y-4 ${
            isWhiteGlass
              ? 'wg-neu-card border-emerald-400/60'
              : 'border-emerald-500/40 bg-[#0A131F] shadow-lg'
          }`}
        >
          <div
            className={`flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-dashed ${
              isWhiteGlass ? 'border-slate-300' : 'border-slate-700/80'
            }`}
          >
            <div className="flex items-start gap-3">
              <div
                className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                  isWhiteGlass
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                    : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-400'
                }`}
              >
                <Receipt className="w-4 h-4" />
              </div>
              <div>
                <h3 className={`font-display font-bold text-sm ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>
                  Official Mentor Withdrawal Receipt
                </h3>
                <p className={`text-[11px] font-mono mt-0.5 ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
                  Ref: {lastReceipt.withdrawalId || 'PENDING'} · {lastReceipt.submittedAt}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {lastReceipt.withdrawalId && (
                <button
                  type="button"
                  onClick={() => copyValue('last-receipt-id', lastReceipt.withdrawalId)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                    isWhiteGlass
                      ? 'wg-neu-button text-slate-800'
                      : 'border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200'
                  }`}
                >
                  {copiedKey === 'last-receipt-id' ? (
                    <Check className={`w-3 h-3 ${isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'}`} />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  <span>{copiedKey === 'last-receipt-id' ? 'Copied ID' : 'Copy ID'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setLastReceipt(null)}
                aria-label="Close receipt"
                className={`p-1 rounded-lg transition-colors ${
                  isWhiteGlass
                    ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-200/70'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className={`space-y-1.5 ${isWhiteGlass ? 'text-slate-700' : 'text-slate-300'}`}>
              <div className="flex items-center justify-between gap-2">
                <span className={isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}>Source</span>
                <span className={`font-semibold ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>
                  {lastReceipt.sourceLabel}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className={isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}>Channel</span>
                <span className={`font-mono ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>
                  {lastReceipt.channelLabel}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className={isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}>Destination</span>
                <span className={`font-mono truncate max-w-[200px] ${isWhiteGlass ? 'text-slate-800' : 'text-slate-200'}`}>
                  {lastReceipt.destinationAddress}
                </span>
              </div>
            </div>

            <div
              className={`rounded-xl p-3 space-y-1.5 font-mono tabular-nums ${
                isWhiteGlass ? 'wg-neu-inset' : 'border border-slate-800 bg-slate-950/80'
              }`}
            >
              <div className={`flex items-center justify-between ${isWhiteGlass ? 'text-slate-700' : 'text-slate-300'}`}>
                <span className={`font-sans ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
                  Gross Requested
                </span>
                <span className={isWhiteGlass ? 'text-slate-900 font-semibold' : 'text-white'}>
                  {formatUsd(lastReceipt.amountUsd)}
                </span>
              </div>
              <div className={`flex items-center justify-between ${isWhiteGlass ? 'text-amber-800' : 'text-amber-300'}`}>
                <span className="font-sans">
                  {lastReceipt.isCommissionFee
                    ? `Referral Commission Fee Deduction (${lastReceipt.feePercent}%)`
                    : `Mentor Fee Deduction (${lastReceipt.feePercent}%)`}
                </span>
                <span>-{formatUsd(lastReceipt.feeUsd + lastReceipt.feeDiscountUsd)}</span>
              </div>
              {lastReceipt.feeDiscountUsd > 0 && lastReceipt.promoCode && (
                <div className={`flex items-center justify-between ${isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'}`}>
                  <span className="font-sans">Voucher ({lastReceipt.promoCode})</span>
                  <span>+{formatUsd(lastReceipt.feeDiscountUsd)}</span>
                </div>
              )}
              <div
                className={`pt-1.5 border-t border-dashed flex items-center justify-between font-bold text-sm ${
                  isWhiteGlass ? 'border-slate-300' : 'border-slate-700'
                }`}
              >
                <span className={`font-sans text-xs ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>
                  Net Payout Queued
                </span>
                <span className={isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'}>
                  {formatUsd(lastReceipt.netPayoutUsd)}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 4-Column Financial KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div
          className={`rounded-2xl p-4 space-y-1 ${
            isWhiteGlass ? 'wg-kpi-card' : 'bg-[#0B111E] border border-slate-800'
          }`}
        >
          <div className={`text-xs font-medium ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
            Available Income Vault
          </div>
          <div className={`font-mono font-bold text-2xl tabular-nums ${isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'}`}>
            {formatUsd(summary.availableBalance)}
          </div>
          <div className={`text-[11px] ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
            Ready for vault settlement payout
          </div>
        </div>

        <div
          className={`rounded-2xl p-4 space-y-1 ${
            isWhiteGlass ? 'wg-kpi-card border-amber-400/55' : 'bg-[#0B111E] border border-amber-500/30'
          }`}
        >
          <div className={`text-xs font-medium ${isWhiteGlass ? 'text-amber-800' : 'text-amber-300'}`}>
            Earned Commissions ({mlmCommissions.length})
          </div>
          <div className={`font-mono font-bold text-2xl tabular-nums ${isWhiteGlass ? 'text-amber-700' : 'text-amber-400'}`}>
            {formatUsd(summary.totalCommissionsUsd)}
          </div>
          <div className={`text-[11px] font-mono tabular-nums ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
            Override {formatUsd(summary.mentorOverrideUsd)} · L1–L3{' '}
            {formatUsd(summary.level1Usd + summary.level2Usd + summary.level3Usd)}
          </div>
        </div>

        <div
          className={`rounded-2xl p-4 space-y-1 ${
            isWhiteGlass ? 'wg-kpi-card' : 'bg-[#0B111E] border border-slate-800'
          }`}
        >
          <div className={`text-xs font-medium ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
            Pending Vault Settlements
          </div>
          <div className={`font-mono font-bold text-2xl tabular-nums ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>
            {formatUsd(summary.pendingUsd)}
          </div>
          <div className={`text-[11px] font-mono tabular-nums ${isWhiteGlass ? 'text-amber-800 font-medium' : 'text-amber-300'}`}>
            {summary.pendingCount} request{summary.pendingCount === 1 ? '' : 's'} in review
          </div>
        </div>

        <div
          className={`rounded-2xl p-4 space-y-1 ${
            isWhiteGlass ? 'wg-kpi-card' : 'bg-[#0B111E] border border-slate-800'
          }`}
        >
          <div className={`text-xs font-medium ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
            Settled Lifetime Payouts
          </div>
          <div className={`font-mono font-bold text-2xl tabular-nums ${isWhiteGlass ? 'text-sky-700' : 'text-sky-400'}`}>
            {formatUsd(summary.processedUsd)}
          </div>
          <div className={`text-[11px] font-mono tabular-nums ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
            {summary.processedCount} completed payout{summary.processedCount === 1 ? '' : 's'}
          </div>
        </div>
      </div>

      {/* Main Two-Column Grid: Vault Withdrawal Form + Settlement Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT: Trigger Withdrawal via Vault Settlement System */}
        <div
          className={`lg:col-span-5 rounded-2xl p-6 space-y-4 ${
            isWhiteGlass ? 'wg-neu-card' : 'bg-[#0B111E] border border-slate-800'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className={`font-display font-bold text-base ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>
              Trigger Vault Withdrawal
            </h3>
            <span className={`text-[11px] font-mono font-bold ${isWhiteGlass ? 'text-amber-800' : 'text-amber-300'}`}>
              Min: {formatUsd(minWithdrawUsd)} · Fee: {feePercent}%
            </span>
          </div>

          {!summary.isVolumeUnlocked && (
            <div
              className={`p-3.5 rounded-xl border text-xs space-y-1 ${
                isWhiteGlass
                  ? 'border-amber-300 bg-amber-50/90 text-amber-950'
                  : 'border-amber-700/60 bg-amber-950/40 text-amber-200'
              }`}
            >
              <div className="font-semibold flex items-center gap-1.5">
                <Lock className={`w-3.5 h-3.5 ${isWhiteGlass ? 'text-amber-700' : 'text-amber-400'}`} />
                <span>Mentor Volume Unlock Active</span>
              </div>
              <p className={`leading-relaxed ${isWhiteGlass ? 'text-amber-900' : 'text-amber-200/85'}`}>
                Bring{' '}
                <strong className={`font-mono ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>
                  {formatUsd(summary.mentorRemaining)}
                </strong>{' '}
                more in Direct L1 volume ({formatUsd(summary.mentorBrought)} /{' '}
                {formatUsd(summary.mentorRequired)}) to unlock vault settlement payouts.
              </p>
            </div>
          )}

          {platformConfig.withdrawalsPaused && (
            <div
              className={`p-3.5 rounded-xl border text-xs flex items-center gap-2 ${
                isWhiteGlass
                  ? 'border-red-300 bg-red-50 text-red-900'
                  : 'border-red-700/60 bg-red-950/40 text-red-200'
              }`}
            >
              <AlertTriangle className={`w-4 h-4 shrink-0 ${isWhiteGlass ? 'text-red-700' : 'text-red-400'}`} />
              <span>Withdrawals are temporarily paused by administration.</span>
            </div>
          )}

          {kycBlocked && (
            <div
              className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                isWhiteGlass
                  ? 'border-amber-300 bg-amber-50 text-amber-950'
                  : 'border-amber-700/60 bg-amber-950/40 text-amber-200'
              }`}
            >
              <span>KYC verification is required before triggering payouts.</span>
              <button
                type="button"
                onClick={onSwitchToClientVault}
                className={`underline font-semibold shrink-0 ${
                  isWhiteGlass ? 'text-amber-800' : 'text-amber-300'
                }`}
              >
                Verify in Vault
              </button>
            </div>
          )}

          {/* Quick-Select Saved & Whitelisted Destinations */}
          {(savedPaymentMethods.length > 0 || whitelistedWallets.length > 0) && (
            <div className="space-y-1.5">
              <div className={`text-[11px] font-medium ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
                Quick-Fill Saved / Whitelisted Wallets
              </div>
              <div className="flex flex-wrap gap-1.5">
                {savedPaymentMethods.map((pm) => (
                  <button
                    key={pm.id}
                    type="button"
                    onClick={() => {
                      setWdNetwork(pm.methodId);
                      setWdAddress(pm.accountAddress);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors ${
                      isWhiteGlass
                        ? 'wg-neu-button text-slate-800'
                        : 'border border-slate-700 bg-slate-900 hover:border-amber-500/60 text-slate-200'
                    }`}
                  >
                    {pm.label}
                  </button>
                ))}
                {whitelistedWallets.map((wl) => (
                  <button
                    key={wl.id}
                    type="button"
                    onClick={() => {
                      const mappedMethod = enabledWithdrawMethods.find((m) =>
                        m.id.toUpperCase().includes(wl.network.toUpperCase())
                      );
                      if (mappedMethod) setWdNetwork(mappedMethod.id);
                      setWdAddress(wl.address);
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors ${
                      isWhiteGlass
                        ? 'border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800'
                        : 'border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300'
                    }`}
                  >
                    <ShieldCheck className="w-3 h-3" />
                    <span>{wl.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <form onSubmit={handleSubmitSettlement} className="space-y-4">
            {/* Payout Source Toggle */}
            <div>
              <label
                className={`block text-xs font-medium mb-1.5 ${
                  isWhiteGlass ? 'text-slate-700' : 'text-slate-300'
                }`}
              >
                Earnings Source
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPayoutSource('mentor_profit')}
                  className={`py-2 px-3 rounded-xl border text-xs font-semibold transition-all ${
                    payoutSource === 'mentor_profit'
                      ? isWhiteGlass
                        ? 'wg-gold-button border-amber-400/70 text-slate-950'
                        : 'border-amber-500 bg-amber-500/15 text-amber-200'
                      : isWhiteGlass
                      ? 'wg-neu-button text-slate-600 hover:text-slate-900 border-white/60'
                      : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                  }`}
                >
                  Mentor Profit
                </button>
                <button
                  type="button"
                  onClick={() => setPayoutSource('mlm_commission')}
                  className={`py-2 px-3 rounded-xl border text-xs font-semibold transition-all ${
                    payoutSource === 'mlm_commission'
                      ? isWhiteGlass
                        ? 'bg-emerald-600 border-emerald-500 text-white shadow-sm'
                        : 'border-emerald-500 bg-emerald-500/15 text-emerald-200'
                      : isWhiteGlass
                      ? 'wg-neu-button text-slate-600 hover:text-slate-900 border-white/60'
                      : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                  }`}
                >
                  Commission Payout
                </button>
              </div>
            </div>

            {/* Payout Channel */}
            <div>
              <label
                className={`block text-xs font-medium mb-1.5 ${
                  isWhiteGlass ? 'text-slate-700' : 'text-slate-300'
                }`}
              >
                Settlement Channel
              </label>
              <select
                value={activeNetworkId}
                onChange={(e) => setWdNetwork(e.target.value)}
                className={`w-full px-3 py-2.5 rounded-xl text-xs focus:outline-none ${
                  isWhiteGlass
                    ? 'wg-input text-slate-900'
                    : 'border border-slate-700 bg-slate-900 text-white focus:border-amber-500'
                }`}
              >
                {enabledWithdrawMethods.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} (Min $
                    {Math.max(
                      platformConfig.minWithdrawalUsd,
                      m.minWithdrawalUsd || 0,
                      MENTOR_MIN_WITHDRAWAL_USD
                    )})
                  </option>
                ))}
              </select>
            </div>

            {/* Amount + Percentage Presets */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  className={`text-xs font-medium ${
                    isWhiteGlass ? 'text-slate-700' : 'text-slate-300'
                  }`}
                >
                  Amount (USD)
                </label>
                <span
                  className={`text-[11px] font-mono tabular-nums ${
                    isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                  }`}
                >
                  Min {formatUsd(minWithdrawUsd)} · Avail {formatUsd(summary.availableBalance)}
                </span>
              </div>
              <input
                type="number"
                step="0.01"
                min={minWithdrawUsd}
                required
                value={wdAmount}
                onChange={(e) => setWdAmount(e.target.value)}
                className={`w-full px-3.5 py-2.5 rounded-xl font-mono text-sm tabular-nums focus:outline-none ${
                  isWhiteGlass
                    ? 'wg-input text-slate-900 font-semibold'
                    : 'border border-slate-700 bg-slate-900 text-white focus:border-amber-500'
                }`}
              />
              <div className="grid grid-cols-4 gap-1.5 mt-2">
                {[
                  { label: '25%', mult: 0.25 },
                  { label: '50%', mult: 0.5 },
                  { label: '75%', mult: 0.75 },
                  { label: 'MAX', mult: 1 },
                ].map((pct) => (
                  <button
                    key={pct.label}
                    type="button"
                    onClick={() =>
                      setWdAmount(Math.max(0, summary.availableBalance * pct.mult).toFixed(2))
                    }
                    className={`py-1.5 rounded-lg text-[11px] font-mono font-semibold transition-colors ${
                      isWhiteGlass
                        ? 'wg-neu-button text-slate-700 hover:text-amber-800'
                        : 'border border-slate-800 bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white'
                    }`}
                  >
                    {pct.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Destination Wallet */}
            <div>
              <label
                className={`block text-xs font-medium mb-1.5 ${
                  isWhiteGlass ? 'text-slate-700' : 'text-slate-300'
                }`}
              >
                Destination Wallet / Account
              </label>
              <input
                type="text"
                required
                value={wdAddress}
                onChange={(e) => setWdAddress(e.target.value)}
                placeholder={`Enter receiving ${selectedMethod?.name || 'payout'} address`}
                className={`w-full px-3.5 py-2.5 rounded-xl font-mono text-xs focus:outline-none ${
                  isWhiteGlass
                    ? 'wg-input text-slate-900 placeholder:text-slate-500'
                    : 'border border-slate-700 bg-slate-900 text-white placeholder:text-slate-500 focus:border-amber-500'
                }`}
              />
            </div>

            {/* Optional Fee-Waiver Voucher Code */}
            <div>
              <label
                className={`flex items-center gap-1.5 text-xs font-medium mb-1.5 ${
                  isWhiteGlass ? 'text-slate-700' : 'text-slate-300'
                }`}
              >
                <Tag className={`w-3.5 h-3.5 ${isWhiteGlass ? 'text-amber-700' : 'text-amber-400'}`} />
                <span>Fee-Waiver Voucher Code (Optional)</span>
              </label>
              <input
                type="text"
                maxLength={32}
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                placeholder="e.g. MENTORZERO"
                className={`w-full px-3.5 py-2 rounded-xl font-mono text-xs uppercase focus:outline-none ${
                  isWhiteGlass
                    ? 'wg-input text-amber-800 font-semibold placeholder:text-slate-500'
                    : 'border border-slate-800 bg-slate-900 text-amber-300 placeholder:text-slate-600 focus:border-amber-500'
                }`}
              />
            </div>

            {/* Live Mentor Fee Calculation Receipt */}
            <div
              role="region"
              aria-label="Live Mentor Withdrawal Fee Calculation Receipt"
              className={`rounded-2xl overflow-hidden text-xs ${
                isWhiteGlass
                  ? 'wg-neu-inset border border-amber-300/70'
                  : 'border border-amber-500/35 bg-slate-950/90'
              }`}
            >
              <div
                className={`px-3.5 py-2.5 border-b border-dashed flex items-center justify-between gap-2 ${
                  isWhiteGlass
                    ? 'bg-amber-50/90 border-amber-300/80'
                    : 'bg-amber-500/10 border-amber-500/30'
                }`}
              >
                <span
                  className={`inline-flex items-center gap-1.5 font-semibold ${
                    isWhiteGlass ? 'text-amber-900' : 'text-amber-200'
                  }`}
                >
                  <Receipt
                    className={`w-3.5 h-3.5 ${isWhiteGlass ? 'text-amber-700' : 'text-amber-400'}`}
                  />
                  <span>Fee Calculation Receipt</span>
                </span>
                <span
                  className={`font-mono text-[11px] font-bold ${
                    isWhiteGlass ? 'text-amber-800' : 'text-amber-300'
                  }`}
                >
                  {feePercent}% Deduction
                </span>
              </div>

              <div className="p-3.5 space-y-2 font-mono tabular-nums">
                <div
                  className={`flex items-center justify-between ${
                    isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                  }`}
                >
                  <span className="font-sans">Earnings Source</span>
                  <span
                    className={`font-sans font-semibold ${
                      isWhiteGlass ? 'text-slate-800' : 'text-slate-200'
                    }`}
                  >
                    {payoutSource === 'mlm_commission' ? 'Commission Payout' : 'Mentor Profit'}
                  </span>
                </div>
                <div
                  className={`flex items-center justify-between ${
                    isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                  }`}
                >
                  <span className="font-sans">Settlement Channel</span>
                  <span className={isWhiteGlass ? 'text-slate-800' : 'text-slate-200'}>
                    {selectedMethod?.name || activeNetworkId.replace(/_/g, ' ')}
                  </span>
                </div>

                <div
                  className={`pt-2 border-t flex items-center justify-between ${
                    isWhiteGlass
                      ? 'border-slate-300/70 text-slate-700'
                      : 'border-slate-800/90 text-slate-300'
                  }`}
                >
                  <span
                    className={`font-sans ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}
                  >
                    Gross Withdrawal Amount
                  </span>
                  <span
                    className={`font-semibold ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}
                  >
                    {formatUsd(parsedAmount)}
                  </span>
                </div>

                <div
                  className={`flex items-center justify-between ${
                    isWhiteGlass ? 'text-amber-800' : 'text-amber-300'
                  }`}
                >
                  <span className="font-sans">
                    {feeBreakdown.isMentorCommissionFee
                      ? `Referral Commission Fee (${feePercent}% × ${formatUsd(parsedAmount)})`
                      : `Mentor Fee (${feePercent}% × ${formatUsd(parsedAmount)})`}
                  </span>
                  <span className="font-semibold">
                    {promoCode.trim()
                      ? `-${formatUsd(feeBreakdown.percentFeeUsd)}*`
                      : `-${formatUsd(feeBreakdown.percentFeeUsd)}`}
                  </span>
                </div>

                {feeBreakdown.flatFeeUsd > 0 && (
                  <div
                    className={`flex items-center justify-between ${
                      isWhiteGlass ? 'text-amber-700' : 'text-amber-300/90'
                    }`}
                  >
                    <span className="font-sans">Flat Network Fee</span>
                    <span>-{formatUsd(feeBreakdown.flatFeeUsd)}</span>
                  </div>
                )}

                {promoCode.trim() && (
                  <div
                    className={`flex items-center justify-between text-[11px] ${
                      isWhiteGlass ? 'text-sky-700' : 'text-sky-300'
                    }`}
                  >
                    <span className="font-sans">
                      Voucher ({promoCode.trim().toUpperCase()})
                    </span>
                    <span className="font-sans">Discount applied at submit</span>
                  </div>
                )}

                <div
                  className={`pt-2.5 border-t border-dashed flex items-baseline justify-between gap-2 ${
                    isWhiteGlass ? 'border-slate-300' : 'border-slate-700'
                  }`}
                >
                  <div>
                    <div
                      className={`font-sans font-semibold ${
                        isWhiteGlass ? 'text-slate-900' : 'text-white'
                      }`}
                    >
                      Net Payout You Receive
                    </div>
                    <div
                      className={`text-[10px] mt-0.5 ${
                        isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                      }`}
                    >
                      {formatUsd(parsedAmount)} − {formatUsd(estimatedFeeUsd)}
                    </div>
                  </div>
                  <span
                    className={`text-base font-bold ${
                      isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'
                    }`}
                  >
                    {formatUsd(estimatedNetUsd)}
                  </span>
                </div>
              </div>

              <div
                className={`px-3.5 py-2 border-t text-[11px] leading-relaxed ${
                  isWhiteGlass
                    ? 'bg-white/60 border-slate-300/60 text-slate-600'
                    : 'bg-slate-900/70 border-slate-800/80 text-slate-400'
                }`}
              >
                A{' '}
                <strong className={isWhiteGlass ? 'text-amber-800' : 'text-amber-300'}>
                  {feePercent}%
                </strong>{' '}
                {feeBreakdown.isMentorCommissionFee
                  ? 'referral commission withdrawal fee'
                  : 'mentor deduction'}{' '}
                is calculated automatically and recorded on your settlement receipt.
              </div>
            </div>

            <label
              className={`flex items-center gap-2 text-xs cursor-pointer ${
                isWhiteGlass ? 'text-slate-700' : 'text-slate-300'
              }`}
            >
              <input
                type="checkbox"
                checked={saveMethodAfter}
                onChange={(e) => setSaveMethodAfter(e.target.checked)}
                className={isWhiteGlass ? 'accent-amber-600' : ''}
              />
              <span>Save payout destination to vault accounts</span>
            </label>

            {!fridayWindow.isFriday && (
              <div
                className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                  isWhiteGlass
                    ? 'bg-amber-50 border-amber-300 text-amber-950'
                    : 'bg-amber-500/10 border-amber-500/35 text-amber-200'
                }`}
              >
                <Clock
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    isWhiteGlass ? 'text-amber-700' : 'text-amber-400'
                  }`}
                />
                <div>
                  <span
                    className={`font-semibold ${
                      isWhiteGlass ? 'text-amber-900' : 'text-amber-300'
                    }`}
                  >
                    Weekly Friday Window:
                  </span>{' '}
                  Withdrawal requests open every Friday (UTC) only. Next window:{' '}
                  <strong
                    className={`font-mono ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}
                  >
                    {fridayWindow.nextFridayLabel}
                  </strong>{' '}
                  ({fridayWindow.daysUntilFriday}d left).
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={
                submitting ||
                !fridayWindow.isFriday ||
                !summary.isVolumeUnlocked ||
                Boolean(platformConfig.withdrawalsPaused) ||
                kycBlocked ||
                enabledWithdrawMethods.length === 0
              }
              className={`w-full py-2.5 px-4 rounded-xl disabled:opacity-45 disabled:cursor-not-allowed text-xs font-semibold transition-all inline-flex items-center justify-center gap-1.5 ${
                isWhiteGlass
                  ? 'wg-gold-button text-slate-950'
                  : 'bg-amber-600 hover:bg-amber-500 text-white'
              }`}
            >
              <span>
                {submitting
                  ? 'Routing to Vault Settlement...'
                  : !fridayWindow.isFriday
                  ? `Withdrawals Open Friday (${fridayWindow.daysUntilFriday}d)`
                  : !summary.isVolumeUnlocked
                  ? 'Unlock Volume Target to Withdraw'
                  : 'Submit Settlement Withdrawal'}
              </span>
              {!submitting && fridayWindow.isFriday && summary.isVolumeUnlocked && <ArrowUpRight className="w-3.5 h-3.5" />}
            </button>
          </form>
        </div>

        {/* RIGHT: Vault Settlement Queue & History */}
        <div
          className={`lg:col-span-7 rounded-2xl p-6 space-y-4 ${
            isWhiteGlass ? 'wg-neu-card' : 'bg-[#0B111E] border border-slate-800'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h3
              className={`font-display font-semibold text-base ${
                isWhiteGlass ? 'text-slate-900' : 'text-white'
              }`}
            >
              Vault Settlement Queue ({filteredWithdrawals.length})
            </h3>
            <div
              className={`inline-flex items-center p-1 rounded-xl text-xs ${
                isWhiteGlass ? 'wg-segment' : 'bg-slate-900 border border-slate-800'
              }`}
            >
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'pending', label: 'Pending' },
                  { id: 'processed', label: 'Processed' },
                  { id: 'rejected', label: 'Rejected' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSettlementFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-lg font-medium transition-colors whitespace-nowrap shrink-0 ${
                    settlementFilter === tab.id
                      ? isWhiteGlass
                        ? 'wg-gold-button text-slate-950 font-semibold'
                        : 'bg-amber-600 text-white'
                      : isWhiteGlass
                      ? 'text-slate-600 hover:text-slate-900'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="relative">
            <Search
              className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 ${
                isWhiteGlass ? 'text-slate-500' : 'text-slate-400'
              }`}
            />
            <input
              type="text"
              value={settlementSearch}
              onChange={(e) => setSettlementSearch(e.target.value)}
              placeholder="Filter by request ID, wallet, channel, or TXID..."
              className={`w-full pl-9 pr-3 py-2 rounded-xl text-xs focus:outline-none ${
                isWhiteGlass
                  ? 'wg-input text-slate-900 placeholder:text-slate-500'
                  : 'border border-slate-800 bg-slate-900 text-white placeholder:text-slate-500 focus:border-amber-500'
              }`}
            />
          </div>

          {filteredWithdrawals.length === 0 ? (
            <div
              className={`py-10 text-center text-xs ${
                isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
              }`}
            >
              No vault settlement requests match this filter.
            </div>
          ) : (
            <div
              className={`divide-y max-h-[540px] overflow-y-auto pr-1 ${
                isWhiteGlass ? 'divide-slate-300/60' : 'divide-slate-800/80'
              }`}
            >
              {filteredWithdrawals.map((w) => {
                const isProcessed = w.status === 'approved' || w.status === 'completed';
                const isRejected = w.status === 'rejected';
                const sourceLabel =
                  w.source === 'mentor_profit'
                    ? 'Mentor Profit'
                    : w.source === 'mlm_commission'
                    ? 'Referral Commission'
                    : w.source === 'booster_capital'
                    ? 'Booster Capital'
                    : w.source === 'elite_capital'
                    ? 'Package Capital'
                    : 'Trading Profit';
                const grossUsd = Number(w.amountUsd || 0);
                const feeUsd = Number(w.feeUsd || 0);
                const discountUsd = Number(w.feeDiscountUsd || 0);
                const netUsd =
                  typeof w.netPayoutUsd === 'number'
                    ? Number(w.netPayoutUsd)
                    : Math.max(0, grossUsd - feeUsd);
                const appliedPct =
                  grossUsd > 0 ? Math.round(((feeUsd + discountUsd) / grossUsd) * 1000) / 10 : 0;
                const isExpanded = expandedReceiptId === w.id;
                return (
                  <div key={w.id} className="py-3.5 first:pt-0 last:pb-0 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`font-mono font-semibold tabular-nums text-sm ${
                            isWhiteGlass ? 'text-slate-900' : 'text-white'
                          }`}
                        >
                          {formatUsd(grossUsd)}
                        </span>
                        <span className={isWhiteGlass ? 'text-slate-400' : 'text-slate-500'}>·</span>
                        <span className={isWhiteGlass ? 'text-slate-700 font-medium' : 'text-slate-300'}>
                          {sourceLabel}
                        </span>
                        <span className={isWhiteGlass ? 'text-slate-400' : 'text-slate-500'}>·</span>
                        <span
                          className={`font-mono ${
                            isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                          }`}
                        >
                          {w.network.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 font-semibold whitespace-nowrap shrink-0 ${
                          isProcessed
                            ? isWhiteGlass
                              ? 'text-emerald-700'
                              : 'text-emerald-400'
                            : isRejected
                            ? isWhiteGlass
                              ? 'text-red-700'
                              : 'text-red-400'
                            : isWhiteGlass
                            ? 'text-amber-800'
                            : 'text-amber-300'
                        }`}
                      >
                        {isProcessed ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : isRejected ? (
                          <XCircle className="w-3.5 h-3.5" />
                        ) : (
                          <Clock className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {isProcessed
                            ? 'Processed'
                            : isRejected
                            ? 'Rejected (Refunded)'
                            : 'Pending Settlement'}
                        </span>
                      </span>
                    </div>

                    {/* Inline Fee Receipt Breakdown Strip */}
                    <div
                      className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl text-[11px] font-mono tabular-nums ${
                        isWhiteGlass
                          ? 'wg-neu-inset text-slate-700'
                          : 'bg-slate-950/70 border border-slate-800/90'
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <span className={isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}>
                          Gross{' '}
                          <strong className={isWhiteGlass ? 'text-slate-900' : 'text-white'}>
                            {formatUsd(grossUsd)}
                          </strong>
                        </span>
                        <span className={isWhiteGlass ? 'text-amber-800' : 'text-amber-300'}>
                          Fee ({appliedPct > 0 ? `${appliedPct}%` : '0%'}): -{formatUsd(feeUsd)}
                        </span>
                        {discountUsd > 0 && (
                          <span className={isWhiteGlass ? 'text-sky-700' : 'text-sky-300'}>
                            Saved: +{formatUsd(discountUsd)}
                          </span>
                        )}
                        <span
                          className={`font-semibold ${
                            isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'
                          }`}
                        >
                          Net: {formatUsd(netUsd)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setExpandedReceiptId(isExpanded ? null : w.id)}
                        className={`inline-flex items-center gap-1 font-sans font-semibold shrink-0 whitespace-nowrap ${
                          isWhiteGlass
                            ? 'text-amber-800 hover:text-amber-900'
                            : 'text-amber-400 hover:text-amber-300'
                        }`}
                      >
                        <Receipt className="w-3 h-3" />
                        <span>{isExpanded ? 'Hide Receipt' : 'Receipt'}</span>
                        {isExpanded ? (
                          <ChevronUp className="w-3 h-3" />
                        ) : (
                          <ChevronDown className="w-3 h-3" />
                        )}
                      </button>
                    </div>

                    {isExpanded && (
                      <div
                        className={`rounded-xl border border-dashed p-3.5 space-y-1.5 text-[11px] font-mono tabular-nums ${
                          isWhiteGlass
                            ? 'border-amber-400/80 bg-amber-50/55 text-slate-700'
                            : 'border-amber-500/35 bg-slate-950/95'
                        }`}
                      >
                        <div
                          className={`flex items-center justify-between pb-1.5 border-b ${
                            isWhiteGlass
                              ? 'border-slate-300/80 text-slate-600'
                              : 'border-slate-800 text-slate-400'
                          }`}
                        >
                          <span
                            className={`font-sans font-semibold ${
                              isWhiteGlass ? 'text-amber-900' : 'text-amber-200'
                            }`}
                          >
                            Settlement Fee Receipt
                          </span>
                          <span>ID: {w.id}</span>
                        </div>
                        <div
                          className={`flex items-center justify-between ${
                            isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                          }`}
                        >
                          <span className="font-sans">Requested Source</span>
                          <span
                            className={`font-sans font-medium ${
                              isWhiteGlass ? 'text-slate-800' : 'text-slate-200'
                            }`}
                          >
                            {sourceLabel}
                          </span>
                        </div>
                        <div
                          className={`flex items-center justify-between ${
                            isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                          }`}
                        >
                          <span className="font-sans">Gross Amount</span>
                          <span className={isWhiteGlass ? 'text-slate-900 font-semibold' : 'text-white'}>
                            {formatUsd(grossUsd)}
                          </span>
                        </div>
                        <div
                          className={`flex items-center justify-between ${
                            isWhiteGlass ? 'text-amber-800' : 'text-amber-300'
                          }`}
                        >
                          <span className="font-sans">
                            Fee Deduction ({appliedPct}%{discountUsd > 0 ? ' pre-voucher' : ''})
                          </span>
                          <span>-{formatUsd(feeUsd + discountUsd)}</span>
                        </div>
                        {discountUsd > 0 && (
                          <div
                            className={`flex items-center justify-between ${
                              isWhiteGlass ? 'text-sky-700' : 'text-sky-300'
                            }`}
                          >
                            <span className="font-sans">
                              Voucher Credit {w.promoCode ? `(${w.promoCode})` : ''}
                            </span>
                            <span>+{formatUsd(discountUsd)}</span>
                          </div>
                        )}
                        <div
                          className={`flex items-center justify-between pt-1.5 border-t border-dashed font-bold text-xs ${
                            isWhiteGlass ? 'border-slate-300' : 'border-slate-700'
                          }`}
                        >
                          <span
                            className={`font-sans ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}
                          >
                            Final Net Payout
                          </span>
                          <span className={isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'}>
                            {formatUsd(netUsd)}
                          </span>
                        </div>
                        <div
                          className={`pt-1 break-all ${
                            isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                          }`}
                        >
                          Destination: {w.destinationAddress}
                        </div>
                      </div>
                    )}

                    <div
                      className={`flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono ${
                        isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                      }`}
                    >
                      <span className="truncate max-w-xs">To: {w.destinationAddress}</span>
                      <span className="tabular-nums">{formatTimestamp(w.createdAt)}</span>
                    </div>

                    {w.adminNote && (
                      <div
                        className={`flex items-center justify-between gap-2 text-[11px] px-3 py-1.5 rounded-xl border ${
                          isWhiteGlass
                            ? 'bg-white/75 border-slate-300/70 text-slate-700'
                            : 'text-slate-300 bg-slate-900/70 border-slate-800'
                        }`}
                      >
                        <span className="truncate font-mono">Settlement Ref: {w.adminNote}</span>
                        <button
                          type="button"
                          onClick={() => copyValue(`tx-${w.id}`, w.adminNote)}
                          className={`inline-flex items-center gap-1 shrink-0 font-medium ${
                            isWhiteGlass
                              ? 'text-amber-800 hover:text-amber-900'
                              : 'text-amber-400 hover:text-amber-300'
                          }`}
                        >
                          {copiedKey === `tx-${w.id}` ? (
                            <Check
                              className={`w-3 h-3 ${
                                isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'
                              }`}
                            />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>{copiedKey === `tx-${w.id}` ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Integrated Earned Commissions Tracker */}
      <div
        className={`rounded-2xl p-6 space-y-4 ${
          isWhiteGlass ? 'wg-neu-card' : 'bg-[#0B111E] border border-slate-800'
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3
              className={`font-display font-semibold text-base flex items-center gap-2 ${
                isWhiteGlass ? 'text-slate-900' : 'text-white'
              }`}
            >
              <Award className={`w-4 h-4 ${isWhiteGlass ? 'text-amber-700' : 'text-amber-400'}`} />
              <span>Earned Commissions Tracker ({filteredCommissions.length})</span>
            </h3>
            <p className={`text-xs mt-0.5 ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
              Live ledger of Mentor Override (+{mentorRatePct}%) and 3-tier referral commissions credited into your withdrawable Income Vault.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className={`inline-flex flex-wrap items-center p-1 rounded-xl text-xs ${
                isWhiteGlass ? 'wg-segment' : 'bg-slate-900 border border-slate-800'
              }`}
            >
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'mentor', label: 'Override' },
                  { id: 'level1', label: 'L1' },
                  { id: 'level2', label: 'L2' },
                  { id: 'level3', label: 'L3' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCommFilter(opt.id)}
                  className={`px-2.5 py-1 rounded-lg font-medium transition-colors whitespace-nowrap shrink-0 ${
                    commFilter === opt.id
                      ? isWhiteGlass
                        ? 'wg-gold-button text-slate-950 font-semibold'
                        : 'bg-amber-600 text-white'
                      : isWhiteGlass
                      ? 'text-slate-600 hover:text-slate-900'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-56">
              <Search
                className={`w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 ${
                  isWhiteGlass ? 'text-slate-500' : 'text-slate-400'
                }`}
              />
              <input
                type="text"
                value={commSearch}
                onChange={(e) => setCommSearch(e.target.value)}
                placeholder="Search investor..."
                className={`w-full pl-8 pr-3 py-1.5 rounded-xl text-xs focus:outline-none ${
                  isWhiteGlass
                    ? 'wg-input text-slate-900 placeholder:text-slate-500'
                    : 'border border-slate-800 bg-slate-900 text-white placeholder:text-slate-500 focus:border-amber-500'
                }`}
              />
            </div>
          </div>
        </div>

        {/* Per-Tier Commission Summary Bar */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div
            className={`rounded-xl px-3.5 py-2.5 flex items-center justify-between ${
              isWhiteGlass
                ? 'wg-neu-inset border border-amber-300/70'
                : 'border border-amber-500/25 bg-slate-950/60'
            }`}
          >
            <span className={isWhiteGlass ? 'text-amber-800 font-medium' : 'text-amber-300'}>
              Mentor Override
            </span>
            <span
              className={`font-mono font-bold tabular-nums ${
                isWhiteGlass ? 'text-amber-900' : 'text-amber-400'
              }`}
            >
              {formatUsd(summary.mentorOverrideUsd)}
            </span>
          </div>
          <div
            className={`rounded-xl px-3.5 py-2.5 flex items-center justify-between ${
              isWhiteGlass ? 'wg-neu-inset' : 'border border-slate-800 bg-slate-950/60'
            }`}
          >
            <span className={isWhiteGlass ? 'text-slate-600 font-medium' : 'text-slate-400'}>
              L1 ({platformConfig.mlmRates.level1}%)
            </span>
            <span
              className={`font-mono font-bold tabular-nums ${
                isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'
              }`}
            >
              {formatUsd(summary.level1Usd)}
            </span>
          </div>
          <div
            className={`rounded-xl px-3.5 py-2.5 flex items-center justify-between ${
              isWhiteGlass ? 'wg-neu-inset' : 'border border-slate-800 bg-slate-950/60'
            }`}
          >
            <span className={isWhiteGlass ? 'text-slate-600 font-medium' : 'text-slate-400'}>
              L2 ({platformConfig.mlmRates.level2}%)
            </span>
            <span
              className={`font-mono font-bold tabular-nums ${
                isWhiteGlass ? 'text-sky-700' : 'text-sky-400'
              }`}
            >
              {formatUsd(summary.level2Usd)}
            </span>
          </div>
          <div
            className={`rounded-xl px-3.5 py-2.5 flex items-center justify-between ${
              isWhiteGlass ? 'wg-neu-inset' : 'border border-slate-800 bg-slate-950/60'
            }`}
          >
            <span className={isWhiteGlass ? 'text-slate-600 font-medium' : 'text-slate-400'}>
              L3 ({platformConfig.mlmRates.level3}%)
            </span>
            <span
              className={`font-mono font-bold tabular-nums ${
                isWhiteGlass ? 'text-slate-900' : 'text-slate-200'
              }`}
            >
              {formatUsd(summary.level3Usd)}
            </span>
          </div>
        </div>

        {filteredCommissions.length === 0 ? (
          <div
            className={`py-8 text-center text-xs ${
              isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
            }`}
          >
            No commission credits match your filter yet. Commissions credit automatically whenever your referred investors fund trading packages.
          </div>
        ) : (
          <div
            className={`overflow-x-auto rounded-xl ${
              isWhiteGlass ? 'border border-slate-300/60 bg-white/55' : ''
            }`}
          >
            <table className="w-full text-left text-xs">
              <thead
                className={`border-b ${
                  isWhiteGlass
                    ? 'wg-table-head border-slate-300/70 text-slate-600'
                    : 'bg-slate-900/80 border-slate-800 text-slate-400'
                }`}
              >
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Commission Type</th>
                  <th className="py-2.5 px-4 font-semibold">From Investor</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Package Volume</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Rate</th>
                  <th className="py-2.5 px-4 font-semibold">Date</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Credited</th>
                </tr>
              </thead>
              <tbody
                className={`divide-y ${
                  isWhiteGlass ? 'divide-slate-300/50' : 'divide-slate-800/80'
                }`}
              >
                {filteredCommissions.slice(0, 25).map((c) => (
                  <tr
                    key={c.id}
                    className={`transition-colors ${
                      isWhiteGlass ? 'hover:bg-white/75' : 'hover:bg-slate-900/40'
                    }`}
                  >
                    <td className="py-3 px-4 font-medium">
                      <span
                        className={
                          c.commissionType === 'mentor'
                            ? isWhiteGlass
                              ? 'text-amber-800 font-semibold'
                              : 'text-amber-300'
                            : isWhiteGlass
                            ? 'text-slate-800'
                            : 'text-slate-200'
                        }
                      >
                        {c.commissionType === 'mentor'
                          ? 'Mentor Override Bonus'
                          : `Level ${c.level} Referral`}
                      </span>
                    </td>
                    <td
                      className={`py-3 px-4 font-medium ${
                        isWhiteGlass ? 'text-slate-900' : 'text-white'
                      }`}
                    >
                      {c.fromName}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono tabular-nums ${
                        isWhiteGlass ? 'text-slate-700' : 'text-slate-300'
                      }`}
                    >
                      {formatUsd(c.investmentAmount)}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono tabular-nums ${
                        isWhiteGlass ? 'text-slate-700' : 'text-slate-300'
                      }`}
                    >
                      {c.ratePercent}%
                    </td>
                    <td
                      className={`py-3 px-4 font-mono tabular-nums ${
                        isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                      }`}
                    >
                      {formatTimestamp(c.createdAt)}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono font-semibold tabular-nums ${
                        isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'
                      }`}
                    >
                      +{formatUsd(c.commissionUsd)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
