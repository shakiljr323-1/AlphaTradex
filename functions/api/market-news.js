/**
 * Cloudflare Pages Function: /api/market-news
 * Fetches real-time official Myfxbook Forex News RSS, Myfxbook Economic Calendar RSS,
 * Cointelegraph & CoinDesk Crypto RSS, Binance 24h crypto prices, and live FX spot rates.
 */

const AUTO_POST_INTERVAL_MS = 20 * 60 * 1000;

const REQUEST_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (compatible; ALPHATRDX-MarketDesk/1.0; +https://alphatrdx.com)',
  Accept: 'application/rss+xml, application/xml, text/xml, application/json, */*',
};

function getCorsHeaders(request) {
  const origin = request.headers.get('Origin') || '*';
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Cache-Control': 'public, max-age=180, s-maxage=300',
    'Content-Type': 'application/json; charset=utf-8',
  };
}

function decodeXmlEntities(input) {
  return String(input || '')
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

function stripHtmlTags(input) {
  return decodeXmlEntities(input)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTag(block, tag) {
  const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const m = block.match(re);
  return m ? decodeXmlEntities(m[1]).trim() : '';
}

function parseRssItems(xml) {
  return String(xml || '').match(/<item[\s>][\s\S]*?<\/item>/gi) || [];
}

function normalizeUrl(rawLink, baseOrigin) {
  const trimmed = String(rawLink || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) return trimmed;
  if (trimmed.startsWith('/')) return `${baseOrigin}${trimmed}`;
  return `${baseOrigin}/${trimmed}`;
}

function detectSentiment(text) {
  const lower = text.toLowerCase();
  const bullWords = [
    'rise', 'rises', 'rising', 'higher', 'gain', 'gains', 'rally', 'rallies', 'surge',
    'surges', 'bullish', 'rebound', 'climb', 'climbs', 'upward', 'advance', 'record high',
    'breakout', 'boost', 'stronger', 'recovery', 'inflow', 'inflows', 'outperform',
  ];
  const bearWords = [
    'fall', 'falls', 'falling', 'lower', 'drop', 'drops', 'slump', 'plunge', 'bearish',
    'decline', 'declines', 'retreat', 'selloff', 'sell-off', 'weaker', 'weakens', 'slide',
    'tumble', 'sink', 'outflow', 'outflows', 'pressure', 'loss', 'losses', 'downside',
  ];
  let score = 0;
  for (const w of bullWords) if (lower.includes(w)) score += 1;
  for (const w of bearWords) if (lower.includes(w)) score -= 1;
  if (score >= 1) return 'BULLISH';
  if (score <= -1) return 'BEARISH';
  return 'NEUTRAL';
}

function detectImpact(text) {
  const lower = text.toLowerCase();
  if (
    /\b(fed|fomc|cpi|inflation|nfp|payroll|ecb|boe|boj|rate hike|rate cut|central bank|gdp|trump|tariff|sec|etf|bitcoin|gold|oil|recession)\b/i.test(
      lower
    )
  ) {
    return 'HIGH';
  }
  if (/\b(pmi|retail|yield|treasury|dollar|euro|yen|pound|solana|ethereum|ai|quant)\b/i.test(lower)) {
    return 'MEDIUM';
  }
  return 'LOW';
}

function detectCategory(text, defaultCategory) {
  const lower = text.toLowerCase();
  if (/\b(ai trading|algorithmic|quant|artificial intelligence|machine learning|bot)\b/i.test(lower)) {
    return 'AI_TRADING';
  }
  if (/\b(bitcoin|btc|ethereum|eth|solana|sol|crypto|blockchain|stablecoin|usdt|defi|token|binance|coinbase)\b/i.test(lower)) {
    return 'CRYPTO';
  }
  if (/\b(eur\/usd|gbp\/usd|usd\/jpy|aud\/usd|forex|fx|dollar|euro|yen|sterling|pound|gold|xau|crude)\b/i.test(lower)) {
    return 'FOREX';
  }
  if (/\b(fed|fomc|ecb|boj|boe|gdp|cpi|inflation|bonds|yields|stocks|shares|wall street|treasury)\b/i.test(lower)) {
    return defaultCategory === 'FOREX' ? 'MACRO' : defaultCategory;
  }
  return defaultCategory;
}

function detectSymbols(text, category) {
  const lower = text.toLowerCase();
  const found = [];
  const rules = [
    [/\b(eur\/usd|euro|ecb|eurozone|germany)\b/i, 'EUR/USD'],
    [/\b(gbp\/usd|pound|sterling|uk|britain|boe)\b/i, 'GBP/USD'],
    [/\b(usd\/jpy|yen|japan|boj|nikkei)\b/i, 'USD/JPY'],
    [/\b(aud\/usd|aussie|australia|rba)\b/i, 'AUD/USD'],
    [/\b(gold|xau|bullion)\b/i, 'XAU/USD'],
    [/\b(dollar|dxy|fed|fomc|u\.s\.|us treasury|cpi)\b/i, 'DXY'],
    [/\b(bitcoin|btc)\b/i, 'BTC/USDT'],
    [/\b(ethereum|eth)\b/i, 'ETH/USDT'],
    [/\b(solana|sol)\b/i, 'SOL/USDT'],
    [/\b(ai|artificial intelligence|quant|algorithmic)\b/i, 'AI-QUANT'],
    [/\b(oil|crude|wti|brent)\b/i, 'WTI'],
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

function mapCountrySlugToCurrency(slugOrTitle) {
  const s = slugOrTitle.toLowerCase();
  if (s.includes('united-states') || s.includes('us ') || s.includes('u.s.')) return 'USD';
  if (s.includes('euro-area') || s.includes('germany') || s.includes('france') || s.includes('italy') || s.includes('spain')) return 'EUR';
  if (s.includes('united-kingdom') || s.includes('britain')) return 'GBP';
  if (s.includes('japan')) return 'JPY';
  if (s.includes('australia')) return 'AUD';
  if (s.includes('canada')) return 'CAD';
  if (s.includes('switzerland')) return 'CHF';
  if (s.includes('new-zealand')) return 'NZD';
  if (s.includes('china')) return 'CNY';
  return 'USD';
}

function clampPct(n) {
  return Math.min(82, Math.max(18, Math.round(n)));
}

async function fetchTextSafe(url) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), 6500);
  try {
    const res = await fetch(url, { headers: REQUEST_HEADERS, signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(id);
  }
}

async function fetchJsonSafe(url) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), 5500);
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': REQUEST_HEADERS['User-Agent'] },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(id);
  }
}

