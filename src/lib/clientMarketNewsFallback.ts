import type {
  EconomicCalendarEvent,
  GroundingSource,
  MarketCategory,
  MarketImpactLevel,
  MarketNewsArticle,
  MarketNewsFeedResponse,
  MarketSentimentBias,
  MarketSentimentPair,
  MarketTickerItem,
} from './marketNewsApi';

const AUTO_POST_INTERVAL_MS = 20 * 60 * 1000;
const RSS2JSON_ENDPOINT = 'https://api.rss2json.com/v1/api.json?rss_url=';
const ALLORIGINS_GET_ENDPOINT = 'https://api.allorigins.win/get?url=';

interface Rss2JsonItem {
  title?: string;
  pubDate?: string;
  link?: string;
  guid?: string;
  description?: string;
  content?: string;
}

interface Rss2JsonResponse {
  status?: string;
  items?: Rss2JsonItem[];
}

interface AllOriginsResponse {
  contents?: string;
}

interface ForexFactoryRawEvent {
  title?: string;
  country?: string;
  date?: string;
  impact?: string;
  forecast?: string;
  previous?: string;
}

interface BinanceTickerRow {
  symbol: string;
  lastPrice: string;
  priceChangePercent: string;
}

interface ExchangeRateResponse {
  rates?: Record<string, number>;
}

interface FeedSourceConfig {
  url: string;
  sourceName: string;
  baseOrigin: string;
  defaultCategory: MarketCategory;
  limit: number;
}

const CLIENT_FEED_SOURCES: FeedSourceConfig[] = [
  {
    url: 'https://www.forexlive.com/feed/news',
    sourceName: 'ForexLive',
    baseOrigin: 'https://www.forexlive.com',
    defaultCategory: 'FOREX',
    limit: 6,
  },
  {
    url: 'https://www.investing.com/rss/news_1.rss',
    sourceName: 'Investing.com FX',
    baseOrigin: 'https://www.investing.com',
    defaultCategory: 'FOREX',
    limit: 4,
  },
  {
    url: 'https://www.investing.com/rss/news_11.rss',
    sourceName: 'Investing.com Gold & Oil',
    baseOrigin: 'https://www.investing.com',
    defaultCategory: 'FOREX',
    limit: 3,
  },
  {
    url: 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=10000664',
    sourceName: 'CNBC Finance',
    baseOrigin: 'https://www.cnbc.com',
    defaultCategory: 'MACRO',
    limit: 3,
  },
  {
    url: 'https://cointelegraph.com/rss',
    sourceName: 'Cointelegraph',
    baseOrigin: 'https://cointelegraph.com',
    defaultCategory: 'CRYPTO',
    limit: 5,
  },
];

const ECONOMIC_INDICATORS_RSS_URL = 'https://www.investing.com/rss/news_95.rss';
const FOREXFACTORY_CALENDAR_JSON_URL = 'https://nfs.faireconomy.media/ff_calendar_thisweek.json';

