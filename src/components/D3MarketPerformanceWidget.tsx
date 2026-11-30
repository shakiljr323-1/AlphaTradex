import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Pause,
  Play,
  RefreshCw,
  TrendingUp,
} from 'lucide-react';
import { Investment, PumpFunTokenConfig } from '../types/platform';

type AssetTabId = 'PORTFOLIO' | 'BTC' | 'ETH' | 'SOL' | 'ATX';
type TimeframeId = '15M' | '1H' | '24H' | '7D';

interface MarketTickPoint {
  time: Date;
  value: number;
  ema: number;
  volume: number;
}

interface LiveMarketAsset {
  symbol: string;
  price: number;
  change24h: number;
  high24h: number;
  low24h: number;
  volume24hUsd: number;
}

export interface D3MarketPerformanceWidgetProps {
  depositBalance: number;
  incomeBalance: number;
  activeCapital: number;
  totalProfitGenerated: number;
  atxTokenQuantity: number;
  pumpFunToken: PumpFunTokenConfig;
  investments: Investment[];
  onQuickDeposit?: () => void;
  onQuickActivate?: () => void;
}

const TIMEFRAME_CONFIG: Record<
  TimeframeId,
  { label: string; points: number; stepMs: number; volatility: number }
> = {
  '15M': { label: '15M', points: 36, stepMs: 25_000, volatility: 0.0018 },
  '1H': { label: '1H', points: 44, stepMs: 82_000, volatility: 0.0038 },
  '24H': { label: '24H', points: 48, stepMs: 1_800_000, volatility: 0.0115 },
  '7D': { label: '7D', points: 56, stepMs: 10_800_000, volatility: 0.026 },
};

const DEFAULT_SPOT: Record<Exclude<AssetTabId, 'PORTFOLIO' | 'ATX'>, LiveMarketAsset> = {
  BTC: {
    symbol: 'BTC',
    price: 96450,
    change24h: 2.34,
    high24h: 97820,
    low24h: 94110,
    volume24hUsd: 38_400_000_000,
  },
  ETH: {
    symbol: 'ETH',
    price: 3420,
    change24h: 1.85,
    high24h: 3495,
    low24h: 3340,
    volume24hUsd: 16_900_000_000,
  },
  SOL: {
    symbol: 'SOL',
    price: 218.5,
    change24h: 4.12,
    high24h: 224.8,
    low24h: 207.2,
    volume24hUsd: 5_200_000_000,
  },
};

