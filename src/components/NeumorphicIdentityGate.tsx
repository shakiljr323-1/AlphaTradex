import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Cpu,
  KeyRound,
  Layers,
  Lock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Unlock,
} from 'lucide-react';
import { ThemeSwitcher, useTheme } from '../context/ThemeContext';
import { NavSection } from '../types/platform';

const DEMO_OTP = '482910';
const INITIAL_TIMER_SECONDS = 120;

interface MarketPreviewAsset {
  symbol: string;
  name: string;
  category: 'crypto' | 'forex' | 'metals';
  price: number;
  decimals: number;
  change24h: number;
  volume: string;
  spark: number[];
}

const INITIAL_MARKETS: MarketPreviewAsset[] = [
  {
    symbol: 'BTC/USDT',
    name: 'Bitcoin Perpetual',
    category: 'crypto',
    price: 96482.4,
    decimals: 2,
    change24h: 3.42,
    volume: '$2.84B',
    spark: [34, 38, 36, 44, 49, 47, 56, 62, 60, 71],
  },
  {
    symbol: 'ETH/USDT',
    name: 'Ethereum Spot',
    category: 'crypto',
    price: 3684.15,
    decimals: 2,
    change24h: 2.18,
    volume: '$1.42B',
    spark: [42, 41, 45, 48, 46, 52, 55, 58, 57, 63],
  },
  {
    symbol: 'SOL/USDT',
    name: 'Solana Liquidity',
    category: 'crypto',
    price: 238.74,
    decimals: 2,
    change24h: 5.64,
    volume: '$918M',
    spark: [28, 31, 35, 33, 42, 49, 53, 59, 66, 74],
  },
  {
    symbol: 'EUR/USD',
    name: 'Euro / US Dollar',
    category: 'forex',
    price: 1.0846,
    decimals: 4,
    change24h: 0.34,
    volume: '$4.12B',
    spark: [48, 49, 47, 50, 52, 51, 53, 54, 53, 56],
  },
  {
    symbol: 'GBP/USD',
    name: 'British Pound FX',
    category: 'forex',
    price: 1.2718,
    decimals: 4,
    change24h: -0.19,
    volume: '$2.65B',
    spark: [58, 56, 57, 54, 55, 52, 53, 51, 50, 49],
  },
  {
    symbol: 'XAU/USD',
    name: 'Spot Gold Bullion',
    category: 'metals',
    price: 2742.85,
    decimals: 2,
    change24h: 1.26,
    volume: '$3.08B',
    spark: [40, 43, 42, 46, 50, 52, 54, 57, 61, 65],
  },
];

interface NeumorphicIdentityGateProps {
  companyName: string;
  isSignedIn: boolean;
  onSelectSection: (section: NavSection) => void;
  onOpenAuth: (mode: 'signin' | 'signup') => void;
  onOpenDashboard?: (
    targetNav?: 'dashboard' | 'forex-market' | 'pump-fun' | 'meme-launchpad' | 'booster'
  ) => void;
}

const MiniSparkline: React.FC<{ points: number[]; positive: boolean }> = ({
  points,
  positive,
}) => {
  const max = Math.max(...points);
  const min = Math.min(...points);
  const range = Math.max(1, max - min);
  const coords = points
    .map((p, idx) => {
      const x = (idx / (points.length - 1)) * 68;
      const y = 22 - ((p - min) / range) * 18;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg width="68" height="24" viewBox="0 0 68 24" className="overflow-visible shrink-0" aria-hidden="true">
      <polyline
        fill="none"
        stroke={positive ? '#10B981' : '#F43F5E'}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords}
      />
    </svg>
  );
};

