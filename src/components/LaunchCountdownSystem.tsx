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
  const [tilt, setTilt] = useState({ rx: 6, ry: -4 });

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: Number((-ny * 12).toFixed(2)),
      ry: Number((nx * 14).toFixed(2)),
    });
  };

  const resetTilt = () => setTilt({ rx: 6, ry: -4 });

  const units = [
    { label: 'DAYS', value: countdown.days, accent: 'cyan' as const },
    { label: 'HOURS', value: countdown.hours, accent: 'sky' as const },
    { label: 'MINUTES', value: countdown.minutes, accent: 'amber' as const },
    { label: 'SECONDS', value: countdown.seconds, accent: 'emerald' as const },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="holo-countdown-title"
      className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-6 bg-[#030712]/82 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onPointerMove={handlePointerMove}
        onPointerLeave={resetTilt}
        className="relative w-full max-w-3xl rounded-3xl overflow-hidden border border-cyan-400/35 bg-[#060C1C]/95 shadow-[0_30px_90px_rgba(6,182,212,0.28)]"
      >
        {/* Cyberpunk Holographic Particle Grid Floor & Ambient Aura */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <div
            className="absolute inset-0 opacity-60"
            style={{
              backgroundImage:
                'radial-gradient(ellipse 75% 55% at 50% 0%, rgba(34, 211, 238, 0.22), transparent 68%), radial-gradient(ellipse 65% 45% at 85% 100%, rgba(245, 158, 11, 0.18), transparent 65%)',
            }}
          />
          <div
            className="absolute inset-x-[-20%] bottom-[-35%] h-[65%] opacity-35"
            style={{
              backgroundImage:
                'linear-gradient(rgba(34,211,238,0.45) 1px, transparent 1px), linear-gradient(90deg, rgba(245,158,11,0.32) 1px, transparent 1px)',
              backgroundSize: '38px 38px',
              transform: 'perspective(540px) rotateX(68deg)',
              transformOrigin: 'center top',
              maskImage: 'linear-gradient(to bottom, transparent 0%, #000 45%, #000 100%)',
              WebkitMaskImage: 'linear-gradient(to bottom, transparent 0%, #000 45%, #000 100%)',
            }}
          />
          {/* Subtle holographic orbital ring SVG */}
          <svg
            className="absolute -right-24 -top-24 w-72 h-72 opacity-25 text-cyan-400"
            viewBox="0 0 240 240"
            fill="none"
          >
            <circle cx="120" cy="120" r="96" stroke="currentColor" strokeWidth="1" strokeDasharray="6 8" />
            <circle cx="120" cy="120" r="68" stroke="#F59E0B" strokeWidth="1" strokeDasharray="3 9" />
          </svg>
        </div>

        {/* Modal Body */}
        <div className="relative z-10 p-5 sm:p-8 space-y-6">
          {/* Header Row */}
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono font-semibold tracking-wider text-cyan-300">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                <span>
                  {countdown.isUnlocked
                    ? 'MIDNIGHT LAUNCH SEQUENCE COMPLETE'
                    : 'ALPHATRDX HOLOGRAPHIC LAUNCH MATRIX'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="text-amber-300">{countdown.formattedTarget}</span>
              </div>
              <h2
                id="holo-countdown-title"
                className="font-display font-extrabold text-2xl sm:text-3xl text-white tracking-tight text-balance"
              >
                {countdown.isUnlocked
                  ? 'Midnight Launch Unlocked — Ecosystem Live'
                  : 'Countdown to Dec 31 Midnight Launch'}
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 max-w-xl leading-relaxed">
                {countdown.isUnlocked
                  ? 'All Perpetual Futures, Web3 Launchpad, 1-Click AI Copy Trading, and $ALPHATRDX Staking Vault modules are now unlocked alongside active hardware nodes.'
                  : effective.headline || DEFAULT_LAUNCH_COUNTDOWN_CONFIG.headline}
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close 3D Countdown modal"
              className="p-2 rounded-xl border border-slate-700/90 bg-slate-900/80 text-slate-300 hover:text-white hover:border-cyan-400/60 transition-colors shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* 3D Perspective-Tilted Glass Flip-Cards */}
          <div style={{ perspective: '1150px' }} className="py-2">
            <div
              className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 transition-transform duration-200 ease-out"
              style={{
                transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
                transformStyle: 'preserve-3d',
              }}
            >
              {units.map((unit, idx) => {
                const borderColor =
                  unit.accent === 'cyan'
                    ? 'border-cyan-400/50 shadow-[0_14px_34px_rgba(34,211,238,0.2)]'
                    : unit.accent === 'sky'
                    ? 'border-sky-400/45 shadow-[0_14px_34px_rgba(56,189,248,0.18)]'
                    : unit.accent === 'amber'
                    ? 'border-amber-400/50 shadow-[0_14px_34px_rgba(245,158,11,0.2)]'
                    : 'border-emerald-400/50 shadow-[0_14px_34px_rgba(16,185,129,0.22)]';

                const valueText =
                  countdown.isUnlocked
                    ? 'text-emerald-300'
                    : unit.accent === 'amber'
                    ? 'text-amber-300'
                    : unit.accent === 'emerald'
                    ? 'text-cyan-200'
                    : 'text-white';

                return (
                  <div
                    key={unit.label}
                    className={`relative rounded-2xl border bg-gradient-to-b from-[#0E1B36]/90 via-[#081226]/92 to-[#050B18]/95 backdrop-blur-xl p-4 sm:p-5 text-center overflow-hidden ${borderColor}`}
                    style={{
                      transform: `translateZ(${18 + idx * 4}px)`,
                    }}
                  >
                    {/* Top specular highlight */}
                    <div
                      className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/10 to-transparent"
                      aria-hidden="true"
                    />
                    {/* Mechanical flip-card hinge divider */}
                    <div
                      className="pointer-events-none absolute inset-x-3 top-1/2 h-px bg-gradient-to-r from-transparent via-cyan-300/35 to-transparent"
                      aria-hidden="true"
                    />
                    {/* Corner precision notches */}
                    <span
                      className="pointer-events-none absolute left-1.5 top-1/2 -translate-y-1/2 w-1 h-3 rounded-full bg-cyan-400/50"
                      aria-hidden="true"
                    />
                    <span
                      className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 w-1 h-3 rounded-full bg-cyan-400/50"
                      aria-hidden="true"
                    />

                    <div
                      key={`${unit.label}-${unit.value}`}
                      className={`relative z-10 font-mono font-extrabold text-4xl sm:text-5xl tracking-tight tabular-nums leading-none py-1.5 ${valueText}`}
                    >
                      {unit.value}
                    </div>
                    <div className="relative z-10 mt-2.5 text-[10px] sm:text-[11px] font-mono font-bold tracking-[0.22em] text-slate-400">
                      {unit.label}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Readiness & Early Access Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <div className="rounded-xl border border-slate-700/75 bg-slate-900/75 px-3.5 py-2.5 flex items-center gap-2.5">
              <Cpu className="w-4 h-4 text-amber-400 shrink-0" />
              <div className="min-w-0">
                <div className="font-semibold text-white">3 Hardware Nodes Live</div>
                <div className="text-[11px] text-slate-400 truncate">
                  Alpha V1 · Quantum X · Titan Pro
                </div>
              </div>
            </div>
            <div className="rounded-xl border border-slate-700/75 bg-slate-900/75 px-3.5 py-2.5 flex items-center gap-2.5">
              {countdown.isUnlocked ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : (
                <Lock className="w-4 h-4 text-cyan-400 shrink-0" />
              )}
              <div className="min-w-0">
                <div className="font-semibold text-white">
                  {countdown.isUnlocked ? '4 Modules Unlocked' : '4 Modules Locked'}
                </div>
                <div className="text-[11px] text-slate-400 truncate">
                  Futures · IDO · Copy AI · Staking
                </div>
              </div>
            </div>
            <div className="rounded-xl border border-slate-700/75 bg-slate-900/75 px-3.5 py-2.5 flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <div className="min-w-0">
                <div className="font-semibold text-white">Early Priority Snapshot</div>
                <div className="text-[11px] text-slate-400 truncate">
                  Pre-booked nodes qualify for airdrop
                </div>
              </div>
            </div>
          </div>

          {/* Primary Action Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/85">
            <div className="text-xs text-slate-400">
              Active investment nodes remain 100% unlocked for immediate early booking.
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl border border-slate-700 bg-slate-900/80 hover:bg-slate-800 text-slate-200 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onReserveNode();
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 via-sky-500 to-amber-500 hover:from-cyan-400 hover:to-amber-400 text-slate-950 text-xs sm:text-sm font-extrabold shadow-[0_0_24px_rgba(34,211,238,0.38)] transition-all whitespace-nowrap"
              >
                <span>Reserve Node Before Launch</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
