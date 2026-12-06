import React, { useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Bot,
  CheckCircle2,
  Coins,
  Cpu,
  Gauge,
  Layers,
  Lock,
  MoveHorizontal,
  Rocket,
  Scan,
  ShieldCheck,
  TrendingUp,
  Unlock,
  Zap,
} from 'lucide-react';
import { InvestmentPackage, LaunchCountdownConfig, NavSection } from '../types/platform';
import { useMidnightCountdown } from './LaunchCountdownSystem';

interface ActiveNodeSpec {
  id: string;
  packageMatchId: string;
  title: string;
  tierLabel: string;
  tagline: string;
  capitalUsd: number;
  dailyPercent: number;
  profitDays: number;
  lockDays: number;
  hashPower: string;
  architecture: string;
  coolingSpec: string;
  efficiency: string;
  settlementRail: string;
  accent: 'cyan' | 'amber' | 'emerald';
  featured?: boolean;
}

interface XRayNodeCardProps {
  spec: ActiveNodeSpec;
  onReserve: (pkgId: string, nodeTitle: string) => void;
}

const XRayNodeCard: React.FC<XRayNodeCardProps> = ({ spec, onReserve }) => {
  const [lensPct, setLensPct] = useState<number>(36);
  const [isDragging, setIsDragging] = useState(false);
  const viewportRef = useRef<HTMLDivElement | null>(null);

  const dailyUsd = Number(((spec.capitalUsd * spec.dailyPercent) / 100).toFixed(2));
  const totalProjectedUsd = Number((dailyUsd * spec.profitDays).toFixed(2));

  const updatePctFromClientX = (clientX: number) => {
    const el = viewportRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const raw = ((clientX - rect.left) / rect.width) * 100;
    setLensPct(Math.max(8, Math.min(92, Math.round(raw))));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    updatePctFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!isDragging) return;
    e.stopPropagation();
    updatePctFromClientX(e.clientX);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setIsDragging(false);
  };

  const accentStyles =
    spec.accent === 'amber'
      ? {
          ring: 'border-amber-400/50 hover:border-amber-300/80',
          beam: 'from-amber-400 via-yellow-300 to-cyan-400',
          handle: 'border-amber-300 bg-[#0A1324] text-amber-300 shadow-[0_0_16px_rgba(251,191,36,0.65)]',
          cta: 'bg-gradient-to-r from-amber-500 via-amber-400 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950',
          tag: 'text-amber-300',
        }
      : spec.accent === 'emerald'
      ? {
          ring: 'border-emerald-400/45 hover:border-emerald-300/75',
          beam: 'from-emerald-400 via-cyan-300 to-teal-400',
          handle: 'border-emerald-300 bg-[#0A1324] text-emerald-300 shadow-[0_0_16px_rgba(16,185,129,0.65)]',
          cta: 'bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 text-slate-950',
          tag: 'text-emerald-300',
        }
      : {
          ring: 'border-cyan-400/45 hover:border-cyan-300/75',
          beam: 'from-cyan-400 via-sky-300 to-indigo-400',
          handle: 'border-cyan-300 bg-[#0A1324] text-cyan-300 shadow-[0_0_16px_rgba(34,211,238,0.65)]',
          cta: 'bg-gradient-to-r from-cyan-500 to-sky-500 hover:from-cyan-400 hover:to-sky-400 text-slate-950',
          tag: 'text-cyan-300',
        };

  return (
    <article
      style={{ touchAction: 'pan-y' }}
      className={`touch-pan-y relative rounded-2xl border bg-[#0B111E]/86 backdrop-blur-xl p-5 flex flex-col justify-between gap-4 transition-colors shadow-xl ${accentStyles.ring}`}
    >
      {/* Top Card Header (Clean unboxed metadata + title) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
          <span className={`font-bold tracking-wider uppercase ${accentStyles.tag}`}>
            {spec.tierLabel}
          </span>
          <span className="text-emerald-400 font-semibold flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Active Now</span>
          </span>
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <h3 className="font-display font-extrabold text-xl text-white tracking-tight">
            {spec.title}
          </h3>
          <div className="text-right font-mono tabular-nums">
            <span className="text-xl font-extrabold text-white">
              ${spec.capitalUsd.toLocaleString()}
            </span>
          </div>
        </div>
        <p className="text-xs text-slate-400 leading-relaxed">{spec.tagline}</p>
      </div>

      {/* Interactive X-Ray Hardware / Yield Inspector Viewport */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-[11px] font-mono">
          <span className="text-slate-300 flex items-center gap-1.5">
            <Scan className="w-3.5 h-3.5 text-cyan-400" />
            <span>X-Ray Hardware &amp; Yield Lens</span>
          </span>
          <button
            type="button"
            onClick={() => setLensPct((prev) => (prev > 60 ? 22 : 82))}
            className="text-cyan-300 hover:text-cyan-200 underline underline-offset-4 font-semibold"
          >
            {lensPct > 60 ? 'Exterior View' : 'Full X-Ray'}
          </button>
        </div>

        <div
          ref={viewportRef}
          style={{ touchAction: 'pan-y' }}
          className="touch-pan-y relative h-44 rounded-xl overflow-hidden border border-slate-700/80 bg-[#050A15] select-none"
        >
          {/* LAYER A: Exterior Carbon/Titanium Hardware Chassis */}
          <div className="absolute inset-0 p-3.5 flex flex-col justify-between bg-gradient-to-br from-[#0F182D] via-[#091121] to-[#050A14]">
            <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
              <span>CHASSIS EXTERIOR</span>
              <span className="text-amber-300 font-bold">{spec.hashPower}</span>
            </div>

            {/* Clean Architectural Hardware Unit Silhouette SVG */}
            <div className="flex items-center justify-center py-1">
              <svg viewBox="0 0 220 82" className="w-full max-w-[210px] h-20" fill="none">
                <rect
                  x="10"
                  y="10"
                  width="200"
                  height="62"
                  rx="10"
                  fill="#0B1325"
                  stroke="rgba(148,163,184,0.42)"
                  strokeWidth="1.5"
                />
                <rect x="22" y="20" width="52" height="42" rx="6" fill="#060B17" stroke="rgba(251,191,36,0.45)" strokeWidth="1.2" />
                <circle cx="48" cy="41" r="14" stroke="rgba(251,191,36,0.75)" strokeWidth="1.5" />
                <circle cx="48" cy="41" r="6" fill="rgba(251,191,36,0.28)" stroke="#FBBF24" strokeWidth="1.2" />
                <rect x="84" y="22" width="112" height="14" rx="4" fill="#0F1C36" stroke="rgba(148,163,184,0.28)" />
                <rect x="92" y="27" width="64" height="4" rx="2" fill="rgba(34,211,238,0.6)" />
                <rect x="84" y="42" width="52" height="20" rx="4" fill="#0A152B" stroke="rgba(148,163,184,0.25)" />
                <rect x="142" y="42" width="54" height="20" rx="4" fill="#0A152B" stroke="rgba(148,163,184,0.25)" />
                <line x1="94" y1="52" x2="126" y2="52" stroke="rgba(16,185,129,0.7)" strokeWidth="2" strokeLinecap="round" />
                <line x1="152" y1="52" x2="186" y2="52" stroke="rgba(251,191,36,0.7)" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </div>

            <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
              <span>{spec.coolingSpec}</span>
              <span className="text-slate-200">{spec.efficiency}</span>
            </div>
          </div>

          {/* LAYER B: X-Ray Internal Hardware Schematic & Live Yield Breakdown (clipped to left of lens) */}
          <div
            className="absolute inset-0 p-3.5 flex flex-col justify-between bg-gradient-to-br from-[#041D29] via-[#061829] to-[#0B1228]"
            style={{
              clipPath: `inset(0 ${100 - lensPct}% 0 0)`,
            }}
          >
            {/* Subtle X-Ray PCB blueprint lines */}
            <div
              className="pointer-events-none absolute inset-0 opacity-25"
              style={{
                backgroundImage:
                  'linear-gradient(rgba(34,211,238,0.45) 1px, transparent 1px), linear-gradient(90deg, rgba(34,211,238,0.45) 1px, transparent 1px)',
                backgroundSize: '18px 18px',
              }}
              aria-hidden="true"
            />

            <div className="relative z-10 flex items-center justify-between text-[10px] font-mono">
              <span className="text-cyan-300 font-bold tracking-wider">X-RAY TELEMETRY</span>
              <span className="text-emerald-300 font-bold tabular-nums">
                +${dailyUsd.toFixed(2)} / day
              </span>
            </div>

            <div className="relative z-10 grid grid-cols-2 gap-2 my-1">
              <div className="rounded-lg border border-cyan-400/35 bg-cyan-950/55 px-2.5 py-2">
                <div className="text-[9px] font-mono text-cyan-200/80 uppercase">Core Silicon</div>
                <div className="text-[11px] font-mono font-bold text-white truncate mt-0.5">
                  {spec.architecture}
                </div>
              </div>
              <div className="rounded-lg border border-emerald-400/35 bg-emerald-950/50 px-2.5 py-2">
                <div className="text-[9px] font-mono text-emerald-200/80 uppercase">200-Day Yield</div>
                <div className="text-[11px] font-mono font-bold text-emerald-300 tabular-nums mt-0.5">
                  ${totalProjectedUsd.toLocaleString()}
                </div>
              </div>
            </div>

            <div className="relative z-10 flex items-center justify-between text-[10px] font-mono text-cyan-200/90">
              <span>Rail: {spec.settlementRail}</span>
              <span className="text-amber-300 font-bold tabular-nums">
                {spec.dailyPercent}% Mon–Fri
              </span>
            </div>
          </div>

          {/* Vertical Laser Beam Divider */}
          <div
            className={`pointer-events-none absolute inset-y-0 w-0.5 bg-gradient-to-b ${accentStyles.beam}`}
            style={{ left: `${lensPct}%` }}
            aria-hidden="true"
          />

          {/* Draggable X-Ray Lens Handle (touch-action: none strictly on handle!) */}
          <button
            type="button"
            role="slider"
            aria-label={`Drag X-Ray inspector lens for ${spec.title}`}
            aria-valuemin={8}
            aria-valuemax={92}
            aria-valuenow={lensPct}
            style={{
              left: `${lensPct}%`,
              touchAction: 'none',
            }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') setLensPct((v) => Math.max(8, v - 8));
              if (e.key === 'ArrowRight') setLensPct((v) => Math.min(92, v + 8));
            }}
            className={`touch-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full border-2 flex items-center justify-center cursor-ew-resize transition-transform active:scale-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 ${accentStyles.handle}`}
          >
            <MoveHorizontal className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Concrete Metric Row (Tabular Numerals) */}
      <div className="grid grid-cols-3 gap-2 pt-1 border-t border-slate-800/80 text-center">
        <div>
          <div className="text-[10px] text-slate-400">Daily Target</div>
          <div className="font-mono font-bold text-sm text-emerald-400 tabular-nums">
            {spec.dailyPercent}%
          </div>
        </div>
        <div className="border-x border-slate-800/80">
          <div className="text-[10px] text-slate-400">Cycle</div>
          <div className="font-mono font-bold text-sm text-white tabular-nums">
            {spec.profitDays} Days
          </div>
        </div>
        <div>
          <div className="text-[10px] text-slate-400">Principal Lock</div>
          <div className="font-mono font-bold text-sm text-amber-300 tabular-nums">
            {spec.lockDays} Days
          </div>
        </div>
      </div>

      {/* Active Immediate CTA */}
      <button
        type="button"
        onClick={() => onReserve(spec.packageMatchId, spec.title)}
        className={`w-full py-2.5 px-4 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-all shadow-md whitespace-nowrap ${accentStyles.cta}`}
      >
        <Zap className="w-4 h-4 shrink-0" />
        <span>Early Reserve / Pre-Book</span>
        <ArrowRight className="w-4 h-4 shrink-0" />
      </button>
    </article>
  );
};

