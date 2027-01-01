/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { AdminRouteGate } from './components/AdminRouteGate';
import { AiRobotBackdrop } from './components/AiRobotBackdrop';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FrontPage } from './components/FrontPage';
import { MentorDashboard } from './components/MentorDashboard';
import { Navbar } from './components/Navbar';
import { UserVaultDashboard } from './components/UserVaultDashboard';
import { FooterSystemStatusWidget } from './components/FooterSystemStatusWidget';
import { GlobalQuickEditOverlay } from './components/GlobalQuickEditOverlay';
import {
  HolographicCountdownModal,
  LaunchCountdownTicker,
} from './components/LaunchCountdownSystem';
import { OfflineIndicator } from './components/PWAInstallButton';
import { LanguageProvider } from './context/LanguageContext';
import { PlatformProvider, usePlatform } from './context/PlatformContext';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { NavSection } from './types/platform';
import {
  exitSuperAdminRouteUrl,
  isLegacyAdminUrl,
  isSuperAdminRouteUrl,
  stripLegacyAdminUrl,
} from './utils/adminRoute';

function checkIsMentorRoute(): boolean {
  const path = window.location.pathname.replace(/\/+$/, '');
  const hash = window.location.hash.replace(/\/+$/, '');
  return path === '/mentor' || path.endsWith('/mentor') || hash === '#/mentor';
}

function checkIsTermsRoute(): boolean {
  const path = window.location.pathname.replace(/\/+$/, '');
  const hash = window.location.hash.replace(/\/+$/, '');
  return path === '/terms' || path.endsWith('/terms') || hash === '#/terms';
}

