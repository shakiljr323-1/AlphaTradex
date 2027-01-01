import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Bot,
  CheckCircle2,
  Cpu,
  CreditCard,
  Globe,
  Layers,
  Lock,
  Send,
  ShieldCheck,
  Smartphone,
  Wallet,
  X,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { useTheme } from '../context/ThemeContext';
import { NavSection } from '../types/platform';

type CardTierId = 'black-visa' | 'platinum-mastercard';
type WaitlistInterest = 'ALPHATRDX Black Visa' | 'ALPHATRDX Platinum Mastercard' | 'Both Virtual Cards' | 'ALPHATRDX Telegram Mini-App';

interface SavedCardWaitlist {
  email: string;
  tier: WaitlistInterest;
  registeredAtIso: string;
}

const VIRTUAL_CARD_WAITLIST_KEY = 'atx_virtual_card_waitlist_v1';

interface VirtualCardSpec {
  id: CardTierId;
  name: string;
  tierLabel: string;
  network: 'visa' | 'mastercard';
  maskedNumber: string;
  validThru: string;
  holderLine: string;
  monthlyLimit: string;
  fxFee: string;
  fundingSource: string;
  finishLabel: string;
}

const VIRTUAL_CARDS: VirtualCardSpec[] = [
  {
    id: 'black-visa',
    name: 'ALPHATRDX Black Visa',
    tierLabel: 'PRIVATE CLIENT',
    network: 'visa',
    maskedNumber: '••••  ••••  ••••  8842',
    validThru: '08/29',
    holderLine: 'ALPHATRDX BLACK',
    monthlyLimit: '$100,000 / mo',
    fxFee: '0.00% FX',
    fundingSource: 'USDT · BTC · SOL · Vault',
    finishLabel: 'Obsidian & Gold Metallic',
  },
  {
    id: 'platinum-mastercard',
    name: 'ALPHATRDX Platinum Mastercard',
    tierLabel: 'GLOBAL SPEND',
    network: 'mastercard',
    maskedNumber: '••••  ••••  ••••  4916',
    validThru: '11/29',
    holderLine: 'ALPHATRDX PLATINUM',
    monthlyLimit: '$50,000 / mo',
    fxFee: '0.00% FX',
    fundingSource: 'USDT · E-Wallets · Vault',
    finishLabel: 'Deep Emerald & Carbon',
  },
];

const CARD_HIGHLIGHTS = [
  {
    title: 'Instant Crypto & Wallet Top-Up',
    detail: 'Load balances directly from USDT, BTC, SOL, or your ALPHATRDX Income Wallet in seconds.',
    Icon: Wallet,
    tone: 'gold' as const,
  },
  {
    title: 'Apple Pay & Google Pay Ready',
    detail: 'Instant mobile wallet provisioning for secure contactless NFC checkout worldwide.',
    Icon: Smartphone,
    tone: 'emerald' as const,
  },
  {
    title: 'Global Online & Ad Spend Support',
    detail: 'High-approval BIN architecture tuned for Meta, Google Ads, cloud SaaS, and travel.',
    Icon: Globe,
    tone: 'gold' as const,
  },
  {
    title: 'Zero Cross-Border Hidden Fees',
    detail: 'Direct interbank currency conversion with transparent settlement and zero hidden markup.',
    Icon: ShieldCheck,
    tone: 'emerald' as const,
  },
];

interface UpcomingFeatureItem {
  id: string;
  index: string;
  title: string;
  status: 'In Development' | 'Launching Soon' | 'Q1 Release';
  description: string;
  highlights: string;
  ctaLabel: string;
  targetSection?: NavSection;
  waitlistInterest?: WaitlistInterest;
  Icon: React.ComponentType<{ className?: string }>;
}

const UPCOMING_FEATURES: UpcomingFeatureItem[] = [
  {
    id: 'exchanger',
    index: '01',
    title: 'Multi-Currency & E-Wallet Exchanger',
    status: 'Launching Soon',
    description:
      'Instant swaps between Skrill, Neteller, PayPal, USDT, and Global Gift Cards',
    highlights: 'Automated escrow · 18+ liquidity rails',
    ctaLabel: 'Preview Exchanger',
    targetSection: 'exchanger',
    Icon: ArrowLeftRight,
  },
  {
    id: 'ai-bot',
    index: '02',
    title: 'AI Autonomous Trading Bot',
    status: 'In Development',
    description: '24/7 algorithmic Crypto & Forex execution',
    highlights: 'Multi-strategy routing · Real-time risk guards',
    ctaLabel: 'Explore AI Desk',
    targetSection: 'ai-trading',
    Icon: Bot,
  },
  {
    id: 'telegram-mini-app',
    index: '03',
    title: 'ALPHATRDX Telegram Mini-App',
    status: 'Q1 Release',
    description: 'Direct trading, alerts, and card management inside Telegram',
    highlights: 'One-tap freeze/unfreeze · Instant spend alerts',
    ctaLabel: 'Join Beta List',
    waitlistInterest: 'ALPHATRDX Telegram Mini-App',
    Icon: Send,
  },
  {
    id: 'cloud-mining-vaults',
    index: '04',
    title: 'Cloud Mining & Staking Vaults',
    status: 'Launching Soon',
    description: 'Daily passive yield pools',
    highlights: 'Institutional hash allocation · Automated daily payouts',
    ctaLabel: 'Explore Mining & Vaults',
    targetSection: 'pump-fun',
    Icon: Cpu,
  },
];

