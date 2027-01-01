import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bot,
  Calendar,
  ChevronDown,
  ChevronUp,
  Clock,
  Coins,
  ExternalLink,
  Globe,
  Minus,
  Newspaper,
  RefreshCw,
  Search,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  fetchMarketNews,
  formatRelativeTime,
  getCachedMarketNews,
  MarketCategory,
  MarketImpactLevel,
  MarketNewsFeedResponse,
  MarketSentimentBias,
  sanitizeMarketNewsError,
} from '../lib/marketNewsApi';
import { useTheme } from '../context/ThemeContext';

function formatCountdown(targetIso: string, nowMs: number): string {
  const targetMs = Date.parse(targetIso || '');
  if (!Number.isFinite(targetMs)) return '20:00';
  const remainingSec = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function SentimentIcon({ bias, isWhiteGlass }: { bias: MarketSentimentBias; isWhiteGlass?: boolean }) {
  if (bias === 'BULLISH') {
    return (
      <TrendingUp
        className={`w-3.5 h-3.5 shrink-0 ${isWhiteGlass ? 'text-emerald-600' : 'text-emerald-400'}`}
      />
    );
  }
  if (bias === 'BEARISH') {
    return (
      <TrendingDown
        className={`w-3.5 h-3.5 shrink-0 ${isWhiteGlass ? 'text-rose-600' : 'text-rose-400'}`}
      />
    );
  }
  return (
    <Minus className={`w-3.5 h-3.5 shrink-0 ${isWhiteGlass ? 'text-slate-500' : 'text-slate-400'}`} />
  );
}

function impactTextClass(impact: MarketImpactLevel, isWhiteGlass?: boolean): string {
  if (isWhiteGlass) {
    if (impact === 'HIGH') return 'text-rose-700 border-rose-300 bg-rose-50';
    if (impact === 'MEDIUM') return 'text-amber-800 border-amber-300 bg-amber-50';
    return 'text-slate-700 border-slate-300 bg-slate-100';
  }
  if (impact === 'HIGH') return 'text-rose-400 border-rose-500/40 bg-rose-950/50';
  if (impact === 'MEDIUM') return 'text-amber-300 border-amber-500/40 bg-amber-950/50';
  return 'text-slate-300 border-slate-700 bg-slate-900/70';
}

export const ForexNewsHub: React.FC = () => {
  const { isWhiteGlass } = useTheme();
  const [feed, setFeed] = useState<MarketNewsFeedResponse | null>(() => getCachedMarketNews());
  const [loading, setLoading] = useState<boolean>(() => !getCachedMarketNews());
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const [categoryFilter, setCategoryFilter] = useState<'ALL' | MarketCategory>('ALL');
  const [impactFilter, setImpactFilter] = useState<'ALL' | 'HIGH' | 'MEDIUM'>('ALL');
  const [sentimentTab, setSentimentTab] = useState<'ALL' | 'FOREX' | 'CRYPTO'>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [expandedArticleId, setExpandedArticleId] = useState<string | null>(null);

  const loadFeed = useCallback(async (force = false) => {
    setErrorMsg('');
    if (force) {
      setRefreshing(true);
    } else if (!getCachedMarketNews()) {
      setLoading(true);
    }
    try {
      const data = await fetchMarketNews(force);
      setFeed(data);
    } catch (err: unknown) {
      const cached = getCachedMarketNews();
      if (cached) {
        setFeed(cached);
        setErrorMsg('');
      } else {
        setErrorMsg(sanitizeMarketNewsError(err));
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadFeed(false);
  }, [loadFeed]);

  // Countdown tick + auto-sync when server publishes the next scheduled edition
  useEffect(() => {
    const timer = window.setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (feed?.nextAutoPostAtIso) {
        const nextMs = Date.parse(feed.nextAutoPostAtIso);
        if (Number.isFinite(nextMs) && current >= nextMs + 2500 && !refreshing) {
          void loadFeed(false);
        }
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [feed?.nextAutoPostAtIso, loadFeed, refreshing]);

  const filteredArticles = useMemo(() => {
    const list = feed?.articles ?? [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter((art) => {
      if (categoryFilter !== 'ALL' && art.category !== categoryFilter) return false;
      if (impactFilter !== 'ALL' && art.impact !== impactFilter) return false;
      if (q) {
        const haystack = `${art.title} ${art.summary} ${art.analysis} ${art.symbols.join(' ')} ${art.sourceName}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [feed?.articles, categoryFilter, impactFilter, searchQuery]);

  const filteredSentiment = useMemo(() => {
    const list = feed?.sentimentPairs ?? [];
    if (sentimentTab === 'ALL') return list;
    if (sentimentTab === 'FOREX') {
      return list.filter((p) => p.market === 'FOREX' || p.market === 'COMMODITY');
    }
    return list.filter((p) => p.market === 'CRYPTO');
  }, [feed?.sentimentPairs, sentimentTab]);

  const categoryCounts = useMemo(() => {
    const list = feed?.articles ?? [];
    return {
      ALL: list.length,
      FOREX: list.filter((a) => a.category === 'FOREX').length,
      CRYPTO: list.filter((a) => a.category === 'CRYPTO').length,
      AI_TRADING: list.filter((a) => a.category === 'AI_TRADING').length,
      MACRO: list.filter((a) => a.category === 'MACRO').length,
    };
  }, [feed?.articles]);

  const tickerItems = feed?.tickerHeadlines ?? [];

  return (
    <div className="space-y-6">
      {/* Top Header Bar (3D Neumorphism) */}
      <div
        className={`rounded-3xl p-5 sm:p-6 space-y-4 ${
          isWhiteGlass ? 'wg-neu-card' : 'neu-obsidian-panel'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div
              className={`inline-flex items-center gap-2 text-xs font-mono font-semibold uppercase tracking-wider ${
                isWhiteGlass ? 'text-amber-700' : 'text-amber-400'
              }`}
            >
              <Newspaper className="w-4 h-4" />
              <span>ForexFactory · ForexLive · Investing.com Auto-Publishing Wire</span>
            </div>
            <h1
              className={`font-display font-extrabold text-2xl sm:text-3xl tracking-tight ${
                isWhiteGlass ? 'text-slate-900' : 'text-white'
              }`}
            >
              Forex, Crypto &amp; AI Market News Desk
            </h1>
            <p
              className={`text-xs sm:text-sm max-w-2xl ${
                isWhiteGlass ? 'text-slate-600' : 'text-slate-300'
              }`}
            >
              Live auto-posted Forex pairs, Gold &amp; Crude Oil news from ForexLive, Investing.com &amp; CNBC, real-time ForexFactory economic calendar events, and Crypto/AI trading trends.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div
              className={`px-3.5 py-2 rounded-2xl text-xs font-mono space-y-0.5 tabular-nums ${
                isWhiteGlass ? 'wg-neu-inset text-slate-700' : 'neu-obsidian-inset text-slate-200'
              }`}
            >
              <div
                className={`text-[10px] uppercase ${
                  isWhiteGlass ? 'text-slate-500' : 'text-slate-400'
                }`}
              >
                Next Auto-Post
              </div>
              <div
                className={`flex items-center gap-1.5 font-bold ${
                  isWhiteGlass ? 'text-amber-700' : 'text-amber-300'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>{feed ? formatCountdown(feed.nextAutoPostAtIso, nowMs) : '--:--'}</span>
                <span className={`font-normal ${isWhiteGlass ? 'text-slate-500' : 'text-slate-500'}`}>
                  / {feed?.autoPostIntervalMinutes ?? 20}m
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={refreshing || loading}
              onClick={() => void loadFeed(true)}
              className={`px-5 py-2.5 rounded-full disabled:opacity-60 text-slate-950 text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer ${
                isWhiteGlass ? 'wg-gold-button' : 'neu-gold-button'
              }`}
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
              <span>{refreshing ? 'Auto-Posting...' : 'Auto-Post Fresh Update'}</span>
            </button>
          </div>
        </div>

        {/* Auto-Publish Telemetry Strip */}
        {feed && (
          <div
            className={`pt-3 border-t flex flex-wrap items-center justify-between gap-3 text-xs font-mono ${
              isWhiteGlass
                ? 'border-slate-300/70 text-slate-600'
                : 'border-amber-400/15 text-slate-400'
            }`}
          >
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>
                Last Auto-Post:{' '}
                <strong className={isWhiteGlass ? 'text-slate-900' : 'text-slate-200'}>
                  {formatRelativeTime(feed.lastAutoPostAtIso)}
                </strong>
              </span>
              <span>
                Edition:{' '}
                <strong
                  className={`tabular-nums ${
                    isWhiteGlass ? 'text-amber-700' : 'text-amber-300'
                  }`}
                >
                  #{feed.publishCount}
                </strong>
              </span>
              <span>
                Desk Volatility:{' '}
                <strong className={isWhiteGlass ? 'text-slate-900' : 'text-white'}>
                  {feed.dailyBriefing?.volatilityLevel || 'MODERATE'}
                </strong>
              </span>
            </div>
            <span className="tabular-nums">
              {(feed.articles ?? []).length} Auto-Published Stories · {(feed.sentimentPairs ?? []).length} Sentiment Pairs
            </span>
          </div>
        )}
      </div>

      {/* Breaking News Ticker */}
      {tickerItems.length > 0 && (
        <div
          className={`rounded-2xl border overflow-hidden ${
            isWhiteGlass ? 'wg-glass-bar' : 'glass-obsidian-bar'
          }`}
        >
          <div className="flex items-stretch">
            <div
              className={`px-3.5 py-2 border-r text-[11px] font-mono font-bold uppercase tracking-wider flex items-center gap-1.5 shrink-0 ${
                isWhiteGlass
                  ? 'bg-amber-50 border-slate-300/70 text-amber-800'
                  : 'bg-amber-500/15 border-amber-400/20 text-amber-300'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Breaking</span>
            </div>
            <div className="flex-1 overflow-hidden py-2">
              <div className="animate-ticker-scroll flex items-center">
                {[0, 1].map((dup) => (
                  <div key={dup} className="flex items-center shrink-0">
                    {tickerItems.map((item) => (
                      <div
                        key={`${dup}-${item.id}`}
                        className={`inline-flex items-center gap-2 px-4 border-r text-xs whitespace-nowrap ${
                          isWhiteGlass ? 'border-slate-300/70' : 'border-slate-800'
                        }`}
                      >
                        <SentimentIcon bias={item.sentiment} isWhiteGlass={isWhiteGlass} />
                        <span
                          className={`font-mono font-bold ${
                            isWhiteGlass ? 'text-amber-700' : 'text-amber-300'
                          }`}
                        >
                          {item.symbol}
                        </span>
                        <span className={isWhiteGlass ? 'text-slate-700' : 'text-slate-200'}>
                          {item.headline}
                        </span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Clean User-Friendly Sync Notice (only shown when no cached feed is available) */}
      {errorMsg && !feed && (
        <div
          className={`p-4 rounded-xl border flex flex-wrap items-center justify-between gap-3 text-xs ${
            isWhiteGlass
              ? 'bg-amber-50 border-amber-300 text-amber-900'
              : 'bg-amber-950/35 border-amber-500/35 text-amber-100'
          }`}
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle
              className={`w-4 h-4 shrink-0 mt-0.5 ${
                isWhiteGlass ? 'text-amber-600' : 'text-amber-400'
              }`}
            />
            <div>
              <div className={`font-semibold ${isWhiteGlass ? 'text-amber-950' : 'text-white'}`}>
                Market News Sync Notice
              </div>
              <p className={`mt-0.5 ${isWhiteGlass ? 'text-amber-800' : 'text-amber-100/90'}`}>
                {sanitizeMarketNewsError(errorMsg)}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={refreshing || loading}
            onClick={() => void loadFeed(true)}
            className="px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-60 text-white font-semibold transition-colors"
          >
            {refreshing ? 'Syncing...' : 'Retry Now'}
          </button>
        </div>
      )}

      {/* Initial Loading State */}
      {loading && !feed ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-pulse">
          <div className="lg:col-span-8 space-y-4">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className={`p-5 rounded-2xl border space-y-3 ${
                  isWhiteGlass
                    ? 'wg-neu-tile border-white/90'
                    : 'bg-[#0B111E]/80 border-slate-800'
                }`}
              >
                <div className={`h-4 w-36 rounded ${isWhiteGlass ? 'bg-slate-300/80' : 'bg-slate-800'}`} />
                <div className={`h-5 w-4/5 rounded ${isWhiteGlass ? 'bg-slate-300/80' : 'bg-slate-800'}`} />
                <div className={`h-3.5 w-full rounded ${isWhiteGlass ? 'bg-slate-200/90' : 'bg-slate-800/80'}`} />
                <div className={`h-3.5 w-2/3 rounded ${isWhiteGlass ? 'bg-slate-200/90' : 'bg-slate-800/80'}`} />
              </div>
            ))}
          </div>
          <div className="lg:col-span-4 space-y-4">
            <div
              className={`p-5 rounded-2xl border h-80 ${
                isWhiteGlass ? 'wg-neu-tile border-white/90' : 'bg-[#0B111E]/80 border-slate-800'
              }`}
            />
            <div
              className={`p-5 rounded-2xl border h-60 ${
                isWhiteGlass ? 'wg-neu-tile border-white/90' : 'bg-[#0B111E]/80 border-slate-800'
              }`}
            />
          </div>
        </div>
      ) : feed ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT 8 COLUMNS: Auto-Posted News Stream */}
          <div className="lg:col-span-8 space-y-4">
            {/* Daily Briefing Banner */}
            <div
              className={`rounded-2xl p-5 space-y-3 ${
                isWhiteGlass
                  ? 'wg-glass-panel border border-amber-400/40'
                  : 'bg-[#0B111E]/85 border border-amber-500/30 shadow-xl'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`text-[11px] font-mono font-semibold uppercase tracking-wider ${
                    isWhiteGlass ? 'text-amber-700' : 'text-amber-400'
                  }`}
                >
                  Daily Market Briefing · Crypto, AI Trading &amp; Forex
                </span>
                <span
                  className={`text-[11px] font-mono ${
                    isWhiteGlass ? 'text-slate-500' : 'text-slate-400'
                  }`}
                >
                  {formatRelativeTime(feed.dailyBriefing?.publishedAtIso || feed.lastAutoPostAtIso)}
                </span>
              </div>
              <h2
                className={`font-display font-bold text-lg sm:text-xl leading-snug ${
                  isWhiteGlass ? 'text-slate-900' : 'text-white'
                }`}
              >
                {feed.dailyBriefing?.headline ||
                  'Daily Crypto, AI Trading & Global Forex Market Summary'}
              </h2>
              <p
                className={`text-xs sm:text-sm leading-relaxed ${
                  isWhiteGlass ? 'text-slate-700' : 'text-slate-300'
                }`}
              >
                {feed.dailyBriefing?.summary}
              </p>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
                <div
                  className={`p-3 rounded-xl space-y-1 ${
                    isWhiteGlass
                      ? 'wg-neu-inset'
                      : 'bg-slate-900/80 border border-slate-800'
                  }`}
                >
                  <div
                    className={`inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold ${
                      isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'
                    }`}
                  >
                    <Globe className="w-3.5 h-3.5" />
                    <span>FOREX DESK</span>
                  </div>
                  <p
                    className={`text-xs leading-relaxed ${
                      isWhiteGlass ? 'text-slate-700' : 'text-slate-300'
                    }`}
                  >
                    {feed.dailyBriefing?.forexTrend}
                  </p>
                </div>
                <div
                  className={`p-3 rounded-xl space-y-1 ${
                    isWhiteGlass
                      ? 'wg-neu-inset'
                      : 'bg-slate-900/80 border border-slate-800'
                  }`}
                >
                  <div
                    className={`inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold ${
                      isWhiteGlass ? 'text-amber-700' : 'text-amber-400'
                    }`}
                  >
                    <Coins className="w-3.5 h-3.5" />
                    <span>CRYPTO DESK</span>
                  </div>
                  <p
                    className={`text-xs leading-relaxed ${
                      isWhiteGlass ? 'text-slate-700' : 'text-slate-300'
                    }`}
                  >
                    {feed.dailyBriefing?.cryptoTrend}
                  </p>
                </div>
                <div
                  className={`p-3 rounded-xl space-y-1 ${
                    isWhiteGlass
                      ? 'wg-neu-inset'
                      : 'bg-slate-900/80 border border-slate-800'
                  }`}
                >
                  <div
                    className={`inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold ${
                      isWhiteGlass ? 'text-sky-700' : 'text-sky-400'
                    }`}
                  >
                    <Bot className="w-3.5 h-3.5" />
                    <span>AI TRADING</span>
                  </div>
                  <p
                    className={`text-xs leading-relaxed ${
                      isWhiteGlass ? 'text-slate-700' : 'text-slate-300'
                    }`}
                  >
                    {feed.dailyBriefing?.aiTradingOutlook}
                  </p>
                </div>
              </div>

              {(feed.dailyBriefing?.keyDrivers ?? []).length > 0 && (
                <div
                  className={`pt-2 border-t flex flex-wrap items-center gap-2 text-[11px] ${
                    isWhiteGlass ? 'border-slate-300/70' : 'border-slate-800/80'
                  }`}
                >
                  <span
                    className={`font-mono uppercase ${
                      isWhiteGlass ? 'text-slate-500' : 'text-slate-400'
                    }`}
                  >
                    Key Drivers:
                  </span>
                  {(feed.dailyBriefing?.keyDrivers ?? []).map((driver, idx) => (
                    <span
                      key={idx}
                      className={`px-2.5 py-1 rounded-md border ${
                        isWhiteGlass
                          ? 'bg-white/80 border-slate-300/80 text-slate-800'
                          : 'bg-slate-900 border-slate-700/80 text-slate-200'
                      }`}
                    >
                      {driver}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Filter & Search Bar */}
            <div
              className={`rounded-2xl p-4 space-y-3 ${
                isWhiteGlass
                  ? 'wg-neu-tile'
                  : 'bg-[#0B111E]/85 border border-slate-700/75'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'ALL', label: 'All News' },
                      { id: 'FOREX', label: 'Forex' },
                      { id: 'CRYPTO', label: 'Crypto' },
                      { id: 'AI_TRADING', label: 'AI Trading' },
                      { id: 'MACRO', label: 'Macro' },
                    ] as const
                  ).map((tab) => {
                    const active = categoryFilter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setCategoryFilter(tab.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors border cursor-pointer ${
                          active
                            ? isWhiteGlass
                              ? 'bg-amber-100 border-amber-400 text-amber-900'
                              : 'bg-amber-500/20 border-amber-400/70 text-amber-200'
                            : isWhiteGlass
                            ? 'bg-white/75 border-slate-300/80 text-slate-700 hover:border-amber-400/70 hover:text-slate-900'
                            : 'bg-slate-900/80 border-slate-800 text-slate-300 hover:border-slate-600 hover:text-white'
                        }`}
                      >
                        {tab.label}{' '}
                        <span className="font-mono text-[11px] opacity-75 tabular-nums">
                          ({categoryCounts[tab.id]})
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-1.5">
                  {(['ALL', 'HIGH', 'MEDIUM'] as const).map((imp) => (
                    <button
                      key={imp}
                      type="button"
                      onClick={() => setImpactFilter(imp)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-mono font-semibold border transition-colors cursor-pointer ${
                        impactFilter === imp
                          ? isWhiteGlass
                            ? 'bg-amber-100 border-amber-400 text-amber-900'
                            : 'bg-slate-800 border-amber-400/70 text-amber-300'
                          : isWhiteGlass
                          ? 'bg-white/70 border-slate-300/80 text-slate-600 hover:text-slate-900'
                          : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {imp === 'ALL' ? 'All Impact' : `${imp}`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search pair, ticker, or headline (e.g. EUR/USD, XAU/USD, BTC, Fed, SOL)..."
                  className={`w-full pl-9 pr-3 py-2 rounded-lg text-xs sm:text-sm ${
                    isWhiteGlass
                      ? 'wg-input'
                      : 'border border-slate-700/80 bg-slate-900/90 text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-500'
                  }`}
                />
              </div>
            </div>

            {/* Auto-Posted News Cards */}
            <div className="space-y-3.5">
              {filteredArticles.length === 0 ? (
                <div
                  className={`p-8 rounded-2xl text-center space-y-2 ${
                    isWhiteGlass ? 'wg-neu-tile' : 'bg-[#0B111E]/80 border border-slate-800'
                  }`}
                >
                  <div
                    className={`font-display font-bold text-base ${
                      isWhiteGlass ? 'text-slate-900' : 'text-white'
                    }`}
                  >
                    No matching articles found
                  </div>
                  <p className={`text-xs ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
                    Try clearing your search filter or switch to All News.
                  </p>
                </div>
              ) : (
                filteredArticles.map((art) => {
                  const isExpanded = expandedArticleId === art.id;
                  return (
                    <article
                      key={art.id}
                      className={`rounded-2xl p-5 space-y-3 transition-all ${
                        isWhiteGlass
                          ? 'wg-neu-tile hover:border-amber-400/60'
                          : 'bg-[#0B111E]/85 backdrop-blur-md border border-slate-700/75 hover:border-amber-500/45 shadow-xl'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded border font-semibold ${
                              isWhiteGlass
                                ? 'border-amber-300 bg-amber-50 text-amber-800'
                                : 'border-amber-500/40 bg-amber-950/40 text-amber-300'
                            }`}
                          >
                            {art.category === 'AI_TRADING' ? 'AI TRADING' : art.category}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded border font-semibold ${impactTextClass(
                              art.impact,
                              isWhiteGlass
                            )}`}
                          >
                            {art.impact} IMPACT
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 font-semibold ${
                              art.sentiment === 'BULLISH'
                                ? isWhiteGlass
                                  ? 'text-emerald-700'
                                  : 'text-emerald-400'
                                : art.sentiment === 'BEARISH'
                                ? isWhiteGlass
                                  ? 'text-rose-700'
                                  : 'text-rose-400'
                                : isWhiteGlass
                                ? 'text-slate-600'
                                : 'text-slate-300'
                            }`}
                          >
                            <SentimentIcon bias={art.sentiment} isWhiteGlass={isWhiteGlass} />
                            <span>{art.sentiment}</span>
                          </span>
                        </div>

                        <div
                          className={`flex items-center gap-2 ${
                            isWhiteGlass ? 'text-slate-500' : 'text-slate-400'
                          }`}
                        >
                          {art.autoPosted && (
                            <span className={isWhiteGlass ? 'text-emerald-700 font-semibold' : 'text-emerald-400/90'}>
                              Auto-Posted
                            </span>
                          )}
                          <span>·</span>
                          <span>{formatRelativeTime(art.publishedAtIso)}</span>
                        </div>
                      </div>

                      <h3
                        className={`font-display font-bold text-base sm:text-lg leading-snug ${
                          isWhiteGlass ? 'text-slate-900' : 'text-white'
                        }`}
                      >
                        {art.title}
                      </h3>

                      <p
                        className={`text-xs sm:text-sm leading-relaxed ${
                          isWhiteGlass ? 'text-slate-600' : 'text-slate-300'
                        }`}
                      >
                        {art.summary}
                      </p>

                      {isExpanded && art.analysis && (
                        <div
                          className={`p-4 rounded-xl space-y-1.5 ${
                            isWhiteGlass
                              ? 'wg-neu-inset'
                              : 'bg-slate-900/90 border border-slate-800'
                          }`}
                        >
                          <div
                            className={`text-[11px] font-mono uppercase tracking-wider font-semibold ${
                              isWhiteGlass ? 'text-amber-700' : 'text-amber-400'
                            }`}
                          >
                            Desk Technical &amp; Macro Analysis
                          </div>
                          <p
                            className={`text-xs sm:text-sm leading-relaxed ${
                              isWhiteGlass ? 'text-slate-700' : 'text-slate-200'
                            }`}
                          >
                            {art.analysis}
                          </p>
                        </div>
                      )}

                      <div
                        className={`pt-2 border-t flex flex-wrap items-center justify-between gap-3 ${
                          isWhiteGlass ? 'border-slate-300/70' : 'border-slate-800/80'
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          {art.symbols.map((sym) => (
                            <span
                              key={sym}
                              className={`px-2 py-0.5 rounded border font-mono text-[11px] font-semibold ${
                                isWhiteGlass
                                  ? 'bg-white/85 border-slate-300/80 text-slate-800'
                                  : 'bg-slate-900 border-slate-700/80 text-slate-200'
                              }`}
                            >
                              {sym}
                            </span>
                          ))}
                        </div>

                        <div className="flex items-center gap-3 text-xs">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedArticleId(isExpanded ? null : art.id)
                            }
                            className={`inline-flex items-center gap-1 font-semibold transition-colors cursor-pointer ${
                              isWhiteGlass
                                ? 'text-amber-700 hover:text-amber-900'
                                : 'text-amber-400 hover:text-amber-300'
                            }`}
                          >
                            <span>{isExpanded ? 'Hide Analysis' : 'Full Analysis'}</span>
                            {isExpanded ? (
                              <ChevronUp className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" />
                            )}
                          </button>

                          {art.sourceUrl ? (
                            <a
                              href={art.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={`inline-flex items-center gap-1 transition-colors ${
                                isWhiteGlass
                                  ? 'text-slate-600 hover:text-slate-900'
                                  : 'text-slate-400 hover:text-white'
                              }`}
                            >
                              <span className="truncate max-w-[140px]">{art.sourceName}</span>
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </a>
                          ) : (
                            <span className="text-slate-500 font-mono text-[11px]">
                              {art.sourceName}
                            </span>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </div>

          {/* RIGHT 4 COLUMNS: Myfxbook-Style Market Sentiment + Economic Calendar + Sources */}
          <aside className="lg:col-span-4 space-y-5">
            {/* 1. Myfxbook-Style Community & Market Sentiment Outlook */}
            <div
              className={`rounded-2xl p-5 space-y-4 ${
                isWhiteGlass
                  ? 'wg-neu-card'
                  : 'bg-[#0B111E]/88 backdrop-blur-md border border-slate-700/75 shadow-xl'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2
                    className={`font-display font-bold text-base ${
                      isWhiteGlass ? 'text-slate-900' : 'text-white'
                    }`}
                  >
                    Market Sentiment Outlook
                  </h2>
                  <p className={`text-[11px] ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
                    ForexFactory-style Long vs Short positioning
                  </p>
                </div>
                <div
                  className={`flex items-center gap-1 p-0.5 rounded-lg text-[11px] font-mono ${
                    isWhiteGlass ? 'wg-segment' : 'bg-slate-900 border border-slate-800'
                  }`}
                >
                  {(['ALL', 'FOREX', 'CRYPTO'] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setSentimentTab(tab)}
                      className={`px-2 py-1 rounded transition-colors cursor-pointer ${
                        sentimentTab === tab
                          ? isWhiteGlass
                            ? 'bg-white text-amber-800 font-bold shadow-sm'
                            : 'bg-amber-500/20 text-amber-300 font-bold'
                          : isWhiteGlass
                          ? 'text-slate-600 hover:text-slate-900'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3.5">
                {filteredSentiment.map((pair) => (
                  <div
                    key={pair.symbol}
                    className={`p-3 rounded-xl space-y-2 ${
                      isWhiteGlass ? 'wg-neu-inset' : 'bg-slate-900/80 border border-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`font-mono font-bold text-sm ${
                            isWhiteGlass ? 'text-slate-900' : 'text-white'
                          }`}
                        >
                          {pair.symbol}
                        </span>
                        <span
                          className={`text-[10px] font-mono uppercase ${
                            isWhiteGlass ? 'text-slate-500' : 'text-slate-400'
                          }`}
                        >
                          {pair.market}
                        </span>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-mono font-semibold ${
                          pair.netBias === 'BULLISH'
                            ? isWhiteGlass
                              ? 'text-emerald-700'
                              : 'text-emerald-400'
                            : pair.netBias === 'BEARISH'
                            ? isWhiteGlass
                              ? 'text-rose-700'
                              : 'text-rose-400'
                            : isWhiteGlass
                            ? 'text-slate-600'
                            : 'text-slate-300'
                        }`}
                      >
                        <SentimentIcon bias={pair.netBias} isWhiteGlass={isWhiteGlass} />
                        <span>{pair.netBias}</span>
                      </span>
                    </div>

                    {/* Dual Green/Red Sentiment Bar */}
                    <div
                      className={`h-2.5 w-full rounded-sm overflow-hidden flex ${
                        isWhiteGlass ? 'bg-slate-300/70' : 'bg-slate-800'
                      }`}
                    >
                      <div
                        className="h-full bg-emerald-500 transition-all"
                        style={{ width: `${pair.longPercent}%` }}
                        title={`Long ${pair.longPercent}%`}
                      />
                      <div
                        className="h-full bg-rose-500 transition-all"
                        style={{ width: `${pair.shortPercent}%` }}
                        title={`Short ${pair.shortPercent}%`}
                      />
                    </div>

                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                      <span
                        className={`font-semibold ${
                          isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'
                        }`}
                      >
                        Long {pair.longPercent}%
                      </span>
                      <span className={isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}>
                        Lvl: {pair.keyLevel}
                      </span>
                      <span
                        className={`font-semibold ${
                          isWhiteGlass ? 'text-rose-700' : 'text-rose-400'
                        }`}
                      >
                        Short {pair.shortPercent}%
                      </span>
                    </div>

                    <p
                      className={`text-[11px] leading-relaxed ${
                        isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                      }`}
                    >
                      {pair.momentumNote}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* 2. Economic & Macro Calendar */}
            <div
              className={`rounded-2xl p-5 space-y-4 ${
                isWhiteGlass
                  ? 'wg-neu-card'
                  : 'bg-[#0B111E]/88 backdrop-blur-md border border-slate-700/75 shadow-xl'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Calendar
                    className={`w-4 h-4 ${isWhiteGlass ? 'text-amber-600' : 'text-amber-400'}`}
                  />
                  <h2
                    className={`font-display font-bold text-base ${
                      isWhiteGlass ? 'text-slate-900' : 'text-white'
                    }`}
                  >
                    ForexFactory Economic Calendar
                  </h2>
                </div>
                <span
                  className={`text-[11px] font-mono ${
                    isWhiteGlass ? 'text-slate-500' : 'text-slate-400'
                  }`}
                >
                  UTC Watchlist
                </span>
              </div>

              <div className="space-y-2.5">
                {(feed.economicEvents ?? []).map((ev) => (
                  <div
                    key={ev.id}
                    className={`p-3 rounded-xl space-y-1.5 ${
                      isWhiteGlass ? 'wg-neu-inset' : 'bg-slate-900/80 border border-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-bold ${
                            isWhiteGlass ? 'text-amber-700' : 'text-amber-300'
                          }`}
                        >
                          {ev.currency}
                        </span>
                        <span className={isWhiteGlass ? 'text-slate-500' : 'text-slate-400'}>
                          {ev.timeUtc}
                        </span>
                      </div>
                      <span
                        className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${impactTextClass(
                          ev.impact,
                          isWhiteGlass
                        )}`}
                      >
                        {ev.impact}
                      </span>
                    </div>
                    <div
                      className={`text-xs font-semibold ${
                        isWhiteGlass ? 'text-slate-900' : 'text-white'
                      }`}
                    >
                      {ev.event}
                    </div>
                    <div
                      className={`flex items-center gap-4 text-[11px] font-mono tabular-nums ${
                        isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                      }`}
                    >
                      <span>
                        Fcst:{' '}
                        <strong className={isWhiteGlass ? 'text-slate-900' : 'text-slate-200'}>
                          {ev.forecast}
                        </strong>
                      </span>
                      <span>
                        Prev:{' '}
                        <strong className={isWhiteGlass ? 'text-slate-900' : 'text-slate-200'}>
                          {ev.previous}
                        </strong>
                      </span>
                    </div>
                    {ev.marketNote && (
                      <p
                        className={`text-[11px] leading-snug ${
                          isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                        }`}
                      >
                        {ev.marketNote}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* 3. Verified Live Grounding Sources */}
            {(feed.groundingSources ?? []).length > 0 && (
              <div
                className={`rounded-2xl p-5 space-y-3 ${
                  isWhiteGlass
                    ? 'wg-neu-card'
                    : 'bg-[#0B111E]/88 backdrop-blur-md border border-slate-700/75 shadow-xl'
                }`}
              >
                <h2
                  className={`font-display font-bold text-sm ${
                    isWhiteGlass ? 'text-slate-900' : 'text-white'
                  }`}
                >
                  Verified Market Sources
                </h2>
                <div className="space-y-2">
                  {(feed.groundingSources ?? []).map((src) => (
                    <a
                      key={src.uri}
                      href={src.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`flex items-center justify-between gap-2 p-2.5 rounded-lg border text-xs transition-colors ${
                        isWhiteGlass
                          ? 'bg-white/75 border-slate-300/80 hover:border-amber-500 text-slate-800 hover:text-amber-800'
                          : 'bg-slate-900/75 border-slate-800 hover:border-amber-500/50 text-slate-200 hover:text-amber-200'
                      }`}
                    >
                      <span className="truncate">{src.title}</span>
                      <ExternalLink
                        className={`w-3.5 h-3.5 shrink-0 ${
                          isWhiteGlass ? 'text-amber-600' : 'text-amber-400'
                        }`}
                      />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </aside>
        </div>
      ) : null}
    </div>
  );
};