const AppRouter: React.FC = () => {
  const { authUser, userProfile, authReady, platformConfig } = usePlatform();
  const { isWhiteGlass } = useTheme();
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(() => {
    if (isLegacyAdminUrl()) {
      stripLegacyAdminUrl();
      return false;
    }
    return isSuperAdminRouteUrl();
  });
  const [activeSection, setActiveSection] = useState<NavSection>(() =>
    checkIsTermsRoute() ? 'terms' : 'home'
  );
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [authGateNotice, setAuthGateNotice] = useState<string | null>(null);
  const [showHomeView, setShowHomeView] = useState<boolean>(() => checkIsTermsRoute());
  const [dashTargetTab, setDashTargetTab] = useState<
    'dashboard' | 'forex-market' | 'pump-fun' | 'meme-launchpad' | 'booster'
  >('dashboard');
  const [dashboardMode, setDashboardMode] = useState<'client' | 'mentor'>(() =>
    checkIsMentorRoute() ? 'mentor' : 'client'
  );
  const [countdownModalOpen, setCountdownModalOpen] = useState(false);

  const clearMentorRouteFromUrl = () => {
    if (window.location.hash.replace(/\/+$/, '') === '#/mentor') {
      window.location.hash = '';
    }
    const cleanPath = window.location.pathname.replace(/\/+$/, '');
    if (cleanPath === '/mentor' || cleanPath.endsWith('/mentor')) {
      const nextPath = cleanPath.replace(/\/mentor$/, '') || '/';
      window.history.replaceState({}, '', nextPath.endsWith('/') ? nextPath : `${nextPath}/`);
    }
  };

  useEffect(() => {
    const syncRoute = () => {
      if (isLegacyAdminUrl()) {
        stripLegacyAdminUrl();
        setIsAdminRoute(false);
        setActiveSection('home');
        setShowHomeView(true);
        return;
      }
      setIsAdminRoute(isSuperAdminRouteUrl());
      if (checkIsMentorRoute()) {
        setDashboardMode('mentor');
        setShowHomeView(false);
      }
      if (checkIsTermsRoute()) {
        setActiveSection('terms');
        setShowHomeView(true);
      }
    };
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, []);

  useEffect(() => {
    if (!authUser) {
      setShowHomeView(false);
      setDashTargetTab('dashboard');
      setDashboardMode('client');
      clearMentorRouteFromUrl();
    } else {
      setAuthGateNotice(null);
    }
  }, [authUser]);

  // Hard security guard: immediately eject non-mentor or revoked accounts from Mentor Dashboard
  useEffect(() => {
    if (userProfile && !userProfile.isMentor && dashboardMode === 'mentor') {
      setDashboardMode('client');
      clearMentorRouteFromUrl();
    }
  }, [userProfile, dashboardMode]);

  const openMentorDashboard = () => {
    if (!userProfile?.isMentor) return;
    setDashboardMode('mentor');
    setShowHomeView(false);
    if (window.location.hash !== '#/mentor') {
      window.location.hash = '#/mentor';
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const switchToClientVault = () => {
    setDashboardMode('client');
    setShowHomeView(false);
    clearMentorRouteFromUrl();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const exitAdminRoute = (openPublicHome = false) => {
    exitSuperAdminRouteUrl();
    setIsAdminRoute(false);
    if (openPublicHome) {
      setActiveSection('home');
      setShowHomeView(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  useEffect(() => {
    if (authReady) {
      window.hideAlphatrdxSplash?.();
    }
  }, [authReady]);

  if (isAdminRoute) {
    return (
      <>
        <AiRobotBackdrop forceObsidian />
        <AdminRouteGate onExitAdmin={exitAdminRoute} />
        <OfflineIndicator />
      </>
    );
  }

  if (!authReady) {
    return (
      <div
        className={`min-h-screen ${isWhiteGlass ? 'bg-[#EEF2F7]' : 'bg-[#050811]'}`}
        aria-busy="true"
      />
    );
  }

  if (authUser && !showHomeView) {
    if (dashboardMode === 'mentor' && userProfile?.isMentor) {
      return (
        <>
          <AiRobotBackdrop forceObsidian />
          <MentorDashboard
            onSwitchToClientVault={switchToClientVault}
            onOpenHomePage={() => {
              setActiveSection('home');
              setShowHomeView(true);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
          <OfflineIndicator />
          <GlobalQuickEditOverlay isAdminRoute={false} />
        </>
      );
    }

    return (
      <>
        <AiRobotBackdrop forceObsidian />
        <UserVaultDashboard
          initialSection={dashTargetTab}
          onOpenMentorDashboard={userProfile?.isMentor ? openMentorDashboard : undefined}
          onOpenHomePage={(section = 'home') => {
            setActiveSection(section);
            setShowHomeView(true);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
        <OfflineIndicator />
        <GlobalQuickEditOverlay isAdminRoute={false} />
      </>
    );
  }

  const openDedicatedAuth = (mode: 'signin' | 'signup') => {
    setAuthGateNotice(null);
    setAuthMode(mode);
    setActiveSection('auth');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectSection = (section: NavSection) => {
    const modCtrl = platformConfig.moduleControls;
    if (section === 'ai-trading' && modCtrl?.aiTradingEnabled === false) {
      setAuthGateNotice('AI Trading Desk is temporarily disabled for maintenance by administration.');
      setActiveSection('home');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (section === 'forex' && modCtrl?.forexMarketEnabled === false) {
      setAuthGateNotice('Forex Market & Copy Trade is temporarily disabled for maintenance by administration.');
      setActiveSection('home');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (section === 'pump-fun' && modCtrl?.coinMiningEnabled === false) {
      setAuthGateNotice(`${platformConfig.pumpFunToken.name} Coin & Mining is temporarily disabled for maintenance by administration.`);
      setActiveSection('home');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const requireSignup = modCtrl?.requireSignupForTradingModules !== false;
    const gatedSections: NavSection[] = ['ai-trading', 'forex', 'pump-fun'];
    if (requireSignup && !authUser && gatedSections.includes(section)) {
      const moduleLabel =
        section === 'ai-trading'
          ? 'AI Trading Desk'
          : section === 'forex'
          ? 'Forex Market & Copy Trade'
          : `${platformConfig.pumpFunToken.name} Coin & Mining`;
      setAuthGateNotice(
        `Complete Sign Up (KYC) or Sign In to unlock ${moduleLabel} and live trading access.`
      );
      setAuthMode('signup');
      setActiveSection('auth');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setAuthGateNotice(null);
    setActiveSection(section);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openDashboardFromHome = (
    targetNav: 'dashboard' | 'forex-market' | 'pump-fun' | 'meme-launchpad' | 'booster' = 'dashboard'
  ) => {
    setDashTargetTab(targetNav);
    setDashboardMode('client');
    clearMentorRouteFromUrl();
    setShowHomeView(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const supportLinks = platformConfig.supportLinks;
  const hasSupportLinks = Boolean(
    supportLinks && (supportLinks.telegramUrl || supportLinks.whatsappUrl || supportLinks.supportEmail)
  );
  const boosterBrandName =
    platformConfig.boosterBrandName?.trim() ||
    platformConfig.boosterConfig?.brandName?.trim() ||
    'ATXBooster';

  const isCountdownBannerVisible = platformConfig.launchCountdownConfig?.enabled !== false;

  const handleReserveNodeFromModal = () => {
    setActiveSection('home');
    setAuthGateNotice(null);
    window.setTimeout(() => {
      const target = document.getElementById('active-launch-nodes');
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }, 60);
  };

  return (
    <div
      className={`relative min-h-screen flex flex-col ${
        isWhiteGlass ? 'text-slate-900 wg-scope' : 'text-slate-100'
      }`}
    >
      <AiRobotBackdrop />
      <LaunchCountdownTicker
        config={platformConfig.launchCountdownConfig}
        onOpenModal={() => setCountdownModalOpen(true)}
      />
      <Navbar
        companyName={platformConfig.companyName}
        coinName={platformConfig.pumpFunToken.name}
        boosterName={boosterBrandName}
        activeSection={activeSection}
        authMode={authMode}
        onSelectSection={handleSelectSection}
        onOpenSignIn={() => openDedicatedAuth('signin')}
        onOpenRegister={() => openDedicatedAuth('signup')}
        globalPaused={platformConfig.globalPaused}
        isSignedIn={Boolean(authUser)}
        isMentor={Boolean(userProfile?.isMentor)}
        requireSignupForModules={platformConfig.moduleControls?.requireSignupForTradingModules !== false}
        moduleControls={platformConfig.moduleControls}
        exchangerConfig={platformConfig.exchangerConfig}
        onOpenDashboard={() => openDashboardFromHome('dashboard')}
        onOpenMentorDashboard={userProfile?.isMentor ? openMentorDashboard : undefined}
        hasTopBanner={isCountdownBannerVisible}
      />
      <OfflineIndicator />
      <div className="relative z-10 flex-1">
        <FrontPage
          activeSection={activeSection}
          onSelectSection={handleSelectSection}
          authMode={authMode}
          setAuthMode={setAuthMode}
          onOpenAuth={openDedicatedAuth}
          authGateNotice={authGateNotice}
          onClearAuthNotice={() => setAuthGateNotice(null)}
          onOpenDashboard={authUser ? openDashboardFromHome : undefined}
          onOpenCountdownModal={() => setCountdownModalOpen(true)}
        />
      </div>
      <HolographicCountdownModal
        open={countdownModalOpen}
        onClose={() => setCountdownModalOpen(false)}
        config={platformConfig.launchCountdownConfig}
        onReserveNode={handleReserveNodeFromModal}
      />
      <footer
        className={`relative z-10 border-t py-5 px-4 sm:px-6 text-xs ${
          isWhiteGlass
            ? 'wg-glass-bar border-slate-200/90 text-slate-600'
            : 'glass-obsidian-bar border-amber-400/20 text-slate-400'
        }`}
      >
        <div className="max-w-7xl mx-auto space-y-4">
          <FooterSystemStatusWidget
            globalPaused={platformConfig.globalPaused}
            moduleControls={platformConfig.moduleControls}
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>
                © {new Date().getFullYear()} {platformConfig.companyName} · ALPHATRDX | All-in-one Live Platform for Hybrid Assets • Trading &amp; Digital Xchange.
              </span>
              <button
                type="button"
                onClick={() => handleSelectSection('terms')}
                className={`font-semibold transition-colors underline underline-offset-4 cursor-pointer ${
                  isWhiteGlass
                    ? activeSection === 'terms'
                      ? 'text-amber-700'
                      : 'text-slate-800 hover:text-amber-700'
                    : activeSection === 'terms'
                      ? 'text-amber-300'
                      : 'text-slate-300 hover:text-amber-300'
                }`}
              >
                Terms &amp; Conditions
              </button>
              {hasSupportLinks && (
                <div
                  className={`flex flex-wrap items-center gap-3 pl-2 border-l ${
                    isWhiteGlass ? 'border-slate-300' : 'border-amber-400/20'
                  }`}
                >
                  {supportLinks?.telegramUrl && (
                    <a
                      href={supportLinks.telegramUrl}
                      target="_blank"
                      rel="noreferrer"
                      className={`font-semibold transition-colors ${
                        isWhiteGlass
                          ? 'text-sky-700 hover:text-sky-900'
                          : 'text-sky-300 hover:text-sky-200'
                      }`}
                    >
                      Telegram Support
                    </a>
                  )}
                  {supportLinks?.whatsappUrl && (
                    <a
                      href={supportLinks.whatsappUrl}
                      target="_blank"
                      rel="noreferrer"
                      className={`font-semibold transition-colors ${
                        isWhiteGlass
                          ? 'text-emerald-700 hover:text-emerald-900'
                          : 'text-emerald-300 hover:text-emerald-200'
                      }`}
                    >
                      WhatsApp Desk
                    </a>
                  )}
                  {supportLinks?.supportEmail && (
                    <a
                      href={`mailto:${supportLinks.supportEmail}`}
                      className={`font-semibold transition-colors ${
                        isWhiteGlass
                          ? 'text-amber-700 hover:text-amber-900'
                          : 'text-amber-300 hover:text-amber-200'
                      }`}
                    >
                      {supportLinks.supportEmail}
                    </a>
                  )}
                </div>
              )}
            </div>
            <span className={isWhiteGlass ? 'text-slate-600 font-medium' : ''}>
              Crypto Settlement Only: USDT (TRC20) · USDT (ERC20) · SOL
            </span>
          </div>
        </div>
      </footer>
      <GlobalQuickEditOverlay isAdminRoute={false} />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <LanguageProvider>
          <PlatformProvider>
            <AppRouter />
          </PlatformProvider>
        </LanguageProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
