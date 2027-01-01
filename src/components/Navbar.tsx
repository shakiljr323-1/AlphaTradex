import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeftRight,
  ArrowRight,
  Bot,
  ChevronRight,
  Coins,
  Compass,
  Cpu,
  CreditCard,
  FileText,
  Globe,
  Headphones,
  Home,
  Layers,
  Lock,
  Menu,
  Newspaper,
  PlayCircle,
  Rocket,
  ShieldCheck,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { LanguageSwitcher, useLanguage } from '../context/LanguageContext';
import { ThemeSwitcher, useTheme } from '../context/ThemeContext';
import { resolveExchangerNavBadge } from '../constants/exchangerAssets';
import { AdminModuleControls, ExchangerConfig, NavSection } from '../types/platform';
import { AlphatradexLogo3D } from './AlphatradexLogo3D';
import { PWAInstallButton } from './PWAInstallButton';

interface NavbarProps {
  companyName: string;
  coinName: string;
  boosterName?: string;
  activeSection: NavSection;
  authMode?: 'signin' | 'signup';
  onSelectSection: (section: NavSection) => void;
  onOpenSignIn: () => void;
  onOpenRegister: () => void;
  globalPaused: boolean;
  isSignedIn?: boolean;
  isMentor?: boolean;
  requireSignupForModules?: boolean;
  moduleControls?: AdminModuleControls;
  exchangerConfig?: ExchangerConfig;
  onOpenDashboard?: () => void;
  onOpenMentorDashboard?: () => void;
  hasTopBanner?: boolean;
}

type PillTabId = 'home' | 'markets' | 'mining' | 'vault' | 'support';

