import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Box,
  CheckCircle2,
  Clock,
  Cpu,
  Lock,
  ShieldCheck,
  Sparkles,
  Unlock,
  X,
} from 'lucide-react';
import { DEFAULT_LAUNCH_COUNTDOWN_CONFIG } from '../constants/defaults';
import { LaunchCountdownConfig } from '../types/platform';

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
  isUnlocked: boolean;
  formattedTarget: string;
}

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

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
      return 'Dec 31, 2026 · 12:00 AM';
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
  const effective = config || DEFAULT_LAUNCH_COUNTDOWN_CONFIG;
  const countdown = useMidnightCountdown(effective);

  if (effective.enabled === false) return null;

  const headline = countdown.isUnlocked
    ? 'LIVE NOW: ALPHATRDX Official Midnight Launch Unlocked — All Modules Active'
    : effective.headline || DEFAULT_LAUNCH_COUNTDOWN_CONFIG.headline;

  return (
    <div
      role="region"
      aria-label="ALPHATRDX Launch Countdown Notification"
      className={`sticky top-0 z-50 h-11 border-b backdrop-blur-xl transition-colors ${
        countdown.isUnlocked
          ? 'bg-gradient-to-r from-[#041914]/95 via-[#072620]/95 to-[#061829]/95 border-emerald-400/40 shadow-[0_4px_24px_rgba(16,185,129,0.2)]'
          : 'bg-gradient-to-r from-[#060C1C]/95 via-[#0A1429]/95 to-[#12101F]/95 border-cyan-400/30 shadow-[0_4px_24px_rgba(6,182,212,0.16)]'
      }`}
    >
      <div className="max-w-[1440px] mx-auto h-full px-3 sm:px-5 lg:px-6 flex items-center justify-between gap-2.5 sm:gap-4">
        {/* Left: Announcement Headline */}
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <span
            className={`inline-flex items-center justify-center w-5 h-5 rounded-md border shrink-0 ${
              countdown.isUnlocked
                ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                : 'bg-cyan-500/15 border-cyan-400/45 text-cyan-300'
            }`}
          >
            {countdown.isUnlocked ? (
              <Unlock className="w-3 h-3" />
            ) : (
              <Clock className="w-3 h-3" />
            )}
          </span>
          <span className="text-[11px] sm:text-xs font-semibold text-slate-100 truncate">
            {headline}
          </span>
        </div>

        {/* Right: Live Neon DD:HH:MM:SS Readout + 3D Countdown CTA */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <div
            aria-live="off"
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-mono text-[11px] sm:text-xs font-bold tabular-nums tracking-wider whitespace-nowrap ${
              countdown.isUnlocked
                ? 'bg-emerald-950/80 border-emerald-400/60 text-emerald-300 shadow-[0_0_14px_rgba(16,185,129,0.35)]'
                : 'bg-[#071124]/90 border-cyan-400/50 text-cyan-200 shadow-[0_0_14px_rgba(34,211,238,0.28)]'
            }`}
          >
            <span>{countdown.days}d</span>
            <span className="text-amber-400/80">:</span>
            <span>{countdown.hours}h</span>
            <span className="text-amber-400/80">:</span>
            <span>{countdown.minutes}m</span>
            <span className="text-amber-400/80">:</span>
            <span className={countdown.isUnlocked ? 'text-emerald-200' : 'text-amber-300'}>
              {countdown.seconds}s
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenModal}
            className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-lg text-[11px] sm:text-xs font-bold whitespace-nowrap shrink-0 transition-all border ${
              countdown.isUnlocked
                ? 'bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 text-slate-950 border-emerald-200/70 shadow-[0_0_16px_rgba(16,185,129,0.45)]'
                : 'bg-gradient-to-r from-cyan-500 via-sky-500 to-amber-500 hover:from-cyan-400 hover:to-amber-400 text-slate-950 border-cyan-200/60 shadow-[0_0_18px_rgba(34,211,238,0.42)]'
            }`}
          >
            <Box className="w-3.5 h-3.5 shrink-0" />
            <span>3D Countdown</span>
          </button>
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
  const [tilt, setTilt] = useState({ rx: 4, ry: -3 });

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

  if (!open) return null;

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: Number((-ny * 8).toFixed(2)),
      ry: Number((nx * 10).toFixed(2)),
    });
  };

  const resetTilt = () => setTilt({ rx: 4, ry: -3 });

  const units = [
    {
      label: 'Days',
      value: countdown.days,
      sub: 'Remaining',
      progress: countdown.isUnlocked ? 100 : Math.min(100, Math.max(4, (countdown.daysNum / 365) * 100)),
      accent: 'cyan' as const,
    },
    {
      label: 'Hours',
      value: countdown.hours,
      sub: '24-Hour Cycle',
      progress: countdown.isUnlocked ? 100 : Math.min(100, Math.max(4, ((24 - countdown.hoursNum) / 24) * 100)),
      accent: 'sky' as const,
    },
    {
      label: 'Minutes',
      value: countdown.minutes,
      sub: 'Precision Sync',
      progress: countdown.isUnlocked ? 100 : Math.min(100, Math.max(4, ((60 - countdown.minutesNum) / 60) * 100)),
      accent: 'gold' as const,
    },
    {
      label: 'Seconds',
      value: countdown.seconds,
      sub: 'Live Tick',
      progress: countdown.isUnlocked ? 100 : Math.min(100, Math.max(3, ((60 - countdown.secondsNum) / 60) * 100)),
      accent: 'emerald' as const,
    },
  ];

  const launchPillars = [
    {
      index: '01',
      title: '100x Perpetual Futures Engine',
      detail: 'Sub-millisecond matching & deep cross-margin liquidity',
      readiness: countdown.isUnlocked ? 100 : 96,
    },
    {
      index: '02',
      title: 'Web3 Token Launchpad & IDO',
      detail: 'Tiered allocation vaults with automated smart-contract vesting',
      readiness: countdown.isUnlocked ? 100 : 94,
    },
    {
      index: '03',
      title: '1-Click AI Copy Trading',
      detail: 'Verified quantitative desks mirrored directly to your vault',
      readiness: countdown.isUnlocked ? 100 : 98,
    },
    {
      index: '04',
      title: '$ALPHATRDX Staking & Airdrop',
      detail: 'Genesis snapshot rewards for early pre-booked hardware nodes',
      readiness: countdown.isUnlocked ? 100 : 92,
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="holo-countdown-title"
      onPointerMove={handlePointerMove}
      onPointerLeave={resetTilt}
      className="fixed inset-0 z-[90] w-screen h-screen overflow-y-auto bg-[#030712] text-white"
    >
      {/* Full-Viewport Cinematic Architectural Backdrop */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        {/* Luxury Obsidian + Gold + Electric Cyan Atmospheric Lighting */}
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: countdown.isUnlocked
              ? 'radial-gradient(ellipse 80% 55% at 50% -5%, rgba(16, 185, 129, 0.28), transparent 65%), radial-gradient(ellipse 65% 45% at 85% 95%, rgba(34, 211, 238, 0.2), transparent 62%), radial-gradient(ellipse 55% 40% at 12% 88%, rgba(245, 158, 11, 0.16), transparent 60%)'
              : 'radial-gradient(ellipse 78% 54% at 50% -6%, rgba(34, 211, 238, 0.24), transparent 64%), radial-gradient(ellipse 68% 48% at 82% 96%, rgba(245, 158, 11, 0.22), transparent 62%), radial-gradient(ellipse 52% 40% at 14% 82%, rgba(56, 189, 248, 0.16), transparent 62%)',
          }}
        />

        {/* Monumental Perspective Horizon Grid Floor */}
        <div
          className="absolute inset-x-[-25%] bottom-[-24%] h-[58%] opacity-35"
          style={{
            backgroundImage:
              'linear-gradient(rgba(34,211,238,0.42) 1px, transparent 1px), linear-gradient(90deg, rgba(245,158,11,0.34) 1px, transparent 1px)',
            backgroundSize: '56px 56px',
            transform: 'perspective(720px) rotateX(68deg)',
            transformOrigin: 'center top',
            maskImage: 'linear-gradient(to bottom, transparent 0%, #000 38%, rgba(0,0,0,0.85) 100%)',
            WebkitMaskImage: 'linear-gradient(to bottom, transparent 0%, #000 38%, rgba(0,0,0,0.85) 100%)',
          }}
        />

        {/* Large Celestial Precision Astrolabe SVG */}
        <svg
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[920px] h-[920px] max-w-none opacity-[0.14]"
          viewBox="0 0 800 800"
          fill="none"
        >
          <circle cx="400" cy="400" r="360" stroke="#38BDF8" strokeWidth="0.9" strokeDasharray="4 12" />
          <circle cx="400" cy="400" r="286" stroke="#F59E0B" strokeWidth="1" strokeDasharray="2 10" />
          <circle cx="400" cy="400" r="210" stroke="#22D3EE" strokeWidth="0.75" opacity="0.7" />
          <line x1="40" y1="400" x2="760" y2="400" stroke="#38BDF8" strokeWidth="0.6" opacity="0.4" />
          <line x1="400" y1="40" x2="400" y2="760" stroke="#F59E0B" strokeWidth="0.6" opacity="0.35" />
        </svg>
      </div>

      {/* Full-Screen Scrollable Content Stage */}
      <div className="relative z-10 min-h-screen flex flex-col justify-between max-w-[1380px] mx-auto px-4 sm:px-8 lg:px-12 py-5 sm:py-8">
        {/* Top Minimalist Launch Header Bar */}
        <header className="flex items-center justify-between gap-4 pb-5 border-b border-white/10">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
            <span className="font-display font-extrabold text-sm sm:text-base tracking-wide text-white">
              ALPHATRDX
            </span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span className="text-xs sm:text-sm font-medium text-cyan-300">
              {countdown.isUnlocked ? 'Official Launch Active' : 'Global Midnight Launch'}
            </span>
            <span className="hidden sm:inline text-slate-600" aria-hidden="true">·</span>
            <span className="hidden sm:inline font-mono text-xs text-amber-300/90 tabular-nums">
              {countdown.formattedTarget}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close full-screen countdown"
            className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl border border-white/15 bg-white/[0.04] hover:bg-white/[0.1] hover:border-cyan-400/50 text-slate-200 hover:text-white text-xs sm:text-sm font-semibold transition-all shrink-0"
          >
            <span>Return to Platform</span>
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Center Hero Stage: Headline + Monumental 3D Countdown Monoliths */}
        <main className="my-auto py-8 sm:py-12 lg:py-14 space-y-10 lg:space-y-12">
          {/* Editorial Launch Title */}
          <div className="text-center max-w-4xl mx-auto space-y-4">
            <div className="flex items-center justify-center gap-2.5 text-xs sm:text-sm font-medium text-amber-300/95 tracking-wide">
              <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                {countdown.isUnlocked
                  ? 'Midnight Sequence Reached — Full Ecosystem Now Unlocked'
                  : 'Next-Generation Institutional Liquidity & Web3 Launch'}
              </span>
            </div>

            <h2
              id="holo-countdown-title"
              className="font-display font-extrabold text-3xl sm:text-5xl lg:text-6xl text-white tracking-tight leading-[1.08] text-balance"
            >
              {countdown.isUnlocked
                ? 'ALPHATRDX Midnight Launch Is Live'
                : 'Countdown to Official Midnight Launch'}
            </h2>

            <p className="text-sm sm:text-base lg:text-lg text-slate-300 max-w-2xl mx-auto leading-relaxed">
              {countdown.isUnlocked
                ? 'All Perpetual Futures, Web3 Token Launchpad, 1-Click AI Copy Trading, and $ALPHATRDX Staking Vault modules are now live alongside active hardware nodes.'
                : effective.headline || DEFAULT_LAUNCH_COUNTDOWN_CONFIG.headline}
            </p>
          </div>

          {/* Monumental 3D Perspective Flip-Clock Stage */}
          <div style={{ perspective: '1400px' }} className="max-w-[1220px] mx-auto w-full">
            <div
              className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 lg:gap-7 transition-transform duration-300 ease-out"
              style={{
                transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
                transformStyle: 'preserve-3d',
              }}
            >
              {units.map((unit, idx) => {
                const frameAccent = countdown.isUnlocked
                  ? 'border-emerald-400/50 shadow-[0_24px_70px_rgba(16,185,129,0.24)]'
                  : unit.accent === 'cyan'
                  ? 'border-cyan-400/45 shadow-[0_24px_70px_rgba(34,211,238,0.2)]'
                  : unit.accent === 'sky'
                  ? 'border-sky-400/40 shadow-[0_24px_70px_rgba(56,189,248,0.18)]'
                  : unit.accent === 'gold'
                  ? 'border-amber-400/50 shadow-[0_24px_70px_rgba(245,158,11,0.22)]'
                  : 'border-emerald-400/45 shadow-[0_24px_70px_rgba(16,185,129,0.2)]';

                const digitTone = countdown.isUnlocked
                  ? 'text-emerald-300'
                  : unit.accent === 'gold'
                  ? 'text-amber-300'
                  : unit.accent === 'emerald'
                  ? 'text-cyan-200'
                  : 'text-white';

                const barTone = countdown.isUnlocked
                  ? 'from-emerald-400 to-cyan-400'
                  : unit.accent === 'gold'
                  ? 'from-amber-400 to-orange-400'
                  : unit.accent === 'emerald'
                  ? 'from-cyan-400 to-emerald-400'
                  : 'from-cyan-400 to-sky-400';

                return (
                  <div
                    key={unit.label}
                    className={`relative rounded-3xl border bg-gradient-to-b from-[#101D38]/90 via-[#081124]/92 to-[#040914]/96 backdrop-blur-2xl px-5 py-7 sm:px-7 sm:py-10 lg:py-12 text-center overflow-hidden ${frameAccent}`}
                    style={{
                      transform: `translateZ(${22 + idx * 5}px)`,
                    }}
                  >
                    {/* Top Glass Specular Sheen */}
                    <div
                      className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/[0.11] via-white/[0.03] to-transparent"
                      aria-hidden="true"
                    />
                    {/* Fine Outer Top Edge Reflection */}
                    <div
                      className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-white/45 to-transparent"
                      aria-hidden="true"
                    />
                    {/* Precision Split-Flap Center Seam */}
                    <div
                      className="pointer-events-none absolute inset-x-4 top-1/2 h-px bg-gradient-to-r from-transparent via-cyan-300/35 to-transparent"
                      aria-hidden="true"
                    />
                    {/* Mechanical Side Hinge Pins */}
                    <span
                      className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 w-1.5 h-5 rounded-full bg-gradient-to-b from-amber-300/70 to-cyan-400/70"
                      aria-hidden="true"
                    />
                    <span
                      className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 w-1.5 h-5 rounded-full bg-gradient-to-b from-amber-300/70 to-cyan-400/70"
                      aria-hidden="true"
                    />

                    {/* Monumental Tabular Numeral */}
                    <div
                      key={`${unit.label}-${unit.value}`}
                      className={`relative z-10 font-mono font-extrabold text-5xl sm:text-7xl lg:text-[5.5rem] xl:text-[6.5rem] tracking-tight tabular-nums leading-none py-2 drop-shadow-[0_6px_28px_rgba(34,211,238,0.22)] ${digitTone}`}
                    >
                      {unit.value}
                    </div>

                    {/* Clean Unboxed Unit Label & Sub-caption */}
                    <div className="relative z-10 mt-4 sm:mt-5 space-y-1">
                      <div className="text-xs sm:text-sm font-display font-bold tracking-[0.2em] uppercase text-slate-200">
                        {unit.label}
                      </div>
                      <div className="text-[11px] text-slate-400 font-medium">
                        {unit.sub}
                      </div>
                    </div>

                    {/* Live Precision Kinetic Progress Hairline */}
                    <div className="relative z-10 mt-5 h-1 rounded-full bg-white/10 overflow-hidden">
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

          {/* 4-Pillar Midnight Unlock Horizon (Clean Hairline Grid, No Nested Card Clutter) */}
          <div className="max-w-[1220px] mx-auto w-full pt-6 border-t border-white/10">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
              <div className="text-xs sm:text-sm font-semibold text-slate-200">
                {countdown.isUnlocked
                  ? 'Midnight Ecosystem Modules — Live Now'
                  : 'Ecosystem Modules Unlocking at Midnight'}
              </div>
              <div className="flex items-center gap-3 text-xs text-slate-400 font-mono tabular-nums">
                <span>Alpha Node V1 · Quantum Rig X · Titan Core Pro Active Now</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 lg:gap-7">
              {launchPillars.map((pillar) => (
                <div key={pillar.index} className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono text-amber-300/90 font-semibold">
                      {pillar.index}.
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-mono text-[11px] tabular-nums text-slate-300">
                      {countdown.isUnlocked ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                          <span className="text-emerald-300 font-semibold">Unlocked</span>
                        </>
                      ) : (
                        <>
                          <Lock className="w-3 h-3 text-cyan-400" />
                          <span>{pillar.readiness}% Ready</span>
                        </>
                      )}
                    </span>
                  </div>
                  <div className="font-display font-bold text-sm sm:text-base text-white">
                    {pillar.title}
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    {pillar.detail}
                  </p>
                  <div className="h-1 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        countdown.isUnlocked
                          ? 'bg-gradient-to-r from-emerald-400 to-cyan-400'
                          : 'bg-gradient-to-r from-cyan-400 via-sky-400 to-amber-400'
                      }`}
                      style={{ width: `${pillar.readiness}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </main>

        {/* Bottom Executive Action Dock */}
        <footer className="pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-4 gap-y-1.5 text-xs sm:text-sm text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <Cpu className="w-4 h-4 text-amber-400 shrink-0" />
              <span>3 Hardware Nodes Unlocked Now</span>
            </span>
            <span className="hidden sm:inline text-slate-600" aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Pre-booked nodes qualify for Genesis Airdrop</span>
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 w-full sm:w-auto">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[46px] px-5 py-2.5 rounded-xl border border-white/15 bg-white/[0.04] hover:bg-white/[0.1] text-slate-200 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
            >
              Back to Landing Page
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onReserveNode();
              }}
              className="min-h-[46px] inline-flex items-center justify-center gap-2.5 px-7 py-3 rounded-xl bg-gradient-to-r from-amber-400 via-amber-500 to-cyan-400 hover:from-amber-300 hover:to-cyan-300 text-slate-950 text-sm font-extrabold shadow-[0_0_32px_rgba(245,158,11,0.38)] transition-all whitespace-nowrap"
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
