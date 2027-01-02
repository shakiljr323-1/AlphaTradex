import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Activity,
  AlertTriangle,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Award,
  BadgeCheck,
  Bell,
  Bot,
  Calculator,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Coins,
  Compass,
  Copy,
  Cpu,
  CreditCard,
  ExternalLink,
  FileCheck,
  FileDown,
  FileSearch,
  Flame,
  Globe,
  Headphones,
  History,
  Home,
  Image as ImageIcon,
  LayoutDashboard,
  LayoutGrid,
  Lock,
  LogOut,
  Megaphone,
  Menu,
  Network,
  Newspaper,
  PlayCircle,
  PlusCircle,
  QrCode,
  Receipt,
  RefreshCw,
  Rocket,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  TrendingUp,
  Trophy,
  Unlock,
  Upload,
  UserCheck,
  Users,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { LanguageSwitcher, useLanguage } from '../context/LanguageContext';
import { ThemeSwitcher, useTheme } from '../context/ThemeContext';
import { ULTRA_PRO_ACTIVATION_USD, usePlatform } from '../context/PlatformContext';
import {
  CryptoNetwork,
  IdType,
  BoosterNode,
  Investment,
  NavSection,
  PackageFundingSource,
  Withdrawal,
} from '../types/platform';
import {
  boosterNodeToInvestment,
  compressImageToDataUrl,
  computeCapitalWithdrawalBreakdown,
  computeInvestmentMetrics,
  DEFAULT_CAPITAL_WITHDRAWAL_FEE_PERCENT,
  formatTimestamp,
  isMentorVolumeUnlockedForProfile,
  isWeekendDate,
  resolveMinClaimDays,
} from '../utils/investmentMath';
import { CapitalRequestModal } from './CapitalRequestModal';
import { DepositFundsModal } from './DepositFundsModal';
import { AlphatradexCoinHub, BannerAdSlot } from './AlphatradexCoinHub';
import { ForexMarketView } from './ForexMarketView';
import { ForexNewsHub } from './ForexNewsHub';
import { AlphatradexLogo3D } from './AlphatradexLogo3D';
import { ReferralDashboard } from './ReferralDashboard';
import { ReferralMentorDeskView } from './ReferralMentorDeskView';
import { ProfileManagementView } from './ProfileManagementView';
import { ClientLanyardIdCard } from './ClientLanyardIdCard';
import { LaunchpadMiningBoard } from './LaunchpadMiningBoard';
import { CustomReferralCodeEditor } from './CustomReferralCodeEditor';
import { buildReferralLink, getEffectiveReferralCode } from '../utils/referralCode';
import { TermsAgreementCheckbox } from './TermsAndConditionsView';
import { TransactionHistoryView } from './TransactionHistoryView';
import { IncomeWalletGrowthChart } from './IncomeWalletGrowthChart';
import { MarketTickerBar } from './MarketTickerBar';
import { TradeHistorySection } from './TradeHistorySection';
import { ClientSupportDesk } from './ClientSupportDesk';
import { TrackTicketView } from './TrackTicketView';
import { NotificationBellPanel } from './NotificationBellPanel';
import { GlobalKycVerificationView } from './GlobalKycVerificationView';
import { WithdrawalManagementView } from './WithdrawalManagementView';
import { MarketingCardStudio } from './MarketingCardStudio';
import { HowItWorksGuideModule } from './HowItWorksGuideModule';
import { Web3AutoDepositPanel } from './Web3AutoDepositPanel';
import { UserSecurityCenter } from './UserSecurityCenter';
import { UserRewardsMissionsPanel } from './UserRewardsMissionsPanel';
import { MemeLaunchpadView } from './MemeLaunchpadView';
import { BoosterEngineView } from './BoosterEngineView';
import { PlatformRoadmapView } from './PlatformRoadmapView';
import { MonthlyStatementPanel } from './MonthlyStatementPanel';
import { InvestorToolsHub } from './InvestorToolsHub';
import { D3MarketPerformanceWidget } from './D3MarketPerformanceWidget';
import { PWAInstallButton } from './PWAInstallButton';
import {
  downloadProfitCertificatePdf,
} from '../utils/pdfStatementGenerator';
import { fetchAllLiveAlertPrices, formatAlertPrice } from '../utils/livePriceFeed';

function formatVaultError(raw: string): string {
  if (raw.startsWith('{') && raw.includes('"error"')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string };
      if (parsed?.error) return parsed.error;
    } catch {
      // Ignore JSON error
    }
  }
  return raw;
}

type SidebarSection =
  | 'dashboard'
  | 'deposit'
  | 'deposit-report'
  | 'income-wallet'
  | 'p2p-transfers'
  | 'withdraw'
  | 'payment-methods'
  | 'transaction-history'
  | 'monthly-statement'
  | 'investor-tools'
  | 'activate-trading'
  | 'my-packages'
  | 'trade-history'
  | 'capital-withdraw'
  | 'pools-board'
  | 'meme-launchpad'
  | 'booster'
  | 'roadmap'
  | 'pump-fun'
  | 'forex-market'
  | 'forex-news'
  | 'income-details'
  | 'mlm-commissions'
  | 'referral-mentor-desk'
  | 'referral-network'
  | 'downline-team'
  | 'rewards-missions'
  | 'marketing-cards'
  | 'video-guide'
  | 'security-center'
  | 'profile-kyc'
  | 'member-id-card'
  | 'kyc-verification'
  | 'support-desk'
  | 'track-ticket';

interface UserVaultDashboardProps {
  initialSection?: 'dashboard' | 'forex-market' | 'pump-fun' | 'meme-launchpad' | 'booster';
  onOpenHomePage?: (section?: NavSection) => void;
  onOpenMentorDashboard?: () => void;
}