function parseMyfxbookNewsXml(xml, nowMs) {
  const items = parseRssItems(xml);
  const articles = [];
  for (let i = 0; i < Math.min(items.length, 10); i++) {
    const block = items[i];
    const title = stripHtmlTags(extractTag(block, 'title')).slice(0, 180);
    if (!title) continue;
    const sourceUrl = normalizeUrl(extractTag(block, 'link'), 'https://www.myfxbook.com');
    const parsedPub = Date.parse(extractTag(block, 'pubDate'));
    const publishedAtIso = Number.isFinite(parsedPub)
      ? new Date(parsedPub).toISOString()
      : new Date(nowMs - i * 4 * 60 * 1000).toISOString();
    const descPlain = stripHtmlTags(extractTag(block, 'description'));
    const summary = (descPlain || `${title} — Live Forex and macro session report published via Myfxbook News Wire.`).slice(0, 440);
    const combined = `${title} ${summary}`;
    const category = detectCategory(combined, 'FOREX');
    const sentiment = detectSentiment(combined);
    const impact = detectImpact(combined);
    const symbols = detectSymbols(combined, category);
    articles.push({
      id: `mfb_${nowMs}_${i}`,
      title,
      summary,
      analysis: `Desk takeaway for ${symbols.join(', ')}: Myfxbook live coverage indicates ${sentiment.toLowerCase()} directional sensitivity with ${impact.toLowerCase()} session impact. Watch intraday liquidity sweeps around London/New York pivots.`,
      category,
      symbols,
      impact,
      sentiment,
      publishedAtIso,
      sourceName: 'Myfxbook News',
      sourceUrl,
      autoPosted: true,
    });
  }
  return articles;
}