const EmvChipIcon: React.FC<{ variant: 'gold' | 'platinum' }> = ({ variant }) => {
  const isGold = variant === 'gold';
  const gradId = isGold ? 'emv-chip-gold' : 'emv-chip-platinum';
  const lineColor = isGold ? '#784F0A' : '#334155';

  return (
    <svg
      width="46"
      height="34"
      viewBox="0 0 46 34"
      fill="none"
      aria-hidden="true"
      className="shrink-0 drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="46" y2="34" gradientUnits="userSpaceOnUse">
          {isGold ? (
            <>
              <stop offset="0%" stopColor="#FDE68A" />
              <stop offset="38%" stopColor="#D99B26" />
              <stop offset="72%" stopColor="#F6D072" />
              <stop offset="100%" stopColor="#A16207" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#F8FAFC" />
              <stop offset="40%" stopColor="#94A3B8" />
              <stop offset="75%" stopColor="#E2E8F0" />
              <stop offset="100%" stopColor="#475569" />
            </>
          )}
        </linearGradient>
      </defs>
      <rect
        x="1"
        y="1"
        width="44"
        height="32"
        rx="6"
        fill={`url(#${gradId})`}
        stroke={isGold ? 'rgba(254,243,199,0.55)' : 'rgba(241,245,249,0.55)'}
        strokeWidth="1"
      />
      <path
        d="M1 12H14M1 22H14M32 12H45M32 22H45M16 1V33M30 1V33M16 17H30"
        stroke={lineColor}
        strokeWidth="1.1"
        strokeOpacity="0.65"
      />
      <rect
        x="16"
        y="10"
        width="14"
        height="14"
        rx="2.5"
        stroke={lineColor}
        strokeWidth="1.1"
        strokeOpacity="0.7"
        fill="none"
      />
    </svg>
  );
};

const ContactlessIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
    <path
      d="M8.5 15.5a5.5 5.5 0 0 0 0-7"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
    />
    <path
      d="M11.8 18a9.2 9.2 0 0 0 0-12"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
    />
    <path
      d="M15.2 20.4a13 13 0 0 0 0-16.8"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
    />
  </svg>
);

const VisaLogoMark: React.FC = () => (
  <svg
    width="68"
    height="22"
    viewBox="0 0 84 28"
    fill="none"
    aria-label="Visa"
    className="shrink-0"
  >
    <defs>
      <linearGradient id="visa-foil-gold" x1="0" y1="0" x2="84" y2="28" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFFBEB" />
        <stop offset="55%" stopColor="#FDE68A" />
        <stop offset="100%" stopColor="#F59E0B" />
      </linearGradient>
    </defs>
    <text
      x="82"
      y="22"
      textAnchor="end"
      fill="url(#visa-foil-gold)"
      fontFamily="Plus Jakarta Sans, system-ui, sans-serif"
      fontWeight="900"
      fontStyle="italic"
      fontSize="24"
      letterSpacing="-1.2"
    >
      VISA
    </text>
  </svg>
);

const MastercardLogoMark: React.FC = () => (
  <div className="flex flex-col items-end shrink-0" aria-label="Mastercard">
    <svg width="50" height="30" viewBox="0 0 50 30" fill="none" aria-hidden="true">
      <circle cx="18" cy="15" r="12" fill="#EB001B" fillOpacity="0.92" />
      <circle cx="32" cy="15" r="12" fill="#F79E1B" fillOpacity="0.9" />
      <path
        d="M25 5.45a12 12 0 0 1 0 19.1a12 12 0 0 1 0-19.1Z"
        fill="#FF5F00"
      />
    </svg>
    <span className="text-[9px] font-medium tracking-wider text-slate-300/90 -mt-0.5">
      mastercard
    </span>
  </div>
);

interface InteractiveVirtualCardProps {
  card: VirtualCardSpec;
  isSelected: boolean;
  onSelect: () => void;
}