export const UserVaultDashboard: React.FC<UserVaultDashboardProps> = ({
  initialSection = 'dashboard',
  onOpenHomePage,
  onOpenMentorDashboard,
}) => {
  const {
    authUser,
    userProfile,
    profileLoading,
    provisioningError,
    retryProfileSync,
    platformConfig,
    investments,
    boosterNodes,
    deposits,
    withdrawals,
    p2pTransfers,
    walletTransfers,
    mlmCommissions,
    memeCoinInvestments,
    coinMiningStakes,
    launchpadTokens,
    downlineReferrals,
    referralLinkClicks,
    savedPaymentMethods,
    whitelistedWallets,
    loginActivities,
    missionProfile,
    priceAlerts,
    promoRedemptions,
    forexTrades,
    copyTradeSubscriptions,
    submitKycUpdate,
    updateProfileAvatar,
    updateUserPhone,
    updateAccountEmail,
    checkReferralCodeAvailability,
    updateUserReferralCode,
    resendVerificationEmail,
    refreshAuthVerification,
    signOutUser,
    submitCryptoDeposit,
    verifyWeb3AutoDeposit,
    requestWithdrawalOtp,
    verifyWithdrawalOtp,
    setupTotp2fa,
    enableTotp2fa,
    verifyWithdrawalTotp,
    verifyTotpAction,
    updateTotpPolicies,
    regenerateTotpBackupCodes,
    disableTotp2fa,
    activatePackage,
    claimBoosterProfit,
    toggleBoosterNodeTurbo,
    transferIncomeToDepositWallet,
    activateUltraProAccount,
    transferDepositToTradingWallet,
    transferTradingWalletOut,
    claimInvestmentProfit,
    withdrawInstantProfit,
    requestManualCapitalWithdrawal,
    requestBoosterCapitalWithdrawal,
    sendP2PTransfer,
    investPumpFunMemeCoin,
    addUserPaymentMethod,
    setDefaultUserPaymentMethod,
    deleteUserPaymentMethod,
    toggleWhitelistStrictMode,
    toggleWhitelist24hLock,
    addWhitelistedWallet,
    removeWhitelistedWallet,
    claimDailyCheckIn,
    claimMissionReward,
    saveAutoCompoundConfig,
    executeAutoCompoundNow,
    createPriceAlert,
    updatePriceAlert,
    deletePriceAlert,
    validatePromoCode,
    redeemBonusPromoCode,
  } = usePlatform();
  const { t } = useLanguage();
  const { isWhiteGlass } = useTheme();

  const [activeNav, setActiveNav] = useState<SidebarSection>(initialSection);
  const [activePackagesFilter, setActivePackagesFilter] = useState<'all' | 'ai' | 'booster'>('all');
  const [profileInitialTab, setProfileInitialTab] = useState<'profile' | 'security'>('profile');
  const [investorToolsSubTab, setInvestorToolsSubTab] = useState<
    'calculator' | 'auto-reinvest' | 'price-alerts'
  >('calculator');
  const [focusedTicketId, setFocusedTicketId] = useState<string>('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const triggeredAlertIdsRef = useRef<Set<string>>(new Set());

  // Live background monitor for armed Crypto / Gold / Forex Price Alerts
  useEffect(() => {
    if (!authUser) return;
    const activeList = priceAlerts.filter((a) => a.status === 'active');
    if (activeList.length === 0) return;

    let cancelled = false;
    const checkAlerts = async () => {
      try {
        const quotes = await fetchAllLiveAlertPrices();
        if (cancelled) return;
        for (const alert of activeList) {
          if (triggeredAlertIdsRef.current.has(alert.id)) continue;
          const livePrice = quotes[alert.symbol]?.price;
          if (!livePrice || !Number.isFinite(livePrice)) continue;
          const hit =
            alert.condition === 'above'
              ? livePrice >= alert.targetPrice
              : livePrice <= alert.targetPrice;
          if (!hit) continue;

          triggeredAlertIdsRef.current.add(alert.id);
          await updatePriceAlert(alert.id, {
            status: 'triggered',
            triggeredPrice: livePrice,
            triggeredAtMs: Date.now(),
          });

          if (alert.notifyInApp) {
            setFeedback({
              type: 'ok',
              text: `Price Alert Hit: ${alert.symbol} ${
                alert.condition === 'above' ? 'crossed above' : 'dropped below'
              } ${formatAlertPrice(alert.symbol, alert.targetPrice)} (Live: ${formatAlertPrice(
                alert.symbol,
                livePrice
              )})`,
            });
          }

          if (alert.notifyEmail && !alert.emailSent) {
            try {
              const idToken = await authUser.getIdToken();
              await fetch('/api/alerts/price-triggered', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${idToken}`,
                },
                body: JSON.stringify({ alertId: alert.id, livePrice }),
              });
            } catch {
              // Non-blocking email dispatch
            }
          }
        }
      } catch {
        // Ignore transient network errors
      }
    };

    void checkAlerts();
    const timer = window.setInterval(() => {
      void checkAlerts();
    }, 30_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [authUser, priceAlerts, updatePriceAlert]);
  const [dismissedAnnSig, setDismissedAnnSig] = useState<string>(() => {
    try {
      return localStorage.getItem('vtv_dismissed_announcement') || '';
    } catch {
      return '';
    }
  });
  const [busyAction, setBusyAction] = useState(false);
  const [acceptedPackageTerms, setAcceptedPackageTerms] = useState(false);
  const [acceptedMemeTerms, setAcceptedMemeTerms] = useState(false);
  const [packageFundingSource, setPackageFundingSource] =
    useState<PackageFundingSource>('deposit_wallet');
  const [walletTransferAmount, setWalletTransferAmount] = useState('10');
  const [walletTransferMode, setWalletTransferMode] = useState<
    'income_to_deposit' | 'deposit_to_trading' | 'trading_to_deposit' | 'trading_to_income'
  >('income_to_deposit');
  const [showWalletTransferBar, setShowWalletTransferBar] = useState(false);
  const [confirmUltraProDash, setConfirmUltraProDash] = useState(false);
  const [showDepositModal, setShowDepositModal] = useState(false);
  const [depositMode, setDepositMode] = useState<'web3' | 'manual'>('web3');
  const [copiedText, setCopiedText] = useState('');
  const [editingOverviewRefCode, setEditingOverviewRefCode] = useState(false);
  const [selectedBreakdown, setSelectedBreakdown] = useState<Withdrawal | null>(null);
  const [retryingSync, setRetryingSync] = useState(false);
  const [showSyncFallback, setShowSyncFallback] = useState(false);
  const autoRetryTriggeredRef = useRef<string | null>(null);

  useEffect(() => {
    setActiveNav(initialSection);
  }, [initialSection]);

  useEffect(() => {
    if (!authUser || !authUser.emailVerified || userProfile) {
      setShowSyncFallback(false);
      return;
    }

    const timer = window.setTimeout(() => {
      setShowSyncFallback(true);
    }, 3500);

    if (!profileLoading && !provisioningError && autoRetryTriggeredRef.current !== authUser.uid) {
      autoRetryTriggeredRef.current = authUser.uid;
      void retryProfileSync().catch(() => {
        // Handled via provisioningError state
      });
    }

    return () => window.clearTimeout(timer);
  }, [authUser, userProfile, profileLoading, provisioningError, retryProfileSync]);

  // Capital withdrawal target modal (supports both AI Trading Packages & ATX Booster Packages)
  const [capitalTargetInv, setCapitalTargetInv] = useState<Investment | null>(null);
  const [capitalTargetBooster, setCapitalTargetBooster] = useState<{
    node: BoosterNode;
    packageNumber: number;
  } | null>(null);
  const [capitalNet, setCapitalNet] = useState<CryptoNetwork>('USDT_TRC20');
  const [capitalAddress, setCapitalAddress] = useState('');
  const capitalFeePercent =
    typeof platformConfig.capitalWithdrawalFeePercent === 'number' &&
    Number.isFinite(platformConfig.capitalWithdrawalFeePercent)
      ? Math.max(0, Math.min(50, platformConfig.capitalWithdrawalFeePercent))
      : DEFAULT_CAPITAL_WITHDRAWAL_FEE_PERCENT;

  // Inline KYC form
  const [kycName, setKycName] = useState(userProfile?.fullName || authUser?.displayName || '');
  useEffect(() => {
    if (!kycName && userProfile?.fullName) {
      setKycName(userProfile.fullName);
    }
  }, [kycName, userProfile?.fullName]);
  const [kycIdType, setKycIdType] = useState<IdType>('NID');
  const [kycIdNumber, setKycIdNumber] = useState('');
  const [kycIdPhoto, setKycIdPhoto] = useState('');
  const [kycPortrait, setKycPortrait] = useState('');
  const idInputRef = useRef<HTMLInputElement | null>(null);
  const portraitInputRef = useRef<HTMLInputElement | null>(null);

  // Deposit form
  const [depNetwork, setDepNetwork] = useState<CryptoNetwork>('USDT_TRC20');
  const [depAmount, setDepAmount] = useState('100');
  const [depTxId, setDepTxId] = useState('');

  // Instant profit withdrawal form
  const [wdAmount, setWdAmount] = useState('10');
  const [wdNetwork, setWdNetwork] = useState<CryptoNetwork>('USDT_TRC20');
  const [wdAddress, setWdAddress] = useState('');
  const [wdSource, setWdSource] = useState<'package_profit' | 'mlm_commission'>('package_profit');
  const [saveAfterWithdraw, setSaveAfterWithdraw] = useState(false);

  // User Saved Payment Method form
  const [pmLabel, setPmLabel] = useState('');
  const [pmChannelId, setPmChannelId] = useState('USDT_TRC20');
  const [pmAddress, setPmAddress] = useState('');
  const [pmHolder, setPmHolder] = useState('');
  const [pmDefault, setPmDefault] = useState(true);

  // P2P transfer form
  const [p2pRecipient, setP2pRecipient] = useState('');
  const [p2pAmount, setP2pAmount] = useState('25');
  const [p2pNote, setP2pNote] = useState('');

  // Pump.fun invest form
  const [memeAmountUsd, setMemeAmountUsd] = useState('50');
  const [memePayMethod, setMemePayMethod] = useState<'USD_VAULT' | 'SOL_WALLET'>('USD_VAULT');
  const [memeSolTx, setMemeSolTx] = useState('');
  const buyTokenInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (userProfile && !userProfile.isMentor && activeNav === 'referral-mentor-desk') {
      setActiveNav('referral-network');
    }
  }, [userProfile, activeNav]);

  const getInvestmentMetrics = (inv: Investment) =>
    computeInvestmentMetrics(
      inv,
      platformConfig.globalPaused,
      Date.now(),
      resolveMinClaimDays({
        packageId: inv.packageId,
        minClaimDays: inv.minClaimDays,
        packages: platformConfig.packages,
        boosterTiers: platformConfig.boosterConfig?.tiers,
      })
    );

  const getBoosterMetrics = (node: BoosterNode) =>
    computeInvestmentMetrics(
      boosterNodeToInvestment(node),
      platformConfig.globalPaused,
      Date.now(),
      resolveMinClaimDays({
        packageId: node.tierId,
        minClaimDays: node.minClaimDays,
        packages: platformConfig.packages,
        boosterTiers: platformConfig.boosterConfig?.tiers,
      })
    );

  const boosterBrandLabel =
    platformConfig.boosterBrandName?.trim() ||
    platformConfig.boosterConfig?.brandName?.trim() ||
    'ATXBooster';

  const activeInvestments = useMemo(
    () => investments.filter((inv) => inv.status === 'active' || inv.status === 'capital_requested'),
    [investments]
  );

  const activeBoosterNodes = useMemo(
    () => boosterNodes.filter((n) => n.status === 'active'),
    [boosterNodes]
  );

  const totalPurchasedPackagesCount = investments.length + boosterNodes.length;
  const totalActivePackagesCount = activeInvestments.length + activeBoosterNodes.length;

  const actualUserInvestments = useMemo(
    () => activeInvestments.filter((inv) => !inv.isMentorGifted),
    [activeInvestments]
  );

  const hasPurchasedPackage = useMemo(
    () => investments.some((inv) => !inv.isMentorGifted) || boosterNodes.length > 0,
    [investments, boosterNodes]
  );

  const mentorVolumeStatus = useMemo(
    () =>
      isMentorVolumeUnlockedForProfile(
        userProfile,
        platformConfig.mentorConfig?.volumeMultiplier || 4
      ),
    [
      userProfile?.mentorGiftedCapital,
      userProfile?.mentorRequiredVolume,
      userProfile?.mentorBroughtVolume,
      platformConfig.mentorConfig?.volumeMultiplier,
    ]
  );

  const isGiftedVaultUnlocked = mentorVolumeStatus.unlocked && hasPurchasedPackage;

  const activeCapital = useMemo(
    () =>
      activeInvestments.reduce((acc, inv) => acc + inv.capital, 0) +
      activeBoosterNodes.reduce((acc, n) => acc + n.capital, 0),
    [activeInvestments, activeBoosterNodes]
  );

  const actualUserCapital = useMemo(
    () =>
      actualUserInvestments.reduce((acc, inv) => acc + inv.capital, 0) +
      activeBoosterNodes.reduce((acc, n) => acc + n.capital, 0),
    [actualUserInvestments, activeBoosterNodes]
  );

  const totalProjectedReturn = useMemo(
    () =>
      activeInvestments.reduce(
        (acc, inv) => acc + getInvestmentMetrics(inv).projectedTotalReturn,
        0
      ) +
      activeBoosterNodes.reduce(
        (acc, n) => acc + getBoosterMetrics(n).projectedTotalReturn,
        0
      ),
    [activeInvestments, activeBoosterNodes, platformConfig.globalPaused, platformConfig.packages, platformConfig.boosterConfig]
  );

  const totalDailyTargetUsd = useMemo(
    () =>
      activeInvestments.reduce(
        (acc, inv) =>
          inv.isMentorGifted && !isGiftedVaultUnlocked
            ? acc
            : acc + (inv.capital * inv.dailyPercent) / 100,
        0
      ) +
      activeBoosterNodes.reduce((acc, n) => acc + (n.capital * n.dailyPercent) / 100, 0),
    [activeInvestments, activeBoosterNodes, isGiftedVaultUnlocked]
  );

  const totalProfitGeneratedAll = useMemo(
    () =>
      investments.reduce(
        (acc, inv) =>
          inv.isMentorGifted && !isGiftedVaultUnlocked
            ? acc
            : acc + getInvestmentMetrics(inv).totalProfitGenerated,
        0
      ) +
      boosterNodes.reduce(
        (acc, n) => acc + getBoosterMetrics(n).totalProfitGenerated,
        0
      ),
    [investments, boosterNodes, platformConfig.globalPaused, platformConfig.packages, platformConfig.boosterConfig, isGiftedVaultUnlocked]
  );

  const totalUnclaimedAll = useMemo(
    () =>
      investments.reduce(
        (acc, inv) =>
          inv.isMentorGifted && !isGiftedVaultUnlocked
            ? acc
            : acc + getInvestmentMetrics(inv).claimableNowProfit,
        0
      ) +
      boosterNodes.reduce(
        (acc, n) => acc + getBoosterMetrics(n).claimableNowProfit,
        0
      ),
    [investments, boosterNodes, platformConfig.globalPaused, platformConfig.packages, platformConfig.boosterConfig, isGiftedVaultUnlocked]
  );

  const totalMlmEarned = useMemo(
    () => mlmCommissions.reduce((acc, c) => acc + c.commissionUsd, 0),
    [mlmCommissions]
  );

  const totalReferralVolume = useMemo(
    () => downlineReferrals.reduce((acc, r) => acc + (r.totalInvestedUsd || 0), 0),
    [downlineReferrals]
  );

  const totalMemeTokens = useMemo(
    () => memeCoinInvestments.reduce((acc, item) => acc + item.tokenQuantity, 0),
    [memeCoinInvestments]
  );

  const isWeekend = isWeekendDate(new Date());

  const copyValue = (label: string, val: string) => {
    navigator.clipboard?.writeText(val)?.catch(() => {});
    setCopiedText(label);
    setTimeout(() => setCopiedText(''), 1800);
  };

  const notify = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text: type === 'err' ? formatVaultError(text) : text });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const selectNav = (sec: SidebarSection) => {
    setActiveNav(sec);
    setMobileMenuOpen(false);
  };

  const openTrackTicket = (ticketId?: string) => {
    if (ticketId) setFocusedTicketId(ticketId);
    selectNav('track-ticket');
  };

  // Unverified Email Gate
  if (authUser && !authUser.emailVerified) {
    return (
      <div className="relative z-10 min-h-screen flex items-center justify-center p-6">
        <div
          className={`max-w-md w-full rounded-2xl p-6 space-y-4 ${
            isWhiteGlass
              ? 'wg-glass-panel border border-white/85 text-slate-900'
              : 'bg-[#0B111E]/90 backdrop-blur-xl border border-slate-700/80 shadow-2xl text-slate-100'
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-lg border flex items-center justify-center ${
                isWhiteGlass
                  ? 'bg-amber-50 border-amber-300/80 text-amber-700'
                  : 'bg-amber-500/15 border-amber-500/30 text-amber-400'
              }`}
            >
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <h2 className={`font-display font-bold text-lg ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>
                Verify Your Email Address
              </h2>
              <p className={`text-xs ${isWhiteGlass ? 'text-slate-500' : 'text-slate-400'}`}>{authUser.email}</p>
            </div>
          </div>
          <p className={`text-sm leading-relaxed ${isWhiteGlass ? 'text-slate-600' : 'text-slate-300'}`}>
            A verification link was sent to your email. Please verify your address to activate your KYC
            profile and open your {platformConfig.companyName} ledger.
          </p>
          {feedback && (
            <div
              className={`p-3 rounded-lg text-xs border ${
                feedback.type === 'ok'
                  ? isWhiteGlass
                    ? 'bg-emerald-50 border-emerald-300/80 text-emerald-800'
                    : 'bg-emerald-950/70 border-emerald-700/60 text-emerald-200'
                  : isWhiteGlass
                  ? 'bg-red-50 border-red-300/80 text-red-800'
                  : 'bg-red-950/70 border-red-700/60 text-red-200'
              }`}
            >
              {feedback.text}
            </div>
          )}
          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={async () => {
                setBusyAction(true);
                try {
                  const ok = await refreshAuthVerification();
                  if (!ok) notify('err', 'Email is not verified yet. Please click the link in your inbox.');
                } finally {
                  setBusyAction(false);
                }
              }}
              disabled={busyAction}
              className="w-full py-2.5 px-4 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-sm font-semibold shadow-sm"
            >
              I Have Verified My Email
            </button>
            <button
              type="button"
              onClick={async () => {
                try {
                  await resendVerificationEmail();
                  notify('ok', 'Verification email resent.');
                } catch (err) {
                  notify('err', (err as Error).message);
                }
              }}
              className={`w-full py-2 px-4 rounded-lg text-sm font-medium transition-colors ${
                isWhiteGlass
                  ? 'wg-neu-button text-slate-800 hover:text-amber-700'
                  : 'border border-slate-700 text-slate-200 hover:bg-slate-800'
              }`}
            >
              Resend Verification Email
            </button>
            <button
              type="button"
              onClick={signOutUser}
              className={`w-full py-2 px-4 rounded-lg text-xs font-medium ${
                isWhiteGlass ? 'text-slate-500 hover:text-slate-900' : 'text-slate-400 hover:text-white'
              }`}
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (profileLoading || !userProfile) {
    const showRecoveryActions = Boolean(provisioningError) || showSyncFallback || !profileLoading;
    return (
      <div className="relative z-10 min-h-screen flex items-center justify-center p-6">
        <div
          className={`max-w-md w-full rounded-2xl p-6 space-y-4 ${
            isWhiteGlass
              ? 'wg-glass-panel border border-white/85 text-slate-900'
              : 'bg-[#0B111E]/95 backdrop-blur-xl border border-slate-700/80 shadow-2xl text-slate-100'
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 ${
                isWhiteGlass
                  ? 'bg-amber-50 border-amber-300/80 text-amber-700'
                  : 'bg-amber-500/15 border-amber-500/30 text-amber-400'
              }`}
            >
              {provisioningError ? (
                <AlertTriangle className="w-5 h-5" />
              ) : (
                <RefreshCw className={`w-5 h-5 ${retryingSync || profileLoading ? 'animate-spin' : ''}`} />
              )}
            </div>
            <div>
              <h2 className={`font-display font-bold text-base ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>
                Synchronizing {platformConfig.companyName} Vault Ledger...
              </h2>
              <p className={`text-xs ${isWhiteGlass ? 'text-slate-500' : 'text-slate-400'}`}>
                {authUser?.email || 'Initializing authenticated session'}
              </p>
            </div>
          </div>

          {provisioningError ? (
            <div
              className={`p-3 rounded-lg border text-xs leading-relaxed ${
                isWhiteGlass
                  ? 'bg-red-50 border-red-300/80 text-red-800'
                  : 'bg-red-950/70 border-red-700/60 text-red-200'
              }`}
            >
              {formatVaultError(provisioningError)}
            </div>
          ) : (
            <p className={`text-xs leading-relaxed ${isWhiteGlass ? 'text-slate-600' : 'text-slate-300'}`}>
              Connecting your verified account to the ledger. If this takes more than a few seconds,
              use Retry Ledger Sync below to refresh your token and provision your vault record.
            </p>
          )}

          {showRecoveryActions && (
            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <button
                type="button"
                disabled={retryingSync}
                onClick={async () => {
                  setRetryingSync(true);
                  try {
                    await retryProfileSync();
                  } finally {
                    setRetryingSync(false);
                  }
                }}
                className="neu-gold-button flex-1 py-2.5 px-4 rounded-xl disabled:opacity-60 text-xs flex items-center justify-center gap-2"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${retryingSync ? 'animate-spin' : ''}`} />
                {retryingSync ? 'Retrying Sync...' : 'Retry Ledger Sync'}
              </button>
              <button
                type="button"
                onClick={signOutUser}
                className={`neu-obsidian-button py-2.5 px-4 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 ${
                  isWhiteGlass ? 'text-slate-700 hover:text-slate-900' : 'text-slate-300 hover:text-white'
                }`}
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (userProfile.suspended) {
    const sl = platformConfig.supportLinks;
    return (
      <div className="obsidian-spotlight-canvas min-h-screen flex items-center justify-center p-4">
        <div
          className={`neu-obsidian-panel max-w-md w-full rounded-3xl p-6 text-center space-y-4 ${
            isWhiteGlass ? 'border-red-300/80 text-slate-900' : 'border-red-500/40'
          }`}
        >
          <div
            className={`neu-obsidian-inset w-12 h-12 rounded-2xl flex items-center justify-center mx-auto ${
              isWhiteGlass ? 'border-red-300/70' : 'border-red-500/30'
            }`}
          >
            <Lock className={`w-6 h-6 ${isWhiteGlass ? 'text-red-600' : 'text-red-400'}`} />
          </div>
          <div>
            <h2 className={`font-display font-bold text-xl ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>
              Account Suspended
            </h2>
            <p className={`text-xs mt-1 ${isWhiteGlass ? 'text-slate-500' : 'text-slate-400'}`}>
              Access to your vault ({userProfile.handle}) has been temporarily restricted by administration.
            </p>
          </div>
          {userProfile.suspensionReason && (
            <div
              className={`p-3 rounded-xl border text-xs text-left ${
                isWhiteGlass
                  ? 'bg-red-50 border-red-300/80 text-red-800'
                  : 'bg-red-950/40 border-red-500/30 text-red-200'
              }`}
            >
              <div className={`font-semibold mb-0.5 ${isWhiteGlass ? 'text-red-700' : 'text-red-300'}`}>Reason:</div>
              <div>{userProfile.suspensionReason}</div>
            </div>
          )}
          {(sl?.telegramUrl || sl?.whatsappUrl || sl?.supportEmail) && (
            <div className="neu-obsidian-inset p-3 rounded-xl space-y-2 text-xs">
              <div className={`font-semibold ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
                Contact Compliance Support:
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {sl?.telegramUrl && (
                  <a
                    href={sl.telegramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`px-3 py-1.5 rounded-lg border inline-flex items-center gap-1 ${
                      isWhiteGlass
                        ? 'bg-sky-50 border-sky-300 text-sky-800 hover:bg-sky-100'
                        : 'bg-sky-600/20 border-sky-500/40 text-sky-300 hover:bg-sky-600/30'
                    }`}
                  >
                    Telegram <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                {sl?.whatsappUrl && (
                  <a
                    href={sl.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`px-3 py-1.5 rounded-lg border inline-flex items-center gap-1 ${
                      isWhiteGlass
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                        : 'bg-emerald-600/20 border-emerald-500/40 text-emerald-300 hover:bg-emerald-600/30'
                    }`}
                  >
                    WhatsApp <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                {sl?.supportEmail && (
                  <a
                    href={`mailto:${sl.supportEmail}`}
                    className={`px-3 py-1.5 rounded-lg border ${
                      isWhiteGlass
                        ? 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
                        : 'bg-amber-500/15 border-amber-400/35 text-amber-200 hover:bg-amber-500/25'
                    }`}
                  >
                    {sl.supportEmail}
                  </a>
                )}
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={signOutUser}
            className={`neu-obsidian-button w-full py-2.5 px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 ${
              isWhiteGlass ? 'text-slate-800 hover:text-slate-950' : 'text-slate-200 hover:text-white'
            }`}
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  const enabledDepositMethods = platformConfig.paymentMethods.filter(
    (m) => m.enabled && m.allowDeposit
  );
  const enabledWithdrawMethods = platformConfig.paymentMethods.filter(
    (m) => m.enabled && m.allowWithdrawal
  );

  const selectedDepositMethod =
    enabledDepositMethods.find((m) => m.id === depNetwork) ||
    enabledDepositMethods[0] ||
    platformConfig.paymentMethods[0];

  const activeDepositNetworkId = selectedDepositMethod?.id || depNetwork;
  const currentDepositWallet =
    selectedDepositMethod?.receivingAccount ||
    (depNetwork === 'USDT_TRC20'
      ? platformConfig.depositWallets.usdtTrc20
      : depNetwork === 'USDT_ERC20'
      ? platformConfig.depositWallets.usdtErc20
      : platformConfig.depositWallets.sol);

  const selectedWithdrawMethod =
    enabledWithdrawMethods.find((m) => m.id === wdNetwork) || enabledWithdrawMethods[0];
  const activeWithdrawNetworkId = selectedWithdrawMethod?.id || wdNetwork;

  const selectedCapitalMethod =
    enabledWithdrawMethods.find((m) => m.id === capitalNet) || enabledWithdrawMethods[0];
  const activeCapitalNetworkId = selectedCapitalMethod?.id || capitalNet;

  const activeReferralCode = getEffectiveReferralCode(userProfile);
  const referralLink = buildReferralLink(activeReferralCode);

  const moduleControls = platformConfig.moduleControls;

  const sidebarGroups: {
    heading: string;
    items: { id: SidebarSection; label: string; Icon: React.ComponentType<{ className?: string }> }[];
  }[] = [
    {
      heading: 'OVERVIEW',
      items: [
        { id: 'dashboard', label: t('dash.overview', 'Dashboard'), Icon: LayoutDashboard },
        {
          id: 'investor-tools',
          label: t('dash.investorTools', 'Calculator, Auto-Reinvest & Alerts'),
          Icon: Calculator,
        },
        {
          id: 'rewards-missions',
          label: t('dash.rewardsMissions', 'Daily Check-In & Missions'),
          Icon: Flame,
        },
      ],
    },
    {
      heading: 'WALLETS',
      items: [
        { id: 'deposit', label: t('dash.deposit', 'Deposit Funds'), Icon: PlusCircle },
        { id: 'deposit-report', label: 'Deposit Wallet Report', Icon: Receipt },
        { id: 'income-wallet', label: t('dash.incomeWallet', 'Income Wallet'), Icon: Wallet },
        ...(moduleControls?.p2pEnabled !== false
          ? [{ id: 'p2p-transfers' as SidebarSection, label: 'P2P Transfers', Icon: Send }]
          : []),
        { id: 'withdraw', label: t('dash.withdraw', 'Withdrawal Management'), Icon: ArrowUpRight },
        { id: 'payment-methods', label: 'Payment Methods', Icon: CreditCard },
        { id: 'transaction-history', label: 'Transaction History', Icon: History },
        {
          id: 'monthly-statement',
          label: t('dash.monthlyStatement', 'Monthly PDF Report'),
          Icon: FileDown,
        },
      ],
    },
    {
      heading: 'AI TRADING & LAUNCHPAD',
      items: [
        { id: 'my-packages', label: t('dash.myPackages', 'My Active Packages'), Icon: Bot },
        ...(moduleControls?.aiTradingEnabled !== false
          ? [
              {
                id: 'activate-trading' as SidebarSection,
                label: t('dash.activateTrading', 'Activate AI Package'),
                Icon: Zap,
              },
            ]
          : []),
        ...(platformConfig.boosterConfig?.enabled !== false
          ? [
              {
                id: 'booster' as SidebarSection,
                label: `${boosterBrandLabel} Packages`,
                Icon: Cpu,
              },
            ]
          : []),
        { id: 'trade-history', label: 'Trade History', Icon: Activity },
        { id: 'capital-withdraw', label: 'Capital Withdraw Request', Icon: Unlock },
        { id: 'pools-board', label: 'Launchpad & Mining Board', Icon: LayoutGrid },
        ...(platformConfig.memeLaunchpadConfig?.enabled !== false
          ? [{ id: 'meme-launchpad' as SidebarSection, label: 'Meme Launchpad', Icon: Rocket }]
          : []),
        ...(moduleControls?.coinMiningEnabled !== false
          ? [{ id: 'pump-fun' as SidebarSection, label: `${platformConfig.pumpFunToken.name} Coin`, Icon: Coins }]
          : []),
        ...(moduleControls?.forexMarketEnabled !== false
          ? [
              {
                id: 'forex-market' as SidebarSection,
                label: t('dash.forexMarket', 'Forex Market'),
                Icon: Globe,
              },
            ]
          : []),
        { id: 'forex-news', label: 'Forex News', Icon: Newspaper },
        ...(platformConfig.roadmapConfig?.enabled !== false
          ? [{ id: 'roadmap' as SidebarSection, label: 'Platform Roadmap', Icon: Compass }]
          : []),
      ],
    },
    {
      heading: 'INCOME & REFERRALS',
      items: [
        ...(userProfile.isMentor
          ? [{ id: 'referral-mentor-desk' as SidebarSection, label: 'Mentor Dashboard', Icon: ShieldCheck }]
          : []),
        { id: 'income-details', label: 'Income Details', Icon: TrendingUp },
        { id: 'mlm-commissions', label: 'All-Plan Commissions', Icon: Award },
      ],
    },
    {
      heading: 'MY TEAM',
      items: [
        { id: 'referral-network', label: t('dash.referralNetwork', 'Referral Dashboard'), Icon: Network },
        { id: 'downline-team', label: 'Downline Team', Icon: Users },
        ...(platformConfig.marketingCardsConfig?.enabled !== false
          ? [
              {
                id: 'marketing-cards' as SidebarSection,
                label: t('dash.marketingCards', 'Promo Studio'),
                Icon: ImageIcon,
              },
            ]
          : []),
      ],
    },
    {
      heading: 'ACCOUNT & SECURITY',
      items: [
        ...(platformConfig.howItWorksConfig?.enabled !== false
          ? [
              {
                id: 'video-guide' as SidebarSection,
                label: t('dash.videoGuide', 'Video Guide'),
                Icon: PlayCircle,
              },
            ]
          : []),
        {
          id: 'security-center',
          label: t('dash.securityWhitelist', 'Security & Whitelist'),
          Icon: ShieldAlert,
        },
        { id: 'profile-kyc', label: t('dash.profileKyc', 'Profile Management'), Icon: UserCheck },
        { id: 'member-id-card', label: 'My ID Card', Icon: BadgeCheck },
        { id: 'kyc-verification', label: 'KYC Verification', Icon: ShieldCheck },
        { id: 'support-desk', label: t('dash.supportDesk', 'Live Support & Tickets'), Icon: Headphones },
        { id: 'track-ticket', label: 'Track Ticket', Icon: FileSearch },
      ],
    },
  ];

  const activeNavTitle =
    sidebarGroups.flatMap((g) => g.items).find((i) => i.id === activeNav)?.label || 'Dashboard';

  // Reusable Global KYC Status Alert Banner (shown on non-KYC/profile views when unsubmitted/rejected)
  const renderKycBannerOrForm = () => {
    if (
      activeNav === 'profile-kyc' ||
      activeNav === 'kyc-verification' ||
      (userProfile.kycStatus !== 'unsubmitted' && userProfile.kycStatus !== 'rejected')
    ) {
      return null;
    }

    const isRejected = userProfile.kycStatus === 'rejected';

    return (
      <div className={`glass-obsidian-gold rounded-2xl p-5 sm:p-6 ${isWhiteGlass ? 'text-slate-900' : 'text-slate-100'}`}>
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className={`font-display font-bold text-base ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>
                {isRejected
                  ? userProfile.kycResubmissionRequested
                    ? 'KYC Re-submission Requested'
                    : 'KYC Verification Rejected'
                  : 'Complete Global Identity Verification (KYC)'}
              </h2>
              <span
                className={`px-2.5 py-0.5 rounded text-xs font-semibold border ${
                  isWhiteGlass
                    ? 'bg-red-50 text-red-700 border-red-300'
                    : 'bg-red-500/20 text-red-300 border-red-500/30'
                }`}
              >
                {isRejected ? 'Rejected' : 'Unverified'}
              </span>
            </div>
            <p className={`text-xs max-w-2xl leading-relaxed ${isWhiteGlass ? 'text-slate-600' : 'text-slate-300'}`}>
              {isRejected
                ? userProfile.kycRejectionReason ||
                  'Your previous KYC submission was declined. Re-upload clear Front/Back document photos and a live selfie.'
                : 'Verify your National ID, Passport, or Driving License from any country worldwide with automated Free AI OCR extraction and live selfie check.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => selectNav('kyc-verification')}
            className="neu-gold-button inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs shrink-0"
          >
            <ShieldCheck className="w-4 h-4" />
            {isRejected ? 'Resubmit Global KYC' : 'Verify Identity (Free AI OCR)'}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  };

  // Reusable Active AI Investments Table
  const renderInvestmentsTable = () => (
    <div className={`neu-obsidian-panel rounded-2xl overflow-hidden ${isWhiteGlass ? 'text-slate-900' : 'text-slate-100'}`}>
      <div className={`px-5 py-4 border-b flex flex-wrap items-center justify-between gap-2 ${isWhiteGlass ? 'border-slate-300/70' : 'border-amber-400/15'}`}>
        <div className="flex items-center gap-2">
          <Bot className={`w-4 h-4 ${isWhiteGlass ? 'text-amber-700' : 'text-amber-400'}`} />
          <h3 className={`font-display font-bold text-sm ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>
            AI Trading Packages ({investments.length})
          </h3>
          <span
            className={`px-2 py-0.5 rounded border text-[10px] font-mono font-semibold ${
              isWhiteGlass
                ? 'bg-amber-50 border-amber-300 text-amber-800'
                : 'bg-amber-500/15 border-amber-400/35 text-amber-200'
            }`}
          >
            Standard AI Bot Line
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className={`text-xs font-mono hidden sm:inline ${isWhiteGlass ? 'text-slate-500' : 'text-slate-400'}`}>
            Mon–Fri Profit Days · Sat–Sun Weekend Rest
          </span>
          <button
            type="button"
            onClick={() => selectNav('activate-trading')}
            className={`neu-obsidian-button px-3 py-1 rounded-lg text-[11px] font-semibold ${
              isWhiteGlass ? 'text-amber-800 hover:text-slate-950' : 'text-amber-200 hover:text-white'
            }`}
          >
            + Buy AI Package
          </button>
        </div>
      </div>

      {investments.length === 0 ? (
        <div className="p-8 text-center space-y-2.5">
          <p className={`text-xs ${isWhiteGlass ? 'text-slate-500' : 'text-slate-400'}`}>
            No AI Trading Packages purchased yet. Activate Starter ($100) through Elite ($1,000) to start Mon–Fri automated AI yield.
          </p>
          <button
            type="button"
            onClick={() => selectNav('activate-trading')}
            className="neu-gold-button px-4 py-2 rounded-xl text-xs"
          >
            Activate AI Package
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr
                className={`border-b font-semibold uppercase text-[10px] tracking-wider ${
                  isWhiteGlass
                    ? 'wg-table-head border-slate-300/70 text-slate-600'
                    : 'bg-slate-900/80 border-slate-800 text-slate-400'
                }`}
              >
                <th className="py-3 px-4">ID</th>
                <th className="py-3 px-4">Deployed Capital</th>
                <th className="py-3 px-4">Daily Target &amp; Profit</th>
                <th className="py-3 px-4">200 Profit-Day Progress</th>
                <th className="py-3 px-4">Fund Type</th>
                <th className="py-3 px-4">AI Bot Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${isWhiteGlass ? 'divide-slate-200/90' : 'divide-slate-800/80'}`}>
              {investments.map((inv) => {
                const m = getInvestmentMetrics(inv);
                const isMentorVolLocked = Boolean(inv.isMentorGifted && !mentorVolumeStatus.unlocked);
                const isLockedMentorVault = inv.isMentorGifted && !isGiftedVaultUnlocked;
                const displayGenerated = isLockedMentorVault ? 0 : m.totalProfitGenerated;
                const displayUnclaimed = isLockedMentorVault ? 0 : m.unclaimedProfit;
                const isClaimElapsedLocked = !isLockedMentorVault && !m.isProfitClaimDateEligible;
                const relatedWd = withdrawals.find(
                  (w) => w.investmentId === inv.id && w.type === 'manual_capital'
                );

                return (
                  <tr key={inv.id} className={isWhiteGlass ? 'hover:bg-white/60' : 'hover:bg-slate-900/50'}>
                    <td className={`py-3.5 px-4 font-mono font-bold whitespace-nowrap ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>
                      #{inv.packageNumber}
                      <div className={`text-[11px] font-sans font-normal ${isWhiteGlass ? 'text-slate-500' : 'text-slate-400'}`}>
                        {inv.packageName}
                      </div>
                    </td>
                    <td className={`py-3.5 px-4 font-mono font-bold tabular-nums whitespace-nowrap ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>
                      {inv.capital.toFixed(2)} ₮
                      <div className={`text-[11px] font-normal ${isWhiteGlass ? 'text-slate-500' : 'text-slate-400'}`}>
                        {isMentorVolLocked
                          ? `4× Vol: $${mentorVolumeStatus.broughtVolume.toFixed(0)}/$${mentorVolumeStatus.requiredVolume.toFixed(0)}`
                          : isLockedMentorVault
                          ? 'Awaiting package activation'
                          : 'Weekly Claim (Friday)'}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono tabular-nums whitespace-nowrap">
                      <span
                        className={`font-bold ${
                          isLockedMentorVault
                            ? isWhiteGlass ? 'text-slate-500' : 'text-slate-400'
                            : isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'
                        }`}
                      >
                        {isMentorVolLocked
                          ? '0% ($0.00/d — 4× Vol Required)'
                          : isLockedMentorVault
                          ? '0% ($0.00/d — Buy Package)'
                          : `${inv.dailyPercent}% ($${m.dailyDollarTarget.toFixed(2)}/d)`}
                      </span>
                      <div className={`text-[11px] ${isWhiteGlass ? 'text-slate-600' : 'text-slate-300'}`}>
                        Gen: ${displayGenerated.toFixed(2)} · Unclaimed: ${displayUnclaimed.toFixed(2)}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 min-w-[170px]">
                      <div className={`flex justify-between font-mono text-[11px] tabular-nums mb-1 ${isWhiteGlass ? 'text-slate-600' : 'text-slate-300'}`}>
                        <span>
                          {isLockedMentorVault ? 0 : m.completedProfitDays} / {inv.totalProfitDays} days
                        </span>
                        <span>{isLockedMentorVault ? inv.totalProfitDays : m.remainingProfitDays} left</span>
                      </div>
                      <div className={`h-1.5 rounded-full overflow-hidden ${isWhiteGlass ? 'bg-slate-300/80' : 'bg-slate-800'}`}>
                        <div
                          className="h-full bg-orange-500 rounded-full"
                          style={{ width: `${isLockedMentorVault ? 0 : m.progressPercent}%` }}
                        />
                      </div>
                      <div className="text-[10px] text-slate-500 mt-1">
                        {isMentorVolLocked
                          ? `Bring $${mentorVolumeStatus.remainingVolume.toFixed(2)} more volume to unlock yield`
                          : isLockedMentorVault
                          ? 'Paused until a package is purchased'
                          : isClaimElapsedLocked
                          ? `Next Friday claim: ${m.profitClaimUnlockDateLabel} (${m.daysRemainingForProfitClaim}d)`
                          : `Est. ${m.estimatedCompletionLabel}`}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                          inv.isMentorGifted
                            ? isWhiteGlass
                              ? 'bg-sky-50 text-sky-800 border-sky-300'
                              : 'bg-sky-500/20 text-sky-300 border-sky-500/30'
                            : isWhiteGlass
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                            : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                        }`}
                      >
                        {inv.isMentorGifted ? 'Partner Allocation' : 'Actual User'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                          inv.status === 'capital_withdrawn'
                            ? isWhiteGlass ? 'bg-sky-50 text-sky-800 border-sky-300' : 'bg-sky-500/20 text-sky-300 border-sky-500/30'
                            : inv.status === 'capital_requested'
                            ? isWhiteGlass ? 'bg-amber-50 text-amber-800 border-amber-300' : 'bg-amber-500/20 text-amber-300 border-amber-500/35'
                            : isLockedMentorVault
                            ? isWhiteGlass ? 'bg-amber-50 text-amber-800 border-amber-300' : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                            : platformConfig.globalPaused
                            ? isWhiteGlass ? 'bg-red-50 text-red-700 border-red-300' : 'bg-red-500/20 text-red-300 border-red-500/30'
                            : m.isWeekendRest
                            ? isWhiteGlass ? 'bg-amber-50 text-amber-800 border-amber-300' : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                            : isWhiteGlass ? 'bg-emerald-50 text-emerald-800 border-emerald-300' : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                        }`}
                      >
                        {inv.status === 'capital_withdrawn'
                          ? 'Capital Withdrawn'
                          : inv.status === 'capital_requested'
                          ? 'Capital Requested'
                          : isMentorVolLocked
                          ? 'Locked (4× Vol)'
                          : isLockedMentorVault
                          ? 'Inactive (Buy Package)'
                          : platformConfig.globalPaused
                          ? 'Trading Paused'
                          : m.isWeekendRest
                          ? 'Weekend Rest'
                          : 'AI Active (Mon–Fri)'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-2">
                      {inv.status !== 'capital_requested' && inv.status !== 'capital_withdrawn' && (
                        isMentorVolLocked ? (
                          <span
                            title={`Bring $${mentorVolumeStatus.remainingVolume.toFixed(2)} more referred volume ($${mentorVolumeStatus.broughtVolume.toFixed(2)} / $${mentorVolumeStatus.requiredVolume.toFixed(2)}) to unlock daily profit.`}
                            className={`inline-block px-2.5 py-1 rounded border text-[11px] font-semibold ${
                              isWhiteGlass
                                ? 'border-amber-300 bg-amber-50 text-amber-800'
                                : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                            }`}
                          >
                            4× Volume Required
                          </span>
                        ) : isLockedMentorVault ? (
                          <button
                            type="button"
                            onClick={() => selectNav('activate-trading')}
                            title="Purchase at least one AI Package or ATX Booster Package to activate income."
                            className={`px-2.5 py-1 rounded border text-[11px] font-semibold ${
                              isWhiteGlass
                                ? 'bg-amber-50 hover:bg-amber-100 border-amber-300 text-amber-800'
                                : 'bg-amber-500/20 hover:bg-amber-500/30 border-amber-500/45 text-amber-300'
                            }`}
                          >
                            Buy Package to Earn
                          </button>
                        ) : isClaimElapsedLocked ? (
                          <span
                            title={`Weekly profit claims are open on Fridays only (UTC). Next claim window: ${m.profitClaimUnlockDateLabel}.`}
                            className={`inline-block px-2.5 py-1 rounded border text-[11px] font-mono font-semibold ${
                              isWhiteGlass
                                ? 'border-amber-300 bg-amber-50 text-amber-800'
                                : 'border-amber-500/35 bg-amber-500/10 text-amber-300'
                            }`}
                          >
                            Claim Friday ({m.daysRemainingForProfitClaim}d)
                          </span>
                        ) : displayUnclaimed > 0 ? (
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={async () => {
                              setBusyAction(true);
                              try {
                                const amt = await claimInvestmentProfit(inv);
                                notify('ok', `Claimed $${amt.toFixed(2)} into your Income Wallet.`);
                              } catch (err) {
                                notify('err', (err as Error).message);
                              } finally {
                                setBusyAction(false);
                              }
                            }}
                            className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold"
                          >
                            Claim ${displayUnclaimed.toFixed(2)}
                          </button>
                        ) : null
                      )}

                      {inv.isMentorGifted ? (
                        <span className={`px-2.5 py-1 rounded border text-[11px] ${isWhiteGlass ? 'border-slate-300 text-slate-500' : 'border-slate-700 text-slate-400'}`}>
                          {isMentorVolLocked
                            ? 'Non-withdrawable Gift'
                            : hasPurchasedPackage
                            ? 'Non-withdrawable Gift'
                            : 'No Income Without Package'}
                        </span>
                      ) : inv.status === 'capital_requested' || inv.status === 'capital_withdrawn' ? (
                        <button
                          type="button"
                          onClick={() => {
                            if (relatedWd) {
                              setSelectedBreakdown(relatedWd);
                            } else {
                              const fallbackBreakdown = computeCapitalWithdrawalBreakdown(
                                inv.capital,
                                capitalFeePercent
                              );
                              setSelectedBreakdown({
                                id: inv.id,
                                uid: inv.uid,
                                userEmail: userProfile.email,
                                userName: userProfile.fullName,
                                type: 'manual_capital',
                                source: 'elite_capital',
                                investmentId: inv.id,
                                packageNumber: inv.packageNumber,
                                investmentDate: formatTimestamp(inv.createdAt, inv.startedAtMs),
                                principalCapital: inv.capital,
                                totalProfitGenerated: m.totalProfitGenerated,
                                amountUsd: inv.capital,
                                feeUsd: fallbackBreakdown.feeUsd,
                                netPayoutUsd: fallbackBreakdown.netPayoutUsd,
                                network: 'USDT_TRC20',
                                destinationAddress: 'On file',
                                status: inv.status === 'capital_withdrawn' ? 'approved' : 'pending',
                                adminNote: '',
                              });
                            }
                          }}
                          className="px-3 py-1 rounded bg-amber-400 hover:bg-amber-300 text-slate-900 text-[11px] font-semibold"
                        >
                          {inv.status === 'capital_withdrawn' ? 'Capital Settled' : 'Review Pending'}
                        </button>
                      ) : !m.isCapitalUnlockEligible ? (
                        <button
                          type="button"
                          disabled
                          title={`Capital withdrawal unlocks 1 month (30 days) after purchase (${m.capitalUnlockDateLabel}).`}
                          className={`px-3 py-1 rounded border text-[11px] font-mono font-semibold cursor-not-allowed ${
                            isWhiteGlass
                              ? 'border-slate-300 bg-slate-200/70 text-slate-500'
                              : 'border-slate-700 bg-slate-800/70 text-slate-400'
                          }`}
                        >
                          Capital in {m.daysRemainingForCapital}d ({m.capitalUnlockDateLabel})
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setCapitalTargetBooster(null);
                            setCapitalTargetInv(inv);
                          }}
                          title={`Submit a Capital Withdraw Request (${capitalFeePercent}% fee applies).`}
                          className="px-3 py-1 rounded bg-orange-600 hover:bg-orange-500 text-white text-[11px] font-semibold"
                        >
                          Capital Withdraw Request ({capitalFeePercent}% Fee)
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );

  // Reusable Active ATX Booster Nodes Table
  const renderBoosterNodesTable = () => (
    <div className={`neu-obsidian-panel rounded-2xl overflow-hidden ${isWhiteGlass ? 'text-slate-900' : 'text-slate-100'}`}>
      <div className={`px-5 py-4 border-b flex flex-wrap items-center justify-between gap-2 ${isWhiteGlass ? 'border-slate-300/70' : 'border-amber-400/15'}`}>
        <div className="flex items-center gap-2">
          <Cpu className={`w-4 h-4 ${isWhiteGlass ? 'text-amber-700' : 'text-amber-400'}`} />
          <h3 className={`font-display font-bold text-sm ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>
            {boosterBrandLabel} Packages ({boosterNodes.length})
          </h3>
          <span
            className={`px-2 py-0.5 rounded border text-[10px] font-mono font-semibold ${
              isWhiteGlass
                ? 'bg-amber-50 border-amber-300 text-amber-800'
                : 'bg-amber-500/15 border-amber-400/35 text-amber-200'
            }`}
          >
            Booster Compute Engine
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className={`text-xs font-mono hidden sm:inline ${isWhiteGlass ? 'text-slate-500' : 'text-slate-400'}`}>
            200 Mon–Fri Profit Days · Turbo Telemetry
          </span>
          <button
            type="button"
            onClick={() => selectNav('booster')}
            className={`neu-obsidian-button px-3 py-1 rounded-lg text-[11px] font-semibold ${
              isWhiteGlass ? 'text-amber-800 hover:text-slate-950' : 'text-amber-200 hover:text-white'
            }`}
          >
            + Buy {boosterBrandLabel}
          </button>
        </div>
      </div>

      {boosterNodes.length === 0 ? (
        <div className="p-8 text-center space-y-2.5">
          <p className={`text-xs ${isWhiteGlass ? 'text-slate-500' : 'text-slate-400'}`}>
            No {boosterBrandLabel} packages purchased yet. Activate a separate {boosterBrandLabel} compute node tier to stack boosted weekday yields alongside AI Trading Packages.
          </p>
          <button
            type="button"
            onClick={() => selectNav('booster')}
            className="neu-gold-button px-4 py-2 rounded-xl text-xs"
          >
            Explore {boosterBrandLabel} Packages
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr
                className={`border-b font-semibold uppercase text-[10px] tracking-wider ${
                  isWhiteGlass
                    ? 'wg-table-head border-slate-300/70 text-slate-600'
                    : 'bg-slate-900/80 border-slate-800 text-slate-400'
                }`}
              >
                <th className="py-3 px-4">Booster Tier</th>
                <th className="py-3 px-4">Deployed Capital</th>
                <th className="py-3 px-4">Daily Target &amp; Profit</th>
                <th className="py-3 px-4">200 Profit-Day Progress</th>
                <th className="py-3 px-4">Turbo Mode</th>
                <th className="py-3 px-4">Node Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${isWhiteGlass ? 'divide-slate-200/90' : 'divide-slate-800/80'}`}>
              {boosterNodes.map((node, idx) => {
                const m = getBoosterMetrics(node);
                return (
                  <tr key={node.id} className={isWhiteGlass ? 'hover:bg-white/60' : 'hover:bg-slate-900/50'}>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className={`font-mono font-bold flex items-center gap-1.5 ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>
                        <span>#{boosterNodes.length - idx} {node.tierName}</span>
                      </div>
                      <div className={`text-[11px] font-mono ${isWhiteGlass ? 'text-amber-700' : 'text-amber-300'}`}>
                        {node.boosterBrandSnapshot || boosterBrandLabel} · {node.boostPowerLabel}
                      </div>
                    </td>
                    <td className={`py-3.5 px-4 font-mono font-bold tabular-nums whitespace-nowrap ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>
                      {node.capital.toFixed(2)} ₮
                      <div className={`text-[11px] font-normal ${isWhiteGlass ? 'text-slate-500' : 'text-slate-400'}`}>
                        Weekly Claim (Friday)
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono tabular-nums whitespace-nowrap">
                      <span className={`font-bold ${isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'}`}>
                        {node.dailyPercent}% (${m.dailyDollarTarget.toFixed(2)}/d)
                      </span>
                      <div className={`text-[11px] ${isWhiteGlass ? 'text-slate-600' : 'text-slate-300'}`}>
                        Gen: ${m.totalProfitGenerated.toFixed(2)} · Unclaimed: ${m.unclaimedProfit.toFixed(2)}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 min-w-[170px]">
                      <div className={`flex justify-between font-mono text-[11px] tabular-nums mb-1 ${isWhiteGlass ? 'text-slate-600' : 'text-slate-300'}`}>
                        <span>
                          {m.completedProfitDays} / {node.totalProfitDays || 200} days
                        </span>
                        <span>{m.remainingProfitDays} left</span>
                      </div>
                      <div className={`h-1.5 rounded-full overflow-hidden ${isWhiteGlass ? 'bg-slate-300/80' : 'bg-slate-800'}`}>
                        <div
                          className="h-full bg-amber-400 rounded-full"
                          style={{ width: `${m.progressPercent}%` }}
                        />
                      </div>
                      <div className="text-[10px] text-slate-500 mt-1">
                        {!m.isProfitClaimDateEligible
                          ? `Next Friday claim: ${m.profitClaimUnlockDateLabel} (${m.daysRemainingForProfitClaim}d)`
                          : `Est. ${m.estimatedCompletionLabel}`}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <button
                        type="button"
                        disabled={busyAction || node.status !== 'active'}
                        onClick={async () => {
                          setBusyAction(true);
                          try {
                            await toggleBoosterNodeTurbo(node.id, !node.turboMode);
                            notify(
                              'ok',
                              `${node.tierName} Turbo Mode ${!node.turboMode ? 'enabled' : 'switched to Eco'}.`
                            );
                          } catch (err) {
                            notify('err', (err as Error).message);
                          } finally {
                            setBusyAction(false);
                          }
                        }}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                          node.turboMode
                            ? isWhiteGlass
                              ? 'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100'
                              : 'bg-amber-500/20 text-amber-300 border-amber-500/40 hover:bg-amber-500/30'
                            : isWhiteGlass
                            ? 'bg-slate-200/70 text-slate-700 border-slate-300 hover:border-slate-400'
                            : 'bg-slate-800/80 text-slate-300 border-slate-700 hover:border-slate-500'
                        }`}
                      >
                        {node.turboMode ? 'Turbo ON' : 'Eco Mode'}
                      </button>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                          node.status === 'capital_withdrawn'
                            ? isWhiteGlass ? 'bg-sky-50 text-sky-800 border-sky-300' : 'bg-sky-500/20 text-sky-300 border border-sky-500/30'
                            : node.status === 'capital_requested'
                            ? isWhiteGlass ? 'bg-amber-50 text-amber-800 border-amber-300' : 'bg-amber-500/20 text-amber-300 border border-amber-500/35'
                            : platformConfig.globalPaused
                            ? isWhiteGlass ? 'bg-red-50 text-red-700 border-red-300' : 'bg-red-500/20 text-red-300 border border-red-500/30'
                            : node.status === 'completed'
                            ? isWhiteGlass ? 'bg-sky-50 text-sky-800 border-sky-300' : 'bg-sky-500/20 text-sky-300 border border-sky-500/30'
                            : m.isWeekendRest
                            ? isWhiteGlass ? 'bg-amber-50 text-amber-800 border-amber-300' : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                            : isWhiteGlass ? 'bg-emerald-50 text-emerald-800 border-emerald-300' : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                        }`}
                      >
                        {node.status === 'capital_withdrawn'
                          ? 'Capital Withdrawn'
                          : node.status === 'capital_requested'
                          ? 'Capital Requested'
                          : platformConfig.globalPaused
                          ? 'Paused'
                          : node.status === 'completed'
                          ? 'Cycle Completed'
                          : m.isWeekendRest
                          ? 'Weekend Rest'
                          : 'Booster Live (Mon–Fri)'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-2">
                      {node.status !== 'capital_requested' && node.status !== 'capital_withdrawn' && (
                        !m.isProfitClaimDateEligible ? (
                          <span
                            title={`Weekly profit claims are open on Fridays only (UTC). Next claim window: ${m.profitClaimUnlockDateLabel}.`}
                            className={`inline-block px-2.5 py-1 rounded border text-[11px] font-mono font-semibold ${
                              isWhiteGlass
                                ? 'border-amber-300 bg-amber-50 text-amber-800'
                                : 'border-amber-500/35 bg-amber-500/10 text-amber-300'
                            }`}
                          >
                            Claim Friday ({m.daysRemainingForProfitClaim}d)
                          </span>
                        ) : m.unclaimedProfit > 0 ? (
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={async () => {
                              setBusyAction(true);
                              try {
                                const amt = await claimBoosterProfit(node);
                                notify(
                                  'ok',
                                  `Claimed $${amt.toFixed(2)} from ${node.tierName} into your Income Wallet.`
                                );
                              } catch (err) {
                                notify('err', (err as Error).message);
                              } finally {
                                setBusyAction(false);
                              }
                            }}
                            className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold"
                          >
                            Claim ${m.unclaimedProfit.toFixed(2)}
                          </button>
                        ) : null
                      )}

                      {node.status === 'capital_requested' || node.status === 'capital_withdrawn' ? (
                        <button
                          type="button"
                          onClick={() => {
                            const relatedBoosterWd = withdrawals.find(
                              (w) => w.investmentId === node.id && w.type === 'manual_capital'
                            );
                            if (relatedBoosterWd) {
                              setSelectedBreakdown(relatedBoosterWd);
                            } else {
                              const fallbackBreakdown = computeCapitalWithdrawalBreakdown(
                                node.capital,
                                capitalFeePercent
                              );
                              setSelectedBreakdown({
                                id: node.id,
                                uid: node.uid,
                                userEmail: userProfile.email,
                                userName: userProfile.fullName,
                                type: 'manual_capital',
                                source: 'booster_capital',
                                investmentId: node.id,
                                packageNumber: boosterNodes.length - idx,
                                investmentDate: formatTimestamp(node.createdAt, node.startedAtMs),
                                principalCapital: node.capital,
                                totalProfitGenerated: m.totalProfitGenerated,
                                amountUsd: node.capital,
                                feeUsd: fallbackBreakdown.feeUsd,
                                netPayoutUsd: fallbackBreakdown.netPayoutUsd,
                                network: 'USDT_TRC20',
                                destinationAddress: 'On file',
                                status: node.status === 'capital_withdrawn' ? 'approved' : 'pending',
                                adminNote: '',
                              });
                            }
                          }}
                          className="px-3 py-1 rounded bg-amber-400 hover:bg-amber-300 text-slate-900 text-[11px] font-semibold"
                        >
                          {node.status === 'capital_withdrawn' ? 'Capital Settled' : 'Review Pending'}
                        </button>
                      ) : !m.isCapitalUnlockEligible ? (
                        <button
                          type="button"
                          disabled
                          title={`Capital withdrawal unlocks 1 month (30 days) after booster purchase (${m.capitalUnlockDateLabel}).`}
                          className={`px-3 py-1 rounded border text-[11px] font-mono font-semibold cursor-not-allowed ${
                            isWhiteGlass
                              ? 'border-slate-300 bg-slate-200/70 text-slate-500'
                              : 'border-slate-700 bg-slate-800/70 text-slate-400'
                          }`}
                        >
                          Capital in {m.daysRemainingForCapital}d ({m.capitalUnlockDateLabel})
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setCapitalTargetInv(null);
                            setCapitalTargetBooster({
                              node,
                              packageNumber: boosterNodes.length - idx,
                            });
                          }}
                          title={`Submit a Capital Withdraw Request (${capitalFeePercent}% fee applies).`}
                          className="px-3 py-1 rounded bg-orange-600 hover:bg-orange-500 text-white text-[11px] font-semibold"
                        >
                          Capital Withdraw Request ({capitalFeePercent}% Fee)
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );

  // Unified My Active Packages Hub (tracks both AI Trading Packages & ATX Booster Packages)
  const renderMyActivePackagesHub = (compact = false) => (
    <section className="space-y-4">
      {!compact && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className={`font-display font-bold text-lg flex items-center gap-2 ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>
                <Bot className={`w-5 h-5 ${isWhiteGlass ? 'text-amber-700' : 'text-orange-400'}`} />
                My Active Packages
              </h2>
              <p className={`text-xs mt-0.5 ${isWhiteGlass ? 'text-slate-600' : 'text-slate-300'}`}>
                Track all your purchased AI Trading Packages and {boosterBrandLabel} Packages in one unified portfolio tab.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => selectNav('activate-trading')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold transition-colors shadow-sm"
              >
                <Zap className="w-3.5 h-3.5" />
                Buy AI Package
              </button>
              {platformConfig.boosterConfig?.enabled !== false && (
                <button
                  type="button"
                  onClick={() => selectNav('booster')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition-colors shadow-sm"
                >
                  <Cpu className="w-3.5 h-3.5" />
                  Buy {boosterBrandLabel}
                </button>
              )}
            </div>
          </div>

          {/* Clear 2-Line Package Info Strip */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className={`rounded-xl p-4 flex items-start gap-3 border ${isWhiteGlass ? 'wg-neu-tile border-orange-300/70' : 'bg-[#0B111E]/82 border-orange-500/30'}`}>
              <div className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${isWhiteGlass ? 'bg-orange-50 border-orange-300 text-orange-700' : 'bg-orange-500/15 border-orange-500/30 text-orange-400'}`}>
                <Bot className="w-4 h-4" />
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className={`text-xs font-bold ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>1. Activate AI Packages</span>
                  <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${isWhiteGlass ? 'bg-orange-100 text-orange-800' : 'bg-orange-500/15 text-orange-300'}`}>
                    {investments.length} Owned
                  </span>
                </div>
                <p className={`text-[11px] leading-relaxed ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
                  Standard automated Mon–Fri AI trading plans (Starter $100 – Elite $1,000) with 200 profit-day payouts and principal capital unlock control.
                </p>
              </div>
            </div>

            <div className={`rounded-xl p-4 flex items-start gap-3 border ${isWhiteGlass ? 'wg-neu-tile border-amber-300/70' : 'bg-[#0B111E]/82 border-amber-500/30'}`}>
              <div className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${isWhiteGlass ? 'bg-amber-50 border-amber-300 text-amber-700' : 'bg-amber-500/15 border-amber-500/30 text-amber-400'}`}>
                <Cpu className="w-4 h-4" />
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className={`text-xs font-bold ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>2. {boosterBrandLabel} Packages</span>
                  <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${isWhiteGlass ? 'bg-amber-100 text-amber-800' : 'bg-amber-500/15 text-amber-300'}`}>
                    {boosterNodes.length} Owned
                  </span>
                </div>
                <p className={`text-[11px] leading-relaxed ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
                  Separate high-output compute booster node tiers with Turbo Mode acceleration and independent 200-day Mon–Fri profit settlements.
                </p>
              </div>
            </div>
          </div>

          {/* Portfolio Summary KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className={`rounded-xl p-4 border ${isWhiteGlass ? 'wg-kpi-card border-white/80' : 'bg-[#0B111E]/80 border-slate-700/70'}`}>
              <div className={`text-[10px] font-mono uppercase tracking-wider ${isWhiteGlass ? 'text-slate-500' : 'text-slate-400'}`}>
                Total Packages Bought
              </div>
              <div className={`font-mono font-extrabold text-2xl mt-1 tabular-nums ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>
                {totalPurchasedPackagesCount}
              </div>
              <div className={`text-[11px] mt-0.5 ${isWhiteGlass ? 'text-slate-500' : 'text-slate-400'}`}>
                {investments.length} AI · {boosterNodes.length} {boosterBrandLabel}
              </div>
            </div>

            <div className={`rounded-xl p-4 border ${isWhiteGlass ? 'wg-kpi-card border-white/80' : 'bg-[#0B111E]/80 border-slate-700/70'}`}>
              <div className={`text-[10px] font-mono uppercase tracking-wider ${isWhiteGlass ? 'text-slate-500' : 'text-slate-400'}`}>
                Active Deployed Capital
              </div>
              <div className={`font-mono font-extrabold text-2xl mt-1 tabular-nums ${isWhiteGlass ? 'text-amber-700' : 'text-orange-400'}`}>
                ${activeCapital.toFixed(2)}
              </div>
              <div className={`text-[11px] mt-0.5 ${isWhiteGlass ? 'text-slate-500' : 'text-slate-400'}`}>
                {totalActivePackagesCount} currently running
              </div>
            </div>

            <div className={`rounded-xl p-4 border ${isWhiteGlass ? 'wg-kpi-card border-white/80' : 'bg-[#0B111E]/80 border-slate-700/70'}`}>
              <div className={`text-[10px] font-mono uppercase tracking-wider ${isWhiteGlass ? 'text-slate-500' : 'text-slate-400'}`}>
                Combined Weekday Target
              </div>
              <div className={`font-mono font-extrabold text-2xl mt-1 tabular-nums ${isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'}`}>
                ${totalDailyTargetUsd.toFixed(2)}/d
              </div>
              <div className={`text-[11px] mt-0.5 ${isWhiteGlass ? 'text-slate-500' : 'text-slate-400'}`}>
                200d Proj: ${totalProjectedReturn.toFixed(2)}
              </div>
            </div>

            <div className={`rounded-xl p-4 border ${isWhiteGlass ? 'wg-kpi-card border-white/80' : 'bg-[#0B111E]/80 border-slate-700/70'}`}>
              <div className={`text-[10px] font-mono uppercase tracking-wider ${isWhiteGlass ? 'text-slate-500' : 'text-slate-400'}`}>
                Total Profit Generated
              </div>
              <div className={`font-mono font-extrabold text-2xl mt-1 tabular-nums ${isWhiteGlass ? 'text-sky-700' : 'text-sky-400'}`}>
                ${totalProfitGeneratedAll.toFixed(2)}
              </div>
              <div className={`text-[11px] mt-0.5 font-mono ${isWhiteGlass ? 'text-emerald-700' : 'text-emerald-300'}`}>
                Unclaimed: ${totalUnclaimedAll.toFixed(2)}
              </div>
            </div>
          </div>

          {/* Filter Tabs */}
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', label: `All Active Packages (${totalPurchasedPackagesCount})` },
                { id: 'ai', label: `AI Trading Packages (${investments.length})` },
                { id: 'booster', label: `${boosterBrandLabel} Packages (${boosterNodes.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActivePackagesFilter(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${
                  activePackagesFilter === tab.id
                    ? 'neu-gold-button'
                    : isWhiteGlass
                    ? 'neu-obsidian-button text-slate-700 hover:text-amber-800'
                    : 'neu-obsidian-button text-slate-300 hover:text-amber-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </>
      )}

      {compact ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className={`font-display font-bold text-sm flex items-center gap-2 ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>
              <Activity className={`w-4 h-4 ${isWhiteGlass ? 'text-amber-700' : 'text-amber-400'}`} />
              My Active Packages ({totalPurchasedPackagesCount})
            </h3>
            <button
              type="button"
              onClick={() => selectNav('my-packages')}
              className={`text-xs font-semibold hover:underline inline-flex items-center gap-1 ${isWhiteGlass ? 'text-amber-700 hover:text-amber-800' : 'text-amber-300 hover:text-amber-200'}`}
            >
              Open Full Package Manager <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {renderInvestmentsTable()}
          {(boosterNodes.length > 0 || platformConfig.boosterConfig?.enabled !== false) &&
            renderBoosterNodesTable()}
        </div>
      ) : (
        <div className="space-y-5">
          {(activePackagesFilter === 'all' || activePackagesFilter === 'ai') && renderInvestmentsTable()}
          {(activePackagesFilter === 'all' || activePackagesFilter === 'booster') && renderBoosterNodesTable()}
        </div>
      )}
    </section>
  );

  return (
    <div className={`relative z-10 min-h-screen bg-transparent flex ${isWhiteGlass ? 'text-slate-900' : 'text-slate-100'}`}>
      {/* LEFT OBSIDIAN-GOLD GLASS SIDEBAR (Desktop Fixed + Mobile Drawer) — STRICTLY NO ADMIN OR MENTOR UI */}
      <aside
        className={`glass-obsidian-bar fixed inset-y-0 left-0 z-40 w-60 flex flex-col border-r transition-transform duration-200 lg:static lg:translate-x-0 ${
          isWhiteGlass ? 'text-slate-700 border-slate-300/70' : 'text-slate-300 border-amber-400/15'
        } ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'}`}
      >
        {/* Sidebar Brand Header */}
        <div className={`h-16 px-4 flex items-center justify-between border-b shrink-0 ${isWhiteGlass ? 'border-slate-300/70' : 'border-amber-400/15'}`}>
          <div className="flex items-center gap-2.5 min-w-0">
            <AlphatradexLogo3D variant="mark" size="sm" companyName={platformConfig.companyName} />
            <div className="min-w-0">
              <div className={`font-display font-bold text-sm truncate ${isWhiteGlass ? 'text-amber-800' : 'text-gold-gradient'}`}>
                {platformConfig.companyName}
              </div>
              <div className={`text-[10px] font-mono truncate ${isWhiteGlass ? 'text-slate-500' : 'text-slate-400'}`}>
                {userProfile.handle}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className={`lg:hidden ${isWhiteGlass ? 'text-slate-500 hover:text-slate-900' : 'text-slate-400 hover:text-amber-200'}`}
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Grouped Sidebar Links */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {sidebarGroups.map((group) => (
            <div key={group.heading} className="space-y-1">
              <div className={`px-3 text-[10px] font-mono font-semibold tracking-wider uppercase ${isWhiteGlass ? 'text-amber-700/80' : 'text-amber-300/60'}`}>
                {group.heading}
              </div>
              {group.items.map(({ id, label, Icon }) => {
                const active = activeNav === id;
                const isMentorLauncher = id === 'referral-mentor-desk' && userProfile.isMentor && Boolean(onOpenMentorDashboard);
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      if (isMentorLauncher && onOpenMentorDashboard) {
                        setMobileMenuOpen(false);
                        onOpenMentorDashboard();
                      } else {
                        selectNav(id);
                      }
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-medium transition-all text-left ${
                      isMentorLauncher
                        ? isWhiteGlass
                          ? 'bg-amber-50 text-amber-800 border border-amber-300 hover:bg-amber-100'
                          : 'bg-amber-500/15 text-amber-200 border border-amber-400/40 hover:bg-amber-500/25'
                        : active
                        ? isWhiteGlass
                          ? 'neu-obsidian-tile border-amber-400/60 text-amber-900 font-semibold'
                          : 'neu-obsidian-tile border-amber-400/40 text-amber-100 font-semibold'
                        : isWhiteGlass
                        ? 'text-slate-600 hover:text-slate-950 hover:bg-white/60'
                        : 'text-slate-400 hover:text-amber-100 hover:bg-white/[0.04]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          isMentorLauncher || active
                            ? isWhiteGlass ? 'text-amber-700' : 'text-amber-400'
                            : isWhiteGlass ? 'text-slate-500' : 'text-slate-500'
                        }`}
                      />
                      <span className="truncate">{label}</span>
                    </span>
                    {id === 'my-packages' && totalPurchasedPackagesCount > 0 && (
                      <span
                        className={`px-1.5 py-0.5 rounded-md border font-mono text-[10px] font-bold shrink-0 ${
                          isWhiteGlass
                            ? 'bg-amber-100 border-amber-300 text-amber-800'
                            : 'bg-amber-500/20 border-amber-400/40 text-amber-200'
                        }`}
                      >
                        {totalPurchasedPackagesCount}
                      </span>
                    )}
                    {isMentorLauncher && (
                      <ArrowUpRight className={`w-3.5 h-3.5 shrink-0 ${isWhiteGlass ? 'text-amber-700' : 'text-amber-400'}`} />
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Sidebar Bottom Theme Switcher, Install App, Home Page & Sign Out */}
        <div className={`p-3 border-t space-y-2 shrink-0 ${isWhiteGlass ? 'border-slate-300/70' : 'border-amber-400/15'}`}>
          <ThemeSwitcher variant="drawer" />
          <PWAInstallButton variant="drawer" companyName={platformConfig.companyName} />
          {onOpenHomePage && (
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenHomePage('home');
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors ${
                isWhiteGlass
                  ? 'text-slate-700 hover:text-amber-800 hover:bg-white/60'
                  : 'text-slate-300 hover:text-amber-100 hover:bg-white/[0.04]'
              }`}
            >
              <Home className={`w-4 h-4 ${isWhiteGlass ? 'text-amber-700' : 'text-amber-400'}`} />
              <span>Home Page</span>
            </button>
          )}
          <button
            type="button"
            onClick={signOutUser}
            className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors ${
              isWhiteGlass
                ? 'text-slate-600 hover:text-slate-950 hover:bg-white/60'
                : 'text-slate-400 hover:text-white hover:bg-white/[0.04]'
            }`}
          >
            <LogOut className="w-4 h-4 text-slate-500" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/65 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* RIGHT MAIN WORKSPACE */}
      <div className="flex-1 min-w-0 flex flex-col">
        <div className="sticky top-0 z-20">
          <MarketTickerBar
            pumpFunToken={platformConfig.pumpFunToken}
            onSelectAsset={(symbol) => {
              if (symbol.startsWith('USDT') || symbol.startsWith('SOL')) {
                setShowDepositModal(true);
              } else if (symbol.startsWith('XAU')) {
                selectNav('forex-market');
              } else if (
                symbol.startsWith((platformConfig.pumpFunToken.ticker || 'ATX').toUpperCase())
              ) {
                selectNav('pump-fun');
              } else {
                selectNav('activate-trading');
              }
            }}
          />

          {/* Obsidian-Gold Glass Top Utility Header */}
          <header className={`glass-obsidian-bar h-16 border-b px-3 sm:px-5 flex items-center justify-between gap-2 sm:gap-3 ${isWhiteGlass ? 'border-slate-300/70' : 'border-amber-400/15'}`}>
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className={`neu-obsidian-button lg:hidden p-2 rounded-xl shrink-0 ${isWhiteGlass ? 'text-amber-800 hover:text-slate-950' : 'text-amber-200 hover:text-white'}`}
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-xs sm:text-sm min-w-0">
              <span className={`hidden sm:inline shrink-0 ${isWhiteGlass ? 'text-amber-700/80 font-medium' : 'text-amber-300/75'}`}>Vault</span>
              <span className={`hidden sm:inline shrink-0 ${isWhiteGlass ? 'text-slate-400' : 'text-slate-600'}`}>/</span>
              <span className={`font-display font-bold truncate ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>{activeNavTitle}</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <ThemeSwitcher variant="compact" />
            <LanguageSwitcher variant={isWhiteGlass ? 'light' : 'dark'} compact />

            {userProfile.isMentor && onOpenMentorDashboard && (
              <button
                type="button"
                onClick={onOpenMentorDashboard}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                  isWhiteGlass
                    ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                    : 'border-amber-400/45 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25 hover:text-white'
                }`}
              >
                <ShieldCheck className={`w-3.5 h-3.5 shrink-0 ${isWhiteGlass ? 'text-amber-700' : 'text-amber-400'}`} />
                <span className="hidden md:inline">Mentor Dashboard</span>
                <span className="md:hidden">Mentor</span>
              </button>
            )}

            {onOpenHomePage && (
              <button
                type="button"
                onClick={() => onOpenHomePage('home')}
                className={`neu-obsidian-button inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 ${
                  isWhiteGlass ? 'text-slate-800 hover:text-amber-800' : 'text-amber-100 hover:text-white'
                }`}
              >
                <Home className={`w-3.5 h-3.5 shrink-0 ${isWhiteGlass ? 'text-amber-700' : 'text-amber-400'}`} />
                <span className="hidden xl:inline">Home Page</span>
              </button>
            )}

            <span
              className={`hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-mono border whitespace-nowrap shrink-0 ${
                platformConfig.globalPaused
                  ? isWhiteGlass ? 'bg-red-50 border-red-300 text-red-700' : 'bg-red-950/70 border-red-700/60 text-red-300'
                  : isWeekend
                  ? isWhiteGlass ? 'bg-amber-50 border-amber-300 text-amber-800' : 'bg-amber-950/70 border-amber-700/60 text-amber-300'
                  : isWhiteGlass ? 'bg-emerald-50 border-emerald-300 text-emerald-800' : 'bg-emerald-950/70 border-emerald-700/60 text-emerald-300'
              }`}
            >
              <Calendar className="w-3.5 h-3.5 shrink-0" />
              {platformConfig.globalPaused
                ? 'Paused'
                : isWeekend
                ? 'Weekend Rest (Sat–Sun)'
                : 'Mon–Fri Earning'}
            </span>

            <button
              type="button"
              onClick={() => selectNav('kyc-verification')}
              className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-md text-xs font-semibold border whitespace-nowrap shrink-0 ${
                userProfile.kycStatus === 'approved'
                  ? isWhiteGlass ? 'bg-emerald-50 text-emerald-800 border-emerald-300' : 'bg-emerald-950/70 text-emerald-300 border-emerald-700/60'
                  : userProfile.kycStatus === 'pending'
                  ? isWhiteGlass ? 'bg-amber-50 text-amber-800 border-amber-300' : 'bg-amber-950/70 text-amber-300 border-amber-700/60'
                  : isWhiteGlass ? 'bg-red-50 text-red-700 border-red-300' : 'bg-red-950/70 text-red-300 border-red-700/60'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">
                KYC:{' '}
                {userProfile.kycStatus === 'approved'
                  ? 'Verified'
                  : userProfile.kycStatus === 'pending'
                  ? 'Pending Review'
                  : userProfile.kycStatus === 'rejected'
                  ? 'Rejected'
                  : 'Unverified'}
              </span>
            </button>

            <NotificationBellPanel onOpenTrackTicket={openTrackTicket} />

            <button
              type="button"
              onClick={() => selectNav('profile-kyc')}
              title="Open Profile Management"
              className={`hidden sm:flex items-center gap-2 pl-2 border-l text-xs hover:opacity-90 transition-opacity shrink-0 ${
                isWhiteGlass ? 'border-slate-300/80' : 'border-slate-800'
              }`}
            >
              <div
                className={`w-8 h-8 rounded-full overflow-hidden border flex items-center justify-center shrink-0 ${
                  isWhiteGlass ? 'border-amber-500/60 bg-white' : 'border-orange-500/45 bg-slate-900'
                }`}
              >
                {userProfile.avatarData ? (
                  <img
                    src={userProfile.avatarData}
                    alt={`${userProfile.fullName} avatar`}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className={`font-display font-bold text-[11px] ${isWhiteGlass ? 'text-amber-700' : 'text-orange-400'}`}>
                    {(userProfile.fullName || 'VC').slice(0, 2).toUpperCase()}
                  </span>
                )}
              </div>
              <div className="hidden xl:block text-right max-w-[140px]">
                <div className={`font-semibold leading-tight truncate ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>{userProfile.fullName}</div>
                <div className={`font-mono text-[11px] truncate ${isWhiteGlass ? 'text-slate-500' : 'text-slate-400'}`}>{userProfile.handle}</div>
              </div>
            </button>
          </div>
          </header>
        </div>

        {/* Main Scrollable Content */}
        <main className="flex-1 p-4 sm:p-6 space-y-5 max-w-[1400px] w-full mx-auto">
          {/* USER-DASHBOARD-ONLY IMPORTANT ANNOUNCEMENT NOTIFICATION BAR */}
          {(() => {
            const ann = platformConfig.dashboardAnnouncement;
            if (!ann || !ann.enabled) return null;
            const title = (ann.title || '').trim();
            const msg = (ann.message || '').trim();
            if (!title && !msg) return null;
            const sig = `${ann.tone}::${title}::${msg}`;
            if (dismissedAnnSig === sig) return null;

            const toneStyles =
              ann.tone === 'urgent'
                ? {
                    wrap: isWhiteGlass
                      ? 'bg-red-50/95 border-red-300 text-red-950'
                      : 'bg-red-950/75 border-red-500/50 text-red-100',
                    tag: isWhiteGlass ? 'text-red-700' : 'text-red-300',
                    Icon: AlertTriangle,
                    label: 'Urgent Alert',
                  }
                : ann.tone === 'warning'
                ? {
                    wrap: isWhiteGlass
                      ? 'bg-amber-50/95 border-amber-300 text-amber-950'
                      : 'bg-amber-950/75 border-amber-500/50 text-amber-100',
                    tag: isWhiteGlass ? 'text-amber-800' : 'text-amber-300',
                    Icon: Bell,
                    label: 'Important Notice',
                  }
                : ann.tone === 'success'
                ? {
                    wrap: isWhiteGlass
                      ? 'bg-emerald-50/95 border-emerald-300 text-emerald-950'
                      : 'bg-emerald-950/75 border-emerald-500/50 text-emerald-100',
                    tag: isWhiteGlass ? 'text-emerald-800' : 'text-emerald-300',
                    Icon: CheckCircle2,
                    label: 'Platform Update',
                  }
                : {
                    wrap: isWhiteGlass
                      ? 'bg-white/92 border-sky-300 text-slate-900'
                      : 'bg-[#0B111E]/90 border-sky-500/45 text-slate-100',
                    tag: isWhiteGlass ? 'text-sky-700' : 'text-sky-300',
                    Icon: Megaphone,
                    label: 'Announcement',
                  };
            const ToneIcon = toneStyles.Icon;

            return (
              <div
                role="region"
                aria-label="Important Platform Announcement"
                className={`rounded-xl border backdrop-blur-md px-4 py-3 shadow-lg flex items-start justify-between gap-3 ${toneStyles.wrap}`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className={`mt-0.5 shrink-0 ${toneStyles.tag}`}>
                    <ToneIcon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className={`font-mono font-semibold uppercase tracking-wide text-[11px] ${toneStyles.tag}`}>
                        {toneStyles.label}
                      </span>
                      {title && (
                        <>
                          <span aria-hidden="true" className="opacity-50">·</span>
                          <span className={`font-display font-bold text-xs sm:text-sm ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>
                            {title}
                          </span>
                        </>
                      )}
                    </div>
                    {msg && (
                      <p className={`text-xs leading-relaxed ${isWhiteGlass ? 'text-slate-700' : 'text-slate-200/95'}`}>{msg}</p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setDismissedAnnSig(sig);
                    try {
                      localStorage.setItem('vtv_dismissed_announcement', sig);
                    } catch {
                      // Ignore storage restrictions
                    }
                  }}
                  className="text-xs font-medium opacity-75 hover:opacity-100 underline shrink-0 whitespace-nowrap"
                >
                  Hide
                </button>
              </div>
            );
          })()}

          <BannerAdSlot
            bannerAds={platformConfig.bannerAds}
            placement="all_pages"
            compact
            onCtaAction={(url) => {
              if (url === '#coin-mining-desk') {
                selectNav('pump-fun');
              } else if (url.startsWith('#')) {
                document.getElementById(url.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }
            }}
          />

          {feedback && (
            <div
              className={`p-3.5 rounded-xl border backdrop-blur-md text-xs sm:text-sm flex items-center justify-between gap-3 ${
                feedback.type === 'ok'
                  ? isWhiteGlass
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                    : 'bg-emerald-950/80 border-emerald-600/50 text-emerald-200'
                  : isWhiteGlass
                  ? 'bg-red-50 border-red-300 text-red-900'
                  : 'bg-red-950/80 border-red-600/50 text-red-200'
              }`}
            >
              <span>{feedback.text}</span>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                className="text-xs font-semibold underline shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {renderKycBannerOrForm()}

          {/* VIEW: MAIN DASHBOARD */}
          {activeNav === 'dashboard' && (
            <div className="space-y-5">
              {/* Row 1: Wallet Overview Section (Deposit Wallet, Income Wallet, Pump.fun Wallet + Transfer to Package Funding) */}
              <section aria-labelledby="wallet-overview-heading" className="space-y-3.5">
                <div
                  className={`flex flex-wrap items-center justify-between gap-3.5 ${
                    isWhiteGlass
                      ? 'rounded-2xl border border-slate-300/90 bg-white/95 backdrop-blur-md p-4 shadow-[0_8px_24px_rgba(100,116,139,0.14)]'
                      : ''
                  }`}
                >
                  <div>
                    <h2
                      id="wallet-overview-heading"
                      className={`font-display font-bold text-base sm:text-lg tracking-tight flex items-center gap-2 ${
                        isWhiteGlass ? 'text-slate-950' : 'text-white'
                      }`}
                    >
                      <Wallet className={`w-4 h-4 ${isWhiteGlass ? 'text-orange-600' : 'text-orange-400'}`} />
                      <span>Wallet Overview</span>
                    </h2>
                    <p className={`text-xs mt-0.5 leading-relaxed ${isWhiteGlass ? 'text-slate-700 font-medium' : 'text-slate-400'}`}>
                      Combined Vault Liquidity:{' '}
                      <strong className={`font-mono font-bold tabular-nums ${isWhiteGlass ? 'text-slate-950' : 'text-slate-200'}`}>
                        ${(userProfile.usdBalance + userProfile.profitBalance).toFixed(2)}
                      </strong>{' '}
                      · Transfer from Income Wallet or fund AI trading packages directly from either balance.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowDepositModal(true)}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                        isWhiteGlass
                          ? 'border-sky-700 bg-sky-600 hover:bg-sky-700 text-white shadow-sm'
                          : 'border-sky-500/50 bg-sky-500/15 hover:bg-sky-500/25 text-sky-200'
                      }`}
                    >
                      <PlusCircle className={`w-3.5 h-3.5 ${isWhiteGlass ? 'text-white' : 'text-sky-400'}`} />
                      <span>Deposit Funds</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => selectNav('pools-board')}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                        isWhiteGlass
                          ? 'border-cyan-500/75 bg-cyan-50 hover:bg-cyan-100 text-cyan-950 shadow-sm'
                          : 'border-cyan-500/50 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200'
                      }`}
                    >
                      <LayoutGrid className={`w-3.5 h-3.5 ${isWhiteGlass ? 'text-cyan-700' : 'text-cyan-300'}`} />
                      <span>Pools Board</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => selectNav('member-id-card')}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                        isWhiteGlass
                          ? 'border-orange-500/75 bg-orange-50 hover:bg-orange-100 text-orange-950 shadow-sm'
                          : 'border-orange-500/50 bg-orange-500/15 hover:bg-orange-500/25 text-orange-200'
                      }`}
                    >
                      <BadgeCheck className={`w-3.5 h-3.5 ${isWhiteGlass ? 'text-orange-700' : 'text-orange-400'}`} />
                      <span>My ID Card</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => selectNav('monthly-statement')}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                        isWhiteGlass
                          ? 'border-indigo-500/75 bg-indigo-50 hover:bg-indigo-100 text-indigo-950 shadow-sm'
                          : 'border-indigo-500/45 bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-200'
                      }`}
                    >
                      <FileDown className={`w-3.5 h-3.5 ${isWhiteGlass ? 'text-indigo-700' : 'text-indigo-300'}`} />
                      <span>{t('dash.monthlyStatement', 'Monthly PDF Report')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        downloadProfitCertificatePdf({
                          companyName: platformConfig.companyName,
                          user: userProfile,
                          investments,
                          withdrawals,
                          commissions: mlmCommissions,
                        });
                        notify('ok', 'Verified Profit Certificate PDF downloaded.');
                      }}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                        isWhiteGlass
                          ? 'border-amber-500/80 bg-amber-50 hover:bg-amber-100 text-amber-950 shadow-sm'
                          : 'border-amber-500/45 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200'
                      }`}
                    >
                      <Award className={`w-3.5 h-3.5 ${isWhiteGlass ? 'text-amber-700' : 'text-amber-300'}`} />
                      <span>{t('dash.profitCertificate', 'Profit Certificate')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => selectNav('transaction-history')}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                        isWhiteGlass
                          ? 'border-slate-400/80 bg-slate-50 hover:bg-slate-100 hover:border-sky-500 text-slate-900 shadow-sm'
                          : 'border-slate-700 bg-slate-900/85 hover:border-sky-500/60 text-slate-200'
                      }`}
                    >
                      <History className={`w-3.5 h-3.5 ${isWhiteGlass ? 'text-sky-700' : 'text-sky-400'}`} />
                      <span>Transaction History</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowWalletTransferBar((v) => !v)}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                        isWhiteGlass
                          ? 'border-slate-400/80 bg-slate-50 hover:bg-slate-100 hover:border-emerald-500 text-slate-900 shadow-sm'
                          : 'border-slate-700 bg-slate-900/85 hover:border-emerald-500/60 text-slate-200'
                      }`}
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'}`} />
                      <span>Wallet Transfer</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPackageFundingSource(
                          userProfile.usdBalance >= 100
                            ? 'deposit_wallet'
                            : userProfile.profitBalance >= 100
                            ? 'income_wallet'
                            : 'combined'
                        );
                        selectNav('activate-trading');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 border border-orange-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shadow-sm cursor-pointer"
                    >
                      <Zap className="w-3.5 h-3.5" />
                      <span>Fund AI Package</span>
                    </button>
                  </div>
                </div>

                {showWalletTransferBar && (() => {
                  const isUltraPro = Boolean(userProfile.ultraProAccountActive);
                  const tradingBal = Number(userProfile.tradingBalance || 0);
                  const requiresUltraPro = walletTransferMode !== 'income_to_deposit';
                  const sourceBal =
                    walletTransferMode === 'income_to_deposit'
                      ? userProfile.profitBalance
                      : walletTransferMode === 'deposit_to_trading'
                      ? userProfile.usdBalance
                      : tradingBal;
                  const sourceLabel =
                    walletTransferMode === 'income_to_deposit'
                      ? 'Income Wallet'
                      : walletTransferMode === 'deposit_to_trading'
                      ? 'Deposit Wallet'
                      : 'Trading Wallet';
                  const targetLabel =
                    walletTransferMode === 'income_to_deposit' || walletTransferMode === 'trading_to_deposit'
                      ? 'Deposit Wallet'
                      : walletTransferMode === 'deposit_to_trading'
                      ? 'Trading Wallet'
                      : 'Income Wallet';
                  return (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (requiresUltraPro && !isUltraPro) {
                          notify(
                            'err',
                            `Open an Ultra Pro Account ($${ULTRA_PRO_ACTIVATION_USD.toLocaleString()}) first to transfer with your Trading Wallet.`
                          );
                          return;
                        }
                        const amt = Number(walletTransferAmount);
                        if (!Number.isFinite(amt) || amt < 1) {
                          notify('err', 'Enter at least $1.00 USD to transfer.');
                          return;
                        }
                        setBusyAction(true);
                        try {
                          if (walletTransferMode === 'income_to_deposit') {
                            await transferIncomeToDepositWallet(amt);
                          } else if (walletTransferMode === 'deposit_to_trading') {
                            await transferDepositToTradingWallet(amt);
                          } else if (walletTransferMode === 'trading_to_deposit') {
                            await transferTradingWalletOut(amt, 'deposit');
                          } else {
                            await transferTradingWalletOut(amt, 'income');
                          }
                          notify(
                            'ok',
                            `Transferred $${amt.toFixed(2)} from ${sourceLabel} to ${targetLabel}.`
                          );
                          setShowWalletTransferBar(false);
                        } catch (err) {
                          notify('err', (err as Error).message);
                        } finally {
                          setBusyAction(false);
                        }
                      }}
                      className={`backdrop-blur-md border rounded-2xl p-4 space-y-3 shadow-xl ${
                        isWhiteGlass
                          ? 'bg-white/95 border-emerald-300 shadow-[0_12px_30px_rgba(100,116,139,0.16)]'
                          : 'bg-[#0B111E]/95 border-emerald-500/40'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className={`text-xs font-semibold ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>
                          Internal Wallet Transfer: {sourceLabel} → {targetLabel}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {(
                            [
                              { id: 'income_to_deposit', label: 'Income → Deposit' },
                              { id: 'deposit_to_trading', label: 'Deposit → Trading' },
                              { id: 'trading_to_deposit', label: 'Trading → Deposit' },
                              { id: 'trading_to_income', label: 'Trading → Income' },
                            ] as const
                          ).map((modeOpt) => (
                            <button
                              key={modeOpt.id}
                              type="button"
                              onClick={() => setWalletTransferMode(modeOpt.id)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                                walletTransferMode === modeOpt.id
                                  ? 'bg-emerald-600 text-white border-emerald-500'
                                  : isWhiteGlass
                                  ? 'bg-slate-100 text-slate-700 border-slate-300 hover:border-emerald-500/70'
                                  : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-emerald-500/50'
                              }`}
                            >
                              {modeOpt.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {requiresUltraPro && !isUltraPro ? (
                        <div
                          className={`flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl border text-xs ${
                            isWhiteGlass
                              ? 'bg-amber-50 border-amber-300 text-amber-950'
                              : 'bg-amber-950/50 border-amber-500/40 text-amber-100'
                          }`}
                        >
                          <div>
                            <strong className={isWhiteGlass ? 'text-amber-800' : 'text-amber-300'}>Ultra Pro Account Required ($1,000):</strong>{' '}
                            Open an Ultra Pro Account from your Deposit Wallet (${userProfile.usdBalance.toFixed(2)} available) to unlock direct Deposit → Trading Wallet transfers and live trading.
                          </div>
                          <button
                            type="button"
                            onClick={() => selectNav('forex-market')}
                            className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold whitespace-nowrap"
                          >
                            Open Ultra Pro ($1,000)
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-end justify-between gap-3">
                          <p className={`text-[11px] ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
                            Available {sourceLabel}:{' '}
                            <strong className={`font-mono ${isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'}`}>
                              ${sourceBal.toFixed(2)}
                            </strong>
                          </p>
                          <div className="flex flex-wrap items-center gap-2">
                            <div className="flex items-center gap-1">
                              {[0.25, 0.5, 1].map((ratio) => (
                                <button
                                  key={ratio}
                                  type="button"
                                  onClick={() =>
                                    setWalletTransferAmount(
                                      Math.max(0, Number((sourceBal * ratio).toFixed(2))).toString()
                                    )
                                  }
                                  className={`px-2 py-1.5 rounded-lg border text-[11px] font-mono ${
                                    isWhiteGlass
                                      ? 'border-slate-300 bg-slate-100 text-slate-700 hover:border-emerald-500'
                                      : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-emerald-500/60'
                                  }`}
                                >
                                  {ratio === 1 ? 'MAX' : `${ratio * 100}%`}
                                </button>
                              ))}
                            </div>
                            <input
                              type="number"
                              min={1}
                              step="0.01"
                              required
                              value={walletTransferAmount}
                              onChange={(e) => setWalletTransferAmount(e.target.value)}
                              aria-label="Transfer amount USD"
                              className={`w-28 px-3 py-1.5 rounded-lg border font-mono text-xs tabular-nums ${
                                isWhiteGlass
                                  ? 'border-slate-300 bg-white text-slate-900'
                                  : 'border-slate-700 bg-slate-950 text-white'
                              }`}
                            />
                            <button
                              type="submit"
                              disabled={busyAction || sourceBal < 1}
                              className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap"
                            >
                              Transfer to {targetLabel.replace(' Wallet', '')}
                            </button>
                          </div>
                        </div>
                      )}
                    </form>
                  );
                })()}

                <div className="relative overflow-hidden rounded-2xl p-4 bg-gradient-to-br from-[#23141f] via-[#151526] to-[#1e1518] border border-white/12 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.8)]">
                  {/* Warm Ambient Glow Orbs */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-20 -left-12 h-64 w-64 rounded-full bg-gradient-to-br from-amber-500/28 via-orange-500/22 to-rose-500/16 blur-[95px]"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -bottom-24 right-4 h-64 w-72 rounded-full bg-gradient-to-tl from-rose-500/22 via-amber-400/18 to-orange-500/16 blur-[100px]"
                  />
                  <div className="relative z-10 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                  {/* Deposit Wallet Card */}
                  <motion.div
                    whileHover={{ y: -6, scale: 1.018 }}
                    transition={{ type: 'spring', stiffness: 380, damping: 24 }}
                    className="bg-white/[0.07] hover:bg-white/[0.11] backdrop-blur-xl border border-white/18 hover:border-sky-300/45 rounded-2xl p-5 relative overflow-hidden flex flex-col justify-between min-h-[146px] shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_16px_36px_-14px_rgba(0,0,0,0.75)] transition-colors"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
                          <Wallet className="w-3.5 h-3.5 text-sky-400" />
                          <span>Deposit Wallet</span>
                        </div>
                        <div className="font-mono font-extrabold text-2xl text-white tabular-nums mt-2">
                          {userProfile.usdBalance.toFixed(2)} <span className="text-sky-400 text-base">₮</span>
                        </div>
                        <div className="text-[10px] text-slate-400 mt-1">
                          Buy AI Plans · Ultra Pro ($1,000) · Transfer to Trading
                        </div>
                      </div>
                      <div className="w-10 h-10 rounded-full bg-sky-500/15 border border-sky-500/30 text-sky-400 flex items-center justify-center shrink-0">
                        <Wallet className="w-4 h-4" />
                      </div>
                    </div>
                    <div className="flex items-center justify-between pt-3 text-xs border-t border-slate-800/70 mt-3">
                      <button
                        type="button"
                        onClick={() => setShowDepositModal(true)}
                        className="text-sky-400 font-semibold hover:underline inline-flex items-center gap-1"
                      >
                        Deposit Crypto <ArrowRight className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPackageFundingSource('deposit_wallet');
                          selectNav('activate-trading');
                        }}
                        className="text-slate-200 hover:text-orange-400 font-semibold"
                      >
                        Buy Package
                      </button>
                    </div>
                  </motion.div>

                  {/* Income Wallet Card */}
                  <motion.div
                    whileHover={{ y: -6, scale: 1.018 }}
                    transition={{ type: 'spring', stiffness: 380, damping: 24 }}
                    className="bg-white/[0.07] hover:bg-white/[0.11] backdrop-blur-xl border border-white/18 hover:border-emerald-300/45 rounded-2xl p-5 relative overflow-hidden flex flex-col justify-between min-h-[146px] shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_16px_36px_-14px_rgba(0,0,0,0.75)] transition-colors"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                          <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Income Wallet</span>
                        </div>
                        <div className="font-mono font-extrabold text-2xl text-white tabular-nums mt-2">
                          {userProfile.profitBalance.toFixed(2)}{' '}
                          <span className="text-emerald-400 text-base">₮</span>
                        </div>
                        <div className="text-[10px] text-slate-400 mt-1">
                          Profit &amp; Commission · Fund AI Plans or Withdraw
                        </div>
                      </div>
                      <div className="w-10 h-10 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
                        <TrendingUp className="w-4 h-4" />
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 text-xs border-t border-slate-800/70 mt-3">
                      <button
                        type="button"
                        onClick={() => selectNav('withdraw')}
                        className="text-emerald-400 font-semibold hover:underline inline-flex items-center gap-1"
                      >
                        Withdraw (${platformConfig.minWithdrawalUsd} Min) <ArrowRight className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPackageFundingSource('income_wallet');
                          selectNav('activate-trading');
                        }}
                        className="text-slate-200 hover:text-orange-400 font-semibold"
                      >
                        Fund Plan
                      </button>
                    </div>
                  </motion.div>

                  {/* Trading Wallet (Ultra Pro $1,000) Card */}
                  <motion.div
                    whileHover={{ y: -6, scale: 1.018 }}
                    transition={{ type: 'spring', stiffness: 380, damping: 24 }}
                    className={`bg-white/[0.07] hover:bg-white/[0.11] backdrop-blur-xl rounded-2xl p-5 relative overflow-hidden flex flex-col justify-between min-h-[146px] shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_16px_36px_-14px_rgba(0,0,0,0.75)] transition-colors border ${
                      userProfile.ultraProAccountActive
                        ? 'border-amber-300/50 hover:border-amber-300/75'
                        : 'border-white/18 hover:border-amber-300/45'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-300 flex items-center gap-1.5 flex-wrap">
                          {userProfile.ultraProAccountActive ? (
                            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                          ) : (
                            <Lock className="w-3.5 h-3.5 text-amber-400" />
                          )}
                          <span>Trading Wallet</span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold ${
                              userProfile.ultraProAccountActive
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                            }`}
                          >
                            {userProfile.ultraProAccountActive ? 'ULTRA PRO' : '$1,000 LOCKED'}
                          </span>
                        </div>
                        <div className="font-mono font-extrabold text-2xl text-white tabular-nums mt-2">
                          {(userProfile.tradingBalance || 0).toFixed(2)}{' '}
                          <span className="text-amber-400 text-base">₮</span>
                        </div>
                        <div className="text-[10px] text-slate-400 mt-1">
                          {userProfile.ultraProAccountActive
                            ? 'Ultra Pro Active · Direct Deposit → Trading Trade'
                            : 'Open Ultra Pro ($1,000) to unlock Live Trading'}
                        </div>
                      </div>
                      <div className="w-10 h-10 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center shrink-0">
                        {userProfile.ultraProAccountActive ? (
                          <Unlock className="w-4 h-4" />
                        ) : (
                          <Lock className="w-4 h-4" />
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 text-xs border-t border-slate-800/70 mt-3">
                      {userProfile.ultraProAccountActive ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setWalletTransferMode('deposit_to_trading');
                              setShowWalletTransferBar(true);
                            }}
                            className="text-sky-400 font-semibold hover:underline inline-flex items-center gap-1"
                          >
                            Deposit → Trading
                          </button>
                          <button
                            type="button"
                            onClick={() => selectNav('forex-market')}
                            className="text-amber-300 hover:underline font-semibold inline-flex items-center gap-1"
                          >
                            Trade Now <ArrowRight className="w-3 h-3" />
                          </button>
                        </>
                      ) : userProfile.usdBalance >= ULTRA_PRO_ACTIVATION_USD ? (
                        confirmUltraProDash ? (
                          <div className="flex items-center gap-2 w-full justify-between">
                            <button
                              type="button"
                              disabled={busyAction}
                              onClick={async () => {
                                setBusyAction(true);
                                try {
                                  await activateUltraProAccount();
                                  setConfirmUltraProDash(false);
                                  notify(
                                    'ok',
                                    'Ultra Pro Trading Account unlocked ($1,000)! Transfer from Deposit Wallet to Trading Wallet to trade.'
                                  );
                                } catch (err) {
                                  notify('err', (err as Error).message);
                                } finally {
                                  setBusyAction(false);
                                }
                              }}
                              className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold"
                            >
                              {busyAction ? 'Opening...' : 'Confirm $1,000'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmUltraProDash(false)}
                              className="text-slate-400 hover:text-white text-[11px]"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmUltraProDash(true)}
                            className="text-amber-300 hover:text-amber-200 font-bold inline-flex items-center gap-1"
                          >
                            Open Ultra Pro ($1,000) <ArrowRight className="w-3 h-3" />
                          </button>
                        )
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => setShowDepositModal(true)}
                            className="text-amber-300 font-semibold hover:underline"
                          >
                            Deposit for Ultra Pro
                          </button>
                          <button
                            type="button"
                            onClick={() => selectNav('forex-market')}
                            className="text-slate-300 hover:text-white font-semibold"
                          >
                            Preview Desk
                          </button>
                        </>
                      )}
                    </div>
                  </motion.div>

                  {/* Pump.fun Coin Wallet Card */}
                  <motion.div
                    whileHover={{ y: -6, scale: 1.018 }}
                    transition={{ type: 'spring', stiffness: 380, damping: 24 }}
                    className="bg-white/[0.07] hover:bg-white/[0.11] backdrop-blur-xl border border-white/18 hover:border-orange-300/45 rounded-2xl p-5 relative overflow-hidden flex flex-col justify-between min-h-[146px] shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_16px_36px_-14px_rgba(0,0,0,0.75)] transition-colors"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                          <Coins className="w-3.5 h-3.5 text-orange-400" />
                          <span>Pump.fun (${platformConfig.pumpFunToken.ticker})</span>
                        </div>
                        <div className="font-mono font-extrabold text-2xl text-white tabular-nums mt-2">
                          {totalMemeTokens.toLocaleString()}{' '}
                          <span className="text-orange-400 text-sm">${platformConfig.pumpFunToken.ticker}</span>
                        </div>
                        <div className="text-[10px] text-slate-400 mt-1">
                          ASIC Mining &amp; Launchpad Allocations
                        </div>
                      </div>
                      <div className="w-10 h-10 rounded-full bg-orange-500/15 border border-orange-500/30 text-orange-400 flex items-center justify-center shrink-0">
                        <Rocket className="w-4 h-4" />
                      </div>
                    </div>
                    <div className="flex items-center justify-between pt-3 text-xs border-t border-slate-800/70 mt-3">
                      <button
                        type="button"
                        onClick={() => selectNav('pump-fun')}
                        className="text-orange-400 font-semibold hover:underline inline-flex items-center gap-1"
                      >
                        Mine &amp; Allocate <ArrowRight className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => selectNav('p2p-transfers')}
                        className="text-slate-400 hover:text-white"
                      >
                        P2P Send
                      </button>
                    </div>
                  </motion.div>
                  </div>
                </div>

                {/* Interactive Hanging Lanyard Official Client ID Card */}
                <ClientLanyardIdCard
                  userProfile={userProfile}
                  platformConfig={platformConfig}
                  investments={investments}
                  downlineCount={downlineReferrals.length}
                  variant="dashboard"
                  onOpenFullView={() => selectNav('member-id-card')}
                  onCopyValue={copyValue}
                  copiedText={copiedText}
                />

                {/* Launchpad & Mining Pools 4-Column Kanban Analytics Board */}
                <LaunchpadMiningBoard
                  userProfile={userProfile}
                  platformConfig={platformConfig}
                  launchpadTokens={launchpadTokens}
                  coinMiningStakes={coinMiningStakes}
                  boosterNodes={boosterNodes}
                  investments={investments}
                  variant="embedded"
                  onNavigate={(target) => selectNav(target)}
                  onOpenFullBoard={() => selectNav('pools-board')}
                  onOpenDeposit={() => setShowDepositModal(true)}
                />

                {/* 30-Day Income Wallet Growth Line Chart */}
                <IncomeWalletGrowthChart
                  currentIncomeBalance={userProfile.profitBalance}
                  investments={investments}
                  mlmCommissions={mlmCommissions}
                  withdrawals={withdrawals}
                  walletTransfers={walletTransfers}
                  forexTrades={forexTrades}
                  copyTradeSubscriptions={copyTradeSubscriptions}
                />

                {/* D3 Real-Time Market Performance & Asset Growth Visualization */}
                <D3MarketPerformanceWidget
                  depositBalance={userProfile.usdBalance}
                  incomeBalance={userProfile.profitBalance}
                  activeCapital={activeCapital}
                  totalProfitGenerated={totalProfitGeneratedAll}
                  atxTokenQuantity={totalMemeTokens}
                  pumpFunToken={platformConfig.pumpFunToken}
                  investments={investments}
                  onQuickDeposit={() => setShowDepositModal(true)}
                  onQuickActivate={() => selectNav('activate-trading')}
                />
              </section>

              {/* Deposit-Only Account Policy Banner */}
              {!hasPurchasedPackage && (
                <div
                  className={`border rounded-2xl px-5 py-4 flex flex-wrap items-center justify-between gap-3 shadow-lg ${
                    isWhiteGlass
                      ? 'bg-amber-50/95 border-amber-300 text-amber-950'
                      : 'bg-amber-500/10 border-amber-500/35'
                  }`}
                >
                  <div className="space-y-0.5">
                    <div className={`text-xs font-bold flex items-center gap-1.5 ${isWhiteGlass ? 'text-amber-800' : 'text-amber-300'}`}>
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      No Active Package Purchased — Passive Income Paused
                    </div>
                    <p className={`text-[11px] ${isWhiteGlass ? 'text-slate-700' : 'text-slate-300'}`}>
                      Holding funds in your Deposit Wallet alone does not earn daily profit or mining income. Activate an AI Trading Package or {boosterBrandLabel} Package to start earning (only referral/upline commissions are credited without an active package).
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => selectNav('activate-trading')}
                      className="px-3.5 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold transition-colors"
                    >
                      Buy AI Package
                    </button>
                    {platformConfig.boosterConfig?.enabled !== false && (
                      <button
                        type="button"
                        onClick={() => selectNav('booster')}
                        className="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition-colors"
                      >
                        Buy {boosterBrandLabel}
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Row 2: Total Running AI Trading Exposure Banner */}
              <div
                className={`backdrop-blur-md border rounded-2xl px-5 py-4 flex flex-wrap items-center justify-between gap-4 shadow-xl ${
                  isWhiteGlass
                    ? 'wg-neu-card border-white/95'
                    : 'bg-[#0B111E]/78 border-slate-700/70'
                }`}
              >
                <div>
                  <div className={`text-[11px] font-semibold uppercase tracking-wider ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
                    Total Running AI Trading Capital &amp; 200-Day Target
                  </div>
                  <div className="flex flex-wrap items-baseline gap-2 mt-1">
                    <span className={`font-mono font-extrabold text-xl tabular-nums ${isWhiteGlass ? 'text-orange-700' : 'text-orange-400'}`}>
                      {activeCapital.toFixed(2)} ₮
                    </span>
                    <span className={`text-xs ${isWhiteGlass ? 'text-slate-700' : 'text-slate-300'}`}>
                      · {totalActivePackagesCount} running package(s) ({activeInvestments.length} AI · {activeBoosterNodes.length} {boosterBrandLabel}) · Projected 200-day yield{' '}
                      <strong className={`font-mono ${isWhiteGlass ? 'text-slate-950' : 'text-white'}`}>${totalProjectedReturn.toFixed(2)}</strong>
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => selectNav('my-packages')}
                    className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      isWhiteGlass
                        ? 'border-orange-300 bg-orange-50 hover:bg-orange-100 text-orange-900'
                        : 'border-orange-500/50 bg-orange-500/15 hover:bg-orange-500/25 text-orange-200'
                    }`}
                  >
                    <Bot className={`w-4 h-4 ${isWhiteGlass ? 'text-orange-700' : 'text-orange-400'}`} />
                    My Active Packages ({totalPurchasedPackagesCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => selectNav('activate-trading')}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold shadow-sm transition-colors whitespace-nowrap shrink-0"
                  >
                    <Zap className="w-4 h-4" />
                    Activate AI Package
                  </button>
                </div>
              </div>

              {/* Row 3: Actual User Fund vs All-Plan Referral Earnings */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div
                  className={`backdrop-blur-md border rounded-2xl p-5 space-y-3 shadow-xl ${
                    isWhiteGlass ? 'wg-neu-card border-white/95' : 'bg-[#0B111E]/78 border-slate-700/70'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className={`text-[11px] font-semibold uppercase tracking-wider flex items-center gap-1.5 ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
                      <Wallet className={`w-3.5 h-3.5 ${isWhiteGlass ? 'text-slate-500' : 'text-slate-400'}`} />
                      Actual User Fund
                    </span>
                    <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-mono font-semibold">
                      {actualUserInvestments.length + activeBoosterNodes.length} Pkg(s)
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-4 pt-1">
                    <div>
                      <div className={`text-xs ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>Capital</div>
                      <div className={`font-mono font-bold text-lg tabular-nums ${isWhiteGlass ? 'text-slate-950' : 'text-white'}`}>
                        {actualUserCapital.toFixed(2)} ₮
                      </div>
                    </div>
                    <div>
                      <div className={`text-xs ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>Total Profit Generated</div>
                      <div className={`font-mono font-bold text-lg tabular-nums ${isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'}`}>
                        {totalProfitGeneratedAll.toFixed(2)} ₮
                      </div>
                    </div>
                  </div>
                </div>

                <div
                  className={`backdrop-blur-md border rounded-2xl p-5 space-y-3 shadow-xl ${
                    isWhiteGlass ? 'wg-neu-card border-white/95' : 'bg-[#0B111E]/78 border-slate-700/70'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className={`text-[11px] font-semibold uppercase tracking-wider flex items-center gap-1.5 ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
                      <Users className={`w-3.5 h-3.5 ${isWhiteGlass ? 'text-orange-600' : 'text-orange-400'}`} />
                      All-Plan Referral Earnings
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (userProfile.isMentor && onOpenMentorDashboard) {
                          onOpenMentorDashboard();
                        } else {
                          selectNav('referral-network');
                        }
                      }}
                      className={`text-[11px] font-semibold hover:underline inline-flex items-center gap-1 ${isWhiteGlass ? 'text-orange-700' : 'text-orange-400'}`}
                    >
                      {userProfile.isMentor ? 'Mentor Dashboard' : 'Referral Dashboard'}{' '}
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-4 pt-1">
                    <div>
                      <div className={`text-xs ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>Referral Commissions</div>
                      <div className={`font-mono font-bold text-lg tabular-nums ${isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'}`}>
                        {totalMlmEarned.toFixed(2)} ₮
                      </div>
                    </div>
                    <div>
                      <div className={`text-xs ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
                        Network Vol ({downlineReferrals.length} Refs)
                      </div>
                      <div className={`font-mono font-bold text-lg tabular-nums ${isWhiteGlass ? 'text-sky-700' : 'text-sky-400'}`}>
                        {totalReferralVolume.toFixed(2)} ₮
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Row 4: 200-Day AI Trading Tiers Strip */}
              <div
                className={`backdrop-blur-md border rounded-2xl p-5 space-y-4 shadow-xl ${
                  isWhiteGlass ? 'wg-neu-card border-white/95' : 'bg-[#0B111E]/78 border-slate-700/70'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Award className={`w-4 h-4 ${isWhiteGlass ? 'text-orange-600' : 'text-orange-400'}`} />
                    <h2 className={`font-display font-bold text-sm ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>
                      200 Profit-Day AI Packages (Mon–Fri Active / Sat–Sun Weekend Rest)
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => selectNav('activate-trading')}
                    className={`text-xs font-semibold hover:underline inline-flex items-center gap-1 ${isWhiteGlass ? 'text-orange-700' : 'text-orange-400'}`}
                  >
                    Activate Package <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {platformConfig.packages.map((pkg) => {
                    const isElite = pkg.id === 'elite';
                    return (
                      <div
                        key={pkg.id}
                        className={`p-4 rounded-xl border flex flex-col justify-between space-y-2.5 ${
                          isWhiteGlass
                            ? 'wg-neu-tile border-white/95'
                            : 'border-slate-700/70 bg-slate-900/70'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className={`font-display font-bold text-sm ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>
                            {pkg.name} (${pkg.capital.toLocaleString()})
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                              isElite
                                ? 'bg-amber-400 text-slate-900'
                                : 'bg-emerald-600 text-white'
                            }`}
                          >
                            {pkg.profitDays}d
                          </span>
                        </div>
                        <div className={`text-xs ${isWhiteGlass ? 'text-slate-700' : 'text-slate-300'}`}>
                          Target: <strong className={`font-mono ${isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'}`}>{pkg.dailyPercent}% / day</strong> ·{' '}
                          {pkg.aiMode}
                        </div>
                        <div className={`text-[11px] font-medium ${isWhiteGlass ? 'text-orange-700' : 'text-orange-400'}`}>
                          Anytime Capital Withdraw Request ({capitalFeePercent}% Fee)
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Row 5: Dark Live AI Execution & Pump.fun Feed + Glass Referral Toolkit */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Left Dark Telemetry Card */}
                <div className="lg:col-span-7 bg-[#0B111E]/85 backdrop-blur-md border border-slate-700/70 rounded-2xl p-5 text-white space-y-4 shadow-xl">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <TrendingUp className="w-4 h-4 text-orange-500" />
                      <h3 className="font-display font-bold text-sm text-white">
                        AI Quantitative Execution &amp; Pump.fun Desk
                      </h3>
                    </div>
                    <span
                      className={`px-3 py-1 rounded-full text-[11px] font-mono font-semibold ${
                        platformConfig.globalPaused
                          ? 'bg-red-500/20 text-red-300 border border-red-500/40'
                          : isWeekend
                          ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                          : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      }`}
                    >
                      {platformConfig.globalPaused
                        ? 'Desk Paused'
                        : isWeekend
                        ? 'Weekend Rest (Sat–Sun)'
                        : 'Trading Running (Mon–Fri)'}
                    </span>
                  </div>

                  <p className="text-xs text-slate-300">
                    Weekday algorithmic execution runs Monday to Friday (200 profit days ≈ 280 calendar days).
                    Official Pump.fun token ${platformConfig.pumpFunToken.ticker} is live for direct allocation.
                  </p>

                  <div className="grid grid-cols-3 divide-x divide-slate-800 bg-slate-900/80 border border-slate-800 rounded-xl py-3.5 text-center">
                    <div className="px-2">
                      <div className="text-[10px] text-slate-400 font-mono">ACTIVE PAIR / COIN</div>
                      <div className="font-mono font-bold text-orange-400 text-sm sm:text-base mt-0.5">
                        ${platformConfig.pumpFunToken.ticker} / USDT
                      </div>
                    </div>
                    <div className="px-2">
                      <div className="text-[10px] text-slate-400 font-mono">DAILY TARGET</div>
                      <div className="font-mono font-bold text-white text-sm sm:text-base mt-0.5 tabular-nums">
                        ${totalDailyTargetUsd.toFixed(2)} / day
                      </div>
                    </div>
                    <div className="px-2">
                      <div className="text-[10px] text-slate-400 font-mono">TOKEN PRICE</div>
                      <div className="font-mono font-bold text-emerald-400 text-sm sm:text-base mt-0.5 tabular-nums">
                        ${platformConfig.pumpFunToken.priceUsd.toFixed(6)}
                      </div>
                    </div>
                  </div>

                  <div className="bg-black/60 border border-slate-800 rounded-xl p-3.5 font-mono text-[11px] space-y-1">
                    <div className="text-emerald-400">
                      [VAULT_DESK]: {activeInvestments.length} active package(s) ·{' '}
                      {isWeekend ? 'Weekend Rest active (no counter increment)' : 'Mon–Fri earning cycle active'}
                    </div>
                    <div className="text-sky-400 truncate">
                      [PUMP_FUN]: {platformConfig.pumpFunToken.name} (${platformConfig.pumpFunToken.ticker}) · Mint:{' '}
                      {platformConfig.pumpFunToken.mintAddress}
                    </div>
                  </div>
                </div>

                {/* Right Referral Toolkit Card */}
                <div className="lg:col-span-5 bg-[#0B111E]/78 backdrop-blur-md border border-slate-700/70 rounded-2xl p-5 flex flex-col justify-between space-y-4 shadow-xl">
                  <div className="space-y-3">
                    <div className="flex items-center gap-2">
                      <Network className="w-4 h-4 text-orange-400" />
                      <h3 className="font-display font-bold text-white text-sm">
                        Referral Toolkit
                      </h3>
                    </div>
                    <p className="text-xs text-slate-300">
                      Earn {platformConfig.mlmRates.level1}% / {platformConfig.mlmRates.level2}% /{' '}
                      {platformConfig.mlmRates.level3}% instant referral commissions across all plans (Starter,
                      Growth, Pro &amp; Elite).
                    </p>

                    <div>
                      <div className="text-[11px] text-slate-400 mb-1">Your Direct Referral Link:</div>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          readOnly
                          value={referralLink}
                          className="flex-1 px-3 py-2 rounded-lg border border-slate-700 bg-slate-900/90 font-mono text-xs text-slate-100"
                        />
                        <button
                          type="button"
                          onClick={() => copyValue('ref-dash', referralLink)}
                          className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold shrink-0"
                        >
                          {copiedText === 'ref-dash' ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          {copiedText === 'ref-dash' ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-700/70 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-12 h-12 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center shrink-0">
                          <QrCode className="w-8 h-8 text-orange-400" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">
                            Code: <span className="font-mono text-orange-400">{activeReferralCode}</span>
                          </div>
                          <div className="text-[11px] text-slate-400">
                            Active across all plans ({downlineReferrals.length} referrals)
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setEditingOverviewRefCode((v) => !v)}
                        className="px-2.5 py-1.5 rounded-lg border border-orange-500/40 bg-orange-500/10 hover:bg-orange-500/20 text-orange-300 text-[11px] font-semibold shrink-0 transition-colors"
                      >
                        {editingOverviewRefCode ? 'Close' : 'Edit Code'}
                      </button>
                    </div>
                    {editingOverviewRefCode && (
                      <CustomReferralCodeEditor
                        currentCode={activeReferralCode}
                        excludeUid={userProfile.uid}
                        theme="dark"
                        compact
                        onCheckAvailability={checkReferralCodeAvailability}
                        onSaveCode={updateUserReferralCode}
                        onCancel={() => setEditingOverviewRefCode(false)}
                        onSuccess={(savedCode) => {
                          setEditingOverviewRefCode(false);
                          notify(
                            'ok',
                            `Referral code updated to ${savedCode}! Your custom link is now live.`
                          );
                        }}
                      />
                    )}
                  </div>

                  {/* Share Buttons */}
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(
                        `Join ${platformConfig.companyName} using my referral link: ${referralLink}`
                      )}`}
                      target="_blank"
                      rel="noreferrer"
                      className="py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold text-center"
                    >
                      WhatsApp
                    </a>
                    <a
                      href={`https://t.me/share/url?url=${encodeURIComponent(referralLink)}&text=${encodeURIComponent(
                        `Join ${platformConfig.companyName}`
                      )}`}
                      target="_blank"
                      rel="noreferrer"
                      className="py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-white text-xs font-semibold text-center"
                    >
                      Telegram
                    </a>
                    <a
                      href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(
                        `Trade with ${platformConfig.companyName}: ${referralLink}`
                      )}`}
                      target="_blank"
                      rel="noreferrer"
                      className="py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white text-xs font-semibold text-center"
                    >
                      X / Twitter
                    </a>
                  </div>
                </div>
              </div>

              {/* Row 6: Active AI & ATX Booster Packages Overview */}
              {renderMyActivePackagesHub(true)}

              {/* Row 7: Recent AI Trade History */}
              <TradeHistorySection
                investments={investments}
                forexTrades={forexTrades}
                copyTradeSubscriptions={copyTradeSubscriptions}
                coinMiningStakes={coinMiningStakes}
                withdrawals={withdrawals}
                globalPaused={platformConfig.globalPaused}
                compact
                onViewAll={() => selectNav('trade-history')}
              />
            </div>
          )}

          {/* VIEW: MY ACTIVE PACKAGES (UNIFIED AI + BOOSTER PORTFOLIO) */}
          {activeNav === 'my-packages' && renderMyActivePackagesHub(false)}

          {/* VIEW: CAPITAL WITHDRAW REQUEST HUB */}
          {activeNav === 'capital-withdraw' && (() => {
            const eligibleAiCapital = investments
              .filter((inv) => !inv.isMentorGifted && inv.status !== 'capital_requested' && inv.status !== 'capital_withdrawn')
              .reduce((sum, inv) => sum + Number(inv.capital || 0), 0);
            const eligibleBoosterCapital = boosterNodes
              .filter((n) => n.status !== 'capital_requested' && n.status !== 'capital_withdrawn')
              .reduce((sum, n) => sum + Number(n.capital || 0), 0);
            const totalEligibleCapital = Number((eligibleAiCapital + eligibleBoosterCapital).toFixed(2));
            const totalBreakdown = computeCapitalWithdrawalBreakdown(totalEligibleCapital, capitalFeePercent);
            const capitalWithdrawHistory = withdrawals.filter((w) => w.type === 'manual_capital');
            const pendingCapitalRequests = capitalWithdrawHistory.filter((w) => w.status === 'pending');

            return (
              <section className="space-y-5">
                {/* Header & Anytime 20% Fee Policy Banner */}
                <div className="bg-[#0B111E]/85 backdrop-blur-md border border-orange-500/35 rounded-2xl p-5 sm:p-6 shadow-xl space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-orange-400 font-bold">
                        <Unlock className="w-4 h-4" />
                        Principal Liquidity · Unlocks After 30 Days (1 Month)
                      </div>
                      <h2 className="font-display font-bold text-white text-xl sm:text-2xl">
                        Capital Withdraw Request Center
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
                        Withdraw your principal capital after a minimum of 1 month (30 days) from purchase on any active AI Trading Package or{' '}
                        {boosterBrandLabel} Package via a Capital Withdraw Request. A flat{' '}
                        <strong className="text-amber-300">{capitalFeePercent}% fee</strong> applies on capital
                        withdrawals ({100 - capitalFeePercent}% net capital payout), settled by administration after review.
                      </p>
                    </div>
                    <span className="px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-300 text-xs font-mono font-bold shrink-0">
                      Min Lock: 30 Days · Fee: {capitalFeePercent}% · Net: {100 - capitalFeePercent}%
                    </span>
                  </div>

                  {/* 4 Summary KPIs */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
                    <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
                      <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                        Eligible Package Capital
                      </div>
                      <div className="mt-1 font-mono font-extrabold text-xl text-white tabular-nums">
                        ${totalEligibleCapital.toFixed(2)}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        Across AI &amp; {boosterBrandLabel} packages
                      </div>
                    </div>
                    <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3.5">
                      <div className="text-[11px] uppercase tracking-wider text-amber-300 font-semibold">
                        Anytime Withdraw Fee
                      </div>
                      <div className="mt-1 font-mono font-extrabold text-xl text-amber-300 tabular-nums">
                        {capitalFeePercent}%
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        Est. Fee: -${totalBreakdown.feeUsd.toFixed(2)}
                      </div>
                    </div>
                    <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3.5">
                      <div className="text-[11px] uppercase tracking-wider text-emerald-300 font-semibold">
                        Est. Net Receivable ({100 - capitalFeePercent}%)
                      </div>
                      <div className="mt-1 font-mono font-extrabold text-xl text-emerald-400 tabular-nums">
                        ${totalBreakdown.netPayoutUsd.toFixed(2)}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        After {capitalFeePercent}% capital fee deduction
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
                      <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                        Pending Capital Requests
                      </div>
                      <div className="mt-1 font-mono font-extrabold text-xl text-sky-300 tabular-nums">
                        {pendingCapitalRequests.length}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {capitalWithdrawHistory.length} total request{capitalWithdrawHistory.length === 1 ? '' : 's'}
                      </div>
                    </div>
                  </div>
                </div>

                {/* All AI Trading Packages Table */}
                {renderInvestmentsTable()}

                {/* All ATX Booster Packages Table (if owned) */}
                {boosterNodes.length > 0 && renderBoosterNodesTable()}

                {/* Capital Withdraw Request History */}
                {capitalWithdrawHistory.length > 0 && (
                  <div className="bg-[#0B111E]/78 backdrop-blur-md border border-slate-700/70 rounded-2xl overflow-hidden shadow-xl text-slate-100">
                    <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <FileCheck className="w-4 h-4 text-orange-400" />
                        <h3 className="font-display font-bold text-white text-sm">
                          Your Capital Withdraw Requests ({capitalWithdrawHistory.length})
                        </h3>
                      </div>
                      <span className="text-[11px] font-mono text-slate-400">
                        Manual Admin Review Queue
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="bg-slate-900/80 border-b border-slate-800 text-slate-400 uppercase text-[10px] tracking-wider">
                            <th className="py-3 px-4">Package</th>
                            <th className="py-3 px-4">Gross Capital</th>
                            <th className="py-3 px-4">Fee ({capitalFeePercent}%)</th>
                            <th className="py-3 px-4">Net Payout</th>
                            <th className="py-3 px-4">Channel &amp; Wallet</th>
                            <th className="py-3 px-4">Status</th>
                            <th className="py-3 px-4 text-right">Details</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/80">
                          {capitalWithdrawHistory.map((w) => {
                            const feeVal = Number(w.feeUsd || 0);
                            const netVal =
                              typeof w.netPayoutUsd === 'number'
                                ? w.netPayoutUsd
                                : Number(Math.max(0, w.amountUsd - feeVal).toFixed(2));
                            return (
                              <tr key={w.id} className="hover:bg-slate-900/50">
                                <td className="py-3 px-4 font-mono font-semibold text-white whitespace-nowrap">
                                  {w.source === 'booster_capital' ? 'Booster' : 'Package'} #{w.packageNumber}
                                  <div className="text-[10px] text-slate-400 font-normal">
                                    {formatTimestamp(w.createdAt)}
                                  </div>
                                </td>
                                <td className="py-3 px-4 font-mono text-slate-200 tabular-nums whitespace-nowrap">
                                  ${Number(w.principalCapital || w.amountUsd).toFixed(2)}
                                </td>
                                <td className="py-3 px-4 font-mono text-rose-400 tabular-nums whitespace-nowrap">
                                  -${feeVal.toFixed(2)}
                                </td>
                                <td className="py-3 px-4 font-mono font-bold text-emerald-400 tabular-nums whitespace-nowrap">
                                  ${netVal.toFixed(2)}
                                </td>
                                <td className="py-3 px-4 font-mono text-[11px] text-slate-300 max-w-[200px] truncate">
                                  {w.network.replace(/_/g, ' ')} · {w.destinationAddress}
                                </td>
                                <td className="py-3 px-4 whitespace-nowrap">
                                  <span
                                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                      w.status === 'approved' || w.status === 'completed'
                                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/35'
                                        : w.status === 'rejected'
                                        ? 'bg-rose-500/20 text-rose-300 border border-rose-500/35'
                                        : 'bg-amber-500/20 text-amber-300 border border-amber-500/35'
                                    }`}
                                  >
                                    {w.status === 'approved' || w.status === 'completed'
                                      ? 'Paid / Settled'
                                      : w.status}
                                  </span>
                                </td>
                                <td className="py-3 px-4 text-right whitespace-nowrap">
                                  <button
                                    type="button"
                                    onClick={() => setSelectedBreakdown(w)}
                                    className="px-2.5 py-1 rounded border border-slate-700 hover:border-orange-400 text-[11px] font-semibold text-orange-300"
                                  >
                                    Breakdown
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </section>
            );
          })()}

          {/* VIEW: AI TRADE HISTORY */}
          {activeNav === 'trade-history' && (
            <TradeHistorySection
              investments={investments}
              forexTrades={forexTrades}
              copyTradeSubscriptions={copyTradeSubscriptions}
              coinMiningStakes={coinMiningStakes}
              withdrawals={withdrawals}
              globalPaused={platformConfig.globalPaused}
            />
          )}

          {/* VIEW: ACTIVATE TRADING (200-DAY AI PACKAGES) */}
          {activeNav === 'activate-trading' && (() => {
            const combinedWalletBalance = Number(
              (userProfile.usdBalance + userProfile.profitBalance).toFixed(2)
            );
            const selectedWalletBalance =
              packageFundingSource === 'deposit_wallet'
                ? userProfile.usdBalance
                : packageFundingSource === 'income_wallet'
                ? userProfile.profitBalance
                : combinedWalletBalance;
            const selectedWalletLabel =
              packageFundingSource === 'deposit_wallet'
                ? 'Deposit Wallet'
                : packageFundingSource === 'income_wallet'
                ? 'Income Wallet'
                : 'Combined (Deposit + Income)';

            return (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className={`font-display font-bold text-lg ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>
                      Fund &amp; Activate 200 Profit-Day AI Package
                    </h2>
                    <span
                      className={`px-2 py-0.5 rounded-md border text-[10px] font-mono font-semibold uppercase ${
                        isWhiteGlass
                          ? 'border-orange-300 bg-orange-50 text-orange-800'
                          : 'border-orange-500/35 bg-orange-500/10 text-orange-300'
                      }`}
                    >
                      Separate from {boosterBrandLabel}
                    </span>
                  </div>
                  <p className={`text-xs mt-0.5 ${isWhiteGlass ? 'text-slate-600' : 'text-slate-300'}`}>
                    Dedicated AI Trading Packages (separate from {boosterBrandLabel} Packages). All purchased packages appear immediately in My Active Packages.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                  <button
                    type="button"
                    onClick={() => selectNav('my-packages')}
                    className={`border px-3 py-1.5 rounded-lg font-sans font-semibold transition-colors ${
                      isWhiteGlass
                        ? 'bg-orange-50 hover:bg-orange-100 border-orange-300 text-orange-900'
                        : 'bg-orange-600/20 hover:bg-orange-600/30 border-orange-500/45 text-orange-200'
                    }`}
                  >
                    My Active Packages ({totalPurchasedPackagesCount})
                  </button>
                  <span
                    className={`backdrop-blur-md border px-3 py-1.5 rounded-lg ${
                      isWhiteGlass
                        ? 'bg-white/95 border-sky-300 text-slate-800 shadow-sm'
                        : 'bg-[#0B111E]/80 border-sky-500/40 text-slate-200'
                    }`}
                  >
                    Deposit Wallet: <strong className={isWhiteGlass ? 'text-sky-700' : 'text-sky-300'}>${userProfile.usdBalance.toFixed(2)}</strong>
                  </span>
                  <span
                    className={`backdrop-blur-md border px-3 py-1.5 rounded-lg ${
                      isWhiteGlass
                        ? 'bg-white/95 border-emerald-300 text-slate-800 shadow-sm'
                        : 'bg-[#0B111E]/80 border-emerald-500/40 text-slate-200'
                    }`}
                  >
                    Income Wallet: <strong className={isWhiteGlass ? 'text-emerald-700' : 'text-emerald-300'}>${userProfile.profitBalance.toFixed(2)}</strong>
                  </span>
                </div>
              </div>

              {/* Wallet Funding Source Selector */}
              <div className="bg-[#0B111E]/82 backdrop-blur-md border border-slate-700/75 rounded-2xl p-4 space-y-3 shadow-xl">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white">
                    Select Package Funding Source
                  </span>
                  <span className="text-[11px] font-mono text-slate-400">
                    Active Source Balance:{' '}
                    <strong className="text-orange-400">${selectedWalletBalance.toFixed(2)}</strong>
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {[
                    {
                      id: 'deposit_wallet' as PackageFundingSource,
                      title: 'Deposit Wallet',
                      balance: userProfile.usdBalance,
                      hint: 'Primary crypto deposits',
                      accent: 'border-sky-500 bg-sky-500/15 text-sky-200',
                    },
                    {
                      id: 'income_wallet' as PackageFundingSource,
                      title: 'Income Wallet',
                      balance: userProfile.profitBalance,
                      hint: 'Reinvest earned profits & commissions',
                      accent: 'border-emerald-500 bg-emerald-500/15 text-emerald-200',
                    },
                    {
                      id: 'combined' as PackageFundingSource,
                      title: 'Combined Wallets',
                      balance: combinedWalletBalance,
                      hint: 'Auto-uses Deposit + Income balance',
                      accent: 'border-orange-500 bg-orange-500/15 text-orange-200',
                    },
                  ].map((opt) => {
                    const active = packageFundingSource === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPackageFundingSource(opt.id)}
                        className={`p-3 rounded-xl border text-left transition-colors ${
                          active
                            ? opt.accent
                            : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold">{opt.title}</span>
                          <span className="font-mono font-bold text-xs tabular-nums">
                            ${opt.balance.toFixed(2)}
                          </span>
                        </div>
                        <div className="text-[11px] opacity-80 mt-0.5">{opt.hint}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <TermsAgreementCheckbox
                id="invest-package-terms-checkbox"
                checked={acceptedPackageTerms}
                onChange={setAcceptedPackageTerms}
                onOpenTerms={() => onOpenHomePage?.('terms')}
              />

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {platformConfig.packages.map((pkg) => {
                  const dailyUsd = (pkg.capital * pkg.dailyPercent) / 100;
                  const totalTarget = dailyUsd * pkg.profitDays;
                  const minClaimDays = resolveMinClaimDays({
                    packageId: pkg.id,
                    minClaimDays: pkg.minClaimDays,
                    packages: platformConfig.packages,
                  });
                  const canAfford = selectedWalletBalance >= pkg.capital;

                  return (
                    <div
                      key={pkg.id}
                      className="bg-[#0B111E]/78 backdrop-blur-md border border-slate-700/70 rounded-2xl p-5 flex flex-col justify-between space-y-4 shadow-xl"
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="font-display font-bold text-white text-lg">{pkg.name}</span>
                          <span className="font-mono text-xs font-semibold text-orange-400">
                            {pkg.dailyPercent}% / day
                          </span>
                        </div>
                        <div className="font-mono font-extrabold text-3xl text-white tabular-nums">
                          ${pkg.capital.toLocaleString()}
                        </div>
                        <div className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                          <Bot className="w-4 h-4 text-orange-400 shrink-0" />
                          <span>{pkg.aiMode}</span>
                        </div>
                        <p className="text-xs text-slate-400 leading-relaxed">{pkg.description}</p>
                        <div className="border-t border-slate-800 pt-3 space-y-1.5 text-xs">
                          <div className="flex justify-between">
                            <span className="text-slate-400">Weekday Target:</span>
                            <span className="font-mono font-semibold text-emerald-400 tabular-nums">
                              ${dailyUsd.toFixed(2)} / day
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-400">Profit Cycle:</span>
                            <span className="font-mono font-semibold text-slate-200 tabular-nums">{pkg.profitDays} Profit Days</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-400">Projected Yield:</span>
                            <span className="font-mono font-semibold text-slate-200 tabular-nums">${totalTarget.toFixed(2)}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-400">Referral Payout:</span>
                            <span className="font-mono font-semibold text-sky-400 tabular-nums">
                              {platformConfig.mlmRates.level1}% / {platformConfig.mlmRates.level2}% / {platformConfig.mlmRates.level3}%
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-400">Profit Claim:</span>
                            <span className="font-mono font-semibold text-amber-300 tabular-nums">
                              Every Friday (Weekly)
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-400">Capital Withdraw:</span>
                            <span className="font-mono font-semibold text-amber-300 tabular-nums">
                              After 30 Days ({capitalFeePercent}% Fee)
                            </span>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={busyAction || platformConfig.globalPaused}
                        onClick={async () => {
                          if (!canAfford) {
                            selectNav('deposit');
                            notify(
                              'err',
                              `Insufficient ${selectedWalletLabel} balance ($${selectedWalletBalance.toFixed(
                                2
                              )}). Deposit $${(pkg.capital - selectedWalletBalance).toFixed(2)} more or select Combined Wallets.`
                            );
                            return;
                          }
                          if (!acceptedPackageTerms) {
                            notify(
                              'err',
                              'Please check the Terms & Conditions and Risk Disclosure agreement above before investing in a package.'
                            );
                            const cb = document.getElementById('invest-package-terms-checkbox');
                            cb?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                            cb?.focus();
                            return;
                          }
                          setBusyAction(true);
                          try {
                            await activatePackage(pkg, packageFundingSource);
                            notify(
                              'ok',
                              `${pkg.name} ($${pkg.capital}) funded from ${selectedWalletLabel}! View it anytime in My Active Packages.`
                            );
                            selectNav('my-packages');
                          } catch (err) {
                            notify('err', (err as Error).message);
                          } finally {
                            setBusyAction(false);
                          }
                        }}
                        className={`w-full py-2.5 px-4 rounded-lg text-xs font-semibold transition-colors ${
                          canAfford
                            ? 'bg-orange-600 hover:bg-orange-500 text-white'
                            : 'bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white'
                        }`}
                      >
                        {platformConfig.globalPaused
                          ? 'Platform Paused'
                          : canAfford
                          ? `Fund & Activate ($${pkg.capital})`
                          : `Deposit to Activate ($${pkg.capital})`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
            );
          })()}

          {/* VIEW: DEPOSIT & REPORT */}
          {(activeNav === 'deposit' || activeNav === 'deposit-report') && (
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 bg-[#0B111E]/78 backdrop-blur-md border border-slate-700/70 rounded-2xl p-6 space-y-4 shadow-xl">
                {/* Deposit Channel Mode Toggle: Instant Web3 Auto-Deposit vs Manual TxID */}
                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-950/90 border border-slate-800">
                  <button
                    type="button"
                    onClick={() => setDepositMode('web3')}
                    className={`py-2 px-3 rounded-lg text-xs font-bold transition-colors ${
                      depositMode === 'web3'
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Instant Web3 Auto
                  </button>
                  <button
                    type="button"
                    onClick={() => setDepositMode('manual')}
                    className={`py-2 px-3 rounded-lg text-xs font-bold transition-colors ${
                      depositMode === 'manual'
                        ? 'bg-orange-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Manual TxID Deposit
                  </button>
                </div>

                {depositMode === 'web3' ? (
                  <Web3AutoDepositPanel
                    platformConfig={platformConfig}
                    currentDepositBalance={userProfile.usdBalance}
                    onVerifyTx={verifyWeb3AutoDeposit}
                    onNotify={notify}
                  />
                ) : (
                  <>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h2 className="font-display font-bold text-white text-lg">
                          Manual Deposit to Deposit Wallet
                        </h2>
                        <p className="text-xs text-slate-400 mt-0.5">
                          Send USDT/SOL or local channel payment and submit your TxID for admin review.
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-lg bg-sky-500/15 border border-sky-500/35 font-mono text-xs text-sky-300 shrink-0 tabular-nums">
                        ${userProfile.usdBalance.toFixed(2)}
                      </span>
                    </div>

                    {platformConfig.depositsPaused && (
                      <div className="p-3.5 rounded-xl bg-amber-950/60 border border-amber-500/45 text-xs text-amber-200 flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                        <span>Deposits are temporarily paused by administration.</span>
                      </div>
                    )}

                    {enabledDepositMethods.length === 0 ? (
                      <div className="p-4 rounded-xl bg-amber-950/50 border border-amber-700/50 text-xs text-amber-200">
                        All deposit channels are currently paused by administration.
                      </div>
                    ) : (
                      <>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          {enabledDepositMethods.map((method) => (
                            <button
                              key={method.id}
                              type="button"
                              onClick={() => setDepNetwork(method.id)}
                              className={`py-2 px-2.5 rounded-lg border text-xs font-semibold text-left transition-colors ${
                                activeDepositNetworkId === method.id
                                  ? 'border-orange-500 bg-orange-500/20 text-orange-300'
                                  : 'border-slate-700 bg-slate-900/70 text-slate-300 hover:bg-slate-800'
                              }`}
                            >
                              <div className="truncate">{method.name}</div>
                              <div className="text-[10px] font-mono text-slate-400 mt-0.5 uppercase">
                                Min ${method.minDepositUsd}
                              </div>
                            </button>
                          ))}
                        </div>

                        <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-700/70 space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-slate-400 font-medium">
                              {selectedDepositMethod?.name || activeDepositNetworkId} Receiving Account
                            </span>
                            <button
                              type="button"
                              onClick={() => copyValue('wallet', currentDepositWallet)}
                              className="inline-flex items-center gap-1 text-orange-400 font-semibold"
                            >
                              {copiedText === 'wallet' ? (
                                <Check className="w-3.5 h-3.5" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                              {copiedText === 'wallet' ? 'Copied' : 'Copy'}
                            </button>
                          </div>
                          <div className="font-mono text-xs text-slate-100 break-all bg-slate-950/90 border border-slate-800 rounded-lg p-2.5">
                            {currentDepositWallet}
                          </div>
                          {selectedDepositMethod?.instructions && (
                            <p className="text-[11px] text-slate-400 leading-relaxed">
                              {selectedDepositMethod.instructions}
                            </p>
                          )}
                        </div>

                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            const amt = Number(depAmount);
                            const minReq = selectedDepositMethod?.minDepositUsd || 1;
                            if (!Number.isFinite(amt) || amt < minReq || !depTxId.trim()) {
                              notify(
                                'err',
                                `Enter at least $${minReq.toFixed(2)} USD and a valid Transaction ID / Reference.`
                              );
                              return;
                            }
                            setBusyAction(true);
                            try {
                              await submitCryptoDeposit({
                                network: activeDepositNetworkId,
                                amountUsd: amt,
                                txId: depTxId,
                              });
                              setDepTxId('');
                              notify(
                                'ok',
                                `Deposit submitted via ${selectedDepositMethod?.name || activeDepositNetworkId}! Super Admin will verify and credit your Vault.`
                              );
                            } catch (err) {
                              notify('err', (err as Error).message);
                            } finally {
                              setBusyAction(false);
                            }
                          }}
                          className="space-y-3"
                        >
                          <div>
                            <label className="block text-xs font-semibold text-slate-300 mb-1">
                              Deposit Amount (USD Equivalent · Min ${selectedDepositMethod?.minDepositUsd || 1})
                            </label>
                            <input
                              type="number"
                              min={selectedDepositMethod?.minDepositUsd || 1}
                              step="0.01"
                              required
                              value={depAmount}
                              onChange={(e) => setDepAmount(e.target.value)}
                              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900/90 text-white font-mono text-sm"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-300 mb-1">
                              Transaction ID / Hash / TrxID
                            </label>
                            <input
                              type="text"
                              required
                              value={depTxId}
                              onChange={(e) => setDepTxId(e.target.value)}
                              placeholder="Paste confirmed TxID / Order ID / TrxID"
                              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900/90 text-white font-mono text-sm placeholder:text-slate-500"
                            />
                          </div>
                          <button
                            type="submit"
                            disabled={busyAction || Boolean(platformConfig.depositsPaused)}
                            className="w-full py-2.5 px-4 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white text-sm font-semibold"
                          >
                            {platformConfig.depositsPaused
                              ? 'Deposits Temporarily Paused'
                              : busyAction
                              ? 'Submitting...'
                              : `Submit ${selectedDepositMethod?.name || 'Deposit'}`}
                          </button>
                        </form>
                      </>
                    )}
                  </>
                )}
              </div>

              <div className="lg:col-span-7 bg-[#0B111E]/78 backdrop-blur-md border border-slate-700/70 rounded-2xl p-6 space-y-4 shadow-xl">
                <h3 className="font-display font-bold text-white text-base">Deposit Wallet Report</h3>
                {deposits.length === 0 ? (
                  <p className="text-xs text-slate-400 py-8 text-center">No deposits submitted yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-800 text-slate-400">
                          <th className="py-2 pr-3">Date</th>
                          <th className="py-2 pr-3">Channel</th>
                          <th className="py-2 pr-3">Amount</th>
                          <th className="py-2 pr-3">TxID</th>
                          <th className="py-2">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/80">
                        {deposits.map((d) => (
                          <tr key={d.id}>
                            <td className="py-2.5 pr-3 font-mono text-slate-400 whitespace-nowrap">
                              {formatTimestamp(d.createdAt)}
                            </td>
                            <td className="py-2.5 pr-3">
                              <div className="font-semibold text-slate-200">
                                {d.network.replace(/_/g, ' ')}
                              </div>
                              {d.verificationSource === 'web3_auto' && (
                                <div className="text-[10px] font-mono text-emerald-400">
                                  Web3 Auto-Verified
                                  {typeof d.confirmations === 'number'
                                    ? ` · ${d.confirmations} confs`
                                    : ''}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 pr-3 font-mono font-bold text-white tabular-nums">
                              ${d.amountUsd.toFixed(2)}
                            </td>
                            <td className="py-2.5 pr-3 font-mono text-slate-400 max-w-[140px] truncate">
                              {d.txId}
                            </td>
                            <td className="py-2.5">
                              <span
                                className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                                  d.status === 'approved'
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : d.status === 'rejected'
                                    ? 'bg-red-500/20 text-red-300'
                                    : 'bg-amber-500/20 text-amber-300'
                                }`}
                              >
                                {d.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* VIEW: DEDICATED WITHDRAWAL MANAGEMENT */}
          {activeNav === 'withdraw' && (
            <WithdrawalManagementView
              userProfile={userProfile}
              platformConfig={platformConfig}
              withdrawals={withdrawals}
              investments={investments}
              mlmCommissions={mlmCommissions}
              savedPaymentMethods={savedPaymentMethods}
              whitelistedWallets={whitelistedWallets}
              busyAction={busyAction}
              onRequestWithdrawalOtp={requestWithdrawalOtp}
              onVerifyWithdrawalOtp={verifyWithdrawalOtp}
              onVerifyWithdrawalTotp={verifyWithdrawalTotp}
              onValidatePromoCode={validatePromoCode}
              onRequestPayout={async ({
                amountUsd,
                network,
                destinationAddress,
                source,
                savePaymentMethod,
                methodName,
                otpVerificationToken,
                promoCode,
              }) => {
                setBusyAction(true);
                try {
                  await withdrawInstantProfit({
                    amountUsd,
                    network,
                    destinationAddress,
                    source,
                    settlementMode: 'pending',
                    otpVerificationToken,
                    promoCode,
                  });
                  if (
                    savePaymentMethod &&
                    destinationAddress &&
                    !savedPaymentMethods.some(
                      (pm) => pm.methodId === network && pm.accountAddress === destinationAddress
                    )
                  ) {
                    await addUserPaymentMethod({
                      label: `${methodName} Payout`,
                      methodId: network,
                      methodName,
                      accountAddress: destinationAddress,
                      accountHolder: userProfile.fullName,
                      isDefault: savedPaymentMethods.length === 0,
                    });
                  }
                  notify(
                    'ok',
                    `Payout request for $${amountUsd.toFixed(2)}${
                      promoCode ? ` (Promo ${promoCode} applied)` : ''
                    } locked safely and queued for Super Admin review.`
                  );
                } catch (err) {
                  notify('err', (err as Error).message);
                  throw err;
                } finally {
                  setBusyAction(false);
                }
              }}
              onOpenPaymentMethods={() => selectNav('payment-methods')}
              onOpenSecurityCenter={() => selectNav('security-center')}
              onOpenProfileSecurity={() => {
                setProfileInitialTab('security');
                selectNav('profile-kyc');
              }}
              onOpenCapitalWithdraw={() => selectNav('capital-withdraw')}
              onInspectBreakdown={(w) => setSelectedBreakdown(w)}
              onNotify={notify}
            />
          )}

          {/* VIEW: INCOME WALLET & P2P TRANSFERS */}
          {(activeNav === 'income-wallet' || activeNav === 'p2p-transfers') && (
            <section className="space-y-6">
              {/* Dual Wallet Overview Strip */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-[#0B111E]/78 backdrop-blur-md border border-emerald-500/40 rounded-2xl p-4 flex items-center justify-between gap-3 shadow-xl">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                      Income Wallet (Profit &amp; Commission)
                    </div>
                    <div className="font-mono font-extrabold text-2xl text-white tabular-nums mt-1">
                      ${userProfile.profitBalance.toFixed(2)}
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1">
                      Earned from packages &amp; referral commissions. Trade Forex to grow balance or withdraw.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => selectNav('forex-market')}
                    className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
                  >
                    Forex Trade
                  </button>
                </div>

                <div className="bg-[#0B111E]/78 backdrop-blur-md border border-slate-700/70 rounded-2xl p-4 flex items-center justify-between gap-3 shadow-xl">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-400 flex items-center gap-2">
                      <span>Deposit Wallet (Plans Only)</span>
                      <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 font-mono text-[10px]">
                        Direct Trade: Upcoming
                      </span>
                    </div>
                    <div className="font-mono font-extrabold text-2xl text-white tabular-nums mt-1">
                      ${userProfile.usdBalance.toFixed(2)}
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1">
                      Deposit funds here first to activate AI Trading plans and generate Income Wallet profits.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => selectNav('activate-trading')}
                    className="px-3 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
                  >
                    Buy Plan
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-[#0B111E]/78 backdrop-blur-md border border-slate-700/70 rounded-2xl p-6 space-y-4 shadow-xl">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="font-display font-bold text-white text-lg">
                        Instant Profit Withdrawal
                      </h2>
                      <p className="text-xs text-slate-400">
                        Minimum ${platformConfig.minWithdrawalUsd} · Income Wallet:{' '}
                        <strong className="font-mono text-emerald-400">
                          ${userProfile.profitBalance.toFixed(2)}
                        </strong>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => selectNav('payment-methods')}
                      className="text-xs font-semibold text-orange-400 hover:underline inline-flex items-center gap-1 shrink-0"
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      Saved Methods ({savedPaymentMethods.length})
                    </button>
                  </div>

                  {platformConfig.withdrawalsPaused && (
                    <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/40 text-xs text-amber-200 flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>Withdrawals are temporarily paused for scheduled liquidity maintenance.</span>
                    </div>
                  )}

                  {savedPaymentMethods.length > 0 && (
                    <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-700/70 space-y-2">
                      <div className="text-[11px] font-semibold text-slate-300">
                        Quick-Fill from Saved Payment Methods:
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
                            className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 ${
                              wdNetwork === pm.methodId && wdAddress === pm.accountAddress
                                ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300'
                                : 'border-slate-700 bg-slate-800/80 text-slate-200 hover:border-orange-500'
                            }`}
                          >
                            {pm.isDefault && <Star className="w-3 h-3 text-amber-400 fill-amber-400" />}
                            <span>{pm.label}</span>
                            <span className="text-slate-400 font-mono">({pm.methodName})</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {platformConfig.web3PaymentConfig?.require2faForWithdrawals !== false ||
                  (userProfile.twoFactorEnabled === true &&
                    userProfile.twoFactorRequireForWithdrawals !== false) ? (
                    <div className="p-4 rounded-xl bg-slate-900/90 border border-sky-500/35 space-y-3 text-xs">
                      <div className="font-semibold text-sky-300 flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 shrink-0" />
                        <span>
                          {userProfile.twoFactorEnabled
                            ? 'Google Authenticator 2FA & Safe Withdrawal Enabled'
                            : '2FA Email OTP & Admin-Approved Safe Withdrawal Enabled'}
                        </span>
                      </div>
                      <p className="text-slate-300 leading-relaxed">
                        {userProfile.twoFactorEnabled
                          ? 'Your account is protected with Google Authenticator 2FA. Complete your 6-digit code verification in the dedicated Withdrawal Management desk.'
                          : 'To protect your account against unauthorized drainage, all withdrawals require 6-digit Email OTP verification and manual Super Admin review in the dedicated Withdrawal Management desk.'}
                      </p>
                      <button
                        type="button"
                        onClick={() => selectNav('withdraw')}
                        className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors"
                      >
                        Open 2FA Safe Withdrawal Desk
                      </button>
                    </div>
                  ) : (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const amt = Number(wdAmount);
                        if (!Number.isFinite(amt) || amt <= 0) {
                          notify('err', 'Enter a valid withdrawal USD amount.');
                          return;
                        }
                        setBusyAction(true);
                        try {
                          await withdrawInstantProfit({
                            amountUsd: amt,
                            network: activeWithdrawNetworkId,
                            destinationAddress: wdAddress,
                            source: wdSource,
                          });
                          if (
                            saveAfterWithdraw &&
                            wdAddress.trim() &&
                            !savedPaymentMethods.some(
                              (pm) =>
                                pm.methodId === activeWithdrawNetworkId &&
                                pm.accountAddress === wdAddress.trim()
                            )
                          ) {
                            const methodName = selectedWithdrawMethod?.name || activeWithdrawNetworkId;
                            await addUserPaymentMethod({
                              label: `${methodName} Payout`,
                              methodId: activeWithdrawNetworkId,
                              methodName,
                              accountAddress: wdAddress.trim(),
                              accountHolder: userProfile.fullName,
                              isDefault: savedPaymentMethods.length === 0,
                            });
                          }
                          setWdAddress('');
                          setSaveAfterWithdraw(false);
                          notify('ok', `Payout request of $${amt.toFixed(2)} submitted and queued as Pending Review.`);
                        } catch (err) {
                          notify('err', (err as Error).message);
                        } finally {
                          setBusyAction(false);
                        }
                      }}
                      className="space-y-3"
                    >
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-300 mb-1">Profit Source</label>
                          <select
                            value={wdSource}
                            onChange={(e) =>
                              setWdSource(e.target.value as 'package_profit' | 'mlm_commission')
                            }
                            className="w-full px-3 py-2 rounded-lg border border-slate-700 bg-slate-900/90 text-white text-xs"
                          >
                            <option value="package_profit">Package AI Profit</option>
                            <option value="mlm_commission">Referral Commission (All Plans)</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-300 mb-1">Payout Channel</label>
                          <select
                            value={activeWithdrawNetworkId}
                            onChange={(e) => setWdNetwork(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg border border-slate-700 bg-slate-900/90 text-white text-xs"
                          >
                            {enabledWithdrawMethods.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-300 mb-1">
                          Amount (Min ${Math.max(platformConfig.minWithdrawalUsd, selectedWithdrawMethod?.minWithdrawalUsd || 0)})
                        </label>
                        <input
                          type="number"
                          min={platformConfig.minWithdrawalUsd}
                          step="0.01"
                          required
                          value={wdAmount}
                          onChange={(e) => setWdAmount(e.target.value)}
                          className="w-full px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-900/90 text-white font-mono text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-300 mb-1">
                          Destination Wallet / Account Number
                        </label>
                        <input
                          type="text"
                          required
                          value={wdAddress}
                          onChange={(e) => setWdAddress(e.target.value)}
                          placeholder={`Enter receiving ${selectedWithdrawMethod?.name || 'payout'} address / ID`}
                          className="w-full px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-900/90 text-white font-mono text-sm placeholder:text-slate-500"
                        />
                      </div>
                      <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={saveAfterWithdraw}
                          onChange={(e) => setSaveAfterWithdraw(e.target.checked)}
                        />
                        <span>Save this payout account to My Payment Methods</span>
                      </label>
                      <button
                        type="submit"
                        disabled={
                          busyAction ||
                          enabledWithdrawMethods.length === 0 ||
                          Boolean(platformConfig.withdrawalsPaused)
                        }
                        className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold"
                      >
                        {platformConfig.withdrawalsPaused
                          ? 'Withdrawals Temporarily Paused'
                          : 'Submit Payout Request'}
                      </button>
                    </form>
                  )}
                </div>

                {/* P2P Dollar Transfer */}
                <div className="bg-[#0B111E]/78 backdrop-blur-md border border-slate-700/70 rounded-2xl p-6 space-y-4 shadow-xl">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="font-display font-bold text-white text-lg">
                        User-to-User (P2P) USD Transfer
                      </h2>
                      <p className="text-xs text-slate-400">
                        Send USD instantly by Email or Handle · Deposit Wallet:{' '}
                        <strong className="font-mono text-white">${userProfile.usdBalance.toFixed(2)}</strong>
                      </p>
                    </div>
                    <Send className="w-5 h-5 text-orange-400 shrink-0" />
                  </div>

                  {(platformConfig.p2pPaused || platformConfig.moduleControls?.p2pEnabled === false) && (
                    <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/40 text-xs text-amber-200 flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>Internal P2P transfers are currently paused by administration.</span>
                    </div>
                  )}

                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const amt = Number(p2pAmount);
                      if (!Number.isFinite(amt) || amt <= 0) {
                        notify('err', 'Enter a valid USD transfer amount.');
                        return;
                      }
                      setBusyAction(true);
                      try {
                        await sendP2PTransfer({
                          recipientQuery: p2pRecipient,
                          amountUsd: amt,
                          note: p2pNote,
                        });
                        setP2pRecipient('');
                        setP2pNote('');
                        notify('ok', `Sent $${amt.toFixed(2)} USD via P2P transfer.`);
                      } catch (err) {
                        notify('err', (err as Error).message);
                      } finally {
                        setBusyAction(false);
                      }
                    }}
                    className="space-y-3"
                  >
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Recipient Email or User Handle (e.g. ATX...)
                      </label>
                      <input
                        type="text"
                        required
                        value={p2pRecipient}
                        onChange={(e) => setP2pRecipient(e.target.value)}
                        placeholder="user@domain.com or ATXABC123"
                        className="w-full px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-900/90 text-white text-sm placeholder:text-slate-500"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-300 mb-1">Amount (USD)</label>
                        <input
                          type="number"
                          min={1}
                          step="0.01"
                          required
                          value={p2pAmount}
                          onChange={(e) => setP2pAmount(e.target.value)}
                          className="w-full px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-900/90 text-white font-mono text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-300 mb-1">Note (Optional)</label>
                        <input
                          type="text"
                          value={p2pNote}
                          onChange={(e) => setP2pNote(e.target.value)}
                          placeholder="Settlement memo"
                          className="w-full px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-900/90 text-white text-sm placeholder:text-slate-500"
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={
                        busyAction ||
                        Boolean(platformConfig.p2pPaused) ||
                        platformConfig.moduleControls?.p2pEnabled === false
                      }
                      className="w-full py-2.5 px-4 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold"
                    >
                      {platformConfig.p2pPaused || platformConfig.moduleControls?.p2pEnabled === false
                        ? 'P2P Transfers Paused'
                        : 'Send Instant P2P USD'}
                    </button>
                  </form>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-[#0B111E]/78 backdrop-blur-md border border-slate-700/70 rounded-2xl p-5 space-y-3 shadow-xl">
                  <h3 className="font-display font-bold text-white text-base">
                    Withdrawals (Instant Profit &amp; Manual Capital)
                  </h3>
                  {withdrawals.length === 0 ? (
                    <p className="text-xs text-slate-400 py-6 text-center">No withdrawals yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {withdrawals.map((w) => (
                        <div
                          key={w.id}
                          className="p-3 rounded-xl border border-slate-700/70 bg-slate-900/60 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-white">
                              {w.type === 'manual_capital'
                                ? `Manual Capital (Pkg #${w.packageNumber})`
                                : 'Instant Profit Payout'}
                            </div>
                            <div className="text-slate-400 font-mono truncate">
                              {w.network.replace('_', ' ')} · {w.destinationAddress}
                            </div>
                          </div>
                          <div className="text-right shrink-0 space-y-1">
                            <div className="font-mono font-bold text-white tabular-nums">
                              ${w.amountUsd.toFixed(2)}
                            </div>
                            <div className="flex items-center justify-end gap-2">
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                                  w.status === 'completed' || w.status === 'approved'
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : w.status === 'rejected'
                                    ? 'bg-red-500/20 text-red-300'
                                    : 'bg-amber-500/20 text-amber-300'
                                }`}
                              >
                                {w.status}
                              </span>
                              {w.type === 'manual_capital' && (
                                <button
                                  type="button"
                                  onClick={() => setSelectedBreakdown(w)}
                                  className="text-[11px] font-semibold text-orange-400 underline"
                                >
                                  Breakdown
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="bg-[#0B111E]/78 backdrop-blur-md border border-slate-700/70 rounded-2xl p-5 space-y-3 shadow-xl">
                  <h3 className="font-display font-bold text-white text-base">P2P USD Transfer Ledger</h3>
                  {p2pTransfers.length === 0 ? (
                    <p className="text-xs text-slate-400 py-6 text-center">No P2P transfers recorded.</p>
                  ) : (
                    <div className="space-y-2">
                      {p2pTransfers.map((t) => {
                        const isSender = t.senderUid === userProfile.uid;
                        return (
                          <div
                            key={t.id}
                            className="p-3 rounded-xl border border-slate-700/70 bg-slate-900/60 flex items-center justify-between gap-3 text-xs"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              {isSender ? (
                                <ArrowUpRight className="w-4 h-4 text-red-400 shrink-0" />
                              ) : (
                                <ArrowDownLeft className="w-4 h-4 text-emerald-400 shrink-0" />
                              )}
                              <div className="min-w-0">
                                <div className="font-semibold text-white truncate">
                                  {isSender
                                    ? `Sent to ${t.receiverName} (${t.receiverHandle})`
                                    : `Received from ${t.senderName} (${t.senderHandle})`}
                                </div>
                                <div className="text-slate-400 truncate">{t.note || 'P2P USD Settlement'}</div>
                              </div>
                            </div>
                            <div
                              className={`font-mono font-bold tabular-nums shrink-0 ${
                                isSender ? 'text-red-400' : 'text-emerald-400'
                              }`}
                            >
                              {isSender ? '-' : '+'}${t.amountUsd.toFixed(2)}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </section>
          )}

          {/* VIEW: TRANSACTION HISTORY */}
          {activeNav === 'transaction-history' && (
            <TransactionHistoryView
              deposits={deposits}
              withdrawals={withdrawals}
              p2pTransfers={p2pTransfers}
              walletTransfers={walletTransfers}
              currentUid={userProfile.uid}
              onSelectBreakdown={(w) => setSelectedBreakdown(w)}
              onNavigate={(sec) => selectNav(sec)}
            />
          )}

          {/* VIEW: LAUNCHPAD & MINING POOLS KANBAN ANALYTICS BOARD */}
          {activeNav === 'pools-board' && (
            <LaunchpadMiningBoard
              userProfile={userProfile}
              platformConfig={platformConfig}
              launchpadTokens={launchpadTokens}
              coinMiningStakes={coinMiningStakes}
              boosterNodes={boosterNodes}
              investments={investments}
              variant="full"
              onNavigate={(target) => selectNav(target)}
              onOpenDeposit={() => setShowDepositModal(true)}
            />
          )}

          {/* VIEW: MEME LAUNCHPAD */}
          {activeNav === 'meme-launchpad' && <MemeLaunchpadView />}

          {/* VIEW: PROPRIETARY BOOSTER ENGINE & WALKTHROUGH */}
          {activeNav === 'booster' && (
            <BoosterEngineView
              onAccessMiningPortal={() => selectNav('pump-fun')}
              onViewActivePackages={() => selectNav('my-packages')}
            />
          )}

          {/* VIEW: PLATFORM ROADMAP */}
          {activeNav === 'roadmap' && <PlatformRoadmapView />}

          {/* VIEW: ALPHATRDX.COM COIN MINING, TAP-TO-MINE, BANNER ADS & PUMP.FUN */}
          {activeNav === 'pump-fun' && (
            <section className="space-y-6">
              <AlphatradexCoinHub
                mode="vault"
                onNotify={notify}
                onOpenTerms={() => onOpenHomePage?.('terms')}
                onPrimaryHeroAction={() => {
                  buyTokenInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  buyTokenInputRef.current?.focus();
                }}
                primaryHeroLabel={`Allocate $${platformConfig.pumpFunToken.ticker} Now`}
              />

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-6 bg-[#0B111E]/78 backdrop-blur-md border border-slate-700/70 rounded-2xl p-6 space-y-5 shadow-xl">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-orange-400">
                      <Rocket className="w-3.5 h-3.5" />
                      Official Pump.fun Solana Launch
                    </div>
                    <h2 className="font-display font-bold text-white text-xl mt-0.5">
                      {platformConfig.pumpFunToken.name} (${platformConfig.pumpFunToken.ticker})
                    </h2>
                  </div>
                  <div className="text-right">
                    <div className="font-mono font-bold text-xl text-white tabular-nums">
                      ${platformConfig.pumpFunToken.priceUsd.toFixed(6)}
                    </div>
                    <div className="text-xs font-mono font-semibold text-emerald-400 tabular-nums">
                      +{platformConfig.pumpFunToken.change24hPercent}% (24h)
                    </div>
                  </div>
                </div>

                <p className="text-xs text-slate-300 leading-relaxed">
                  {platformConfig.pumpFunToken.description}
                </p>

                <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-700/70 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Solana Mint Address</span>
                    <button
                      type="button"
                      onClick={() => copyValue('mint', platformConfig.pumpFunToken.mintAddress)}
                      className="inline-flex items-center gap-1 text-orange-400 font-semibold"
                    >
                      {copiedText === 'mint' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedText === 'mint' ? 'Copied' : 'Copy Mint'}
                    </button>
                  </div>
                  <div className="font-mono text-xs text-slate-100 break-all">
                    {platformConfig.pumpFunToken.mintAddress}
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs pt-1">
                  <span className="text-slate-400">
                    Market Cap:{' '}
                    <strong className="font-mono text-white">
                      ${platformConfig.pumpFunToken.marketCapUsd.toLocaleString()}
                    </strong>
                  </span>
                  <a
                    href={platformConfig.pumpFunToken.pumpFunUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-orange-400 font-semibold hover:underline"
                  >
                    View Token on Pump.fun
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const amt = Number(memeAmountUsd);
                    if (!Number.isFinite(amt) || amt <= 0) {
                      notify('err', 'Enter a valid USD allocation amount.');
                      return;
                    }
                    if (memePayMethod === 'SOL_WALLET' && !memeSolTx.trim()) {
                      notify('err', 'Paste your Solana wallet transfer signature for SOL Direct allocation.');
                      return;
                    }
                    if (!acceptedMemeTerms) {
                      notify(
                        'err',
                        'Please agree to the Terms & Conditions and Risk Disclosure checkbox before allocating funds.'
                      );
                      return;
                    }
                    setBusyAction(true);
                    try {
                      await investPumpFunMemeCoin({
                        amountUsd: amt,
                        paymentMethod: memePayMethod,
                        txSignature: memeSolTx,
                      });
                      setMemeSolTx('');
                      notify('ok', `Allocated $${amt.toFixed(2)} into $${platformConfig.pumpFunToken.ticker}!`);
                    } catch (err) {
                      notify('err', (err as Error).message);
                    } finally {
                      setBusyAction(false);
                    }
                  }}
                  className="pt-4 border-t border-slate-800 space-y-3"
                >
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setMemePayMethod('USD_VAULT')}
                      className={`py-2 px-3 rounded-lg border text-xs font-semibold ${
                        memePayMethod === 'USD_VAULT'
                          ? 'border-orange-500 bg-orange-500/20 text-orange-300'
                          : 'border-slate-700 bg-slate-900/70 text-slate-300'
                      }`}
                    >
                      Deposit Wallet (${userProfile.usdBalance.toFixed(2)})
                    </button>
                    <button
                      type="button"
                      onClick={() => setMemePayMethod('SOL_WALLET')}
                      className={`py-2 px-3 rounded-lg border text-xs font-semibold ${
                        memePayMethod === 'SOL_WALLET'
                          ? 'border-orange-500 bg-orange-500/20 text-orange-300'
                          : 'border-slate-700 bg-slate-900/70 text-slate-300'
                      }`}
                    >
                      Direct Solana Wallet
                    </button>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">Allocation Amount (USD)</label>
                    <input
                      ref={buyTokenInputRef}
                      type="number"
                      min={1}
                      step="0.01"
                      required
                      value={memeAmountUsd}
                      onChange={(e) => setMemeAmountUsd(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-900/90 text-white font-mono text-sm"
                    />
                    <div className="text-[11px] font-mono text-slate-400 mt-1 tabular-nums">
                      Estimated Output:{' '}
                      <strong className="text-white">
                        {(
                          Number(memeAmountUsd || 0) / Math.max(0.0000001, platformConfig.pumpFunToken.priceUsd)
                        ).toLocaleString(undefined, { maximumFractionDigits: 2 })}{' '}
                        ${platformConfig.pumpFunToken.ticker}
                      </strong>
                    </div>
                  </div>

                  {memePayMethod === 'SOL_WALLET' && (
                    <div className="space-y-2">
                      <div className="text-[11px] text-slate-300 bg-slate-900/80 p-2.5 rounded-lg border border-slate-700">
                        Send SOL equivalent to{' '}
                        <span className="font-mono break-all text-white">
                          {platformConfig.paymentMethods.find((m) => m.id === 'SOL')?.receivingAccount ||
                            platformConfig.depositWallets.sol}
                        </span>{' '}
                        and enter signature below:
                      </div>
                      <input
                        type="text"
                        required
                        value={memeSolTx}
                        onChange={(e) => setMemeSolTx(e.target.value)}
                        placeholder="Solana Tx Signature"
                        className="w-full px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-900/90 text-white font-mono text-xs placeholder:text-slate-500"
                      />
                    </div>
                  )}

                  <TermsAgreementCheckbox
                    id="invest-meme-terms-checkbox"
                    checked={acceptedMemeTerms}
                    onChange={setAcceptedMemeTerms}
                    onOpenTerms={() => onOpenHomePage?.('terms')}
                  />

                  <button
                    type="submit"
                    disabled={busyAction}
                    className="w-full py-2.5 px-4 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-sm font-semibold"
                  >
                    Buy ${platformConfig.pumpFunToken.ticker} Now
                  </button>
                </form>
              </div>

              <div className="lg:col-span-6 bg-[#0B111E]/78 backdrop-blur-md border border-slate-700/70 rounded-2xl p-6 space-y-4 shadow-xl">
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-bold text-white text-base">Your Meme Coin Allocations</h3>
                  <span className="font-mono text-xs font-bold text-orange-400 tabular-nums">
                    {totalMemeTokens.toLocaleString()} ${platformConfig.pumpFunToken.ticker}
                  </span>
                </div>
                {memeCoinInvestments.length === 0 ? (
                  <div className="py-10 text-center space-y-2">
                    <Coins className="w-7 h-7 text-slate-600 mx-auto" />
                    <p className="text-xs text-slate-400">
                      No ${platformConfig.pumpFunToken.ticker} allocations recorded yet.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {memeCoinInvestments.map((item) => (
                      <div
                        key={item.id}
                        className="p-3.5 rounded-xl border border-slate-700/70 bg-slate-900/60 flex items-center justify-between text-xs"
                      >
                        <div>
                          <div className="font-semibold text-white">
                            {item.tokenQuantity.toLocaleString()} ${item.tokenTicker}
                          </div>
                          <div className="text-slate-400 font-mono">
                            {item.paymentMethod === 'USD_VAULT' ? 'Internal USD Vault' : 'Solana Wallet'} ·{' '}
                            {formatTimestamp(item.createdAt)}
                          </div>
                        </div>
                        <div className="text-right font-mono">
                          <div className="font-bold text-white tabular-nums">${item.amountUsd.toFixed(2)}</div>
                          <div className="text-[11px] text-slate-400 tabular-nums">
                            @${item.entryPriceUsd.toFixed(6)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              </div>
            </section>
          )}

          {/* VIEW: FOREX MARKET WEBTERMINAL & COPY TRADE */}
          {activeNav === 'forex-market' && (
            <ForexMarketView
              vaultBalanceUsd={userProfile.tradingBalance || 0}
              mode="vault"
              onNotify={notify}
              onNavigateToDeposit={() => selectNav('deposit')}
              onNavigateToPackages={() => selectNav('activate-trading')}
            />
          )}

          {/* VIEW: MENTOR DESK (Strictly visible ONLY to Admin-gifted Mentor accounts) */}
          {activeNav === 'referral-mentor-desk' && userProfile.isMentor && (
            <ReferralMentorDeskView
              userProfile={userProfile}
              platformConfig={platformConfig}
              referralLink={referralLink}
              referralLinkClicks={referralLinkClicks}
              downlineReferrals={downlineReferrals}
              mlmCommissions={mlmCommissions}
              copiedText={copiedText}
              onCopyValue={copyValue}
              onOpenWithdraw={() => selectNav('withdraw')}
            />
          )}

          {/* VIEW: REFERRAL DASHBOARD, INCOME & DOWNLINE */}
          {(activeNav === 'income-details' ||
            activeNav === 'mlm-commissions' ||
            activeNav === 'referral-network' ||
            activeNav === 'downline-team') && (
            <ReferralDashboard
              userProfile={userProfile}
              platformConfig={platformConfig}
              referralLink={referralLink}
              referralLinkClicks={referralLinkClicks}
              downlineReferrals={downlineReferrals}
              mlmCommissions={mlmCommissions}
              copiedText={copiedText}
              onCopyValue={copyValue}
              onOpenWithdraw={() => selectNav('withdraw')}
              onOpenPromoStudio={
                platformConfig.marketingCardsConfig?.enabled !== false
                  ? () => selectNav('marketing-cards')
                  : undefined
              }
              onCheckReferralCodeAvailability={checkReferralCodeAvailability}
              onUpdateReferralCode={updateUserReferralCode}
              onNotify={notify}
            />
          )}

          {/* VIEW: PROMO STUDIO — MARKETING PHOTO CARD GENERATOR */}
          {activeNav === 'marketing-cards' && (
            <MarketingCardStudio
              userProfile={userProfile}
              platformConfig={platformConfig}
              referralLink={referralLink}
            />
          )}

          {/* VIEW: HOW IT WORKS & MOTION VIDEO GUIDE */}
          {activeNav === 'video-guide' && (
            <HowItWorksGuideModule
              platformConfig={platformConfig}
              mode="dashboard"
              isSignedIn
              onDashboardNavigate={(target) => selectNav(target)}
            />
          )}

          {/* VIEW: PAYMENT METHODS MANAGER (USER SAVED PAYOUTS + PLATFORM CHANNELS) */}
          {activeNav === 'payment-methods' && (
            <section className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Add Saved Payout Method Form */}
                <div className="lg:col-span-5 bg-[#0B111E]/78 backdrop-blur-md border border-slate-700/70 rounded-2xl p-6 space-y-4 shadow-xl">
                  <div className="flex items-center gap-2">
                    <CreditCard className="w-5 h-5 text-orange-400" />
                    <div>
                      <h2 className="font-display font-bold text-white text-lg">Add Payout Payment Method</h2>
                      <p className="text-xs text-slate-400">
                        Save your wallet addresses or payment accounts in Firestore for 1-click withdrawals.
                      </p>
                    </div>
                  </div>

                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const chosen =
                        enabledWithdrawMethods.find((m) => m.id === pmChannelId) ||
                        enabledWithdrawMethods[0] ||
                        platformConfig.paymentMethods[0];
                      if (!chosen) {
                        notify('err', 'No withdrawal payment channels are enabled.');
                        return;
                      }
                      setBusyAction(true);
                      try {
                        await addUserPaymentMethod({
                          label: pmLabel,
                          methodId: chosen.id,
                          methodName: chosen.name,
                          accountAddress: pmAddress,
                          accountHolder: pmHolder,
                          isDefault: pmDefault,
                        });
                        setPmLabel('');
                        setPmAddress('');
                        setPmHolder('');
                        notify('ok', `Saved payment method "${pmLabel.trim()}" to your Vault.`);
                      } catch (err) {
                        notify('err', (err as Error).message);
                      } finally {
                        setBusyAction(false);
                      }
                    }}
                    className="space-y-3"
                  >
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Payment Channel
                      </label>
                      <select
                        value={
                          enabledWithdrawMethods.some((m) => m.id === pmChannelId)
                            ? pmChannelId
                            : enabledWithdrawMethods[0]?.id || ''
                        }
                        onChange={(e) => setPmChannelId(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-900/90 text-white text-xs"
                      >
                        {enabledWithdrawMethods.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} ({m.category.replace('_', ' ')})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Nickname / Label
                      </label>
                      <input
                        type="text"
                        required
                        value={pmLabel}
                        onChange={(e) => setPmLabel(e.target.value)}
                        placeholder="e.g. My Binance TRC20 or Personal bKash"
                        className="w-full px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-900/90 text-white text-sm placeholder:text-slate-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Wallet Address / Pay ID / Account Number
                      </label>
                      <input
                        type="text"
                        required
                        value={pmAddress}
                        onChange={(e) => setPmAddress(e.target.value)}
                        placeholder="Paste receiving address or account number"
                        className="w-full px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-900/90 text-white font-mono text-sm placeholder:text-slate-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Account Holder Name (Optional)
                      </label>
                      <input
                        type="text"
                        value={pmHolder}
                        onChange={(e) => setPmHolder(e.target.value)}
                        placeholder={userProfile.fullName}
                        className="w-full px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-900/90 text-white text-sm placeholder:text-slate-500"
                      />
                    </div>
                    <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={pmDefault}
                        onChange={(e) => setPmDefault(e.target.checked)}
                      />
                      <span>Set as default payout method</span>
                    </label>
                    <button
                      type="submit"
                      disabled={busyAction || enabledWithdrawMethods.length === 0}
                      className="w-full py-2.5 px-4 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-sm font-semibold"
                    >
                      {busyAction ? 'Saving...' : 'Save Payment Method'}
                    </button>
                  </form>
                </div>

                {/* Saved Payout Methods List */}
                <div className="lg:col-span-7 bg-[#0B111E]/78 backdrop-blur-md border border-slate-700/70 rounded-2xl p-6 space-y-4 shadow-xl">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display font-bold text-white text-base">
                      My Saved Payout Accounts ({savedPaymentMethods.length})
                    </h3>
                    <button
                      type="button"
                      onClick={() => selectNav('withdraw')}
                      className="text-xs font-semibold text-emerald-400 hover:underline inline-flex items-center gap-1"
                    >
                      Go to Withdraw <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {savedPaymentMethods.length === 0 ? (
                    <div className="py-10 text-center space-y-2 border border-dashed border-slate-700 rounded-xl">
                      <CreditCard className="w-7 h-7 text-slate-600 mx-auto" />
                      <p className="text-xs text-slate-400">
                        No saved payment methods yet. Add your crypto wallet or payout account on the left.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {savedPaymentMethods.map((pm) => (
                        <div
                          key={pm.id}
                          className="p-4 rounded-xl border border-slate-700/70 bg-slate-900/70 flex flex-wrap items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="font-display font-bold text-white text-sm">{pm.label}</span>
                              <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-300 font-mono text-[10px]">
                                {pm.methodName}
                              </span>
                              {pm.isDefault && (
                                <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 font-semibold text-[10px] inline-flex items-center gap-1">
                                  <Star className="w-2.5 h-2.5 fill-amber-300" />
                                  Default
                                </span>
                              )}
                            </div>
                            <div className="font-mono text-slate-300 break-all">{pm.accountAddress}</div>
                            {pm.accountHolder && (
                              <div className="text-slate-400">Holder: {pm.accountHolder}</div>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setWdNetwork(pm.methodId);
                                setWdAddress(pm.accountAddress);
                                selectNav('withdraw');
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
                            >
                              Withdraw
                            </button>
                            {!pm.isDefault && (
                              <button
                                type="button"
                                disabled={busyAction}
                                onClick={async () => {
                                  setBusyAction(true);
                                  try {
                                    await setDefaultUserPaymentMethod(pm.id);
                                    notify('ok', `"${pm.label}" set as default payout method.`);
                                  } catch (err) {
                                    notify('err', (err as Error).message);
                                  } finally {
                                    setBusyAction(false);
                                  }
                                }}
                                className="px-2.5 py-1.5 rounded-lg border border-slate-700 text-slate-200 hover:bg-slate-800 font-semibold"
                              >
                                Set Default
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busyAction}
                              onClick={async () => {
                                setBusyAction(true);
                                try {
                                  await deleteUserPaymentMethod(pm.id);
                                  notify('ok', `Removed "${pm.label}".`);
                                } catch (err) {
                                  notify('err', (err as Error).message);
                                } finally {
                                  setBusyAction(false);
                                }
                              }}
                              className="p-1.5 rounded-lg border border-red-900/60 text-red-400 hover:bg-red-950/60"
                              title="Delete payment method"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Supported Platform Payment Channels Directory */}
              <div className="bg-[#0B111E]/78 backdrop-blur-md border border-slate-700/70 rounded-2xl p-6 space-y-4 shadow-xl">
                <div>
                  <h3 className="font-display font-bold text-white text-base">
                    Active Platform Payment Channels
                  </h3>
                  <p className="text-xs text-slate-400">
                    Live deposit and payout channels configured by Super Admin.
                  </p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {platformConfig.paymentMethods
                    .filter((m) => m.enabled)
                    .map((m) => (
                      <div
                        key={m.id}
                        className="p-4 rounded-xl border border-slate-700/70 bg-slate-900/70 space-y-2 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display font-bold text-white text-sm">{m.name}</span>
                          <span className="px-2 py-0.5 rounded bg-orange-500/20 text-orange-300 font-mono text-[10px] uppercase">
                            {m.category.replace('_', ' ')}
                          </span>
                        </div>
                        <div className="text-slate-400">{m.instructions}</div>
                        {m.withdrawAddress && (
                          <div className="text-[11px] font-mono text-slate-400 truncate">
                            Payout Source: {m.withdrawAddress}
                          </div>
                        )}
                        <div className="flex items-center justify-between pt-1 font-mono text-[11px] text-slate-300">
                          <span>{m.allowDeposit ? `Dep Min $${m.minDepositUsd}` : 'Deposit Off'}</span>
                          <span>{m.allowWithdrawal ? `Wd Min $${m.minWithdrawalUsd}` : 'Withdraw Off'}</span>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            </section>
          )}

          {/* VIEW: PROFILE MANAGEMENT */}
          {activeNav === 'profile-kyc' && (
            <ProfileManagementView
              userProfile={userProfile}
              authEmail={authUser?.email || userProfile.email}
              usesPasswordProvider={Boolean(
                authUser?.providerData?.some((p) => p.providerId === 'password')
              )}
              initialTab={profileInitialTab}
              onUpdateProfileAvatar={updateProfileAvatar}
              onUpdateUserPhone={updateUserPhone}
              onUpdateAccountEmail={updateAccountEmail}
              onSubmitKyc={submitKycUpdate}
              onSetupTotp2fa={setupTotp2fa}
              onEnableTotp2fa={enableTotp2fa}
              onVerifyTotpAction={verifyTotpAction}
              onUpdateTotpPolicies={updateTotpPolicies}
              onRegenerateTotpBackupCodes={regenerateTotpBackupCodes}
              onDisableTotp2fa={disableTotp2fa}
              onOpenKycVerification={() => selectNav('kyc-verification')}
              onOpenSecurityCenter={() => selectNav('security-center')}
              referralLink={referralLink}
              onCheckReferralCodeAvailability={checkReferralCodeAvailability}
              onUpdateReferralCode={updateUserReferralCode}
              onNotify={notify}
            />
          )}

          {/* VIEW: OFFICIAL INTERACTIVE HANGING CLIENT ID CARD */}
          {activeNav === 'member-id-card' && (
            <ClientLanyardIdCard
              userProfile={userProfile}
              platformConfig={platformConfig}
              investments={investments}
              downlineCount={downlineReferrals.length}
              variant="full"
              onCopyValue={copyValue}
              copiedText={copiedText}
            />
          )}

          {/* VIEW: GLOBAL KYC VERIFICATION CENTER */}
          {activeNav === 'kyc-verification' && <GlobalKycVerificationView />}

          {/* VIEW: LIVE SUPPORT CHAT & COMPLAINT TICKETS */}
          {activeNav === 'support-desk' && (
            <ClientSupportDesk
              mode="full"
              onNotify={notify}
              onOpenTrackTicket={openTrackTicket}
            />
          )}

          {/* VIEW: FOREX & CRYPTO NEWS HUB */}
          {activeNav === 'forex-news' && <ForexNewsHub />}

          {/* VIEW: DAILY CHECK-IN STREAK & PLATFORM MISSIONS */}
          {activeNav === 'rewards-missions' && (
            <UserRewardsMissionsPanel
              userProfile={userProfile}
              missionProfile={missionProfile}
              investments={investments}
              downlineReferrals={downlineReferrals}
              whitelistedWallets={whitelistedWallets}
              onClaimDailyCheckIn={claimDailyCheckIn}
              onClaimMissionReward={claimMissionReward}
              onNavigateToTab={(tab) => selectNav(tab as SidebarSection)}
              onNotify={notify}
            />
          )}

          {/* VIEW: ACCOUNT SECURITY, WITHDRAWAL WHITELIST & LOGIN HISTORY */}
          {activeNav === 'security-center' && authUser && (
            <UserSecurityCenter
              userProfile={userProfile}
              whitelistedWallets={whitelistedWallets}
              loginActivities={loginActivities}
              getIdToken={() => authUser.getIdToken()}
              onToggleStrictMode={toggleWhitelistStrictMode}
              onToggle24hLock={toggleWhitelist24hLock}
              onNotify={notify}
            />
          )}

          {/* VIEW: MONTHLY PDF STATEMENT & LEDGER REPORT */}
          {activeNav === 'monthly-statement' && (
            <MonthlyStatementPanel
              companyName={platformConfig.companyName}
              userProfile={userProfile}
              deposits={deposits}
              withdrawals={withdrawals}
              investments={investments}
              commissions={mlmCommissions}
              forexTrades={forexTrades}
              globalPaused={platformConfig.globalPaused}
              onNotify={notify}
            />
          )}

          {/* VIEW: INVESTOR TOOLS (PROFIT CALCULATOR, AUTO-REINVEST & LIVE PRICE ALERTS) */}
          {activeNav === 'investor-tools' && (
            <InvestorToolsHub
              userProfile={userProfile}
              platformConfig={platformConfig}
              investments={investments}
              priceAlerts={priceAlerts}
              promoRedemptions={promoRedemptions}
              initialSubTab={investorToolsSubTab}
              onSaveAutoCompoundConfig={saveAutoCompoundConfig}
              onExecuteAutoCompoundNow={executeAutoCompoundNow}
              onCreatePriceAlert={createPriceAlert}
              onUpdatePriceAlert={async (alertId, patch) => {
                if (patch.status === 'active') {
                  triggeredAlertIdsRef.current.delete(alertId);
                }
                await updatePriceAlert(alertId, patch);
              }}
              onDeletePriceAlert={deletePriceAlert}
              onRedeemBonusPromoCode={redeemBonusPromoCode}
              onOpenActivateTrading={() => {
                setInvestorToolsSubTab('calculator');
                selectNav('activate-trading');
              }}
              onNotify={notify}
            />
          )}

          {/* VIEW: TRACK TICKET */}
          {activeNav === 'track-ticket' && (
            <TrackTicketView
              initialTicketId={focusedTicketId}
              onOpenSupportDesk={() => selectNav('support-desk')}
            />
          )}

          {/* Vault Portal Footer */}
          <footer
            className={`pt-4 mt-4 border-t flex flex-wrap items-center justify-between gap-3 text-xs ${
              isWhiteGlass
                ? 'border-slate-300/90 text-slate-700'
                : 'border-slate-800/80 text-slate-400'
            }`}
          >
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>© {new Date().getFullYear()} {platformConfig.companyName}</span>
              {onOpenHomePage && (
                <button
                  type="button"
                  onClick={() => onOpenHomePage('terms')}
                  className={`font-semibold underline underline-offset-4 transition-colors ${
                    isWhiteGlass
                      ? 'text-slate-900 hover:text-orange-700'
                      : 'text-slate-300 hover:text-orange-400'
                  }`}
                >
                  Terms &amp; Conditions
                </button>
              )}
              {platformConfig.supportLinks?.telegramUrl && (
                <a
                  href={platformConfig.supportLinks.telegramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`font-semibold inline-flex items-center gap-1 ${
                    isWhiteGlass
                      ? 'text-sky-800 hover:text-sky-950'
                      : 'text-sky-400 hover:text-sky-300'
                  }`}
                >
                  Telegram Support <ExternalLink className="w-3 h-3" />
                </a>
              )}
              {platformConfig.supportLinks?.whatsappUrl && (
                <a
                  href={platformConfig.supportLinks.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`font-semibold inline-flex items-center gap-1 ${
                    isWhiteGlass
                      ? 'text-emerald-800 hover:text-emerald-950'
                      : 'text-emerald-400 hover:text-emerald-300'
                  }`}
                >
                  WhatsApp Support <ExternalLink className="w-3 h-3" />
                </a>
              )}
              {platformConfig.supportLinks?.supportEmail && (
                <a
                  href={`mailto:${platformConfig.supportLinks.supportEmail}`}
                  className={`font-semibold ${
                    isWhiteGlass
                      ? 'text-slate-900 hover:text-orange-700'
                      : 'text-slate-300 hover:text-orange-400'
                  }`}
                >
                  {platformConfig.supportLinks.supportEmail}
                </a>
              )}
            </div>
            <span className={isWhiteGlass ? 'font-medium text-slate-600' : ''}>
              Domain: Alphatrdx.com · Crypto Settlement Only
            </span>
          </footer>
        </main>
      </div>

      {/* Request Capital Withdrawal Modal (Supports All AI Trading & Booster Packages — 20% Anytime Fee) */}
      {(capitalTargetInv || capitalTargetBooster) && (() => {
        const isBoosterTarget = Boolean(capitalTargetBooster && !capitalTargetInv);
        const targetLabel = capitalTargetInv
          ? `Package #${capitalTargetInv.packageNumber} · ${capitalTargetInv.packageName}`
          : capitalTargetBooster
          ? `${boosterBrandLabel} #${capitalTargetBooster.packageNumber} · ${capitalTargetBooster.node.tierName}`
          : '';
        const targetPrincipal = capitalTargetInv
          ? capitalTargetInv.capital
          : capitalTargetBooster
          ? capitalTargetBooster.node.capital
          : 0;
        const modalBreakdown = computeCapitalWithdrawalBreakdown(targetPrincipal, capitalFeePercent);
        const targetMetrics = capitalTargetInv
          ? computeInvestmentMetrics(capitalTargetInv, platformConfig.globalPaused)
          : capitalTargetBooster
          ? getBoosterMetrics(capitalTargetBooster.node)
          : null;
        const isCapitalLocked = Boolean(targetMetrics && !targetMetrics.isCapitalUnlockEligible);

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-[2px] p-4">
            <div className="w-full max-w-md bg-white rounded-xl overflow-hidden shadow-2xl border border-slate-200">
              <div className="bg-[#0B111E] px-5 py-4 text-white flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <FileCheck className="w-5 h-5 text-orange-500 shrink-0" />
                  <h3 className="font-display font-bold text-base truncate">
                    Capital Withdraw Request ({targetLabel})
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCapitalTargetInv(null);
                    setCapitalTargetBooster(null);
                  }}
                  className="text-slate-400 hover:text-white text-xs shrink-0"
                >
                  Close
                </button>
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setBusyAction(true);
                  try {
                    if (capitalTargetInv) {
                      const res = await requestManualCapitalWithdrawal({
                        investment: capitalTargetInv,
                        network: activeCapitalNetworkId,
                        destinationAddress: capitalAddress,
                      });
                      setCapitalTargetInv(null);
                      setCapitalAddress('');
                      notify(
                        'ok',
                        `Capital Withdraw Request submitted! Net payout: $${res.netPayoutUsd.toFixed(
                          2
                        )} (after ${res.feePercent}% fee of $${res.feeUsd.toFixed(2)}). Pending Admin review.`
                      );
                    } else if (capitalTargetBooster) {
                      const res = await requestBoosterCapitalWithdrawal({
                        node: capitalTargetBooster.node,
                        packageNumber: capitalTargetBooster.packageNumber,
                        network: activeCapitalNetworkId,
                        destinationAddress: capitalAddress,
                      });
                      setCapitalTargetBooster(null);
                      setCapitalAddress('');
                      notify(
                        'ok',
                        `Booster Capital Withdraw Request submitted! Net payout: $${res.netPayoutUsd.toFixed(
                          2
                        )} (after ${res.feePercent}% fee of $${res.feeUsd.toFixed(2)}). Pending Admin review.`
                      );
                    }
                  } catch (err) {
                    notify('err', (err as Error).message);
                  } finally {
                    setBusyAction(false);
                  }
                }}
                className="p-5 space-y-4 text-sm text-slate-900"
              >
                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-2">
                  <div className="flex justify-between">
                    <span className="text-slate-500">
                      {isBoosterTarget ? 'Booster Principal Capital:' : 'Package Principal Capital:'}
                    </span>
                    <strong className="font-mono text-slate-900 tabular-nums">
                      ${modalBreakdown.principalUsd.toFixed(2)}
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">
                      Capital Withdraw Fee ({modalBreakdown.feePercent}%):
                    </span>
                    <strong className="font-mono text-rose-600 tabular-nums">
                      -${modalBreakdown.feeUsd.toFixed(2)}
                    </strong>
                  </div>
                  <div className="pt-1.5 border-t border-slate-200 flex justify-between items-center">
                    <span className="font-semibold text-emerald-900">Net Capital Payout:</span>
                    <strong className="font-mono text-base text-emerald-700 tabular-nums">
                      ${modalBreakdown.netPayoutUsd.toFixed(2)}
                    </strong>
                  </div>
                  <div className="flex justify-between pt-1">
                    <span className="text-slate-500">Approval Flow:</span>
                    <span className="font-semibold text-amber-700">Manual Admin Review</span>
                  </div>
                </div>

                <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900 leading-relaxed">
                  Submitting this Capital Withdraw Request pauses new profit claims for this package while administration reviews and settles your <strong>${modalBreakdown.netPayoutUsd.toFixed(2)}</strong> net payout.
                </div>

                {savedPaymentMethods.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-slate-600">Quick-Fill Saved Method:</div>
                    <div className="flex flex-wrap gap-1.5">
                      {savedPaymentMethods.map((pm) => (
                        <button
                          key={pm.id}
                          type="button"
                          onClick={() => {
                            setCapitalNet(pm.methodId);
                            setCapitalAddress(pm.accountAddress);
                          }}
                          className="px-2 py-1 rounded border border-slate-200 bg-slate-50 hover:bg-orange-50 text-[11px] font-medium text-slate-700"
                        >
                          {pm.label} ({pm.methodName})
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Payout Channel</label>
                  <select
                    value={activeCapitalNetworkId}
                    onChange={(e) => setCapitalNet(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
                  >
                    {enabledWithdrawMethods.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Destination Wallet / Account Address
                  </label>
                  <input
                    type="text"
                    required
                    value={capitalAddress}
                    onChange={(e) => setCapitalAddress(e.target.value)}
                    placeholder="Enter payout address / account number"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono text-xs"
                  />
                </div>
                {isCapitalLocked && targetMetrics && (
                  <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
                    <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>
                      Capital withdrawal unlocks 1 month (30 days) after purchase.{' '}
                      <strong>{targetMetrics.daysRemainingForCapital}d remaining</strong> (unlocks {targetMetrics.capitalUnlockDateLabel}).
                    </span>
                  </div>
                )}
                {platformConfig.withdrawalsPaused && (
                  <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>Withdrawals are temporarily paused by administration.</span>
                  </div>
                )}
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCapitalTargetInv(null);
                      setCapitalTargetBooster(null);
                    }}
                    className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busyAction || Boolean(platformConfig.withdrawalsPaused) || isCapitalLocked}
                    className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {isCapitalLocked && targetMetrics
                      ? `Unlocks in ${targetMetrics.daysRemainingForCapital}d`
                      : 'Submit Capital Withdraw Request'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* Capital Request Breakdown Modal */}
      <CapitalRequestModal
        withdrawal={selectedBreakdown}
        onClose={() => setSelectedBreakdown(null)}
      />

      {/* Wallet Overview Deposit Funds Modal (QR Code, Wallet Address & USDT/SOL Network Selection) */}
      <DepositFundsModal
        open={showDepositModal}
        onClose={() => setShowDepositModal(false)}
        paymentMethods={platformConfig.paymentMethods}
        depositWallets={platformConfig.depositWallets}
        currentDepositBalance={userProfile.usdBalance}
        initialNetwork={activeDepositNetworkId}
        depositsPaused={Boolean(platformConfig.depositsPaused)}
        autoDepositEnabled={platformConfig.web3PaymentConfig?.autoDepositEnabled !== false}
        onOpenWeb3AutoDeposit={() => {
          setDepositMode('web3');
          selectNav('deposit');
        }}
        onSubmitDeposit={submitCryptoDeposit}
        onNotify={notify}
      />

      {/* Floating Live Support & Complaint Tickets Launcher (available on all dashboard views) */}
      {activeNav !== 'support-desk' && (
        <ClientSupportDesk
          mode="floating"
          onNotify={notify}
          onOpenTrackTicket={openTrackTicket}
        />
      )}
    </div>
  );
};
