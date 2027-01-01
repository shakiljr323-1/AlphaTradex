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
import { useTheme } from '../context/ThemeContext';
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
  const { isWhiteGlass } = useTheme();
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
          ring: isWhiteGlass
            ? 'border-amber-300/80 hover:border-amber-500/80'
            : 'border-amber-400/40 hover:border-amber-300/75',
          beam: 'from-amber-300 via-yellow-200 to-amber-500',
          handle: 'border-amber-300 bg-[#12151E] text-amber-300 shadow-[0_0_18px_rgba(251,191,36,0.55)]',
          cta: isWhiteGlass ? 'wg-gold-button text-slate-950' : 'neu-gold-button text-slate-950',
          tag: isWhiteGlass ? 'text-amber-700' : 'text-amber-300',
        }
      : spec.accent === 'emerald'
      ? {
          ring: isWhiteGlass
            ? 'border-white hover:border-emerald-400/80'
            : 'border-amber-400/28 hover:border-emerald-400/60',
          beam: 'from-emerald-400 via-amber-300 to-amber-500',
          handle: 'border-emerald-300 bg-[#12151E] text-emerald-300 shadow-[0_0_18px_rgba(16,185,129,0.5)]',
          cta: isWhiteGlass ? 'wg-gold-button text-slate-950' : 'neu-gold-button text-slate-950',
          tag: isWhiteGlass ? 'text-emerald-700' : 'text-emerald-300',
        }
      : {
          ring: isWhiteGlass
            ? 'border-white hover:border-amber-400/75'
            : 'border-amber-400/25 hover:border-amber-300/60',
          beam: 'from-amber-300 via-amber-400 to-amber-600',
          handle: 'border-amber-300 bg-[#12151E] text-amber-300 shadow-[0_0_18px_rgba(251,191,36,0.5)]',
          cta: isWhiteGlass
            ? 'wg-neu-button text-slate-900 hover:text-amber-800'
            : 'neu-obsidian-button text-amber-200 hover:text-amber-100',
          tag: isWhiteGlass ? 'text-sky-700' : 'text-amber-200/90',
        };

  return (
    <article
      style={{ touchAction: 'pan-y' }}
      className={`touch-pan-y relative rounded-3xl p-5 flex flex-col justify-between gap-4 transition-colors ${
        isWhiteGlass ? 'wg-neu-card border' : 'neu-obsidian-panel'
      } ${accentStyles.ring}`}
    >
      {/* Top Card Header (Clean unboxed metadata + title) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
          <span className={`font-bold tracking-wider uppercase ${accentStyles.tag}`}>
            {spec.tierLabel}
          </span>
          <span
            className={`font-semibold flex items-center gap-1 ${
              isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Active Now</span>
          </span>
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <h3
            className={`font-display font-extrabold text-xl tracking-tight ${
              isWhiteGlass ? 'text-slate-900' : 'text-white'
            }`}
          >
            {spec.title}
          </h3>
          <div className="text-right font-mono tabular-nums">
            <span
              className={`text-xl font-extrabold ${
                isWhiteGlass ? 'text-slate-900' : 'text-white'
              }`}
            >
              ${spec.capitalUsd.toLocaleString()}
            </span>
          </div>
        </div>
        <p className={`text-xs leading-relaxed ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
          {spec.tagline}
        </p>
      </div>

      {/* Interactive X-Ray Hardware / Yield Inspector Viewport */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-[11px] font-mono">
          <span
            className={`flex items-center gap-1.5 ${
              isWhiteGlass ? 'text-slate-700 font-medium' : 'text-slate-300'
            }`}
          >
            <Scan className={`w-3.5 h-3.5 ${isWhiteGlass ? 'text-amber-700' : 'text-amber-400'}`} />
            <span>X-Ray Hardware &amp; Yield Lens</span>
          </span>
          <button
            type="button"
            onClick={() => setLensPct((prev) => (prev > 60 ? 22 : 82))}
            className={`underline underline-offset-4 font-semibold cursor-pointer ${
              isWhiteGlass
                ? 'text-amber-700 hover:text-amber-900'
                : 'text-amber-300 hover:text-amber-200'
            }`}
          >
            {lensPct > 60 ? 'Exterior View' : 'Full X-Ray'}
          </button>
        </div>

        <div
          ref={viewportRef}
          style={{ touchAction: 'pan-y' }}
          className={`touch-pan-y relative h-44 rounded-2xl overflow-hidden select-none ${
            isWhiteGlass
              ? 'border border-slate-300/70 shadow-[inset_0_2px_10px_rgba(0,0,0,0.45),0_8px_18px_rgba(148,163,184,0.22)] bg-[#090B10]'
              : 'neu-obsidian-inset'
          }`}
        >
          {/* LAYER A: Exterior Obsidian & Brushed-Gold Hardware Chassis */}
          <div className="absolute inset-0 p-3.5 flex flex-col justify-between bg-gradient-to-br from-[#151822] via-[#0F1118] to-[#090B10]">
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
                  fill="#10131C"
                  stroke="rgba(251,191,36,0.34)"
                  strokeWidth="1.5"
                />
                <rect x="22" y="20" width="52" height="42" rx="6" fill="#090B10" stroke="rgba(251,191,36,0.5)" strokeWidth="1.2" />
                <circle cx="48" cy="41" r="14" stroke="rgba(251,191,36,0.8)" strokeWidth="1.5" />
                <circle cx="48" cy="41" r="6" fill="rgba(251,191,36,0.28)" stroke="#FBBF24" strokeWidth="1.2" />
                <rect x="84" y="22" width="112" height="14" rx="4" fill="#151822" stroke="rgba(251,191,36,0.22)" />
                <rect x="92" y="27" width="64" height="4" rx="2" fill="rgba(251,191,36,0.75)" />
                <rect x="84" y="42" width="52" height="20" rx="4" fill="#0D1017" stroke="rgba(251,191,36,0.2)" />
                <rect x="142" y="42" width="54" height="20" rx="4" fill="#0D1017" stroke="rgba(251,191,36,0.2)" />
                <line x1="94" y1="52" x2="126" y2="52" stroke="rgba(16,185,129,0.75)" strokeWidth="2" strokeLinecap="round" />
                <line x1="152" y1="52" x2="186" y2="52" stroke="rgba(251,191,36,0.75)" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </div>

            <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
              <span>{spec.coolingSpec}</span>
              <span className="text-amber-100/90">{spec.efficiency}</span>
            </div>
          </div>

          {/* LAYER B: X-Ray Internal Gold/Obsidian Blueprint Schematic & Live Yield Breakdown */}
          <div
            className="absolute inset-0 p-3.5 flex flex-col justify-between bg-gradient-to-br from-[#1C160A] via-[#120F0A] to-[#0A0C12]"
            style={{
              clipPath: `inset(0 ${100 - lensPct}% 0 0)`,
            }}
          >
            {/* Subtle Gold PCB blueprint lines */}
            <div
              className="pointer-events-none absolute inset-0 opacity-22"
              style={{
                backgroundImage:
                  'linear-gradient(rgba(251,191,36,0.45) 1px, transparent 1px), linear-gradient(90deg, rgba(251,191,36,0.45) 1px, transparent 1px)',
                backgroundSize: '18px 18px',
              }}
              aria-hidden="true"
            />

            <div className="relative z-10 flex items-center justify-between text-[10px] font-mono">
              <span className="text-amber-300 font-bold tracking-wider">X-RAY TELEMETRY</span>
              <span className="text-emerald-300 font-bold tabular-nums">
                +${dailyUsd.toFixed(2)} / day
              </span>
            </div>

            <div className="relative z-10 grid grid-cols-2 gap-2 my-1">
              <div className="rounded-lg border border-amber-400/35 bg-black/55 px-2.5 py-2">
                <div className="text-[9px] font-mono text-amber-200/80 uppercase">Core Silicon</div>
                <div className="text-[11px] font-mono font-bold text-white truncate mt-0.5">
                  {spec.architecture}
                </div>
              </div>
              <div className="rounded-lg border border-emerald-400/35 bg-emerald-950/45 px-2.5 py-2">
                <div className="text-[9px] font-mono text-emerald-200/80 uppercase">200-Day Yield</div>
                <div className="text-[11px] font-mono font-bold text-emerald-300 tabular-nums mt-0.5">
                  ${totalProjectedUsd.toLocaleString()}
                </div>
              </div>
            </div>

            <div className="relative z-10 flex items-center justify-between text-[10px] font-mono text-amber-100/85">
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
      <div
        className={`grid grid-cols-3 gap-2 pt-2 border-t text-center ${
          isWhiteGlass ? 'border-slate-300/70' : 'border-slate-800/80'
        }`}
      >
        <div>
          <div className={`text-[10px] ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
            Daily Target
          </div>
          <div
            className={`font-mono font-bold text-sm tabular-nums ${
              isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'
            }`}
          >
            {spec.dailyPercent}%
          </div>
        </div>
        <div
          className={`border-x ${isWhiteGlass ? 'border-slate-300/70' : 'border-slate-800/80'}`}
        >
          <div className={`text-[10px] ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
            Cycle
          </div>
          <div
            className={`font-mono font-bold text-sm tabular-nums ${
              isWhiteGlass ? 'text-slate-900' : 'text-white'
            }`}
          >
            {spec.profitDays} Days
          </div>
        </div>
        <div>
          <div className={`text-[10px] ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
            Principal Lock
          </div>
          <div
            className={`font-mono font-bold text-sm tabular-nums ${
              isWhiteGlass ? 'text-amber-700' : 'text-amber-300'
            }`}
          >
            {spec.lockDays} Days
          </div>
        </div>
      </div>

      {/* Active Immediate CTA */}
      <button
        type="button"
        onClick={() => onReserve(spec.packageMatchId, spec.title)}
        className={`w-full py-3 px-4 rounded-full text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer ${accentStyles.cta}`}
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
  const { isWhiteGlass } = useTheme();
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
          <div
            className={`flex items-center gap-2 text-[11px] font-mono font-semibold ${
              isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            <span>ACTIVE INVESTMENT NODES</span>
            <span aria-hidden="true">·</span>
            <span className={isWhiteGlass ? 'text-amber-700' : 'text-amber-300'}>
              100% UNLOCKED &amp; BOOKABLE NOW
            </span>
          </div>
          <h2
            id="active-nodes-heading"
            className={`font-display font-extrabold text-xl sm:text-2xl tracking-tight ${
              isWhiteGlass ? 'text-slate-900' : 'text-white'
            }`}
          >
            Hardware &amp; Yield Nodes Open for Early Reservation
          </h2>
        </div>

        <button
          type="button"
          onClick={onViewAllPlans}
          className={`inline-flex items-center gap-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
            isWhiteGlass
              ? 'text-amber-700 hover:text-amber-900'
              : 'text-amber-300 hover:text-amber-200'
          }`}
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
  const { isWhiteGlass } = useTheme();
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
              <span
                className={`inline-flex items-center gap-1.5 ${
                  isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'
                }`}
              >
                <Unlock className="w-3.5 h-3.5" />
                <span>MIDNIGHT LAUNCH LIVE · ALL 4 MODULES UNLOCKED</span>
              </span>
            ) : (
              <span
                className={`inline-flex items-center gap-1.5 ${
                  isWhiteGlass ? 'text-amber-700' : 'text-amber-300'
                }`}
              >
                <Lock className={`w-3.5 h-3.5 ${isWhiteGlass ? 'text-amber-700' : 'text-amber-400'}`} />
                <span>UPCOMING FUTURES &amp; ECOSYSTEM BOARD</span>
                <span aria-hidden="true">·</span>
                <span className={isWhiteGlass ? 'text-slate-600' : 'text-amber-200/80'}>
                  LOCKED UNTIL DEC 31, 12:00 AM
                </span>
              </span>
            )}
          </div>
          <h2
            id="upcoming-futures-heading"
            className={`font-display font-extrabold text-xl sm:text-2xl tracking-tight ${
              isWhiteGlass ? 'text-slate-900' : 'text-white'
            }`}
          >
            {countdown.isUnlocked
              ? 'Next-Gen Trading & Ecosystem Engines Now Open'
              : 'Midnight Launch Ecosystem Preview'}
          </h2>
        </div>

        <button
          type="button"
          onClick={onOpenCountdownModal}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-mono font-bold whitespace-nowrap cursor-pointer ${
            isWhiteGlass
              ? 'wg-neu-button text-slate-900 hover:text-amber-800'
              : 'neu-obsidian-button text-amber-200 hover:text-amber-100'
          }`}
        >
          <Gauge className={`w-3.5 h-3.5 ${isWhiteGlass ? 'text-amber-700' : 'text-amber-400'}`} />
          <span>
            {countdown.isUnlocked
              ? '00d : 00h : 00m : 00s · LIVE'
              : `${countdown.days}d : ${countdown.hours}h : ${countdown.minutes}m : ${countdown.seconds}s`}
          </span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {modules.map(({ id, title, readinessPct, targetSection, Icon, highlights }) => {
          const displayedPct = countdown.isUnlocked ? 100 : readinessPct;
          const barGradient = countdown.isUnlocked
            ? 'from-emerald-500 via-teal-400 to-amber-400'
            : isWhiteGlass
              ? 'from-amber-600 via-amber-500 to-yellow-400'
              : 'from-amber-600 via-amber-400 to-yellow-200';

          return (
            <div
              key={id}
              className={`relative rounded-3xl p-5 flex flex-col justify-between gap-4 overflow-hidden transition-all ${
                isWhiteGlass
                  ? countdown.isUnlocked
                    ? 'wg-glass-panel border-emerald-400/70 hover:border-emerald-500'
                    : 'wg-glass-panel hover:border-amber-400/70'
                  : countdown.isUnlocked
                    ? 'glass-obsidian-gold border-emerald-400/40 hover:border-emerald-300/75'
                    : 'glass-obsidian-gold border-amber-400/20 hover:border-amber-400/45'
              }`}
            >
              {/* Subtle top brushed-gold glass specular rim */}
              <div
                className={`pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r ${barGradient}`}
                aria-hidden="true"
              />

              <div className="space-y-3.5">
                {/* Lock / Unlock Status Header */}
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold tracking-wider ${
                      isWhiteGlass
                        ? countdown.isUnlocked
                          ? 'wg-neu-inset border-emerald-400/60 text-emerald-800'
                          : 'wg-neu-inset border-amber-400/50 text-amber-800'
                        : countdown.isUnlocked
                          ? 'neu-obsidian-inset border-emerald-400/45 text-emerald-300'
                          : 'neu-obsidian-inset border-amber-400/35 text-amber-200'
                    }`}
                  >
                    {countdown.isUnlocked ? (
                      <Unlock
                        className={`w-3 h-3 shrink-0 ${
                          isWhiteGlass ? 'text-emerald-700' : 'text-emerald-300'
                        }`}
                      />
                    ) : (
                      <Lock
                        className={`w-3 h-3 shrink-0 ${
                          isWhiteGlass ? 'text-amber-700' : 'text-amber-400'
                        }`}
                      />
                    )}
                    <span className="truncate">
                      {countdown.isUnlocked
                        ? 'LIVE NOW · UNLOCKED'
                        : 'UPCOMING • DEC 31, 12 AM'}
                    </span>
                  </span>
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      countdown.isUnlocked
                        ? isWhiteGlass
                          ? 'text-emerald-700'
                          : 'text-emerald-300'
                        : isWhiteGlass
                          ? 'text-amber-700'
                          : 'text-amber-300'
                    }`}
                  />
                </div>

                {/* Title */}
                <h3
                  className={`font-display font-bold text-base sm:text-lg leading-snug tracking-tight ${
                    isWhiteGlass ? 'text-slate-900' : 'text-white'
                  }`}
                >
                  {title}
                </h3>

                {/* Recessed Neumorphic Readiness Progress Bar */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-mono">
                    <span
                      className={`flex items-center gap-1 ${
                        isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                      }`}
                    >
                      <Activity
                        className={`w-3 h-3 ${isWhiteGlass ? 'text-amber-700' : 'text-amber-400'}`}
                      />
                      <span>{countdown.isUnlocked ? 'Deployment' : 'Launch Readiness'}</span>
                    </span>
                    <span
                      className={`font-bold tabular-nums ${
                        countdown.isUnlocked
                          ? isWhiteGlass
                            ? 'text-emerald-700'
                            : 'text-emerald-300'
                          : isWhiteGlass
                            ? 'text-amber-700'
                            : 'text-amber-300'
                      }`}
                    >
                      {displayedPct}% Ready
                    </span>
                  </div>
                  <div
                    className={`h-2 rounded-full overflow-hidden ${
                      isWhiteGlass ? 'wg-neu-inset' : 'neu-obsidian-inset'
                    }`}
                  >
                    <div
                      className={`h-full rounded-full bg-gradient-to-r ${barGradient} transition-all duration-700`}
                      style={{ width: `${displayedPct}%` }}
                    />
                  </div>
                </div>

                {/* Headline Highlights */}
                <ul
                  className={`space-y-1.5 pt-1 text-xs ${
                    isWhiteGlass ? 'text-slate-700' : 'text-slate-300/90'
                  }`}
                >
                  {highlights.map((item) => (
                    <li key={item} className="flex items-start gap-2 leading-relaxed">
                      <Layers
                        className={`w-3 h-3 shrink-0 mt-1 ${
                          isWhiteGlass ? 'text-amber-700' : 'text-amber-400/90'
                        }`}
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Action Footer: Locked preview vs Live Unlocked */}
              <div
                className={`pt-3 border-t ${
                  isWhiteGlass ? 'border-slate-300/70' : 'border-amber-400/15'
                }`}
              >
                {countdown.isUnlocked ? (
                  <button
                    type="button"
                    onClick={() => onSelectSection(targetSection)}
                    className={`w-full py-2.5 px-3 rounded-full text-slate-950 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                      isWhiteGlass ? 'wg-gold-button' : 'neu-gold-button'
                    }`}
                  >
                    <span>Open Live Module</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onOpenCountdownModal}
                    className={`w-full py-2.5 px-3 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                      isWhiteGlass
                        ? 'wg-neu-button text-slate-800 hover:text-amber-800'
                        : 'neu-obsidian-button text-amber-100/90 hover:text-amber-200'
                    }`}
                  >
                    <Lock
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isWhiteGlass ? 'text-amber-700' : 'text-amber-400'
                      }`}
                    />
                    <span>Locked · View 3D Countdown</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Bottom Security Note */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] ${
          isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
        }`}
      >
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck
            className={`w-3.5 h-3.5 ${isWhiteGlass ? 'text-amber-700' : 'text-amber-400'}`}
          />
          <span>
            {countdown.isUnlocked
              ? 'Midnight smart-contract gate opened — trading and staking rails are live.'
              : 'Trade execution for upcoming engines remains locked until Dec 31, 12:00 AM midnight unlock.'}
          </span>
        </span>
        <span
          className={`font-mono font-semibold ${
            isWhiteGlass ? 'text-amber-800' : 'text-amber-300/90'
          }`}
        >
          Target: {countdown.formattedTarget}
        </span>
      </div>
    </section>
  );
};
