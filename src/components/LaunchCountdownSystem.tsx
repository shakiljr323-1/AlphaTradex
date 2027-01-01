import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CalendarPlus,
  Check,
  CheckCircle2,
  Clock,
  Compass,
  Copy,
  Cpu,
  Globe2,
  LayoutGrid,
  Lock,
  ShieldCheck,
  Unlock,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { DEFAULT_LAUNCH_COUNTDOWN_CONFIG } from '../constants/defaults';
import { useTheme } from '../context/ThemeContext';
import { LaunchCountdownConfig } from '../types/platform';
import obsidianVaultBackdrop from '../assets/images/countdown_obsidian_vault_1798732639275.jpg';

export interface CountdownParts {
  days: string;
  hours: string;
  minutes: string;
  seconds: string;
  daysNum: number;
  hoursNum: number;
  minutesNum: number;
  secondsNum: number;
  totalRemainingMs: number;
  targetMs: number;
  isUnlocked: boolean;
  formattedTarget: string;
}

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

function formatInTimezone(timestampMs: number, timeZone: string): { date: string; time: string } {
  try {
    const dt = new Date(timestampMs);
    const date = new Intl.DateTimeFormat('en-US', {
      timeZone,
      month: 'short',
      day: 'numeric',
    }).format(dt);
    const time = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(dt);
    return { date, time };
  } catch {
    return { date: 'Dec 31', time: '11:59 PM' };
  }
}

