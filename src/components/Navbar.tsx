import React, { useEffect, useState } from 'react';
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
  Home,
  Layers,
  Lock,
  Menu,
  Newspaper,
  PanelLeft,
  PlayCircle,
  Rocket,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { LanguageSwitcher, useLanguage } from '../context/LanguageContext';
import { ThemeSwitcher } from '../context/ThemeContext';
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

export const Navbar: React.FC<NavbarProps> = ({
  companyName,
  coinName,
  boosterName = 'ATXBooster',
  activeSection,
  authMode = 'signin',
  onSelectSection,
  onOpenSignIn,
  onOpenRegister,
  globalPaused,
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
  const { t } = useLanguage();

  const exchangerBadge = resolveExchangerNavBadge(exchangerConfig);
  const exchangerBadgeClass =
    exchangerBadge.tone === 'live'
      ? 'text-emerald-200 bg-gradient-to-r from-emerald-500/30 via-emerald-400/20 to-teal-500/25 border border-emerald-400/70 shadow-[0_0_12px_rgba(16,185,129,0.5)]'
      : exchangerBadge.tone === 'maintenance'
      ? 'text-rose-200 bg-rose-500/20 border border-rose-400/60'
      : 'text-amber-200 bg-gradient-to-r from-amber-500/25 via-amber-400/20 to-emerald-500/25 border border-amber-400/60 shadow-[0_0_12px_rgba(251,191,36,0.45)]';

  const publicNavItems: {
    id: NavSection;
    label: string;
    topLabel: string;
    Icon: React.ComponentType<{ className?: string }>;
    badge?: string;
    badgeClassName?: string;
    visibilityClass?: string;
  }[] = [
    { id: 'home', label: t('nav.home', 'Home'), topLabel: 'Home', Icon: Home },
    { id: 'plans', label: t('nav.plans', 'Plans'), topLabel: 'Plans', Icon: Layers },
    {
      id: 'exchanger',
      label: 'Exchanger',
      topLabel: 'Exchanger',
      Icon: ArrowLeftRight,
      badge: exchangerBadge.text || undefined,
      badgeClassName: exchangerBadgeClass,
    },
    {
      id: 'virtual-cards',
      label: 'Virtual Cards',
      topLabel: 'Virtual Cards',
      Icon: CreditCard,
      badge: 'COMING SOON',
      badgeClassName:
        'text-amber-100 bg-gradient-to-r from-amber-500/35 via-yellow-400/25 to-emerald-500/35 border border-amber-400/80 shadow-[0_0_16px_rgba(251,191,36,0.65)]',
    },
    {
      id: 'meme-launchpad',
      label: 'Meme Launchpad',
      topLabel: 'Launchpad',
      Icon: Rocket,
      visibilityClass: 'hidden xl:inline-flex',
    },
    {
      id: 'booster',
      label: boosterName,
      topLabel: boosterName,
      Icon: Cpu,
      visibilityClass: 'hidden 2xl:inline-flex',
    },
    {
      id: 'roadmap',
      label: 'Roadmap',
      topLabel: 'Roadmap',
      Icon: Compass,
      visibilityClass: 'hidden 2xl:inline-flex',
    },
    {
      id: 'how-it-works',
      label: t('nav.howItWorks', 'How It Works'),
      topLabel: 'Guide',
      Icon: PlayCircle,
      visibilityClass: 'hidden 2xl:inline-flex',
    },
  ];

  const drawerExtraNavItems: {
    id: NavSection;
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
    badge?: string;
    badgeClassName?: string;
  }[] = [
    { id: 'forex-news', label: t('nav.forexNews', 'Forex News'), Icon: Newspaper },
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

  const isSignInActive = activeSection === 'auth' && authMode === 'signin';
  const isRegisterActive = activeSection === 'auth' && authMode === 'signup';
  const isGatedModuleActive =
    activeSection === 'ai-trading' || activeSection === 'forex' || activeSection === 'pump-fun';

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

  return (
    <>
      <header
        className={`sticky ${
          hasTopBanner ? 'top-11' : 'top-0'
        } z-40 bg-[#080D19]/92 backdrop-blur-xl border-b border-slate-800/80 text-white`}
      >
        <div className="max-w-[1440px] mx-auto px-3 sm:px-5 lg:px-6 h-16 flex items-center justify-between gap-3">
          {/* Left: Slide Bar Trigger + Brand (never shrinks or overlaps) */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setSlideBarOpen(true)}
              aria-label="Open Navigation Menu"
              title="Open Navigation Menu"
              aria-expanded={slideBarOpen}
              className="inline-flex items-center gap-1.5 p-2 sm:px-2.5 lg:p-2 rounded-lg border border-amber-500/35 bg-[#12192B] hover:bg-[#19233D] hover:border-amber-400/65 text-amber-200 hover:text-white text-xs font-semibold transition-colors shrink-0"
            >
              <Menu className="w-4 h-4 text-amber-400" />
              <span className="hidden sm:inline lg:hidden">Menu</span>
            </button>

            <button
              type="button"
              data-edit-kind="branding"
              data-edit-key="brand_logo"
              data-edit-label="Navbar Brand & Logo"
              onClick={() => onSelectSection('home')}
              className="flex items-center gap-2 whitespace-nowrap shrink-0 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded-lg"
            >
              <AlphatradexLogo3D variant="mark" size="sm" companyName={companyName} />
              <span className="font-display font-bold text-sm sm:text-base tracking-tight text-white">
                {companyName}
              </span>
            </button>
          </div>

          {/* Center: Clean Single-Row Core Links */}
          <nav
            aria-label="Primary Navigation"
            className="hidden lg:flex items-center justify-center gap-3.5 xl:gap-5 min-w-0"
          >
            {publicNavItems.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectSection(item.id)}
                  className={`${
                    item.visibilityClass || 'inline-flex'
                  } items-center gap-1.5 text-[13px] xl:text-sm font-medium whitespace-nowrap shrink-0 transition-colors py-1 border-b-2 ${
                    isActive
                      ? 'text-amber-400 border-amber-400'
                      : 'text-slate-300 border-transparent hover:text-white hover:border-slate-600'
                  }`}
                >
                  <span>{item.topLabel}</span>
                  {item.badge && (
                    <span
                      className={`px-1.5 py-0.5 rounded text-[9px] leading-none font-mono font-bold tracking-wider ${
                        item.badgeClassName ||
                        'text-amber-200 bg-gradient-to-r from-amber-500/25 via-amber-400/20 to-emerald-500/25 border border-amber-400/60 shadow-[0_0_12px_rgba(251,191,36,0.45)]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setSlideBarOpen(true)}
              className={`hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                isGatedModuleActive
                  ? 'border-amber-400/70 bg-amber-500/15 text-amber-300'
                  : 'border-slate-700/90 bg-slate-900/75 hover:border-amber-500/50 text-slate-200 hover:text-white'
              }`}
            >
              <PanelLeft className="w-3.5 h-3.5 text-amber-400" />
              <span>AI · FX · Coin</span>
              {requireSignupForModules && !isSignedIn && <Lock className="w-3 h-3 text-amber-400/80" />}
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            </button>
          </nav>

          {/* Right: Theme Switcher, Language Switcher, Status (2xl+), & Auth Actions */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <ThemeSwitcher variant="compact" />
            <LanguageSwitcher variant="dark" compact />

            <span
              className={`hidden 2xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-mono font-semibold whitespace-nowrap shrink-0 border ${
                globalPaused
                  ? 'bg-amber-950/60 text-amber-300 border-amber-700/60'
                  : 'bg-emerald-950/70 text-emerald-300 border-emerald-700/60'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              {globalPaused ? t('nav.deskPaused', 'DESK PAUSED') : t('nav.liveDesk', 'LIVE DESK')}
            </span>

            {isSignedIn && onOpenDashboard ? (
              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                {isMentor && onOpenMentorDashboard && (
                  <button
                    type="button"
                    onClick={onOpenMentorDashboard}
                    className="px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold text-amber-200 border border-amber-500/50 bg-amber-500/15 hover:bg-amber-500/25 transition-colors whitespace-nowrap shrink-0"
                  >
                    Mentor
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenDashboard}
                  className="px-3 sm:px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold text-white bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 transition-colors shadow-sm whitespace-nowrap shrink-0"
                >
                  Dashboard
                </button>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onOpenSignIn}
                  className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 border ${
                    isSignInActive
                      ? 'bg-slate-800 text-amber-300 border-amber-400'
                      : 'text-slate-200 border-slate-700 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  {t('nav.signIn', 'Sign In')}
                </button>

                <button
                  type="button"
                  onClick={onOpenRegister}
                  className={`px-3 sm:px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold text-white transition-colors shadow-sm whitespace-nowrap shrink-0 bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 ${
                    isRegisterActive ? 'ring-2 ring-amber-400/60' : ''
                  }`}
                >
                  {t('nav.register', 'Register')}
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Slide Bar Backdrop */}
      {slideBarOpen && (
        <div
          onClick={() => setSlideBarOpen(false)}
          aria-hidden="true"
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm transition-opacity"
        />
      )}

      {/* Executive Left Slide Bar Drawer */}
      <aside
        aria-label="Portal Navigation Slide Bar"
        className={`fixed inset-y-0 left-0 z-50 w-80 max-w-[86vw] bg-[#080D1A]/98 backdrop-blur-2xl border-r border-amber-500/25 shadow-[20px_0_60px_rgba(0,0,0,0.75)] flex flex-col justify-between transition-transform duration-300 ease-out ${
          slideBarOpen ? 'translate-x-0' : '-translate-x-full pointer-events-none'
        }`}
      >
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Slide Bar Header */}
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-800/90">
            <div className="flex items-center gap-2.5 min-w-0">
              <AlphatradexLogo3D variant="mark" size="md" companyName={companyName} />
              <div className="min-w-0">
                <div className="font-display font-bold text-white text-base truncate">
                  {companyName}
                </div>
                <div className="text-[11px] font-mono text-amber-400/90 truncate">
                  Hybrid Assets · Trading &amp; Digital Xchange
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSlideBarOpen(false)}
              aria-label="Close slide bar"
              className="p-1.5 rounded-lg border border-slate-800 bg-slate-900/90 text-slate-400 hover:text-white hover:border-slate-700 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Public Overview Section */}
          <div className="space-y-1.5">
            <div className="px-2 text-[11px] font-mono uppercase tracking-wider text-slate-400">
              Overview &amp; Packages
            </div>
            {[...publicNavItems, ...drawerExtraNavItems].map(({ id, label, Icon, badge, badgeClassName }) => {
              const isActive = activeSection === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleNavigateFromDrawer(id)}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl border text-left text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-amber-500/15 border-amber-500/50 text-amber-200'
                      : 'bg-transparent border-transparent text-slate-300 hover:bg-slate-900/80 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-amber-400' : 'text-slate-400'}`} />
                    <span className="truncate">{label}</span>
                    {badge && (
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] leading-none font-mono font-bold tracking-wider shrink-0 ${
                          badgeClassName ||
                          'text-amber-200 bg-gradient-to-r from-amber-500/25 via-amber-400/20 to-emerald-500/25 border border-amber-400/60 shadow-[0_0_12px_rgba(251,191,36,0.45)]'
                        }`}
                      >
                        {badge}
                      </span>
                    )}
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                </button>
              );
            })}
          </div>

          {/* Exclusive Trading & Coin Section (Sign Up Required) */}
          <div className="space-y-2 pt-2 border-t border-slate-800/80">
            <div className="px-2 flex items-center justify-between text-[11px] font-mono uppercase tracking-wider">
              <span className="text-amber-400 font-semibold">Trading &amp; Coin Desk</span>
              <span className="text-slate-400">
                {isSignedIn || !requireSignupForModules ? 'Unlocked' : 'Sign Up Required'}
              </span>
            </div>

            <div className="space-y-2">
              {gatedModuleItems.length === 0 ? (
                <div className="p-3 rounded-xl border border-slate-800 bg-slate-900/70 text-xs text-slate-400">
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
                      className={`w-full p-3 rounded-xl border text-left transition-colors flex items-center justify-between gap-3 ${
                        isActive
                          ? 'bg-amber-500/15 border-amber-400/70 text-white'
                          : 'bg-[#0F172A]/85 border-slate-800 hover:border-amber-500/55 text-slate-200 hover:bg-[#141F38]'
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="p-2 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-400 shrink-0 mt-0.5">
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="font-display font-semibold text-sm text-white truncate">
                            {label}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate">{subtitle}</div>
                          {locked && (
                            <div className="inline-flex items-center gap-1 text-[10px] font-mono text-amber-300 mt-1">
                              <Lock className="w-3 h-3" />
                              <span>Sign Up to View</span>
                            </div>
                          )}
                        </div>
                      </div>
                      {!locked ? (
                        <ArrowRight className="w-4 h-4 text-amber-400 shrink-0" />
                      ) : (
                        <Lock className="w-4 h-4 text-amber-400/80 shrink-0" />
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Theme Switcher, Install Mobile App + Compliance Link */}
          <div className="pt-2 border-t border-slate-800/80 space-y-2.5">
            <ThemeSwitcher variant="drawer" />
            <PWAInstallButton variant="drawer" companyName={companyName} />
            <button
              type="button"
              onClick={() => handleNavigateFromDrawer('terms')}
              className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl border text-left text-xs font-medium transition-colors ${
                activeSection === 'terms'
                  ? 'bg-amber-500/15 border-amber-500/50 text-amber-200'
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
        <div className="p-5 border-t border-slate-800/90 bg-[#060A14] space-y-2.5">
          {isSignedIn && onOpenDashboard ? (
            <div className="space-y-2">
              {isMentor && onOpenMentorDashboard && (
                <button
                  type="button"
                  onClick={() => {
                    setSlideBarOpen(false);
                    onOpenMentorDashboard();
                  }}
                  className="w-full py-2.5 px-4 rounded-xl border border-amber-500/50 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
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
                className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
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
                className="py-2.5 px-3 rounded-xl border border-amber-500/40 bg-slate-900 hover:bg-slate-800 text-amber-200 text-xs font-semibold transition-colors"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setSlideBarOpen(false);
                  onOpenRegister();
                }}
                className="py-2.5 px-3 rounded-xl bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white text-xs font-bold transition-colors"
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
