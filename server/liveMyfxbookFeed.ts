export type LiveMarketCategory = 'FOREX' | 'CRYPTO' | 'AI_TRADING' | 'MACRO';
export type LiveMarketSentimentBias = 'BULLISH' | 'BEARISH' | 'NEUTRAL';
export type LiveMarketImpactLevel = 'HIGH' | 'MEDIUM' | 'LOW';

export interface LiveMarketTickerItem {
  id: string;
  market: 'FOREX' | 'CRYPTO' | 'AI_TRADING';
  symbol: string;
  headline: string;
  sentiment: LiveMarketSentimentBias;
  impact: LiveMarketImpactLevel;
}

export interface LiveMarketNewsArticle {
  id: string;
  title: string;
  summary: string;
  analysis: string;
  category: LiveMarketCategory;
  symbols: string[];
  impact: LiveMarketImpactLevel;
  sentiment: LiveMarketSentimentBias;
  publishedAtIso: string;
  sourceName: string;
  sourceUrl: string;
  autoPosted: boolean;
}

export interface LiveMarketSentimentPair {
  symbol: string;
  market: 'FOREX' | 'CRYPTO' | 'COMMODITY';
  longPercent: number;
  shortPercent: number;
  netBias: LiveMarketSentimentBias;
  keyLevel: string;
  momentumNote: string;
}

export interface LiveEconomicCalendarEvent {
  id: string;
  timeUtc: string;
  currency: string;
  event: string;
  impact: LiveMarketImpactLevel;
  forecast: string;
  previous: string;
  marketNote: string;
}

export interface LiveGroundingSource {
  title: string;
  uri: string;
}

export interface LiveMarketDailyBriefing {
  headline: string;
  summary: string;
  cryptoTrend: string;
  aiTradingOutlook: string;
  forexTrend: string;
  volatilityLevel: 'LOW' | 'MODERATE' | 'ELEVATED' | 'HIGH';
  keyDrivers: string[];
  publishedAtIso: string;
}

export interface LiveMarketNewsFeedPayload {
  dailyBriefing: LiveMarketDailyBriefing;
  tickerHeadlines: LiveMarketTickerItem[];
  articles: LiveMarketNewsArticle[];
  sentimentPairs: LiveMarketSentimentPair[];
  economicEvents: LiveEconomicCalendarEvent[];
  groundingSources: LiveGroundingSource[];
}

const REQUEST_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  Accept: 'application/rss+xml, application/xml, text/xml, application/json, */*',
  'Accept-Language': 'en-US,en;q=0.9',
};

function decodeXmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function stripHtmlTags(input: string): string {
  return decodeXmlEntities(input)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTag(block: string, tag: string): string {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const m = block.match(re);
  return m ? decodeXmlEntities(m[1]).trim() : '';
}

function parsePublishedTimestamp(raw: string, fallbackMs: number): number {
  const cleaned = raw.trim();
  if (!cleaned) return fallbackMs;
  const direct = Date.parse(cleaned);
  if (Number.isFinite(direct)) return direct;
  // Investing.com format: "2026-12-10 13:40:17"
  if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}(:\d{2})?$/.test(cleaned)) {
    const isoParsed = Date.parse(`${cleaned.replace(' ', 'T')}Z`);
    if (Number.isFinite(isoParsed)) return isoParsed;
  }
  return fallbackMs;
}