function escapeIcsText(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

function toIcsUtcStamp(ms: number): string {
  const iso = new Date(ms).toISOString();
  return iso.replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

function downloadLaunchCalendarIcs(targetMs: number, headline: string): void {
  const startStamp = toIcsUtcStamp(targetMs);
  const endStamp = toIcsUtcStamp(targetMs + 60 * 60 * 1000);
  const nowStamp = toIcsUtcStamp(Date.now());
  const url = typeof window !== 'undefined' ? window.location.origin : 'https://alphatrdx.com';

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ALPHATRDX//Launch Chronograph//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:alphatrdx-launch-${targetMs}@alphatrdx.com`,
    `DTSTAMP:${nowStamp}`,
    `DTSTART:${startStamp}`,
    `DTEND:${endStamp}`,
    `SUMMARY:${escapeIcsText('ALPHATRDX Official Midnight Launch')}`,
    `DESCRIPTION:${escapeIcsText(`${headline} — Visit ${url}`)}`,
    `URL:${url}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = 'alphatrdx-official-launch.ics';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
}

const WORLD_HUBS = [
  { id: 'utc', label: 'UTC', city: 'Global Sync', zone: 'UTC' },
  { id: 'bd', label: 'BST', city: 'Dhaka', zone: 'Asia/Dhaka' },
  { id: 'uk', label: 'GMT', city: 'London', zone: 'Europe/London' },
  { id: 'ny', label: 'EST', city: 'New York', zone: 'America/New_York' },
  { id: 'ae', label: 'GST', city: 'Dubai', zone: 'Asia/Dubai' },
  { id: 'sg', label: 'SGT', city: 'Singapore', zone: 'Asia/Singapore' },
] as const;

interface LaunchPillar {
  id: string;
  index: string;
  title: string;
  shortLabel: string;
  detail: string;
  architectureNote: string;
  highlights: string[];
  unlockPhase: string;
  baseReadiness: number;
}

const LAUNCH_PILLARS: LaunchPillar[] = [
  {
    id: 'perps',
    index: '01',
    title: '100x Perpetual Futures Engine',
    shortLabel: 'Perpetual Futures',
    detail: 'Sub-millisecond order matching with deep cross-margin liquidity pools.',
    architectureNote: 'Unified collateral desk supporting isolated and cross-margin strategies across major crypto and FX pairs.',
    highlights: [
      'Up to 100x institutional leverage controls',
      'Automated funding-rate balancing',
      'Real-time liquidation shield & depth book',
    ],
    unlockPhase: 'Midnight Release Window',
    baseReadiness: 96,
  },
  {
    id: 'launchpad',
    index: '02',
    title: 'Web3 Token Launchpad & IDO',
    shortLabel: 'Token Launchpad',
    detail: 'Tiered allocation vaults governed by smart-contract vesting schedules.',
    architectureNote: 'Early hardware node holders receive priority allocation weight during curated genesis token offerings.',
    highlights: [
      'Audited multi-chain vesting escrow',
      'Snapshot-verified allocation tiers',
      'One-step claiming after listing',
    ],
    unlockPhase: 'Midnight Release Window',
    baseReadiness: 94,
  },
  {
    id: 'copytrade',
    index: '03',
    title: '1-Click AI Copy Trading',
    shortLabel: 'AI Copy Trading',
    detail: 'Verified quantitative desks mirrored directly into your trading vault.',
    architectureNote: 'Choose risk-capped algorithmic mandates with live drawdown guardrails and transparent historical reporting.',
    highlights: [
      'Per-position max risk limiters',
      'Live desk performance attribution',
      'Instant pause or rebalance anytime',
    ],
    unlockPhase: 'Midnight Release Window',
    baseReadiness: 98,
  },
  {
    id: 'staking',
    index: '04',
    title: '$ALPHATRDX Staking & Airdrop',
    shortLabel: 'Staking & Airdrop',
    detail: 'Genesis snapshot rewards allocated to early pre-booked hardware nodes.',
    architectureNote: 'Dedicated reward vaults distribute weekly yield cycles alongside genesis ecosystem airdrop eligibility.',
    highlights: [
      'Weekly Friday claim & settlement rhythm',
      'Genesis multiplier for active node owners',
      'On-chain proof of allocation balance',
    ],
    unlockPhase: 'Genesis Snapshot Active',
    baseReadiness: 92,
  },
];

export function useMidnightCountdown(config?: LaunchCountdownConfig): CountdownParts {
  const effective = config || DEFAULT_LAUNCH_COUNTDOWN_CONFIG;
  const targetMs = useMemo(() => {
    const parsed = Date.parse(effective.targetTimestampIso || '');
    return Number.isFinite(parsed)
      ? parsed
      : Date.parse(DEFAULT_LAUNCH_COUNTDOWN_CONFIG.targetTimestampIso);
  }, [effective.targetTimestampIso]);

  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (effective.simulateMidnightUnlock) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [effective.simulateMidnightUnlock, targetMs]);

  const rawRemaining = Math.max(0, targetMs - nowMs);
  const isUnlocked = Boolean(effective.simulateMidnightUnlock) || rawRemaining <= 0;
  const remaining = isUnlocked ? 0 : rawRemaining;

  const totalSec = Math.floor(remaining / 1000);
  const daysNum = Math.floor(totalSec / 86400);
  const hoursNum = Math.floor((totalSec % 86400) / 3600);
  const minutesNum = Math.floor((totalSec % 3600) / 60);
  const secondsNum = totalSec % 60;

  const formattedTarget = useMemo(() => {
    try {
      return new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZoneName: 'short',
      }).format(new Date(targetMs));
    } catch {
      return 'Dec 31, 2026 · 11:59 PM';
    }
  }, [targetMs]);

  return {
    days: pad2(daysNum),
    hours: pad2(hoursNum),
    minutes: pad2(minutesNum),
    seconds: pad2(secondsNum),
    daysNum,
    hoursNum,
    minutesNum,
    secondsNum,
    totalRemainingMs: remaining,
    targetMs,
    isUnlocked,
    formattedTarget,
  };
}

interface LaunchCountdownTickerProps {
  config?: LaunchCountdownConfig;
  onOpenModal: () => void;
}

export const LaunchCountdownTicker: React.FC<LaunchCountdownTickerProps> = ({
  config,
  onOpenModal,
}) => {
  const { isWhiteGlass } = useTheme();
  const effective = config || DEFAULT_LAUNCH_COUNTDOWN_CONFIG;
  const countdown = useMidnightCountdown(effective);

  if (effective.enabled === false) return null;

  const headline = countdown.isUnlocked
    ? 'ALPHATRDX Official Midnight Launch is live — all ecosystem modules are active'
    : effective.headline || DEFAULT_LAUNCH_COUNTDOWN_CONFIG.headline;

  return (
    <div
      role="region"
      aria-label="ALPHATRDX Launch Countdown Notification"
      className={`sticky top-0 z-50 h-11 border-b transition-colors ${
        isWhiteGlass
          ? countdown.isUnlocked
            ? 'wg-glass-bar border-emerald-300/80'
            : 'wg-glass-bar border-slate-200/90'
          : countdown.isUnlocked
            ? 'glass-obsidian-bar border-emerald-400/35 shadow-[0_6px_26px_rgba(16,185,129,0.16)]'
            : 'glass-obsidian-bar border-amber-400/25 shadow-[0_6px_26px_rgba(0,0,0,0.55)]'
      }`}
    >
      <div className="max-w-[1440px] mx-auto h-full px-3 sm:px-5 lg:px-6 flex items-center justify-between gap-2.5 sm:gap-4">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <span
            className={`inline-flex items-center justify-center w-6 h-6 rounded-lg shrink-0 ${
              isWhiteGlass
                ? countdown.isUnlocked
                  ? 'wg-neu-inset text-emerald-700'
                  : 'wg-neu-inset text-amber-700'
                : countdown.isUnlocked
                  ? 'neu-obsidian-inset text-emerald-300'
                  : 'neu-obsidian-inset text-amber-300'
            }`}
          >
            {countdown.isUnlocked ? <Unlock className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
          </span>
          <span
            className={`text-[11px] sm:text-xs font-semibold truncate ${
              isWhiteGlass ? 'text-slate-800' : 'text-amber-50/95'
            }`}
          >
            {headline}
          </span>
        </div>

        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <div
            aria-live="off"
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-mono text-[11px] sm:text-xs font-bold tabular-nums tracking-wider whitespace-nowrap ${
              isWhiteGlass
                ? countdown.isUnlocked
                  ? 'wg-neu-inset border-emerald-400/60 text-emerald-800'
                  : 'wg-neu-inset border-amber-400/50 text-slate-900'
                : countdown.isUnlocked
                  ? 'neu-obsidian-inset border-emerald-400/45 text-emerald-300'
                  : 'neu-obsidian-inset border-amber-400/30 text-amber-200'
            }`}
          >
            <span>{countdown.days}d</span>
            <span className={isWhiteGlass ? 'text-amber-600' : 'text-amber-500/60'}>:</span>
            <span>{countdown.hours}h</span>
            <span className={isWhiteGlass ? 'text-amber-600' : 'text-amber-500/60'}>:</span>
            <span>{countdown.minutes}m</span>
            <span className={isWhiteGlass ? 'text-amber-600' : 'text-amber-500/60'}>:</span>
            <span
              className={
                countdown.isUnlocked
                  ? isWhiteGlass
                    ? 'text-emerald-700'
                    : 'text-emerald-200'
                  : isWhiteGlass
                    ? 'text-amber-700'
                    : 'text-amber-400'
              }
            >
              {countdown.seconds}s
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenModal}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] sm:text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
              countdown.isUnlocked
                ? 'bg-gradient-to-r from-emerald-400 to-teal-400 hover:brightness-105 text-slate-950 border border-emerald-200/70 shadow-[0_0_16px_rgba(16,185,129,0.35)]'
                : isWhiteGlass
                  ? 'wg-gold-button text-slate-950'
                  : 'neu-gold-button text-slate-950'
            }`}
          >
            <Compass className="w-3.5 h-3.5 shrink-0" />
            <span>Chronograph</span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface ChronographDialProps {
  countdown: CountdownParts;
  selectedHubCity: string;
  selectedHubLabel: string;
  selectedHubFormatted: string;
}

const ChronographDial: React.FC<ChronographDialProps> = ({
  countdown,
  selectedHubCity,
  selectedHubLabel,
  selectedHubFormatted,
}) => {
  const daysRatio = countdown.isUnlocked ? 1 : Math.min(1, Math.max(0.02, countdown.daysNum / 365));
  const hoursRatio = countdown.isUnlocked ? 1 : Math.min(1, Math.max(0.02, (24 - countdown.hoursNum) / 24));
  const minutesRatio = countdown.isUnlocked ? 1 : Math.min(1, Math.max(0.02, (60 - countdown.minutesNum) / 60));
  const secondsRatio = countdown.isUnlocked ? 1 : Math.min(1, Math.max(0.015, (60 - countdown.secondsNum) / 60));

  const ringCirc = (r: number) => 2 * Math.PI * r;
  const strokePrimary = countdown.isUnlocked ? '#34d399' : '#fbbf24';
  const strokeSecondary = countdown.isUnlocked ? '#6ee7b7' : '#f59e0b';
  const secondAngle = countdown.isUnlocked ? 360 : (60 - countdown.secondsNum) * 6;

  const ticks = useMemo(
    () =>
      Array.from({ length: 60 }, (_, idx) => {
        const angleRad = ((idx * 6 - 90) * Math.PI) / 180;
        const isMajor = idx % 5 === 0;
        const innerR = isMajor ? 226 : 234;
        const outerR = 244;
        return {
          idx,
          isMajor,
          x1: 260 + Math.cos(angleRad) * innerR,
          y1: 260 + Math.sin(angleRad) * innerR,
          x2: 260 + Math.cos(angleRad) * outerR,
          y2: 260 + Math.sin(angleRad) * outerR,
        };
      }),
    []
  );

  return (
    <div className="relative mx-auto w-full max-w-[520px] aspect-square flex items-center justify-center">
      {/* Outer Soft Atmospheric Halo */}
      <div
        className="pointer-events-none absolute inset-6 rounded-full opacity-55"
        style={{
          background: countdown.isUnlocked
            ? 'radial-gradient(circle, rgba(16,185,129,0.22) 0%, rgba(245,158,11,0.08) 42%, transparent 72%)'
            : 'radial-gradient(circle, rgba(251,191,36,0.2) 0%, rgba(217,119,6,0.07) 44%, transparent 72%)',
        }}
        aria-hidden="true"
      />

      {/* Precision SVG Mechanical Chronograph */}
      <svg viewBox="0 0 520 520" className="w-full h-full drop-shadow-[0_24px_65px_rgba(0,0,0,0.8)]" aria-hidden="true">
        <defs>
          <linearGradient id="atxBezelGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={countdown.isUnlocked ? '#6ee7b7' : '#fef3c7'} stopOpacity="0.6" />
            <stop offset="45%" stopColor={countdown.isUnlocked ? '#10b981' : '#d97706'} stopOpacity="0.28" />
            <stop offset="100%" stopColor="#090b10" stopOpacity="0.9" />
          </linearGradient>
          <radialGradient id="atxDialFace" cx="50%" cy="38%" r="64%">
            <stop offset="0%" stopColor="#1b1e29" />
            <stop offset="68%" stopColor="#0d1017" />
            <stop offset="100%" stopColor="#07090d" />
          </radialGradient>
        </defs>

        {/* Outer Bezel Chassis */}
        <circle cx="260" cy="260" r="254" fill="url(#atxDialFace)" stroke="url(#atxBezelGrad)" strokeWidth="1.5" />
        <circle cx="260" cy="260" r="218" fill="none" stroke="rgba(251,191,36,0.12)" strokeWidth="1" />

        {/* 60 Precision Watchmaker Tick Marks */}
        {ticks.map((tick) => (
          <line
            key={tick.idx}
            x1={tick.x1}
            y1={tick.y1}
            x2={tick.x2}
            y2={tick.y2}
            stroke={tick.isMajor ? strokePrimary : 'rgba(244,241,234,0.28)'}
            strokeWidth={tick.isMajor ? 2.2 : 1}
            strokeLinecap="round"
            opacity={tick.isMajor ? 0.9 : 0.65}
          />
        ))}

        {/* Track 1: Days (Outer Ring) */}
        <circle cx="260" cy="260" r="205" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="5" />
        <circle
          cx="260"
          cy="260"
          r="205"
          fill="none"
          stroke={strokeSecondary}
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={ringCirc(205)}
          strokeDashoffset={ringCirc(205) * (1 - daysRatio)}
          transform="rotate(-90 260 260)"
          className="transition-all duration-700 ease-out"
          opacity="0.88"
        />

        {/* Track 2: Hours */}
        <circle cx="260" cy="260" r="188" fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="4" />
        <circle
          cx="260"
          cy="260"
          r="188"
          fill="none"
          stroke="#fde68a"
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={ringCirc(188)}
          strokeDashoffset={ringCirc(188) * (1 - hoursRatio)}
          transform="rotate(-90 260 260)"
          className="transition-all duration-700 ease-out"
          opacity="0.72"
        />

        {/* Track 3: Minutes */}
        <circle cx="260" cy="260" r="172" fill="none" stroke="rgba(255,255,255,0.045)" strokeWidth="3.2" />
        <circle
          cx="260"
          cy="260"
          r="172"
          fill="none"
          stroke={strokePrimary}
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeDasharray={ringCirc(172)}
          strokeDashoffset={ringCirc(172) * (1 - minutesRatio)}
          transform="rotate(-90 260 260)"
          className="transition-all duration-500 ease-out"
          opacity="0.85"
        />

        {/* Track 4: Seconds (Precision Inner Sweep) */}
        <circle cx="260" cy="260" r="158" fill="none" stroke="rgba(251,191,36,0.12)" strokeWidth="2" strokeDasharray="2 6" />
        <circle
          cx="260"
          cy="260"
          r="158"
          fill="none"
          stroke={strokePrimary}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeDasharray={ringCirc(158)}
          strokeDashoffset={ringCirc(158) * (1 - secondsRatio)}
          transform="rotate(-90 260 260)"
          className="transition-all duration-300 ease-out"
        />

        {/* Rotating Reticle Indicator Marker for Seconds */}
        <g transform={`rotate(${secondAngle} 260 260)`} className="transition-transform duration-300 ease-out">
          <line x1="260" y1="30" x2="260" y2="54" stroke={strokePrimary} strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="260" cy="102" r="4" fill={countdown.isUnlocked ? '#6ee7b7' : '#fef3c7'} />
        </g>

        {/* Inner Sapphire Aperture Frame */}
        <circle
          cx="260"
          cy="260"
          r="142"
          fill="rgba(9,11,16,0.82)"
          stroke="rgba(251,191,36,0.22)"
          strokeWidth="1"
        />
      </svg>

      {/* Center Digital Aperture Content */}
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-10 text-center">
        <div className="text-[11px] font-medium tracking-[0.22em] uppercase text-amber-300/85 mb-2">
          {countdown.isUnlocked ? 'Launch Unlocked' : `${selectedHubCity} · ${selectedHubLabel}`}
        </div>

        <div
          key={`${countdown.days}-${countdown.hours}-${countdown.minutes}-${countdown.seconds}`}
          className={`font-mono font-extrabold text-3xl sm:text-4xl tracking-tight tabular-nums leading-none ${
            countdown.isUnlocked ? 'text-emerald-300' : 'text-gold-gradient'
          }`}
        >
          {countdown.days}:{countdown.hours}:{countdown.minutes}
        </div>

        <div className="mt-2 flex items-baseline gap-2">
          <span className="text-[11px] uppercase tracking-[0.18em] text-slate-400">Seconds</span>
          <span
            key={`sec-dial-${countdown.seconds}`}
            className={`animate-atx-flip-tick font-mono font-bold text-xl tabular-nums ${
              countdown.isUnlocked ? 'text-emerald-200' : 'text-amber-100'
            }`}
          >
            {countdown.seconds}
          </span>
        </div>

        <div className="mt-4 pt-3 border-t border-amber-400/15 w-40 text-[11px] font-mono text-slate-300 tabular-nums">
          {selectedHubFormatted}
        </div>

        <div className="mt-2.5 flex items-center justify-center gap-3 text-[10px] text-slate-400">
          <span>Days</span>
          <span aria-hidden="true">·</span>
          <span>Hours</span>
          <span aria-hidden="true">·</span>
          <span>Minutes</span>
        </div>
      </div>
    </div>
  );
};

interface HolographicCountdownModalProps {
  open: boolean;
  onClose: () => void;
  config?: LaunchCountdownConfig;
  onReserveNode: () => void;
}

export const HolographicCountdownModal: React.FC<HolographicCountdownModalProps> = ({
  open,
  onClose,
  config,
  onReserveNode,
}) => {
  const effective = config || DEFAULT_LAUNCH_COUNTDOWN_CONFIG;
  const countdown = useMidnightCountdown(effective);
  const [tilt, setTilt] = useState({ rx: 2, ry: -2 });
  const [viewMode, setViewMode] = useState<'monoliths' | 'dial'>('monoliths');
  const [selectedHubId, setSelectedHubId] = useState<string>('utc');
  const [activePillarId, setActivePillarId] = useState<string>(LAUNCH_PILLARS[0].id);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [bgFailed, setBgFailed] = useState<boolean>(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const prevSecRef = useRef<number>(countdown.secondsNum);

  const playEscapementTick = useCallback(() => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1480, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.025);
      gain.gain.setValueAtTime(0.032, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.05);
    } catch {
      // Ignore audio errors on restricted environments
    }
  }, []);

  useEffect(() => {
    if (!open || !soundEnabled || countdown.isUnlocked) return;
    if (prevSecRef.current !== countdown.secondsNum) {
      prevSecRef.current = countdown.secondsNum;
      playEscapementTick();
    }
  }, [open, soundEnabled, countdown.secondsNum, countdown.isUnlocked, playEscapementTick]);

  useEffect(() => {
    return () => {
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => undefined);
        audioCtxRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  const selectedHub = useMemo(
    () => WORLD_HUBS.find((h) => h.id === selectedHubId) || WORLD_HUBS[0],
    [selectedHubId]
  );

  const selectedHubStamp = useMemo(
    () => formatInTimezone(countdown.targetMs, selectedHub.zone),
    [countdown.targetMs, selectedHub.zone]
  );

  const activePillar = useMemo(
    () => LAUNCH_PILLARS.find((p) => p.id === activePillarId) || LAUNCH_PILLARS[0],
    [activePillarId]
  );

  if (!open) return null;

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: Number((-ny * 6).toFixed(2)),
      ry: Number((nx * 7).toFixed(2)),
    });
  };

  const resetTilt = () => setTilt({ rx: 2, ry: -2 });

  const handleCopyLaunchInfo = async () => {
    const url = typeof window !== 'undefined' ? window.location.origin : 'https://alphatrdx.com';
    const message = countdown.isUnlocked
      ? `ALPHATRDX Official Launch is live: ${url}`
      : `ALPHATRDX Official Launch in ${countdown.days}d ${countdown.hours}h ${countdown.minutes}m ${countdown.seconds}s — ${url}`;
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  const handleAddCalendar = () => {
    downloadLaunchCalendarIcs(
      countdown.targetMs,
      effective.headline || DEFAULT_LAUNCH_COUNTDOWN_CONFIG.headline
    );
  };

  const units = [
    {
      label: 'Days',
      value: countdown.days,
      sub: countdown.isUnlocked ? 'Complete' : 'Remaining',
      progress: countdown.isUnlocked ? 100 : Math.min(100, Math.max(4, (countdown.daysNum / 365) * 100)),
      accent: false,
    },
    {
      label: 'Hours',
      value: countdown.hours,
      sub: '24-Hour Cycle',
      progress: countdown.isUnlocked ? 100 : Math.min(100, Math.max(4, ((24 - countdown.hoursNum) / 24) * 100)),
      accent: false,
    },
    {
      label: 'Minutes',
      value: countdown.minutes,
      sub: 'Precision Sync',
      progress: countdown.isUnlocked ? 100 : Math.min(100, Math.max(4, ((60 - countdown.minutesNum) / 60) * 100)),
      accent: true,
    },
    {
      label: 'Seconds',
      value: countdown.seconds,
      sub: countdown.isUnlocked ? 'Active' : 'Live Sweep',
      progress: countdown.isUnlocked ? 100 : Math.min(100, Math.max(3, ((60 - countdown.secondsNum) / 60) * 100)),
      accent: true,
    },
  ];

  const elapsedSecondsInMin = countdown.isUnlocked ? 60 : (60 - countdown.secondsNum) % 60;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="holo-countdown-title"
      onPointerMove={handlePointerMove}
      onPointerLeave={resetTilt}
      className="fixed inset-0 z-[90] w-screen h-screen overflow-y-auto obsidian-spotlight-canvas text-white"
    >
      {/* Full-Viewport Architectural Obsidian Vault Backdrop */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        {!bgFailed && (
          <img
            src={obsidianVaultBackdrop}
            alt="Dark obsidian architectural vault illuminated by soft champagne gold rays"
            referrerPolicy="no-referrer"
            onError={() => setBgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover opacity-[0.42] scale-[1.03]"
          />
        )}

        {/* Measured Contrast Scrim for Crisp Typography */}
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: countdown.isUnlocked
              ? 'radial-gradient(ellipse 75% 52% at 50% 0%, rgba(16, 185, 129, 0.2), transparent 64%), linear-gradient(180deg, rgba(8,10,15,0.68) 0%, rgba(8,10,15,0.78) 55%, rgba(7,9,13,0.96) 100%)'
              : 'radial-gradient(ellipse 74% 52% at 50% 0%, rgba(251, 191, 36, 0.16), transparent 62%), linear-gradient(180deg, rgba(8,10,15,0.66) 0%, rgba(8,10,15,0.78) 55%, rgba(7,9,13,0.96) 100%)',
          }}
        />

        {/* Slowly Rotating Hairline Celestial Astrolabe Rings */}
        <svg
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[980px] h-[980px] max-w-none opacity-[0.16]"
          viewBox="0 0 800 800"
          fill="none"
        >
          <g className="animate-atx-orbit-slow">
            <circle cx="400" cy="400" r="370" stroke="#FBBF24" strokeWidth="0.8" strokeDasharray="3 16" />
            <circle cx="400" cy="30" r="3" fill="#FDE68A" />
            <circle cx="400" cy="770" r="3" fill="#F59E0B" />
          </g>
          <g className="animate-atx-orbit-reverse">
            <circle cx="400" cy="400" r="295" stroke="#F59E0B" strokeWidth="0.8" strokeDasharray="2 12" />
            <circle cx="105" cy="400" r="2.5" fill="#FDE68A" />
            <circle cx="695" cy="400" r="2.5" fill="#FBBF24" />
          </g>
          <circle cx="400" cy="400" r="222" stroke="#FDE68A" strokeWidth="0.6" opacity="0.5" />
        </svg>
      </div>

      {/* Main Scrollable Stage */}
      <div className="relative z-10 min-h-screen flex flex-col justify-between max-w-[1360px] mx-auto px-4 sm:px-8 lg:px-12 py-5 sm:py-7 gap-8">
        {/* Clean Minimal Top Bar */}
        <header className="glass-obsidian-gold rounded-2xl px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-display font-extrabold text-sm sm:text-base tracking-wide text-gold-gradient whitespace-nowrap shrink-0">
              ALPHATRDX
            </span>
            <span className="hidden sm:inline text-amber-500/35" aria-hidden="true">·</span>
            <span className="hidden sm:inline text-xs sm:text-sm text-amber-100/90 whitespace-nowrap truncate">
              {countdown.isUnlocked ? 'Official Launch Active' : `Target: ${selectedHubStamp.date}, ${selectedHubStamp.time} ${selectedHub.label}`}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSoundEnabled((prev) => !prev)}
              aria-pressed={soundEnabled}
              aria-label={soundEnabled ? 'Mute mechanical clock tick sound' : 'Enable mechanical clock tick sound'}
              className={`inline-flex items-center justify-center min-h-[40px] min-w-[40px] px-3 rounded-full border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                soundEnabled
                  ? 'bg-amber-400/15 border-amber-300/50 text-amber-200'
                  : 'bg-white/[0.03] border-white/10 text-slate-300 hover:border-amber-400/35 hover:text-amber-200'
              }`}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4 sm:mr-1.5" /> : <VolumeX className="w-4 h-4 sm:mr-1.5" />}
              <span className="hidden sm:inline">{soundEnabled ? 'Tick On' : 'Tick Sound'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close full-screen countdown"
              className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-full neu-obsidian-button text-amber-50 hover:text-amber-300 text-xs sm:text-sm font-semibold shrink-0 cursor-pointer whitespace-nowrap"
            >
              <span>Return</span>
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Center Hero Stage */}
        <main className="my-auto space-y-10 lg:space-y-12">
          {/* Editorial Heading + Clean Mode Switcher */}
          <div className="text-center max-w-3xl mx-auto space-y-4">
            <p className="text-xs sm:text-sm font-medium text-amber-300/90 tracking-wide">
              {countdown.isUnlocked
                ? 'Launch milestone reached · All modules open'
                : 'Global Midnight Release · Synchronized Chronograph'}
            </p>

            <h2
              id="holo-countdown-title"
              className="font-display font-extrabold text-3xl sm:text-5xl lg:text-[3.5rem] text-white tracking-tight leading-[1.06] text-balance"
            >
              {countdown.isUnlocked
                ? 'ALPHATRDX Midnight Launch Is Live'
                : 'The Next Era Begins at Midnight'}
            </h2>

            <p className="text-sm sm:text-base text-slate-300 max-w-2xl mx-auto leading-relaxed">
              {countdown.isUnlocked
                ? 'Perpetual Futures, Web3 Token Launchpad, 1-Click AI Copy Trading, and $ALPHATRDX Staking Vault modules are now live.'
                : effective.headline || DEFAULT_LAUNCH_COUNTDOWN_CONFIG.headline}
            </p>

            {/* Interactive View Switcher + Practical Utilities */}
            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              <div
                role="tablist"
                aria-label="Countdown display style"
                className="inline-flex items-center gap-1 p-1 rounded-full bg-black/45 border border-amber-400/20"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'monoliths'}
                  onClick={() => setViewMode('monoliths')}
                  className={`inline-flex items-center gap-1.5 min-h-[36px] px-4 rounded-full text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    viewMode === 'monoliths'
                      ? 'bg-gradient-to-r from-amber-300 to-amber-500 text-slate-950'
                      : 'text-slate-300 hover:text-amber-200'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span>Split-Flap Vault</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'dial'}
                  onClick={() => setViewMode('dial')}
                  className={`inline-flex items-center gap-1.5 min-h-[36px] px-4 rounded-full text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    viewMode === 'dial'
                      ? 'bg-gradient-to-r from-amber-300 to-amber-500 text-slate-950'
                      : 'text-slate-300 hover:text-amber-200'
                  }`}
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>Chronograph Dial</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleAddCalendar}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-full bg-white/[0.04] hover:bg-amber-400/12 border border-amber-400/25 text-xs font-semibold text-amber-100 transition-colors whitespace-nowrap cursor-pointer"
              >
                <CalendarPlus className="w-3.5 h-3.5 text-amber-300" />
                <span>Add to Calendar</span>
              </button>

              <button
                type="button"
                onClick={handleCopyLaunchInfo}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-full bg-white/[0.04] hover:bg-amber-400/12 border border-white/15 hover:border-amber-400/35 text-xs font-semibold text-slate-200 transition-colors whitespace-nowrap cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-amber-300" />}
                <span>{copied ? 'Copied' : 'Copy Link'}</span>
              </button>
            </div>
          </div>

          {/* Primary Countdown Display Area */}
          {viewMode === 'dial' ? (
            <ChronographDial
              countdown={countdown}
              selectedHubCity={selectedHub.city}
              selectedHubLabel={selectedHub.label}
              selectedHubFormatted={`${selectedHubStamp.date} · ${selectedHubStamp.time}`}
            />
          ) : (
            <div className="max-w-[1160px] mx-auto w-full space-y-6">
              <div style={{ perspective: '1400px' }}>
                <div
                  className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 lg:gap-6 transition-transform duration-300 ease-out"
                  style={{
                    transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
                    transformStyle: 'preserve-3d',
                  }}
                >
                  {units.map((unit, idx) => {
                    const frameAccent = countdown.isUnlocked
                      ? 'border-emerald-400/40 shadow-[0_24px_60px_rgba(16,185,129,0.2)]'
                      : 'border-amber-400/28 shadow-[0_24px_60px_rgba(0,0,0,0.72)]';

                    const digitTone = countdown.isUnlocked
                      ? 'text-emerald-300'
                      : unit.accent
                      ? 'text-gold-gradient'
                      : 'text-amber-50';

                    const barTone = countdown.isUnlocked
                      ? 'from-emerald-400 to-amber-300'
                      : 'from-amber-600 via-amber-300 to-yellow-100';

                    return (
                      <div
                        key={unit.label}
                        className={`relative rounded-[1.75rem] glass-obsidian-gold px-5 py-7 sm:px-7 sm:py-10 lg:py-12 text-center overflow-hidden ${frameAccent}`}
                        style={{ transform: `translateZ(${18 + idx * 5}px)` }}
                      >
                        {/* Gentle Specular Gold Sheen */}
                        <div
                          className="animate-atx-gold-sheen pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-amber-200/[0.08] to-transparent"
                          style={{ animationDelay: `${idx * 1.4}s` }}
                          aria-hidden="true"
                        />

                        {/* Corner Watchmaker Micro-Screws */}
                        <span className="pointer-events-none absolute left-3.5 top-3.5 w-1.5 h-1.5 rounded-full bg-amber-300/35 ring-1 ring-black/60" aria-hidden="true" />
                        <span className="pointer-events-none absolute right-3.5 top-3.5 w-1.5 h-1.5 rounded-full bg-amber-300/35 ring-1 ring-black/60" aria-hidden="true" />
                        <span className="pointer-events-none absolute left-3.5 bottom-3.5 w-1.5 h-1.5 rounded-full bg-amber-300/25 ring-1 ring-black/60" aria-hidden="true" />
                        <span className="pointer-events-none absolute right-3.5 bottom-3.5 w-1.5 h-1.5 rounded-full bg-amber-300/25 ring-1 ring-black/60" aria-hidden="true" />

                        {/* Precision Split-Flap Center Seam & Side Hinges */}
                        <div
                          className="pointer-events-none absolute inset-x-4 top-1/2 h-px bg-gradient-to-r from-transparent via-amber-300/40 to-transparent"
                          aria-hidden="true"
                        />
                        <span
                          className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 w-1 h-5 rounded-full bg-gradient-to-b from-amber-200/80 via-amber-500/80 to-amber-900/80"
                          aria-hidden="true"
                        />
                        <span
                          className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 w-1 h-5 rounded-full bg-gradient-to-b from-amber-200/80 via-amber-500/80 to-amber-900/80"
                          aria-hidden="true"
                        />

                        {/* Split-Flap Animated Tabular Digit */}
                        <div
                          key={`${unit.label}-${unit.value}`}
                          className={`animate-atx-flip-tick relative z-10 font-mono font-extrabold text-5xl sm:text-7xl lg:text-[5.5rem] xl:text-[6.25rem] tracking-tight tabular-nums leading-none py-2 drop-shadow-[0_8px_24px_rgba(245,158,11,0.2)] ${digitTone}`}
                        >
                          {unit.value}
                        </div>

                        <div className="relative z-10 mt-4 sm:mt-5 space-y-1">
                          <div className="text-xs sm:text-sm font-display font-bold tracking-[0.22em] uppercase text-amber-100">
                            {unit.label}
                          </div>
                          <div className="text-[11px] text-slate-400 font-medium">
                            {unit.sub}
                          </div>
                        </div>

                        <div className="relative z-10 mt-5 h-1.5 rounded-full neu-obsidian-inset overflow-hidden">
                          <div
                            className={`h-full rounded-full bg-gradient-to-r transition-all duration-700 ease-out ${barTone}`}
                            style={{ width: `${unit.progress}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 60-Segment Live Mechanical Seconds Vernier Track */}
              <div className="px-2 sm:px-4 space-y-2" aria-hidden="true">
                <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 tabular-nums">
                  <span>00s</span>
                  <span>Minute Sweep · {pad2(elapsedSecondsInMin)} / 60s</span>
                  <span>60s</span>
                </div>
                <div className="grid grid-cols-[repeat(60,minmax(0,1fr))] gap-[3px] sm:gap-1 items-end h-5">
                  {Array.from({ length: 60 }, (_, idx) => {
                    const isFilled = countdown.isUnlocked || idx < elapsedSecondsInMin;
                    const isMajor = idx % 5 === 0;
                    return (
                      <div
                        key={idx}
                        className={`rounded-[1px] transition-opacity duration-200 ${
                          isMajor ? 'h-4' : 'h-2.5'
                        } ${
                          countdown.isUnlocked
                            ? 'bg-emerald-400/85'
                            : isFilled
                            ? 'bg-amber-300'
                            : 'bg-white/12'
                        }`}
                      />
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Global Financial Hub Timezone Synchronizer */}
          <div className="max-w-[1160px] mx-auto w-full border-y border-amber-400/15 py-4">
            <div className="flex items-center gap-2 text-xs text-amber-200/85 font-medium mb-3 px-1">
              <Globe2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>Select a global hub to view exact launch time</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              {WORLD_HUBS.map((hub) => {
                const formatted = formatInTimezone(countdown.targetMs, hub.zone);
                const isSelected = hub.id === selectedHub.id;
                return (
                  <button
                    key={hub.id}
                    type="button"
                    onClick={() => setSelectedHubId(hub.id)}
                    aria-pressed={isSelected}
                    className={`min-h-[44px] text-left rounded-xl px-3.5 py-2.5 border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-amber-400/12 border-amber-300/50 text-amber-50'
                        : 'bg-black/25 border-white/10 text-slate-300 hover:border-amber-400/30 hover:text-white'
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <span className="font-semibold truncate">{hub.city}</span>
                      <span className={`font-mono text-[10px] ${isSelected ? 'text-amber-300' : 'text-slate-400'}`}>
                        {hub.label}
                      </span>
                    </div>
                    <div className="mt-1 font-mono text-[11px] tabular-nums text-slate-300 truncate">
                      {formatted.date} · {formatted.time}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Interactive Asymmetric Launch Roadmap Showcase */}
          <div className="max-w-[1160px] mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-stretch">
            <div className="lg:col-span-5 flex flex-col gap-2.5">
              <div className="text-xs sm:text-sm font-semibold text-amber-100 mb-1 px-1">
                {countdown.isUnlocked
                  ? 'Midnight Ecosystem Modules — Live Now'
                  : 'Ecosystem Modules Unlocking at Midnight'}
              </div>
              {LAUNCH_PILLARS.map((pillar) => {
                const isActive = pillar.id === activePillar.id;
                const readiness = countdown.isUnlocked ? 100 : pillar.baseReadiness;
                return (
                  <button
                    key={pillar.id}
                    type="button"
                    onClick={() => setActivePillarId(pillar.id)}
                    aria-pressed={isActive}
                    className={`w-full text-left rounded-2xl px-4 py-3.5 border transition-all cursor-pointer ${
                      isActive
                        ? 'glass-obsidian-gold border-amber-300/50 text-white'
                        : 'bg-black/30 border-white/10 text-slate-300 hover:border-amber-400/30 hover:bg-black/45'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-baseline gap-2.5 min-w-0">
                        <span className="font-mono text-xs text-amber-400 font-semibold shrink-0">
                          {pillar.index}.
                        </span>
                        <span className="font-display font-bold text-sm sm:text-base truncate">
                          {pillar.title}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] tabular-nums shrink-0 inline-flex items-center gap-1.5">
                        {countdown.isUnlocked ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                            <span className="text-emerald-300">Live</span>
                          </>
                        ) : (
                          <>
                            <Lock className="w-3 h-3 text-amber-400" />
                            <span className="text-amber-200/90">{readiness}%</span>
                          </>
                        )}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Selected Module Spotlight Panel */}
            <div className="lg:col-span-7 neu-obsidian-card rounded-3xl p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                  <span>
                    Module {activePillar.index} <span aria-hidden="true">·</span>{' '}
                    <span className={countdown.isUnlocked ? 'text-emerald-300' : 'text-amber-300'}>
                      {countdown.isUnlocked ? 'Unlocked & Operational' : activePillar.unlockPhase}
                    </span>
                  </span>
                  <span className="font-mono tabular-nums text-amber-100">
                    {countdown.isUnlocked ? '100' : activePillar.baseReadiness}% Readiness
                  </span>
                </div>

                <h3 className="font-display font-bold text-2xl sm:text-3xl text-white tracking-tight">
                  {activePillar.title}
                </h3>

                <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
                  {activePillar.architectureNote}
                </p>

                <div className="pt-2 border-t border-white/10 space-y-2.5">
                  {activePillar.highlights.map((item) => (
                    <div key={item} className="flex items-start gap-2.5 text-sm text-slate-200">
                      <CheckCircle2
                        className={`w-4 h-4 mt-0.5 shrink-0 ${
                          countdown.isUnlocked ? 'text-emerald-400' : 'text-amber-400'
                        }`}
                      />
                      <span>{item}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Deployment Progress</span>
                  <span className="font-mono tabular-nums text-amber-200">
                    {countdown.isUnlocked ? '100%' : `${activePillar.baseReadiness}%`}
                  </span>
                </div>
                <div className="h-2 rounded-full neu-obsidian-inset overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ease-out ${
                      countdown.isUnlocked
                        ? 'bg-gradient-to-r from-emerald-400 to-amber-300'
                        : 'bg-gradient-to-r from-amber-600 via-amber-400 to-yellow-100'
                    }`}
                    style={{ width: `${countdown.isUnlocked ? 100 : activePillar.baseReadiness}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        </main>

        {/* Bottom Executive Action Dock */}
        <footer className="glass-obsidian-gold rounded-2xl px-5 py-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-4 gap-y-1.5 text-xs sm:text-sm text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <Cpu className="w-4 h-4 text-amber-400 shrink-0" />
              <span>3 Hardware Nodes Unlocked Now</span>
            </span>
            <span className="hidden sm:inline text-amber-500/35" aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Pre-booked nodes qualify for Genesis Airdrop</span>
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 w-full sm:w-auto">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-5 py-2.5 rounded-full neu-obsidian-button text-slate-200 hover:text-amber-300 text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer"
            >
              Back to Landing Page
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onReserveNode();
              }}
              className="min-h-[44px] inline-flex items-center justify-center gap-2.5 px-7 py-2.5 rounded-full neu-gold-button text-slate-950 text-sm font-extrabold whitespace-nowrap cursor-pointer"
            >
              <span>Reserve Node Before Launch</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
};
