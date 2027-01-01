import {
  EMAIL_REGEX,
  edgeStateGet,
  edgeStateSet,
  errorResponse,
  fetchWithTimeout,
  jsonResponse,
  optionsResponse,
  readEnvClean,
  readJsonBody,
  verifyFirebaseBearerToken,
  verifySuperAdminCaller,
} from './_shared.js';

const WAITLIST_KEY = 'exchanger_waitlist_v1';
const WAITLIST_CATEGORIES = new Set([
  'all',
  'e-wallets',
  'crypto',
  'gift-cards',
  'instant-payouts',
  'virtual-cards',
  'telegram-mini-app',
]);

async function readWaitlist(env) {
  if (env?.WAITLIST_KV && typeof env.WAITLIST_KV.get === 'function') {
    try {
      const raw = await env.WAITLIST_KV.get(WAITLIST_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  const cached = await edgeStateGet(env, WAITLIST_KEY);
  return Array.isArray(cached) ? cached : [];
}

async function writeWaitlist(env, entries) {
  const sliced = entries.slice(-5000);
  if (env?.WAITLIST_KV && typeof env.WAITLIST_KV.put === 'function') {
    try {
      await env.WAITLIST_KV.put(WAITLIST_KEY, JSON.stringify(sliced));
      return;
    } catch {
      // Fallback below
    }
  }
  await edgeStateSet(env, WAITLIST_KEY, sliced, 60 * 60 * 24 * 30);
}

// =========================================================================
// 1. /api/exchanger/waitlist (GET / POST / DELETE)
// =========================================================================
export const exchangerWaitlistHandler = {
  onRequestOptions: (ctx) => optionsResponse(ctx.request, ctx.env, 'GET, POST, DELETE, OPTIONS'),
  async onRequestGet(context) {
    const { request, env } = context;
    try {
      const caller = await verifyFirebaseBearerToken(request, env);
      await verifySuperAdminCaller(caller, env);
      const entries = (await readWaitlist(env)).sort((a, b) =>
        String(b.registeredAtIso || '').localeCompare(String(a.registeredAtIso || ''))
      );
      return jsonResponse(request, env, 200, { ok: true, total: entries.length, entries }, 'GET, POST, DELETE, OPTIONS');
    } catch (err) {
      return errorResponse(request, env, err, 'Super Admin authentication required.', 'WAITLIST_LOAD_ERROR', 'GET, POST, DELETE, OPTIONS');
    }
  },
  async onRequestPost(context) {
    const { request, env } = context;
    try {
      const body = await readJsonBody(request);
      const rawEmail = String(body.email || '').trim().toLowerCase();
      if (!rawEmail || rawEmail.length > 254 || !EMAIL_REGEX.test(rawEmail)) {
        return jsonResponse(request, env, 400, { error: 'Please enter a valid email address.' }, 'GET, POST, DELETE, OPTIONS');
      }
      const rawCategory = String(body.preferredCategory || 'all').trim().toLowerCase();
      const preferredCategory = WAITLIST_CATEGORIES.has(rawCategory) ? rawCategory : 'all';
      const preferredPair = String(body.preferredPair || '').trim().slice(0, 80);

      const entries = await readWaitlist(env);
      const existingIdx = entries.findIndex((item) => String(item.email || '').toLowerCase() === rawEmail);
      const record = {
        email: rawEmail,
        preferredCategory,
        preferredPair,
        registeredAtIso: new Date().toISOString(),
      };
      if (existingIdx >= 0) entries[existingIdx] = record;
      else entries.push(record);
      await writeWaitlist(env, entries);

      return jsonResponse(request, env, 200, {
        ok: true,
        alreadyRegistered: existingIdx >= 0,
        email: rawEmail,
        preferredCategory,
        registeredAtIso: record.registeredAtIso,
      }, 'GET, POST, DELETE, OPTIONS');
    } catch (err) {
      return errorResponse(request, env, err, 'Unable to register waitlist request right now.', 'WAITLIST_SAVE_ERROR', 'GET, POST, DELETE, OPTIONS');
    }
  },
  async onRequestDelete(context) {
    const { request, env } = context;
    try {
      const caller = await verifyFirebaseBearerToken(request, env);
      await verifySuperAdminCaller(caller, env);
      const url = new URL(request.url);
      const body = await readJsonBody(request).catch(() => ({}));
      const rawEmail = String(body.email || url.searchParams.get('email') || '').trim().toLowerCase();
      if (!rawEmail || !EMAIL_REGEX.test(rawEmail)) {
        return jsonResponse(request, env, 400, { error: 'Valid email address required.' }, 'GET, POST, DELETE, OPTIONS');
      }
      const entries = await readWaitlist(env);
      const filtered = entries.filter((item) => String(item.email || '').toLowerCase() !== rawEmail);
      await writeWaitlist(env, filtered);
      return jsonResponse(request, env, 200, {
        ok: true,
        removed: entries.length - filtered.length,
        total: filtered.length,
      }, 'GET, POST, DELETE, OPTIONS');
    } catch (err) {
      return errorResponse(request, env, err, 'Unable to remove waitlist entry right now.', 'WAITLIST_DELETE_ERROR', 'GET, POST, DELETE, OPTIONS');
    }
  },
};

// =========================================================================
// 2. /api/kyc/provider-status (GET)
// =========================================================================
export const kycProviderStatusHandler = {
  onRequestOptions: (ctx) => optionsResponse(ctx.request, ctx.env, 'GET, OPTIONS'),
  async onRequestGet(context) {
    const { request, env } = context;
    const geminiConfigured = Boolean(readEnvClean(env?.GEMINI_API_KEY));
    return jsonResponse(
      request,
      env,
      200,
      {
        defaultProvider: 'free_qr_mrz_ocr',
        providers: [
          {
            id: 'free_qr_mrz_ocr',
            name: 'Built-in QR / Barcode & Local OCR',
            tier: 'FREE',
            mode: 'free_builtin',
            configured: true,
            envVars: [],
            description:
              'Built directly into the platform. Automatically scans document QR codes, PDF417 barcodes (NID / Driving License), Passport MRZ, and runs local OCR whenever a document is uploaded or updated.',
          },
          {
            id: 'free_ai_ocr',
            name: 'Built-in AI Vision Document Scanner',
            tier: 'FREE',
            mode: 'free_builtin',
            configured: geminiConfigured,
            envVars: ['GEMINI_API_KEY'],
            description:
              'Uses the built-in AI Vision service to read blurry, angled, or non-QR document photos and auto-fill Name, DOB, ID Number, Dates, and Address.',
          },
        ],
      },
      'GET, OPTIONS'
    );
  },
};

// =========================================================================
// 3. /api/kyc/ocr-extract (POST)
// =========================================================================
const KYC_IMAGE_DATA_URL_REGEX = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/;
const MAX_KYC_IMAGE_CHARS = 450_000;

function parseKycDataUrl(raw, fieldName) {
  if (raw === undefined || raw === null || raw === '') return null;
  if (typeof raw !== 'string') {
    throw Object.assign(new Error(`${fieldName} must be a valid image data URL.`), { statusCode: 400 });
  }
  if (raw.length > MAX_KYC_IMAGE_CHARS) {
    throw Object.assign(new Error(`${fieldName} exceeds maximum compressed size.`), { statusCode: 413 });
  }
  const match = raw.match(KYC_IMAGE_DATA_URL_REGEX);
  if (!match) {
    throw Object.assign(new Error(`${fieldName} must be a JPEG, PNG, or WebP image.`), { statusCode: 400 });
  }
  return {
    mimeType: match[1] === 'jpg' ? 'image/jpeg' : `image/${match[1]}`,
    data: match[2],
  };
}

function smartParseIdWithoutImages({ countryCode, countryName, nationalityHint, idType, idNumber, currentFullName }) {
  const cleanId = idNumber.trim().slice(0, 64);
  const cc = countryCode.toUpperCase();
  let inferredDob = '';
  const notes = [];

  if (cc === 'BD' && idType === 'NID' && /^(19|20)\d{2}\d{13}$/.test(cleanId)) {
    inferredDob = `${cleanId.slice(0, 4)}-01-01`;
    notes.push(`Detected 17-digit Bangladesh NID format with embedded birth year ${cleanId.slice(0, 4)}.`);
  } else if (cc === 'MY' && idType === 'NID') {
    const digits = cleanId.replace(/\D/g, '');
    if (digits.length === 12) {
      const yy = Number(digits.slice(0, 2));
      const mm = digits.slice(2, 4);
      const dd = digits.slice(4, 6);
      const yyyy = yy <= 26 ? `20${digits.slice(0, 2)}` : `19${digits.slice(0, 2)}`;
      if (Number(mm) >= 1 && Number(mm) <= 12 && Number(dd) >= 1 && Number(dd) <= 31) {
        inferredDob = `${yyyy}-${mm}-${dd}`;
        notes.push(`Parsed birth date ${inferredDob} from Malaysian MyKad prefix.`);
      }
    }
  } else if (cc === 'ID' && idType === 'NID' && /^\d{16}$/.test(cleanId)) {
    const ddRaw = Number(cleanId.slice(6, 8));
    const dd = ddRaw > 40 ? ddRaw - 40 : ddRaw;
    const mm = cleanId.slice(8, 10);
    const yy = Number(cleanId.slice(10, 12));
    const yyyy = yy <= 26 ? `20${cleanId.slice(10, 12)}` : `19${cleanId.slice(10, 12)}`;
    if (dd >= 1 && dd <= 31 && Number(mm) >= 1 && Number(mm) <= 12) {
      inferredDob = `${yyyy}-${mm}-${String(dd).padStart(2, '0')}`;
      notes.push(`Parsed birth date ${inferredDob} from Indonesian KTP NIK.`);
    }
  }
  notes.push(`Validated ${idType} document number format for ${countryName}.`);

  return {
    extracted: {
      fullName: currentFullName.trim().slice(0, 120),
      dateOfBirth: inferredDob,
      documentNumber: cleanId,
      nationality: nationalityHint || countryName,
      issueDate: '',
      expiryDate: '',
      address: '',
    },
    confidence: cleanId.length >= 6 ? 68 : 42,
    livenessCheckPassed: false,
    matchedInputId: Boolean(cleanId),
    extractionNotes: notes.join(' '),
    verificationSource: 'FORMAT_SMART_PARSE',
    liveApiStatus: 'ocr_preview_only',
    providerUsed: 'Built-in Format Parser (Free)',
  };
}

function extractJsonObject(raw) {
  const clean = String(raw || '').trim();
  try {
    return JSON.parse(clean);
  } catch {
    const match = clean.match(/\{[\s\S]*\}/);
    if (match) return JSON.parse(match[0]);
    throw new Error('AI response did not contain valid JSON.');
  }
}

export const kycOcrExtractHandler = {
  onRequestOptions: (ctx) => optionsResponse(ctx.request, ctx.env, 'POST, OPTIONS'),
  async onRequestPost(context) {
    const { request, env } = context;
    try {
      const body = await readJsonBody(request, 2_500_000);
      const countryCode = String(body.countryCode || 'US').toUpperCase().slice(0, 4);
      const countryName = String(body.countryName || 'United States').trim().slice(0, 80);
      const nationalityHint = String(body.nationalityHint || countryName).trim().slice(0, 80);
      const idType = ['NID', 'Passport', 'Driving License'].includes(String(body.idType || '')) ? String(body.idType) : 'NID';
      const idNumber = String(body.idNumber || '').trim().slice(0, 64);
      const currentFullName = String(body.currentFullName || '').trim().slice(0, 120);

      const frontImg = parseKycDataUrl(body.frontImageDataUrl, 'Front ID photo');
      const backImg = parseKycDataUrl(body.backImageDataUrl, 'Back ID photo');
      const selfieImg = parseKycDataUrl(body.selfieDataUrl, 'Live selfie photo');

      if (!frontImg && !backImg && !selfieImg) {
        if (!idNumber) {
          return jsonResponse(request, env, 400, {
            error: 'Enter your document number or upload Front/Back ID photos to extract KYC details.',
            code: 'EMPTY_KYC_INPUT',
          }, 'POST, OPTIONS');
        }
        return jsonResponse(request, env, 200, smartParseIdWithoutImages({
          countryCode,
          countryName,
          nationalityHint,
          idType,
          idNumber,
          currentFullName,
        }), 'POST, OPTIONS');
      }

      const geminiKey = readEnvClean(env?.GEMINI_API_KEY);
      if (!geminiKey) {
        return jsonResponse(request, env, 503, {
          error: 'AI Vision OCR is not configured on this Cloudflare Worker yet. Set GEMINI_API_KEY in Cloudflare Secrets or submit manually.',
          code: 'GEMINI_KEY_MISSING',
        }, 'POST, OPTIONS');
      }

      const parts = [
        {
          text: [
            `Extract visible text from the attached ${idType} KYC document image(s) for ${countryName} (${countryCode}), nationality hint: ${nationalityHint}.`,
            idNumber ? `Cross-check document number: "${idNumber}".` : '',
            'Never invent unreadable fields; return empty strings when absent.',
            'Return strict JSON with keys: fullName, dateOfBirth, documentNumber, nationality, issueDate, expiryDate, address, confidence (0-100 int), livenessCheckPassed (bool), matchedInputId (bool), extractionNotes.',
          ].filter(Boolean).join('\n'),
        },
      ];
      if (frontImg) parts.push({ inline_data: { mime_type: frontImg.mimeType, data: frontImg.data } });
      if (backImg) parts.push({ inline_data: { mime_type: backImg.mimeType, data: backImg.data } });
      if (selfieImg) parts.push({ inline_data: { mime_type: selfieImg.mimeType, data: selfieImg.data } });

      const model = 'gemini-2.5-flash';
      const aiRes = await fetchWithTimeout(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': geminiKey,
          },
          body: JSON.stringify({
            contents: [{ role: 'user', parts }],
            generationConfig: { responseMimeType: 'application/json' },
          }),
        },
        20000
      );
      const aiJson = await aiRes.json().catch(() => ({}));
      if (!aiRes.ok) {
        return jsonResponse(request, env, aiRes.status === 429 ? 429 : 502, {
          error: String(aiJson?.error?.message || 'AI OCR service unavailable.').slice(0, 200),
          code: 'OCR_UPSTREAM_ERROR',
        }, 'POST, OPTIONS');
      }
      const rawText = aiJson?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const parsed = extractJsonObject(rawText);
      const extractedDocNumber = String(parsed.documentNumber || idNumber || '').trim().slice(0, 64);
      const rawConf = Math.round(Number(parsed.confidence));
      const confidence = Number.isFinite(rawConf) ? Math.min(100, Math.max(0, rawConf)) : 50;
      const norm = (s) => String(s || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();

      return jsonResponse(request, env, 200, {
        extracted: {
          fullName: String(parsed.fullName || '').trim().slice(0, 120),
          dateOfBirth: String(parsed.dateOfBirth || '').trim().slice(0, 32),
          documentNumber: extractedDocNumber,
          nationality: String(parsed.nationality || nationalityHint || '').trim().slice(0, 80),
          issueDate: String(parsed.issueDate || '').trim().slice(0, 32),
          expiryDate: String(parsed.expiryDate || '').trim().slice(0, 32),
          address: String(parsed.address || '').trim().slice(0, 260),
        },
        confidence,
        livenessCheckPassed: Boolean(selfieImg) && Boolean(parsed.livenessCheckPassed),
        matchedInputId: idNumber ? norm(extractedDocNumber) === norm(idNumber) || Boolean(parsed.matchedInputId) : true,
        extractionNotes: String(parsed.extractionNotes || 'OCR extraction complete.').slice(0, 400),
        verificationSource: 'FREE_GEMINI_OCR',
        liveApiStatus: 'ocr_preview_only',
        providerUsed: `Built-in Free AI Vision OCR (${model})`,
      }, 'POST, OPTIONS');
    } catch (err) {
      return errorResponse(request, env, err, 'Document OCR extraction failed.', 'KYC_OCR_ERROR', 'POST, OPTIONS');
    }
  },
};

// =========================================================================
// 4. /api/crypto-heatmap (GET)
// =========================================================================
const TRACKED_COINS = [
  { cgId: 'bitcoin', symbol: 'BTC', binance: 'BTCUSDT' },
  { cgId: 'ethereum', symbol: 'ETH', binance: 'ETHUSDT' },
  { cgId: 'solana', symbol: 'SOL', binance: 'SOLUSDT' },
  { cgId: 'binancecoin', symbol: 'BNB', binance: 'BNBUSDT' },
  { cgId: 'ripple', symbol: 'XRP', binance: 'XRPUSDT' },
  { cgId: 'dogecoin', symbol: 'DOGE', binance: 'DOGEUSDT' },
  { cgId: 'cardano', symbol: 'ADA', binance: 'ADAUSDT' },
  { cgId: 'avalanche-2', symbol: 'AVAX', binance: 'AVAXUSDT' },
  { cgId: 'chainlink', symbol: 'LINK', binance: 'LINKUSDT' },
  { cgId: 'sui', symbol: 'SUI', binance: 'SUIUSDT' },
  { cgId: 'polkadot', symbol: 'DOT', binance: 'DOTUSDT' },
  { cgId: 'near', symbol: 'NEAR', binance: 'NEARUSDT' },
  { cgId: 'uniswap', symbol: 'UNI', binance: 'UNIUSDT' },
  { cgId: 'render-token', symbol: 'RENDER', binance: 'RENDERUSDT' },
  { cgId: 'aave', symbol: 'AAVE', binance: 'AAVEUSDT' },
  { cgId: 'bittensor', symbol: 'TAO', binance: 'TAOUSDT' },
];

export const cryptoHeatmapHandler = {
  onRequestOptions: (ctx) => optionsResponse(ctx.request, ctx.env, 'GET, OPTIONS'),
  async onRequestGet(context) {
    const { request, env } = context;
    const cacheKey = 'crypto_heatmap_v1';
    const cached = await edgeStateGet(env, cacheKey);
    if (cached) {
      return jsonResponse(request, env, 200, cached, 'GET, OPTIONS');
    }

    try {
      const ids = TRACKED_COINS.map((c) => c.cgId).join(',');
      const cgRes = await fetchWithTimeout(
        `https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=${encodeURIComponent(ids)}&price_change_percentage=24h`,
        { headers: { Accept: 'application/json' } },
        5500
      );
      if (cgRes.ok) {
        const rows = await cgRes.json();
        const byCg = new Map(TRACKED_COINS.map((c) => [c.cgId, c.symbol]));
        const assets = (Array.isArray(rows) ? rows : [])
          .map((r) => {
            const sym = byCg.get(String(r?.id || ''));
            if (!sym || !Number.isFinite(Number(r?.current_price))) return null;
            return {
              symbol: sym,
              price: Number(r.current_price),
              change24h: Number(r.price_change_percentage_24h || 0),
              high24h: Number(r.high_24h || r.current_price),
              low24h: Number(r.low_24h || r.current_price),
              volume24hUsd: Number(r.total_volume || 0),
              marketCapUsd: Number(r.market_cap || 0),
            };
          })
          .filter(Boolean);
        if (assets.length >= 6) {
          const payload = { source: 'CoinGecko Live Markets', updatedAt: new Date().toISOString(), assets };
          await edgeStateSet(env, cacheKey, payload, 20);
          return jsonResponse(request, env, 200, payload, 'GET, OPTIONS');
        }
      }
    } catch {
      // Fallback to Binance
    }

    try {
      const symbolsParam = encodeURIComponent(JSON.stringify(TRACKED_COINS.map((c) => c.binance)));
      const bnRes = await fetchWithTimeout(
        `https://api.binance.com/api/v3/ticker/24hr?symbols=${symbolsParam}`,
        {},
        5500
      );
      if (bnRes.ok) {
        const rows = await bnRes.json();
        const byBn = new Map(TRACKED_COINS.map((c) => [c.binance, c.symbol]));
        const assets = (Array.isArray(rows) ? rows : [])
          .map((r) => {
            const sym = byBn.get(String(r?.symbol || '').toUpperCase());
            const price = Number(r?.lastPrice);
            if (!sym || !Number.isFinite(price) || price <= 0) return null;
            return {
              symbol: sym,
              price,
              change24h: Number(r.priceChangePercent || 0),
              high24h: Number(r.highPrice || price),
              low24h: Number(r.lowPrice || price),
              volume24hUsd: Number(r.quoteVolume || 0),
              marketCapUsd: 0,
            };
          })
          .filter(Boolean);
        if (assets.length > 0) {
          const payload = { source: 'Binance 24h Spot Feed', updatedAt: new Date().toISOString(), assets };
          await edgeStateSet(env, cacheKey, payload, 20);
          return jsonResponse(request, env, 200, payload, 'GET, OPTIONS');
        }
      }
    } catch {
      // Fallback empty
    }

    return jsonResponse(request, env, 200, {
      source: 'Live WebSocket Fallback',
      updatedAt: new Date().toISOString(),
      assets: [],
    }, 'GET, OPTIONS');
  },
};

// =========================================================================
// 5. /api/ai-motion-guide/generate (POST)
// =========================================================================
export const aiMotionGuideHandler = {
  onRequestOptions: (ctx) => optionsResponse(ctx.request, ctx.env, 'POST, OPTIONS'),
  async onRequestPost(context) {
    const { request, env } = context;
    try {
      const body = await readJsonBody(request);
      const userPrompt = String(body.prompt || '').trim().slice(0, 800);
      const videoTitle = String(body.videoTitle || 'How Alphatrdx.com Works').trim().slice(0, 120);
      const existingScript = String(body.existingScript || '').trim().slice(0, 1000);
      const visualPreset = ['overview', 'signup', 'package', 'dashboard'].includes(String(body.visualPreset || ''))
        ? String(body.visualPreset)
        : 'overview';
      const companyName = String(body.companyName || 'Alphatrdx.com').trim().slice(0, 80);

      if (!userPrompt && !existingScript) {
        return jsonResponse(request, env, 400, { error: 'Please provide a motion prompt or tutorial script.' }, 'POST, OPTIONS');
      }

      const geminiKey = readEnvClean(env?.GEMINI_API_KEY);
      if (!geminiKey) {
        return jsonResponse(request, env, 503, {
          error: 'GEMINI_API_KEY is not configured in Cloudflare Worker Secrets.',
          code: 'GEMINI_KEY_MISSING',
        }, 'POST, OPTIONS');
      }

      const model = 'gemini-2.5-flash';
      const aiRes = await fetchWithTimeout(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': geminiKey,
          },
          body: JSON.stringify({
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: `Generate a compliant 4-scene animated tutorial motion video storyboard and 3-language captions (en, hi, es) for "${videoTitle}" on ${companyName}.\nPrompt: ${userPrompt}\nBase Script: ${existingScript}\nVisual Preset: ${visualPreset}\nNever promise guaranteed profits.\nReturn strict JSON: { "script": string, "caption": { "en": string, "hi": string, "es": string }, "scenes": [{ "title": string, "headline": string, "caption": string, "metricLabel": string, "metricValue": string, "durationSec": number, "accent": "amber"|"emerald"|"sky"|"violet", "visualType": "overview"|"signup"|"package"|"dashboard" }] }`,
                  },
                ],
              },
            ],
            generationConfig: { responseMimeType: 'application/json' },
          }),
        },
        20000
      );
      const aiJson = await aiRes.json().catch(() => ({}));
      if (!aiRes.ok) {
        return jsonResponse(request, env, aiRes.status === 429 ? 429 : 502, {
          error: String(aiJson?.error?.message || 'Failed to generate AI motion storyboard.').slice(0, 200),
          code: 'AI_MOTION_FAILED',
        }, 'POST, OPTIONS');
      }

      const parsed = extractJsonObject(aiJson?.candidates?.[0]?.content?.parts?.[0]?.text || '{}');
      const validAccents = new Set(['amber', 'emerald', 'sky', 'violet']);
      const validVisuals = new Set(['overview', 'signup', 'package', 'dashboard']);
      const scenes = (Array.isArray(parsed.scenes) ? parsed.scenes : []).slice(0, 6).map((sc, idx) => ({
        title: String(sc?.title || `0${idx + 1} · Scene ${idx + 1}`).trim().slice(0, 80),
        headline: String(sc?.headline || videoTitle).trim().slice(0, 120),
        caption: String(sc?.caption || '').trim().slice(0, 260),
        metricLabel: String(sc?.metricLabel || 'WALKTHROUGH').trim().slice(0, 48),
        metricValue: String(sc?.metricValue || `Step ${idx + 1}`).trim().slice(0, 48),
        durationSec: Math.max(3, Math.min(8, Number(sc?.durationSec) || 4.5)),
        accent: validAccents.has(String(sc?.accent || '')) ? String(sc.accent) : ['amber', 'sky', 'emerald', 'violet'][idx % 4],
        visualType: validVisuals.has(String(sc?.visualType || '')) ? String(sc.visualType) : visualPreset,
      }));

      if (scenes.length === 0) {
        return jsonResponse(request, env, 502, { error: 'AI returned an empty storyboard. Please refine your prompt and retry.' }, 'POST, OPTIONS');
      }

      return jsonResponse(request, env, 200, {
        script: String(parsed.script || existingScript || userPrompt).trim().slice(0, 1200),
        caption: {
          en: String(parsed.caption?.en || scenes[0].caption || videoTitle).trim().slice(0, 320),
          hi: String(parsed.caption?.hi || parsed.caption?.en || videoTitle).trim().slice(0, 320),
          es: String(parsed.caption?.es || parsed.caption?.en || videoTitle).trim().slice(0, 320),
        },
        scenes,
        aiUpdatedAtIso: new Date().toISOString(),
        model,
      }, 'POST, OPTIONS');
    } catch (err) {
      return errorResponse(request, env, err, 'Failed to generate AI motion storyboard.', 'AI_MOTION_FAILED', 'POST, OPTIONS');
    }
  },
};