interface ActiveNodePackagesSectionProps {
  packages: InvestmentPackage[];
  onReserveNode: (pkgId: string, nodeTitle: string) => void;
  onViewAllPlans: () => void;
}

export const ActiveNodePackagesSection: React.FC<ActiveNodePackagesSectionProps> = ({
  packages,
  onReserveNode,
  onViewAllPlans,
}) => {
  const specs = useMemo<ActiveNodeSpec[]>(() => {
    const starter = packages[0];
    const pro = packages[2] || packages[1] || starter;
    const elite = packages[3] || packages[packages.length - 1] || pro;

    return [
      {
        id: 'alpha-node-v1',
        packageMatchId: starter?.id || 'starter',
        title: 'Alpha Node V1',
        tierLabel: '01. Entry Institutional Node',
        tagline:
          'Automated Monday–Friday liquidity routing node with low-variance mean-reversion execution.',
        capitalUsd: starter?.capital || 100,
        dailyPercent: starter?.dailyPercent || 1.0,
        profitDays: starter?.profitDays || 200,
        lockDays: starter?.capitalLockDays || 200,
        hashPower: '48 TH/s Cluster',
        architecture: 'ARM-X9 Neural ASIC',
        coolingSpec: 'Dual Vapor Chamber',
        efficiency: '99.4% Uptime',
        settlementRail: 'USDT TRC20 / SOL',
        accent: 'cyan',
      },
      {
        id: 'quantum-rig-x',
        packageMatchId: pro?.id || 'pro',
        title: 'Quantum Rig X',
        tierLabel: '02. Most Popular Yield Rig',
        tagline:
          'High-frequency multi-pair grid hardware blade built for pre-launch priority staking & airdrop weight.',
        capitalUsd: pro?.capital || 500,
        dailyPercent: pro?.dailyPercent || 2.3,
        profitDays: pro?.profitDays || 200,
        lockDays: pro?.capitalLockDays || 200,
        hashPower: '240 TH/s Blade',
        architecture: 'Q-Core Dual Tensor',
        coolingSpec: 'Hydro-Loop Thermal',
        efficiency: '99.8% Uptime',
        settlementRail: 'USDT / SOL Instant',
        accent: 'amber',
        featured: true,
      },
      {
        id: 'titan-core-pro',
        packageMatchId: elite?.id || 'elite',
        title: 'Titan Core Pro',
        tierLabel: '03. Sovereign Pro Rack',
        tagline:
          'Flagship institutional rack featuring accelerated 70-day principal flexibility and maximum yield throughput.',
        capitalUsd: elite?.capital || 1000,
        dailyPercent: elite?.dailyPercent || 2.5,
        profitDays: elite?.profitDays || 200,
        lockDays: elite?.capitalLockDays || 70,
        hashPower: '850 TH/s Sovereign',
        architecture: 'Titan-7 Cryo Matrix',
        coolingSpec: 'Immersion Cryo-Bay',
        efficiency: '99.95% Uptime',
        settlementRail: 'Multi-Rail Priority',
        accent: 'emerald',
      },
    ];
  }, [packages]);

  return (
    <section
      id="active-launch-nodes"
      aria-labelledby="active-nodes-heading"
      className="space-y-4"
    >
      <div className="flex flex-wrap items-end justify-between gap-3 px-1">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[11px] font-mono font-semibold text-emerald-400">
            <Cpu className="w-3.5 h-3.5" />
            <span>ACTIVE INVESTMENT NODES</span>
            <span aria-hidden="true">·</span>
            <span className="text-amber-300">100% UNLOCKED &amp; BOOKABLE NOW</span>
          </div>
          <h2
            id="active-nodes-heading"
            className="font-display font-extrabold text-xl sm:text-2xl text-white tracking-tight"
          >
            Hardware &amp; Yield Nodes Open for Early Reservation
          </h2>
        </div>

        <button
          type="button"
          onClick={onViewAllPlans}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300 hover:text-amber-200 transition-colors whitespace-nowrap"
        >
          <span>Compare All Plans &amp; Calculator</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {specs.map((spec) => (
          <XRayNodeCard key={spec.id} spec={spec} onReserve={onReserveNode} />
        ))}
      </div>
    </section>
  );
};