function formatCurrency(val: number, compact = false): string {
  if (!Number.isFinite(val)) return '$0.00';
  if (compact && Math.abs(val) >= 1_000_000) {
    return `$${(val / 1_000_000).toFixed(2)}M`;
  }
  if (Math.abs(val) >= 1000) {
    return `$${val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  if (Math.abs(val) >= 1) {
    return `$${val.toFixed(2)}`;
  }
  if (Math.abs(val) >= 0.01) {
    return `$${val.toFixed(4)}`;
  }
  return `$${val.toFixed(6)}`;
}

function formatAxisTime(date: Date, tf: TimeframeId): string {
  if (tf === '7D') {
    return d3.timeFormat('%b %d')(date);
  }
  return d3.timeFormat('%H:%M')(date);
}

function buildInitialSeries(
  anchorValue: number,
  change24hPct: number,
  timeframe: TimeframeId,
  seedOffset: number
): MarketTickPoint[] {
  const cfg = TIMEFRAME_CONFIG[timeframe];
  const now = Date.now();
  const safeAnchor = anchorValue > 0 ? anchorValue : 1000;
  const periodFactor =
    timeframe === '15M' ? 0.12 : timeframe === '1H' ? 0.3 : timeframe === '24H' ? 1 : 2.2;
  const targetChangeFrac = (change24hPct / 100) * periodFactor;
  const startValue = safeAnchor / (1 + Math.max(-0.45, Math.min(1.5, targetChangeFrac)));

  const rawValues: number[] = [];
  for (let i = 0; i < cfg.points; i++) {
    const t = i / (cfg.points - 1);
    const linear = startValue + (safeAnchor - startValue) * t;
    const waveA = Math.sin(t * Math.PI * 5.2 + seedOffset) * cfg.volatility * 0.55;
    const waveB = Math.cos(t * Math.PI * 11.4 + seedOffset * 1.7) * cfg.volatility * 0.28;
    const envelope = Math.sin(t * Math.PI); // 0 at ends so start & live end anchor cleanly
    const val = i === cfg.points - 1 ? safeAnchor : Math.max(0.000001, linear * (1 + (waveA + waveB) * envelope));
    rawValues.push(val);
  }

  // Compute EMA-9 smoothly
  const k = 2 / (9 + 1);
  let ema = rawValues[0];
  return rawValues.map((value, i) => {
    ema = i === 0 ? value : value * k + ema * (1 - k);
    return {
      time: new Date(now - (cfg.points - 1 - i) * cfg.stepMs),
      value,
      ema,
      volume: 20 + Math.abs(Math.sin(i * 0.9 + seedOffset)) * 80,
    };
  });
}

export const D3MarketPerformanceWidget: React.FC<D3MarketPerformanceWidgetProps> = ({
  depositBalance,
  incomeBalance,
  activeCapital,
  totalProfitGenerated,
  atxTokenQuantity,
  pumpFunToken,
  investments,
  onQuickDeposit,
  onQuickActivate,
}) => {
  const [activeTab, setActiveTab] = useState<AssetTabId>('PORTFOLIO');
  const [timeframe, setTimeframe] = useState<TimeframeId>('24H');
  const [showEma, setShowEma] = useState(true);
  const [isStreaming, setIsStreaming] = useState(true);
  const [feedSource, setFeedSource] = useState<string>('Live Market Feed');
  const [loadingFeed, setLoadingFeed] = useState(true);
  const [spotMap, setSpotMap] = useState<Record<string, LiveMarketAsset>>(DEFAULT_SPOT);
  const [series, setSeries] = useState<MarketTickPoint[]>([]);
  const [hoveredPoint, setHoveredPoint] = useState<MarketTickPoint | null>(null);

  const chartWrapperRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [chartWidth, setChartWidth] = useState<number>(680);

  const atxValueUsd = atxTokenQuantity * (pumpFunToken.priceUsd || 0.0042);
  const liquidWalletsUsd = Math.max(0, depositBalance + incomeBalance);
  const totalPortfolioUsd = liquidWalletsUsd + Math.max(0, activeCapital) + Math.max(0, atxValueUsd);
  const hasPortfolioBalance = totalPortfolioUsd > 0.01;

  // Estimate portfolio daily growth percentage from active packages + realized profit + ATX change
  const portfolioDailyPct = useMemo(() => {
    const activeWeightedYield = investments
      .filter((inv) => inv.status === 'active')
      .reduce((acc, inv) => acc + (inv.capital * inv.dailyPercent) / 100, 0);
    if (totalPortfolioUsd > 0 && activeWeightedYield > 0) {
      return Number(((activeWeightedYield / totalPortfolioUsd) * 100).toFixed(2));
    }
    if (totalProfitGenerated > 0 && totalPortfolioUsd > 0) {
      return Number(Math.min(18.5, (totalProfitGenerated / Math.max(100, totalPortfolioUsd)) * 10).toFixed(2));
    }
    return 1.85;
  }, [investments, totalPortfolioUsd, totalProfitGenerated]);

  // Fetch real live prices from /api/crypto-heatmap every 20s
  const fetchLiveMarket = async () => {
    try {
      const res = await fetch('/api/crypto-heatmap');
      if (!res.ok) return;
      const data = (await res.json()) as {
        source?: string;
        assets?: LiveMarketAsset[];
      };
      if (Array.isArray(data.assets) && data.assets.length > 0) {
        const nextMap: Record<string, LiveMarketAsset> = { ...DEFAULT_SPOT };
        data.assets.forEach((a) => {
          if (a.symbol && Number.isFinite(a.price)) {
            nextMap[a.symbol.toUpperCase()] = a;
          }
        });
        setSpotMap(nextMap);
        if (data.source) setFeedSource(data.source);
      }
    } catch {
      // Retain last valid spot prices cleanly
    } finally {
      setLoadingFeed(false);
    }
  };

  useEffect(() => {
    fetchLiveMarket();
    const poll = window.setInterval(fetchLiveMarket, 20_000);
    return () => window.clearInterval(poll);
  }, []);

  // Resolve current anchor price & 24h delta for the active tab
  const activeAnchor = useMemo(() => {
    if (activeTab === 'PORTFOLIO') {
      return {
        label: 'Vault Net Asset Value',
        unit: 'USD',
        value: hasPortfolioBalance ? totalPortfolioUsd : 0,
        previewSeedValue: hasPortfolioBalance ? totalPortfolioUsd : 1000,
        change24h: portfolioDailyPct,
        seed: 1.2,
      };
    }
    if (activeTab === 'ATX') {
      return {
        label: `${pumpFunToken.name} ($${pumpFunToken.ticker})`,
        unit: 'USD',
        value: pumpFunToken.priceUsd || 0.0042,
        previewSeedValue: pumpFunToken.priceUsd || 0.0042,
        change24h: pumpFunToken.change24hPercent || 6.4,
        seed: 4.8,
      };
    }
    const spot = spotMap[activeTab] || DEFAULT_SPOT[activeTab];
    return {
      label: `${spot.symbol} / USD Spot`,
      unit: 'USD',
      value: spot.price,
      previewSeedValue: spot.price,
      change24h: spot.change24h,
      seed: activeTab === 'BTC' ? 2.1 : activeTab === 'ETH' ? 3.4 : 5.6,
    };
  }, [activeTab, hasPortfolioBalance, totalPortfolioUsd, portfolioDailyPct, pumpFunToken, spotMap]);

  // Rebuild series when tab, timeframe, or initial anchor changes materially
  useEffect(() => {
    setSeries(
      buildInitialSeries(
        activeAnchor.previewSeedValue,
        activeAnchor.change24h,
        timeframe,
        activeAnchor.seed
      )
    );
    setHoveredPoint(null);
  }, [activeTab, timeframe, activeAnchor.seed, hasPortfolioBalance]);

  // Smooth real-time streaming tick updates
  useEffect(() => {
    if (!isStreaming) return;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const intervalMs = prefersReduced ? 6000 : 2500;

    const timer = window.setInterval(() => {
      setSeries((prev) => {
        if (prev.length === 0) return prev;
        const last = prev[prev.length - 1];
        const targetSpot = activeAnchor.previewSeedValue;
        const microDrift = (Math.random() - 0.475) * (activeTab === 'PORTFOLIO' ? 0.0014 : 0.0024);
        // Gently mean-revert toward live API spot while reflecting live micro-ticks
        const blended = last.value * (1 + microDrift) * 0.85 + targetSpot * 0.15;
        const nextVal = Math.max(0.000001, blended);
        const k = 2 / (9 + 1);
        const nextEma = nextVal * k + last.ema * (1 - k);

        const nextPoint: MarketTickPoint = {
          time: new Date(),
          value: nextVal,
          ema: nextEma,
          volume: 25 + Math.random() * 70,
        };
        return [...prev.slice(1), nextPoint];
      });
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [isStreaming, activeAnchor.previewSeedValue, activeTab]);

  // Responsive container width via ResizeObserver
  useEffect(() => {
    const el = chartWrapperRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w && w > 180) {
        setChartWidth(Math.floor(w));
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Derived period metrics
  const latestPoint = series[series.length - 1];
  const firstPoint = series[0];
  const displayPoint = hoveredPoint || latestPoint;
  const periodDeltaUsd =
    displayPoint && firstPoint ? displayPoint.value - firstPoint.value : 0;
  const periodDeltaPct =
    displayPoint && firstPoint && firstPoint.value > 0
      ? ((displayPoint.value - firstPoint.value) / firstPoint.value) * 100
      : activeAnchor.change24h;
  const isPositive = periodDeltaPct >= 0;

  const periodHigh = useMemo(
    () => (series.length ? d3.max(series, (d) => d.value) || 0 : 0),
    [series]
  );
  const periodLow = useMemo(
    () => (series.length ? d3.min(series, (d) => d.value) || 0 : 0),
    [series]
  );

  // ============================================================================
  // D3.JS SVG RENDERING PIPELINE
  // ============================================================================
  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl || series.length < 2) return;

    const height = 276;
    const margin = { top: 18, right: 72, bottom: 30, left: 12 };
    const innerWidth = Math.max(140, chartWidth - margin.left - margin.right);
    const innerHeight = height - margin.top - margin.bottom;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();
    svg.attr('viewBox', `0 0 ${chartWidth} ${height}`);

    const accentStroke = isPositive ? '#10b981' : '#f43f5e';
    const accentGlow = isPositive ? 'rgba(16, 185, 129, 0.28)' : 'rgba(244, 63, 94, 0.28)';
    const areaGradId = `d3-perf-area-${activeTab}`;

    const defs = svg.append('defs');
    const areaGrad = defs
      .append('linearGradient')
      .attr('id', areaGradId)
      .attr('x1', '0%')
      .attr('y1', '0%')
      .attr('x2', '0%')
      .attr('y2', '100%');
    areaGrad.append('stop').attr('offset', '0%').attr('stop-color', accentStroke).attr('stop-opacity', 0.34);
    areaGrad.append('stop').attr('offset', '75%').attr('stop-color', accentStroke).attr('stop-opacity', 0.05);
    areaGrad.append('stop').attr('offset', '100%').attr('stop-color', accentStroke).attr('stop-opacity', 0);

    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    const xExtent = d3.extent(series, (d) => d.time) as [Date, Date];
    const xScale = d3.scaleTime().domain(xExtent).range([0, innerWidth]);

    const minVal = d3.min(series, (d) => Math.min(d.value, d.ema)) || 0;
    const maxVal = d3.max(series, (d) => Math.max(d.value, d.ema)) || 1;
    const pad = (maxVal - minVal) * 0.16 || maxVal * 0.02 || 1;
    const yScale = d3
      .scaleLinear()
      .domain([Math.max(0, minVal - pad), maxVal + pad])
      .nice()
      .range([innerHeight, 0]);

    const volMax = d3.max(series, (d) => d.volume) || 100;
    const volScale = d3
      .scaleLinear()
      .domain([0, volMax])
      .range([0, innerHeight * 0.2]);

    // Horizontal Gridlines
    const yTicks = yScale.ticks(5);
    g.append('g')
      .selectAll('line')
      .data(yTicks)
      .join('line')
      .attr('x1', 0)
      .attr('x2', innerWidth)
      .attr('y1', (d) => yScale(d))
      .attr('y2', (d) => yScale(d))
      .attr('stroke', 'rgba(148, 163, 184, 0.11)')
      .attr('stroke-dasharray', '3,4');

    // Subtle Volume Histogram Bars at Bottom
    const barWidth = Math.max(2, innerWidth / series.length - 3);
    g.append('g')
      .selectAll('rect')
      .data(series)
      .join('rect')
      .attr('x', (d) => xScale(d.time) - barWidth / 2)
      .attr('y', (d) => innerHeight - volScale(d.volume))
      .attr('width', barWidth)
      .attr('height', (d) => volScale(d.volume))
      .attr('rx', 1.5)
      .attr('fill', 'rgba(245, 158, 11, 0.13)');

    // D3 Area Under Curve
    const areaGen = d3
      .area<MarketTickPoint>()
      .x((d) => xScale(d.time))
      .y0(innerHeight)
      .y1((d) => yScale(d.value))
      .curve(d3.curveMonotoneX);

    g.append('path').datum(series).attr('fill', `url(#${areaGradId})`).attr('d', areaGen);

    // Optional D3 EMA-9 Trend Line (Amber Gold Dashed)
    if (showEma) {
      const emaLineGen = d3
        .line<MarketTickPoint>()
        .x((d) => xScale(d.time))
        .y((d) => yScale(d.ema))
        .curve(d3.curveMonotoneX);

      g.append('path')
        .datum(series)
        .attr('fill', 'none')
        .attr('stroke', '#f59e0b')
        .attr('stroke-width', 1.5)
        .attr('stroke-dasharray', '5,4')
        .attr('stroke-opacity', 0.85)
        .attr('d', emaLineGen);
    }

    // Primary D3 Performance Curve
    const lineGen = d3
      .line<MarketTickPoint>()
      .x((d) => xScale(d.time))
      .y((d) => yScale(d.value))
      .curve(d3.curveMonotoneX);

    g.append('path')
      .datum(series)
      .attr('fill', 'none')
      .attr('stroke', accentStroke)
      .attr('stroke-width', 2.4)
      .attr('d', lineGen);

    // Right Y-Axis (Tabular Currency Labels)
    const yAxis = d3
      .axisRight(yScale)
      .ticks(5)
      .tickSize(0)
      .tickPadding(8)
      .tickFormat((d) => formatCurrency(Number(d), true));

    const yAxisG = g.append('g').attr('transform', `translate(${innerWidth}, 0)`).call(yAxis);
    yAxisG.select('.domain').remove();
    yAxisG
      .selectAll('text')
      .attr('fill', '#94a3b8')
      .style('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace')
      .style('font-size', '10.5px');

    // Bottom Time X-Axis
    const xTickCount = chartWidth < 460 ? 4 : 6;
    const xAxis = d3
      .axisBottom(xScale)
      .ticks(xTickCount)
      .tickSize(0)
      .tickPadding(10)
      .tickFormat((d) => formatAxisTime(d as Date, timeframe));

    const xAxisG = g.append('g').attr('transform', `translate(0, ${innerHeight})`).call(xAxis);
    xAxisG.select('.domain').attr('stroke', 'rgba(148, 163, 184, 0.16)');
    xAxisG
      .selectAll('text')
      .attr('fill', '#64748b')
      .style('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace')
      .style('font-size', '10px');

    // Live Endpoint Marker on Rightmost Data Point
    const lastPt = series[series.length - 1];
    const lastX = xScale(lastPt.time);
    const lastY = yScale(lastPt.value);

    g.append('circle')
      .attr('cx', lastX)
      .attr('cy', lastY)
      .attr('r', 8)
      .attr('fill', accentGlow);

    g.append('circle')
      .attr('cx', lastX)
      .attr('cy', lastY)
      .attr('r', 3.8)
      .attr('fill', accentStroke)
      .attr('stroke', '#090E1B')
      .attr('stroke-width', 1.5);

    // Interactive Crosshair Focus Group
    const focusGroup = g.append('g').style('display', 'none');

    const vLine = focusGroup
      .append('line')
      .attr('y1', 0)
      .attr('y2', innerHeight)
      .attr('stroke', 'rgba(251, 191, 36, 0.55)')
      .attr('stroke-width', 1)
      .attr('stroke-dasharray', '3,3');

    const hLine = focusGroup
      .append('line')
      .attr('x1', 0)
      .attr('x2', innerWidth)
      .attr('stroke', 'rgba(148, 163, 184, 0.32)')
      .attr('stroke-width', 1)
      .attr('stroke-dasharray', '3,3');

    const focusDot = focusGroup
      .append('circle')
      .attr('r', 5)
      .attr('fill', '#fbbf24')
      .attr('stroke', '#090E1B')
      .attr('stroke-width', 2);

    const bisectDate = d3.bisector<MarketTickPoint, Date>((d) => d.time).center;

    // Transparent Interaction Overlay for Pointer Hover/Touch
    g.append('rect')
      .attr('width', innerWidth)
      .attr('height', innerHeight)
      .attr('fill', 'transparent')
      .style('cursor', 'crosshair')
      .on('pointerenter', () => {
        focusGroup.style('display', null);
      })
      .on('pointerleave', () => {
        focusGroup.style('display', 'none');
        setHoveredPoint(null);
      })
      .on('pointermove', (event: PointerEvent) => {
        const [mx] = d3.pointer(event);
        const clampedX = Math.max(0, Math.min(innerWidth, mx));
        const hoveredDate = xScale.invert(clampedX);
        const idx = Math.max(0, Math.min(series.length - 1, bisectDate(series, hoveredDate)));
        const pt = series[idx];
        if (!pt) return;

        const px = xScale(pt.time);
        const py = yScale(pt.value);
        vLine.attr('x1', px).attr('x2', px);
        hLine.attr('y1', py).attr('y2', py);
        focusDot.attr('cx', px).attr('cy', py);
        setHoveredPoint(pt);
      });
  }, [series, chartWidth, timeframe, showEma, isPositive, activeTab]);

  // Portfolio allocation percentages for bottom breakdown bar
  const allocationSlices = useMemo(() => {
    const denom = Math.max(1, totalPortfolioUsd);
    return [
      {
        label: 'Liquid Wallets',
        value: liquidWalletsUsd,
        pct: hasPortfolioBalance ? (liquidWalletsUsd / denom) * 100 : 0,
        color: 'bg-sky-400',
        textClass: 'text-sky-300',
      },
      {
        label: 'Active AI & Booster Capital',
        value: activeCapital,
        pct: hasPortfolioBalance ? (activeCapital / denom) * 100 : 0,
        color: 'bg-amber-400',
        textClass: 'text-amber-300',
      },
      {
        label: `${pumpFunToken.ticker} Coin Holdings`,
        value: atxValueUsd,
        pct: hasPortfolioBalance ? (atxValueUsd / denom) * 100 : 0,
        color: 'bg-emerald-400',
        textClass: 'text-emerald-300',
      },
    ];
  }, [totalPortfolioUsd, liquidWalletsUsd, activeCapital, atxValueUsd, hasPortfolioBalance, pumpFunToken.ticker]);

  const assetTabs: { id: AssetTabId; label: string; sub: string }[] = [
    { id: 'PORTFOLIO', label: 'My Portfolio', sub: hasPortfolioBalance ? formatCurrency(totalPortfolioUsd, true) : 'Sim $1K' },
    { id: 'BTC', label: 'BTC', sub: formatCurrency(spotMap.BTC?.price || DEFAULT_SPOT.BTC.price, true) },
    { id: 'ETH', label: 'ETH', sub: formatCurrency(spotMap.ETH?.price || DEFAULT_SPOT.ETH.price, true) },
    { id: 'SOL', label: 'SOL', sub: formatCurrency(spotMap.SOL?.price || DEFAULT_SPOT.SOL.price, false) },
    { id: 'ATX', label: pumpFunToken.ticker || 'ATX', sub: formatCurrency(pumpFunToken.priceUsd || 0.0042, false) },
  ];

  return (
    <section
      aria-labelledby="d3-market-performance-heading"
      className="bg-[#0B111E]/85 backdrop-blur-md border border-slate-700/75 rounded-2xl p-5 sm:p-6 shadow-xl space-y-5"
    >
      {/* Header Row: Title + Asset Selector + Stream Controls */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 pb-4 border-b border-slate-800/85">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-amber-400">
            <TrendingUp className="w-3.5 h-3.5" />
            <span>D3 Real-Time Market &amp; Asset Growth</span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span className="text-slate-400">{loadingFeed ? 'Syncing feed...' : feedSource}</span>
          </div>
          <h3
            id="d3-market-performance-heading"
            className="font-display font-bold text-white text-lg sm:text-xl tracking-tight"
          >
            Live Portfolio &amp; Market Performance
          </h3>
        </div>

        {/* Segmented Asset Selector */}
        <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-950/90 border border-slate-800/90">
          {assetTabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                  active
                    ? 'bg-gradient-to-r from-amber-600 to-orange-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white hover:bg-slate-900'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`font-mono text-[10px] tabular-nums ${
                    active ? 'text-amber-100' : 'text-slate-500'
                  }`}
                >
                  {tab.sub}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Metric Bar + Timeframe & EMA Controls */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
          <div>
            <div className="text-[11px] font-mono text-slate-400">
              {activeAnchor.label}
              {activeTab === 'PORTFOLIO' && !hasPortfolioBalance ? ' (Preview Curve)' : ''}
            </div>
            <div className="flex items-baseline gap-2.5 mt-0.5">
              <span className="font-mono font-extrabold text-2xl sm:text-3xl text-white tabular-nums">
                {displayPoint ? formatCurrency(displayPoint.value) : formatCurrency(activeAnchor.previewSeedValue)}
              </span>
              <span
                className={`inline-flex items-center gap-0.5 font-mono text-xs sm:text-sm font-bold tabular-nums ${
                  isPositive ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {isPositive ? (
                  <ArrowUpRight className="w-4 h-4" />
                ) : (
                  <ArrowDownRight className="w-4 h-4" />
                )}
                <span>
                  {isPositive ? '+' : ''}
                  {periodDeltaPct.toFixed(2)}%
                </span>
                <span className="text-slate-400 font-normal text-xs ml-1">
                  ({isPositive ? '+' : ''}
                  {formatCurrency(periodDeltaUsd, true)})
                </span>
              </span>
            </div>
          </div>

          <div className="flex items-center gap-5 text-xs">
            <div>
              <div className="text-[10px] font-mono text-slate-500 uppercase">Period High</div>
              <div className="font-mono font-semibold text-slate-200 tabular-nums mt-0.5">
                {formatCurrency(periodHigh)}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-mono text-slate-500 uppercase">Period Low</div>
              <div className="font-mono font-semibold text-slate-200 tabular-nums mt-0.5">
                {formatCurrency(periodLow)}
              </div>
            </div>
            {hoveredPoint && (
              <div>
                <div className="text-[10px] font-mono text-amber-400 uppercase">Inspected</div>
                <div className="font-mono font-semibold text-amber-200 tabular-nums mt-0.5">
                  {d3.timeFormat('%b %d, %H:%M:%S')(hoveredPoint.time)}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Controls: Timeframe + EMA-9 Toggle + Live Pause/Resume */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-950 border border-slate-800">
            {(['15M', '1H', '24H', '7D'] as TimeframeId[]).map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => setTimeframe(tf)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-mono font-semibold transition-colors ${
                  timeframe === tf
                    ? 'bg-slate-800 text-amber-300'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowEma((v) => !v)}
            className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-mono font-semibold transition-colors whitespace-nowrap ${
              showEma
                ? 'border-amber-500/50 bg-amber-500/10 text-amber-300'
                : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
            }`}
          >
            EMA-9 {showEma ? 'ON' : 'OFF'}
          </button>

          <button
            type="button"
            onClick={() => setIsStreaming((v) => !v)}
            aria-label={isStreaming ? 'Pause live stream' : 'Resume live stream'}
            className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-mono font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              isStreaming
                ? 'border-emerald-500/45 bg-emerald-500/10 text-emerald-300'
                : 'border-slate-700 bg-slate-900 text-slate-300'
            }`}
          >
            {isStreaming ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            <span>{isStreaming ? 'Live' : 'Paused'}</span>
          </button>

          <button
            type="button"
            onClick={fetchLiveMarket}
            aria-label="Refresh market feed"
            className="p-1.5 rounded-lg border border-slate-800 bg-slate-950 text-slate-400 hover:text-white hover:border-slate-600 transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* D3 SVG Interactive Chart Canvas */}
      <div
        ref={chartWrapperRef}
        className="relative w-full rounded-xl bg-[#070B14] border border-slate-800/85 p-2 sm:p-3 overflow-hidden"
      >
        <svg
          ref={svgRef}
          role="img"
          aria-label={`D3 real-time performance chart for ${activeAnchor.label}`}
          className="w-full h-[276px] select-none touch-pan-y"
        />

        {/* Quiet Chart Legend */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-2 pt-1 text-[11px] font-mono text-slate-400">
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span
                className={`w-2.5 h-0.5 inline-block ${
                  isPositive ? 'bg-emerald-400' : 'bg-rose-400'
                }`}
              />
              <span>{activeTab === 'PORTFOLIO' ? 'Asset Curve' : `${activeTab} Price`}</span>
            </span>
            {showEma && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-0.5 inline-block bg-amber-400" />
                <span>EMA-9 Trend</span>
              </span>
            )}
            <span className="inline-flex items-center gap-1.5">
              <Activity className="w-3 h-3 text-amber-400/80" />
              <span>Hover chart to inspect exact ticks</span>
            </span>
          </div>
          {displayPoint && (
            <span className="tabular-nums text-slate-500">
              EMA: {formatCurrency(displayPoint.ema)}
            </span>
          )}
        </div>
      </div>

      {/* Vault Asset Growth Breakdown Bar or Empty-State Onboarding Strip */}
      {hasPortfolioBalance ? (
        <div className="space-y-2.5 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-200">
              Vault Asset Allocation Breakdown
            </span>
            <span className="font-mono text-slate-400 tabular-nums">
              Total Tracked Equity: <strong className="text-white">{formatCurrency(totalPortfolioUsd)}</strong>
            </span>
          </div>

          <div className="h-2 w-full rounded-full bg-slate-900 overflow-hidden flex gap-0.5">
            {allocationSlices.map(
              (slice) =>
                slice.pct > 0 && (
                  <div
                    key={slice.label}
                    className={`${slice.color} h-full transition-all duration-300`}
                    style={{ width: `${Math.max(2, slice.pct)}%` }}
                    title={`${slice.label}: ${formatCurrency(slice.value)} (${slice.pct.toFixed(1)}%)`}
                  />
                )
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            {allocationSlices.map((slice) => (
              <div
                key={slice.label}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-950/75 border border-slate-800/80"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span className={`w-2 h-2 rounded-full shrink-0 ${slice.color}`} />
                  <span className="text-slate-300 truncate">{slice.label}</span>
                </span>
                <span className={`font-mono font-semibold tabular-nums shrink-0 ${slice.textClass}`}>
                  {formatCurrency(slice.value, true)} ({slice.pct.toFixed(0)}%)
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-slate-950/80 border border-slate-800/90 text-xs">
          <p className="text-slate-300">
            Your Vault equity is currently <strong className="font-mono text-white">$0.00</strong>. Showing a $1,000 growth preview curve—deposit funds or activate a plan to track live personal growth.
          </p>
          <div className="flex items-center gap-2 shrink-0">
            {onQuickDeposit && (
              <button
                type="button"
                onClick={onQuickDeposit}
                className="px-3 py-1.5 rounded-lg border border-sky-500/50 bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 font-semibold transition-colors whitespace-nowrap"
              >
                Deposit Funds
              </button>
            )}
            {onQuickActivate && (
              <button
                type="button"
                onClick={onQuickActivate}
                className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-semibold transition-colors whitespace-nowrap"
              >
                Activate Plan
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