function detectSentiment(text: string): LiveMarketSentimentBias {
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

function detectImpact(text: string): LiveMarketImpactLevel {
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

function detectCategory(text: string, defaultCategory: LiveMarketCategory): LiveMarketCategory {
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

function detectSymbols(text: string, category: LiveMarketCategory): string[] {
  const lower = text.toLowerCase();
  const found: string[] = [];
  const rules: [RegExp, string][] = [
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

function parseRssItems(xml: string): string[] {
  return xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || [];
}

function normalizeUrl(rawLink: string, baseOrigin: string): string {
  const trimmed = rawLink.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) return trimmed;
  if (trimmed.startsWith('/')) return `${baseOrigin}${trimmed}`;
  return `${baseOrigin}/${trimmed}`;
}

async function fetchTextSafe(url: string, timeoutMs = 6500): Promise<string> {
  const res = await fetch(url, {
    headers: REQUEST_HEADERS,
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.text();
}

async function fetchJsonSafe<T>(url: string, timeoutMs = 6000): Promise<T> {
  const res = await fetch(url, {
    headers: { Accept: 'application/json', 'User-Agent': REQUEST_HEADERS['User-Agent'] },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return (await res.json()) as T;
}

function parseGenericRssXml(
  xml: string,
  sourceName: string,
  baseOrigin: string,
  defaultCategory: LiveMarketCategory,
  nowMs: number,
  limit = 6
): LiveMarketNewsArticle[] {
  const items = parseRssItems(xml);
  const articles: LiveMarketNewsArticle[] = [];
  const slug = sourceName.toLowerCase().replace(/[^a-z0-9]+/g, '');

  for (let i = 0; i < Math.min(items.length, limit); i++) {
    const block = items[i];
    const title = stripHtmlTags(extractTag(block, 'title')).slice(0, 180);
    if (!title) continue;

    const rawLink = extractTag(block, 'link') || extractTag(block, 'guid');
    const sourceUrl = normalizeUrl(rawLink, baseOrigin);
    const pubRaw = extractTag(block, 'pubDate');
    const parsedMs = parsePublishedTimestamp(pubRaw, nowMs - (i + 1) * 4 * 60 * 1000);
    const publishedAtIso = new Date(parsedMs).toISOString();

    const descPlain = stripHtmlTags(extractTag(block, 'description'));
    const summary = (
      descPlain ||
      `${title} — Live session coverage published via ${sourceName}.`
    ).slice(0, 440);
    const combined = `${title} ${summary}`;
    const category = detectCategory(combined, defaultCategory);
    const sentiment = detectSentiment(combined);
    const impact = detectImpact(combined);
    const symbols = detectSymbols(combined, category);

    const analysis =
      category === 'CRYPTO' || category === 'AI_TRADING'
        ? `Crypto & AI quant watch on ${symbols.join(', ')}: Orderflow bias reads ${sentiment.toLowerCase()} following live ${sourceName} headlines. Track perp funding rates and spot depth for breakout confirmation.`
        : `Desk takeaway for ${symbols.join(', ')}: ${sourceName} live coverage signals ${sentiment.toLowerCase()} directional sensitivity with ${impact.toLowerCase()} session impact. Watch London/New York liquidity sweeps and ForexFactory scheduled macro prints.`;

    articles.push({
      id: `${slug}_${nowMs}_${i}`,
      title,
      summary,
      analysis,
      category,
      symbols,
      impact,
      sentiment,
      publishedAtIso,
      sourceName,
      sourceUrl,
      autoPosted: true,
    });
  }
  return articles;
}

interface ForexFactoryCalendarItem {
  title?: string;
  country?: string;
  date?: string;
  impact?: string;
  forecast?: string;
  previous?: string;
}

function normalizeImpact(raw: string): LiveMarketImpactLevel {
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
  if (evIso === todayIso) {
    return `${hhmm} UTC`;
  }
  return `${dayNames[d.getUTCDay()]} ${hhmm} UTC`;
}

function parseForexFactoryDateTime(rawDate: string, rawTime = ''): number {
  const direct = Date.parse(rawDate.trim());
  if (Number.isFinite(direct)) return direct;
  // ForexFactory XML format: date="12-10-2026" (MM-DD-YYYY), time="1:30pm" or "8:30am"
  const dm = rawDate.trim().match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
  if (!dm) return NaN;
  const month = Number(dm[1]) - 1;
  const day = Number(dm[2]);
  const year = Number(dm[3]);
  let hour = 12;
  let minute = 0;
  const tm = rawTime.trim().toLowerCase().match(/^(\d{1,2}):(\d{2})\s*(am|pm)?$/);
  if (tm) {
    hour = Number(tm[1]);
    minute = Number(tm[2]);
    if (tm[3] === 'pm' && hour < 12) hour += 12;
    if (tm[3] === 'am' && hour === 12) hour = 0;
  }
  return Date.UTC(year, month, day, hour, minute, 0);
}

function parseForexFactoryCalendarJson(
  items: ForexFactoryCalendarItem[],
  nowMs: number
): LiveEconomicCalendarEvent[] {
  if (!Array.isArray(items) || items.length === 0) return [];

  const parsed = items
    .filter((item) => item && item.title && String(item.impact || '').toLowerCase() !== 'holiday')
    .map((item, idx) => {
      const tsMs = parseForexFactoryDateTime(String(item.date || ''));
      const impact = normalizeImpact(String(item.impact || 'Low'));
      const currency = String(item.country || 'USD').trim().toUpperCase().slice(0, 6) || 'USD';
      const title = stripHtmlTags(String(item.title || '')).slice(0, 140);
      const forecast = String(item.forecast || '').trim().slice(0, 28) || '—';
      const previous = String(item.previous || '').trim().slice(0, 28) || '—';
      const deltaHours = Number.isFinite(tsMs) ? (tsMs - nowMs) / (60 * 60 * 1000) : 999;

      return {
        idx,
        tsMs,
        deltaHours,
        ev: {
          id: `ff_ev_${nowMs}_${idx}`,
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
        } as LiveEconomicCalendarEvent,
      };
    });

  // Prioritize upcoming/recent events (-14h to +96h) and High/Medium impact
  const impactScore = (imp: LiveMarketImpactLevel) => (imp === 'HIGH' ? 0 : imp === 'MEDIUM' ? 1 : 2);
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

  return parsed.slice(0, 10).map((row) => row.ev);
}

function parseForexFactoryCalendarXml(xml: string, nowMs: number): LiveEconomicCalendarEvent[] {
  const blocks = xml.match(/<event[\s>][\s\S]*?<\/event>/gi) || [];
  const items: ForexFactoryCalendarItem[] = blocks.map((block) => {
    const title = extractTag(block, 'title');
    const country = extractTag(block, 'country');
    const dateRaw = extractTag(block, 'date');
    const timeRaw = extractTag(block, 'time');
    const impact = extractTag(block, 'impact');
    const forecast = extractTag(block, 'forecast');
    const previous = extractTag(block, 'previous');
    const tsMs = parseForexFactoryDateTime(dateRaw, timeRaw);
    const isoDate = Number.isFinite(tsMs) ? new Date(tsMs).toISOString() : dateRaw;
    return { title, country, date: isoDate, impact, forecast, previous };
  });
  return parseForexFactoryCalendarJson(items, nowMs);
}

let ffCalendarCache: { events: LiveEconomicCalendarEvent[]; fetchedAtMs: number } | null = null;
const FF_CALENDAR_CACHE_MS = 15 * 60 * 1000;

async function fetchForexFactoryCalendarSafe(nowMs: number): Promise<LiveEconomicCalendarEvent[]> {
  if (ffCalendarCache && nowMs - ffCalendarCache.fetchedAtMs < FF_CALENDAR_CACHE_MS && ffCalendarCache.events.length > 0) {
    return ffCalendarCache.events;
  }

  // Request JSON first; only fall back to XML if JSON fails (avoids 429 rate-limit from parallel double-hits)
  try {
    const jsonData = await fetchJsonSafe<ForexFactoryCalendarItem[]>(
      'https://nfs.faireconomy.media/ff_calendar_thisweek.json',
      6500
    );
    const events = parseForexFactoryCalendarJson(jsonData, nowMs);
    if (events.length > 0) {
      ffCalendarCache = { events, fetchedAtMs: nowMs };
      return events;
    }
  } catch {
    // Fallback to XML endpoint below
  }

  try {
    const xmlData = await fetchTextSafe('https://nfs.faireconomy.media/ff_calendar_thisweek.xml', 6500);
    const events = parseForexFactoryCalendarXml(xmlData, nowMs);
    if (events.length > 0) {
      ffCalendarCache = { events, fetchedAtMs: nowMs };
      return events;
    }
  } catch {
    // Return stale cached calendar if available
  }

  return ffCalendarCache?.events || [];
}

interface BinanceTicker24h {
  symbol: string;
  lastPrice: string;
  priceChangePercent: string;
}

interface ExchangeRateResp {
  rates?: Record<string, number>;
}

function clampPct(n: number): number {
  return Math.min(82, Math.max(18, Math.round(n)));
}

function deriveCalendarEventsFromHeadlines(
  fxArticles: LiveMarketNewsArticle[],
  nowMs: number
): LiveEconomicCalendarEvent[] {
  const inferCurrency = (text: string): string => {
    const t = text.toLowerCase();
    if (/\b(eur|ecb|euro|germany|eurozone)\b/.test(t)) return 'EUR';
    if (/\b(gbp|boe|uk|britain|sterling|pound)\b/.test(t)) return 'GBP';
    if (/\b(jpy|boj|japan|yen)\b/.test(t)) return 'JPY';
    if (/\b(aud|rba|australia|aussie)\b/.test(t)) return 'AUD';
    if (/\b(cad|boc|canada|loonie)\b/.test(t)) return 'CAD';
    if (/\b(chf|snb|swiss)\b/.test(t)) return 'CHF';
    if (/\b(gold|xau|oil|wti|crude)\b/.test(t)) return 'XAU';
    return 'USD';
  };

  return fxArticles.slice(0, 6).map((art, idx) => {
    const tsMs = Date.parse(art.publishedAtIso);
    const timeUtc = Number.isFinite(tsMs)
      ? `${new Date(tsMs).toISOString().slice(11, 16)} UTC`
      : 'Live UTC';
    return {
      id: `macro_ev_${nowMs}_${idx}`,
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

export async function fetchLiveMyfxbookAndMarketFeed(): Promise<LiveMarketNewsFeedPayload> {
  const now = new Date();
  const nowMs = now.getTime();
  const nowIso = now.toISOString();

  const [
    ffCalRes,
    forexLiveRes,
    investingFxRes,
    investingCmdRes,
    cnbcMacroRes,
    cointelegraphRes,
    investingCryptoRes,
    binanceRes,
    fxRatesRes,
  ] = await Promise.allSettled([
    fetchForexFactoryCalendarSafe(nowMs),
    fetchTextSafe('https://www.forexlive.com/feed/news'),
    fetchTextSafe('https://www.investing.com/rss/news_1.rss'),
    fetchTextSafe('https://www.investing.com/rss/news_11.rss'),
    fetchTextSafe('https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=10000664'),
    fetchTextSafe('https://cointelegraph.com/rss'),
    fetchTextSafe('https://www.investing.com/rss/news_301.rss'),
    fetchJsonSafe<BinanceTicker24h[]>(
      'https://api.binance.com/api/v3/ticker/24hr?symbols=%5B%22BTCUSDT%22,%22ETHUSDT%22,%22SOLUSDT%22%5D'
    ),
    fetchJsonSafe<ExchangeRateResp>('https://open.er-api.com/v6/latest/USD'),
  ]);

  const forexLiveArticles =
    forexLiveRes.status === 'fulfilled'
      ? parseGenericRssXml(forexLiveRes.value, 'ForexLive', 'https://www.forexlive.com', 'FOREX', nowMs, 6)
      : [];
  const investingFxArticles =
    investingFxRes.status === 'fulfilled'
      ? parseGenericRssXml(investingFxRes.value, 'Investing.com FX', 'https://www.investing.com', 'FOREX', nowMs, 5)
      : [];
  const investingCmdArticles =
    investingCmdRes.status === 'fulfilled'
      ? parseGenericRssXml(investingCmdRes.value, 'Investing.com Gold & Oil', 'https://www.investing.com', 'FOREX', nowMs, 3)
      : [];
  const cnbcArticles =
    cnbcMacroRes.status === 'fulfilled'
      ? parseGenericRssXml(cnbcMacroRes.value, 'CNBC Finance', 'https://www.cnbc.com', 'MACRO', nowMs, 3)
      : [];
  const ctArticles =
    cointelegraphRes.status === 'fulfilled'
      ? parseGenericRssXml(cointelegraphRes.value, 'Cointelegraph', 'https://cointelegraph.com', 'CRYPTO', nowMs, 4)
      : [];
  const invCryptoArticles =
    investingCryptoRes.status === 'fulfilled'
      ? parseGenericRssXml(investingCryptoRes.value, 'Investing.com Crypto', 'https://www.investing.com', 'CRYPTO', nowMs, 3)
      : [];

  // Interleave Forex/Commodities/Macro + Crypto stories for rich multi-asset coverage
  const fxCombined = [
    ...forexLiveArticles,
    ...investingFxArticles,
    ...investingCmdArticles,
    ...cnbcArticles,
  ];
  const cryptoCombined = [...ctArticles, ...invCryptoArticles];

  const articles: LiveMarketNewsArticle[] = [];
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
    throw new Error('Upstream ForexFactory partner and Crypto RSS feeds are temporarily unreachable.');
  }

  const ffEvents: LiveEconomicCalendarEvent[] =
    ffCalRes.status === 'fulfilled' ? ffCalRes.value : [];
  const economicEvents: LiveEconomicCalendarEvent[] =
    ffEvents.length > 0 ? ffEvents : deriveCalendarEventsFromHeadlines(fxCombined, nowMs);

  // Live Binance crypto prices + Live Open Exchange Rates FX prices
  const binanceMap = new Map<string, { price: number; pct: number }>();
  if (binanceRes.status === 'fulfilled' && Array.isArray(binanceRes.value)) {
    for (const row of binanceRes.value) {
      binanceMap.set(row.symbol, {
        price: Number(row.lastPrice) || 0,
        pct: Number(row.priceChangePercent) || 0,
      });
    }
  }

  const rates = fxRatesRes.status === 'fulfilled' ? fxRatesRes.value?.rates || {} : {};
  const eurUsd = rates.EUR ? (1 / rates.EUR).toFixed(4) : '1.0845';
  const gbpUsd = rates.GBP ? (1 / rates.GBP).toFixed(4) : '1.2715';
  const usdJpy = rates.JPY ? rates.JPY.toFixed(2) : '152.40';
  const audUsd = rates.AUD ? (1 / rates.AUD).toFixed(4) : '0.6540';

  const btc = binanceMap.get('BTCUSDT') || { price: 96400, pct: 1.4 };
  const eth = binanceMap.get('ETHUSDT') || { price: 3650, pct: 0.9 };
  const sol = binanceMap.get('SOLUSDT') || { price: 235, pct: 2.1 };

  const btcLong = clampPct(55 + btc.pct * 3.5);
  const ethLong = clampPct(53 + eth.pct * 3.2);
  const solLong = clampPct(56 + sol.pct * 3.0);

  const fxBullCount = fxCombined.filter((a) => a.sentiment === 'BULLISH').length;
  const fxBearCount = fxCombined.filter((a) => a.sentiment === 'BEARISH').length;
  const fxTilt = Math.max(-12, Math.min(12, (fxBullCount - fxBearCount) * 2));

  const buildPair = (
    symbol: string,
    market: 'FOREX' | 'CRYPTO' | 'COMMODITY',
    longRaw: number,
    keyLevel: string,
    momentumNote: string
  ): LiveMarketSentimentPair => {
    const longPercent = clampPct(longRaw);
    const shortPercent = 100 - longPercent;
    const netBias: LiveMarketSentimentBias =
      longPercent >= 54 ? 'BULLISH' : longPercent <= 46 ? 'BEARISH' : 'NEUTRAL';
    return { symbol, market, longPercent, shortPercent, netBias, keyLevel, momentumNote };
  };

  const sentimentPairs: LiveMarketSentimentPair[] = [
    buildPair('EUR/USD', 'FOREX', 54 + fxTilt, eurUsd, 'ECB/Fed rate-spread positioning across ForexFactory & ForexLive wire'),
    buildPair('GBP/USD', 'FOREX', 52 + fxTilt, gbpUsd, 'UK macro & BoE rate expectations guiding London FX orderflow'),
    buildPair('USD/JPY', 'FOREX', 47 - fxTilt, usdJpy, 'US Treasury yield momentum vs BoJ intervention watch'),
    buildPair('XAU/USD', 'COMMODITY', 63, 'Spot Gold', 'Safe-haven bullion bids tracking real-yield & CPI catalysts'),
    buildPair('AUD/USD', 'FOREX', 51 + fxTilt, audUsd, 'Asia-Pacific risk tone & commodities flow driving AUD bias'),
    buildPair(
      'BTC/USDT',
      'CRYPTO',
      btcLong,
      `$${btc.price.toLocaleString('en-US', { maximumFractionDigits: 0 })}`,
      `24h spot move ${btc.pct >= 0 ? '+' : ''}${btc.pct.toFixed(2)}% on live orderbooks`
    ),
    buildPair(
      'ETH/USDT',
      'CRYPTO',
      ethLong,
      `$${eth.price.toLocaleString('en-US', { maximumFractionDigits: 0 })}`,
      `24h spot move ${eth.pct >= 0 ? '+' : ''}${eth.pct.toFixed(2)}% with institutional L2 flow`
    ),
    buildPair(
      'SOL/USDT',
      'CRYPTO',
      solLong,
      `$${sol.price.toLocaleString('en-US', { maximumFractionDigits: 2 })}`,
      `24h spot move ${sol.pct >= 0 ? '+' : ''}${sol.pct.toFixed(2)}% across Solana DEX liquidity`
    ),
  ];

  const tickerHeadlines: LiveMarketTickerItem[] = articles.slice(0, 8).map((art, idx) => ({
    id: `tk_${nowMs}_${idx}`,
    market:
      art.category === 'CRYPTO'
        ? 'CRYPTO'
        : art.category === 'AI_TRADING'
        ? 'AI_TRADING'
        : 'FOREX',
    symbol: art.symbols[0] || (art.category === 'CRYPTO' ? 'BTC/USDT' : 'EUR/USD'),
    headline: art.title,
    sentiment: art.sentiment,
    impact: art.impact,
  }));

  const leadFx = fxCombined[0];
  const leadCrypto = cryptoCombined[0];
  const highImpactCount =
    articles.filter((a) => a.impact === 'HIGH').length +
    economicEvents.filter((e) => e.impact === 'HIGH').length;

  const dailyBriefing: LiveMarketDailyBriefing = {
    headline:
      leadFx?.title || 'Live ForexFactory Calendar, ForexLive & Institutional Market Wire',
    summary:
      leadFx?.summary ||
      'Live multi-asset news desk synchronized directly with ForexFactory Economic Calendar, ForexLive, Investing.com FX & Commodities, CNBC Macro, and Cointelegraph.',
    forexTrend: `EUR/USD trading near ${eurUsd}, GBP/USD near ${gbpUsd}, and USD/JPY around ${usdJpy} alongside ${economicEvents.length} ForexFactory economic triggers.`,
    cryptoTrend: `BTC/USDT at $${btc.price.toLocaleString('en-US', { maximumFractionDigits: 0 })} (${btc.pct >= 0 ? '+' : ''}${btc.pct.toFixed(2)}%), ETH/USDT at $${eth.price.toLocaleString('en-US', { maximumFractionDigits: 0 })}, and SOL/USDT at $${sol.price.toLocaleString('en-US', { maximumFractionDigits: 2 })}.`,
    aiTradingOutlook: leadCrypto
      ? `Algorithmic liquidity desks monitoring "${leadCrypto.title.slice(0, 95)}" alongside live ForexFactory high-impact calendar releases.`
      : 'Quantitative execution desks tracking cross-session volatility across major FX, Gold, Oil, and perpetual crypto pairs.',
    volatilityLevel:
      highImpactCount >= 6 ? 'HIGH' : highImpactCount >= 3 ? 'ELEVATED' : 'MODERATE',
    keyDrivers: [
      ...new Set([
        ...articles.slice(0, 3).flatMap((a) => a.symbols.slice(0, 1)),
        ...economicEvents.slice(0, 2).map((e) => `${e.currency} ${e.event.slice(0, 26)}`),
      ]),
    ].slice(0, 4),
    publishedAtIso: nowIso,
  };

  const groundingSources: LiveGroundingSource[] = [
    { title: 'ForexFactory Economic Calendar', uri: 'https://www.forexfactory.com/calendar' },
    ...(forexLiveArticles.length > 0
      ? [{ title: 'ForexLive Breaking FX Wire', uri: 'https://www.forexlive.com' }]
      : []),
    ...(investingFxArticles.length > 0 || investingCmdArticles.length > 0
      ? [{ title: 'Investing.com Forex & Gold News', uri: 'https://www.investing.com/news/forex-news' }]
      : []),
    ...(cnbcArticles.length > 0
      ? [{ title: 'CNBC Global Finance & Macro', uri: 'https://www.cnbc.com/finance/' }]
      : []),
    ...(ctArticles.length > 0
      ? [{ title: 'Cointelegraph Live Crypto Wire', uri: 'https://cointelegraph.com' }]
      : []),
  ];

  return {
    dailyBriefing,
    tickerHeadlines,
    articles: articles.slice(0, 16),
    sentimentPairs,
    economicEvents,
    groundingSources,
  };
}