interface UpcomingFuturesBoardProps {
  countdownConfig?: LaunchCountdownConfig;
  onOpenCountdownModal: () => void;
  onSelectSection: (section: NavSection) => void;
}

export const UpcomingFuturesBoard: React.FC<UpcomingFuturesBoardProps> = ({
  countdownConfig,
  onOpenCountdownModal,
  onSelectSection,
}) => {
  const countdown = useMidnightCountdown(countdownConfig);

  const modules: {
    id: string;
    title: string;
    readinessPct: number;
    targetSection: NavSection;
    accent: 'cyan' | 'amber' | 'emerald' | 'sky';
    Icon: React.ComponentType<{ className?: string }>;
    highlights: string[];
  }[] = [
    {
      id: 'perpetual-futures',
      title: '100x Perpetual Futures Engine',
      readinessPct: 96,
      targetSection: 'forex',
      accent: 'cyan',
      Icon: TrendingUp,
      highlights: [
        'Sub-12ms isolated & cross-margin order matching',
        'Deep BTC, ETH, SOL & Gold perpetual liquidity pools',
        'Automated liquidation shield & funding rate telemetry',
      ],
    },
    {
      id: 'web3-launchpad-ido',
      title: 'Web3 Token Launchpad & IDO',
      readinessPct: 94,
      targetSection: 'meme-launchpad',
      accent: 'amber',
      Icon: Rocket,
      highlights: [
        'Audited fair-launch bonding curves & locked LP',
        'Guaranteed IDO allocation tiers for early Node holders',
        'Instant Solana & BNB Chain smart-contract deployment',
      ],
    },
    {
      id: 'ai-copy-trading',
      title: '1-Click AI Copy Trading',
      readinessPct: 98,
      targetSection: 'ai-trading',
      accent: 'emerald',
      Icon: Bot,
      highlights: [
        'Mirror verified institutional quant desks in one tap',
        'Hard daily drawdown caps & automated trailing stops',
        'Transparent real-time PnL ledger with zero setup lag',
      ],
    },
    {
      id: 'staking-vault-airdrop',
      title: '$ALPHATRDX Staking Vault & Airdrop',
      readinessPct: 92,
      targetSection: 'pump-fun',
      accent: 'sky',
      Icon: Coins,
      highlights: [
        'Multi-epoch APY boosters for pre-launch reservists',
        'Midnight snapshot airdrop rewards for active Nodes',
        'On-chain auto-compounding & zero-slippage unstaking',
      ],
    },
  ];

  return (
    <section
      aria-labelledby="upcoming-futures-heading"
      className="space-y-4"
    >
      <div className="flex flex-wrap items-end justify-between gap-3 px-1">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono font-semibold">
            {countdown.isUnlocked ? (
              <span className="text-emerald-400 inline-flex items-center gap-1.5">
                <Unlock className="w-3.5 h-3.5" />
                <span>MIDNIGHT LAUNCH LIVE · ALL 4 MODULES UNLOCKED</span>
              </span>
            ) : (
              <span className="text-amber-300 inline-flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-cyan-400" />
                <span>UPCOMING FUTURES &amp; ECOSYSTEM BOARD</span>
                <span aria-hidden="true">·</span>
                <span className="text-cyan-300">LOCKED UNTIL DEC 31, 12:00 AM</span>
              </span>
            )}
          </div>
          <h2
            id="upcoming-futures-heading"
            className="font-display font-extrabold text-xl sm:text-2xl text-white tracking-tight"
          >
            {countdown.isUnlocked
              ? 'Next-Gen Trading & Ecosystem Engines Now Open'
              : 'Midnight Launch Ecosystem Preview'}
          </h2>
        </div>

        <button
          type="button"
          onClick={onOpenCountdownModal}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-cyan-400/40 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-200 text-xs font-mono font-bold transition-colors whitespace-nowrap"
        >
          <Gauge className="w-3.5 h-3.5 text-amber-300" />
          <span>
            {countdown.isUnlocked
              ? '00d : 00h : 00m : 00s · LIVE'
              : `${countdown.days}d : ${countdown.hours}h : ${countdown.minutes}m : ${countdown.seconds}s`}
          </span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {modules.map(({ id, title, readinessPct, targetSection, accent, Icon, highlights }) => {
          const displayedPct = countdown.isUnlocked ? 100 : readinessPct;
          const barGradient =
            countdown.isUnlocked
              ? 'from-emerald-400 via-cyan-400 to-emerald-300'
              : accent === 'amber'
              ? 'from-amber-500 via-yellow-400 to-cyan-400'
              : accent === 'emerald'
              ? 'from-emerald-500 via-teal-400 to-cyan-400'
              : 'from-cyan-500 via-sky-400 to-amber-400';

          return (
            <div
              key={id}
              className={`relative rounded-2xl border backdrop-blur-xl p-5 flex flex-col justify-between gap-4 overflow-hidden transition-all shadow-xl ${
                countdown.isUnlocked
                  ? 'bg-[#081A1A]/85 border-emerald-400/45 hover:border-emerald-300/80'
                  : 'bg-[#0B111E]/82 border-slate-700/80 hover:border-cyan-400/45'
              }`}
            >
              {/* Subtle top ambient accent line */}
              <div
                className={`pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r ${barGradient}`}
                aria-hidden="true"
              />

              <div className="space-y-3.5">
                {/* Lock / Unlock Status Header */}
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md border text-[10px] font-mono font-bold tracking-wider ${
                      countdown.isUnlocked
                        ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300'
                        : 'bg-gradient-to-r from-amber-500/15 to-cyan-500/15 border-amber-400/45 text-amber-200'
                    }`}
                  >
                    {countdown.isUnlocked ? (
                      <Unlock className="w-3 h-3 text-emerald-300 shrink-0" />
                    ) : (
                      <Lock className="w-3 h-3 text-cyan-300 shrink-0" />
                    )}
                    <span className="truncate">
                      {countdown.isUnlocked
                        ? 'LIVE NOW · UNLOCKED'
                        : 'UPCOMING • UNLOCKS DEC 31, 12:00 AM'}
                    </span>
                  </span>
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      countdown.isUnlocked ? 'text-emerald-300' : 'text-cyan-300'
                    }`}
                  />
                </div>

                {/* Title */}
                <h3 className="font-display font-bold text-base sm:text-lg text-white leading-snug tracking-tight">
                  {title}
                </h3>

                {/* Animated Readiness Progress Bar */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-mono">
                    <span className="text-slate-400 flex items-center gap-1">
                      <Activity className="w-3 h-3 text-cyan-400" />
                      <span>{countdown.isUnlocked ? 'Deployment' : 'Launch Readiness'}</span>
                    </span>
                    <span
                      className={`font-bold tabular-nums ${
                        countdown.isUnlocked ? 'text-emerald-300' : 'text-cyan-200'
                      }`}
                    >
                      {displayedPct}% Ready
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-900/90 border border-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full bg-gradient-to-r ${barGradient} transition-all duration-700`}
                      style={{ width: `${displayedPct}%` }}
                    />
                  </div>
                </div>

                {/* Headline Highlights */}
                <ul className="space-y-1.5 pt-1 text-xs text-slate-300/90">
                  {highlights.map((item) => (
                    <li key={item} className="flex items-start gap-2 leading-relaxed">
                      <Layers className="w-3 h-3 text-amber-400/90 shrink-0 mt-1" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Action Footer: Locked preview vs Live Unlocked */}
              <div className="pt-3 border-t border-slate-800/85">
                {countdown.isUnlocked ? (
                  <button
                    type="button"
                    onClick={() => onSelectSection(targetSection)}
                    className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 text-slate-950 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap"
                  >
                    <span>Open Live Module</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onOpenCountdownModal}
                    className="w-full py-2.5 px-3 rounded-xl border border-slate-700/90 bg-slate-900/80 hover:border-cyan-400/50 text-slate-300 hover:text-cyan-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>Locked · View 3D Countdown</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Bottom Security Note */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-cyan-400" />
          <span>
            {countdown.isUnlocked
              ? 'Midnight smart-contract gate opened — trading and staking rails are live.'
              : 'Trade execution for upcoming engines remains locked until Dec 31, 12:00 AM midnight unlock.'}
          </span>
        </span>
        <span className="font-mono text-amber-300/90">Target: {countdown.formattedTarget}</span>
      </div>
    </section>
  );
};
