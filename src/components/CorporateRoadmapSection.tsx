import React, { useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Clock, Radio } from 'lucide-react';
import { DEFAULT_BOOSTER_CONFIG, DEFAULT_ROADMAP_CONFIG } from '../constants/defaults';
import { usePlatform } from '../context/PlatformContext';
import { NavSection, RoadmapPhaseStatus } from '../types/platform';

interface CorporateRoadmapSectionProps {
  onSelectSection: (section: NavSection) => void;
}

const STATUS_META: Record<
  RoadmapPhaseStatus,
  {
    label: string;
    textClass: string;
    leafClass: string;
    lineClass: string;
    surfaceHighlight: string;
  }
> = {
  completed: {
    label: 'Completed',
    textClass: 'text-emerald-400',
    leafClass: 'text-emerald-400',
    lineClass: 'bg-emerald-500/45',
    surfaceHighlight: 'bg-transparent hover:bg-slate-900/40',
  },
  active: {
    label: 'Active Now',
    textClass: 'text-amber-300',
    leafClass: 'text-rose-500',
    lineClass: 'bg-gradient-to-r from-rose-500/70 to-amber-400/70',
    surfaceHighlight: 'bg-slate-900/55',
  },
  upcoming: {
    label: 'Upcoming',
    textClass: 'text-sky-300',
    leafClass: 'text-slate-500',
    lineClass: 'bg-slate-800',
    surfaceHighlight: 'bg-transparent hover:bg-slate-900/40',
  },
};

const OPERATIONS_LEDGER = [
  { label: 'Headquarters', value: 'Toronto, ON · Bay Street Standards' },
  { label: 'Compute Corridors', value: 'Quebec & Alberta Clean Hydro Power' },
  { label: 'Compliance Track', value: 'FINTRAC MSB · CSA / PIPEDA Aligned' },
  { label: 'Settlement Rails', value: 'CAD Interac · EFT / SWIFT · Web3' },
];

const MapleLeafGlyph: React.FC<{ className?: string }> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
    <path d="M12 1.75l1.9 4.15 2.55-1.15-.65 3.65 3.2-.6-.95 2.35 2.4 1.25-3.9 2.35.65 1.85-4.35-.75.25 5.25h-2.2l.25-5.25-4.35.75.65-1.85-3.9-2.35 2.4-1.25-.95-2.35 3.2.6-.65-3.65 2.55 1.15L12 1.75z" />
  </svg>
);

const MapleCrestMotif: React.FC<{ className?: string }> = ({ className = 'h-16 w-16' }) => (
  <svg
    viewBox="0 0 80 80"
    fill="none"
    aria-hidden="true"
    className={className}
  >
    <rect
      x="4"
      y="4"
      width="72"
      height="72"
      rx="14"
      stroke="currentColor"
      strokeOpacity="0.18"
      strokeWidth="1"
    />
    <rect
      x="10"
      y="10"
      width="60"
      height="60"
      rx="10"
      stroke="currentColor"
      strokeOpacity="0.12"
      strokeWidth="1"
      strokeDasharray="3 3"
    />
    <path
      d="M40 16l4.6 10 6.1-2.8-1.5 8.8 7.7-1.5-2.3 5.7 5.8 3-9.4 5.6 1.5 4.5-10.5-1.8.6 12.6h-5.2l.6-12.6-10.5 1.8 1.5-4.5-9.4-5.6 5.8-3-2.3-5.7 7.7 1.5-1.5-8.8 6.1 2.8L40 16z"
      stroke="#E11D48"
      strokeOpacity="0.65"
      strokeWidth="1.25"
      fill="#E11D48"
      fillOpacity="0.1"
    />
  </svg>
);

