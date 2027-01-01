import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  Award,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Gift,
  Home,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Search,
  Share2,
  ShieldCheck,
  TrendingUp,
  Unlock,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { ThemeSwitcher, useTheme } from '../context/ThemeContext';
import { Investment } from '../types/platform';
import {
  computeInvestmentMetrics,
  formatTimestamp,
  isMentorVolumeUnlockedForProfile,
  isWeekendDate,
  resolveMinClaimDays,
} from '../utils/investmentMath';
import {
  buildReferralLink,
  getEffectiveReferralCode,
  getScopedCommissionsForUser,
  getScopedDownlineForUser,
} from '../utils/referralCode';
import { AlphatradexLogo3D } from './AlphatradexLogo3D';
import { PayoutManagement } from './PayoutManagement';
import { ReferralAnalytics } from './ReferralAnalytics';

type MentorSection =
  | 'overview'
  | 'gifted-vaults'
  | 'team-volume'
  | 'commissions'
  | 'payouts';

interface MentorDashboardProps {
  onSwitchToClientVault: () => void;
  onOpenHomePage?: () => void;
}

export const MentorDashboard: React.FC<MentorDashboardProps> = ({
  onSwitchToClientVault,
  onOpenHomePage,
}) => {
  const {
    userProfile,
    platformConfig,
    investments,
    boosterNodes,
    downlineReferrals,
    mlmCommissions,
    withdrawals,
    referralLinkClicks,
    claimInvestmentProfit,
    signOutUser,
  } = usePlatform();
  const { isWhiteGlass } = useTheme();

  const [activeTab, setActiveTab] = useState<MentorSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Team & Volume filters
  const [teamLevelFilter, setTeamLevelFilter] = useState<'all' | 1 | 2 | 3>('all');
  const [teamFundedFilter, setTeamFundedFilter] = useState<'all' | 'funded' | 'unfunded'>('all');
  const [teamSearch, setTeamSearch] = useState('');

  // Commissions filters
  const [commFilter, setCommFilter] = useState<'all' | 'mentor' | 'referral'>('all');
  const [commSearch, setCommSearch] = useState('');

  const isWeekend = isWeekendDate(new Date());
  const mentorCfg = platformConfig.mentorConfig;
  const userHandle = getEffectiveReferralCode(userProfile);
  const referralLink = buildReferralLink(userHandle);
  const mentorDownline = useMemo(
    () => getScopedDownlineForUser(downlineReferrals, userProfile?.uid),
    [downlineReferrals, userProfile?.uid]
  );
  const mentorCommissions = useMemo(
    () => getScopedCommissionsForUser(mlmCommissions, userProfile?.uid),
    [mlmCommissions, userProfile?.uid]
  );

  const notify = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 6500);
  };

  const copyValue = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? '' : prev));
      }, 2000);
    } catch {
      notify('err', 'Clipboard access is unavailable in this browser.');
    }
  };

  // Gifted investments & live profit calculations
  const hasPurchasedPackage = useMemo(
    () => investments.some((inv) => !inv.isMentorGifted) || boosterNodes.length > 0,
    [investments, boosterNodes]
  );

  const giftedVaultRows = useMemo(() => {
    return investments
      .filter((inv) => inv.isMentorGifted)
      .map((inv) => ({
        inv,
        metrics: computeInvestmentMetrics(
          inv,
          platformConfig.globalPaused,
          Date.now(),
          resolveMinClaimDays({
            packageId: inv.packageId,
            minClaimDays: inv.minClaimDays,
            packages: platformConfig.packages,
          })
        ),
      }));
  }, [investments, platformConfig.globalPaused, platformConfig.packages]);

  const metricsSummary = useMemo(() => {
    const volStatus = isMentorVolumeUnlockedForProfile(
      userProfile,
      mentorCfg?.volumeMultiplier || 4
    );
    const mentorGifted = volStatus.giftedCapital;
    const mentorRequired = volStatus.requiredVolume;
    const mentorBrought = volStatus.broughtVolume;
    const mentorRemaining = volStatus.remainingVolume;
    const volumeProgressPct = volStatus.progressPct;
    const isVolumeUnlocked = volStatus.unlocked;
    const giftedProfitUnlocked = isVolumeUnlocked && hasPurchasedPackage;

    const totalClaimableNow = giftedProfitUnlocked
      ? giftedVaultRows.reduce(
          (sum, row) => sum + Number(row.metrics.claimableNowProfit || 0),
          0
        )
      : 0;
    const totalClaimedGiftedProfit = giftedVaultRows.reduce(
      (sum, row) => sum + Number(row.inv.claimedProfit || 0),
      0
    );
    const totalAccruedGiftedProfit = giftedProfitUnlocked
      ? giftedVaultRows.reduce(
          (sum, row) => sum + Number(row.metrics.totalProfitGenerated || 0),
          0
        )
      : 0;
    const dailyWeekdayYieldUsd = giftedProfitUnlocked
      ? giftedVaultRows
          .filter((row) => row.inv.status === 'active')
          .reduce((sum, row) => sum + Number(row.metrics.dailyDollarTarget || 0), 0)
      : 0;

    let mentorOverrideEarned = 0;
    let level1Earned = 0;
    let level2Earned = 0;
    let level3Earned = 0;
    let totalCommissionEarned = 0;

    for (const c of mentorCommissions) {
      const amt = Number(c.commissionUsd || 0);
      totalCommissionEarned += amt;
      if (c.commissionType === 'mentor') {
        mentorOverrideEarned += amt;
      } else if (c.level === 1) {
        level1Earned += amt;
      } else if (c.level === 2) {
        level2Earned += amt;
      } else if (c.level === 3) {
        level3Earned += amt;
      }
    }

    const l1Refs = mentorDownline.filter((r) => r.level === 1);
    const l2Refs = mentorDownline.filter((r) => r.level === 2);
    const l3Refs = mentorDownline.filter((r) => r.level === 3);
    const fundedRefs = mentorDownline.filter((r) => Number(r.totalInvestedUsd || 0) > 0);
    const unfundedRefs = mentorDownline.filter((r) => Number(r.totalInvestedUsd || 0) <= 0);
    const totalTeamVolume = mentorDownline.reduce(
      (sum, r) => sum + Number(r.totalInvestedUsd || 0),
      0
    );
    const directL1Volume = l1Refs.reduce((sum, r) => sum + Number(r.totalInvestedUsd || 0), 0);
    const clicks = Math.max(0, Number(referralLinkClicks || 0));
    const conversionPct =
      clicks > 0
        ? Math.min(100, (mentorDownline.length / clicks) * 100)
        : mentorDownline.length > 0
        ? 100
        : 0;

    const pendingPayoutsUsd = withdrawals
      .filter((w) => w.status === 'pending')
      .reduce((sum, w) => sum + Number(w.amountUsd || 0), 0);
    const processedPayoutsUsd = withdrawals
      .filter((w) => w.status === 'approved' || w.status === 'completed')
      .reduce((sum, w) => sum + Number(w.amountUsd || 0), 0);

    return {
      mentorGifted,
      mentorRequired,
      mentorBrought,
      mentorRemaining,
      volumeProgressPct,
      isVolumeUnlocked,
      totalClaimableNow,
      totalClaimedGiftedProfit,
      totalAccruedGiftedProfit,
      dailyWeekdayYieldUsd,
      mentorOverrideEarned,
      level1Earned,
      level2Earned,
      level3Earned,
      totalCommissionEarned,
      l1Count: l1Refs.length,
      l2Count: l2Refs.length,
      l3Count: l3Refs.length,
      fundedCount: fundedRefs.length,
      unfundedCount: unfundedRefs.length,
      totalTeamVolume,
      directL1Volume,
      clicks,
      conversionPct,
      pendingPayoutsUsd,
      processedPayoutsUsd,
    };
  }, [userProfile, giftedVaultRows, mentorCommissions, mentorDownline, referralLinkClicks, withdrawals, hasPurchasedPackage]);

  const filteredDownline = useMemo(() => {
    const q = teamSearch.trim().toLowerCase();
    return mentorDownline.filter((r) => {
      if (teamLevelFilter !== 'all' && r.level !== teamLevelFilter) return false;
      const isFunded = Number(r.totalInvestedUsd || 0) > 0;
      if (teamFundedFilter === 'funded' && !isFunded) return false;
      if (teamFundedFilter === 'unfunded' && isFunded) return false;
      if (!q) return true;
      return (
        r.refereeName.toLowerCase().includes(q) ||
        r.refereeHandle.toLowerCase().includes(q)
      );
    });
  }, [mentorDownline, teamLevelFilter, teamFundedFilter, teamSearch]);

  const filteredCommissions = useMemo(() => {
    const q = commSearch.trim().toLowerCase();
    return mentorCommissions.filter((c) => {
      if (commFilter === 'mentor' && c.commissionType !== 'mentor') return false;
      if (commFilter === 'referral' && c.commissionType === 'mentor') return false;
      if (!q) return true;
      return (
        c.fromName.toLowerCase().includes(q) ||
        (c.commissionType === 'mentor' ? 'mentor override' : `level ${c.level}`).includes(q)
      );
    });
  }, [mentorCommissions, commFilter, commSearch]);

  const navItems: {
    id: MentorSection;
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'overview', label: 'Mentor Overview', Icon: LayoutDashboard },
    { id: 'gifted-vaults', label: 'Gifted Vaults & Yield', Icon: Gift },
    { id: 'team-volume', label: 'Team & Volume Tracker', Icon: Users },
    { id: 'commissions', label: 'Override Commissions', Icon: Award },
    { id: 'payouts', label: 'Payout Management', Icon: Wallet },
  ];

  // Strict security gate: never render Mentor Dashboard unless user is an Admin-gifted Mentor
  if (!userProfile || !userProfile.isMentor) {
    return null;
  }

  const activeTitle = navItems.find((i) => i.id === activeTab)?.label || 'Mentor Overview';

  const handleClaimGiftedProfit = async (inv: Investment) => {
    setBusyId(inv.id);
    try {
      const credited = await claimInvestmentProfit(inv);
      notify(
        'ok',
        `Claimed $${credited.toFixed(2)} weekday yield from your Mentor Gifted Vault into Income Wallet.`
      );
    } catch (err) {
      notify('err', (err as Error).message || 'Could not claim profit.');
    } finally {
      setBusyId(null);
    }
  };

  const selectSection = (sec: MentorSection) => {
    setActiveTab(sec);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div
      className={`relative z-10 min-h-screen flex ${
        isWhiteGlass
          ? 'bg-transparent text-slate-900'
          : 'bg-[#060A13]/92 text-slate-100'
      }`}
    >
      {/* LEFT MENTOR SIDEBAR (264px Desktop + Mobile Drawer) */}
      <aside
        aria-label="Mentor Partner Navigation"
        className={`fixed inset-y-0 left-0 z-40 w-64 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          isWhiteGlass
            ? 'wg-glass-bar border-r border-slate-300/70 shadow-[8px_0_32px_rgba(100,116,139,0.12)]'
            : 'bg-[#070C18]/98 backdrop-blur-xl border-r border-amber-500/20'
        } ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'}`}
      >
        {/* Sidebar Header */}
        <div
          className={`h-16 px-4 flex items-center justify-between border-b shrink-0 ${
            isWhiteGlass ? 'border-slate-300/65' : 'border-slate-800/90'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`rounded-xl p-1 ${
                isWhiteGlass ? 'wg-icon-well' : ''
              }`}
            >
              <AlphatradexLogo3D
                variant="mark"
                size="sm"
                companyName={platformConfig.companyName}
              />
            </div>
            <div className="min-w-0">
              <div
                className={`font-display font-bold text-sm truncate ${
                  isWhiteGlass ? 'text-slate-900' : 'text-white'
                }`}
              >
                Mentor Portal
              </div>
              <div
                className={`text-[11px] font-mono truncate ${
                  isWhiteGlass ? 'text-amber-700 font-semibold' : 'text-amber-400/90'
                }`}
              >
                {userProfile.handle}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close mentor sidebar"
            className={`lg:hidden p-1.5 rounded-lg transition-colors ${
              isWhiteGlass
                ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mentor Account Status Summary (Sculpted Recessed Well) */}
        <div className="px-3.5 pt-3.5 pb-2">
          <div
            className={`rounded-2xl px-3.5 py-3 space-y-2 ${
              isWhiteGlass
                ? 'wg-neu-inset'
                : 'border border-slate-800/80 bg-slate-900/40'
            }`}
          >
            <div className="flex items-center justify-between text-xs">
              <span className={isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}>
                Partner Tier
              </span>
              <span
                className={`font-semibold ${
                  isWhiteGlass ? 'text-amber-800' : 'text-amber-300'
                }`}
              >
                Gifted Mentor
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className={isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}>
                Override Rate
              </span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'
                }`}
              >
                +{mentorCfg?.enabled ? mentorCfg.mentorCommissionPercent : 0}% L1
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className={isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}>
                Payout Gate
              </span>
              <span
                className={`font-semibold tabular-nums ${
                  metricsSummary.isVolumeUnlocked
                    ? isWhiteGlass
                      ? 'text-emerald-700'
                      : 'text-emerald-400'
                    : isWhiteGlass
                    ? 'text-amber-800'
                    : 'text-amber-300'
                }`}
              >
                {metricsSummary.isVolumeUnlocked
                  ? 'Unlocked'
                  : `${metricsSummary.volumeProgressPct.toFixed(0)}% Volume`}
              </span>
            </div>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto px-3.5 py-3 space-y-1.5">
          {navItems.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => selectSection(id)}
                className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all text-left whitespace-nowrap ${
                  isWhiteGlass
                    ? active
                      ? 'wg-neu-card text-slate-900 border-amber-400/70'
                      : 'text-slate-600 border border-transparent hover:text-slate-900 hover:bg-white/60'
                    : active
                    ? 'bg-amber-500/15 text-amber-200 border border-amber-500/35'
                    : 'text-slate-300 border border-transparent hover:bg-slate-800/60 hover:text-white'
                }`}
              >
                <span
                  className={`inline-flex items-center justify-center w-6 h-6 rounded-lg shrink-0 ${
                    isWhiteGlass
                      ? active
                        ? 'bg-gradient-to-br from-amber-300 via-amber-400 to-amber-500 text-slate-950 shadow-sm'
                        : 'text-slate-500'
                      : ''
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isWhiteGlass
                        ? active
                          ? 'text-slate-950'
                          : 'text-slate-500'
                        : active
                        ? 'text-amber-400'
                        : 'text-slate-500'
                    }`}
                  />
                </span>
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Bottom Workspace Switcher & Sign Out */}
        <div
          className={`p-3.5 border-t space-y-2 shrink-0 ${
            isWhiteGlass ? 'border-slate-300/65' : 'border-slate-800/90'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onSwitchToClientVault();
            }}
            className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all ${
              isWhiteGlass
                ? 'wg-neu-button text-slate-800 hover:text-amber-800'
                : 'text-slate-200 hover:text-white bg-slate-900/80 hover:bg-slate-800 border border-slate-800'
            }`}
          >
            <ArrowLeft
              className={`w-4 h-4 shrink-0 ${
                isWhiteGlass ? 'text-amber-700' : 'text-amber-400'
              }`}
            />
            <span className="truncate">Back to Client Vault</span>
          </button>
          {onOpenHomePage && (
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenHomePage();
              }}
              className={`w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs font-medium transition-colors ${
                isWhiteGlass
                  ? 'text-slate-600 hover:text-slate-900 hover:bg-white/65'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <Home
                className={`w-4 h-4 shrink-0 ${
                  isWhiteGlass ? 'text-slate-500' : 'text-slate-500'
                }`}
              />
              <span className="truncate">Home Page</span>
            </button>
          )}
          <button
            type="button"
            onClick={signOutUser}
            className={`w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs font-medium transition-colors ${
              isWhiteGlass
                ? 'text-slate-600 hover:text-red-700 hover:bg-red-50/80'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
            }`}
          >
            <LogOut className="w-4 h-4 shrink-0 text-slate-500" />
            <span className="truncate">Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Backdrop */}
      {mobileMenuOpen && (
        <div
          className={`fixed inset-0 z-30 lg:hidden ${
            isWhiteGlass ? 'bg-slate-900/35 backdrop-blur-sm' : 'bg-black/70'
          }`}
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* MAIN CONTENT VIEWPORT */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Utility Bar (Breadcrumb left, compact theme switcher + 2 clean actions right) */}
        <header
          className={`sticky top-0 z-20 h-16 px-4 sm:px-6 flex items-center justify-between gap-4 border-b ${
            isWhiteGlass
              ? 'wg-glass-bar border-slate-300/65'
              : 'bg-[#080D1A]/95 backdrop-blur-xl border-slate-800/90'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open mentor menu"
              className={`lg:hidden p-2 rounded-xl transition-colors ${
                isWhiteGlass
                  ? 'wg-neu-button text-slate-700 hover:text-slate-900'
                  : 'border border-slate-700 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-xs sm:text-sm min-w-0">
              <span
                className={`font-semibold hidden sm:inline whitespace-nowrap ${
                  isWhiteGlass ? 'text-amber-700' : 'text-amber-400/90'
                }`}
              >
                Mentor Portal
              </span>
              <span
                className={`hidden sm:inline ${
                  isWhiteGlass ? 'text-slate-400' : 'text-slate-600'
                }`}
              >
                /
              </span>
              <h1
                className={`font-display font-bold truncate ${
                  isWhiteGlass ? 'text-slate-900' : 'text-white'
                }`}
              >
                {activeTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <ThemeSwitcher variant="compact" />
            <button
              type="button"
              onClick={onSwitchToClientVault}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                isWhiteGlass
                  ? 'wg-neu-button text-slate-800 hover:text-slate-950'
                  : 'border border-slate-700 bg-slate-900 text-slate-200 hover:border-slate-500 hover:text-white'
              }`}
            >
              <ArrowLeft
                className={`w-3.5 h-3.5 ${
                  isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                }`}
              />
              <span className="hidden sm:inline">Client Vault</span>
            </button>
            <button
              type="button"
              onClick={() => selectSection('payouts')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                isWhiteGlass
                  ? 'wg-gold-button text-slate-950'
                  : 'bg-amber-600 hover:bg-amber-500 text-white'
              }`}
            >
              <span>Request Payout</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </header>

        {/* Scrollable Workspace Body */}
        <main className="flex-1 w-full max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
          {/* Feedback Notification Banner */}
          {feedback && (
            <div
              role="status"
              className={`p-4 rounded-2xl border text-xs flex items-center justify-between gap-3 shadow-sm ${
                feedback.type === 'ok'
                  ? isWhiteGlass
                    ? 'bg-emerald-50/95 border-emerald-300 text-emerald-900'
                    : 'bg-emerald-950/70 border-emerald-700/70 text-emerald-200'
                  : isWhiteGlass
                  ? 'bg-red-50/95 border-red-300 text-red-900'
                  : 'bg-red-950/70 border-red-700/70 text-red-200'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0 font-medium">
                {feedback.type === 'ok' ? (
                  <CheckCircle2
                    className={`w-4 h-4 shrink-0 ${
                      isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'
                    }`}
                  />
                ) : (
                  <AlertTriangle
                    className={`w-4 h-4 shrink-0 ${
                      isWhiteGlass ? 'text-red-700' : 'text-red-400'
                    }`}
                  />
                )}
                <span>{feedback.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                aria-label="Dismiss message"
                className={`shrink-0 ${
                  isWhiteGlass
                    ? 'text-slate-600 hover:text-slate-900'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* TAB 1: MENTOR OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Executive Welcome & Metadata Line */}
              <div
                className={`rounded-3xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                  isWhiteGlass
                    ? 'wg-glass-panel'
                    : 'pb-4 border-b border-slate-800/80 rounded-none p-0 sm:p-0'
                }`}
              >
                <div className="space-y-1.5">
                  <h2
                    className={`font-display font-extrabold text-xl sm:text-2xl tracking-tight ${
                      isWhiteGlass ? 'text-slate-900' : 'text-white'
                    }`}
                  >
                    Welcome back, {userProfile.fullName}
                  </h2>
                  <div
                    className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-xs ${
                      isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                    }`}
                  >
                    <span>Handle: {userProfile.handle}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Override: +{mentorCfg?.enabled ? mentorCfg.mentorCommissionPercent : 0}% on Direct L1
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Volume Rule: {mentorCfg?.volumeMultiplier || 4}× Gifted Capital
                    </span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        isWeekend
                          ? isWhiteGlass
                            ? 'text-amber-800 font-medium'
                            : 'text-amber-300'
                          : isWhiteGlass
                          ? 'text-emerald-700 font-medium'
                          : 'text-emerald-400'
                      }
                    >
                      {isWeekend ? 'Weekend Market Pause' : 'Weekday Trading Active'}
                    </span>
                  </div>
                </div>
                <div
                  className={`rounded-2xl px-4 py-3 shrink-0 flex items-center gap-3 ${
                    isWhiteGlass ? 'wg-neu-inset' : ''
                  }`}
                >
                  {isWhiteGlass && (
                    <div className="wg-icon-well w-10 h-10 rounded-xl flex items-center justify-center">
                      <Wallet className="w-5 h-5 text-emerald-700" />
                    </div>
                  )}
                  <div className="text-left sm:text-right">
                    <div
                      className={`text-[11px] font-medium ${
                        isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                      }`}
                    >
                      Income Wallet Balance
                    </div>
                    <div
                      className={`font-mono font-bold text-lg tabular-nums ${
                        isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'
                      }`}
                    >
                      ${userProfile.profitBalance.toFixed(2)}
                    </div>
                  </div>
                </div>
              </div>

              {/* 4-Column 3D Neumorphic KPI Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div
                  className={`rounded-2xl p-5 space-y-2 ${
                    isWhiteGlass ? 'wg-kpi-card' : 'bg-[#0B111E] border border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-xs font-medium ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
                      Gifted Mentor Capital
                    </span>
                    {isWhiteGlass && (
                      <span className="wg-icon-well w-8 h-8 rounded-xl flex items-center justify-center shrink-0">
                        <Gift className="w-4 h-4 text-amber-700" />
                      </span>
                    )}
                  </div>
                  <div
                    className={`font-mono font-bold text-2xl tabular-nums ${
                      isWhiteGlass ? 'text-slate-900' : 'text-white'
                    }`}
                  >
                    ${metricsSummary.mentorGifted.toFixed(2)}
                  </div>
                  <div className={`text-xs tabular-nums ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
                    {giftedVaultRows.length} active vault(s) · ${metricsSummary.dailyWeekdayYieldUsd.toFixed(2)}/weekday
                  </div>
                </div>

                <div
                  className={`rounded-2xl p-5 space-y-2 ${
                    isWhiteGlass ? 'wg-kpi-card' : 'bg-[#0B111E] border border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-xs font-medium ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
                      Brought L1 Volume
                    </span>
                    {isWhiteGlass && (
                      <span className="wg-icon-well w-8 h-8 rounded-xl flex items-center justify-center shrink-0">
                        <TrendingUp className="w-4 h-4 text-amber-700" />
                      </span>
                    )}
                  </div>
                  <div
                    className={`font-mono font-bold text-2xl tabular-nums ${
                      isWhiteGlass ? 'text-amber-700' : 'text-amber-400'
                    }`}
                  >
                    ${metricsSummary.mentorBrought.toFixed(2)}
                  </div>
                  <div className={`text-xs tabular-nums ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
                    Target: ${metricsSummary.mentorRequired.toFixed(2)} ({metricsSummary.volumeProgressPct.toFixed(1)}%)
                  </div>
                </div>

                <div
                  className={`rounded-2xl p-5 space-y-2 ${
                    isWhiteGlass ? 'wg-kpi-card' : 'bg-[#0B111E] border border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-xs font-medium ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
                      Total Mentor &amp; Team Earnings
                    </span>
                    {isWhiteGlass && (
                      <span className="wg-icon-well w-8 h-8 rounded-xl flex items-center justify-center shrink-0">
                        <Award className="w-4 h-4 text-emerald-700" />
                      </span>
                    )}
                  </div>
                  <div
                    className={`font-mono font-bold text-2xl tabular-nums ${
                      isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'
                    }`}
                  >
                    ${(metricsSummary.totalCommissionEarned + metricsSummary.totalClaimedGiftedProfit).toFixed(2)}
                  </div>
                  <div className={`text-xs tabular-nums ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
                    Override: ${metricsSummary.mentorOverrideEarned.toFixed(2)} · Claimable: ${metricsSummary.totalClaimableNow.toFixed(2)}
                  </div>
                </div>

                <div
                  className={`rounded-2xl p-5 space-y-2 ${
                    isWhiteGlass ? 'wg-kpi-card' : 'bg-[#0B111E] border border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-xs font-medium ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
                      Referred Network
                    </span>
                    {isWhiteGlass && (
                      <span className="wg-icon-well w-8 h-8 rounded-xl flex items-center justify-center shrink-0">
                        <Users className="w-4 h-4 text-sky-700" />
                      </span>
                    )}
                  </div>
                  <div
                    className={`font-mono font-bold text-2xl tabular-nums ${
                      isWhiteGlass ? 'text-slate-900' : 'text-white'
                    }`}
                  >
                    {mentorDownline.length}
                  </div>
                  <div className={`text-xs tabular-nums ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
                    {metricsSummary.l1Count} Direct L1 · {metricsSummary.l2Count + metricsSummary.l3Count} L2–L3 · {metricsSummary.fundedCount} Funded
                  </div>
                </div>
              </div>

              {/* Volume Unlock Requirement & Shareable Referral Desk (2-Column Balanced Row) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                {/* Volume Unlock Progress */}
                <div
                  className={`lg:col-span-7 rounded-2xl p-6 flex flex-col justify-between space-y-5 ${
                    isWhiteGlass ? 'wg-neu-card' : 'bg-[#0B111E] border border-slate-800'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h3
                        className={`font-display font-bold text-base ${
                          isWhiteGlass ? 'text-slate-900' : 'text-white'
                        }`}
                      >
                        Withdrawal Volume Unlock Progress
                      </h3>
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                          metricsSummary.isVolumeUnlocked
                            ? isWhiteGlass
                              ? 'text-emerald-700'
                              : 'text-emerald-400'
                            : isWhiteGlass
                            ? 'text-amber-800'
                            : 'text-amber-300'
                        }`}
                      >
                        {metricsSummary.isVolumeUnlocked ? (
                          <>
                            <Unlock className="w-3.5 h-3.5" />
                            <span>Unlocked for Payouts</span>
                          </>
                        ) : (
                          <>
                            <Lock className="w-3.5 h-3.5" />
                            <span>Volume Target Active</span>
                          </>
                        )}
                      </span>
                    </div>
                    <p
                      className={`text-xs leading-relaxed ${
                        isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                      }`}
                    >
                      Your gifted trading vault earns weekday profits immediately. Profit withdrawals unlock once your Direct Level-1 referred investors activate at least{' '}
                      <span
                        className={`font-mono font-semibold ${
                          isWhiteGlass ? 'text-slate-900' : 'text-slate-200'
                        }`}
                      >
                        ${metricsSummary.mentorRequired.toFixed(2)}
                      </span>{' '}
                      in combined package volume ({mentorCfg?.volumeMultiplier || 4}× gifted capital).
                    </p>
                  </div>

                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                      <span className={isWhiteGlass ? 'text-slate-700' : 'text-slate-300'}>
                        Brought:{' '}
                        <strong className={isWhiteGlass ? 'text-slate-900' : 'text-white'}>
                          ${metricsSummary.mentorBrought.toFixed(2)}
                        </strong>
                      </span>
                      <span
                        className={`font-bold ${
                          isWhiteGlass ? 'text-amber-700' : 'text-amber-300'
                        }`}
                      >
                        {metricsSummary.volumeProgressPct.toFixed(1)}%
                      </span>
                    </div>
                    <div
                      className={`h-3.5 rounded-full overflow-hidden ${
                        isWhiteGlass ? 'wg-neu-inset p-0.5' : 'bg-slate-800/90'
                      }`}
                    >
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          metricsSummary.isVolumeUnlocked
                            ? 'bg-gradient-to-r from-emerald-500 to-emerald-600'
                            : 'bg-gradient-to-r from-amber-400 via-amber-500 to-amber-600'
                        }`}
                        style={{ width: `${metricsSummary.volumeProgressPct}%` }}
                      />
                    </div>
                    <div
                      className={`flex items-center justify-between text-[11px] font-mono tabular-nums ${
                        isWhiteGlass ? 'text-slate-600' : 'text-slate-500'
                      }`}
                    >
                      <span>$0</span>
                      <span>25%</span>
                      <span>50%</span>
                      <span>75%</span>
                      <span>${metricsSummary.mentorRequired.toFixed(0)}</span>
                    </div>
                  </div>

                  <div
                    className={`pt-4 border-t flex flex-wrap items-center justify-between gap-3 text-xs ${
                      isWhiteGlass ? 'border-slate-300/70' : 'border-slate-800'
                    }`}
                  >
                    <span className={isWhiteGlass ? 'text-slate-700' : 'text-slate-300'}>
                      {metricsSummary.isVolumeUnlocked
                        ? 'Volume requirement completed. You can submit Mentor payout requests anytime.'
                        : `Remaining L1 volume needed: $${metricsSummary.mentorRemaining.toFixed(2)}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => selectSection('team-volume')}
                      className={`font-semibold inline-flex items-center gap-1 whitespace-nowrap ${
                        isWhiteGlass
                          ? 'text-amber-800 hover:text-amber-950'
                          : 'text-amber-400 hover:text-amber-300'
                      }`}
                    >
                      <span>Inspect Team Volume</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Shareable Mentor Invite Controls */}
                <div
                  className={`lg:col-span-5 rounded-2xl p-6 flex flex-col justify-between space-y-5 ${
                    isWhiteGlass ? 'wg-neu-card' : 'bg-[#0B111E] border border-slate-800'
                  }`}
                >
                  <div className="space-y-1">
                    <h3
                      className={`font-display font-bold text-base ${
                        isWhiteGlass ? 'text-slate-900' : 'text-white'
                      }`}
                    >
                      Mentor Referral Credentials
                    </h3>
                    <p
                      className={`text-xs ${
                        isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                      }`}
                    >
                      Share your Mentor ID or link to onboard direct L1 clients and earn +{mentorCfg?.mentorCommissionPercent || 0}% Mentor Override plus L1–L3 commissions.
                    </p>
                  </div>

                  <div className="space-y-3">
                    <div className="space-y-1">
                      <div
                        className={`text-xs font-medium ${
                          isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                        }`}
                      >
                        Mentor Referral ID
                      </div>
                      <div
                        className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl ${
                          isWhiteGlass
                            ? 'wg-neu-inset'
                            : 'bg-slate-900 border border-slate-800'
                        }`}
                      >
                        <span
                          className={`font-mono font-bold text-sm truncate ${
                            isWhiteGlass ? 'text-amber-800' : 'text-amber-400'
                          }`}
                        >
                          {userHandle}
                        </span>
                        <button
                          type="button"
                          onClick={() => copyValue('mentor-id', userHandle)}
                          className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 ${
                            isWhiteGlass
                              ? 'text-slate-700 hover:text-slate-950'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          {copiedKey === 'mentor-id' ? (
                            <Check
                              className={`w-3.5 h-3.5 ${
                                isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'
                              }`}
                            />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>{copiedKey === 'mentor-id' ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div
                        className={`text-xs font-medium ${
                          isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                        }`}
                      >
                        Direct Registration Link
                      </div>
                      <div
                        className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl ${
                          isWhiteGlass
                            ? 'wg-neu-inset'
                            : 'bg-slate-900 border border-slate-800'
                        }`}
                      >
                        <span
                          className={`font-mono text-xs truncate ${
                            isWhiteGlass ? 'text-slate-800' : 'text-slate-200'
                          }`}
                        >
                          {referralLink}
                        </span>
                        <button
                          type="button"
                          onClick={() => copyValue('mentor-link', referralLink)}
                          className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 ${
                            isWhiteGlass
                              ? 'text-amber-800 hover:text-amber-950'
                              : 'text-amber-400 hover:text-amber-300'
                          }`}
                        >
                          {copiedKey === 'mentor-link' ? (
                            <Check
                              className={`w-3.5 h-3.5 ${
                                isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'
                              }`}
                            />
                          ) : (
                            <Share2 className="w-3.5 h-3.5" />
                          )}
                          <span>{copiedKey === 'mentor-link' ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  <div
                    className={`pt-3 border-t flex flex-wrap items-center justify-between gap-2 text-xs ${
                      isWhiteGlass ? 'border-slate-300/70' : 'border-slate-800'
                    }`}
                  >
                    <span
                      className={`font-mono tabular-nums ${
                        isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                      }`}
                    >
                      {metricsSummary.clicks.toLocaleString()} link click(s)
                    </span>
                    <div className="flex items-center gap-2">
                      <a
                        href={`https://wa.me/?text=${encodeURIComponent(
                          `Join ${platformConfig.companyName} with my Mentor ID (${userHandle}): ${referralLink}`
                        )}`}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold transition-colors shadow-sm"
                      >
                        WhatsApp
                      </a>
                      <a
                        href={`https://t.me/share/url?url=${encodeURIComponent(
                          referralLink
                        )}&text=${encodeURIComponent(
                          `Join ${platformConfig.companyName} (${userHandle})`
                        )}`}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-semibold transition-colors shadow-sm"
                      >
                        Telegram
                      </a>
                    </div>
                  </div>
                </div>
              </div>

              {/* Referral Distribution & Trading Volume Bar Chart */}
              <ReferralAnalytics
                downlineReferrals={mentorDownline}
                mlmCommissions={mentorCommissions}
                mentorBroughtVolume={metricsSummary.mentorBrought}
                mentorRequiredVolume={metricsSummary.mentorRequired}
              />

              {/* Quick Gifted Vaults & Recent Commissions Split */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Active Gifted Vaults Preview */}
                <div
                  className={`rounded-2xl p-6 space-y-4 ${
                    isWhiteGlass ? 'wg-neu-card' : 'bg-[#0B111E] border border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3
                      className={`font-display font-bold text-base ${
                        isWhiteGlass ? 'text-slate-900' : 'text-white'
                      }`}
                    >
                      Gifted Mentor Vaults ({giftedVaultRows.length})
                    </h3>
                    <button
                      type="button"
                      onClick={() => selectSection('gifted-vaults')}
                      className={`text-xs font-semibold ${
                        isWhiteGlass
                          ? 'text-amber-800 hover:text-amber-950'
                          : 'text-amber-400 hover:text-amber-300'
                      }`}
                    >
                      Manage Vaults
                    </button>
                  </div>

                  {giftedVaultRows.length === 0 ? (
                    <p
                      className={`text-xs py-6 text-center ${
                        isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                      }`}
                    >
                      No gifted mentor vault packages found on your account yet.
                    </p>
                  ) : (
                    <div
                      className={`divide-y ${
                        isWhiteGlass ? 'divide-slate-300/65' : 'divide-slate-800/80'
                      }`}
                    >
                      {giftedVaultRows.slice(0, 4).map(({ inv, metrics }) => {
                        const volumeLocked = !metricsSummary.isVolumeUnlocked;
                        const unlockedForYield = !volumeLocked && hasPurchasedPackage;
                        const claimLockedByDays = unlockedForYield && !metrics.isProfitClaimDateEligible;
                        const canClaim =
                          unlockedForYield &&
                          !platformConfig.globalPaused &&
                          !isWeekend &&
                          metrics.isProfitClaimDateEligible &&
                          metrics.claimableNowProfit > 0.005;
                        return (
                          <div
                            key={inv.id}
                            className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-xs"
                          >
                            <div className="min-w-0">
                              <div
                                className={`font-semibold truncate ${
                                  isWhiteGlass ? 'text-slate-900' : 'text-white'
                                }`}
                              >
                                #{inv.packageNumber} · {inv.packageName}
                              </div>
                              <div
                                className={`font-mono tabular-nums mt-0.5 ${
                                  isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                                }`}
                              >
                                ${inv.capital.toFixed(2)} (Non-withdrawable gift) · {inv.dailyPercent}%/day ·{' '}
                                {volumeLocked
                                  ? `4× Vol: $${metricsSummary.mentorBrought.toFixed(0)}/$${metricsSummary.mentorRequired.toFixed(0)}`
                                  : `Day ${metrics.completedProfitDays}/${inv.totalProfitDays} · Weekly Friday Claim`}
                              </div>
                            </div>
                            <div className="flex items-center gap-3 shrink-0">
                              <div className="text-right font-mono tabular-nums">
                                <div
                                  className={
                                    !unlockedForYield
                                      ? isWhiteGlass
                                        ? 'text-slate-600 font-semibold'
                                        : 'text-slate-400 font-semibold'
                                      : claimLockedByDays
                                      ? isWhiteGlass
                                        ? 'text-amber-800 font-semibold'
                                        : 'text-amber-300 font-semibold'
                                      : isWhiteGlass
                                      ? 'text-emerald-700 font-semibold'
                                      : 'text-emerald-400 font-semibold'
                                  }
                                >
                                  +${(unlockedForYield ? metrics.claimableNowProfit : 0).toFixed(2)}
                                </div>
                                <div
                                  className={`text-[11px] ${
                                    isWhiteGlass ? 'text-slate-500' : 'text-slate-500'
                                  }`}
                                >
                                  {volumeLocked
                                    ? '4× Vol Needed'
                                    : !hasPurchasedPackage
                                    ? 'Buy Pkg First'
                                    : claimLockedByDays
                                    ? `Friday (${metrics.daysRemainingForProfitClaim}d)`
                                    : 'Claimable'}
                                </div>
                              </div>
                              {volumeLocked ? (
                                <button
                                  type="button"
                                  onClick={() => selectSection('team-volume')}
                                  className={`px-3 py-1.5 rounded-xl font-semibold transition-all whitespace-nowrap ${
                                    isWhiteGlass
                                      ? 'wg-neu-button text-amber-900 border-amber-400/60'
                                      : 'bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/45 text-amber-300'
                                  }`}
                                >
                                  Bring Volume
                                </button>
                              ) : !hasPurchasedPackage ? (
                                <button
                                  type="button"
                                  onClick={onSwitchToClientVault}
                                  className={`px-3 py-1.5 rounded-xl font-semibold transition-all whitespace-nowrap ${
                                    isWhiteGlass
                                      ? 'wg-neu-button text-amber-900 border-amber-400/60'
                                      : 'bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/45 text-amber-300'
                                  }`}
                                >
                                  Buy Package
                                </button>
                              ) : claimLockedByDays ? (
                                <span
                                  title={`Weekly profit claims are open on Fridays only (UTC). Next claim window: ${metrics.profitClaimUnlockDateLabel}.`}
                                  className={`px-2.5 py-1.5 rounded-xl font-mono text-[11px] font-semibold whitespace-nowrap border ${
                                    isWhiteGlass
                                      ? 'bg-amber-100/90 border-amber-300 text-amber-900'
                                      : 'border-amber-500/35 bg-amber-500/10 text-amber-300'
                                  }`}
                                >
                                  Friday ({metrics.daysRemainingForProfitClaim}d)
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  disabled={!canClaim || busyId === inv.id}
                                  onClick={() => handleClaimGiftedProfit(inv)}
                                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 disabled:cursor-not-allowed text-white font-semibold transition-colors whitespace-nowrap shadow-sm"
                                >
                                  {busyId === inv.id ? 'Claiming...' : 'Claim'}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Recent Commissions Preview */}
                <div
                  className={`rounded-2xl p-6 space-y-4 ${
                    isWhiteGlass ? 'wg-neu-card' : 'bg-[#0B111E] border border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3
                      className={`font-display font-bold text-base ${
                        isWhiteGlass ? 'text-slate-900' : 'text-white'
                      }`}
                    >
                      Recent Commission Credits
                    </h3>
                    <button
                      type="button"
                      onClick={() => selectSection('commissions')}
                      className={`text-xs font-semibold ${
                        isWhiteGlass
                          ? 'text-amber-800 hover:text-amber-950'
                          : 'text-amber-400 hover:text-amber-300'
                      }`}
                    >
                      View Full Ledger
                    </button>
                  </div>

                  {mentorCommissions.length === 0 ? (
                    <p
                      className={`text-xs py-6 text-center ${
                        isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                      }`}
                    >
                      No commissions credited yet. Share your Mentor Referral Link to earn overrides when clients activate packages.
                    </p>
                  ) : (
                    <div
                      className={`divide-y ${
                        isWhiteGlass ? 'divide-slate-300/65' : 'divide-slate-800/80'
                      }`}
                    >
                      {mentorCommissions.slice(0, 5).map((c) => (
                        <div
                          key={c.id}
                          className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <div
                              className={`font-semibold truncate ${
                                isWhiteGlass ? 'text-slate-900' : 'text-white'
                              }`}
                            >
                              {c.commissionType === 'mentor'
                                ? `Mentor Override (${c.ratePercent}%)`
                                : `Level ${c.level} Referral (${c.ratePercent}%)`}{' '}
                              · {c.fromName}
                            </div>
                            <div
                              className={`font-mono tabular-nums mt-0.5 ${
                                isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                              }`}
                            >
                              Volume ${c.investmentAmount.toFixed(2)} · {formatTimestamp(c.createdAt)}
                            </div>
                          </div>
                          <div
                            className={`font-mono font-bold tabular-nums shrink-0 ${
                              isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'
                            }`}
                          >
                            +${c.commissionUsd.toFixed(2)}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: GIFTED VAULTS & YIELD */}
          {activeTab === 'gifted-vaults' && (
            <div className="space-y-6">
              <div
                className={`rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  isWhiteGlass
                    ? 'wg-glass-panel'
                    : 'pb-4 border-b border-slate-800/80 rounded-none p-0 sm:p-0'
                }`}
              >
                <div>
                  <h2
                    className={`font-display font-bold text-xl ${
                      isWhiteGlass ? 'text-slate-900' : 'text-white'
                    }`}
                  >
                    Gifted Mentor Vaults &amp; Daily Yield
                  </h2>
                  <p
                    className={`text-xs mt-1 ${
                      isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                    }`}
                  >
                    Track weekday algorithmic returns accrued on your Admin-gifted Mentor trading capital and claim profit to your Income Wallet.
                  </p>
                </div>
                <div
                  className={`rounded-2xl px-4 py-2.5 text-xs font-mono tabular-nums shrink-0 ${
                    isWhiteGlass ? 'wg-neu-inset text-slate-600' : 'text-slate-400'
                  }`}
                >
                  Claimable Across All Vaults:{' '}
                  <strong
                    className={`text-sm ${
                      isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'
                    }`}
                  >
                    ${metricsSummary.totalClaimableNow.toFixed(2)}
                  </strong>
                </div>
              </div>

              {/* Yield Summary Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div
                  className={`rounded-2xl p-4 space-y-1 ${
                    isWhiteGlass ? 'wg-kpi-card' : 'bg-[#0B111E] border border-slate-800'
                  }`}
                >
                  <div className={`text-xs ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
                    Total Gifted Principal
                  </div>
                  <div
                    className={`font-mono font-bold text-xl tabular-nums ${
                      isWhiteGlass ? 'text-slate-900' : 'text-white'
                    }`}
                  >
                    ${metricsSummary.mentorGifted.toFixed(2)}
                  </div>
                </div>
                <div
                  className={`rounded-2xl p-4 space-y-1 ${
                    isWhiteGlass ? 'wg-kpi-card' : 'bg-[#0B111E] border border-slate-800'
                  }`}
                >
                  <div className={`text-xs ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
                    Weekday Yield Rate
                  </div>
                  <div
                    className={`font-mono font-bold text-xl tabular-nums ${
                      isWhiteGlass ? 'text-amber-700' : 'text-amber-400'
                    }`}
                  >
                    ${metricsSummary.dailyWeekdayYieldUsd.toFixed(2)}/day
                  </div>
                </div>
                <div
                  className={`rounded-2xl p-4 space-y-1 ${
                    isWhiteGlass ? 'wg-kpi-card' : 'bg-[#0B111E] border border-slate-800'
                  }`}
                >
                  <div className={`text-xs ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
                    Total Accrued Yield
                  </div>
                  <div
                    className={`font-mono font-bold text-xl tabular-nums ${
                      isWhiteGlass ? 'text-slate-900' : 'text-white'
                    }`}
                  >
                    ${metricsSummary.totalAccruedGiftedProfit.toFixed(2)}
                  </div>
                </div>
                <div
                  className={`rounded-2xl p-4 space-y-1 ${
                    isWhiteGlass ? 'wg-kpi-card' : 'bg-[#0B111E] border border-slate-800'
                  }`}
                >
                  <div className={`text-xs ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
                    Claimed to Income Wallet
                  </div>
                  <div
                    className={`font-mono font-bold text-xl tabular-nums ${
                      isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'
                    }`}
                  >
                    ${metricsSummary.totalClaimedGiftedProfit.toFixed(2)}
                  </div>
                </div>
              </div>

              {!metricsSummary.isVolumeUnlocked && (
                <div
                  className={`p-4 rounded-2xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    isWhiteGlass
                      ? 'bg-amber-50/95 border-amber-300 text-amber-950 shadow-sm'
                      : 'border-amber-600/60 bg-amber-950/40 text-amber-100'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <Lock
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        isWhiteGlass ? 'text-amber-700' : 'text-amber-400'
                      }`}
                    />
                    <span>
                      <strong>4× Volume Unlock Required:</strong> Gifted capital is non-withdrawable. Daily yield unlocks once your referred investment volume reaches{' '}
                      <strong className={`font-mono ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>
                        ${metricsSummary.mentorRequired.toFixed(2)}
                      </strong>{' '}
                      (current:{' '}
                      <strong className={`font-mono ${isWhiteGlass ? 'text-amber-800' : 'text-amber-300'}`}>
                        ${metricsSummary.mentorBrought.toFixed(2)}
                      </strong>{' '}
                      — remaining{' '}
                      <strong className={`font-mono ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>
                        ${metricsSummary.mentorRemaining.toFixed(2)}
                      </strong>
                      ). Only daily earned profit/commission can be claimed and withdrawn (minimum $50.00).
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => selectSection('team-volume')}
                    className={`px-3.5 py-2 rounded-xl font-semibold whitespace-nowrap shrink-0 transition-all ${
                      isWhiteGlass
                        ? 'wg-gold-button text-slate-950'
                        : 'bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/45 text-amber-200'
                    }`}
                  >
                    Team &amp; Volume Tracker
                  </button>
                </div>
              )}

              {(platformConfig.globalPaused || isWeekend) && (
                <div
                  className={`p-4 rounded-2xl border text-xs flex items-center gap-2.5 ${
                    isWhiteGlass
                      ? 'bg-amber-50/90 border-amber-300 text-amber-900'
                      : 'border-amber-700/60 bg-amber-950/40 text-amber-200'
                  }`}
                >
                  <Clock
                    className={`w-4 h-4 shrink-0 ${
                      isWhiteGlass ? 'text-amber-700' : 'text-amber-400'
                    }`}
                  />
                  <span>
                    {platformConfig.globalPaused
                      ? 'Profit claiming is temporarily paused while global trading maintenance is active.'
                      : 'Market weekend schedule (Saturday/Sunday): weekday profit claiming resumes Monday.'}
                  </span>
                </div>
              )}

              {/* High-Density Gifted Vault Table */}
              <div
                className={`rounded-2xl overflow-hidden ${
                  isWhiteGlass ? 'wg-neu-card' : 'bg-[#0B111E] border border-slate-800'
                }`}
              >
                {giftedVaultRows.length === 0 ? (
                  <div className="p-10 text-center space-y-2">
                    <p
                      className={`text-sm font-semibold ${
                        isWhiteGlass ? 'text-slate-900' : 'text-white'
                      }`}
                    >
                      No gifted mentor vaults active
                    </p>
                    <p
                      className={`text-xs max-w-md mx-auto ${
                        isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                      }`}
                    >
                      When administration gifts a Mentor trading capital package to your account, it appears here with live weekday profit tracking.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead
                        className={
                          isWhiteGlass
                            ? 'wg-table-head'
                            : 'bg-slate-900/80 border-b border-slate-800 text-slate-400'
                        }
                      >
                        <tr>
                          <th className="py-3 px-4 font-semibold">Vault &amp; AI Strategy</th>
                          <th className="py-3 px-4 font-semibold text-right">Gifted Capital</th>
                          <th className="py-3 px-4 font-semibold text-right">Daily Rate</th>
                          <th className="py-3 px-4 font-semibold text-right">Trading Days</th>
                          <th className="py-3 px-4 font-semibold text-right">Claimed</th>
                          <th className="py-3 px-4 font-semibold text-right">Claimable Now</th>
                          <th className="py-3 px-4 font-semibold text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody
                        className={`divide-y ${
                          isWhiteGlass ? 'divide-slate-300/65' : 'divide-slate-800/80'
                        }`}
                      >
                        {giftedVaultRows.map(({ inv, metrics }) => {
                          const volumeLocked = !metricsSummary.isVolumeUnlocked;
                          const unlockedForYield = !volumeLocked && hasPurchasedPackage;
                          const claimLockedByDays =
                            unlockedForYield && !metrics.isProfitClaimDateEligible;
                          const canClaim =
                            unlockedForYield &&
                            !platformConfig.globalPaused &&
                            !isWeekend &&
                            metrics.isProfitClaimDateEligible &&
                            metrics.claimableNowProfit > 0.005;
                          return (
                            <tr
                              key={inv.id}
                              className={
                                isWhiteGlass
                                  ? 'hover:bg-white/60 transition-colors'
                                  : 'hover:bg-slate-900/40 transition-colors'
                              }
                            >
                              <td className="py-3.5 px-4">
                                <div
                                  className={`font-semibold ${
                                    isWhiteGlass ? 'text-slate-900' : 'text-white'
                                  }`}
                                >
                                  Package #{inv.packageNumber} · {inv.packageName}
                                </div>
                                <div
                                  className={`mt-0.5 ${
                                    isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                                  }`}
                                >
                                  {inv.aiMode} · Started {formatTimestamp(inv.createdAt)} · Non-withdrawable Gift ·{' '}
                                  {volumeLocked
                                    ? `4× Vol: $${metricsSummary.mentorBrought.toFixed(2)} / $${metricsSummary.mentorRequired.toFixed(2)}`
                                    : 'Weekly Friday Claim'}
                                </div>
                              </td>
                              <td
                                className={`py-3.5 px-4 text-right font-mono font-semibold tabular-nums ${
                                  isWhiteGlass ? 'text-slate-900' : 'text-white'
                                }`}
                              >
                                ${inv.capital.toFixed(2)}
                              </td>
                              <td
                                className={`py-3.5 px-4 text-right font-mono font-medium tabular-nums ${
                                  isWhiteGlass ? 'text-amber-800' : 'text-amber-300'
                                }`}
                              >
                                {volumeLocked
                                  ? 'Locked (4× Vol)'
                                  : `${inv.dailyPercent}% ($${metrics.dailyDollarTarget.toFixed(2)})`}
                              </td>
                              <td
                                className={`py-3.5 px-4 text-right font-mono tabular-nums ${
                                  isWhiteGlass ? 'text-slate-700' : 'text-slate-300'
                                }`}
                              >
                                {volumeLocked ? 0 : metrics.completedProfitDays} / {inv.totalProfitDays}
                              </td>
                              <td
                                className={`py-3.5 px-4 text-right font-mono tabular-nums ${
                                  isWhiteGlass ? 'text-slate-700' : 'text-slate-300'
                                }`}
                              >
                                ${inv.claimedProfit.toFixed(2)}
                              </td>
                              <td
                                className={`py-3.5 px-4 text-right font-mono font-bold tabular-nums ${
                                  isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'
                                }`}
                              >
                                ${(unlockedForYield ? metrics.claimableNowProfit : 0).toFixed(2)}
                              </td>
                              <td className="py-3.5 px-4 text-right">
                                {volumeLocked ? (
                                  <button
                                    type="button"
                                    onClick={() => selectSection('team-volume')}
                                    className={`px-3.5 py-1.5 rounded-xl font-semibold transition-all whitespace-nowrap ${
                                      isWhiteGlass
                                        ? 'wg-neu-button text-amber-900'
                                        : 'bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/45 text-amber-300'
                                    }`}
                                  >
                                    4× Volume Required
                                  </button>
                                ) : !hasPurchasedPackage ? (
                                  <button
                                    type="button"
                                    onClick={onSwitchToClientVault}
                                    className={`px-3.5 py-1.5 rounded-xl font-semibold transition-all whitespace-nowrap ${
                                      isWhiteGlass
                                        ? 'wg-neu-button text-amber-900'
                                        : 'bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/45 text-amber-300'
                                    }`}
                                  >
                                    Buy Package to Claim
                                  </button>
                                ) : claimLockedByDays ? (
                                  <span
                                    title={`Weekly profit claims are open on Fridays only (UTC). Next claim window: ${metrics.profitClaimUnlockDateLabel}.`}
                                    className={`inline-block px-3 py-1.5 rounded-xl font-mono text-[11px] font-semibold whitespace-nowrap border ${
                                      isWhiteGlass
                                        ? 'bg-amber-100/90 border-amber-300 text-amber-900'
                                        : 'border-amber-500/35 bg-amber-500/10 text-amber-300'
                                    }`}
                                  >
                                    Friday ({metrics.daysRemainingForProfitClaim}d)
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={!canClaim || busyId === inv.id}
                                    onClick={() => handleClaimGiftedProfit(inv)}
                                    className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 disabled:cursor-not-allowed text-white font-semibold transition-colors whitespace-nowrap shadow-sm"
                                  >
                                    {busyId === inv.id ? 'Claiming...' : 'Claim Yield'}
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
            </div>
          )}

          {/* TAB 3: TEAM & VOLUME TRACKER */}
          {activeTab === 'team-volume' && (
            <div className="space-y-6">
              <div
                className={`rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  isWhiteGlass
                    ? 'wg-glass-panel'
                    : 'pb-4 border-b border-slate-800/80 rounded-none p-0 sm:p-0'
                }`}
              >
                <div>
                  <h2
                    className={`font-display font-bold text-xl ${
                      isWhiteGlass ? 'text-slate-900' : 'text-white'
                    }`}
                  >
                    Referred Team &amp; Volume Tracker
                  </h2>
                  <p
                    className={`text-xs mt-1 ${
                      isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                    }`}
                  >
                    Shows only clients registered through your own referral link (Level 1) and the Level 2 &amp; Level 3 sub-levels strictly under your team.
                  </p>
                </div>
                <div
                  className={`rounded-2xl px-4 py-2.5 text-xs font-mono tabular-nums shrink-0 ${
                    isWhiteGlass ? 'wg-neu-inset text-slate-600' : 'text-slate-400'
                  }`}
                >
                  Direct L1:{' '}
                  <strong
                    className={`text-sm ${
                      isWhiteGlass ? 'text-amber-700' : 'text-amber-400'
                    }`}
                  >
                    ${metricsSummary.directL1Volume.toFixed(2)}
                  </strong>{' '}
                  · Network:{' '}
                  <strong
                    className={`text-sm ${
                      isWhiteGlass ? 'text-slate-900' : 'text-white'
                    }`}
                  >
                    ${metricsSummary.totalTeamVolume.toFixed(2)}
                  </strong>
                </div>
              </div>

              {/* Visual Distribution & Trading Volume Analytics */}
              <ReferralAnalytics
                downlineReferrals={mentorDownline}
                mlmCommissions={mentorCommissions}
                mentorBroughtVolume={metricsSummary.mentorBrought}
                mentorRequiredVolume={metricsSummary.mentorRequired}
              />

              {/* Filter & Search Toolbar */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <div
                    className={`inline-flex items-center p-1 rounded-xl text-xs ${
                      isWhiteGlass
                        ? 'wg-segment'
                        : 'bg-slate-900 border border-slate-800'
                    }`}
                  >
                    {(
                      [
                        { id: 'all', label: `All Levels (${mentorDownline.length})` },
                        { id: 1, label: `Level 1 (${metricsSummary.l1Count})` },
                        { id: 2, label: `Level 2 (${metricsSummary.l2Count})` },
                        { id: 3, label: `Level 3 (${metricsSummary.l3Count})` },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={String(opt.id)}
                        type="button"
                        onClick={() => setTeamLevelFilter(opt.id)}
                        className={`px-3 py-1.5 rounded-lg font-semibold transition-all whitespace-nowrap ${
                          teamLevelFilter === opt.id
                            ? isWhiteGlass
                              ? 'wg-gold-button text-slate-950'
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

                  <div
                    className={`inline-flex items-center p-1 rounded-xl text-xs ${
                      isWhiteGlass
                        ? 'wg-segment'
                        : 'bg-slate-900 border border-slate-800'
                    }`}
                  >
                    {(
                      [
                        { id: 'all', label: `All Members (${mentorDownline.length})` },
                        { id: 'funded', label: `Funded Only (${metricsSummary.fundedCount})` },
                        { id: 'unfunded', label: `Registered Only (${metricsSummary.unfundedCount})` },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setTeamFundedFilter(opt.id)}
                        className={`px-3 py-1.5 rounded-lg font-semibold transition-all whitespace-nowrap ${
                          teamFundedFilter === opt.id
                            ? isWhiteGlass
                              ? 'wg-neu-card text-slate-900'
                              : 'bg-slate-700 text-white'
                            : isWhiteGlass
                            ? 'text-slate-600 hover:text-slate-900'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="relative w-full md:w-72">
                  <Search
                    className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 ${
                      isWhiteGlass ? 'text-slate-500' : 'text-slate-400'
                    }`}
                  />
                  <input
                    type="text"
                    value={teamSearch}
                    onChange={(e) => setTeamSearch(e.target.value)}
                    placeholder="Search client name or handle..."
                    className={`w-full pl-9 pr-3 py-2 rounded-xl text-xs ${
                      isWhiteGlass
                        ? 'wg-input'
                        : 'border border-slate-800 bg-slate-900 text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-500'
                    }`}
                  />
                </div>
              </div>

              {/* Team Data Table */}
              <div
                className={`rounded-2xl overflow-hidden ${
                  isWhiteGlass ? 'wg-neu-card' : 'bg-[#0B111E] border border-slate-800'
                }`}
              >
                {filteredDownline.length === 0 ? (
                  <div className="p-10 text-center space-y-2">
                    <p
                      className={`text-sm font-semibold ${
                        isWhiteGlass ? 'text-slate-900' : 'text-white'
                      }`}
                    >
                      {mentorDownline.length === 0
                        ? 'No referred clients yet'
                        : 'No team members match your filters'}
                    </p>
                    <p className={`text-xs ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
                      {mentorDownline.length === 0
                        ? 'Share your Mentor Referral Link from Overview to onboard clients and build your volume.'
                        : 'Try clearing your search query or switching level filters.'}
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead
                        className={
                          isWhiteGlass
                            ? 'wg-table-head'
                            : 'bg-slate-900/80 border-b border-slate-800 text-slate-400'
                        }
                      >
                        <tr>
                          <th className="py-3 px-4 font-semibold">Client Name &amp; Handle</th>
                          <th className="py-3 px-4 font-semibold">Tier</th>
                          <th className="py-3 px-4 font-semibold">Joined</th>
                          <th className="py-3 px-4 font-semibold">Status</th>
                          <th className="py-3 px-4 font-semibold text-right">Invested Volume</th>
                        </tr>
                      </thead>
                      <tbody
                        className={`divide-y ${
                          isWhiteGlass ? 'divide-slate-300/65' : 'divide-slate-800/80'
                        }`}
                      >
                        {filteredDownline.map((r) => {
                          const invested = Number(r.totalInvestedUsd || 0);
                          return (
                            <tr
                              key={r.id}
                              className={
                                isWhiteGlass
                                  ? 'hover:bg-white/60 transition-colors'
                                  : 'hover:bg-slate-900/40 transition-colors'
                              }
                            >
                              <td className="py-3.5 px-4">
                                <div
                                  className={`font-semibold ${
                                    isWhiteGlass ? 'text-slate-900' : 'text-white'
                                  }`}
                                >
                                  {r.refereeName}
                                </div>
                                <div
                                  className={`font-mono text-[11px] ${
                                    isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                                  }`}
                                >
                                  {r.refereeHandle}
                                </div>
                              </td>
                              <td className={`py-3.5 px-4 ${isWhiteGlass ? 'text-slate-700' : 'text-slate-300'}`}>
                                {r.level === 1
                                  ? 'Direct Level 1 (Your Link · Counts for Unlock)'
                                  : r.level === 2
                                  ? 'Level 2 (Under Your L1 Team)'
                                  : 'Level 3 (Under Your L2 Team)'}
                              </td>
                              <td
                                className={`py-3.5 px-4 font-mono tabular-nums ${
                                  isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                                }`}
                              >
                                {formatTimestamp(r.createdAt)}
                              </td>
                              <td className="py-3.5 px-4">
                                <span
                                  className={
                                    invested > 0
                                      ? isWhiteGlass
                                        ? 'text-emerald-700 font-semibold'
                                        : 'text-emerald-400 font-medium'
                                      : isWhiteGlass
                                      ? 'text-slate-600'
                                      : 'text-slate-400'
                                  }
                                >
                                  {invested > 0 ? 'Funded Investor' : 'Registered'}
                                </span>
                              </td>
                              <td
                                className={`py-3.5 px-4 text-right font-mono font-bold tabular-nums ${
                                  isWhiteGlass ? 'text-slate-900' : 'text-white'
                                }`}
                              >
                                ${invested.toFixed(2)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: OVERRIDE COMMISSIONS */}
          {activeTab === 'commissions' && (
            <div className="space-y-6">
              <div
                className={`rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  isWhiteGlass
                    ? 'wg-glass-panel'
                    : 'pb-4 border-b border-slate-800/80 rounded-none p-0 sm:p-0'
                }`}
              >
                <div>
                  <h2
                    className={`font-display font-bold text-xl ${
                      isWhiteGlass ? 'text-slate-900' : 'text-white'
                    }`}
                  >
                    Mentor Override &amp; Referral Commissions
                  </h2>
                  <p
                    className={`text-xs mt-1 ${
                      isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                    }`}
                  >
                    Breakdown of all automatic Income Wallet commission payouts earned across your Mentor Override and 3-tier referral network.
                  </p>
                </div>
                <div
                  className={`rounded-2xl px-4 py-2.5 text-xs font-mono tabular-nums shrink-0 ${
                    isWhiteGlass ? 'wg-neu-inset text-slate-600' : 'text-slate-400'
                  }`}
                >
                  Lifetime Commissions:{' '}
                  <strong
                    className={`text-sm ${
                      isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'
                    }`}
                  >
                    ${metricsSummary.totalCommissionEarned.toFixed(2)}
                  </strong>
                </div>
              </div>

              {/* 4-Column Commission Tier Totals */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div
                  className={`rounded-2xl p-4 space-y-1 ${
                    isWhiteGlass
                      ? 'wg-kpi-card border-amber-400/60'
                      : 'bg-[#0B111E] border border-amber-500/35'
                  }`}
                >
                  <div
                    className={`text-xs font-medium ${
                      isWhiteGlass ? 'text-amber-800' : 'text-amber-300'
                    }`}
                  >
                    Mentor Override (+{mentorCfg?.enabled ? mentorCfg.mentorCommissionPercent : 0}%)
                  </div>
                  <div
                    className={`font-mono font-bold text-xl tabular-nums ${
                      isWhiteGlass ? 'text-amber-700' : 'text-amber-400'
                    }`}
                  >
                    ${metricsSummary.mentorOverrideEarned.toFixed(2)}
                  </div>
                </div>
                <div
                  className={`rounded-2xl p-4 space-y-1 ${
                    isWhiteGlass ? 'wg-kpi-card' : 'bg-[#0B111E] border border-slate-800'
                  }`}
                >
                  <div className={`text-xs ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
                    Level 1 Direct ({platformConfig.mlmRates.level1}%)
                  </div>
                  <div
                    className={`font-mono font-bold text-xl tabular-nums ${
                      isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'
                    }`}
                  >
                    ${metricsSummary.level1Earned.toFixed(2)}
                  </div>
                </div>
                <div
                  className={`rounded-2xl p-4 space-y-1 ${
                    isWhiteGlass ? 'wg-kpi-card' : 'bg-[#0B111E] border border-slate-800'
                  }`}
                >
                  <div className={`text-xs ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
                    Level 2 Network ({platformConfig.mlmRates.level2}%)
                  </div>
                  <div
                    className={`font-mono font-bold text-xl tabular-nums ${
                      isWhiteGlass ? 'text-sky-700' : 'text-sky-400'
                    }`}
                  >
                    ${metricsSummary.level2Earned.toFixed(2)}
                  </div>
                </div>
                <div
                  className={`rounded-2xl p-4 space-y-1 ${
                    isWhiteGlass ? 'wg-kpi-card' : 'bg-[#0B111E] border border-slate-800'
                  }`}
                >
                  <div className={`text-xs ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
                    Level 3 Network ({platformConfig.mlmRates.level3}%)
                  </div>
                  <div
                    className={`font-mono font-bold text-xl tabular-nums ${
                      isWhiteGlass ? 'text-slate-900' : 'text-slate-200'
                    }`}
                  >
                    ${metricsSummary.level3Earned.toFixed(2)}
                  </div>
                </div>
              </div>

              {/* Filter & Search Bar */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div
                  className={`inline-flex items-center p-1 rounded-xl text-xs ${
                    isWhiteGlass
                      ? 'wg-segment'
                      : 'bg-slate-900 border border-slate-800'
                  }`}
                >
                  {(
                    [
                      { id: 'all', label: 'All Credits' },
                      { id: 'mentor', label: 'Mentor Overrides' },
                      { id: 'referral', label: 'Standard L1–L3' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setCommFilter(opt.id)}
                      className={`px-3 py-1.5 rounded-lg font-semibold transition-all whitespace-nowrap ${
                        commFilter === opt.id
                          ? isWhiteGlass
                            ? 'wg-gold-button text-slate-950'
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

                <div className="relative w-full md:w-72">
                  <Search
                    className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 ${
                      isWhiteGlass ? 'text-slate-500' : 'text-slate-400'
                    }`}
                  />
                  <input
                    type="text"
                    value={commSearch}
                    onChange={(e) => setCommSearch(e.target.value)}
                    placeholder="Search investor name..."
                    className={`w-full pl-9 pr-3 py-2 rounded-xl text-xs ${
                      isWhiteGlass
                        ? 'wg-input'
                        : 'border border-slate-800 bg-slate-900 text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-500'
                    }`}
                  />
                </div>
              </div>

              {/* Commissions Table */}
              <div
                className={`rounded-2xl overflow-hidden ${
                  isWhiteGlass ? 'wg-neu-card' : 'bg-[#0B111E] border border-slate-800'
                }`}
              >
                {filteredCommissions.length === 0 ? (
                  <div className="p-10 text-center space-y-2">
                    <p
                      className={`text-sm font-semibold ${
                        isWhiteGlass ? 'text-slate-900' : 'text-white'
                      }`}
                    >
                      No commission records found
                    </p>
                    <p className={`text-xs ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
                      Mentor Override and Level 1–3 referral commissions credit instantly whenever your team funds an AI trading package.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead
                        className={
                          isWhiteGlass
                            ? 'wg-table-head'
                            : 'bg-slate-900/80 border-b border-slate-800 text-slate-400'
                        }
                      >
                        <tr>
                          <th className="py-3 px-4 font-semibold">Commission Type</th>
                          <th className="py-3 px-4 font-semibold">From Investor</th>
                          <th className="py-3 px-4 font-semibold text-right">Package Volume</th>
                          <th className="py-3 px-4 font-semibold text-right">Rate</th>
                          <th className="py-3 px-4 font-semibold">Date</th>
                          <th className="py-3 px-4 font-semibold text-right">Credited</th>
                        </tr>
                      </thead>
                      <tbody
                        className={`divide-y ${
                          isWhiteGlass ? 'divide-slate-300/65' : 'divide-slate-800/80'
                        }`}
                      >
                        {filteredCommissions.map((c) => (
                          <tr
                            key={c.id}
                            className={
                              isWhiteGlass
                                ? 'hover:bg-white/60 transition-colors'
                                : 'hover:bg-slate-900/40 transition-colors'
                            }
                          >
                            <td className="py-3.5 px-4 font-semibold">
                              <span
                                className={
                                  c.commissionType === 'mentor'
                                    ? isWhiteGlass
                                      ? 'text-amber-800'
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
                            <td className={`py-3.5 px-4 ${isWhiteGlass ? 'text-slate-900 font-medium' : 'text-white'}`}>
                              {c.fromName}
                            </td>
                            <td
                              className={`py-3.5 px-4 text-right font-mono tabular-nums ${
                                isWhiteGlass ? 'text-slate-700' : 'text-slate-300'
                              }`}
                            >
                              ${c.investmentAmount.toFixed(2)}
                            </td>
                            <td
                              className={`py-3.5 px-4 text-right font-mono tabular-nums ${
                                isWhiteGlass ? 'text-slate-700' : 'text-slate-300'
                              }`}
                            >
                              {c.ratePercent}%
                            </td>
                            <td
                              className={`py-3.5 px-4 font-mono tabular-nums ${
                                isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                              }`}
                            >
                              {formatTimestamp(c.createdAt)}
                            </td>
                            <td
                              className={`py-3.5 px-4 text-right font-mono font-bold tabular-nums ${
                                isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'
                              }`}
                            >
                              +${c.commissionUsd.toFixed(2)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 5: PAYOUT MANAGEMENT & COMMISSION SETTLEMENT */}
          {activeTab === 'payouts' && (
            <PayoutManagement
              onSwitchToClientVault={onSwitchToClientVault}
              onNotify={notify}
            />
          )}
        </main>
      </div>
    </div>
  );
};
