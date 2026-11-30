import React, { useState } from 'react';
import { CheckCircle2, Download, PlusSquare, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'drawer';
  companyName?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'header',
  companyName = 'Alphatrdx.com',
}) => {
  const { canInstall, isInstalled, isIOS, installing, promptInstall } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled) {
    if (variant === 'drawer') {
      return (
        <div className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl border border-emerald-500/30 bg-emerald-950/35 text-xs text-emerald-200">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="truncate">{companyName} App Installed</span>
        </div>
      );
    }
    return null;
  }

  // In compact header, only display when Chromium prompt is ready or on iOS Safari
  if (variant === 'header' && !canInstall && !isIOS) {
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

  return (
    <>
      {variant === 'header' ? (
        <button
          type="button"
          onClick={handleClick}
          disabled={installing}
          title={`Install ${companyName} App`}
          className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border border-emerald-400/45 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 hover:text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
        >
          <Download className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
          <span className="hidden sm:inline">{installing ? 'Installing...' : 'Install App'}</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          disabled={installing}
          className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl border border-emerald-500/35 bg-gradient-to-r from-emerald-500/15 via-teal-500/10 to-amber-500/10 hover:border-emerald-400/60 text-left transition-colors disabled:opacity-60"
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-400/35 flex items-center justify-center text-emerald-300 shrink-0">
              <Smartphone className="w-4 h-4" />
            </span>
            <span className="min-w-0">
              <span className="block text-xs font-semibold text-white truncate">
                {installing ? 'Installing App...' : `Install ${companyName} App`}
              </span>
              <span className="block text-[10px] text-emerald-200/80 truncate">
                {canInstall
                  ? 'One-tap home screen install'
                  : isIOS
                  ? 'Safari · Add to Home Screen'
                  : 'Fast mobile app & offline cache'}
              </span>
            </span>
          </span>
          <Download className="w-4 h-4 text-emerald-300 shrink-0" />
        </button>
      )}

      {showGuideModal && (
        <div
          className="fixed inset-0 z-[80] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowGuideModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-amber-400/35 bg-[#090F1E] p-6 space-y-5 shadow-[0_24px_70px_rgba(0,0,0,0.75)] text-slate-100"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/35 flex items-center justify-center text-amber-300 shrink-0">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-base text-white">
                    Install {companyName} on Home Screen
                  </h3>
                  <p className="text-xs text-slate-400">
                    Launch full-screen with faster asset caching
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                aria-label="Close install instructions"
                className="p-1.5 rounded-lg border border-slate-800 bg-slate-900 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-3 text-xs sm:text-sm text-slate-200">
                <li className="flex items-start gap-3 p-3 rounded-xl border border-white/[0.08] bg-white/[0.02]">
                  <span className="w-6 h-6 rounded-lg bg-amber-500/20 text-amber-300 font-mono font-bold text-xs flex items-center justify-center shrink-0">
                    1
                  </span>
                  <span>
                    Tap the <strong className="text-white inline-flex items-center gap-1"><Share className="w-3.5 h-3.5 text-sky-400" /> Share</strong> button in Safari&apos;s toolbar.
                  </span>
                </li>
                <li className="flex items-start gap-3 p-3 rounded-xl border border-white/[0.08] bg-white/[0.02]">
                  <span className="w-6 h-6 rounded-lg bg-amber-500/20 text-amber-300 font-mono font-bold text-xs flex items-center justify-center shrink-0">
                    2
                  </span>
                  <span>
                    Scroll down and select{' '}
                    <strong className="text-white inline-flex items-center gap-1">
                      <PlusSquare className="w-3.5 h-3.5 text-emerald-400" /> Add to Home Screen
                    </strong>
                    .
                  </span>
                </li>
                <li className="flex items-start gap-3 p-3 rounded-xl border border-white/[0.08] bg-white/[0.02]">
                  <span className="w-6 h-6 rounded-lg bg-amber-500/20 text-amber-300 font-mono font-bold text-xs flex items-center justify-center shrink-0">
                    3
                  </span>
                  <span>
                    Tap <strong className="text-emerald-300">Add</strong> in the top-right corner to launch {companyName} like a native mobile app.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="space-y-3 text-xs sm:text-sm text-slate-200">
                <li className="flex items-start gap-3 p-3 rounded-xl border border-white/[0.08] bg-white/[0.02]">
                  <span className="w-6 h-6 rounded-lg bg-amber-500/20 text-amber-300 font-mono font-bold text-xs flex items-center justify-center shrink-0">
                    1
                  </span>
                  <span>
                    Open your browser menu (<strong className="text-white">⋮</strong> on Chrome/Android or the address-bar install icon on desktop).
                  </span>
                </li>
                <li className="flex items-start gap-3 p-3 rounded-xl border border-white/[0.08] bg-white/[0.02]">
                  <span className="w-6 h-6 rounded-lg bg-amber-500/20 text-amber-300 font-mono font-bold text-xs flex items-center justify-center shrink-0">
                    2
                  </span>
                  <span>
                    Choose <strong className="text-emerald-300">Install App</strong> or{' '}
                    <strong className="text-emerald-300">Add to Home screen</strong>.
                  </span>
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-emerald-500 hover:from-amber-400 hover:to-emerald-400 text-slate-950 font-semibold text-sm transition-colors"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[75] max-w-[92vw] px-4 py-2.5 rounded-xl border border-amber-400/50 bg-[#0B1120]/95 backdrop-blur-xl text-amber-200 text-xs font-medium shadow-[0_14px_40px_rgba(0,0,0,0.65)] flex items-center gap-2.5"
    >
      <WifiOff className="w-4 h-4 text-amber-400 shrink-0" />
      <span>You are offline — cached pages remain available while connection restores.</span>
    </div>
  );
};