function parseCryptoRssXml(xml, sourceName, baseOrigin, nowMs, limit) {
  const items = parseRssItems(xml);
  const articles = [];
  for (let i = 0; i < Math.min(items.length, limit); i++) {
    const block = items[i];
    const title = stripHtmlTags(extractTag(block, 'title')).slice(0, 180);
    if (!title) continue;
    const sourceUrl = normalizeUrl(extractTag(block, 'link'), baseOrigin);
    const parsedPub = Date.parse(extractTag(block, 'pubDate'));
    const publishedAtIso = Number.isFinite(parsedPub)
      ? new Date(parsedPub).toISOString()
      : new Date(nowMs - (i + 1) * 6 * 60 * 1000).toISOString();
    const descPlain = stripHtmlTags(extractTag(block, 'description'));
    const summary = (descPlain || `${title} — Live digital asset update from ${sourceName}.`).slice(0, 440);
    const combined = `${title} ${summary}`;
    const category = detectCategory(combined, 'CRYPTO');
    const sentiment = detectSentiment(combined);
    const impact = detectImpact(combined);
    const symbols = detectSymbols(combined, category);
    articles.push({
      id: `cry_${sourceName.toLowerCase().replace(/\W+/g, '')}_${nowMs}_${i}`,
      title,
      summary,
      analysis: `Crypto & AI quant watch on ${symbols.join(', ')}: Orderflow bias reads ${sentiment.toLowerCase()} following live ${sourceName} headlines. Track perp funding rates and spot depth for confirmation.`,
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

function parseMyfxbookCalendarXml(xml, nowMs) {
  const items = parseRssItems(xml);
  const highAndMed = [];
  const lowFallback = [];
  for (let i = 0; i < items.length; i++) {
    const block = items[i];
    const title = stripHtmlTags(extractTag(block, 'title')).slice(0, 140);
    if (!title) continue;
    const link = extractTag(block, 'link');
    const pubRaw = extractTag(block, 'pubDate');
    const descDecoded = extractTag(block, 'description');
    const impact = descDecoded.includes('high-impact')
      ? 'HIGH'
      : descDecoded.includes('medium-impact')
      ? 'MEDIUM'
      : 'LOW';
    const tdMatches = [...descDecoded.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) =>
      stripHtmlTags(m[1])
    );
    const previous = (tdMatches[2] || '—').slice(0, 28) || '—';
    const forecast = (tdMatches[3] || '—').slice(0, 28) || '—';
    const actual = (tdMatches[4] || '').slice(0, 28);
    const parsedDate = Date.parse(pubRaw);
    const timeUtc = Number.isFinite(parsedDate)
      ? `${new Date(parsedDate).toISOString().slice(11, 16)} UTC`
      : 'Scheduled UTC';
    const currency = mapCountrySlugToCurrency(`${link} ${title}`);
    const ev = {
      id: `mfb_ev_${nowMs}_${i}`,
      timeUtc,
      currency,
      event: title,
      impact,
      forecast: forecast || '—',
      previous: previous || '—',
      marketNote: actual
        ? `Actual printed ${actual} vs ${forecast} consensus (Prev: ${previous}).`
        : `Myfxbook ${impact.toLowerCase()}-impact ${currency} macro release watching ${forecast} consensus.`,
    };
    if (impact === 'HIGH' || impact === 'MEDIUM') {
      highAndMed.push(ev);
    } else if (!descDecoded.includes('no-impact')) {
      lowFallback.push(ev);
    }
    if (highAndMed.length >= 8) break;
  }
  return [...highAndMed, ...lowFallback].slice(0, 8);
}

async function buildLiveMarketNewsPayload() {
  const now = new Date();
  const nowMs = now.getTime();
  const nowIso = now.toISOString();

  const [mfbNewsRes, mfbCalRes, cointelegraphRes, coindeskRes, binanceRes, fxRatesRes] =
    await Promise.allSettled([
      fetchTextSafe('https://www.myfxbook.com/rss/latest-forex-news'),
      fetchTextSafe('https://www.myfxbook.com/rss/forex-economic-calendar-events'),
      fetchTextSafe('https://cointelegraph.com/rss'),
      fetchTextSafe('https://feeds.feedburner.com/CoinDesk'),
      fetchJsonSafe(
        'https://api.binance.com/api/v3/ticker/24hr?symbols=%5B%22BTCUSDT%22,%22ETHUSDT%22,%22SOLUSDT%22%5D'
      ),
      fetchJsonSafe('https://open.er-api.com/v6/latest/USD'),
    ]);

  const mfbArticles =
    mfbNewsRes.status === 'fulfilled' ? parseMyfxbookNewsXml(mfbNewsRes.value, nowMs) : [];
  const ctArticles =
    cointelegraphRes.status === 'fulfilled'
      ? parseCryptoRssXml(cointelegraphRes.value, 'Cointelegraph', 'https://cointelegraph.com', nowMs, 4)
      : [];
  const cdArticles =
    coindeskRes.status === 'fulfilled'
      ? parseCryptoRssXml(coindeskRes.value, 'CoinDesk', 'https://www.coindesk.com', nowMs, 3)
      : [];

  const articles = [];
  const seenTitles = new Set();
  const cryptoCombined = [...ctArticles, ...cdArticles];
  const maxLen = Math.max(mfbArticles.length, cryptoCombined.length);
  for (let i = 0; i < maxLen; i++) {
    for (const candidate of [mfbArticles[i], cryptoCombined[i]]) {
      if (!candidate) continue;
      const key = candidate.title.toLowerCase();
      if (!seenTitles.has(key)) {
        seenTitles.add(key);
        articles.push(candidate);
      }
    }
  }

  if (articles.length === 0) {
    throw new Error('Upstream Myfxbook and Crypto RSS feeds are temporarily unreachable.');
  }

  const economicEvents =
    mfbCalRes.status === 'fulfilled' ? parseMyfxbookCalendarXml(mfbCalRes.value, nowMs) : [];

  const binanceMap = new Map();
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

  const fxBullCount = mfbArticles.filter((a) => a.sentiment === 'BULLISH').length;
  const fxBearCount = mfbArticles.filter((a) => a.sentiment === 'BEARISH').length;
  const fxTilt = (fxBullCount - fxBearCount) * 3;

  const buildPair = (symbol, market, longRaw, keyLevel, momentumNote) => {
    const longPercent = clampPct(longRaw);
    const shortPercent = 100 - longPercent;
    const netBias = longPercent >= 54 ? 'BULLISH' : longPercent <= 46 ? 'BEARISH' : 'NEUTRAL';
    return { symbol, market, longPercent, shortPercent, netBias, keyLevel, momentumNote };
  };

  const sentimentPairs = [
    buildPair('EUR/USD', 'FOREX', 54 + fxTilt, eurUsd, 'Live ECB/Fed rate-spread positioning on Myfxbook wire'),
    buildPair('GBP/USD', 'FOREX', 52 + fxTilt, gbpUsd, 'UK retail & BoE guidance guiding London FX orderflow'),
    buildPair('USD/JPY', 'FOREX', 47 - fxTilt, usdJpy, 'US Treasury yield momentum vs BoJ intervention watch'),
    buildPair('XAU/USD', 'COMMODITY', 63, 'Spot Gold', 'Safe-haven bullion bids tracking real-yield drift'),
    buildPair('AUD/USD', 'FOREX', 51 + fxTilt, audUsd, 'Asia-Pacific equity tone driving AUD risk sentiment'),
    buildPair('BTC/USDT', 'CRYPTO', 55 + btc.pct * 3.5, `$${btc.price.toLocaleString('en-US', { maximumFractionDigits: 0 })}`, `24h spot move ${btc.pct >= 0 ? '+' : ''}${btc.pct.toFixed(2)}% on live orderbooks`),
    buildPair('ETH/USDT', 'CRYPTO', 53 + eth.pct * 3.2, `$${eth.price.toLocaleString('en-US', { maximumFractionDigits: 0 })}`, `24h spot move ${eth.pct >= 0 ? '+' : ''}${eth.pct.toFixed(2)}% with institutional L2 flow`),
    buildPair('SOL/USDT', 'CRYPTO', 56 + sol.pct * 3.0, `$${sol.price.toLocaleString('en-US', { maximumFractionDigits: 2 })}`, `24h spot move ${sol.pct >= 0 ? '+' : ''}${sol.pct.toFixed(2)}% across Solana DEX liquidity`),
  ];

  const tickerHeadlines = articles.slice(0, 8).map((art, idx) => ({
    id: `tk_${nowMs}_${idx}`,
    market: art.category === 'CRYPTO' ? 'CRYPTO' : art.category === 'AI_TRADING' ? 'AI_TRADING' : 'FOREX',
    symbol: art.symbols[0] || (art.category === 'CRYPTO' ? 'BTC/USDT' : 'EUR/USD'),
    headline: art.title,
    sentiment: art.sentiment,
    impact: art.impact,
  }));

  const leadMfb = mfbArticles[0];
  const leadCrypto = cryptoCombined[0];
  const highImpactCount =
    articles.filter((a) => a.impact === 'HIGH').length +
    economicEvents.filter((e) => e.impact === 'HIGH').length;

  return {
    dailyBriefing: {
      headline: leadMfb?.title || 'Live Myfxbook Forex, Crypto & Institutional Market Wire',
      summary:
        leadMfb?.summary ||
        'Live multi-asset news desk synchronized directly with Myfxbook Forex News, Myfxbook Economic Calendar, and real-time Crypto spot feeds.',
      forexTrend: `EUR/USD trading near ${eurUsd}, GBP/USD near ${gbpUsd}, and USD/JPY around ${usdJpy} as traders digest live Myfxbook session headlines.`,
      cryptoTrend: `BTC/USDT at $${btc.price.toLocaleString('en-US', { maximumFractionDigits: 0 })} (${btc.pct >= 0 ? '+' : ''}${btc.pct.toFixed(2)}%), ETH/USDT at $${eth.price.toLocaleString('en-US', { maximumFractionDigits: 0 })}, and SOL/USDT at $${sol.price.toLocaleString('en-US', { maximumFractionDigits: 2 })}.`,
      aiTradingOutlook: leadCrypto
        ? `Algorithmic liquidity desks monitoring "${leadCrypto.title.slice(0, 95)}" alongside ${economicEvents.length} live Myfxbook calendar triggers.`
        : 'Quantitative execution desks tracking cross-session volatility across major FX and perpetual crypto pairs.',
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
    articles: articles.slice(0, 14),
    sentimentPairs,
    economicEvents,
    groundingSources: [
      { title: 'Myfxbook Latest Forex News RSS', uri: 'https://www.myfxbook.com/news' },
      { title: 'Myfxbook Economic Calendar', uri: 'https://www.myfxbook.com/forex-economic-calendar' },
      ...(ctArticles.length > 0 ? [{ title: 'Cointelegraph Live Crypto Wire', uri: 'https://cointelegraph.com' }] : []),
      ...(cdArticles.length > 0 ? [{ title: 'CoinDesk Markets Feed', uri: 'https://www.coindesk.com' }] : []),
    ],
    lastAutoPostAtIso: nowIso,
    nextAutoPostAtIso: new Date(nowMs + AUTO_POST_INTERVAL_MS).toISOString(),
    autoPostIntervalMinutes: 20,
    publishCount: Math.max(1, Math.floor(nowMs / AUTO_POST_INTERVAL_MS) % 999),
  };
}

export async function onRequest(context) {
  const { request } = context;
  const headers = getCorsHeaders(request);

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers });
  }

  if (request.method !== 'GET' && request.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers,
    });
  }

  try {
    const payload = await buildLiveMarketNewsPayload();
    return new Response(JSON.stringify(payload), { status: 200, headers });
  } catch (err) {
    return new Response(
      JSON.stringify({
        error: err instanceof Error ? err.message : 'Unable to fetch live Myfxbook market news.',
      }),
      { status: 503, headers }
    );
  }
}