function decodeHtmlEntities(input: string): string {
  return String(input || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function stripHtmlTags(input: string): string {
  return decodeHtmlEntities(input)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizeSafeHttpUrl(rawLink: string, baseOrigin: string): string {
  const trimmed = String(rawLink || '').trim();
  if (!trimmed) return '';
  try {
    const resolved = new URL(trimmed, baseOrigin);
    if (resolved.protocol === 'https:' || resolved.protocol === 'http:') {
      return resolved.toString();
    }
    return '';
  } catch {
    return '';
  }
}

function parsePublishedTimestamp(raw: string, fallbackMs: number): number {
  const cleaned = String(raw || '').trim();
  if (!cleaned) return fallbackMs;
  const direct = Date.parse(cleaned);
  if (Number.isFinite(direct)) return direct;
  if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}(:\d{2})?$/.test(cleaned)) {
    const isoParsed = Date.parse(`${cleaned.replace(' ', 'T')}Z`);
    if (Number.isFinite(isoParsed)) return isoParsed;
  }
  return fallbackMs;
}

function detectSentiment(text: string): MarketSentimentBias {
  const lower = text.toLowerCase();
  const bullWords = [
    'rise', 'rises', 'rising', 'higher', 'gain', 'gains', 'rally', 'rallies', 'surge',
    'surges', 'bullish', 'rebound', 'climb', 'climbs', 'upward', 'advance', 'record high',
    'breakout', 'boost', 'stronger', 'recovery', 'inflow', 'inflows', 'outperform', 'solid',
    'jump', 'jumps', 'tops', 'beats',
  ];
  const bearWords = [
    'fall', 'falls', 'falling', 'lower', 'drop', 'drops', 'slump', 'plunge', 'bearish',
    'decline', 'declines', 'retreat', 'selloff', 'sell-off', 'weaker', 'weakens', 'slide',
    'tumble', 'sink', 'outflow', 'outflows', 'pressure', 'loss', 'losses', 'downside',
    'misses', 'cut', 'cuts', 'fear', 'fears',
  ];
  let score = 0;
  for (const w of bullWords) if (lower.includes(w)) score += 1;
  for (const w of bearWords) if (lower.includes(w)) score -= 1;
  if (score >= 1) return 'BULLISH';
  if (score <= -1) return 'BEARISH';
  return 'NEUTRAL';
}

function detectImpact(text: string): MarketImpactLevel {
  const lower = text.toLowerCase();
  if (
    /\b(fed|fomc|cpi|inflation|nfp|payroll|jobless|ecb|boe|boj|rate hike|rate cut|central bank|gdp|trump|tariff|sec|etf|bitcoin|gold|xau|oil|wti|recession|powell)\b/i.test(
      lower
    )
  ) {
    return 'HIGH';
  }
  if (/\b(pmi|retail|yield|treasury|dollar|euro|yen|pound|solana|ethereum|ai|quant|crude|silver)\b/i.test(lower)) {
    return 'MEDIUM';
  }
  return 'LOW';
}

function detectCategory(text: string, defaultCategory: MarketCategory): MarketCategory {
  const lower = text.toLowerCase();
  if (/\b(ai trading|algorithmic|quant|artificial intelligence|machine learning|neural|bot)\b/i.test(lower)) {
    return 'AI_TRADING';
  }
  if (/\b(bitcoin|btc|ethereum|eth|solana|sol|crypto|blockchain|stablecoin|usdt|defi|token|binance|coinbase|xrp)\b/i.test(lower)) {
    return 'CRYPTO';
  }
  if (/\b(eur\/usd|gbp\/usd|usd\/jpy|aud\/usd|usd\/cad|forex|fx|dollar|euro|yen|sterling|pound|gold|xau|crude|wti|brent)\b/i.test(lower)) {
    return 'FOREX';
  }
  if (/\b(fed|fomc|ecb|boj|boe|gdp|cpi|inflation|jobless|payroll|bonds|yields|stocks|shares|wall street|treasury)\b/i.test(lower)) {
    return defaultCategory === 'FOREX' ? 'MACRO' : defaultCategory;
  }
  return defaultCategory;
}

function detectSymbols(text: string, category: MarketCategory): string[] {
  const lower = text.toLowerCase();
  const found: string[] = [];
  const rules: Array<[RegExp, string]> = [
    [/\b(eur\/usd|euro|ecb|eurozone|germany)\b/i, 'EUR/USD'],
    [/\b(gbp\/usd|pound|sterling|uk|britain|boe)\b/i, 'GBP/USD'],
    [/\b(usd\/jpy|yen|japan|boj|nikkei)\b/i, 'USD/JPY'],
    [/\b(aud\/usd|aussie|australia|rba)\b/i, 'AUD/USD'],
    [/\b(usd\/cad|loonie|canada|boc)\b/i, 'USD/CAD'],
    [/\b(gold|xau|bullion)\b/i, 'XAU/USD'],
    [/\b(oil|crude|wti|brent|opec)\b/i, 'WTI'],
    [/\b(dollar|dxy|fed|fomc|u\.s\.|us treasury|cpi|jobless|payroll)\b/i, 'DXY'],
    [/\b(bitcoin|btc)\b/i, 'BTC/USDT'],
    [/\b(ethereum|eth)\b/i, 'ETH/USDT'],
    [/\b(solana|sol)\b/i, 'SOL/USDT'],
    [/\b(ai|artificial intelligence|quant|algorithmic)\b/i, 'AI-QUANT'],
  ];
  for (const [re, sym] of rules) {
    if (re.test(lower) && !found.includes(sym)) {
      found.push(sym);
      if (found.length >= 3) break;
    }
  }
  if (found.length === 0) {
    if (category === 'CRYPTO') return ['BTC/USDT', 'ETH/USDT'];
    if (category === 'AI_TRADING') return ['AI-QUANT', 'BTC/USDT'];
    return ['EUR/USD', 'DXY'];
  }
  return found;
}

function inferCurrency(text: string): string {
  const t = text.toLowerCase();
  if (/\b(eur|ecb|euro|germany|eurozone|france)\b/.test(t)) return 'EUR';
  if (/\b(gbp|boe|uk|britain|sterling|pound)\b/.test(t)) return 'GBP';
  if (/\b(jpy|boj|japan|yen)\b/.test(t)) return 'JPY';
  if (/\b(aud|rba|australia|aussie)\b/.test(t)) return 'AUD';
  if (/\b(cad|boc|canada|loonie)\b/.test(t)) return 'CAD';
  if (/\b(chf|snb|swiss)\b/.test(t)) return 'CHF';
  if (/\b(cny|china|pboc|yuan)\b/.test(t)) return 'CNY';
  if (/\b(gold|xau|oil|wti|crude)\b/.test(t)) return 'XAU';
  return 'USD';
}

function clampPct(n: number): number {
  return Math.min(82, Math.max(18, Math.round(n)));
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 6500): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

function extractXmlTag(block: string, tag: string): string {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const m = block.match(re);
  return m ? decodeHtmlEntities(m[1]).trim() : '';
}

function buildArticleFromItem(
  item: { title: string; summary: string; link: string; pubDate: string },
  cfg: FeedSourceConfig,
  nowMs: number,
  idx: number
): MarketNewsArticle | null {
  const title = stripHtmlTags(item.title).slice(0, 180);
  if (!title) return null;
  const sourceUrl = sanitizeSafeHttpUrl(item.link, cfg.baseOrigin);
  const parsedMs = parsePublishedTimestamp(item.pubDate, nowMs - (idx + 1) * 4 * 60 * 1000);
  const publishedAtIso = new Date(parsedMs).toISOString();
  const descPlain = stripHtmlTags(item.summary);
  const summary = (
    descPlain || `${title} — Live session coverage published via ${cfg.sourceName}.`
  ).slice(0, 440);
  const combined = `${title} ${summary}`;
  const category = detectCategory(combined, cfg.defaultCategory);
  const sentiment = detectSentiment(combined);
  const impact = detectImpact(combined);
  const symbols = detectSymbols(combined, category);
  const slug = cfg.sourceName.toLowerCase().replace(/[^a-z0-9]+/g, '');

  return {
    id: `cb_${slug}_${nowMs}_${idx}`,
    title,
    summary,
    analysis:
      category === 'CRYPTO' || category === 'AI_TRADING'
        ? `Crypto & AI quant watch on ${symbols.join(', ')}: Orderflow bias reads ${sentiment.toLowerCase()} following live ${cfg.sourceName} headlines. Track perp funding rates and spot depth for confirmation.`
        : `Desk takeaway for ${symbols.join(', ')}: ${cfg.sourceName} live coverage indicates ${sentiment.toLowerCase()} directional sensitivity with ${impact.toLowerCase()} session impact. Watch London/New York pivots and macro calendar prints.`,
    category,
    symbols,
    impact,
    sentiment,
    publishedAtIso,
    sourceName: cfg.sourceName,
    sourceUrl,
    autoPosted: true,
  };
}

async function fetchRssViaRss2Json(cfg: FeedSourceConfig, nowMs: number): Promise<MarketNewsArticle[]> {
  const data = await fetchJsonWithTimeout<Rss2JsonResponse>(
    `${RSS2JSON_ENDPOINT}${encodeURIComponent(cfg.url)}`,
    6500
  );
  if (data.status !== 'ok' || !Array.isArray(data.items) || data.items.length === 0) {
    throw new Error(`rss2json returned empty feed for ${cfg.sourceName}`);
  }
  const out: MarketNewsArticle[] = [];
  for (let i = 0; i < Math.min(data.items.length, cfg.limit); i++) {
    const row = data.items[i];
    const art = buildArticleFromItem(
      {
        title: row.title || '',
        summary: row.description || row.content || '',
        link: row.link || row.guid || '',
        pubDate: row.pubDate || '',
      },
      cfg,
      nowMs,
      i
    );
    if (art) out.push(art);
  }
  return out;
}

async function fetchRssViaAllOrigins(cfg: FeedSourceConfig, nowMs: number): Promise<MarketNewsArticle[]> {
  const wrapper = await fetchJsonWithTimeout<AllOriginsResponse>(
    `${ALLORIGINS_GET_ENDPOINT}${encodeURIComponent(cfg.url)}`,
    5000
  );
  const xml = String(wrapper?.contents || '');
  const items = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || [];
  if (items.length === 0) {
    throw new Error(`allorigins returned empty RSS for ${cfg.sourceName}`);
  }
  const out: MarketNewsArticle[] = [];
  for (let i = 0; i < Math.min(items.length, cfg.limit); i++) {
    const block = items[i];
    const art = buildArticleFromItem(
      {
        title: extractXmlTag(block, 'title'),
        summary: extractXmlTag(block, 'description'),
        link: extractXmlTag(block, 'link') || extractXmlTag(block, 'guid'),
        pubDate: extractXmlTag(block, 'pubDate'),
      },
      cfg,
      nowMs,
      i
    );
    if (art) out.push(art);
  }
  return out;
}

async function fetchFeedWithBrowserFallback(cfg: FeedSourceConfig, nowMs: number): Promise<MarketNewsArticle[]> {
  try {
    return await fetchRssViaRss2Json(cfg, nowMs);
  } catch {
    return await fetchRssViaAllOrigins(cfg, nowMs);
  }
}

function normalizeImpact(raw: string | undefined): MarketImpactLevel {
  const lower = String(raw || '').toLowerCase();
  if (lower.includes('high') || lower.includes('red')) return 'HIGH';
  if (lower.includes('med') || lower.includes('orange')) return 'MEDIUM';
  return 'LOW';
}

function formatCalendarTimeUtc(tsMs: number): string {
  if (!Number.isFinite(tsMs)) return 'Scheduled UTC';
  const d = new Date(tsMs);
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const hhmm = d.toISOString().slice(11, 16);
  const todayIso = new Date().toISOString().slice(0, 10);
  const evIso = d.toISOString().slice(0, 10);
  return evIso === todayIso ? `${hhmm} UTC` : `${dayNames[d.getUTCDay()]} ${hhmm} UTC`;
}

function parseForexFactoryJsonEvents(items: ForexFactoryRawEvent[], nowMs: number): EconomicCalendarEvent[] {
  if (!Array.isArray(items) || items.length === 0) return [];
  const parsed = items
    .filter((item) => item && item.title && String(item.impact || '').toLowerCase() !== 'holiday')
    .map((item, idx) => {
      const tsMs = Date.parse(String(item.date || '').trim());
      const impact = normalizeImpact(item.impact);
      const currency = String(item.country || 'USD').trim().toUpperCase().slice(0, 6) || 'USD';
      const title = stripHtmlTags(String(item.title || '')).slice(0, 140);
      const forecast = String(item.forecast || '').trim().slice(0, 28) || '—';
      const previous = String(item.previous || '').trim().slice(0, 28) || '—';
      const deltaHours = Number.isFinite(tsMs) ? (tsMs - nowMs) / (60 * 60 * 1000) : 999;

      return {
        deltaHours,
        ev: {
          id: `cb_ff_ev_${nowMs}_${idx}`,
          timeUtc: formatCalendarTimeUtc(tsMs),
          currency,
          event: title,
          impact,
          forecast,
          previous,
          marketNote:
            forecast !== '—'
              ? `ForexFactory ${impact.toLowerCase()}-impact ${currency} print watching ${forecast} forecast (Prev: ${previous}).`
              : `ForexFactory ${impact.toLowerCase()}-impact ${currency} macro event (Prev: ${previous}).`,
        } satisfies EconomicCalendarEvent,
      };
    });

  const impactScore = (imp: MarketImpactLevel) => (imp === 'HIGH' ? 0 : imp === 'MEDIUM' ? 1 : 2);
  const windowBonus = (h: number) => (h >= -14 && h <= 96 ? 0 : h > 96 ? 1 : 2);

  parsed.sort((a, b) => {
    const wa = windowBonus(a.deltaHours);
    const wb = windowBonus(b.deltaHours);
    if (wa !== wb) return wa - wb;
    const ia = impactScore(a.ev.impact);
    const ib = impactScore(b.ev.impact);
    if (ia !== ib) return ia - ib;
    return Math.abs(a.deltaHours) - Math.abs(b.deltaHours);
  });

  return parsed.slice(0, 10).map((r) => r.ev);
}

async function fetchBrowserEconomicCalendar(
  nowMs: number,
  fallbackArticles: MarketNewsArticle[]
): Promise<EconomicCalendarEvent[]> {
  const [ffAllOriginsRes, invEconRssRes] = await Promise.allSettled([
    fetchJsonWithTimeout<AllOriginsResponse>(
      `${ALLORIGINS_GET_ENDPOINT}${encodeURIComponent(FOREXFACTORY_CALENDAR_JSON_URL)}`,
      4500
    ),
    fetchJsonWithTimeout<Rss2JsonResponse>(
      `${RSS2JSON_ENDPOINT}${encodeURIComponent(ECONOMIC_INDICATORS_RSS_URL)}`,
      6000
    ),
  ]);

  if (ffAllOriginsRes.status === 'fulfilled' && ffAllOriginsRes.value?.contents) {
    try {
      const parsed = JSON.parse(ffAllOriginsRes.value.contents) as ForexFactoryRawEvent[];
      const events = parseForexFactoryJsonEvents(parsed, nowMs);
      if (events.length > 0) return events;
    } catch {
      // Fall through to Investing.com Economic Indicators RSS
    }
  }

  if (
    invEconRssRes.status === 'fulfilled' &&
    invEconRssRes.value?.status === 'ok' &&
    Array.isArray(invEconRssRes.value.items) &&
    invEconRssRes.value.items.length > 0
  ) {
    return invEconRssRes.value.items.slice(0, 8).map((item, idx) => {
      const title = stripHtmlTags(item.title || '').slice(0, 125);
      const summary = stripHtmlTags(item.description || item.content || '');
      const combined = `${title} ${summary}`;
      const tsMs = parsePublishedTimestamp(item.pubDate || '', nowMs - (idx + 1) * 6 * 60 * 1000);
      const sentiment = detectSentiment(combined);
      const impact = detectImpact(combined);
      const currency = inferCurrency(combined);
      return {
        id: `cb_econ_${nowMs}_${idx}`,
        timeUtc: formatCalendarTimeUtc(tsMs),
        currency,
        event: title,
        impact,
        forecast: sentiment,
        previous: 'Macro Wire',
        marketNote: (summary || `Live ${currency} economic indicator release tracked via Investing.com.`).slice(0, 180),
      };
    });
  }

  return fallbackArticles.slice(0, 6).map((art, idx) => {
    const tsMs = Date.parse(art.publishedAtIso);
    const timeUtc = Number.isFinite(tsMs) ? `${new Date(tsMs).toISOString().slice(11, 16)} UTC` : 'Live UTC';
    return {
      id: `cb_macro_ev_${nowMs}_${idx}`,
      timeUtc,
      currency: inferCurrency(`${art.title} ${art.symbols.join(' ')}`),
      event: art.title.slice(0, 110),
      impact: art.impact,
      forecast: art.sentiment,
      previous: art.sourceName,
      marketNote: `Live ${art.sourceName} macro trigger impacting ${art.symbols.join(', ')}.`,
    };
  });
}

export async function fetchClientFallbackMarketNews(): Promise<MarketNewsFeedResponse> {
  const now = new Date();
  const nowMs = now.getTime();
  const nowIso = now.toISOString();

  const [feedResults, binanceRes, fxRatesRes] = await Promise.all([
    Promise.allSettled(CLIENT_FEED_SOURCES.map((cfg) => fetchFeedWithBrowserFallback(cfg, nowMs))),
    fetchJsonWithTimeout<BinanceTickerRow[]>(
      'https://api.binance.com/api/v3/ticker/24hr?symbols=%5B%22BTCUSDT%22,%22ETHUSDT%22,%22SOLUSDT%22%5D',
      5500
    ).catch(() => null),
    fetchJsonWithTimeout<ExchangeRateResponse>('https://open.er-api.com/v6/latest/USD', 5500).catch(
      () => null
    ),
  ]);

  const fxCombined: MarketNewsArticle[] = [];
  const cryptoCombined: MarketNewsArticle[] = [];
  const activeSources = new Set<string>();

  feedResults.forEach((result, idx) => {
    if (result.status !== 'fulfilled' || result.value.length === 0) return;
    const cfg = CLIENT_FEED_SOURCES[idx];
    activeSources.add(cfg.sourceName);
    if (cfg.defaultCategory === 'CRYPTO') {
      cryptoCombined.push(...result.value);
    } else {
      fxCombined.push(...result.value);
    }
  });

  const articles: MarketNewsArticle[] = [];
  const seenTitles = new Set<string>();
  const maxLen = Math.max(fxCombined.length, cryptoCombined.length);
  for (let i = 0; i < maxLen; i++) {
    for (const candidate of [fxCombined[i], cryptoCombined[i]]) {
      if (!candidate) continue;
      const key = candidate.title.toLowerCase();
      if (!seenTitles.has(key)) {
        seenTitles.add(key);
        articles.push(candidate);
      }
    }
  }

  if (articles.length === 0) {
    throw new Error('Direct browser RSS fallback feeds are temporarily unreachable.');
  }

  const economicEvents = await fetchBrowserEconomicCalendar(nowMs, fxCombined.length > 0 ? fxCombined : articles);

  const binanceMap = new Map<string, { price: number; pct: number }>();
  if (Array.isArray(binanceRes)) {
    for (const row of binanceRes) {
      binanceMap.set(row.symbol, {
        price: Number(row.lastPrice) || 0,
        pct: Number(row.priceChangePercent) || 0,
      });
    }
  }

  const rates = fxRatesRes?.rates || {};
  const eurUsd = rates.EUR ? (1 / rates.EUR).toFixed(4) : '1.0845';
  const gbpUsd = rates.GBP ? (1 / rates.GBP).toFixed(4) : '1.2715';
  const usdJpy = rates.JPY ? rates.JPY.toFixed(2) : '152.40';
  const audUsd = rates.AUD ? (1 / rates.AUD).toFixed(4) : '0.6540';

  const btc = binanceMap.get('BTCUSDT') || { price: 96400, pct: 1.4 };
  const eth = binanceMap.get('ETHUSDT') || { price: 3650, pct: 0.9 };
  const sol = binanceMap.get('SOLUSDT') || { price: 235, pct: 2.1 };

  const fxBullCount = fxCombined.filter((a) => a.sentiment === 'BULLISH').length;
  const fxBearCount = fxCombined.filter((a) => a.sentiment === 'BEARISH').length;
  const fxTilt = Math.max(-12, Math.min(12, (fxBullCount - fxBearCount) * 2));

  const buildPair = (
    symbol: string,
    market: 'FOREX' | 'CRYPTO' | 'COMMODITY',
    longRaw: number,
    keyLevel: string,
    momentumNote: string
  ): MarketSentimentPair => {
    const longPercent = clampPct(longRaw);
    const shortPercent = 100 - longPercent;
    const netBias: MarketSentimentBias =
      longPercent >= 54 ? 'BULLISH' : longPercent <= 46 ? 'BEARISH' : 'NEUTRAL';
    return { symbol, market, longPercent, shortPercent, netBias, keyLevel, momentumNote };
  };

  const sentimentPairs: MarketSentimentPair[] = [
    buildPair('EUR/USD', 'FOREX', 54 + fxTilt, eurUsd, 'ECB/Fed rate-spread positioning across ForexLive & Investing.com wire'),
    buildPair('GBP/USD', 'FOREX', 52 + fxTilt, gbpUsd, 'UK macro & BoE rate expectations guiding London FX orderflow'),
    buildPair('USD/JPY', 'FOREX', 47 - fxTilt, usdJpy, 'US Treasury yield momentum vs BoJ intervention watch'),
    buildPair('XAU/USD', 'COMMODITY', 63, 'Spot Gold', 'Safe-haven bullion bids tracking real-yield & CPI catalysts'),
    buildPair('AUD/USD', 'FOREX', 51 + fxTilt, audUsd, 'Asia-Pacific risk tone & commodities flow driving AUD bias'),
    buildPair(
      'BTC/USDT',
      'CRYPTO',
      55 + btc.pct * 3.5,
      `$${btc.price.toLocaleString('en-US', { maximumFractionDigits: 0 })}`,
      `24h spot move ${btc.pct >= 0 ? '+' : ''}${btc.pct.toFixed(2)}% on live orderbooks`
    ),
    buildPair(
      'ETH/USDT',
      'CRYPTO',
      53 + eth.pct * 3.2,
      `$${eth.price.toLocaleString('en-US', { maximumFractionDigits: 0 })}`,
      `24h spot move ${eth.pct >= 0 ? '+' : ''}${eth.pct.toFixed(2)}% with institutional L2 flow`
    ),
    buildPair(
      'SOL/USDT',
      'CRYPTO',
      56 + sol.pct * 3.0,
      `$${sol.price.toLocaleString('en-US', { maximumFractionDigits: 2 })}`,
      `24h spot move ${sol.pct >= 0 ? '+' : ''}${sol.pct.toFixed(2)}% across Solana DEX liquidity`
    ),
  ];

  const tickerHeadlines: MarketTickerItem[] = articles.slice(0, 8).map((art, idx) => ({
    id: `cb_tk_${nowMs}_${idx}`,
    market: art.category === 'CRYPTO' ? 'CRYPTO' : art.category === 'AI_TRADING' ? 'AI_TRADING' : 'FOREX',
    symbol: art.symbols[0] || (art.category === 'CRYPTO' ? 'BTC/USDT' : 'EUR/USD'),
    headline: art.title,
    sentiment: art.sentiment,
    impact: art.impact,
  }));

  const leadFx = fxCombined[0] || articles[0];
  const leadCrypto = cryptoCombined[0];
  const highImpactCount =
    articles.filter((a) => a.impact === 'HIGH').length +
    economicEvents.filter((e) => e.impact === 'HIGH').length;

  const groundingSources: GroundingSource[] = [
    { title: 'ForexFactory Economic Calendar', uri: 'https://www.forexfactory.com/calendar' },
    ...(activeSources.has('ForexLive') ? [{ title: 'ForexLive Breaking FX Wire', uri: 'https://www.forexlive.com' }] : []),
    ...(activeSources.has('Investing.com FX') || activeSources.has('Investing.com Gold & Oil')
      ? [{ title: 'Investing.com Forex & Gold News', uri: 'https://www.investing.com/news/forex-news' }]
      : []),
    ...(activeSources.has('CNBC Finance') ? [{ title: 'CNBC Global Finance & Macro', uri: 'https://www.cnbc.com/finance/' }] : []),
    ...(activeSources.has('Cointelegraph') ? [{ title: 'Cointelegraph Live Crypto Wire', uri: 'https://cointelegraph.com' }] : []),
  ];

  return {
    dailyBriefing: {
      headline: leadFx?.title || 'Live ForexLive, Gold, Crypto & Economic Calendar Wire',
      summary:
        leadFx?.summary ||
        'Live multi-asset news desk synchronized via direct browser feeds from ForexLive, Investing.com FX & Gold, CNBC Finance, and Cointelegraph.',
      forexTrend: `EUR/USD trading near ${eurUsd}, GBP/USD near ${gbpUsd}, and USD/JPY around ${usdJpy} alongside ${economicEvents.length} live macro calendar events.`,
      cryptoTrend: `BTC/USDT at $${btc.price.toLocaleString('en-US', { maximumFractionDigits: 0 })} (${btc.pct >= 0 ? '+' : ''}${btc.pct.toFixed(2)}%), ETH/USDT at $${eth.price.toLocaleString('en-US', { maximumFractionDigits: 0 })}, and SOL/USDT at $${sol.price.toLocaleString('en-US', { maximumFractionDigits: 2 })}.`,
      aiTradingOutlook: leadCrypto
        ? `Algorithmic liquidity desks monitoring "${leadCrypto.title.slice(0, 95)}" alongside live macroeconomic calendar releases.`
        : 'Quantitative execution desks tracking cross-session volatility across major FX, Gold, Oil, and perpetual crypto pairs.',
      volatilityLevel: highImpactCount >= 6 ? 'HIGH' : highImpactCount >= 3 ? 'ELEVATED' : 'MODERATE',
      keyDrivers: [
        ...new Set([
          ...articles.slice(0, 3).flatMap((a) => a.symbols.slice(0, 1)),
          ...economicEvents.slice(0, 2).map((e) => `${e.currency} ${e.event.slice(0, 26)}`),
        ]),
      ].slice(0, 4),
      publishedAtIso: nowIso,
    },
    tickerHeadlines,
    articles: articles.slice(0, 16),
    sentimentPairs,
    economicEvents,
    groundingSources,
    lastAutoPostAtIso: nowIso,
    nextAutoPostAtIso: new Date(nowMs + AUTO_POST_INTERVAL_MS).toISOString(),
    autoPostIntervalMinutes: 20,
    publishCount: Math.max(1, Math.floor(nowMs / AUTO_POST_INTERVAL_MS) % 999),
  };
}
