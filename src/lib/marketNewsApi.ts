import { fetchClientFallbackMarketNews } from './clientMarketNewsFallback';

export type MarketCategory = 'FOREX' | 'CRYPTO' | 'AI_TRADING' | 'MACRO';
export type MarketSentimentBias = 'BULLISH' | 'BEARISH' | 'NEUTRAL';
export type MarketImpactLevel = 'HIGH' | 'MEDIUM' | 'LOW';

export interface MarketTickerItem {
  id: string;
  market: 'FOREX' | 'CRYPTO' | 'AI_TRADING';
  symbol: string;
  headline: string;
  sentiment: MarketSentimentBias;
  impact: MarketImpactLevel;
}

export interface MarketNewsArticle {
  id: string;
  title: string;
  summary: string;
  analysis: string;
  category: MarketCategory;
  symbols: string[];
  impact: MarketImpactLevel;
  sentiment: MarketSentimentBias;
  publishedAtIso: string;
  sourceName: string;
  sourceUrl: string;
  autoPosted: boolean;
}

export interface MarketSentimentPair {
  symbol: string;
  market: 'FOREX' | 'CRYPTO' | 'COMMODITY';
  longPercent: number;
  shortPercent: number;
  netBias: MarketSentimentBias;
  keyLevel: string;
  momentumNote: string;
}

export interface EconomicCalendarEvent {
  id: string;
  timeUtc: string;
  currency: string;
  event: string;
  impact: MarketImpactLevel;
  forecast: string;
  previous: string;
  marketNote: string;
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface MarketDailyBriefing {
  headline: string;
  summary: string;
  cryptoTrend: string;
  aiTradingOutlook: string;
  forexTrend: string;
  volatilityLevel: 'LOW' | 'MODERATE' | 'ELEVATED' | 'HIGH';
  keyDrivers: string[];
  publishedAtIso: string;
}

export interface MarketNewsFeedResponse {
  dailyBriefing: MarketDailyBriefing;
  tickerHeadlines: MarketTickerItem[];
  articles: MarketNewsArticle[];
  sentimentPairs: MarketSentimentPair[];
  economicEvents: EconomicCalendarEvent[];
  groundingSources: GroundingSource[];
  lastAutoPostAtIso: string;
  nextAutoPostAtIso: string;
  autoPostIntervalMinutes: number;
  publishCount: number;
}

const MARKET_NEWS_STORAGE_KEY = 'atx_market_news_cache_v2';
export const FRIENDLY_MARKET_NEWS_NOTICE =
  'Live market feed is syncing. Showing latest market snapshot.';

let clientCache: MarketNewsFeedResponse | null = null;
let clientInFlight: Promise<MarketNewsFeedResponse> | null = null;

function readStoredMarketNews(): MarketNewsFeedResponse | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(MARKET_NEWS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    return normalizeMarketNewsFeed(parsed);
  } catch {
    return null;
  }
}

function writeStoredMarketNews(feed: MarketNewsFeedResponse): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MARKET_NEWS_STORAGE_KEY, JSON.stringify(feed));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function sanitizeMarketNewsError(raw: unknown): string {
  const text = (
    raw instanceof Error ? raw.message : typeof raw === 'string' ? raw : ''
  ).trim();
  if (!text) return FRIENDLY_MARKET_NEWS_NOTICE;

  const isRawJson =
    text.startsWith('{') ||
    text.startsWith('[') ||
    text.includes('{"error"') ||
    text.includes('"status":') ||
    text.includes('"code":');
  const isTransientOrTechnical =
    /503|429|502|504|500|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|overloaded|Failed to fetch|NetworkError|AbortError|request failed|temporarily unavailable|upstream/i.test(
      text
    );

  if (isRawJson || isTransientOrTechnical) {
    return FRIENDLY_MARKET_NEWS_NOTICE;
  }
  return text.slice(0, 160);
}

export function getCachedMarketNews(): MarketNewsFeedResponse | null {
  if (!clientCache) {
    clientCache = readStoredMarketNews();
  }
  return clientCache;
}