export const CorporateRoadmapSection: React.FC<CorporateRoadmapSectionProps> = ({
  onSelectSection,
}) => {
  const { platformConfig } = usePlatform();
  const roadmap = platformConfig.roadmapConfig || DEFAULT_ROADMAP_CONFIG;
  const boosterName =
    platformConfig.boosterBrandName?.trim() ||
    platformConfig.boosterConfig?.brandName?.trim() ||
    DEFAULT_BOOSTER_CONFIG.brandName;

  const phases = useMemo(
    () => (roadmap.phases && roadmap.phases.length > 0 ? roadmap.phases : DEFAULT_ROADMAP_CONFIG.phases),
    [roadmap.phases]
  );

  const [selectedPhaseId, setSelectedPhaseId] = useState<string>('all');

  if (!roadmap.enabled) return null;

  const resolveTokens = (text: string) => text.replace(/\{BOOSTER\}/g, boosterName);

  const focusedPhase =
    selectedPhaseId === 'all' ? null : phases.find((p) => p.id === selectedPhaseId) || null;
  const focusedIndex = focusedPhase ? phases.findIndex((p) => p.id === focusedPhase.id) : -1;

  return (
    <section
      aria-labelledby="corporate-roadmap-heading"
      className="rounded-2xl border border-slate-800/90 bg-[#080D18]/92 backdrop-blur-md overflow-hidden"
    >
      {/* Architectural Top Hairline Rule (Canadian Crimson into Warm Gold) */}
      <div
        aria-hidden="true"
        className="h-[2px] w-full bg-gradient-to-r from-rose-600/85 via-amber-400/55 to-slate-800/40"
      />

      {/* 1. Canada-Headquartered Global Operations Header Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-5">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-400">
              <MapleLeafGlyph className="h-3.5 w-3.5 text-rose-500 shrink-0" />
              <span className="text-slate-200 font-semibold">Corporate Roadmap</span>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <span className="text-amber-300/90">Toronto, Ontario, Canada</span>
            </div>

            <h2
              id="corporate-roadmap-heading"
              className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white text-balance leading-tight"
            >
              Canada-Headquartered Global Operations
            </h2>

            <p className="text-sm text-slate-300 leading-relaxed max-w-2xl">
              Governed from Toronto’s Financial District and powered by Quebec and Alberta clean
              hydro corridors, Alphatrdx.com aligns Canadian regulatory discipline with multi-asset
              trading, dual-hash BTC + ATX mining, and auditable cold-wallet custody for global
              investors.
            </p>
          </div>

          <div className="pt-4 border-t border-slate-800/80 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
            <span className="text-slate-200 font-medium">Toronto HQ</span>
            <span aria-hidden="true" className="text-slate-700">
              /
            </span>
            <span>Quebec &amp; Alberta Hydro Nodes</span>
            <span aria-hidden="true" className="text-slate-700">
              /
            </span>
            <span>North America &amp; Global Settlement</span>
          </div>
        </div>

        {/* Right Column: Clean Hairline Canadian Operations Ledger */}
        <div className="lg:col-span-5 border-t lg:border-t-0 lg:border-l border-slate-800/80 bg-[#0A101E]/75 p-6 sm:p-8 flex flex-col justify-between gap-5">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs font-semibold text-white">
                Institutional Operating Profile
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Structured governance, clean North American energy, and verifiable reserves.
              </p>
            </div>
            <MapleCrestMotif className="h-14 w-14 text-amber-300 shrink-0" />
          </div>

          <dl className="divide-y divide-slate-800/80 border-t border-slate-800/80">
            {OPERATIONS_LEDGER.map((row) => (
              <div
                key={row.label}
                className="py-2.5 flex items-baseline justify-between gap-4 text-xs"
              >
                <dt className="text-slate-400 shrink-0">{row.label}</dt>
                <dd className="text-right font-medium text-slate-100">{row.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      {/* 2. Interactive Phase Selector Toolbar */}
      <div className="border-t border-slate-800/80 bg-[#070B14]/85 px-6 sm:px-8 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
          <span className="inline-flex items-center gap-1.5 text-emerald-400">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            <span>Completed</span>
          </span>
          <span aria-hidden="true" className="text-slate-700">
            ·
          </span>
          <span className="inline-flex items-center gap-1.5 text-amber-300">
            <Radio className="h-3.5 w-3.5 shrink-0" />
            <span>Active Now</span>
          </span>
          <span aria-hidden="true" className="text-slate-700">
            ·
          </span>
          <span className="inline-flex items-center gap-1.5 text-sky-300">
            <Clock className="h-3.5 w-3.5 shrink-0" />
            <span>Upcoming</span>
          </span>
        </div>

        <div
          role="tablist"
          aria-label="Filter corporate roadmap phases"
          className="flex items-center gap-1 overflow-x-auto pb-0.5 md:pb-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedPhaseId === 'all'}
            onClick={() => setSelectedPhaseId('all')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedPhaseId === 'all'
                ? 'bg-slate-800 text-white border border-slate-700'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            All Phases
          </button>
          {phases.map((phase, idx) => (
            <button
              key={phase.id}
              type="button"
              role="tab"
              aria-selected={selectedPhaseId === phase.id}
              onClick={() => setSelectedPhaseId(phase.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedPhaseId === phase.id
                  ? 'bg-slate-800 text-amber-300 border border-amber-500/40'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              0{idx + 1}. {phase.phaseLabel}
            </button>
          ))}
        </div>
      </div>

      {/* 3. Architectural Milestone Columns (All Phases) OR Focused Phase Detail */}
      {!focusedPhase ? (
        <div className="border-t border-slate-800/80 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-slate-800/80">
          {phases.map((phase, index) => {
            const meta = STATUS_META[phase.status] || STATUS_META.upcoming;

            return (
              <article
                key={phase.id}
                className={`p-6 flex flex-col justify-between gap-5 transition-colors ${meta.surfaceHighlight}`}
              >
                <div className="space-y-4">
                  {/* Maple-Leaf Timeline Node & Hairline Connector */}
                  <div className="flex items-center gap-3">
                    <div className="flex items-center justify-center h-7 w-7 rounded-md border border-slate-800 bg-slate-950 shrink-0">
                      <MapleLeafGlyph className={`h-3.5 w-3.5 ${meta.leafClass}`} />
                    </div>
                    <div className={`h-px flex-1 ${meta.lineClass}`} />
                    <span className="font-mono text-xs tabular-nums text-slate-500 shrink-0">
                      0{index + 1}
                    </span>
                  </div>

                  {/* Clean Unboxed Metadata Line */}
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                    <span className="font-mono tabular-nums text-slate-300">
                      {phase.quarter.split('·')[0].trim()}
                    </span>
                    <span aria-hidden="true" className="text-slate-600">
                      ·
                    </span>
                    <span className={`font-semibold ${meta.textClass}`}>{meta.label}</span>
                  </div>

                  <div className="space-y-2">
                    <h3 className="font-display text-base font-bold text-white leading-snug">
                      {resolveTokens(phase.title)}
                    </h3>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      {resolveTokens(phase.description)}
                    </p>
                  </div>
                </div>

                {/* Clean Numbered Milestone List */}
                <div className="space-y-4">
                  <ol className="space-y-2.5 pt-4 border-t border-slate-800/80">
                    {(phase.milestones || []).map((item, mIdx) => (
                      <li
                        key={mIdx}
                        className="grid grid-cols-[1.25rem_1fr] gap-2 text-xs text-slate-300 leading-relaxed"
                      >
                        <span className="font-mono tabular-nums text-[11px] text-slate-500 pt-0.5">
                          {String(mIdx + 1).padStart(2, '0')}
                        </span>
                        <span>{resolveTokens(item)}</span>
                      </li>
                    ))}
                  </ol>

                  <button
                    type="button"
                    onClick={() => setSelectedPhaseId(phase.id)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-amber-300 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span>Focus phase details</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="border-t border-slate-800/80 grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-800/80">
          <div className="lg:col-span-5 p-6 sm:p-8 flex flex-col justify-between gap-6 bg-slate-900/35">
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs">
                <MapleLeafGlyph
                  className={`h-4 w-4 ${
                    (STATUS_META[focusedPhase.status] || STATUS_META.upcoming).leafClass
                  }`}
                />
                <span className="font-mono tabular-nums text-slate-300">
                  {focusedPhase.phaseLabel} · {focusedPhase.quarter.split('·')[0].trim()}
                </span>
                <span aria-hidden="true" className="text-slate-600">
                  ·
                </span>
                <span
                  className={`font-semibold ${
                    (STATUS_META[focusedPhase.status] || STATUS_META.upcoming).textClass
                  }`}
                >
                  {(STATUS_META[focusedPhase.status] || STATUS_META.upcoming).label}
                </span>
              </div>

              <h3 className="font-display text-xl sm:text-2xl font-bold text-white leading-snug text-balance">
                {resolveTokens(focusedPhase.title)}
              </h3>

              <p className="text-sm text-slate-300 leading-relaxed">
                {resolveTokens(focusedPhase.description)}
              </p>
            </div>

            <div className="flex items-center justify-between gap-3 pt-4 border-t border-slate-800/80">
              <button
                type="button"
                onClick={() =>
                  setSelectedPhaseId(
                    phases[(focusedIndex - 1 + phases.length) % phases.length].id
                  )
                }
                className="px-3 py-1.5 rounded-md border border-slate-800 text-xs font-medium text-slate-300 hover:border-slate-600 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Previous Phase
              </button>
              <button
                type="button"
                onClick={() => setSelectedPhaseId('all')}
                className="text-xs font-medium text-slate-400 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Show All 4 Phases
              </button>
              <button
                type="button"
                onClick={() =>
                  setSelectedPhaseId(phases[(focusedIndex + 1) % phases.length].id)
                }
                className="px-3 py-1.5 rounded-md border border-slate-800 text-xs font-medium text-slate-300 hover:border-slate-600 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Next Phase
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 p-6 sm:p-8">
            <div className="text-xs font-semibold text-slate-400 mb-3">
              Deliverables &amp; Verification Milestones
            </div>
            <ol className="divide-y divide-slate-800/80 border-t border-b border-slate-800/80">
              {(focusedPhase.milestones || []).map((item, mIdx) => (
                <li
                  key={mIdx}
                  className="py-3.5 grid grid-cols-[2rem_1fr] gap-3 text-sm text-slate-200 leading-relaxed"
                >
                  <span className="font-mono tabular-nums text-xs text-amber-400/90 pt-0.5">
                    0{focusedIndex + 1}.{mIdx + 1}
                  </span>
                  <span>{resolveTokens(item)}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}

      {/* 4. Institutional Governance Footer Bar */}
      <div className="border-t border-slate-800/80 bg-[#070B14]/90 px-6 sm:px-8 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-2.5 text-xs text-slate-400">
          <MapleLeafGlyph className="h-3.5 w-3.5 text-rose-500 shrink-0 mt-0.5 sm:mt-0" />
          <p className="leading-relaxed">
            Published under Alphatrdx.com Canada disclosure standards · Toronto, Ontario (EST) ·
            Third-party audits &amp; quarterly reserve reports released per phase.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onSelectSection('roadmap')}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>Full Corporate Roadmap</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </section>
  );
};