export const NeumorphicIdentityGate: React.FC<NeumorphicIdentityGateProps> = ({
  companyName,
  isSignedIn,
  onSelectSection,
  onOpenAuth,
  onOpenDashboard,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const { isWhiteGlass } = useTheme();
  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [activeSlot, setActiveSlot] = useState<number>(0);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [shakeTick, setShakeTick] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(INITIAL_TIMER_SECONDS);
  const [resendNotice, setResendNotice] = useState<string | null>(null);
  const [demoFilledFlash, setDemoFilledFlash] = useState(false);

  // Interactive Vault & Market Preview states
  const [marketCategory, setMarketCategory] = useState<'all' | 'crypto' | 'forex' | 'metals'>('all');
  const [markets, setMarkets] = useState<MarketPreviewAsset[]>(INITIAL_MARKETS);
  const [vaultLiquidity, setVaultLiquidity] = useState(148920.5);

  // Subtle 3D tilt for the sculpted padlock tile
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  // Countdown timer for OTP expiration (02:00)
  useEffect(() => {
    if (isUnlocked) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isUnlocked]);

  // Live ticking prices inside the unlocked ALPHATRDX Vault & Market Preview
  useEffect(() => {
    if (!isUnlocked) return;
    const tick = window.setInterval(() => {
      setMarkets((prev) =>
        prev.map((asset) => {
          const factor =
            asset.category === 'forex'
              ? 0.00025
              : asset.category === 'metals'
              ? 0.0004
              : 0.0009;
          const delta = (Math.random() - 0.485) * asset.price * factor;
          const nextPrice = Math.max(0.0001, asset.price + delta);
          const nextChange = Number((asset.change24h + (delta / asset.price) * 100).toFixed(2));
          const nextSpark = [
            ...asset.spark.slice(1),
            Math.max(18, Math.min(82, asset.spark[asset.spark.length - 1] + (delta >= 0 ? 2.5 : -2.5))),
          ];
          return {
            ...asset,
            price: nextPrice,
            change24h: nextChange,
            spark: nextSpark,
          };
        })
      );
      setVaultLiquidity((prev) => Number((prev + (Math.random() - 0.44) * 18.5).toFixed(2)));
    }, 2400);
    return () => window.clearInterval(tick);
  }, [isUnlocked]);

  const filledCount = digits.filter(Boolean).length;
  const codeString = digits.join('');
  const isCodeComplete = filledCount === 6;

  const formattedTimer = useMemo(() => {
    const mins = Math.floor(secondsLeft / 60);
    const secs = secondsLeft % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }, [secondsLeft]);

  const filteredMarkets = useMemo(() => {
    if (marketCategory === 'all') return markets;
    return markets.filter((m) => m.category === marketCategory);
  }, [markets, marketCategory]);

  const handleDigitChange = (index: number, rawValue: string) => {
    const clean = rawValue.replace(/\D/g, '');
    setErrorMsg(null);

    if (!clean) {
      const next = [...digits];
      next[index] = '';
      setDigits(next);
      return;
    }

    // Support pasting or typing multiple characters into a single slot
    if (clean.length > 1) {
      const next = [...digits];
      for (let i = 0; i < clean.length && index + i < 6; i++) {
        next[index + i] = clean[i];
      }
      setDigits(next);
      const focusIdx = Math.min(5, index + clean.length);
      setActiveSlot(focusIdx);
      inputRefs.current[focusIdx]?.focus();
      return;
    }

    const next = [...digits];
    next[index] = clean[0];
    setDigits(next);

    if (index < 5) {
      setActiveSlot(index + 1);
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      setErrorMsg(null);
      if (digits[index]) {
        const next = [...digits];
        next[index] = '';
        setDigits(next);
      } else if (index > 0) {
        const next = [...digits];
        next[index - 1] = '';
        setDigits(next);
        setActiveSlot(index - 1);
        inputRefs.current[index - 1]?.focus();
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      setActiveSlot(index - 1);
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      e.preventDefault();
      setActiveSlot(index + 1);
      inputRefs.current[index + 1]?.focus();
    } else if (e.key === 'Enter' && isCodeComplete) {
      e.preventDefault();
      handleVerifySubmit();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    setErrorMsg(null);
    const next = ['', '', '', '', '', ''];
    for (let i = 0; i < pasted.length; i++) {
      next[i] = pasted[i];
    }
    setDigits(next);
    const focusIdx = Math.min(5, pasted.length);
    setActiveSlot(focusIdx);
    inputRefs.current[focusIdx]?.focus();
  };

  const handleApplyDemoOtp = () => {
    setErrorMsg(null);
    setDigits(DEMO_OTP.split(''));
    setActiveSlot(5);
    setDemoFilledFlash(true);
    window.setTimeout(() => setDemoFilledFlash(false), 1400);
    inputRefs.current[5]?.focus();
  };

  const handleVerifySubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isVerifying) return;
    if (codeString.length < 6) {
      setErrorMsg('Please enter all 6 digits of your verification code.');
      setShakeTick((t) => t + 1);
      return;
    }

    setIsVerifying(true);
    setErrorMsg(null);

    window.setTimeout(() => {
      setIsVerifying(false);
      if (codeString === DEMO_OTP) {
        setIsUnlocked(true);
      } else {
        setErrorMsg(`Invalid verification code. Use Demo OTP: ${DEMO_OTP} to unlock.`);
        setShakeTick((t) => t + 1);
      }
    }, 360);
  };

  const handleResendCode = () => {
    setSecondsLeft(INITIAL_TIMER_SECONDS);
    setErrorMsg(null);
    setResendNotice(`Fresh 2FA hardware token dispatched · Demo OTP: ${DEMO_OTP}`);
    window.setTimeout(() => setResendNotice(null), 4000);
  };

  const handleRelockVault = () => {
    setIsUnlocked(false);
    setDigits(['', '', '', '', '', '']);
    setErrorMsg(null);
    setSecondsLeft(INITIAL_TIMER_SECONDS);
    setActiveSlot(0);
    window.setTimeout(() => {
      inputRefs.current[0]?.focus();
    }, 120);
  };

  const handlePadlockMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (prefersReducedMotion) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ rx: -y * 10, ry: x * 10 });
  };

  const ledColor = errorMsg
    ? '#F43F5E'
    : isUnlocked
    ? '#10B981'
    : '#FBBF24';

  return (
    <section
      id="alpha-identity-gate"
      aria-label="ALPHATRDX Security and Identity Verification Gate"
      className={`relative rounded-[2rem] px-4 py-10 sm:px-8 sm:py-12 md:py-14 overflow-hidden font-portal ${
        isWhiteGlass
          ? 'wg-glass-panel'
          : 'obsidian-spotlight-canvas border border-amber-400/15 shadow-[0_28px_80px_rgba(0,0,0,0.72)]'
      }`}
    >
      {/* Subtle Ambient Light Bloom */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[560px] h-[340px] rounded-full blur-3xl ${
          isWhiteGlass ? 'opacity-55' : 'opacity-35'
        }`}
        style={{
          background: isWhiteGlass
            ? 'radial-gradient(circle, rgba(255, 255, 255, 0.95) 0%, rgba(251, 191, 36, 0.14) 52%, transparent 78%)'
            : 'radial-gradient(circle, rgba(245, 158, 11, 0.24) 0%, rgba(251, 191, 36, 0.06) 48%, transparent 75%)',
        }}
      />

      {/* Quiet Portal Masthead + Theme Switcher + Clickable Demo OTP Hint Pill */}
      <div className="relative z-10 max-w-3xl mx-auto mb-7 flex flex-wrap items-center justify-between gap-3">
        <div
          className={`flex items-center gap-2.5 text-xs ${
            isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
          }`}
        >
          <span
            className={`font-semibold tracking-[0.18em] uppercase ${
              isWhiteGlass ? 'text-amber-700' : 'text-amber-300'
            }`}
          >
            {companyName}
          </span>
          <span aria-hidden="true" className={isWhiteGlass ? 'text-slate-400' : 'text-slate-600'}>
            ·
          </span>
          <span className={`font-mono ${isWhiteGlass ? 'text-slate-700' : 'text-slate-400'}`}>
            alphatrdx.com
          </span>
          <span
            aria-hidden="true"
            className={`hidden sm:inline ${isWhiteGlass ? 'text-slate-400' : 'text-slate-600'}`}
          >
            ·
          </span>
          <span className={`hidden sm:inline ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
            Web3, Crypto &amp; Forex Custody
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ThemeSwitcher variant="compact" />
          <button
            type="button"
            onClick={handleApplyDemoOtp}
            className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[11px] font-mono font-medium transition-colors cursor-pointer ${
              isWhiteGlass
                ? 'wg-neu-button text-slate-800 hover:text-amber-800'
                : 'bg-[#12151E]/95 border border-amber-400/25 hover:border-amber-400/60 text-amber-200/95 shadow-[-3px_-3px_8px_rgba(255,255,255,0.03),4px_4px_12px_rgba(0,0,0,0.7)]'
            }`}
            title="Click to auto-fill Demo OTP"
          >
            <KeyRound
              className={`w-3.5 h-3.5 shrink-0 ${isWhiteGlass ? 'text-amber-700' : 'text-amber-400'}`}
            />
            <span>Demo OTP: {DEMO_OTP}</span>
            <span
              className={`text-[10px] font-sans font-semibold ${
                isWhiteGlass ? 'text-amber-700' : 'text-amber-400/90'
              }`}
            >
              {demoFilledFlash ? 'Filled ✓' : 'Auto-fill'}
            </span>
          </button>
        </div>
      </div>

      {/* CENTERPIECE SPLIT CARD: 3D Neumorphic "Verify Your Identity" Gate */}
      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className={`relative z-10 mx-auto max-w-3xl rounded-3xl p-6 sm:p-8 md:p-10 grid md:grid-cols-2 gap-8 items-center ${
          isWhiteGlass ? 'wg-neu-card' : 'neu-obsidian-card'
        }`}
      >
        {/* LEFT COLUMN — Sculpted 3D Padlock Illustration */}
        <div
          onMouseMove={handlePadlockMove}
          onMouseLeave={() => setTilt({ rx: 0, ry: 0 })}
          style={{
            transform: `perspective(900px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
            transition: 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
          className={`aspect-square rounded-3xl p-5 sm:p-6 flex flex-col justify-between relative overflow-hidden select-none ${
            isWhiteGlass
              ? 'bg-gradient-to-br from-[#161B26] via-[#0F131C] to-[#090B10] border border-slate-300/60 shadow-[inset_0_1px_0_rgba(255,255,255,0.18),10px_14px_28px_rgba(100,116,139,0.28)]'
              : 'neu-obsidian-tile'
          }`}
        >
          {/* Ambient radial glow inside the 3D tile */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 transition-opacity duration-500"
            style={{
              background: isUnlocked
                ? 'radial-gradient(circle at 50% 46%, rgba(16, 185, 129, 0.16) 0%, rgba(251, 191, 36, 0.08) 42%, transparent 70%)'
                : 'radial-gradient(circle at 50% 46%, rgba(251, 191, 36, 0.12) 0%, rgba(245, 158, 11, 0.03) 45%, transparent 70%)',
            }}
          />

          {/* Top subtle machined micro-header */}
          <div className="relative z-10 flex items-center justify-between text-[10px] font-mono tracking-[0.18em] uppercase text-slate-500">
            <span>VAULT GATE</span>
            <span className="tabular-nums text-amber-400/80">
              {isUnlocked ? 'AUTH · OK' : `${filledCount}/6 DIGITS`}
            </span>
          </div>

          {/* Center Sculpted 3D Metallic-Obsidian & Brushed-Gold Padlock */}
          <div className="relative z-10 flex-1 flex items-center justify-center my-2">
            <svg
              viewBox="0 0 220 220"
              className="w-44 h-44 sm:w-52 sm:h-52 drop-shadow-[0_18px_28px_rgba(0,0,0,0.85)]"
              role="img"
              aria-label={isUnlocked ? 'Unlocked 3D Vault Padlock' : 'Locked 3D Vault Padlock'}
            >
              <defs>
                {/* Brushed titanium-gold metallic shackle gradient */}
                <linearGradient id="atxShackleMetal" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#FDE68A" />
                  <stop offset="28%" stopColor="#D97706" />
                  <stop offset="52%" stopColor="#475569" />
                  <stop offset="78%" stopColor="#1E2433" />
                  <stop offset="100%" stopColor="#FBBF24" />
                </linearGradient>

                {/* Shackle inner specular highlight */}
                <linearGradient id="atxShackleSpecular" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="rgba(255,255,255,0.65)" />
                  <stop offset="100%" stopColor="rgba(255,255,255,0.02)" />
                </linearGradient>

                {/* Obsidian-charcoal 3D padlock body bevel */}
                <linearGradient id="atxLockBody" x1="12%" y1="8%" x2="88%" y2="94%">
                  <stop offset="0%" stopColor="#262C3D" />
                  <stop offset="32%" stopColor="#161A24" />
                  <stop offset="72%" stopColor="#10131C" />
                  <stop offset="100%" stopColor="#090B10" />
                </linearGradient>

                {/* Brushed gold outer rim trim */}
                <linearGradient id="atxGoldTrim" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="rgba(253,230,138,0.65)" />
                  <stop offset="45%" stopColor="rgba(245,158,11,0.22)" />
                  <stop offset="100%" stopColor="rgba(255,255,255,0.08)" />
                </linearGradient>

                {/* Recessed keyhole gradient */}
                <linearGradient id="atxKeyholeRecess" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#05070B" />
                  <stop offset="100%" stopColor="#181D29" />
                </linearGradient>

                {/* Status LED radial glow */}
                <radialGradient id="atxLedHalo" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor={ledColor} stopOpacity="0.9" />
                  <stop offset="45%" stopColor={ledColor} stopOpacity="0.35" />
                  <stop offset="100%" stopColor={ledColor} stopOpacity="0" />
                </radialGradient>
              </defs>

              {/* Subtle recessed neumorphic circular base shadow */}
              <ellipse cx="110" cy="194" rx="58" ry="10" fill="rgba(0,0,0,0.62)" />

              {/* Animated 3D Metallic Shackle (lifts and swings open on unlock) */}
              <motion.g
                initial={false}
                animate={
                  isUnlocked
                    ? { y: -18, rotate: -18, originX: '74px', originY: '98px' }
                    : { y: 0, rotate: 0, originX: '74px', originY: '98px' }
                }
                transition={{ type: 'spring', stiffness: 240, damping: 18 }}
              >
                {/* Outer shackle depth shadow */}
                <path
                  d="M 74 104 L 74 68 C 74 44 146 44 146 68 L 146 104"
                  fill="none"
                  stroke="#05070B"
                  strokeWidth="22"
                  strokeLinecap="round"
                  opacity="0.65"
                  transform="translate(4, 5)"
                />
                {/* Main machined metallic shackle */}
                <path
                  d="M 74 104 L 74 68 C 74 44 146 44 146 68 L 146 104"
                  fill="none"
                  stroke="url(#atxShackleMetal)"
                  strokeWidth="19"
                  strokeLinecap="round"
                />
                {/* Crisp top specular highlight along shackle crest */}
                <path
                  d="M 76 96 L 76 68 C 76 49 144 49 144 68 L 144 96"
                  fill="none"
                  stroke="url(#atxShackleSpecular)"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />
              </motion.g>

              {/* Shackle socket collars */}
              <ellipse cx="74" cy="96" rx="13" ry="5" fill="#080A0F" />
              <ellipse cx="146" cy="96" rx="13" ry="5" fill="#080A0F" />

              {/* Main 3D Obsidian Padlock Body */}
              <rect
                x="46"
                y="92"
                width="128"
                height="98"
                rx="24"
                fill="url(#atxLockBody)"
                stroke="url(#atxGoldTrim)"
                strokeWidth="1.6"
              />

              {/* Inner chamfered machined plate */}
              <rect
                x="56"
                y="102"
                width="108"
                height="78"
                rx="17"
                fill="none"
                stroke="rgba(255,255,255,0.06)"
                strokeWidth="1"
              />

              {/* Subtle precision side machining lines */}
              <line x1="62" y1="126" x2="72" y2="126" stroke="rgba(251,191,36,0.2)" strokeWidth="1.4" strokeLinecap="round" />
              <line x1="62" y1="136" x2="70" y2="136" stroke="rgba(255,255,255,0.08)" strokeWidth="1.4" strokeLinecap="round" />
              <line x1="62" y1="146" x2="72" y2="146" stroke="rgba(251,191,36,0.2)" strokeWidth="1.4" strokeLinecap="round" />

              {/* Glowing Top-Right Status LED */}
              <circle cx="152" cy="112" r="14" fill="url(#atxLedHalo)" />
              <circle cx="152" cy="112" r="4.6" fill="#090B10" stroke="rgba(255,255,255,0.14)" strokeWidth="1" />
              <circle cx="152" cy="112" r="3.2" fill={ledColor} />
              <circle cx="151" cy="110.8" r="1.1" fill="#FFFFFF" opacity="0.85" />

              {/* Sculpted Dark Keyhole Recess with Progressive Gold/Emerald Core */}
              <circle
                cx="110"
                cy="132"
                r="22"
                fill="#0D1017"
                stroke={isUnlocked ? 'rgba(16,185,129,0.45)' : 'rgba(251,191,36,0.22)'}
                strokeWidth="1.4"
              />
              <path
                d="M 110 120 A 9 9 0 1 0 110 138 A 9 9 0 1 0 110 120 Z"
                fill="url(#atxKeyholeRecess)"
              />
              <path
                d="M 105.5 135 L 114.5 135 L 116.5 156 C 116.5 158 114.8 159.5 112.8 159.5 L 107.2 159.5 C 105.2 159.5 103.5 158 103.5 156 Z"
                fill="url(#atxKeyholeRecess)"
              />
              {/* Subtle glowing pinhole reacting to digit entry / unlock */}
              <circle
                cx="110"
                cy="129"
                r={isUnlocked ? 4.5 : 2 + filledCount * 0.32}
                fill={isUnlocked ? '#10B981' : '#FBBF24'}
                opacity={isUnlocked ? 0.95 : 0.25 + filledCount * 0.11}
              />

              {/* Bottom 6-dot tactile hardware code progress strip */}
              {[0, 1, 2, 3, 4, 5].map((dotIdx) => {
                const filled = Boolean(digits[dotIdx]);
                return (
                  <circle
                    key={dotIdx}
                    cx={85 + dotIdx * 10}
                    cy={173}
                    r={2.2}
                    fill={
                      isUnlocked
                        ? '#10B981'
                        : filled
                        ? '#FBBF24'
                        : 'rgba(148, 163, 184, 0.22)'
                    }
                  />
                );
              })}
            </svg>
          </div>

          {/* Bottom Status Footer inside Left Panel */}
          <div className="relative z-10 flex items-center justify-between gap-2 pt-3 border-t border-white/[0.06]">
            <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">
              SECURE ACCESS
            </span>
            <span className="inline-flex items-center gap-2 text-[11px] font-medium text-emerald-400">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-70" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500 shadow-[0_0_10px_#10B981]" />
              </span>
              <span>{isUnlocked ? 'Vault Unlocked' : 'System Protected'}</span>
            </span>
          </div>
        </div>

        {/* RIGHT COLUMN — 6-Digit Neumorphic OTP & Vault Access */}
        <form onSubmit={handleVerifySubmit} className="space-y-6">
          <div className="space-y-2">
            <div
              className={`text-[11px] font-semibold uppercase tracking-[0.24em] ${
                isWhiteGlass ? 'text-amber-700' : 'text-amber-400'
              }`}
            >
              AUTHENTICATION
            </div>
            <h1
              className={`text-2xl sm:text-[1.85rem] font-bold tracking-tight leading-tight ${
                isWhiteGlass ? 'text-slate-900' : 'text-white'
              }`}
            >
              {isUnlocked ? 'Identity Verified' : 'Verify Your Identity'}
            </h1>
            <p
              className={`text-[13px] sm:text-sm leading-relaxed ${
                isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
              }`}
            >
              {isUnlocked
                ? 'Your ALPHATRDX hardware custody session is unlocked. Review live market feeds and vault liquidity below.'
                : 'Enter the six-digit verification code to unlock your ALPHATRDX trading vault.'}
            </p>
          </div>

          {/* 6 Recessed Neumorphic Input Slots */}
          <motion.div
            key={shakeTick}
            animate={shakeTick > 0 ? { x: [0, -7, 7, -5, 5, 0] } : undefined}
            transition={{ duration: 0.34 }}
            className="space-y-2.5"
          >
            <div
              role="group"
              aria-label="Six-digit verification code"
              className="grid grid-cols-6 gap-2 sm:gap-2.5"
            >
              {digits.map((digit, idx) => {
                const isFocused = activeSlot === idx && !isUnlocked;
                return (
                  <input
                    key={idx}
                    ref={(el) => {
                      inputRefs.current[idx] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                    maxLength={6}
                    value={digit}
                    disabled={isUnlocked}
                    aria-label={`Verification digit ${idx + 1}`}
                    onFocus={() => setActiveSlot(idx)}
                    onChange={(e) => handleDigitChange(idx, e.target.value)}
                    onKeyDown={(e) => handleKeyDown(idx, e)}
                    onPaste={handlePaste}
                    className={`w-full h-[52px] sm:h-[54px] rounded-xl text-center font-mono tabular-nums text-lg sm:text-xl font-bold transition-all duration-150 focus:outline-none ${
                      isWhiteGlass
                        ? isUnlocked
                          ? 'wg-neu-inset text-emerald-800 border-emerald-500/60 ring-1 ring-emerald-500/35'
                          : errorMsg
                            ? 'wg-neu-inset text-rose-700 border-rose-500/60 ring-1 ring-rose-500/45'
                            : isFocused
                              ? 'wg-neu-inset text-slate-950 border-amber-500/70 ring-2 ring-amber-500/45'
                              : 'wg-neu-inset text-slate-900 focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500/70'
                        : isUnlocked
                          ? 'neu-obsidian-inset text-emerald-300 border-emerald-500/40 ring-1 ring-emerald-500/35'
                          : errorMsg
                            ? 'neu-obsidian-inset text-rose-300 border-rose-500/50 ring-1 ring-rose-500/45'
                            : isFocused
                              ? 'neu-obsidian-inset text-amber-200 border-amber-400/60 ring-2 ring-amber-400/55 shadow-[inset_4px_4px_8px_rgba(0,0,0,0.82),0_0_16px_rgba(251,191,36,0.18)]'
                              : 'neu-obsidian-inset text-amber-50 focus:ring-2 focus:ring-amber-400/60 focus:border-amber-400/55'
                    }`}
                  />
                );
              })}
            </div>

            {errorMsg && (
              <p
                role="alert"
                className={`text-xs font-medium ${isWhiteGlass ? 'text-rose-700' : 'text-rose-400'}`}
              >
                {errorMsg}
              </p>
            )}
            {resendNotice && (
              <p
                className={`text-xs font-medium ${
                  isWhiteGlass ? 'text-amber-800' : 'text-amber-300/90'
                }`}
              >
                {resendNotice}
              </p>
            )}
          </motion.div>

          {/* Tactile Neumorphic Submit Button */}
          {isUnlocked ? (
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  if (isSignedIn && onOpenDashboard) {
                    onOpenDashboard('dashboard');
                  } else {
                    onOpenAuth('signin');
                  }
                }}
                className={`flex-1 min-w-[180px] rounded-full py-3.5 px-5 text-xs font-bold uppercase tracking-[0.16em] text-slate-950 inline-flex items-center justify-center gap-2 cursor-pointer ${
                  isWhiteGlass ? 'wg-gold-button' : 'neu-gold-button'
                }`}
              >
                <Unlock className="w-4 h-4" />
                <span>{isSignedIn ? 'Open Full Vault' : 'Launch Terminal'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleRelockVault}
                className={`rounded-full py-3.5 px-4 text-xs font-semibold uppercase tracking-[0.12em] inline-flex items-center gap-1.5 cursor-pointer ${
                  isWhiteGlass
                    ? 'wg-neu-button text-slate-800 hover:text-amber-800'
                    : 'neu-obsidian-button text-slate-300 hover:text-amber-300'
                }`}
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Re-Lock</span>
              </button>
            </div>
          ) : (
            <button
              type="submit"
              disabled={isVerifying}
              className={`w-full rounded-full py-3.5 px-6 text-xs font-bold uppercase tracking-[0.2em] inline-flex items-center justify-center gap-2 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                isCodeComplete
                  ? isWhiteGlass
                    ? 'wg-gold-button text-slate-950'
                    : 'neu-gold-button text-slate-950'
                  : isWhiteGlass
                    ? 'wg-neu-button text-slate-900 hover:text-amber-800'
                    : 'neu-obsidian-button text-amber-300 hover:text-amber-200'
              }`}
            >
              {isVerifying ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>VERIFYING...</span>
                </>
              ) : (
                <>
                  <span>VERIFY ACCESS</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          )}

          {/* Footer Controls: 2FA Hardware Note + Countdown Timer + Resend Code */}
          <div className="space-y-3 pt-1">
            <div
              className={`flex items-center gap-2 text-xs ${
                isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
              }`}
            >
              <ShieldCheck
                className={`w-4 h-4 shrink-0 ${isWhiteGlass ? 'text-amber-700' : 'text-amber-400/90'}`}
              />
              <span>Protected by 2FA hardware encryption</span>
            </div>

            <div
              className={`flex items-center justify-between gap-3 pt-2.5 border-t text-xs ${
                isWhiteGlass ? 'border-slate-300/70' : 'border-white/[0.06]'
              }`}
            >
              <span className={`tabular-nums ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
                {isUnlocked ? (
                  <span
                    className={`inline-flex items-center gap-1.5 font-semibold ${
                      isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Hardware session active</span>
                  </span>
                ) : (
                  <>
                    Code expires in{' '}
                    <span
                      className={`font-mono font-semibold ${
                        isWhiteGlass ? 'text-slate-900' : 'text-slate-200'
                      }`}
                    >
                      {formattedTimer}
                    </span>
                  </>
                )}
              </span>

              <button
                type="button"
                onClick={handleResendCode}
                disabled={isUnlocked}
                className={`text-[11px] font-bold uppercase tracking-[0.16em] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer ${
                  isWhiteGlass
                    ? 'text-amber-700 hover:text-amber-900'
                    : 'text-amber-400 hover:text-amber-300'
                }`}
              >
                RESEND CODE
              </button>
            </div>
          </div>
        </form>
      </motion.div>

      {/* UNLOCKED INTERACTIVE STATE: ALPHATRDX Vault & Live Market Preview */}
      <AnimatePresence>
        {isUnlocked && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.985 }}
            transition={{ type: 'spring', stiffness: 280, damping: 26 }}
            className={`relative z-10 mx-auto max-w-4xl mt-8 rounded-3xl p-6 sm:p-8 space-y-6 ${
              isWhiteGlass ? 'wg-neu-card' : 'neu-obsidian-card'
            }`}
          >
            {/* Preview Header */}
            <div
              className={`flex flex-wrap items-center justify-between gap-4 pb-5 border-b ${
                isWhiteGlass ? 'border-slate-300/70' : 'border-white/[0.07]'
              }`}
            >
              <div className="space-y-1">
                <div
                  className={`inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] ${
                    isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'
                  }`}
                >
                  <Sparkles
                    className={`w-3.5 h-3.5 ${isWhiteGlass ? 'text-amber-700' : 'text-amber-400'}`}
                  />
                  <span>ALPHATRDX Vault &amp; Live Market Preview</span>
                </div>
                <h2
                  className={`text-lg sm:text-xl font-bold tracking-tight ${
                    isWhiteGlass ? 'text-slate-900' : 'text-white'
                  }`}
                >
                  Institutional Liquidity &amp; Real-Time Execution Feed
                </h2>
              </div>

              {/* Segmented Market Filter Tabs */}
              <div
                className={`inline-flex items-center gap-1 p-1 rounded-full ${
                  isWhiteGlass ? 'wg-neu-inset' : 'neu-obsidian-inset'
                }`}
              >
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'crypto', label: 'Crypto' },
                    { id: 'forex', label: 'Forex' },
                    { id: 'metals', label: 'Gold' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setMarketCategory(tab.id)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      marketCategory === tab.id
                        ? 'bg-amber-400/95 text-slate-950 shadow-sm'
                        : isWhiteGlass
                          ? 'text-slate-700 hover:text-slate-950'
                          : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 3 Recessed Neumorphic Vault Metrics */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div
                className={`rounded-2xl p-4 space-y-1 ${
                  isWhiteGlass ? 'wg-neu-inset' : 'neu-obsidian-inset'
                }`}
              >
                <div
                  className={`text-[11px] uppercase tracking-[0.14em] ${
                    isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                  }`}
                >
                  Vault Liquidity Pool
                </div>
                <div
                  className={`font-mono tabular-nums text-xl sm:text-2xl font-bold ${
                    isWhiteGlass ? 'text-amber-800' : 'text-amber-300'
                  }`}
                >
                  ${vaultLiquidity.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>
                <div
                  className={`text-[11px] font-medium ${
                    isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'
                  }`}
                >
                  +4.18% 7-day institutional inflow
                </div>
              </div>

              <div
                className={`rounded-2xl p-4 space-y-1 ${
                  isWhiteGlass ? 'wg-neu-inset' : 'neu-obsidian-inset'
                }`}
              >
                <div
                  className={`text-[11px] uppercase tracking-[0.14em] ${
                    isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                  }`}
                >
                  Hybrid Trading Yield
                </div>
                <div
                  className={`font-mono tabular-nums text-xl sm:text-2xl font-bold ${
                    isWhiteGlass ? 'text-slate-900' : 'text-white'
                  }`}
                >
                  1.5% – 2.8%{' '}
                  <span
                    className={`text-xs font-normal ${
                      isWhiteGlass ? 'text-amber-700' : 'text-amber-400'
                    }`}
                  >
                    / day
                  </span>
                </div>
                <div className={`text-[11px] ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
                  Mon–Fri algorithmic routing · 200-day cycle
                </div>
              </div>

              <div
                className={`rounded-2xl p-4 space-y-1 ${
                  isWhiteGlass ? 'wg-neu-inset' : 'neu-obsidian-inset'
                }`}
              >
                <div
                  className={`text-[11px] uppercase tracking-[0.14em] ${
                    isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                  }`}
                >
                  Custody &amp; Withdrawal
                </div>
                <div
                  className={`font-mono tabular-nums text-xl sm:text-2xl font-bold ${
                    isWhiteGlass ? 'text-emerald-800' : 'text-emerald-400'
                  }`}
                >
                  AES-256 · 2FA
                </div>
                <div className={`text-[11px] ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
                  USDT (TRC20 / ERC20) &amp; SOL settlement
                </div>
              </div>
            </div>

            {/* Live Market Preview Grid */}
            <div
              className={`divide-y rounded-2xl overflow-hidden ${
                isWhiteGlass
                  ? 'divide-slate-300/60 wg-neu-inset'
                  : 'divide-white/[0.06] neu-obsidian-inset'
              }`}
            >
              {filteredMarkets.map((asset) => {
                const isPositive = asset.change24h >= 0;
                return (
                  <div
                    key={asset.symbol}
                    className={`px-4 py-3 flex items-center justify-between gap-3 transition-colors ${
                      isWhiteGlass ? 'hover:bg-white/60' : 'hover:bg-white/[0.025]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div
                        className={`font-mono font-bold text-sm ${
                          isWhiteGlass ? 'text-slate-900' : 'text-white'
                        }`}
                      >
                        {asset.symbol}
                      </div>
                      <div
                        className={`text-[11px] truncate ${
                          isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                        }`}
                      >
                        {asset.name} · Vol {asset.volume}
                      </div>
                    </div>

                    <div className="hidden sm:block">
                      <MiniSparkline points={asset.spark} positive={isPositive} />
                    </div>

                    <div className="text-right font-mono tabular-nums shrink-0">
                      <div
                        className={`text-sm font-bold ${
                          isWhiteGlass ? 'text-slate-900' : 'text-slate-100'
                        }`}
                      >
                        {asset.category === 'forex' ? '' : '$'}
                        {asset.price.toLocaleString('en-US', {
                          minimumFractionDigits: asset.decimals,
                          maximumFractionDigits: asset.decimals,
                        })}
                      </div>
                      <div
                        className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                          isPositive
                            ? isWhiteGlass
                              ? 'text-emerald-700'
                              : 'text-emerald-400'
                            : isWhiteGlass
                              ? 'text-rose-700'
                              : 'text-rose-400'
                        }`}
                      >
                        {isPositive ? (
                          <TrendingUp className="w-3 h-3" />
                        ) : (
                          <TrendingDown className="w-3 h-3" />
                        )}
                        <span>
                          {isPositive ? '+' : ''}
                          {asset.change24h.toFixed(2)}%
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        if (isSignedIn && onOpenDashboard) {
                          onOpenDashboard('forex-market');
                        } else {
                          onSelectSection('forex-news');
                        }
                      }}
                      className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors inline-flex items-center gap-1 cursor-pointer border ${
                        isWhiteGlass
                          ? 'text-amber-800 border-amber-400/60 bg-white/80 hover:bg-amber-400 hover:text-slate-950'
                          : 'text-amber-300 hover:text-slate-950 hover:bg-amber-400 border-amber-400/25'
                      }`}
                    >
                      <span>Trade</span>
                      <ArrowUpRight className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Bottom Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onSelectSection('plans')}
                  className={`rounded-full px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                    isWhiteGlass
                      ? 'wg-neu-button text-slate-900'
                      : 'neu-obsidian-button text-amber-200'
                  }`}
                >
                  <Layers
                    className={`w-3.5 h-3.5 ${isWhiteGlass ? 'text-amber-700' : 'text-amber-400'}`}
                  />
                  <span>Explore Investment Packages</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectSection('booster')}
                  className={`rounded-full px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                    isWhiteGlass
                      ? 'wg-neu-button text-slate-900'
                      : 'neu-obsidian-button text-slate-200'
                  }`}
                >
                  <Cpu
                    className={`w-3.5 h-3.5 ${isWhiteGlass ? 'text-amber-700' : 'text-amber-400'}`}
                  />
                  <span>Dual Mining Engine</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (isSignedIn && onOpenDashboard) {
                    onOpenDashboard('dashboard');
                  } else {
                    onOpenAuth('signup');
                  }
                }}
                className={`rounded-full px-5 py-2.5 text-xs font-bold uppercase tracking-[0.14em] text-slate-950 inline-flex items-center gap-2 cursor-pointer ${
                  isWhiteGlass ? 'wg-gold-button' : 'neu-gold-button'
                }`}
              >
                <span>{isSignedIn ? 'Go to Client Dashboard' : 'Create Verified Account'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
};
