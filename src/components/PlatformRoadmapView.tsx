import React from 'react';
import {
  Building2,
  CheckCircle2,
  Clock,
  FileCheck2,
  MapPin,
  Radio,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { DEFAULT_BOOSTER_CONFIG, DEFAULT_ROADMAP_CONFIG } from '../constants/defaults';
import { usePlatform } from '../context/PlatformContext';
import { RoadmapPhaseStatus } from '../types/platform';

interface PlatformRoadmapViewProps {
  compact?: boolean;
}

const STATUS_STYLE: Record<
  RoadmapPhaseStatus,
  {
    label: string;
    badge: string;
    dot: string;
    cardBorder: string;
    accentLine: string;
  }
> = {
  completed: {
    label: 'Completed',
    badge: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
    dot: 'bg-emerald-400',
    cardBorder: 'border-slate-800/90 hover:border-emerald-500/35',
    accentLine: 'from-emerald-500/60 via-emerald-400/20 to-transparent',
  },
  active: {
    label: 'Active Now',
    badge: 'border-amber-500/50 bg-amber-500/15 text-amber-300',
    dot: 'bg-amber-400',
    cardBorder: 'border-amber-500/45 shadow-lg shadow-amber-500/10',
    accentLine: 'from-amber-400/80 via-amber-500/30 to-transparent',
  },
  upcoming: {
    label: 'Upcoming',
    badge: 'border-sky-500/35 bg-sky-500/10 text-sky-300',
    dot: 'bg-sky-400',
    cardBorder: 'border-slate-800/90 hover:border-sky-500/35',
    accentLine: 'from-sky-400/50 via-sky-500/15 to-transparent',
  },
};

const CANADIAN_TRUST_PILLARS = [
  {
    title: 'Toronto Corporate Governance',
    detail: 'Bay Street-grade operational standards & PIPEDA data privacy controls.',
    icon: Building2,
    accent: 'text-amber-400',
  },
  {
    title: 'FINTRAC & CSA Alignment',
    detail: 'Structured Canadian MSB compliance roadmap with mandatory KYC/AML.',
    icon: ShieldCheck,
    accent: 'text-emerald-400',
  },
  {
    title: 'Canadian Hydro Compute',
    detail: 'Quebec & Alberta clean-energy colocation for BTC + ATX dual-hash mining.',
    icon: Zap,
    accent: 'text-amber-300',
  },
  {
    title: 'Audited Proof-of-Reserves',
    detail: 'Independent smart-contract audits, cold custody & quarterly reports.',
    icon: FileCheck2,
    accent: 'text-sky-400',
  },
];

const CanadianMapleMark: React.FC<{ className?: string }> = ({ className = 'h-4 w-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
    className={className}
  >
    <path d="M12 1.8l1.95 4.2 2.55-1.15-.65 3.65 3.2-.6-.95 2.35 2.4 1.25-3.9 2.35.65 1.85-4.35-.75.25 5.25h-2.3l.25-5.25-4.35.75.65-1.85-3.9-2.35 2.4-1.25-.95-2.35 3.2.6-.65-3.65 2.55 1.15L12 1.8z" />
  </svg>
);

export const PlatformRoadmapView: React.FC<PlatformRoadmapViewProps> = ({ compact = false }) => {
  const { platformConfig } = usePlatform();
  const roadmap = platformConfig.roadmapConfig || DEFAULT_ROADMAP_CONFIG;
  const boosterName =
    platformConfig.boosterBrandName?.trim() ||
    platformConfig.boosterConfig?.brandName?.trim() ||
    DEFAULT_BOOSTER_CONFIG.brandName;

  if (!roadmap.enabled) return null;

  const resolveTokens = (text: string) => text.replace(/\{BOOSTER\}/g, boosterName);

  return (
    <section className="space-y-6">
      {/* Header Banner — Canadian Institutional Framing */}
      <div className="relative overflow-hidden rounded-2xl border border-slate-800/90 bg-gradient-to-br from-[#0B111E] via-[#0E1525] to-[#0A0F1A] p-5 sm:p-7">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-amber-500/8 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 left-12 h-56 w-56 rounded-full bg-rose-600/6 blur-3xl"
        />

        <div className="relative flex flex-col lg:flex-row lg:items-end justify-between gap-5">
          <div className="space-y-2.5 max-w-2xl">
            <div className="inline-flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wider">
              <span className="inline-flex items-center gap-1.5 text-rose-400">
                <CanadianMapleMark className="h-3.5 w-3.5" />
                <span>Canada Institutional Roadmap</span>
              </span>
              <span className="text-slate-600">·</span>
              <span className="text-amber-400">Toronto · Quebec · Alberta</span>
            </div>

            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              {resolveTokens(roadmap.title || DEFAULT_ROADMAP_CONFIG.title)}
            </h2>

            <p className="text-xs sm:text-sm text-slate-300/90 leading-relaxed">
              {resolveTokens(roadmap.subtitle || DEFAULT_ROADMAP_CONFIG.subtitle)}
            </p>
          </div>

          <div className="flex flex-col sm:items-end gap-2.5 shrink-0">
            <div className="inline-flex items-center gap-2 text-xs text-slate-300 border border-slate-800 bg-slate-950/70 rounded-lg px-3 py-1.5">
              <MapPin className="h-3.5 w-3.5 text-rose-400 shrink-0" />
              <span className="font-medium text-white">Toronto Financial District</span>
              <span className="text-slate-500">·</span>
              <span className="text-slate-400 font-mono text-[11px]">CAD / USD / Web3</span>
            </div>

            <div className="flex items-center gap-4 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                Completed
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-amber-400" />
                Active Now
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-sky-400" />
                Upcoming
              </span>
            </div>
          </div>
        </div>

        {/* 4 Canadian Institutional Trust Pillars */}
        <div className="relative mt-6 pt-5 border-t border-slate-800/80 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {CANADIAN_TRUST_PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <div
                key={pillar.title}
                className="rounded-xl border border-slate-800/80 bg-slate-950/55 px-3.5 py-3 flex items-start gap-3"
              >
                <div className="mt-0.5 rounded-lg border border-slate-800 bg-slate-900/90 p-1.5 shrink-0">
                  <Icon className={`h-4 w-4 ${pillar.accent}`} />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white leading-snug">
                    {pillar.title}
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-400 leading-relaxed">
                    {pillar.detail}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 4-Phase Roadmap Cards */}
      <div
        className={`grid grid-cols-1 ${
          compact ? 'md:grid-cols-2 xl:grid-cols-4' : 'md:grid-cols-2'
        } gap-4`}
      >
        {(roadmap.phases || DEFAULT_ROADMAP_CONFIG.phases).map((phase, index) => {
          const st = STATUS_STYLE[phase.status] || STATUS_STYLE.upcoming;
          const StatusIcon =
            phase.status === 'completed'
              ? CheckCircle2
              : phase.status === 'active'
              ? Radio
              : Clock;

          return (
            <article
              key={phase.id}
              className={`relative overflow-hidden rounded-2xl border bg-slate-900/80 p-5 sm:p-6 flex flex-col justify-between gap-4 transition-colors ${st.cardBorder}`}
            >
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r ${st.accentLine}`}
              />

              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-[11px] font-bold text-amber-400/90 bg-amber-500/10 border border-amber-500/25 rounded px-1.5 py-0.5 shrink-0">
                      0{index + 1}
                    </span>
                    <span className="font-mono text-xs font-semibold uppercase tracking-wider text-slate-400 truncate">
                      {phase.phaseLabel} · {phase.quarter}
                    </span>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-md border shrink-0 ${st.badge}`}
                  >
                    <StatusIcon className="h-3 w-3" />
                    <span>{st.label}</span>
                  </span>
                </div>

                <h3 className="text-base sm:text-lg font-bold text-white leading-snug">
                  {resolveTokens(phase.title)}
                </h3>

                <p className="text-xs text-slate-400 leading-relaxed">
                  {resolveTokens(phase.description)}
                </p>
              </div>

              <ul className="space-y-2.5 pt-3.5 border-t border-slate-800/80">
                {(phase.milestones || []).map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-xs text-slate-200/90">
                    <span className={`mt-1.5 h-1.5 w-1.5 rounded-full shrink-0 ${st.dot}`} />
                    <span className="leading-relaxed">{resolveTokens(item)}</span>
                  </li>
                ))}
              </ul>
            </article>
          );
        })}
      </div>

      {/* Institutional Governance & Transparency Disclosure Footer */}
      {!compact && (
        <div className="rounded-xl border border-slate-800/80 bg-[#0A0F1A]/85 px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-2.5 text-xs text-slate-400">
            <CanadianMapleMark className="h-4 w-4 text-rose-400 shrink-0 mt-0.5 sm:mt-0" />
            <p className="leading-relaxed">
              <span className="font-semibold text-slate-200">
                Canadian Institutional Transparency Commitment:
              </span>{' '}
              Third-party smart-contract audits, Proof-of-Reserves attestations, FINTRAC MSB
              compliance milestones, and Quebec/Alberta hydro colocation reports are published as
              each phase completes.
            </p>
          </div>
          <span className="font-mono text-[11px] uppercase tracking-wider text-amber-400/90 shrink-0">
            EST · Toronto, ON
          </span>
        </div>
      )}
    </section>
  );
};
