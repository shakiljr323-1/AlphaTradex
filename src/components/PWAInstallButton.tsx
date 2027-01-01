import React, { useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  PlusSquare,
  Share,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { useTheme } from '../context/ThemeContext';

interface PWAInstallButtonProps {
  variant?: 'header' | 'drawer';
  companyName?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'header',
  companyName = 'Alphatrdx.com',
}) => {
  const { canInstall, isInstalled, isIOS, isAndroid, isInAppBrowser, installing, promptInstall } =
    usePWAInstall();
  const { isWhiteGlass } = useTheme();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled) {
    if (variant === 'drawer') {
      return (
        <div
          className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-xs font-semibold ${
            isWhiteGlass
              ? 'border-emerald-400/75 bg-emerald-50 text-emerald-900 shadow-sm'
              : 'border-emerald-500/30 bg-emerald-950/35 text-emerald-200'
          }`}
        >
          <CheckCircle2
            className={`w-4 h-4 shrink-0 ${isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'}`}
          />
          <span className="truncate">{companyName} App Installed</span>
        </div>
      );
    }
    return null;
  }

  const handleClick = async () => {
    if (canInstall) {
      const outcome = await promptInstall();
      if (outcome === 'unavailable') {
        setShowGuideModal(true);
      }
      return;
    }
    setShowGuideModal(true);
  };

  const stepCardClass = isWhiteGlass
    ? 'flex items-start gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50 text-slate-800'
    : 'flex items-start gap-3 p-3 rounded-xl border border-white/[0.08] bg-white/[0.02]';
  const stepBadgeClass = isWhiteGlass
    ? 'w-6 h-6 rounded-lg bg-amber-100 border border-amber-300 text-amber-900 font-mono font-bold text-xs flex items-center justify-center shrink-0'
    : 'w-6 h-6 rounded-lg bg-amber-500/20 text-amber-300 font-mono font-bold text-xs flex items-center justify-center shrink-0';
  const strongClass = isWhiteGlass ? 'text-slate-950' : 'text-white';
  const emeraldStrongClass = isWhiteGlass ? 'text-emerald-800' : 'text-emerald-300';

  return (
    <>
      {variant === 'header' ? (
        <button
          type="button"
          onClick={() => void handleClick()}
          disabled={installing}
          title={`Add ${companyName} to Home Screen`}
          className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 ${
            isWhiteGlass
              ? 'border-emerald-500/70 bg-emerald-50 hover:bg-emerald-100 text-emerald-950 shadow-sm'
              : 'border-emerald-400/45 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 hover:text-white'
          }`}
        >
          <Download
            className={`w-3.5 h-3.5 shrink-0 ${isWhiteGlass ? 'text-emerald-700' : 'text-emerald-300'}`}
          />
          <span className="hidden sm:inline">
            {installing ? 'Installing...' : canInstall ? 'Install App' : 'Add to Home'}
          </span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void handleClick()}
          disabled={installing}
          className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl border text-left transition-colors disabled:opacity-60 cursor-pointer ${
            isWhiteGlass
              ? 'border-emerald-500/70 bg-gradient-to-r from-emerald-50 via-white to-amber-50 hover:from-emerald-100 hover:border-emerald-600 shadow-[0_4px_14px_rgba(16,185,129,0.16)]'
              : 'border-emerald-500/35 bg-gradient-to-r from-emerald-500/15 via-teal-500/10 to-amber-500/10 hover:border-emerald-400/60'
          }`}
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <span
              className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${
                isWhiteGlass
                  ? 'bg-emerald-600 border-emerald-700 text-white shadow-sm'
                  : 'bg-emerald-500/20 border-emerald-400/35 text-emerald-300'
              }`}
            >
              <Smartphone className="w-4 h-4" />
            </span>
            <span className="min-w-0">
              <span
                className={`block text-xs font-bold truncate ${
                  isWhiteGlass ? 'text-slate-950' : 'text-white'
                }`}
              >
                {installing ? 'Installing App...' : `Add ${companyName} to Home`}
              </span>
              <span
                className={`block text-[10px] font-medium truncate ${
                  isWhiteGlass ? 'text-emerald-800' : 'text-emerald-200/80'
                }`}
              >
                {canInstall
                  ? 'One-tap native install ready'
                  : isIOS
                  ? 'Safari · Add to Home Screen'
                  : isAndroid
                  ? 'Chrome · Install / Add to Home'
                  : 'Install as desktop or mobile app'}
              </span>
            </span>
          </span>
          <Download
            className={`w-4 h-4 shrink-0 ${isWhiteGlass ? 'text-emerald-700' : 'text-emerald-300'}`}
          />
        </button>
      )}

      {showGuideModal && (
        <div
          className={`fixed inset-0 z-[90] backdrop-blur-sm flex items-center justify-center p-4 ${
            isWhiteGlass ? 'bg-slate-900/45' : 'bg-black/75'
          }`}
          onClick={() => setShowGuideModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md rounded-2xl border p-6 space-y-5 ${
              isWhiteGlass
                ? 'border-slate-300 bg-white text-slate-900 shadow-[0_24px_70px_rgba(15,23,42,0.22)]'
                : 'border-amber-400/35 bg-[#090F1E] text-slate-100 shadow-[0_24px_70px_rgba(0,0,0,0.75)]'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                    isWhiteGlass
                      ? 'bg-amber-50 border-amber-300 text-amber-700'
                      : 'bg-amber-500/15 border-amber-400/35 text-amber-300'
                  }`}
                >
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <h3 className={`font-display font-bold text-base ${strongClass}`}>
                    Add {companyName} to Home Screen
                  </h3>
                  <p className={`text-xs ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
                    Launch full-screen with faster asset caching
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                aria-label="Close install instructions"
                className={`p-1.5 rounded-lg border transition-colors ${
                  isWhiteGlass
                    ? 'border-slate-300 bg-slate-100 text-slate-700 hover:text-slate-950 hover:bg-slate-200'
                    : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isInAppBrowser && (
              <div
                className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 leading-relaxed ${
                  isWhiteGlass
                    ? 'border-amber-400 bg-amber-50 text-amber-950'
                    : 'border-amber-500/40 bg-amber-950/40 text-amber-200'
                }`}
              >
                <ExternalLink
                  className={`w-4 h-4 shrink-0 mt-0.5 ${isWhiteGlass ? 'text-amber-700' : 'text-amber-400'}`}
                />
                <span>
                  You are inside an in-app browser (e.g. Facebook, Messenger, Telegram, or WhatsApp).
                  Tap the top-right menu and choose <strong className={strongClass}>Open in Chrome</strong>{' '}
                  or <strong className={strongClass}>Open in Safari</strong> first to add the app to your Home Screen.
                </span>
              </div>
            )}

            {isIOS ? (
              <ol className={`space-y-3 text-xs sm:text-sm ${isWhiteGlass ? 'text-slate-700' : 'text-slate-200'}`}>
                <li className={stepCardClass}>
                  <span className={stepBadgeClass}>1</span>
                  <span>
                    Open this site in <strong className={strongClass}>Safari</strong> and tap the{' '}
                    <strong className={`${strongClass} inline-flex items-center gap-1`}>
                      <Share className={`w-3.5 h-3.5 ${isWhiteGlass ? 'text-sky-700' : 'text-sky-400'}`} /> Share
                    </strong>{' '}
                    button in Safari&apos;s bottom toolbar.
                  </span>
                </li>
                <li className={stepCardClass}>
                  <span className={stepBadgeClass}>2</span>
                  <span>
                    Scroll down and select{' '}
                    <strong className={`${strongClass} inline-flex items-center gap-1`}>
                      <PlusSquare className={`w-3.5 h-3.5 ${isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'}`} /> Add to Home Screen
                    </strong>
                    .
                  </span>
                </li>
                <li className={stepCardClass}>
                  <span className={stepBadgeClass}>3</span>
                  <span>
                    Tap <strong className={emeraldStrongClass}>Add</strong> in the top-right corner to
                    launch {companyName} like a native mobile app.
                  </span>
                </li>
              </ol>
            ) : isAndroid ? (
              <ol className={`space-y-3 text-xs sm:text-sm ${isWhiteGlass ? 'text-slate-700' : 'text-slate-200'}`}>
                <li className={stepCardClass}>
                  <span className={stepBadgeClass}>1</span>
                  <span>
                    Open <strong className={strongClass}>Chrome</strong> and tap the{' '}
                    <strong className={strongClass}>⋮</strong> menu icon in the top-right corner.
                  </span>
                </li>
                <li className={stepCardClass}>
                  <span className={stepBadgeClass}>2</span>
                  <span>
                    Tap <strong className={emeraldStrongClass}>Add to Home screen</strong> or{' '}
                    <strong className={emeraldStrongClass}>Install app</strong>.
                  </span>
                </li>
                <li className={stepCardClass}>
                  <span className={stepBadgeClass}>3</span>
                  <span>
                    Confirm <strong className={emeraldStrongClass}>Install</strong> — the {companyName}{' '}
                    icon will appear directly on your home screen.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className={`space-y-3 text-xs sm:text-sm ${isWhiteGlass ? 'text-slate-700' : 'text-slate-200'}`}>
                <li className={stepCardClass}>
                  <span className={stepBadgeClass}>1</span>
                  <span>
                    Click the <strong className={strongClass}>Install</strong> icon in your browser
                    address bar (or open the <strong className={strongClass}>⋮</strong> browser menu).
                  </span>
                </li>
                <li className={stepCardClass}>
                  <span className={stepBadgeClass}>2</span>
                  <span>
                    Choose <strong className={emeraldStrongClass}>Install {companyName}</strong> or{' '}
                    <strong className={emeraldStrongClass}>Save and Share → Install page as app</strong>.
                  </span>
                </li>
              </ol>
            )}

            <div className="flex items-center gap-2.5">
              {canInstall && (
                <button
                  type="button"
                  disabled={installing}
                  onClick={async () => {
                    const res = await promptInstall();
                    if (res === 'accepted') setShowGuideModal(false);
                  }}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm transition-colors"
                >
                  {installing ? 'Installing...' : 'Install Now'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className={`${
                  canInstall ? 'px-4' : 'w-full'
                } py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-emerald-500 hover:from-amber-400 hover:to-emerald-400 text-slate-950 font-semibold text-sm transition-colors`}
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const { isWhiteGlass } = useTheme();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-4 left-1/2 -translate-x-1/2 z-[75] max-w-[92vw] px-4 py-2.5 rounded-xl border backdrop-blur-xl text-xs font-semibold flex items-center gap-2.5 ${
        isWhiteGlass
          ? 'border-amber-500/75 bg-amber-50/95 text-amber-950 shadow-[0_14px_32px_rgba(15,23,42,0.18)]'
          : 'border-amber-400/50 bg-[#0B1120]/95 text-amber-200 shadow-[0_14px_40px_rgba(0,0,0,0.65)]'
      }`}
    >
      <WifiOff className={`w-4 h-4 shrink-0 ${isWhiteGlass ? 'text-amber-700' : 'text-amber-400'}`} />
      <span>You are offline — cached pages remain available while connection restores.</span>
    </div>
  );
};