const InteractiveVirtualCard: React.FC<InteractiveVirtualCardProps> = ({
  card,
  isSelected,
  onSelect,
}) => {
  const { isWhiteGlass } = useTheme();
  const cardRef = useRef<HTMLButtonElement | null>(null);
  const [tilt, setTilt] = useState({ rotateX: 0, rotateY: 0, glareX: 50, glareY: 35, hovering: false });
  const isGold = card.network === 'visa';

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const rect = cardRef.current?.getBoundingClientRect();
    if (!rect) return;
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const rotateY = (px - 0.5) * 16;
    const rotateX = (0.5 - py) * 14;
    setTilt({
      rotateX,
      rotateY,
      glareX: Math.round(px * 100),
      glareY: Math.round(py * 100),
      hovering: true,
    });
  };

  const handlePointerLeave = () => {
    setTilt({ rotateX: 0, rotateY: 0, glareX: 50, glareY: 35, hovering: false });
  };

  return (
    <div className="space-y-3" style={{ perspective: '1200px' }}>
      <button
        ref={cardRef}
        type="button"
        onClick={onSelect}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        aria-pressed={isSelected}
        className={`group relative block w-full aspect-[1.586/1] rounded-[22px] text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 transition-shadow duration-200 ${
          isSelected
            ? isGold
              ? 'shadow-[0_26px_65px_-18px_rgba(245,158,11,0.42)]'
              : 'shadow-[0_26px_65px_-18px_rgba(16,185,129,0.38)]'
            : 'shadow-[0_22px_50px_-20px_rgba(0,0,0,0.85)]'
        }`}
        style={{
          transform: `rotateX(${tilt.rotateX}deg) rotateY(${tilt.rotateY}deg) ${
            tilt.hovering ? 'translateZ(8px)' : 'translateZ(0px)'
          }`,
          transition: tilt.hovering
            ? 'transform 90ms cubic-bezier(0.16, 1, 0.3, 1)'
            : 'transform 380ms cubic-bezier(0.16, 1, 0.3, 1)',
          transformStyle: 'preserve-3d',
        }}
      >
        {/* Metallic Obsidian / Carbon Base Plate */}
        <div
          className={`absolute inset-0 rounded-[22px] overflow-hidden border backdrop-blur-xl ${
            isGold
              ? isSelected
                ? 'border-amber-400/70'
                : 'border-amber-500/35 group-hover:border-amber-400/60'
              : isSelected
              ? 'border-emerald-400/70'
              : 'border-emerald-500/35 group-hover:border-emerald-400/60'
          }`}
          style={{
            background: isGold
              ? 'linear-gradient(135deg, #07090F 0%, #14110A 44%, #261B07 78%, #100D08 100%)'
              : 'linear-gradient(135deg, #050C0B 0%, #0A1D19 46%, #0D352A 80%, #071311 100%)',
          }}
        >
          {/* Precision Architectural Surface Pattern */}
          {isGold ? (
            <svg
              className="absolute inset-0 w-full h-full opacity-[0.22] pointer-events-none"
              viewBox="0 0 420 265"
              fill="none"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <path
                d="M-30 210C65 130 175 125 275 185C340 224 395 215 450 165"
                stroke="#F59E0B"
                strokeWidth="0.9"
              />
              <path
                d="M-30 232C70 154 185 150 285 205C350 240 400 232 450 185"
                stroke="#FDE68A"
                strokeWidth="0.7"
              />
              <path
                d="M170 -20C230 65 305 110 440 92"
                stroke="#D97706"
                strokeWidth="0.8"
              />
              <circle cx="345" cy="52" r="78" stroke="#F59E0B" strokeWidth="0.6" strokeOpacity="0.45" />
              <circle cx="345" cy="52" r="108" stroke="#FDE68A" strokeWidth="0.5" strokeOpacity="0.25" />
            </svg>
          ) : (
            <div
              aria-hidden="true"
              className="absolute inset-0 opacity-[0.22] pointer-events-none"
              style={{
                backgroundImage:
                  'repeating-linear-gradient(135deg, rgba(16,185,129,0.22) 0px, rgba(16,185,129,0.22) 1px, transparent 1px, transparent 9px), repeating-linear-gradient(45deg, rgba(255,255,255,0.08) 0px, rgba(255,255,255,0.08) 1px, transparent 1px, transparent 9px)',
              }}
            />
          )}

          {/* Frosted Glass Top Rim Reflection */}
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/35 to-transparent"
          />

          {/* Interactive Specular Sheen Following Cursor */}
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none transition-opacity duration-200"
            style={{
              opacity: tilt.hovering ? 1 : 0.45,
              background: isGold
                ? `radial-gradient(circle 220px at ${tilt.glareX}% ${tilt.glareY}%, rgba(253, 230, 138, 0.22), rgba(245, 158, 11, 0.06) 45%, transparent 72%)`
                : `radial-gradient(circle 220px at ${tilt.glareX}% ${tilt.glareY}%, rgba(110, 231, 183, 0.22), rgba(16, 185, 129, 0.06) 45%, transparent 72%)`,
            }}
          />

          {/* Card Content Layout */}
          <div className="relative z-10 h-full p-5 sm:p-6 flex flex-col justify-between">
            {/* Top Row: ALPHATRDX Brand + VIRTUAL Tag & NFC */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`w-7 h-7 rounded-lg flex items-center justify-center border font-display font-black text-xs shrink-0 ${
                    isGold
                      ? 'bg-amber-500/15 border-amber-400/50 text-amber-300'
                      : 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300'
                  }`}
                >
                  A
                </span>
                <div className="min-w-0">
                  <div className="font-display font-extrabold tracking-[0.18em] text-sm sm:text-base text-white leading-none">
                    ALPHATRDX
                  </div>
                  <div
                    className={`text-[10px] font-mono tracking-[0.16em] mt-1 ${
                      isGold ? 'text-amber-300/85' : 'text-emerald-300/85'
                    }`}
                  >
                    {card.tierLabel}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold tracking-[0.16em] border backdrop-blur-md ${
                    isGold
                      ? 'bg-amber-500/15 border-amber-400/45 text-amber-200'
                      : 'bg-emerald-500/15 border-emerald-400/45 text-emerald-200'
                  }`}
                >
                  VIRTUAL
                </span>
                <ContactlessIcon
                  className={`w-4 h-4 ${isGold ? 'text-amber-200/75' : 'text-emerald-200/75'}`}
                />
              </div>
            </div>

            {/* Middle Row: EMV Chip + Masked Card Number */}
            <div className="space-y-3 sm:space-y-3.5 my-auto py-2">
              <div className="flex items-center justify-between gap-3">
                <EmvChipIcon variant={isGold ? 'gold' : 'platinum'} />
                <span className="text-[11px] font-mono text-slate-300/80 tabular-nums">
                  {card.monthlyLimit}
                </span>
              </div>

              <div className="font-mono font-semibold text-base sm:text-xl tracking-[0.18em] text-white/95 tabular-nums drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)]">
                {card.maskedNumber}
              </div>
            </div>

            {/* Bottom Row: Holder / Valid Thru + Visa / Mastercard Logo */}
            <div className="flex items-end justify-between gap-3">
              <div className="flex items-end gap-5 min-w-0">
                <div className="min-w-0">
                  <div className="text-[9px] font-mono uppercase tracking-[0.16em] text-slate-400">
                    Card Tier
                  </div>
                  <div className="font-display font-bold text-xs sm:text-sm tracking-[0.12em] text-slate-100 truncate">
                    {card.holderLine}
                  </div>
                </div>
                <div className="shrink-0">
                  <div className="text-[9px] font-mono uppercase tracking-[0.16em] text-slate-400">
                    Valid Thru
                  </div>
                  <div className="font-mono font-semibold text-xs sm:text-sm text-slate-100 tabular-nums">
                    {card.validThru}
                  </div>
                </div>
              </div>

              {card.network === 'visa' ? <VisaLogoMark /> : <MastercardLogoMark />}
            </div>
          </div>
        </div>
      </button>

      {/* Quiet Spec Line Beneath Each Card */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1.5 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`font-display font-bold truncate ${
              isWhiteGlass ? 'text-slate-900' : 'text-white'
            }`}
          >
            {card.name}
          </span>
          <span
            aria-hidden="true"
            className={isWhiteGlass ? 'text-slate-400' : 'text-slate-600'}
          >
            ·
          </span>
          <span
            className={`truncate ${
              isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
            }`}
          >
            {card.finishLabel}
          </span>
        </div>
        <span
          className={`font-mono text-[11px] font-semibold tabular-nums ${
            isGold
              ? isWhiteGlass
                ? 'text-amber-800'
                : 'text-amber-300'
              : isWhiteGlass
              ? 'text-emerald-800'
              : 'text-emerald-300'
          }`}
        >
          {card.fxFee} · {card.fundingSource}
        </span>
      </div>
    </div>
  );
};

export interface VirtualCardsEcosystemSectionProps {
  mode?: 'section' | 'page';
  onSelectSection: (section: NavSection) => void;
}

export const VirtualCardsEcosystemSection: React.FC<VirtualCardsEcosystemSectionProps> = ({
  mode = 'section',
  onSelectSection,
}) => {
  const { authUser, userProfile } = usePlatform();
  const [selectedCardId, setSelectedCardId] = useState<CardTierId>('black-visa');
  const [waitlistOpen, setWaitlistOpen] = useState(false);
  const [waitlistTier, setWaitlistTier] = useState<WaitlistInterest>('ALPHATRDX Black Visa');
  const [waitlistEmail, setWaitlistEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [waitlistError, setWaitlistError] = useState<string | null>(null);
  const [savedEntry, setSavedEntry] = useState<SavedCardWaitlist | null>(() => {
    try {
      const raw = localStorage.getItem(VIRTUAL_CARD_WAITLIST_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as SavedCardWaitlist;
      return parsed?.email ? parsed : null;
    } catch {
      return null;
    }
  });
  const { isWhiteGlass } = useTheme();

  const waitlistRef = useRef<HTMLDivElement | null>(null);
  const emailInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const knownEmail = userProfile?.email || authUser?.email || '';
    if (knownEmail && !waitlistEmail && !savedEntry) {
      setWaitlistEmail(knownEmail);
    }
  }, [userProfile?.email, authUser?.email, waitlistEmail, savedEntry]);

  const openWaitlistFor = (interest: WaitlistInterest) => {
    setWaitlistTier(interest);
    setWaitlistError(null);
    setWaitlistOpen(true);
    setTimeout(() => {
      waitlistRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      emailInputRef.current?.focus();
    }, 120);
  };

  const handleSelectCard = (card: VirtualCardSpec) => {
    setSelectedCardId(card.id);
    setWaitlistTier(card.name as WaitlistInterest);
  };

  const handleJoinPriorityWaitlistClick = () => {
    const activeCard = VIRTUAL_CARDS.find((c) => c.id === selectedCardId) || VIRTUAL_CARDS[0];
    openWaitlistFor(activeCard.name as WaitlistInterest);
  };

  const handleWaitlistSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setWaitlistError(null);
    const cleanEmail = waitlistEmail.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

    if (!cleanEmail || !emailRegex.test(cleanEmail)) {
      setWaitlistError('Please enter a valid email address for priority card issuance.');
      return;
    }

    setSubmitting(true);
    const category =
      waitlistTier === 'ALPHATRDX Telegram Mini-App' ? 'telegram-mini-app' : 'virtual-cards';

    try {
      const response = await fetch('/api/exchanger/waitlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          preferredCategory: category,
          preferredPair: waitlistTier,
        }),
      });

      if (!response.ok && response.status === 400) {
        const errBody = (await response.json().catch(() => ({}))) as { error?: string };
        if (errBody.error) {
          setWaitlistError(errBody.error);
          setSubmitting(false);
          return;
        }
      }

      const confirmed: SavedCardWaitlist = {
        email: cleanEmail,
        tier: waitlistTier,
        registeredAtIso: new Date().toISOString(),
      };
      localStorage.setItem(VIRTUAL_CARD_WAITLIST_KEY, JSON.stringify(confirmed));
      setSavedEntry(confirmed);
    } catch {
      const confirmed: SavedCardWaitlist = {
        email: cleanEmail,
        tier: waitlistTier,
        registeredAtIso: new Date().toISOString(),
      };
      localStorage.setItem(VIRTUAL_CARD_WAITLIST_KEY, JSON.stringify(confirmed));
      setSavedEntry(confirmed);
    } finally {
      setSubmitting(false);
    }
  };

  const statusBadgeClass = (status: UpcomingFeatureItem['status']) => {
    if (isWhiteGlass) {
      if (status === 'Launching Soon') {
        return 'text-amber-800 bg-amber-100 border-amber-300';
      }
      if (status === 'Q1 Release') {
        return 'text-emerald-800 bg-emerald-100 border-emerald-300';
      }
      return 'text-sky-800 bg-sky-100 border-sky-300';
    }
    if (status === 'Launching Soon') {
      return 'text-amber-200 bg-amber-500/15 border-amber-400/50';
    }
    if (status === 'Q1 Release') {
      return 'text-emerald-200 bg-emerald-500/15 border-emerald-400/50';
    }
    return 'text-sky-200 bg-sky-500/15 border-sky-400/50';
  };

  return (
    <section
      aria-labelledby="alphatrdx-virtual-cards-heading"
      className={`relative overflow-hidden rounded-3xl p-5 sm:p-8 lg:p-10 space-y-10 ${
        isWhiteGlass
          ? 'wg-glass-panel'
          : 'bg-[#090E1B]/90 backdrop-blur-xl border border-slate-800/90 shadow-2xl'
      }`}
    >
      {/* Subtle Ambient Institutional Lighting */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -top-28 -left-24 w-96 h-96 rounded-full blur-[120px] ${
          isWhiteGlass ? 'bg-amber-400/15' : 'bg-amber-500/10'
        }`}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute top-16 -right-24 w-96 h-96 rounded-full blur-[120px] ${
          isWhiteGlass ? 'bg-sky-400/12' : 'bg-emerald-500/10'
        }`}
      />

      {/* Section Header */}
      <div
        className={`relative z-10 flex flex-wrap items-end justify-between gap-5 pb-6 border-b ${
          isWhiteGlass ? 'border-slate-300/70' : 'border-slate-800/85'
        }`}
      >
        <div className="space-y-2.5 max-w-2xl">
          <div
            className={`flex flex-wrap items-center gap-2 text-xs font-mono font-semibold ${
              isWhiteGlass ? 'text-amber-700' : 'text-amber-400/95'
            }`}
          >
            <span>Private Card Issuance</span>
            <span aria-hidden="true">·</span>
            <span className={isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'}>
              Visa &amp; Mastercard Network
            </span>
            <span aria-hidden="true">·</span>
            <span className={isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}>Coming Soon</span>
          </div>

          {mode === 'page' ? (
            <h1
              id="alphatrdx-virtual-cards-heading"
              className={`font-display font-extrabold text-2xl sm:text-4xl tracking-tight leading-tight text-balance ${
                isWhiteGlass ? 'text-slate-900' : 'text-white'
              }`}
            >
              ALPHATRDX Virtual Cards &amp; Upcoming Ecosystem
            </h1>
          ) : (
            <h2
              id="alphatrdx-virtual-cards-heading"
              className={`font-display font-extrabold text-2xl sm:text-3xl tracking-tight leading-tight text-balance ${
                isWhiteGlass ? 'text-slate-900' : 'text-white'
              }`}
            >
              ALPHATRDX Virtual Cards &amp; Upcoming Ecosystem
            </h2>
          )}

          <p
            className={`text-sm leading-relaxed ${
              isWhiteGlass ? 'text-slate-600' : 'text-slate-300/90'
            }`}
          >
            Spend crypto and platform balances globally with institutional metallic virtual cards, backed by instant wallet top-ups, mobile tap-to-pay, and our expanding liquidity suite.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {mode === 'section' && (
            <button
              type="button"
              onClick={() => onSelectSection('virtual-cards')}
              className={`px-4 py-2.5 rounded-xl border text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                isWhiteGlass
                  ? 'wg-neu-button text-slate-900 hover:text-amber-800'
                  : 'border-slate-700/90 bg-slate-900/75 hover:border-amber-400/60 text-slate-200 hover:text-white'
              }`}
            >
              Open Full Showcase
            </button>
          )}
          <button
            type="button"
            onClick={handleJoinPriorityWaitlistClick}
            className={`px-5 py-2.5 rounded-xl text-sm font-bold transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              isWhiteGlass
                ? 'wg-gold-button text-slate-950'
                : 'bg-gradient-to-r from-amber-600 via-amber-500 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white shadow-lg shadow-amber-950/40'
            }`}
          >
            <CreditCard className="w-4 h-4" />
            <span>Join Priority Waitlist</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 1. Interactive 3D-Style Virtual Card Showcase (dark metallic card faces preserved) */}
      <div className="relative z-10 space-y-7">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 xl:gap-8 items-start">
          {VIRTUAL_CARDS.map((card) => (
            <InteractiveVirtualCard
              key={card.id}
              card={card}
              isSelected={selectedCardId === card.id}
              onSelect={() => handleSelectCard(card)}
            />
          ))}
        </div>

        {/* Realistic Card Highlights Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {CARD_HIGHLIGHTS.map(({ title, detail, Icon, tone }) => (
            <div
              key={title}
              className={`p-4 rounded-xl space-y-2 ${
                isWhiteGlass
                  ? 'wg-neu-inset'
                  : 'bg-slate-950/65 border border-slate-800/90'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    tone === 'gold'
                      ? isWhiteGlass
                        ? 'text-amber-700'
                        : 'text-amber-400'
                      : isWhiteGlass
                        ? 'text-emerald-700'
                        : 'text-emerald-400'
                  }`}
                />
                <span
                  className={`text-[11px] font-mono ${
                    isWhiteGlass ? 'text-slate-600' : 'text-slate-500'
                  }`}
                >
                  Included
                </span>
              </div>
              <div
                className={`font-display font-bold text-sm leading-snug ${
                  isWhiteGlass ? 'text-slate-900' : 'text-white'
                }`}
              >
                {title}
              </div>
              <p
                className={`text-xs leading-relaxed ${
                  isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                }`}
              >
                {detail}
              </p>
            </div>
          ))}
        </div>

        {/* Priority Waitlist Callout & Inline Registration Drawer */}
        <div
          ref={waitlistRef}
          className={`rounded-2xl p-5 sm:p-6 space-y-5 border ${
            isWhiteGlass
              ? 'wg-neu-card border-amber-300/75'
              : 'border-amber-500/30 bg-gradient-to-r from-[#111726]/95 via-[#0E1524]/95 to-[#0B1716]/95'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div
                className={`flex items-center gap-2 text-xs font-mono font-semibold ${
                  isWhiteGlass ? 'text-amber-700' : 'text-amber-300'
                }`}
              >
                <Lock className="w-3.5 h-3.5" />
                <span>First-Batch Issuance Allocation · Verified ALPHATRDX Members</span>
              </div>
              <h3
                className={`font-display font-bold text-base sm:text-lg ${
                  isWhiteGlass ? 'text-slate-900' : 'text-white'
                }`}
              >
                Reserve your {selectedCardId === 'black-visa' ? 'ALPHATRDX Black Visa' : 'ALPHATRDX Platinum Mastercard'}
              </h3>
              <p
                className={`text-xs max-w-2xl ${
                  isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                }`}
              >
                Priority waitlist members receive zero issuance fee on their first virtual card plus early access to Apple Pay, Google Pay, and global ad-spend BIN limits.
              </p>
            </div>

            {!waitlistOpen && !savedEntry && (
              <button
                type="button"
                onClick={handleJoinPriorityWaitlistClick}
                className={`px-5 py-2.5 rounded-xl text-sm font-bold shadow-md transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
                  isWhiteGlass
                    ? 'wg-gold-button text-slate-950'
                    : 'bg-gradient-to-r from-amber-600 via-amber-500 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white'
                }`}
              >
                <span>Join Priority Waitlist</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>

          {savedEntry && !waitlistOpen ? (
            <div
              className={`flex flex-wrap items-center justify-between gap-3 pt-4 border-t text-xs ${
                isWhiteGlass ? 'border-slate-300/70' : 'border-slate-800/80'
              }`}
            >
              <div
                className={`flex items-center gap-2.5 ${
                  isWhiteGlass ? 'text-emerald-700' : 'text-emerald-300'
                }`}
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  Priority spot reserved for{' '}
                  <strong className={isWhiteGlass ? 'text-slate-900' : 'text-white'}>
                    {savedEntry.email}
                  </strong>{' '}
                  ({savedEntry.tier}).
                </span>
              </div>
              <button
                type="button"
                onClick={() => setWaitlistOpen(true)}
                className={`font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  isWhiteGlass
                    ? 'text-amber-700 hover:text-amber-900'
                    : 'text-amber-300 hover:text-amber-200'
                }`}
              >
                Update preference
              </button>
            </div>
          ) : null}

          {waitlistOpen && (
            <form
              onSubmit={handleWaitlistSubmit}
              className={`pt-4 border-t space-y-4 ${
                isWhiteGlass ? 'border-slate-300/70' : 'border-slate-800/85'
              }`}
            >
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                <div className="md:col-span-4 space-y-1.5">
                  <label
                    className={`block text-xs font-semibold ${
                      isWhiteGlass ? 'text-slate-700' : 'text-slate-300'
                    }`}
                  >
                    Preferred Allocation
                  </label>
                  <select
                    value={waitlistTier}
                    onChange={(e) => setWaitlistTier(e.target.value as WaitlistInterest)}
                    className={`w-full px-3.5 py-2.5 rounded-xl text-sm focus:outline-none ${
                      isWhiteGlass
                        ? 'wg-neu-inset text-slate-900 focus:border-amber-500'
                        : 'bg-slate-950/90 border border-slate-700/90 text-white focus:border-amber-400'
                    }`}
                  >
                    <option value="ALPHATRDX Black Visa">ALPHATRDX Black Visa</option>
                    <option value="ALPHATRDX Platinum Mastercard">ALPHATRDX Platinum Mastercard</option>
                    <option value="Both Virtual Cards">Both Virtual Cards</option>
                    <option value="ALPHATRDX Telegram Mini-App">ALPHATRDX Telegram Mini-App</option>
                  </select>
                </div>

                <div className="md:col-span-5 space-y-1.5">
                  <label
                    className={`block text-xs font-semibold ${
                      isWhiteGlass ? 'text-slate-700' : 'text-slate-300'
                    }`}
                  >
                    Email Address for Launch Invite
                  </label>
                  <input
                    ref={emailInputRef}
                    type="email"
                    required
                    value={waitlistEmail}
                    onChange={(e) => setWaitlistEmail(e.target.value)}
                    placeholder="client@domain.com"
                    className={`w-full px-3.5 py-2.5 rounded-xl text-sm focus:outline-none ${
                      isWhiteGlass
                        ? 'wg-neu-inset text-slate-900 placeholder:text-slate-500 focus:border-amber-500'
                        : 'bg-slate-950/90 border border-slate-700/90 text-white placeholder:text-slate-500 focus:border-amber-400'
                    }`}
                  />
                </div>

                <div className="md:col-span-3 flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={submitting}
                    className={`flex-1 py-2.5 px-4 rounded-xl disabled:opacity-60 text-sm font-bold transition-colors whitespace-nowrap cursor-pointer ${
                      isWhiteGlass
                        ? 'wg-gold-button text-slate-950'
                        : 'bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white'
                    }`}
                  >
                    {submitting ? 'Reserving...' : 'Confirm Spot'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setWaitlistOpen(false)}
                    aria-label="Close waitlist form"
                    className={`p-2.5 rounded-xl border transition-colors shrink-0 cursor-pointer ${
                      isWhiteGlass
                        ? 'wg-neu-button text-slate-700 hover:text-slate-950'
                        : 'border-slate-700/90 bg-slate-900/80 text-slate-400 hover:text-white'
                    }`}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {waitlistError && (
                <p
                  className={`text-xs font-medium ${
                    isWhiteGlass ? 'text-rose-700' : 'text-rose-300'
                  }`}
                >
                  {waitlistError}
                </p>
              )}

              {savedEntry && (
                <div
                  className={`flex items-center gap-2 text-xs ${
                    isWhiteGlass ? 'text-emerald-700' : 'text-emerald-300'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    Saved to priority queue for{' '}
                    <strong className={isWhiteGlass ? 'text-slate-900' : 'text-white'}>
                      {savedEntry.email}
                    </strong>{' '}
                    ({savedEntry.tier}).
                  </span>
                </div>
              )}
            </form>
          )}
        </div>
      </div>

      {/* 2. Upcoming Features Roadmap Grid */}
      <div
        className={`relative z-10 pt-8 border-t space-y-5 ${
          isWhiteGlass ? 'border-slate-300/70' : 'border-slate-800/85'
        }`}
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-1">
            <div
              className={`flex items-center gap-2 text-xs font-mono font-semibold ${
                isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Ecosystem Expansion Pipeline</span>
            </div>
            <h3
              className={`font-display font-extrabold text-xl sm:text-2xl tracking-tight ${
                isWhiteGlass ? 'text-slate-900' : 'text-white'
              }`}
            >
              Upcoming Features
            </h3>
          </div>
          <button
            type="button"
            onClick={() => onSelectSection('roadmap')}
            className={`text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
              isWhiteGlass
                ? 'text-amber-700 hover:text-amber-900'
                : 'text-amber-300 hover:text-amber-200'
            }`}
          >
            <span>View Full Platform Roadmap</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {UPCOMING_FEATURES.map((feature) => {
            const Icon = feature.Icon;
            return (
              <div
                key={feature.id}
                className={`group p-5 rounded-2xl border transition-colors flex flex-col justify-between gap-4 ${
                  isWhiteGlass
                    ? 'wg-neu-tile hover:border-amber-400/75'
                    : 'bg-[#0D1425]/85 border-slate-800 hover:border-amber-400/45'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          isWhiteGlass
                            ? 'wg-neu-inset text-amber-700'
                            : 'bg-slate-900 border border-slate-700/80 text-amber-400'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </span>
                      <span
                        className={`font-mono text-xs tabular-nums ${
                          isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                        }`}
                      >
                        {feature.index}.
                      </span>
                    </div>

                    <span
                      className={`px-2.5 py-1 rounded-md border text-[11px] font-mono font-semibold whitespace-nowrap shrink-0 ${statusBadgeClass(
                        feature.status
                      )}`}
                    >
                      {feature.status}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <h4
                      className={`font-display font-bold text-base sm:text-lg tracking-tight ${
                        isWhiteGlass ? 'text-slate-900' : 'text-white'
                      }`}
                    >
                      {feature.title}
                    </h4>
                    <p
                      className={`text-sm leading-relaxed ${
                        isWhiteGlass ? 'text-slate-600' : 'text-slate-300'
                      }`}
                    >
                      {feature.description}
                    </p>
                  </div>
                </div>

                <div
                  className={`pt-3 border-t flex flex-wrap items-center justify-between gap-2 text-xs ${
                    isWhiteGlass ? 'border-slate-300/70' : 'border-slate-800/85'
                  }`}
                >
                  <span className={isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}>
                    {feature.highlights}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (feature.targetSection) {
                        onSelectSection(feature.targetSection);
                      } else if (feature.waitlistInterest) {
                        openWaitlistFor(feature.waitlistInterest);
                      }
                    }}
                    className={`inline-flex items-center gap-1.5 font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      isWhiteGlass
                        ? 'text-amber-700 hover:text-amber-900'
                        : 'text-amber-300 hover:text-amber-200'
                    }`}
                  >
                    <span>{feature.ctaLabel}</span>
                    <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
