import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bot,
  Clock,
  Coins,
  ExternalLink,
  Globe,
  Minus,
  Newspaper,
  RefreshCw,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  fetchMarketNews,
  formatRelativeTime,
  getCachedMarketNews,
  MarketNewsFeedResponse,
  MarketSentimentBias,
  sanitizeMarketNewsError,
} from '../lib/marketNewsApi';
import { useTheme } from '../context/ThemeContext';

interface HomepageMarketNewsModuleProps {
  onOpenForexNews: () => void;
}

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
        className={`w-3.5 h-3.5 shrink-0 ${isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'}`}
        aria-label="Bullish"
      />
    );
  }
  if (bias === 'BEARISH') {
    return (
      <TrendingDown
        className={`w-3.5 h-3.5 shrink-0 ${isWhiteGlass ? 'text-rose-700' : 'text-rose-400'}`}
        aria-label="Bearish"
      />
    );
  }
  return (
    <Minus
      className={`w-3.5 h-3.5 shrink-0 ${isWhiteGlass ? 'text-slate-500' : 'text-slate-400'}`}
      aria-label="Neutral"
    />
  );
}

export const HomepageMarketNewsModule: React.FC<HomepageMarketNewsModuleProps> = ({
  onOpenForexNews,
}) => {
  const { isWhiteGlass } = useTheme();
  const [feed, setFeed] = useState<MarketNewsFeedResponse | null>(() => getCachedMarketNews());
  const [loading, setLoading] = useState<boolean>(() => !getCachedMarketNews());
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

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

  // Countdown tick & automatic refresh when server auto-post window elapses
  useEffect(() => {
    const interval = window.setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (feed?.nextAutoPostAtIso) {
        const nextMs = Date.parse(feed.nextAutoPostAtIso);
        if (Number.isFinite(nextMs) && current >= nextMs + 2500 && !refreshing) {
          void loadFeed(false);
        }
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [feed?.nextAutoPostAtIso, loadFeed, refreshing]);

  const tickerItems = feed?.tickerHeadlines ?? [];
  const featuredSentiment = (feed?.sentimentPairs ?? []).slice(0, 4);
  const latestHeadlines = (feed?.articles ?? []).slice(0, 3);

  return (
    <section
      aria-label="Daily Crypto, AI Trading & Forex Market Trends"
      className="space-y-4"
    >
      {/* 1. Live Scrolling Breaking News Ticker */}
      <div
        className={`rounded-2xl border overflow-hidden ${
          isWhiteGlass ? 'wg-glass-bar border-slate-200/90' : 'glass-obsidian-bar'
        }`}
      >
        <div className="flex items-stretch">
          <button
            type="button"
            onClick={onOpenForexNews}
            className="px-4 py-2.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:brightness-105 text-slate-950 text-[11px] font-mono font-extrabold uppercase tracking-wider flex items-center gap-2 shrink-0 transition-all cursor-pointer"
          >
            <Newspaper className="w-3.5 h-3.5" />
            <span>Market Wire</span>
          </button>

          <div className="flex-1 overflow-hidden flex items-center min-w-0 py-2">
            {loading && !feed ? (
              <div
                className={`px-4 text-xs font-mono ${
                  isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                }`}
              >
                Synthesizing live Forex, Crypto &amp; AI Trading market trends...
              </div>
            ) : errorMsg && !feed ? (
              <div
                className={`px-4 text-xs flex items-center gap-2 truncate ${
                  isWhiteGlass ? 'text-amber-800' : 'text-amber-200'
                }`}
              >
                <AlertTriangle
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isWhiteGlass ? 'text-amber-600' : 'text-amber-400'
                  }`}
                />
                <span className="truncate">{sanitizeMarketNewsError(errorMsg)}</span>
              </div>
            ) : tickerItems.length > 0 ? (
              <div className="animate-ticker-scroll flex items-center">
                {[0, 1].map((dupIdx) => (
                  <div key={dupIdx} className="flex items-center shrink-0">
                    {tickerItems.map((item) => (
                      <button
                        key={`${dupIdx}-${item.id}`}
                        type="button"
                        onClick={onOpenForexNews}
                        className={`inline-flex items-center gap-2 px-4 border-r text-xs transition-colors whitespace-nowrap cursor-pointer ${
                          isWhiteGlass
                            ? 'border-slate-300/80 hover:text-amber-700'
                            : 'border-slate-800 hover:text-amber-300'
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
                        <span className={isWhiteGlass ? 'text-slate-800' : 'text-slate-200'}>
                          {item.headline}
                        </span>
                        <span
                          className={`text-[10px] font-mono font-semibold uppercase ${
                            item.impact === 'HIGH'
                              ? isWhiteGlass
                                ? 'text-rose-700'
                                : 'text-rose-400'
                              : item.impact === 'MEDIUM'
                              ? isWhiteGlass
                                ? 'text-amber-700'
                                : 'text-amber-400'
                              : isWhiteGlass
                              ? 'text-slate-500'
                              : 'text-slate-400'
                          }`}
                        >
                          [{item.market === 'AI_TRADING' ? 'AI' : item.market}]
                        </span>
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            ) : (
              <div
                className={`px-4 text-xs font-mono ${
                  isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                }`}
              >
                Connecting to real-time market news wire...
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenForexNews}
            className={`hidden sm:inline-flex items-center gap-1.5 px-3.5 text-[11px] font-mono font-semibold border-l transition-colors shrink-0 cursor-pointer ${
              isWhiteGlass
                ? 'text-amber-800 hover:text-slate-950 border-slate-300/80 bg-white/70 hover:bg-white'
                : 'text-amber-300 hover:text-white border-slate-800 bg-slate-900/60 hover:bg-slate-800/80'
            }`}
          >
            <span>Forex News</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 2. Daily Crypto, AI Trading & Forex Market Trends Briefing Module */}
      <div
        className={`rounded-3xl p-5 sm:p-6 space-y-5 ${
          isWhiteGlass ? 'wg-neu-card' : 'neu-obsidian-panel'
        }`}
      >
        <div
          className={`flex flex-wrap items-start justify-between gap-4 pb-4 border-b ${
            isWhiteGlass ? 'border-slate-200/90' : 'border-amber-400/15'
          }`}
        >
          <div className="space-y-1.5 min-w-0">
            <div
              className={`flex flex-wrap items-center gap-2 text-[11px] font-mono font-semibold uppercase tracking-wider ${
                isWhiteGlass ? 'text-amber-700' : 'text-amber-400'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Daily Market Intelligence · Auto-Posted Every 20m</span>
              {feed && (
                <>
                  <span aria-hidden="true">·</span>
                  <span
                    className={`normal-case font-normal ${
                      isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                    }`}
                  >
                    Updated {formatRelativeTime(feed.lastAutoPostAtIso)}
                  </span>
                </>
              )}
            </div>
            <h2
              className={`font-display font-bold text-xl sm:text-2xl tracking-tight leading-snug ${
                isWhiteGlass ? 'text-slate-900' : 'text-white'
              }`}
            >
              {feed?.dailyBriefing?.headline ||
                'Daily Crypto, AI Trading & Global Forex Market Summary'}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {feed && (
              <div
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-mono tabular-nums ${
                  isWhiteGlass
                    ? 'wg-neu-inset text-slate-800'
                    : 'neu-obsidian-inset text-amber-100/90'
                }`}
              >
                <Clock
                  className={`w-3.5 h-3.5 ${isWhiteGlass ? 'text-amber-700' : 'text-amber-400'}`}
                />
                <span>Next auto-post: {formatCountdown(feed.nextAutoPostAtIso, nowMs)}</span>
              </div>
            )}
            <button
              type="button"
              disabled={refreshing || loading}
              onClick={() => void loadFeed(true)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold disabled:opacity-60 cursor-pointer ${
                isWhiteGlass
                  ? 'wg-neu-button text-slate-800 hover:text-amber-800'
                  : 'neu-obsidian-button text-slate-200 hover:text-amber-200'
              }`}
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isWhiteGlass ? 'text-amber-700' : 'text-amber-400'} ${
                  refreshing ? 'animate-spin' : ''
                }`}
              />
              <span>{refreshing ? 'Updating...' : 'Refresh'}</span>
            </button>
            <button
              type="button"
              onClick={onOpenForexNews}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full neu-gold-button text-slate-950 text-xs font-extrabold cursor-pointer"
            >
              <span>Full Forex News Desk</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Loading Skeleton */}
        {loading && !feed && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 animate-pulse">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className={`p-4 rounded-xl border space-y-2.5 ${
                  isWhiteGlass
                    ? 'bg-slate-200/70 border-slate-300/60'
                    : 'bg-slate-900/75 border-slate-800'
                }`}
              >
                <div
                  className={`h-3.5 w-28 rounded ${isWhiteGlass ? 'bg-slate-300' : 'bg-slate-800'}`}
                />
                <div
                  className={`h-3 w-full rounded ${isWhiteGlass ? 'bg-slate-300/80' : 'bg-slate-800/80'}`}
                />
                <div
                  className={`h-3 w-4/5 rounded ${isWhiteGlass ? 'bg-slate-300/80' : 'bg-slate-800/80'}`}
                />
              </div>
            ))}
          </div>
        )}

        {/* Clean Sync Notice when no cached news is available */}
        {errorMsg && !feed && !loading && (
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
                  isWhiteGlass ? 'text-amber-700' : 'text-amber-400'
                }`}
              />
              <div className="space-y-0.5">
                <div className={`font-semibold ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>
                  Market News Sync Notice
                </div>
                <p className={isWhiteGlass ? 'text-amber-900/90' : 'text-amber-100/90'}>
                  {sanitizeMarketNewsError(errorMsg)}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={refreshing || loading}
              onClick={() => void loadFeed(true)}
              className="px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-60 text-white font-semibold transition-colors cursor-pointer"
            >
              {refreshing ? 'Syncing...' : 'Retry Now'}
            </button>
          </div>
        )}

        {/* Live Data View */}
        {feed && (
          <div className="space-y-5">
            <p
              className={`text-xs sm:text-sm leading-relaxed ${
                isWhiteGlass ? 'text-slate-700' : 'text-slate-200'
              }`}
            >
              {feed.dailyBriefing?.summary}
            </p>

            {/* 3-Column Daily Trends Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div
                className={`p-4 rounded-2xl space-y-2 ${
                  isWhiteGlass ? 'wg-neu-inset' : 'neu-obsidian-inset'
                }`}
              >
                <div
                  className={`flex items-center justify-between text-xs font-mono font-semibold ${
                    isWhiteGlass ? 'text-amber-800' : 'text-amber-400'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Coins className="w-4 h-4" />
                    CRYPTO MARKET TREND
                  </span>
                  <span className={`text-[10px] ${isWhiteGlass ? 'text-slate-500' : 'text-slate-400'}`}>
                    24H DESK
                  </span>
                </div>
                <p
                  className={`text-xs leading-relaxed ${
                    isWhiteGlass ? 'text-slate-700' : 'text-slate-200'
                  }`}
                >
                  {feed.dailyBriefing?.cryptoTrend}
                </p>
              </div>

              <div
                className={`p-4 rounded-2xl space-y-2 ${
                  isWhiteGlass ? 'wg-neu-inset' : 'neu-obsidian-inset'
                }`}
              >
                <div
                  className={`flex items-center justify-between text-xs font-mono font-semibold ${
                    isWhiteGlass ? 'text-sky-800' : 'text-amber-300'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Bot className="w-4 h-4" />
                    AI TRADING OUTLOOK
                  </span>
                  <span className={`text-[10px] ${isWhiteGlass ? 'text-slate-500' : 'text-slate-400'}`}>
                    VOL: {feed.dailyBriefing?.volatilityLevel || 'MODERATE'}
                  </span>
                </div>
                <p
                  className={`text-xs leading-relaxed ${
                    isWhiteGlass ? 'text-slate-700' : 'text-slate-200'
                  }`}
                >
                  {feed.dailyBriefing?.aiTradingOutlook}
                </p>
              </div>

              <div
                className={`p-4 rounded-2xl space-y-2 ${
                  isWhiteGlass ? 'wg-neu-inset' : 'neu-obsidian-inset'
                }`}
              >
                <div
                  className={`flex items-center justify-between text-xs font-mono font-semibold ${
                    isWhiteGlass ? 'text-emerald-800' : 'text-emerald-400'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Globe className="w-4 h-4" />
                    FOREX &amp; MACRO TREND
                  </span>
                  <span className={`text-[10px] ${isWhiteGlass ? 'text-slate-500' : 'text-slate-400'}`}>
                    FX PAIRS
                  </span>
                </div>
                <p
                  className={`text-xs leading-relaxed ${
                    isWhiteGlass ? 'text-slate-700' : 'text-slate-200'
                  }`}
                >
                  {feed.dailyBriefing?.forexTrend}
                </p>
              </div>
            </div>

            {/* Compact Myfxbook-Style Market Sentiment Strip */}
            {featuredSentiment.length > 0 && (
              <div className="space-y-2.5 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-[11px] font-mono uppercase tracking-wider font-semibold ${
                      isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                    }`}
                  >
                    Live Community &amp; Desk Sentiment Outlook (Long vs Short)
                  </span>
                  <button
                    type="button"
                    onClick={onOpenForexNews}
                    className={`text-[11px] font-mono font-semibold cursor-pointer ${
                      isWhiteGlass
                        ? 'text-amber-700 hover:text-amber-900'
                        : 'text-amber-400 hover:text-amber-300'
                    }`}
                  >
                    View all {(feed.sentimentPairs ?? []).length} pairs →
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {featuredSentiment.map((pair) => (
                    <button
                      key={pair.symbol}
                      type="button"
                      onClick={onOpenForexNews}
                      className={`p-3.5 rounded-xl text-left space-y-2 transition-all cursor-pointer ${
                        isWhiteGlass
                          ? 'wg-neu-tile hover:border-amber-500/50'
                          : 'bg-slate-900/80 border border-slate-800 hover:border-amber-500/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`font-mono font-bold text-sm ${
                            isWhiteGlass ? 'text-slate-900' : 'text-white'
                          }`}
                        >
                          {pair.symbol}
                        </span>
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

                      <div
                        className={`h-2 w-full rounded-sm overflow-hidden flex ${
                          isWhiteGlass ? 'bg-slate-200' : 'bg-slate-800'
                        }`}
                      >
                        <div
                          className="h-full bg-emerald-500"
                          style={{ width: `${pair.longPercent}%` }}
                        />
                        <div
                          className="h-full bg-rose-500"
                          style={{ width: `${pair.shortPercent}%` }}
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
                        <span
                          className={`font-semibold ${
                            isWhiteGlass ? 'text-rose-700' : 'text-rose-400'
                          }`}
                        >
                          Short {pair.shortPercent}%
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Latest 3 Auto-Posted Headlines Preview */}
            {latestHeadlines.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
                {latestHeadlines.map((art) => (
                  <button
                    key={art.id}
                    type="button"
                    onClick={onOpenForexNews}
                    className={`p-3.5 rounded-xl text-left space-y-1.5 transition-all flex flex-col justify-between cursor-pointer ${
                      isWhiteGlass
                        ? 'wg-neu-tile hover:border-amber-500/50'
                        : 'bg-[#070B14]/85 border border-slate-800/90 hover:border-amber-500/45'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                        <span
                          className={`font-semibold ${
                            isWhiteGlass ? 'text-amber-700' : 'text-amber-400'
                          }`}
                        >
                          {art.category === 'AI_TRADING' ? 'AI TRADING' : art.category}
                        </span>
                        <span className={isWhiteGlass ? 'text-slate-500' : 'text-slate-400'}>
                          {formatRelativeTime(art.publishedAtIso)}
                        </span>
                      </div>
                      <div
                        className={`font-display font-semibold text-sm line-clamp-2 leading-snug ${
                          isWhiteGlass ? 'text-slate-900' : 'text-white'
                        }`}
                      >
                        {art.title}
                      </div>
                      <p
                        className={`text-[11px] line-clamp-2 leading-relaxed ${
                          isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                        }`}
                      >
                        {art.summary}
                      </p>
                    </div>
                    <div className="pt-2 flex items-center justify-between text-[11px] font-mono">
                      <span
                        className={`inline-flex items-center gap-1 ${
                          isWhiteGlass ? 'text-slate-700' : 'text-slate-300'
                        }`}
                      >
                        <SentimentIcon bias={art.sentiment} isWhiteGlass={isWhiteGlass} />
                        <span>{art.symbols.slice(0, 2).join(' · ') || 'GLOBAL'}</span>
                      </span>
                      <span className={isWhiteGlass ? 'text-amber-700 font-semibold' : 'text-amber-400'}>
                        Read →
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {/* Verified Grounding Sources Footer */}
            {(feed.groundingSources ?? []).length > 0 && (
              <div
                className={`pt-3 border-t flex flex-wrap items-center justify-between gap-2 text-[11px] ${
                  isWhiteGlass ? 'border-slate-200/90' : 'border-slate-800/80'
                }`}
              >
                <div
                  className={`flex flex-wrap items-center gap-x-3 gap-y-1 ${
                    isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                  }`}
                >
                  <span
                    className={`font-mono uppercase tracking-wider ${
                      isWhiteGlass ? 'text-slate-500' : 'text-slate-500'
                    }`}
                  >
                    Sources:
                  </span>
                  {(feed.groundingSources ?? []).slice(0, 4).map((src) => (
                    <a
                      key={src.uri}
                      href={src.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`inline-flex items-center gap-1 transition-colors ${
                        isWhiteGlass
                          ? 'text-slate-700 hover:text-amber-700'
                          : 'text-slate-300 hover:text-amber-300'
                      }`}
                    >
                      <span className="truncate max-w-[180px]">{src.title}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                  ))}
                </div>
                <span className="font-mono text-slate-500 tabular-nums">
                  Auto-Posts Published: #{feed.publishCount}
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
