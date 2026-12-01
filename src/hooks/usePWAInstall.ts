import { useCallback, useEffect, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt: () => Promise<void>;
}

declare global {
  interface Window {
    __atxDeferredInstallPrompt?: BeforeInstallPromptEvent | null;
    __atxAppInstalled?: boolean;
  }
  interface WindowEventMap {
    beforeinstallprompt: BeforeInstallPromptEvent;
  }
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const mq = window.matchMedia?.('(display-mode: standalone)').matches;
  const iosStandalone = Boolean(
    (window.navigator as Navigator & { standalone?: boolean }).standalone
  );
  return Boolean(mq || iosStandalone || window.__atxAppInstalled);
}

function detectIOS(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent || '';
  const isAppleMobile = /iPhone|iPad|iPod/i.test(ua);
  const isIPadOS =
    window.navigator.platform === 'MacIntel' && (window.navigator.maxTouchPoints || 0) > 1;
  return isAppleMobile || isIPadOS;
}

function detectAndroid(): boolean {
  if (typeof window === 'undefined') return false;
  return /Android/i.test(window.navigator.userAgent || '');
}

function detectInAppBrowser(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent || '';
  return /FBAN|FBAV|Instagram|Line\/|MicroMessenger|Telegram|WhatsApp|Snapchat|Twitter|wv\)/i.test(
    ua
  );
}

// Shared module-level store so beforeinstallprompt is captured once and never lost
// across route switches, drawer mount/unmount, or login transitions.
let sharedDeferredPrompt: BeforeInstallPromptEvent | null = null;
let sharedIsInstalled = false;
let listenersBound = false;
const subscribers = new Set<() => void>();

function notifySubscribers() {
  subscribers.forEach((cb) => cb());
}

function ensureGlobalListeners() {
  if (typeof window === 'undefined' || listenersBound) return;
  listenersBound = true;

  if (window.__atxDeferredInstallPrompt) {
    sharedDeferredPrompt = window.__atxDeferredInstallPrompt;
  }
  sharedIsInstalled = detectStandalone();

  const handleBeforeInstallPrompt = (e: BeforeInstallPromptEvent) => {
    e.preventDefault();
    sharedDeferredPrompt = e;
    window.__atxDeferredInstallPrompt = e;
    notifySubscribers();
  };

  const handleAppInstalled = () => {
    sharedIsInstalled = true;
    sharedDeferredPrompt = null;
    window.__atxDeferredInstallPrompt = null;
    window.__atxAppInstalled = true;
    notifySubscribers();
  };

  window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
  window.addEventListener('appinstalled', handleAppInstalled);

  const mediaQuery = window.matchMedia?.('(display-mode: standalone)');
  mediaQuery?.addEventListener?.('change', (e: MediaQueryListEvent) => {
    if (e.matches) {
      sharedIsInstalled = true;
      sharedDeferredPrompt = null;
      window.__atxDeferredInstallPrompt = null;
      notifySubscribers();
    }
  });
}

if (typeof window !== 'undefined') {
  ensureGlobalListeners();
}

export function usePWAInstall() {
  ensureGlobalListeners();

  const [, forceUpdate] = useState(0);
  const [isIOS] = useState<boolean>(detectIOS);
  const [isAndroid] = useState<boolean>(detectAndroid);
  const [isInAppBrowser] = useState<boolean>(detectInAppBrowser);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    ensureGlobalListeners();
    // Pick up any prompt captured between module load and mount
    if (window.__atxDeferredInstallPrompt && !sharedDeferredPrompt) {
      sharedDeferredPrompt = window.__atxDeferredInstallPrompt;
      forceUpdate((n) => n + 1);
    }
    const onChange = () => forceUpdate((n) => n + 1);
    subscribers.add(onChange);
    return () => {
      subscribers.delete(onChange);
    };
  }, []);

  const promptInstall = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    const promptEvent = sharedDeferredPrompt || window.__atxDeferredInstallPrompt || null;
    if (!promptEvent) return 'unavailable';

    setInstalling(true);
    try {
      await promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      // Per W3C spec, a BeforeInstallPromptEvent can only be prompted once.
      sharedDeferredPrompt = null;
      window.__atxDeferredInstallPrompt = null;
      if (outcome === 'accepted') {
        sharedIsInstalled = true;
        window.__atxAppInstalled = true;
      }
      notifySubscribers();
      return outcome;
    } catch {
      sharedDeferredPrompt = null;
      window.__atxDeferredInstallPrompt = null;
      notifySubscribers();
      return 'unavailable';
    } finally {
      setInstalling(false);
    }
  }, []);

  const isInstalled = sharedIsInstalled || detectStandalone();
  const canInstall = Boolean(sharedDeferredPrompt) && !isInstalled;

  return {
    canInstall,
    isInstalled,
    isIOS: isIOS && !isInstalled,
    isAndroid: isAndroid && !isInstalled,
    isInAppBrowser,
    installing,
    promptInstall,
  };
}

export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  return isOnline;
}
