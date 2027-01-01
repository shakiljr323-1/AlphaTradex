import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpDown,
  Bell,
  Building2,
  CheckCircle2,
  ChevronDown,
  Coins,
  CreditCard,
  Gift,
  Lock,
  ShieldCheck,
  Wallet,
  Zap,
} from 'lucide-react';
import {
  DEFAULT_EXCHANGER_CONFIG,
  DEFAULT_PREVIEW_CORRIDORS,
  ExchangeAsset,
  resolveExchangerAssets,
} from '../constants/exchangerAssets';
import { usePlatform } from '../context/PlatformContext';
import { ExchangerCategoryId } from '../types/platform';
import { ExchangerBrandLogo } from './ExchangerBrandLogos';

interface CategoryDefinition {
  id: ExchangerCategoryId;
  index: string;
  title: string;
  subtitle: string;
  description: string;
  settlementTag: string;
  accentTone: 'gold' | 'emerald';
  Icon: React.ComponentType<{ className?: string }>;
}

const EXCHANGE_CATEGORIES: CategoryDefinition[] = [
  {
    id: 'e-wallets',
    index: '01',
    title: 'E-Wallets',
    subtitle: 'Skrill · Neteller · PayPal · Payoneer · Wise',
    description:
      'Bridge global digital wallets into stablecoins, crypto, or cross-wallet balances with verified counterparty escrow.',
    settlementTag: 'Automated Wallet Rail',
    accentTone: 'gold',
    Icon: Wallet,
  },
  {
    id: 'crypto',
    index: '02',
    title: 'Crypto & Stablecoins',
    subtitle: 'USDT (TRC20/ERC20) · BTC · ETH · SOL · BNB',
    description:
      'Direct multi-chain settlement across major Layer-1 networks and dollar-pegged liquidity rails with real-time confirmation.',
    settlementTag: 'Multi-Chain Settlement',
    accentTone: 'emerald',
    Icon: Coins,
  },
  {
    id: 'gift-cards',
    index: '03',
    title: 'Global Gift Cards',
    subtitle: 'Amazon · Apple/iTunes · Steam · Google Play · Razer Gold',
    description:
      'Instant code verification and high-yield conversion from global retail and gaming vouchers into spendable USDT or wallet funds.',
    settlementTag: 'Instant Code Audit',
    accentTone: 'gold',
    Icon: Gift,
  },
  {
    id: 'instant-payouts',
    index: '04',
    title: 'Instant Payouts',
    subtitle: 'Virtual Visa/Mastercard · Local Bank · Mobile Banking',
    description:
      'Issue reloadable virtual cards or settle directly to domestic bank accounts and mobile money wallets around the clock.',
    settlementTag: 'Direct Off-Ramp Rail',
    accentTone: 'emerald',
    Icon: CreditCard,
  },
];

const TRUST_HIGHLIGHTS = [
  {
    title: 'Zero Hidden Fees',
    metric: '0.00% Concealed Spread',
    description:
      'Every indicative quote displays the exact settlement amount before confirmation—no surprise conversion surcharges or backend deductions.',
    accent: 'gold' as const,
    Icon: ShieldCheck,
  },
  {
    title: 'Automated Escrow Protection',
    metric: '100% Dual-Leg Verification',
    description:
      'Counterparty balances and voucher codes clear inside an automated escrow vault before final release, eliminating chargeback and settlement risk.',
    accent: 'emerald' as const,
    Icon: Lock,
  },
  {
    title: '24/7 Instant Liquidity',
    metric: 'Always-On Multi-Rail Depth',
    description:
      'Dedicated institutional reserves bridge e-wallets, stablecoins, global gift cards, and local payout corridors continuously without banking-hour delays.',
    accent: 'gold' as const,
    Icon: Zap,
  },
];

const WAITLIST_STORAGE_KEY = 'atx_exchanger_waitlist_v1';

interface SavedWaitlistState {
  email: string;
  preferredCategory: string;
  registeredAtIso: string;
}

interface LiveQuoteTicket {
  refId: string;
  sendAmount: string;
  sendName: string;
  receiveAmount: string;
  receiveName: string;
  feePercent: number;
  createdAt: string;
}

const AssetVectorMark: React.FC<{ asset: ExchangeAsset; size?: 'sm' | 'md' }> = ({
  asset,
  size = 'md',
}) => <ExchangerBrandLogo assetId={asset.id} size={size} />;