export const Navbar: React.FC<NavbarProps> = ({
  companyName,
  coinName,
  boosterName = 'ATXBooster',
  activeSection,
  onSelectSection,
  onOpenSignIn,
  onOpenRegister,
  isSignedIn = false,
  isMentor = false,
  requireSignupForModules = true,
  moduleControls,
  exchangerConfig,
  onOpenDashboard,
  onOpenMentorDashboard,
  hasTopBanner = false,
}) => {
  const [slideBarOpen, setSlideBarOpen] = useState(false);
  const [hoveredPill, setHoveredPill] = useState<PillTabId | null>(null);
  const [selectedPillOverride, setSelectedPillOverride] = useState<PillTabId | null>(null);
  const { t } = useLanguage();
  const { isWhiteGlass } = useTheme();

  const exchangerBadge = resolveExchangerNavBadge(exchangerConfig);
  const exchangerBadgeClass = isWhiteGlass
    ? exchangerBadge.tone === 'live'
      ? 'text-emerald-800 bg-emerald-50 border border-emerald-300'
      : exchangerBadge.tone === 'maintenance'
        ? 'text-rose-800 bg-rose-50 border border-rose-300'
        : 'text-amber-800 bg-amber-50 border border-amber-300'
    : exchangerBadge.tone === 'live'
      ? 'text-emerald-200 bg-gradient-to-r from-emerald-500/30 via-emerald-400/20 to-teal-500/25 border border-emerald-400/70 shadow-[0_0_12px_rgba(16,185,129,0.5)]'
      : exchangerBadge.tone === 'maintenance'
        ? 'text-rose-200 bg-rose-500/20 border border-rose-400/60'
        : 'text-amber-200 bg-gradient-to-r from-amber-500/25 via-amber-400/20 to-emerald-500/25 border border-amber-400/60 shadow-[0_0_12px_rgba(251,191,36,0.45)]';

  const derivedActivePill: PillTabId = (() => {
    if (
      activeSection === 'forex' ||
      activeSection === 'forex-news' ||
      activeSection === 'exchanger' ||
      activeSection === 'ai-trading'
    ) {
      return 'markets';
    }
    if (
      activeSection === 'booster' ||
      activeSection === 'pump-fun' ||
      activeSection === 'meme-launchpad'
    ) {
      return 'mining';
    }
    if (
      activeSection === 'plans' ||
      activeSection === 'virtual-cards' ||
      activeSection === 'auth'
    ) {
      return 'vault';
    }
    if (
      activeSection === 'how-it-works' ||
      activeSection === 'roadmap' ||
      activeSection === 'mentor-referral' ||
      activeSection === 'terms'
    ) {
      return 'support';
    }
    return 'home';
  })();

  const activePill: PillTabId = selectedPillOverride ?? derivedActivePill;
  const visualPill: PillTabId = hoveredPill ?? activePill;

  useEffect(() => {
    setSelectedPillOverride(null);
  }, [activeSection]);

  const glassNavItems: {
    id: PillTabId;
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
    onClick: () => void;
  }[] = [
    {
      id: 'home',
      label: 'Home',
      Icon: Home,
      onClick: () => {
        setSelectedPillOverride('home');
        onSelectSection('home');
      },
    },
    {
      id: 'markets',
      label: 'Markets',
      Icon: TrendingUp,
      onClick: () => {
        setSelectedPillOverride('markets');
        onSelectSection(isSignedIn ? 'forex' : 'forex-news');
      },
    },
    {
      id: 'mining',
      label: 'Mining',
      Icon: Cpu,
      onClick: () => {
        setSelectedPillOverride('mining');
        onSelectSection('booster');
      },
    },
    {
      id: 'vault',
      label: 'Vault',
      Icon: ShieldCheck,
      onClick: () => {
        setSelectedPillOverride('vault');
        if (isSignedIn && onOpenDashboard) {
          onOpenDashboard();
          return;
        }
        if (activeSection !== 'home') {
          onSelectSection('home');
          window.setTimeout(() => {
            document
              .getElementById('alpha-identity-gate')
              ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }, 90);
        } else {
          document
            .getElementById('alpha-identity-gate')
            ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      },
    },
    {
      id: 'support',
      label: 'Support',
      Icon: Headphones,
      onClick: () => {
        setSelectedPillOverride('support');
        onSelectSection('how-it-works');
      },
    },
  ];

  const publicNavItems: {
    id: NavSection;
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
    badge?: string;
    badgeClassName?: string;
  }[] = [
    { id: 'home', label: t('nav.home', 'Home'), Icon: Home },
    { id: 'plans', label: t('nav.plans', 'Plans & Vault Tiers'), Icon: Layers },
    {
      id: 'exchanger',
      label: 'Multi-Currency Exchanger',
      Icon: ArrowLeftRight,
      badge: exchangerBadge.text || undefined,
      badgeClassName: exchangerBadgeClass,
    },
    {
      id: 'virtual-cards',
      label: 'Virtual Cards',
      Icon: CreditCard,
      badge: 'COMING SOON',
      badgeClassName: isWhiteGlass
        ? 'text-amber-800 bg-amber-100 border border-amber-300'
        : 'text-amber-100 bg-gradient-to-r from-amber-500/35 via-yellow-400/25 to-emerald-500/35 border border-amber-400/80 shadow-[0_0_16px_rgba(251,191,36,0.65)]',
    },
    { id: 'meme-launchpad', label: 'Meme Launchpad', Icon: Rocket },
    { id: 'booster', label: `${boosterName} Mining`, Icon: Cpu },
    { id: 'roadmap', label: 'Roadmap', Icon: Compass },
    { id: 'how-it-works', label: t('nav.howItWorks', 'Guide & Support'), Icon: PlayCircle },
    { id: 'forex-news', label: t('nav.forexNews', 'Forex & Crypto Markets'), Icon: Newspaper },
    {
      id: 'mentor-referral',
      label: isMentor ? t('nav.referralsMentor', 'Referrals & Mentor') : t('nav.referrals', 'Referrals'),
      Icon: Users,
    },
  ];

  const allGatedModuleItems: {
    id: NavSection;
    label: string;
    subtitle: string;
    enabled: boolean;
    Icon: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      id: 'ai-trading',
      label: 'AI Trading Desk',
      subtitle: 'Mon–Fri Algorithmic Execution',
      enabled: moduleControls?.aiTradingEnabled !== false,
      Icon: Bot,
    },
    {
      id: 'forex',
      label: 'Forex Market',
      subtitle: 'Live WebTerminal & Copy Trade',
      enabled: moduleControls?.forexMarketEnabled !== false,
      Icon: Globe,
    },
    {
      id: 'pump-fun',
      label: `${coinName} Coin`,
      subtitle: 'Solana Liquidity & Mining Rig',
      enabled: moduleControls?.coinMiningEnabled !== false,
      Icon: Coins,
    },
  ];
  const gatedModuleItems = allGatedModuleItems.filter((item) => item.enabled);

  useEffect(() => {
    if (!slideBarOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSlideBarOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [slideBarOpen]);

  const handleNavigateFromDrawer = (section: NavSection) => {
    setSlideBarOpen(false);
    onSelectSection(section);
  };

  const handleLaunchTerminal = () => {
    if (isSignedIn && onOpenDashboard) {
      onOpenDashboard();
      return;
    }
    onOpenSignIn();
  };

  return (
    <>
      {/* Floating Glassmorphism Pill Navbar ("Glassy Navbar V10" Style) */}
      <header
        className={`glassy-v10-shell sticky ${
          hasTopBanner ? 'top-14' : 'top-5'
        } z-50 px-3 sm:px-5 pt-2 pb-1 pointer-events-none font-portal`}
      >
        <div
          className={`pointer-events-auto mx-auto max-w-4xl rounded-full px-2.5 py-2 flex items-center justify-between gap-2 backdrop-blur-2xl border ${
            isWhiteGlass
              ? 'bg-white/94 border-slate-200/95 shadow-[-6px_-6px_18px_rgba(255,255,255,0.9),10px_14px_30px_rgba(100,116,139,0.22),inset_0_1px_0_#ffffff]'
              : 'bg-white/10 border-white/25 shadow-[inset_0_1px_1px_rgba(255,255,255,0.4),0_12px_32px_rgba(0,0,0,0.45)]'
          }`}
        >
          {/* Left Zone: Circular Glossy 3D Brand Emblem + Mobile Menu Trigger */}
          <div className="flex items-center gap-2 shrink-0">
            <motion.button
              type="button"
              data-edit-kind="branding"
              data-edit-key="brand_logo"
              data-edit-label="Navbar Brand Emblem"
              aria-label={`${companyName} Home`}
              title={`${companyName} · alphatrdx.com`}
              whileHover={{ scale: 1.08 }}
              whileTap={{ scale: 0.94 }}
              transition={{ type: 'spring', stiffness: 420, damping: 24 }}
              onClick={() => {
                setSelectedPillOverride('home');
                onSelectSection('home');
              }}
              className={`relative w-11 h-11 rounded-full flex items-center justify-center shrink-0 border focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 cursor-pointer ${
                isWhiteGlass
                  ? 'bg-gradient-to-br from-white via-slate-100 to-slate-200 border-white shadow-[-3px_-3px_8px_rgba(255,255,255,0.98),4px_5px_12px_rgba(148,163,184,0.38),inset_0_1px_0_#ffffff]'
                  : 'bg-gradient-to-br from-[#3C2C14] via-[#171A24] to-[#080A0F] border-amber-300/40 shadow-[inset_0_1.5px_2px_rgba(255,255,255,0.35),inset_0_-4px_8px_rgba(0,0,0,0.7),0_6px_16px_rgba(0,0,0,0.55)]'
              }`}
            >
              {/* Subtle specular upper crescent */}
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute inset-[2px] rounded-full bg-gradient-to-b ${
                  isWhiteGlass ? 'from-white/90' : 'from-white/20'
                } via-transparent to-transparent`}
              />
              {/* Centered glowing gold 4-point sparkle/alpha emblem */}
              <span
                aria-hidden="true"
                className={`relative text-xl leading-none select-none ${
                  isWhiteGlass
                    ? 'text-amber-600 drop-shadow-[0_1px_2px_rgba(217,119,6,0.35)]'
                    : 'text-amber-300 drop-shadow-[0_0_10px_rgba(251,191,36,0.9)]'
                }`}
              >
                ✦
              </span>
            </motion.button>

            <button
              type="button"
              onClick={() => setSlideBarOpen(true)}
              aria-label="Open Platform Menu"
              title="All Desks & Settings"
              aria-expanded={slideBarOpen}
              className={`w-9 h-9 rounded-full flex items-center justify-center border transition-colors shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                isWhiteGlass
                  ? 'wg-neu-button text-slate-700 hover:text-amber-700'
                  : 'bg-black/30 hover:bg-black/50 border-white/15 hover:border-amber-400/45 text-slate-200 hover:text-amber-300'
              }`}
            >
              <Menu className="w-4 h-4" />
            </button>
          </div>

          {/* Center Zone: 5 Morphing Pill Navigation Links (Framer Motion layoutId="alphaNavPill") */}
          <nav
            aria-label="Primary Navigation"
            onMouseLeave={() => setHoveredPill(null)}
            className="hidden md:flex items-center gap-1 min-w-0"
          >
            {glassNavItems.map(({ id, label, Icon, onClick }) => {
              const isHighlighted = visualPill === id;
              return (
                <button
                  key={id}
                  type="button"
                  onMouseEnter={() => setHoveredPill(id)}
                  onFocus={() => setHoveredPill(id)}
                  onBlur={() => setHoveredPill(null)}
                  onClick={onClick}
                  className={`relative rounded-full px-2.5 lg:px-4 py-2 text-xs lg:text-[13px] whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                    isHighlighted
                      ? 'text-slate-950 font-semibold'
                      : isWhiteGlass
                        ? 'text-slate-800 hover:text-slate-950 font-medium'
                        : 'text-slate-100/85 hover:text-white font-medium'
                  }`}
                >
                  {isHighlighted && (
                    <motion.span
                      layoutId="alphaNavPill"
                      transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                      className={`absolute inset-0 rounded-full ${
                        isWhiteGlass
                          ? 'bg-gradient-to-b from-amber-300 to-amber-400 shadow-[0_4px_12px_rgba(217,119,6,0.28),inset_0_1px_0_rgba(255,255,255,0.75)]'
                          : 'bg-amber-400/95 shadow-[0_4px_16px_rgba(245,158,11,0.35),inset_0_1px_1px_rgba(255,255,255,0.65)]'
                      }`}
                      aria-hidden="true"
                    />
                  )}
                  <Icon
                    className={`relative z-10 w-3.5 h-3.5 stroke-[1.75] shrink-0 transition-colors ${
                      isHighlighted
                        ? 'text-slate-950'
                        : isWhiteGlass
                          ? 'text-amber-700'
                          : 'text-amber-300/85'
                    }`}
                  />
                  <span className="relative z-10">{label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right Zone: High-Contrast Pill CTA Button */}
          <div className="flex items-center gap-1.5 shrink-0">
            <motion.button
              type="button"
              onClick={handleLaunchTerminal}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              className={`group rounded-full px-3 sm:px-4 lg:px-5 py-2.5 text-xs sm:text-[13px] font-semibold tracking-tight whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 sm:gap-2 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                isWhiteGlass
                  ? 'bg-slate-900 hover:bg-slate-800 text-white border border-slate-700 shadow-[0_8px_18px_rgba(15,23,42,0.22),inset_0_1px_0_rgba(255,255,255,0.18)]'
                  : 'bg-[#0D1018] hover:bg-[#141824] text-amber-50 border border-white/10 border-t-amber-400/40 shadow-[0_8px_20px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(251,191,36,0.28)]'
              }`}
            >
              <span>{isSignedIn ? 'Open Terminal' : 'Launch Terminal'}</span>
              <ArrowRight className="w-3.5 h-3.5 text-amber-400 transition-transform duration-200 group-hover:translate-x-1" />
            </motion.button>
          </div>
        </div>
      </header>

      {/* Slide Bar Backdrop */}
      {slideBarOpen && (
        <div
          onClick={() => setSlideBarOpen(false)}
          aria-hidden="true"
          className={`fixed inset-0 z-[60] backdrop-blur-sm transition-opacity ${
            isWhiteGlass ? 'bg-slate-900/35' : 'bg-black/70'
          }`}
        />
      )}

      {/* Executive Left Slide Bar Drawer (Full Platform Navigation, Theme, Language & Account Actions) */}
      <aside
        aria-label="Portal Navigation Slide Bar"
        className={`fixed inset-y-0 left-0 z-[70] w-80 max-w-[86vw] backdrop-blur-2xl border-r flex flex-col justify-between transition-transform duration-300 ease-out ${
          isWhiteGlass
            ? 'bg-[#F4F7FB]/96 border-white shadow-[18px_0_50px_rgba(100,116,139,0.26)]'
            : 'bg-[#0B0D12]/98 border-amber-400/20 shadow-[20px_0_60px_rgba(0,0,0,0.8)]'
        } ${slideBarOpen ? 'translate-x-0' : '-translate-x-full pointer-events-none'}`}
      >
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Slide Bar Header */}
          <div
            className={`flex items-center justify-between gap-3 pb-4 border-b ${
              isWhiteGlass ? 'border-slate-200/90' : 'border-slate-800/90'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <AlphatradexLogo3D variant="mark" size="md" companyName={companyName} />
              <div className="min-w-0">
                <div
                  className={`font-display font-bold text-base truncate ${
                    isWhiteGlass ? 'text-slate-900' : 'text-white'
                  }`}
                >
                  {companyName}
                </div>
                <div
                  className={`text-[11px] font-mono truncate ${
                    isWhiteGlass ? 'text-amber-700 font-semibold' : 'text-amber-400/90'
                  }`}
                >
                  alphatrdx.com · Web3 &amp; FX Portal
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSlideBarOpen(false)}
              aria-label="Close slide bar"
              className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                isWhiteGlass
                  ? 'wg-neu-button text-slate-700 hover:text-slate-950'
                  : 'border-slate-800 bg-slate-900/90 text-slate-400 hover:text-white hover:border-slate-700'
              }`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Mobile Quick Pill Tabs */}
          <div className="md:hidden grid grid-cols-2 gap-2">
            {glassNavItems.map(({ id, label, Icon, onClick }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setSlideBarOpen(false);
                  onClick();
                }}
                className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                  activePill === id
                    ? 'bg-amber-400/95 text-slate-950 border-amber-300'
                    : isWhiteGlass
                      ? 'wg-neu-tile text-slate-800 hover:border-amber-400/60'
                      : 'bg-[#12151E] border-amber-400/15 text-slate-200 hover:border-amber-400/40'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {/* Public Overview Section */}
          <div className="space-y-1.5">
            <div
              className={`px-2 text-[11px] font-mono uppercase tracking-wider font-semibold ${
                isWhiteGlass ? 'text-slate-500' : 'text-slate-400'
              }`}
            >
              Overview &amp; Packages
            </div>
            {publicNavItems.map(({ id, label, Icon, badge, badgeClassName }) => {
              const isActive = activeSection === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleNavigateFromDrawer(id)}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl border text-left text-sm font-medium transition-colors cursor-pointer ${
                    isActive
                      ? isWhiteGlass
                        ? 'bg-amber-100/80 border-amber-400/60 text-slate-950 font-semibold'
                        : 'bg-amber-500/15 border-amber-500/50 text-amber-200'
                      : isWhiteGlass
                        ? 'bg-transparent border-transparent text-slate-700 hover:bg-white/80 hover:text-slate-950'
                        : 'bg-transparent border-transparent text-slate-300 hover:bg-slate-900/80 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive
                          ? isWhiteGlass
                            ? 'text-amber-700'
                            : 'text-amber-400'
                          : isWhiteGlass
                            ? 'text-slate-500'
                            : 'text-slate-400'
                      }`}
                    />
                    <span className="truncate">{label}</span>
                    {badge && (
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] leading-none font-mono font-bold tracking-wider shrink-0 ${
                          badgeClassName ||
                          (isWhiteGlass
                            ? 'text-amber-800 bg-amber-100 border border-amber-300'
                            : 'text-amber-200 bg-gradient-to-r from-amber-500/25 via-amber-400/20 to-emerald-500/25 border border-amber-400/60')
                        }`}
                      >
                        {badge}
                      </span>
                    )}
                  </span>
                  <ChevronRight
                    className={`w-4 h-4 shrink-0 ${isWhiteGlass ? 'text-slate-400' : 'text-slate-500'}`}
                  />
                </button>
              );
            })}
          </div>

          {/* Exclusive Trading & Coin Section */}
          <div
            className={`space-y-2 pt-2 border-t ${
              isWhiteGlass ? 'border-slate-200/90' : 'border-slate-800/80'
            }`}
          >
            <div className="px-2 flex items-center justify-between text-[11px] font-mono uppercase tracking-wider">
              <span className={`font-semibold ${isWhiteGlass ? 'text-amber-700' : 'text-amber-400'}`}>
                Trading &amp; Coin Desk
              </span>
              <span className={isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}>
                {isSignedIn || !requireSignupForModules ? 'Unlocked' : 'Sign Up Required'}
              </span>
            </div>

            <div className="space-y-2">
              {gatedModuleItems.length === 0 ? (
                <div
                  className={`p-3 rounded-xl border text-xs ${
                    isWhiteGlass
                      ? 'wg-neu-inset text-slate-600'
                      : 'border-slate-800 bg-slate-900/70 text-slate-400'
                  }`}
                >
                  Trading modules are currently under scheduled maintenance.
                </div>
              ) : (
                gatedModuleItems.map(({ id, label, subtitle, Icon }) => {
                  const isActive = activeSection === id;
                  const locked = requireSignupForModules && !isSignedIn;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleNavigateFromDrawer(id)}
                      className={`w-full p-3 rounded-xl border text-left transition-colors flex items-center justify-between gap-3 cursor-pointer ${
                        isActive
                          ? isWhiteGlass
                            ? 'bg-amber-100/85 border-amber-400/75 text-slate-950'
                            : 'bg-amber-500/15 border-amber-400/70 text-white'
                          : isWhiteGlass
                            ? 'wg-neu-tile text-slate-800 hover:border-amber-400/60'
                            : 'bg-[#12151E] border-slate-800 hover:border-amber-500/55 text-slate-200 hover:bg-[#171C28]'
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className={`p-2 rounded-lg border shrink-0 mt-0.5 ${
                            isWhiteGlass
                              ? 'bg-amber-100 border-amber-300 text-amber-700'
                              : 'bg-amber-500/15 border-amber-500/30 text-amber-400'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div
                            className={`font-display font-semibold text-sm truncate ${
                              isWhiteGlass ? 'text-slate-900' : 'text-white'
                            }`}
                          >
                            {label}
                          </div>
                          <div
                            className={`text-[11px] truncate ${
                              isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                            }`}
                          >
                            {subtitle}
                          </div>
                          {locked && (
                            <div
                              className={`inline-flex items-center gap-1 text-[10px] font-mono font-semibold mt-1 ${
                                isWhiteGlass ? 'text-amber-700' : 'text-amber-300'
                              }`}
                            >
                              <Lock className="w-3 h-3" />
                              <span>Sign Up to View</span>
                            </div>
                          )}
                        </div>
                      </div>
                      {!locked ? (
                        <ArrowRight
                          className={`w-4 h-4 shrink-0 ${
                            isWhiteGlass ? 'text-amber-700' : 'text-amber-400'
                          }`}
                        />
                      ) : (
                        <Lock
                          className={`w-4 h-4 shrink-0 ${
                            isWhiteGlass ? 'text-amber-700' : 'text-amber-400/80'
                          }`}
                        />
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Theme Switcher, Language Switcher, Install Mobile App + Compliance Link */}
          <div
            className={`pt-2 border-t space-y-2.5 ${
              isWhiteGlass ? 'border-slate-200/90' : 'border-slate-800/80'
            }`}
          >
            <div className="flex items-center justify-between gap-2 px-1">
              <span
                className={`text-xs font-medium ${isWhiteGlass ? 'text-slate-700' : 'text-slate-400'}`}
              >
                Language
              </span>
              <LanguageSwitcher variant={isWhiteGlass ? 'light' : 'dark'} compact />
            </div>
            <ThemeSwitcher variant="drawer" />
            <PWAInstallButton variant="drawer" companyName={companyName} />
            <button
              type="button"
              onClick={() => handleNavigateFromDrawer('terms')}
              className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl border text-left text-xs font-medium transition-colors cursor-pointer ${
                activeSection === 'terms'
                  ? isWhiteGlass
                    ? 'bg-amber-100/85 border-amber-400/60 text-slate-950 font-semibold'
                    : 'bg-amber-500/15 border-amber-500/50 text-amber-200'
                  : isWhiteGlass
                    ? 'border-transparent text-slate-700 hover:bg-white/80 hover:text-slate-950'
                    : 'border-transparent text-slate-400 hover:bg-slate-900/80 hover:text-slate-200'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <FileText className="w-4 h-4" />
                <span>Terms &amp; Compliance Policy</span>
              </span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Slide Bar Bottom Auth / Vault Actions */}
        <div
          className={`p-5 border-t space-y-2.5 ${
            isWhiteGlass
              ? 'border-slate-200/90 bg-white/80'
              : 'border-slate-800/90 bg-[#080A0F]'
          }`}
        >
          {isSignedIn && onOpenDashboard ? (
            <div className="space-y-2">
              {isMentor && onOpenMentorDashboard && (
                <button
                  type="button"
                  onClick={() => {
                    setSlideBarOpen(false);
                    onOpenMentorDashboard();
                  }}
                  className={`w-full py-2.5 px-4 rounded-xl border text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                    isWhiteGlass
                      ? 'wg-neu-button text-slate-900 hover:text-amber-800'
                      : 'border-amber-500/50 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200'
                  }`}
                >
                  <span>Open Mentor Dashboard</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setSlideBarOpen(false);
                  onOpenDashboard();
                }}
                className="w-full py-2.5 px-4 rounded-xl wg-gold-button text-slate-950 text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <span>Open Vault Dashboard</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setSlideBarOpen(false);
                  onOpenSignIn();
                }}
                className={`py-2.5 px-3 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                  isWhiteGlass
                    ? 'wg-neu-button text-slate-800 hover:text-slate-950'
                    : 'border-amber-500/40 bg-slate-900 hover:bg-slate-800 text-amber-200'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setSlideBarOpen(false);
                  onOpenRegister();
                }}
                className="py-2.5 px-3 rounded-xl wg-gold-button text-slate-950 text-xs font-bold transition-colors cursor-pointer"
              >
                Sign Up (KYC)
              </button>
            </div>
          )}
        </div>
      </aside>
    </>
  );
};