function normalizeMarketNewsFeed(raw: unknown): MarketNewsFeedResponse {
  if (!raw || typeof raw !== 'object') {
    throw new Error(FRIENDLY_MARKET_NEWS_NOTICE);
  }
  const data = raw as Partial<MarketNewsFeedResponse> & { error?: string };
  if (!data.dailyBriefing || typeof data.dailyBriefing !== 'object') {
    throw new Error(sanitizeMarketNewsError(data.error));
  }
  const nowIso = new Date().toISOString();
  const briefing = data.dailyBriefing;
  return {
    dailyBriefing: {
      headline:
        typeof briefing.headline === 'string' && briefing.headline.trim()
          ? briefing.headline
          : 'Daily Crypto, AI Trading & Global Forex Market Summary',
      summary: typeof briefing.summary === 'string' ? briefing.summary : '',
      cryptoTrend: typeof briefing.cryptoTrend === 'string' ? briefing.cryptoTrend : '',
      aiTradingOutlook:
        typeof briefing.aiTradingOutlook === 'string' ? briefing.aiTradingOutlook : '',
      forexTrend: typeof briefing.forexTrend === 'string' ? briefing.forexTrend : '',
      volatilityLevel: briefing.volatilityLevel || 'MODERATE',
      keyDrivers: Array.isArray(briefing.keyDrivers) ? briefing.keyDrivers : [],
      publishedAtIso:
        typeof briefing.publishedAtIso === 'string' ? briefing.publishedAtIso : nowIso,
    },
    tickerHeadlines: Array.isArray(data.tickerHeadlines) ? data.tickerHeadlines : [],
    articles: Array.isArray(data.articles)
      ? data.articles.map((art) => ({
          ...art,
          sourceUrl:
            typeof art?.sourceUrl === 'string' && /^https?:\/\//i.test(art.sourceUrl.trim())
              ? art.sourceUrl.trim()
              : '',
        }))
      : [],
    sentimentPairs: Array.isArray(data.sentimentPairs) ? data.sentimentPairs : [],
    economicEvents: Array.isArray(data.economicEvents) ? data.economicEvents : [],
    groundingSources: Array.isArray(data.groundingSources)
      ? data.groundingSources.filter(
          (src) => typeof src?.uri === 'string' && /^https?:\/\//i.test(src.uri.trim())
        )
      : [],
    lastAutoPostAtIso:
      typeof data.lastAutoPostAtIso === 'string' ? data.lastAutoPostAtIso : nowIso,
    nextAutoPostAtIso:
      typeof data.nextAutoPostAtIso === 'string' ? data.nextAutoPostAtIso : nowIso,
    autoPostIntervalMinutes:
      typeof data.autoPostIntervalMinutes === 'number' ? data.autoPostIntervalMinutes : 20,
    publishCount: typeof data.publishCount === 'number' ? data.publishCount : 1,
  };
}

export async function fetchMarketNews(forceRefresh = false): Promise<MarketNewsFeedResponse> {
  const cachedFallback = getCachedMarketNews();

  if (!forceRefresh && cachedFallback) {
    const nextMs = Date.parse(cachedFallback.nextAutoPostAtIso || '');
    if (Number.isFinite(nextMs) && Date.now() < nextMs) {
      return cachedFallback;
    }
  }

  if (clientInFlight && !forceRefresh) {
    return clientInFlight;
  }

  const req = (async () => {
    try {
      let res = await fetch(forceRefresh ? '/api/market-news/refresh' : '/api/market-news', {
        method: forceRefresh ? 'POST' : 'GET',
        headers: { Accept: 'application/json' },
      });
      if (forceRefresh && (res.status === 404 || res.status === 405)) {
        res = await fetch(`/api/market-news?refresh=${Date.now()}`, {
          method: 'GET',
          headers: { Accept: 'application/json' },
        });
      }
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error(FRIENDLY_MARKET_NEWS_NOTICE);
      }
      const payload = (await res.json().catch(() => null)) as
        | (MarketNewsFeedResponse & { error?: string })
        | null;
      if (!res.ok) {
        throw new Error(sanitizeMarketNewsError(payload?.error));
      }
      const normalized = normalizeMarketNewsFeed(payload);
      clientCache = normalized;
      writeStoredMarketNews(normalized);
      return normalized;
    } catch {
      // Automatic browser-side fallback when /api/market-news returns 404, 5xx, or non-JSON
      try {
        const directFallback = await fetchClientFallbackMarketNews();
        const normalizedFallback = normalizeMarketNewsFeed(directFallback);
        clientCache = normalizedFallback;
        writeStoredMarketNews(normalizedFallback);
        return normalizedFallback;
      } catch (fallbackErr) {
        const latestCached = getCachedMarketNews();
        if (latestCached) {
          return latestCached;
        }
        throw new Error(sanitizeMarketNewsError(fallbackErr));
      }
    }
  })();

  clientInFlight = req.finally(() => {
    clientInFlight = null;
  });

  return clientInFlight;
}

export function formatRelativeTime(isoString: string): string {
  const ts = Date.parse(isoString);
  if (!Number.isFinite(ts)) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