function formatAssetAmount(amount: number, asset: ExchangeAsset): string {
  if (!Number.isFinite(amount) || amount <= 0) return '0.00';
  if (asset.usdRate >= 1000) return amount.toFixed(6);
  if (asset.usdRate >= 50) return amount.toFixed(4);
  return amount.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatIndicativeRate(
  from: ExchangeAsset,
  to: ExchangeAsset,
  feePercent = 0
): string {
  const netMultiplier = Math.max(0, 1 - feePercent / 100);
  const ratio = (from.usdRate / to.usdRate) * netMultiplier;
  const formatted =
    ratio >= 100
      ? ratio.toLocaleString(undefined, { maximumFractionDigits: 2 })
      : ratio >= 1
      ? ratio.toFixed(4)
      : ratio.toFixed(6);
  return `1 ${from.ticker} ≈ ${formatted} ${to.ticker}`;
}

export interface MultiCurrencyExchangerViewProps {
  compactPreview?: boolean;
  onOpenFullPage?: () => void;
}

export const MultiCurrencyExchangerView: React.FC<MultiCurrencyExchangerViewProps> = ({
  compactPreview = false,
  onOpenFullPage,
}) => {
  const { authUser, userProfile, platformConfig } = usePlatform();

  const exchangerConfig = platformConfig.exchangerConfig || DEFAULT_EXCHANGER_CONFIG;
  const deskStatus = exchangerConfig.status || 'soon';
  const isLiveMode = deskStatus === 'live';
  const isMaintenanceMode = deskStatus === 'maintenance';
  const globalFeePercent = Math.max(0, Number(exchangerConfig.globalFeePercent) || 0);

  const resolvedAssets = useMemo(() => {
    const all = resolveExchangerAssets(exchangerConfig);
    const enabledOnly = all.filter((a) => a.enabled);
    return enabledOnly.length >= 2 ? enabledOnly : all;
  }, [exchangerConfig]);

  const [sendAssetId, setSendAssetId] = useState<string>('usdt-trc20');
  const [receiveAssetId, setReceiveAssetId] = useState<string>('paypal');
  const [sendAmountStr, setSendAmountStr] = useState<string>('500');
  const [activeCategoryFilter, setActiveCategoryFilter] = useState<'all' | ExchangerCategoryId>(
    'all'
  );
  const [openSelector, setOpenSelector] = useState<'send' | 'receive' | null>(null);
  const [selectorFilter, setSelectorFilter] = useState<'all' | ExchangerCategoryId>('all');
  const [liveTicket, setLiveTicket] = useState<LiveQuoteTicket | null>(null);

  // Waitlist form state
  const [waitlistEmail, setWaitlistEmail] = useState<string>('');
  const [waitlistCategory, setWaitlistCategory] = useState<'all' | ExchangerCategoryId>('all');
  const [waitlistSubmitting, setWaitlistSubmitting] = useState(false);
  const [waitlistError, setWaitlistError] = useState<string | null>(null);
  const [savedWaitlist, setSavedWaitlist] = useState<SavedWaitlistState | null>(() => {
    try {
      const raw = localStorage.getItem(WAITLIST_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as SavedWaitlistState;
      return parsed?.email ? parsed : null;
    } catch {
      return null;
    }
  });

  const waitlistInputRef = useRef<HTMLInputElement | null>(null);
  const waitlistSectionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const knownEmail = userProfile?.email || authUser?.email || '';
    if (knownEmail && !waitlistEmail && !savedWaitlist) {
      setWaitlistEmail(knownEmail);
    }
  }, [userProfile?.email, authUser?.email, waitlistEmail, savedWaitlist]);

  const assetMap = useMemo(() => {
    const map = new Map<string, ExchangeAsset>();
    resolvedAssets.forEach((a) => map.set(a.id, a));
    return map;
  }, [resolvedAssets]);

  const sendAsset = assetMap.get(sendAssetId) || resolvedAssets[0];
  const receiveAsset =
    assetMap.get(receiveAssetId) ||
    resolvedAssets.find((a) => a.id !== sendAsset.id) ||
    resolvedAssets[0];

  const numericSendAmount = useMemo(() => {
    const parsed = parseFloat(sendAmountStr);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }, [sendAmountStr]);

  const effectiveFeePercent = useMemo(() => {
    const combined = globalFeePercent + (sendAsset.feePercent || 0) + (receiveAsset.feePercent || 0);
    return Math.min(25, Math.max(0, Number(combined.toFixed(2))));
  }, [globalFeePercent, sendAsset.feePercent, receiveAsset.feePercent]);

  const usdEquivalent = numericSendAmount * sendAsset.usdRate;
  const netUsdAfterFee = Math.max(0, usdEquivalent * (1 - effectiveFeePercent / 100));
  const estimatedReceive = receiveAsset.usdRate > 0 ? netUsdAfterFee / receiveAsset.usdRate : 0;

  const isAmountWithinLimits =
    usdEquivalent >= sendAsset.minUsd && usdEquivalent <= sendAsset.maxUsd;

  const handleSwapDirection = () => {
    setSendAssetId(receiveAsset.id);
    setReceiveAssetId(sendAsset.id);
    setOpenSelector(null);
    setLiveTicket(null);
  };

  const handleSelectAsset = (side: 'send' | 'receive', assetId: string) => {
    if (side === 'send') {
      if (assetId === receiveAsset.id) {
        setReceiveAssetId(sendAsset.id);
      }
      setSendAssetId(assetId);
    } else {
      if (assetId === sendAsset.id) {
        setSendAssetId(receiveAsset.id);
      }
      setReceiveAssetId(assetId);
    }
    setOpenSelector(null);
    setLiveTicket(null);
  };

  const handleLoadCorridor = (fromId: string, toId: string) => {
    setSendAssetId(fromId);
    setReceiveAssetId(toId);
    const from = assetMap.get(fromId);
    if (from) {
      if (from.usdRate >= 10000) setSendAmountStr('0.05');
      else if (from.usdRate >= 1000) setSendAmountStr('0.25');
      else if (from.usdRate >= 100) setSendAmountStr('2.5');
      else setSendAmountStr('500');
    }
    setOpenSelector(null);
    setLiveTicket(null);
  };

  const handleJumpToWaitlist = () => {
    waitlistSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => {
      waitlistInputRef.current?.focus();
    }, 350);
  };

  const handleCreateLiveQuote = () => {
    if (!isLiveMode || numericSendAmount <= 0 || !isAmountWithinLimits) return;
    const refId = `ATX-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    setLiveTicket({
      refId,
      sendAmount: formatAssetAmount(numericSendAmount, sendAsset),
      sendName: sendAsset.name,
      receiveAmount: formatAssetAmount(estimatedReceive, receiveAsset),
      receiveName: receiveAsset.name,
      feePercent: effectiveFeePercent,
      createdAt: new Date().toLocaleTimeString(),
    });
  };

  const handleWaitlistSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setWaitlistError(null);
    const cleanEmail = waitlistEmail.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

    if (!cleanEmail || !emailRegex.test(cleanEmail)) {
      setWaitlistError('Please enter a valid email address to receive launch priority.');
      return;
    }

    setWaitlistSubmitting(true);
    const preferredPair = `${sendAsset.name} -> ${receiveAsset.name}`;

    try {
      const response = await fetch('/api/exchanger/waitlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          preferredCategory: waitlistCategory,
          preferredPair,
        }),
      });

      if (!response.ok) {
        const errBody = (await response.json().catch(() => ({}))) as { error?: string };
        if (response.status === 400 && errBody.error) {
          setWaitlistError(errBody.error);
          setWaitlistSubmitting(false);
          return;
        }
      }

      const confirmed: SavedWaitlistState = {
        email: cleanEmail,
        preferredCategory: waitlistCategory,
        registeredAtIso: new Date().toISOString(),
      };
      localStorage.setItem(WAITLIST_STORAGE_KEY, JSON.stringify(confirmed));
      setSavedWaitlist(confirmed);
    } catch {
      const confirmed: SavedWaitlistState = {
        email: cleanEmail,
        preferredCategory: waitlistCategory,
        registeredAtIso: new Date().toISOString(),
      };
      localStorage.setItem(WAITLIST_STORAGE_KEY, JSON.stringify(confirmed));
      setSavedWaitlist(confirmed);
    } finally {
      setWaitlistSubmitting(false);
    }
  };

  const visibleCorridors = useMemo(() => {
    const activeCorridors = DEFAULT_PREVIEW_CORRIDORS.filter(
      (c) => assetMap.has(c.fromId) && assetMap.has(c.toId)
    );
    const base =
      activeCategoryFilter === 'all'
        ? activeCorridors
        : activeCorridors.filter((c) => {
            const from = assetMap.get(c.fromId);
            const to = assetMap.get(c.toId);
            return (
              c.category === activeCategoryFilter ||
              from?.category === activeCategoryFilter ||
              to?.category === activeCategoryFilter
            );
          });
    return compactPreview ? base.slice(0, 4) : base;
  }, [activeCategoryFilter, assetMap, compactPreview]);

  const selectorAssets = useMemo(() => {
    if (selectorFilter === 'all') return resolvedAssets;
    return resolvedAssets.filter((a) => a.category === selectorFilter);
  }, [selectorFilter, resolvedAssets]);

  const quickUsdPresets = [100, 500, 1000, 5000];

  const applyUsdPreset = (targetUsd: number) => {
    const units = targetUsd / sendAsset.usdRate;
    if (sendAsset.usdRate >= 10000) setSendAmountStr(units.toFixed(5));
    else if (sendAsset.usdRate >= 100) setSendAmountStr(units.toFixed(3));
    else setSendAmountStr(String(Math.round(units)));
    setLiveTicket(null);
  };

  return (
    <section
      aria-label="Alphatrdx.com Multi-Currency and E-Wallet Exchanger"
      className="relative overflow-hidden rounded-3xl border border-amber-400/20 bg-[#070C17]/88 backdrop-blur-2xl shadow-[0_24px_80px_rgba(2,6,23,0.72)]"
    >
      {/* Subtle ambient gold + emerald mesh lighting */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 -left-24 h-80 w-80 rounded-full bg-amber-500/10 blur-[110px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-32 -right-24 h-80 w-80 rounded-full bg-emerald-500/10 blur-[110px]"
      />

      <div className="relative z-10 p-6 sm:p-8 lg:p-10 space-y-10">
        {isMaintenanceMode && (
          <div className="rounded-2xl border border-rose-500/40 bg-rose-950/35 px-4 py-3.5 flex items-start gap-3 text-xs sm:text-sm text-rose-100">
            <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-display font-semibold text-white">
                Exchanger Desk Temporarily Paused
              </div>
              <p className="text-rose-200/85 mt-0.5">
                {exchangerConfig.maintenanceMessage ||
                  'Liquidity corridors are undergoing scheduled escrow maintenance. Quote preview remains accessible.'}
              </p>
            </div>
          </div>
        )}

        {/* TOP HERO SPLIT: Institutional Proposition + Interactive Currency Selector */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Left Column: Value Proposition & Trust Pillars */}
          <div className="lg:col-span-7 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono text-amber-300/90">
                <span>{platformConfig.companyName} Institutional Desk</span>
                <span aria-hidden="true" className="text-slate-600">
                  ·
                </span>
                <span className="text-emerald-300/90">Multi-Currency &amp; E-Wallet Exchanger</span>
                <span aria-hidden="true" className="text-slate-600">
                  ·
                </span>
                <span
                  className={
                    isLiveMode
                      ? 'text-emerald-300 font-semibold'
                      : isMaintenanceMode
                      ? 'text-rose-300 font-semibold'
                      : 'text-slate-400'
                  }
                >
                  {isLiveMode
                    ? 'Live Settlement Active'
                    : isMaintenanceMode
                    ? 'Maintenance Window'
                    : 'Pre-Launch Preview'}
                </span>
              </div>

              <h2 className="font-display font-bold text-3xl sm:text-4xl lg:text-[2.65rem] leading-[1.16] tracking-tight text-white text-balance">
                Swap Between{' '}
                <span className="bg-gradient-to-r from-amber-200 via-amber-400 to-yellow-500 bg-clip-text text-transparent">
                  E-Wallets, Crypto &amp; Gift Cards
                </span>{' '}
                in Seconds.
              </h2>

              <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
                {isLiveMode
                  ? 'Unified institutional liquidity desk live on '
                  : 'One unified institutional liquidity desk coming soon to '}
                <span className="text-white font-medium">Alphatrdx.com</span>. Seamlessly convert
                between Skrill, Neteller, PayPal, Payoneer, Wise, major cryptocurrencies, global gift
                cards, and instant virtual card or bank payouts—protected by automated escrow.
              </p>
            </div>

            {/* Key Corridor Snapshot Metrics */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
              {TRUST_HIGHLIGHTS.map(({ title, metric, description, accent, Icon }) => (
                <motion.div
                  key={title}
                  whileHover={{ y: -3 }}
                  transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                  className="rounded-2xl border border-white/[0.08] bg-[#0B1222]/80 backdrop-blur-xl p-4 space-y-2.5 hover:border-amber-400/35 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center border ${
                        accent === 'gold'
                          ? 'bg-amber-500/10 border-amber-400/30 text-amber-300'
                          : 'bg-emerald-500/10 border-emerald-400/30 text-emerald-300'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <span
                      className={`text-[11px] font-mono ${
                        accent === 'gold' ? 'text-amber-300/90' : 'text-emerald-300/90'
                      }`}
                    >
                      {metric}
                    </span>
                  </div>
                  <h3 className="font-display font-semibold text-sm text-white">{title}</h3>
                  <p className="text-xs text-slate-400 leading-relaxed">{description}</p>
                </motion.div>
              ))}
            </div>

            {/* Secondary Action Strip */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              {exchangerConfig.waitlistEnabled !== false && (
                <button
                  type="button"
                  onClick={handleJumpToWaitlist}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 via-amber-500 to-emerald-500 hover:from-amber-400 hover:to-emerald-400 text-slate-950 font-semibold text-sm transition-all shadow-[0_10px_28px_rgba(245,158,11,0.28)] whitespace-nowrap shrink-0"
                >
                  <Bell className="w-4 h-4" />
                  <span>{isLiveMode ? 'Get VIP Corridor Alerts' : 'Notify Me at Launch'}</span>
                </button>
              )}

              {compactPreview && onOpenFullPage && (
                <button
                  type="button"
                  onClick={onOpenFullPage}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-white/15 bg-white/[0.04] hover:bg-white/[0.08] hover:border-amber-400/45 text-slate-200 hover:text-white font-medium text-sm transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Explore All 4 Exchange Rails</span>
                  <ArrowRight className="w-4 h-4 text-amber-300" />
                </button>
              )}
            </div>
          </div>

          {/* Right Column: Interactive Currency Selector Terminal */}
          <div className="lg:col-span-5 flex flex-col">
            <div className="flex-1 rounded-2xl border border-amber-400/25 bg-[#0A101F]/92 backdrop-blur-2xl p-5 sm:p-6 flex flex-col justify-between space-y-5 shadow-[0_18px_50px_rgba(0,0,0,0.45)] relative">
              {/* Terminal Header */}
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/[0.07]">
                <div>
                  <h3 className="font-display font-semibold text-base text-white">
                    {isLiveMode ? 'Instant Swap Desk' : 'Instant Swap Preview'}
                  </h3>
                  <p className="text-xs text-slate-400">
                    {isLiveMode
                      ? 'Live desk rates · Automated multi-sig escrow settlement'
                      : 'Interactive quote simulator · Execution unlocks at launch'}
                  </p>
                </div>
                <span
                  className={`font-mono text-[11px] font-semibold px-2.5 py-1 rounded-lg whitespace-nowrap shrink-0 border ${
                    isLiveMode
                      ? 'text-emerald-200 border-emerald-400/50 bg-emerald-500/15 shadow-[0_0_14px_rgba(16,185,129,0.28)]'
                      : isMaintenanceMode
                      ? 'text-rose-200 border-rose-400/45 bg-rose-500/15'
                      : 'text-amber-300 border-amber-400/35 bg-amber-500/10'
                  }`}
                >
                  {isLiveMode ? 'LIVE DESK' : isMaintenanceMode ? 'PAUSED' : 'PREVIEW MODE'}
                </span>
              </div>

              {/* YOU SEND */}
              <div className="space-y-3">
                <div className="rounded-xl border border-white/[0.08] bg-[#060A14]/90 p-4 space-y-3 focus-within:border-amber-400/45 transition-colors">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>You Send</span>
                    <div className="flex items-center gap-1.5">
                      {quickUsdPresets.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => applyUsdPreset(preset)}
                          className="px-1.5 py-0.5 rounded bg-white/[0.04] hover:bg-amber-500/20 text-[11px] font-mono text-slate-300 hover:text-amber-200 transition-colors tabular-nums"
                        >
                          ${preset >= 1000 ? `${preset / 1000}k` : preset}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={sendAmountStr}
                      onChange={(e) => {
                        setSendAmountStr(e.target.value);
                        if (liveTicket) setLiveTicket(null);
                      }}
                      aria-label="Send amount"
                      className="w-full min-w-0 bg-transparent text-2xl font-mono font-bold text-white tabular-nums focus:outline-none"
                      placeholder="0.00"
                    />

                    <button
                      type="button"
                      onClick={() => {
                        setSelectorFilter('all');
                        setOpenSelector(openSelector === 'send' ? null : 'send');
                      }}
                      className="inline-flex items-center gap-2.5 pl-2 pr-3 py-1.5 rounded-xl border border-white/12 bg-white/[0.04] hover:bg-white/[0.08] hover:border-amber-400/45 transition-colors shrink-0"
                    >
                      <AssetVectorMark asset={sendAsset} size="sm" />
                      <div className="text-left">
                        <div className="text-xs font-semibold text-white whitespace-nowrap">
                          {sendAsset.name}
                        </div>
                        <div className="text-[10px] text-slate-400 whitespace-nowrap">
                          {sendAsset.networkOrRail}
                        </div>
                      </div>
                      <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 tabular-nums">
                    <span>
                      ≈ $
                      {usdEquivalent.toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}{' '}
                      USD
                    </span>
                    <span className={!isAmountWithinLimits && numericSendAmount > 0 ? 'text-rose-300' : ''}>
                      Limits: ${sendAsset.minUsd.toLocaleString()}–${sendAsset.maxUsd.toLocaleString()}
                    </span>
                  </div>
                </div>

                {/* Swap Direction Toggle */}
                <div className="flex justify-center -my-1.5 relative z-10">
                  <button
                    type="button"
                    onClick={handleSwapDirection}
                    aria-label="Swap send and receive currencies"
                    className="w-9 h-9 rounded-xl border border-amber-400/40 bg-[#0E1629] hover:bg-amber-500/20 text-amber-300 flex items-center justify-center shadow-lg transition-transform duration-200 hover:rotate-180"
                  >
                    <ArrowUpDown className="w-4 h-4" />
                  </button>
                </div>

                {/* YOU RECEIVE */}
                <div className="rounded-xl border border-white/[0.08] bg-[#060A14]/90 p-4 space-y-3">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>Estimated Receive</span>
                    <span className="font-mono text-emerald-300/90">
                      {effectiveFeePercent === 0
                        ? '0.00% Hidden Fee'
                        : `${effectiveFeePercent.toFixed(2)}% Desk Fee`}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <div className="text-2xl font-mono font-bold text-emerald-300 tabular-nums truncate">
                      {formatAssetAmount(estimatedReceive, receiveAsset)}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setSelectorFilter('all');
                        setOpenSelector(openSelector === 'receive' ? null : 'receive');
                      }}
                      className="inline-flex items-center gap-2.5 pl-2 pr-3 py-1.5 rounded-xl border border-white/12 bg-white/[0.04] hover:bg-white/[0.08] hover:border-emerald-400/45 transition-colors shrink-0"
                    >
                      <AssetVectorMark asset={receiveAsset} size="sm" />
                      <div className="text-left">
                        <div className="text-xs font-semibold text-white whitespace-nowrap">
                          {receiveAsset.name}
                        </div>
                        <div className="text-[10px] text-slate-400 whitespace-nowrap">
                          {receiveAsset.networkOrRail}
                        </div>
                      </div>
                      <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 tabular-nums">
                    <span>{formatIndicativeRate(sendAsset, receiveAsset, effectiveFeePercent)}</span>
                    <span>ETA {receiveAsset.settlementWindow}</span>
                  </div>
                </div>
              </div>

              {/* Inline Asset Picker Drawer inside Terminal */}
              {openSelector && (
                <div className="rounded-xl border border-amber-400/35 bg-[#080E1C] p-3.5 space-y-3 shadow-2xl">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white">
                      Select {openSelector === 'send' ? 'Send' : 'Receive'} Asset
                    </span>
                    <button
                      type="button"
                      onClick={() => setOpenSelector(null)}
                      className="text-xs text-slate-400 hover:text-white"
                    >
                      Close
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'e-wallets', label: 'E-Wallets' },
                        { id: 'crypto', label: 'Crypto' },
                        { id: 'gift-cards', label: 'Gift Cards' },
                        { id: 'instant-payouts', label: 'Payouts' },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setSelectorFilter(tab.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap ${
                          selectorFilter === tab.id
                            ? 'bg-amber-500/20 text-amber-200 border border-amber-400/45'
                            : 'bg-white/[0.03] text-slate-400 border border-white/[0.06] hover:text-white'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-48 overflow-y-auto pr-1">
                    {selectorAssets.map((asset) => {
                      const isCurrent =
                        (openSelector === 'send' && asset.id === sendAsset.id) ||
                        (openSelector === 'receive' && asset.id === receiveAsset.id);
                      return (
                        <button
                          key={asset.id}
                          type="button"
                          onClick={() => handleSelectAsset(openSelector, asset.id)}
                          className={`flex items-center gap-2.5 p-2 rounded-lg border text-left transition-colors ${
                            isCurrent
                              ? 'border-emerald-400/50 bg-emerald-500/10 text-white'
                              : 'border-white/[0.06] bg-white/[0.02] hover:border-amber-400/35 hover:bg-white/[0.05] text-slate-200'
                          }`}
                        >
                          <AssetVectorMark asset={asset} size="sm" />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold truncate">{asset.name}</div>
                            <div className="text-[10px] text-slate-400 truncate">
                              {asset.networkOrRail}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Live Escrow Quote Confirmation Card (when Live Mode & requested) */}
              {liveTicket && isLiveMode && (
                <div className="rounded-xl border border-emerald-400/45 bg-emerald-950/35 p-3.5 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-200">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      <span>Escrow Quote Locked</span>
                    </span>
                    <span className="font-mono text-amber-300 font-bold">{liveTicket.refId}</span>
                  </div>
                  <div className="text-slate-200 font-mono">
                    {liveTicket.sendAmount} {liveTicket.sendName} →{' '}
                    <span className="text-emerald-300 font-semibold">
                      {liveTicket.receiveAmount} {liveTicket.receiveName}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>Fee: {liveTicket.feePercent.toFixed(2)}%</span>
                    <span>Quoted at {liveTicket.createdAt}</span>
                  </div>
                </div>
              )}

              {/* Quote Summary & Execution Button */}
              <div className="space-y-3 pt-1">
                <div className="flex items-center justify-between text-xs text-slate-400 border-t border-white/[0.07] pt-3">
                  <span>Settlement Security</span>
                  <span className="font-mono text-slate-200">Automated Multi-Sig Escrow</span>
                </div>

                {isLiveMode ? (
                  <button
                    type="button"
                    disabled={numericSendAmount <= 0 || !isAmountWithinLimits}
                    onClick={handleCreateLiveQuote}
                    className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-emerald-500 via-teal-500 to-amber-500 hover:from-emerald-400 hover:to-amber-400 disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 shadow-[0_10px_28px_rgba(16,185,129,0.28)] transition-all"
                  >
                    <Zap className="w-4 h-4" />
                    <span>
                      {!isAmountWithinLimits && numericSendAmount > 0
                        ? `Enter $${sendAsset.minUsd.toLocaleString()}–$${sendAsset.maxUsd.toLocaleString()} USD`
                        : 'Lock Instant Escrow Quote'}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled
                    aria-disabled="true"
                    className="w-full py-3 px-4 rounded-xl border border-slate-700/80 bg-slate-900/80 text-slate-400 font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-not-allowed"
                  >
                    <Lock className="w-4 h-4 text-amber-400/75" />
                    <span>
                      {isMaintenanceMode
                        ? 'Temporarily Paused for Maintenance'
                        : 'Instant Exchange Launching Soon'}
                    </span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* 4 KEY CATEGORIES: Institutional Bento Showcase */}
        <div className="space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.07] pb-4">
            <div className="space-y-1">
              <h3 className="font-display font-bold text-xl sm:text-2xl text-white">
                Four Unified Liquidity Corridors
              </h3>
              <p className="text-xs sm:text-sm text-slate-400">
                Click any supported currency or rail below to load its live conversion quote.
              </p>
            </div>
            <div className="text-xs font-mono text-slate-400">
              {resolvedAssets.length} Active Assets · Instant Cross-Rail Routing
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {EXCHANGE_CATEGORIES.map((category) => {
              const catAssets = resolvedAssets.filter((a) => a.category === category.id);
              const CatIcon = category.Icon;
              const isGold = category.accentTone === 'gold';

              return (
                <motion.div
                  key={category.id}
                  whileHover={{ y: -3 }}
                  transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                  className="rounded-2xl border border-white/[0.08] bg-[#0B1222]/78 backdrop-blur-xl p-5 sm:p-6 flex flex-col justify-between space-y-5 hover:border-amber-400/35 transition-colors"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-11 h-11 rounded-xl flex items-center justify-center border shrink-0 ${
                            isGold
                              ? 'bg-amber-500/12 border-amber-400/35 text-amber-300'
                              : 'bg-emerald-500/12 border-emerald-400/35 text-emerald-300'
                          }`}
                        >
                          <CatIcon className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="text-[11px] font-mono text-slate-400">
                            {category.index}. {category.settlementTag}
                          </div>
                          <h4 className="font-display font-bold text-lg text-white">
                            {category.title}
                          </h4>
                        </div>
                      </div>
                      <span
                        className={`text-[11px] font-mono ${
                          isLiveMode
                            ? 'text-emerald-300 font-semibold'
                            : isMaintenanceMode
                            ? 'text-rose-300'
                            : isGold
                            ? 'text-amber-300/90'
                            : 'text-emerald-300/90'
                        }`}
                      >
                        {isLiveMode ? 'Live' : isMaintenanceMode ? 'Paused' : 'Soon'}
                      </span>
                    </div>

                    <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                      {category.description}
                    </p>
                  </div>

                  {/* Interactive Asset Buttons within Category */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 border-t border-white/[0.06]">
                    {catAssets.map((asset) => {
                      const isActiveInSim =
                        asset.id === sendAsset.id || asset.id === receiveAsset.id;
                      return (
                        <button
                          key={asset.id}
                          type="button"
                          onClick={() => handleSelectAsset('send', asset.id)}
                          className={`flex items-center gap-2 p-2 rounded-xl border text-left transition-all ${
                            isActiveInSim
                              ? 'border-amber-400/50 bg-amber-500/10 text-white'
                              : 'border-white/[0.06] bg-white/[0.02] hover:border-emerald-400/35 hover:bg-white/[0.05] text-slate-200'
                          }`}
                        >
                          <AssetVectorMark asset={asset} size="sm" />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold truncate">{asset.name}</div>
                            <div className="text-[10px] font-mono text-slate-400 truncate">
                              {asset.settlementWindow}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>

        {/* LIVE-STYLE RATE PREVIEW BOARD */}
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="font-display font-bold text-xl text-white">
                {isLiveMode ? 'Live Institutional Rate Board' : 'Indicative Rate Preview Board'}
              </h3>
              <p className="text-xs text-slate-400">
                Select a corridor to load its live rate and limits directly into the swap calculator above.
              </p>
            </div>

            {/* Category Filter Control */}
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#060A14] border border-white/[0.07]">
              {(
                [
                  { id: 'all', label: 'All Pairs' },
                  { id: 'e-wallets', label: 'E-Wallets' },
                  { id: 'crypto', label: 'Crypto' },
                  { id: 'gift-cards', label: 'Gift Cards' },
                  { id: 'instant-payouts', label: 'Payouts' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveCategoryFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    activeCategoryFilter === tab.id
                      ? 'bg-gradient-to-r from-amber-500/25 to-emerald-500/20 text-white border border-amber-400/35'
                      : 'text-slate-400 hover:text-white border border-transparent'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {visibleCorridors.map((corridor) => {
              const from = assetMap.get(corridor.fromId);
              const to = assetMap.get(corridor.toId);
              if (!from || !to) return null;

              const isLoaded = from.id === sendAsset.id && to.id === receiveAsset.id;
              const pairFee = Math.min(
                25,
                Math.max(0, globalFeePercent + (from.feePercent || 0) + (to.feePercent || 0))
              );

              return (
                <motion.div
                  key={corridor.id}
                  whileHover={{ y: -2 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  onClick={() => handleLoadCorridor(from.id, to.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleLoadCorridor(from.id, to.id);
                    }
                  }}
                  className={`rounded-2xl border p-4 space-y-3.5 transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                    isLoaded
                      ? 'border-amber-400/55 bg-[#10192D]/90 shadow-[0_12px_32px_rgba(245,158,11,0.12)]'
                      : 'border-white/[0.08] bg-[#0B1222]/75 hover:border-emerald-400/35 hover:bg-[#0E172B]/85'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <AssetVectorMark asset={from} size="sm" />
                      <ArrowRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      <AssetVectorMark asset={to} size="sm" />
                    </div>
                    <span className="text-[11px] font-mono text-slate-400 whitespace-nowrap">
                      {isLiveMode ? 'Live' : 'Preview'} · {corridor.speedLabel}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <div className="font-display font-semibold text-sm text-white truncate">
                      {from.name} → {to.name}
                    </div>
                    <div className="font-mono text-sm font-bold text-emerald-300 tabular-nums">
                      {formatIndicativeRate(from, to, pairFee)}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-white/[0.06] text-[11px] text-slate-400">
                    <span>
                      {pairFee === 0 ? corridor.spreadLabel : `${pairFee.toFixed(2)}% Desk Fee`} ·{' '}
                      {corridor.liquidityNote}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-amber-300/90">
                      {isLoaded ? 'Loaded in Calculator' : 'Click to Load Quote'}
                    </span>
                    <button
                      type="button"
                      disabled={!isLiveMode}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (isLiveMode) handleLoadCorridor(from.id, to.id);
                      }}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono whitespace-nowrap ${
                        isLiveMode
                          ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                          : 'border-slate-700/80 bg-slate-900/70 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      {isLiveMode ? 'Swap Live' : isMaintenanceMode ? 'Paused' : 'Swap Soon'}
                    </button>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>

        {/* NOTIFY ME AT LAUNCH — PRIORITY WAITLIST CAPTURE */}
        {exchangerConfig.waitlistEnabled !== false && (
          <div
            ref={waitlistSectionRef}
            className="rounded-2xl border border-emerald-400/25 bg-gradient-to-r from-[#0B1426]/95 via-[#0C1829]/95 to-[#09181F]/95 p-6 sm:p-8"
          >
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              <div className="lg:col-span-6 space-y-2">
                <div className="flex items-center gap-2 text-xs font-mono text-emerald-300">
                  <Building2 className="w-3.5 h-3.5" />
                  <span>Priority Early Access · Launch Fee Waiver</span>
                </div>
                <h3 className="font-display font-bold text-xl sm:text-2xl text-white text-balance">
                  {isLiveMode
                    ? 'Join VIP Liquidity & New Corridor Alerts'
                    : 'Get Notified the Moment Alphatrdx.com Exchanger Goes Live'}
                </h3>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  Reserve priority onboarding for instant Skrill, Neteller, PayPal, Payoneer, Wise,
                  crypto, and gift card swaps with transparent rates and automated escrow.
                </p>
              </div>

              <div className="lg:col-span-6">
                {savedWaitlist ? (
                  <div className="rounded-xl border border-emerald-400/40 bg-emerald-950/35 p-4 sm:p-5 space-y-3">
                    <div className="flex items-start gap-3">
                      <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                      <div className="space-y-1 min-w-0">
                        <div className="font-display font-semibold text-sm text-white">
                          You are on the Launch Priority Waitlist
                        </div>
                        <p className="text-xs text-emerald-100/85 break-words">
                          Launch alert reserved for{' '}
                          <span className="font-mono font-semibold text-white">
                            {savedWaitlist.email}
                          </span>
                          . We will notify you first when new e-wallet, crypto, and gift card
                          corridors activate.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between pt-1 text-xs">
                      <span className="font-mono text-emerald-300/90">
                        Focus: {savedWaitlist.preferredCategory.replace('-', ' ')}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setWaitlistEmail(savedWaitlist.email);
                          setSavedWaitlist(null);
                        }}
                        className="text-slate-300 hover:text-white underline underline-offset-4"
                      >
                        Update email
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleWaitlistSubmit} className="space-y-3" noValidate>
                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <input
                        ref={waitlistInputRef}
                        type="email"
                        required
                        value={waitlistEmail}
                        onChange={(e) => {
                          setWaitlistEmail(e.target.value);
                          if (waitlistError) setWaitlistError(null);
                        }}
                        placeholder="Enter your email address"
                        aria-label="Email address for Exchanger launch notification"
                        className="flex-1 min-w-0 px-4 py-3 rounded-xl border border-white/15 bg-[#060A14]/90 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400/60"
                      />
                      <button
                        type="submit"
                        disabled={waitlistSubmitting}
                        className="px-5 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-emerald-500 hover:from-amber-400 hover:to-emerald-400 disabled:opacity-60 text-slate-950 font-semibold text-sm transition-all whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(16,185,129,0.22)]"
                      >
                        <Bell className="w-4 h-4" />
                        <span>{waitlistSubmitting ? 'Saving...' : 'Notify Me at Launch'}</span>
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-1.5 text-slate-400">
                        <span>Primary interest:</span>
                        {(
                          [
                            { id: 'all', label: 'All Rails' },
                            { id: 'e-wallets', label: 'E-Wallets' },
                            { id: 'crypto', label: 'Crypto' },
                            { id: 'gift-cards', label: 'Gift Cards' },
                            { id: 'instant-payouts', label: 'Payouts' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setWaitlistCategory(opt.id)}
                            className={`px-2 py-0.5 rounded-md transition-colors ${
                              waitlistCategory === opt.id
                                ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                                : 'text-slate-400 hover:text-white border border-transparent'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {waitlistError && (
                      <p role="alert" className="text-xs text-rose-300 font-medium">
                        {waitlistError}
                      </p>
                    )}
                  </form>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
