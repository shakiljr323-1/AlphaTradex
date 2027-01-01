import appletFirebaseConfig from '../../firebase-applet-config.json';

export const DEFAULT_SUPER_ADMIN_EMAIL = 'alphatrdx@gmail.com';
export const DEFAULT_RESEND_FROM = 'ALPHATRDX <noreply@alphatrdx.com>';
export const BOT_TOKEN_REGEX = /^[0-9]{5,15}:[A-Za-z0-9_-]{20,100}$/;
export const CHAT_ID_REGEX = /^-?[0-9]{4,24}$/;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

// =========================================================================
// Environment & Firebase Config Resolution
// =========================================================================

export function isPlaceholder(val) {
  const clean = String(val || '').trim();
  const lower = clean.toLowerCase();
  return (
    !clean ||
    lower === 'none' ||
    lower === 'null' ||
    lower === 'undefined' ||
    lower === 'n/a' ||
    lower.startsWith('your_') ||
    lower.startsWith('my_')
  );
}

export function readEnvClean(envVal) {
  const cleanEnv = typeof envVal === 'string' ? envVal.trim() : '';
  return cleanEnv && !isPlaceholder(cleanEnv) ? cleanEnv : '';
}

export function readEnvOrFallback(envVal, fallbackVal) {
  return readEnvClean(envVal) || (typeof fallbackVal === 'string' ? fallbackVal.trim() : '');
}

export function resolveFirebaseSettings(env) {
  const projectId = readEnvOrFallback(
    env?.FIREBASE_PROJECT_ID || env?.VITE_FIREBASE_PROJECT_ID,
    appletFirebaseConfig.projectId
  );
  const apiKey = readEnvOrFallback(
    env?.FIREBASE_API_KEY || env?.VITE_FIREBASE_API_KEY,
    appletFirebaseConfig.apiKey
  );
  const rawDb = readEnvClean(
    env?.FIREBASE_DATABASE_ID ||
      env?.VITE_FIREBASE_DATABASE_ID ||
      env?.VITE_FIREBASE_FIRESTORE_DATABASE_ID
  );
  const isDefaultPlaceholder =
    !rawDb || rawDb.toLowerCase() === '(default)' || rawDb.toLowerCase() === 'default';
  const databaseId =
    isDefaultPlaceholder &&
    projectId === appletFirebaseConfig.projectId &&
    appletFirebaseConfig.firestoreDatabaseId
      ? appletFirebaseConfig.firestoreDatabaseId
      : rawDb || appletFirebaseConfig.firestoreDatabaseId || '(default)';

  const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(databaseId)}`;
  const docsPrefix = `projects/${projectId}/databases/${databaseId}/documents`;

  return { projectId, apiKey, databaseId, baseUrl, docsPrefix };
}

// =========================================================================
// Strict Origin-Checked CORS & JSON Response Helpers
// =========================================================================

export function resolveAllowedOrigin(request, env) {
  const origin = request.headers.get('Origin');
  if (!origin) return null;

  let requestOrigin = '';
  try {
    requestOrigin = new URL(request.url).origin;
  } catch {
    requestOrigin = '';
  }

  const allowedOrigins = new Set([
    requestOrigin,
    'https://alphatrdx.com',
    'https://www.alphatrdx.com',
    'http://localhost:3000',
    'http://127.0.0.1:3000',
  ]);

  const extraOrigins = String(env?.ALLOWED_ORIGINS || '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
  for (const extra of extraOrigins) {
    allowedOrigins.add(extra);
  }

  return allowedOrigins.has(origin) ? origin : null;
}

export function buildCorsHeaders(request, env, methods = 'GET, POST, DELETE, OPTIONS') {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    Vary: 'Origin',
    'Access-Control-Allow-Methods': methods,
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  };
  const allowedOrigin = resolveAllowedOrigin(request, env);
  if (allowedOrigin) {
    headers['Access-Control-Allow-Origin'] = allowedOrigin;
  }
  return headers;
}

export function jsonResponse(request, env, status, payload, methods) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: buildCorsHeaders(request, env, methods),
  });
}

export function optionsResponse(request, env, methods = 'GET, POST, DELETE, OPTIONS') {
  return new Response(null, {
    status: 204,
    headers: buildCorsHeaders(request, env, methods),
  });
}

export function errorResponse(request, env, err, fallbackMessage = 'Request failed.', fallbackCode = 'INTERNAL_ERROR', methods) {
  const statusCode =
    typeof err === 'object' && err !== null && typeof err.statusCode === 'number'
      ? err.statusCode
      : 500;
  const code =
    typeof err === 'object' && err !== null && typeof err.code === 'string'
      ? err.code
      : fallbackCode;
  const message = err instanceof Error && err.message ? err.message : fallbackMessage;
  return jsonResponse(request, env, statusCode, { ok: false, error: message, code }, methods);
}

export async function readJsonBody(request, maxBytes = 2_000_000) {
  const contentLen = Number(request.headers.get('Content-Length') || 0);
  if (contentLen > maxBytes) {
    throw Object.assign(new Error('Request payload exceeds maximum allowed size.'), {
      statusCode: 413,
      code: 'PAYLOAD_TOO_LARGE',
    });
  }
  const text = await request.text();
  if (!text) return {};
  if (text.length > maxBytes) {
    throw Object.assign(new Error('Request payload exceeds maximum allowed size.'), {
      statusCode: 413,
      code: 'PAYLOAD_TOO_LARGE',
    });
  }
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    throw Object.assign(new Error('Invalid JSON request body.'), {
      statusCode: 400,
      code: 'INVALID_JSON',
    });
  }
}

export async function fetchWithTimeout(url, options = {}, timeoutMs = 6000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

// =========================================================================
// Web Crypto Helpers (Zero Node.js Dependencies)
// =========================================================================

export function bytesToHex(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

export function hexToBytes(hex) {
  const clean = String(hex || '').replace(/^0x/i, '');
  const len = Math.floor(clean.length / 2);
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0;
  }
  return out;
}

export function bytesToBase64(bytes) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary);
}

export function base64ToBytes(b64) {
  const binary = atob(String(b64 || ''));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function base64UrlEncode(input) {
  const bytes = typeof input === 'string' ? textEncoder.encode(input) : input;
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function base64UrlDecodeString(input) {
  let padded = String(input || '').replace(/-/g, '+').replace(/_/g, '/');
  while (padded.length % 4 !== 0) padded += '=';
  return textDecoder.decode(base64ToBytes(padded));
}

export function randomHex(byteCount = 12) {
  const bytes = new Uint8Array(byteCount);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

export function randomOtp6() {
  const buf = new Uint32Array(1);
  // Rejection sampling avoids modulo bias across [0, 899999]
  const range = 900000;
  const maxUnbiased = Math.floor(0xffffffff / range) * range;
  let value = 0;
  do {
    crypto.getRandomValues(buf);
    value = buf[0];
  } while (value >= maxUnbiased);
  return String(100000 + (value % range));
}

export function makeServerDocId(prefix) {
  return `${prefix}_${Date.now()}_${randomHex(5)}`;
}

export async function sha256Hex(input) {
  const data = typeof input === 'string' ? textEncoder.encode(input) : input;
  const digest = await crypto.subtle.digest('SHA-256', data);
  return bytesToHex(new Uint8Array(digest));
}

export async function hmacBytes(algorithm, keyBytes, messageBytes) {
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: algorithm },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', cryptoKey, messageBytes);
  return new Uint8Array(sig);
}

export async function hmacSha256Hex(secret, message) {
  const keyBytes = typeof secret === 'string' ? textEncoder.encode(secret) : secret;
  const msgBytes = typeof message === 'string' ? textEncoder.encode(message) : message;
  const sig = await hmacBytes('SHA-256', keyBytes, msgBytes);
  return bytesToHex(sig);
}

export function timingSafeEqualStr(a, b) {
  const sa = String(a || '');
  const sb = String(b || '');
  if (sa.length !== sb.length) return false;
  let diff = 0;
  for (let i = 0; i < sa.length; i += 1) {
    diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
  }
  return diff === 0;
}

export async function resolveEdgeHmacSecret(env) {
  const configured =
    readEnvClean(env?.WEB3_OTP_SECRET) ||
    readEnvClean(env?.WITHDRAWAL_TOKEN_SECRET) ||
    readEnvClean(env?.TOTP_ENCRYPTION_KEY);
  if (configured) return configured;

  // Deterministic per-project fallback so tokens stay consistent across Worker isolates
  // before WEB3_OTP_SECRET is added in Cloudflare Secrets.
  const fb = resolveFirebaseSettings(env);
  return sha256Hex(`${fb.projectId}:${fb.databaseId}:${fb.apiKey}:atx-edge-hmac-v1`);
}

export async function buildWithdrawalBindingHash(env, { uid, amountUsd, network, destinationAddress }) {
  const secret = await resolveEdgeHmacSecret(env);
  const normalized = [
    uid,
    Number(amountUsd).toFixed(2),
    String(network || '').trim().toUpperCase(),
    String(destinationAddress || '').trim().toLowerCase(),
  ].join('|');
  return hmacSha256Hex(secret, `wd_bind:${normalized}`);
}

export async function signWithdrawalAuthToken(env, { uid, bindingHash, expMs, nonce, method = 'email' }) {
  const secret = await resolveEdgeHmacSecret(env);
  const payloadStr = base64UrlEncode(
    JSON.stringify({
      uid,
      b: bindingHash,
      exp: expMs,
      n: nonce,
      m: method === 'totp' ? 'totp' : 'email',
    })
  );
  const sig = await hmacSha256Hex(secret, `wd_tok:${payloadStr}`);
  return `${payloadStr}.${sig}`;
}

export async function verifyAndConsumeWithdrawalAuthToken(
  env,
  token,
  expectedUid,
  expectedBindingHash,
  requireTotpMethod = false
) {
  const parts = String(token || '').split('.');
  if (parts.length !== 2) return { ok: false, reason: 'MISSING_OR_MALFORMED' };
  const [payloadStr, sig] = parts;
  const secret = await resolveEdgeHmacSecret(env);
  const expectedSig = await hmacSha256Hex(secret, `wd_tok:${payloadStr}`);
  if (!timingSafeEqualStr(sig, expectedSig)) {
    return { ok: false, reason: 'INVALID_SIGNATURE' };
  }

  let parsed;
  try {
    parsed = JSON.parse(base64UrlDecodeString(payloadStr));
  } catch {
    return { ok: false, reason: 'PARSE_ERROR' };
  }

  const now = Date.now();
  const tokenMethod = parsed.m === 'totp' ? 'totp' : 'email';
  if (
    parsed.uid !== expectedUid ||
    parsed.b !== expectedBindingHash ||
    typeof parsed.exp !== 'number' ||
    parsed.exp < now ||
    !parsed.n
  ) {
    return { ok: false, reason: 'EXPIRED_OR_MISMATCHED' };
  }
  if (requireTotpMethod && tokenMethod !== 'totp') {
    return { ok: false, method: tokenMethod, reason: 'TOTP_REQUIRED' };
  }

  const usedKey = `used_wd_tok:${parsed.n}`;
  const alreadyUsed = await edgeStateGet(env, usedKey);
  if (alreadyUsed) {
    return { ok: false, reason: 'ALREADY_USED' };
  }
  const ttlSec = Math.max(60, Math.ceil((parsed.exp - now) / 1000) + 30);
  await edgeStateSet(env, usedKey, { usedAtMs: now }, ttlSec);
  return { ok: true, method: tokenMethod };
}

// =========================================================================
// Cross-Isolate Edge Ephemeral Store (KV binding -> Cache API -> Isolate Map)
// =========================================================================

const isolateMemoryStore = new Map();

function pruneMemoryStore() {
  const now = Date.now();
  for (const [k, entry] of isolateMemoryStore.entries()) {
    if (entry.expiresAtMs <= now) isolateMemoryStore.delete(k);
  }
}

function makeCacheRequest(key) {
  return new Request(`https://internal-edge-state.alphatrdx.invalid/${encodeURIComponent(key)}`, {
    method: 'GET',
  });
}

export async function edgeStateGet(env, key) {
  pruneMemoryStore();

  if (env?.OTP_KV && typeof env.OTP_KV.get === 'function') {
    try {
      const raw = await env.OTP_KV.get(key);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed?.expiresAtMs && parsed.expiresAtMs <= Date.now()) return null;
      return parsed?.value ?? null;
    } catch {
      // Fallback below
    }
  }

  if (typeof caches !== 'undefined' && caches.default) {
    try {
      const hit = await caches.default.match(makeCacheRequest(key));
      if (hit) {
        const parsed = await hit.json().catch(() => null);
        if (parsed && (!parsed.expiresAtMs || parsed.expiresAtMs > Date.now())) {
          return parsed.value ?? null;
        }
      }
    } catch {
      // Fallback below
    }
  }

  const mem = isolateMemoryStore.get(key);
  if (!mem || mem.expiresAtMs <= Date.now()) {
    if (mem) isolateMemoryStore.delete(key);
    return null;
  }
  return mem.value;
}

export async function edgeStateSet(env, key, value, ttlSeconds = 300) {
  pruneMemoryStore();
  const safeTtl = Math.max(10, Math.floor(ttlSeconds));
  const expiresAtMs = Date.now() + safeTtl * 1000;
  const envelope = JSON.stringify({ value, expiresAtMs });

  isolateMemoryStore.set(key, { value, expiresAtMs });

  if (env?.OTP_KV && typeof env.OTP_KV.put === 'function') {
    try {
      await env.OTP_KV.put(key, envelope, { expirationTtl: Math.max(60, safeTtl) });
      return;
    } catch {
      // Fallback to Cache API below
    }
  }

  if (typeof caches !== 'undefined' && caches.default) {
    try {
      await caches.default.put(
        makeCacheRequest(key),
        new Response(envelope, {
          headers: {
            'Content-Type': 'application/json',
            'Cache-Control': `public, max-age=${safeTtl}`,
          },
        })
      );
    } catch {
      // Isolate memory copy remains active
    }
  }
}

export async function edgeStateDelete(env, key) {
  isolateMemoryStore.delete(key);
  if (env?.OTP_KV && typeof env.OTP_KV.delete === 'function') {
    try {
      await env.OTP_KV.delete(key);
    } catch {
      // Non-blocking
    }
  }
  if (typeof caches !== 'undefined' && caches.default) {
    try {
      await caches.default.delete(makeCacheRequest(key));
    } catch {
      // Non-blocking
    }
  }
}

// =========================================================================
// Firebase Auth Bearer Token & Super Admin Verification
// =========================================================================

export async function verifyFirebaseBearerToken(request, env, options = {}) {
  const { requireEmailVerified = true } = options;
  const authHeader = request.headers.get('Authorization') || '';
  const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!bearerMatch || !bearerMatch[1].trim()) {
    throw Object.assign(new Error('Missing or invalid Authorization Bearer token.'), {
      statusCode: 401,
      code: 'MISSING_AUTH_TOKEN',
    });
  }
  const idToken = bearerMatch[1].trim();
  const fb = resolveFirebaseSettings(env);
  if (!fb.apiKey) {
    throw Object.assign(new Error('Firebase API key is not configured on this Worker.'), {
      statusCode: 500,
      code: 'FIREBASE_CONFIG_MISSING',
    });
  }

  const lookupRes = await fetchWithTimeout(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(fb.apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    },
    6000
  );

  const lookupData = await lookupRes.json().catch(() => ({}));
  const user = Array.isArray(lookupData?.users) ? lookupData.users[0] : null;
  if (!lookupRes.ok || !user?.localId) {
    throw Object.assign(new Error('Unauthorized: invalid or expired Firebase session token.'), {
      statusCode: 401,
      code: 'INVALID_AUTH_TOKEN',
    });
  }
  if (user.disabled === true) {
    throw Object.assign(new Error('Account is disabled.'), {
      statusCode: 403,
      code: 'ACCOUNT_DISABLED',
    });
  }

  const email = String(user.email || '').trim();
  const emailVerified = user.emailVerified === true;
  if (requireEmailVerified && (!emailVerified || !email)) {
    throw Object.assign(
      new Error('Verified email authentication is required for this operation.'),
      { statusCode: 403, code: 'EMAIL_NOT_VERIFIED' }
    );
  }

  let claims = {};
  if (user.customAttributes) {
    try {
      claims = JSON.parse(user.customAttributes) || {};
    } catch {
      claims = {};
    }
  }

  return {
    uid: user.localId,
    email,
    emailVerified,
    claims,
    idToken,
    fb,
  };
}

export async function verifySuperAdminCaller(caller, env) {
  if (!caller.emailVerified) {
    throw Object.assign(new Error('Super Admin email must be verified.'), {
      statusCode: 403,
      code: 'EMAIL_NOT_VERIFIED',
    });
  }
  const primaryAdminEmail = readEnvOrFallback(
    env?.SUPER_ADMIN_EMAIL,
    DEFAULT_SUPER_ADMIN_EMAIL
  ).toLowerCase();
  if (caller.email.toLowerCase() === primaryAdminEmail) return true;
  if (caller.claims?.admin === true || caller.claims?.role === 'admin' || caller.claims?.role === 'super_admin') {
    return true;
  }

  const adminDoc = await fsGetDoc(caller.idToken, caller.fb, `admins/${caller.uid}`).catch(() => null);
  if (adminDoc) return true;

  throw Object.assign(new Error('Forbidden: Super Admin privileges required.'), {
    statusCode: 403,
    code: 'FORBIDDEN_ADMIN_ONLY',
  });
}

// =========================================================================
// Firestore REST v1 Client
// =========================================================================

export function encodeFirestoreValue(val) {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return { doubleValue: 0 };
    if (Number.isInteger(val)) return { integerValue: String(val) };
    return { doubleValue: val };
  }
  if (typeof val === 'string') return { stringValue: val };
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map((v) => encodeFirestoreValue(v)) } };
  }
  if (typeof val === 'object') {
    const fields = {};
    for (const [k, v] of Object.entries(val)) {
      if (v !== undefined) fields[k] = encodeFirestoreValue(v);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

export function decodeFirestoreValue(val) {
  if (!val || typeof val !== 'object') return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('booleanValue' in val) return val.booleanValue;
  if ('nullValue' in val) return null;
  if ('timestampValue' in val) return val.timestampValue;
  if ('arrayValue' in val) {
    return (val.arrayValue?.values || []).map((v) => decodeFirestoreValue(v));
  }
  if ('mapValue' in val) {
    const out = {};
    for (const [k, v] of Object.entries(val.mapValue?.fields || {})) {
      out[k] = decodeFirestoreValue(v);
    }
    return out;
  }
  return undefined;
}

export function decodeFirestoreDocument(docJson) {
  const out = {};
  const fields = docJson?.fields;
  if (!fields || typeof fields !== 'object') return out;
  for (const [k, v] of Object.entries(fields)) {
    out[k] = decodeFirestoreValue(v);
  }
  return out;
}

function toFsFields(obj) {
  const fields = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) fields[k] = encodeFirestoreValue(v);
  }
  return fields;
}

export async function fsGetDocWithMeta(idToken, fb, relPath) {
  const url = `${fb.baseUrl}/documents/${relPath}`;
  const res = await fetchWithTimeout(
    url,
    { headers: idToken ? { Authorization: `Bearer ${idToken}` } : {} },
    8000
  );
  if (res.status === 404) return null;
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw Object.assign(
      new Error(`Database read failed (${res.status}): ${text.slice(0, 220)}`),
      { statusCode: res.status === 403 ? 403 : 502 }
    );
  }
  const json = await res.json();
  return {
    data: decodeFirestoreDocument(json),
    updateTime: typeof json.updateTime === 'string' ? json.updateTime : undefined,
  };
}

export async function fsGetDoc(idToken, fb, relPath) {
  const meta = await fsGetDocWithMeta(idToken, fb, relPath);
  return meta ? meta.data : null;
}

export async function loadMergedPlatformCfg(idToken, fb) {
  const [generalSec, paymentsSec, legacyCfg] = await Promise.all([
    fsGetDoc(idToken, fb, 'platform_config/general').catch(() => null),
    fsGetDoc(idToken, fb, 'platform_config/payments').catch(() => null),
    fsGetDoc(idToken, fb, 'config/platform').catch(() => null),
  ]);
  return {
    ...(legacyCfg || {}),
    ...(generalSec || {}),
    ...(paymentsSec || {}),
  };
}

export async function fsCommitWrites(idToken, fb, writes) {
  const res = await fetchWithTimeout(
    `${fb.baseUrl}/documents:commit`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ writes }),
    },
    10000
  );
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    if (res.status === 409 || text.includes('ALREADY_EXISTS')) {
      throw Object.assign(
        new Error('This record already exists or has already been processed.'),
        { statusCode: 409, code: 'ALREADY_EXISTS' }
      );
    }
    if (res.status === 412 || text.includes('FAILED_PRECONDITION')) {
      throw Object.assign(
        new Error('Account state changed during commit. Please retry your request.'),
        { statusCode: 409, code: 'CONCURRENT_UPDATE' }
      );
    }
    throw Object.assign(
      new Error(`Database commit failed (${res.status}): ${text.slice(0, 280)}`),
      { statusCode: res.status === 403 ? 403 : 502 }
    );
  }
}

export function buildCreateWrite(fb, relPath, data, serverTimeFields = []) {
  return {
    update: {
      name: `${fb.docsPrefix}/${relPath}`,
      fields: toFsFields(data),
    },
    currentDocument: { exists: false },
    updateTransforms: serverTimeFields.map((fieldPath) => ({
      fieldPath,
      setToServerValue: 'REQUEST_TIME',
    })),
  };
}

export function buildUpdateWrite(fb, relPath, data, serverTimeFields = [], expectedUpdateTime) {
  return {
    update: {
      name: `${fb.docsPrefix}/${relPath}`,
      fields: toFsFields(data),
    },
    updateMask: {
      fieldPaths: Object.keys(data),
    },
    currentDocument: expectedUpdateTime ? { updateTime: expectedUpdateTime } : { exists: true },
    updateTransforms: serverTimeFields.map((fieldPath) => ({
      fieldPath,
      setToServerValue: 'REQUEST_TIME',
    })),
  };
}

export function buildUpsertWrite(fb, relPath, data, serverTimeFields = []) {
  return {
    update: {
      name: `${fb.docsPrefix}/${relPath}`,
      fields: toFsFields(data),
    },
    updateTransforms: serverTimeFields.map((fieldPath) => ({
      fieldPath,
      setToServerValue: 'REQUEST_TIME',
    })),
  };
}

export function buildDeleteWrite(fb, relPath) {
  return { delete: `${fb.docsPrefix}/${relPath}` };
}

export async function fsQueryByUid(idToken, fb, parentRelPath, collectionId, uid) {
  const url = parentRelPath
    ? `${fb.baseUrl}/documents/${parentRelPath}:runQuery`
    : `${fb.baseUrl}/documents:runQuery`;
  const res = await fetchWithTimeout(
    url,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'uid' },
              op: 'EQUAL',
              value: { stringValue: uid },
            },
          },
          limit: 100,
        },
      }),
    },
    8000
  );
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw Object.assign(
      new Error(`Database query failed (${res.status}): ${text.slice(0, 220)}`),
      { statusCode: res.status === 403 ? 403 : 502 }
    );
  }
  const rows = await res.json();
  const out = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!row?.document?.name) continue;
    const parts = row.document.name.split('/');
    const id = parts[parts.length - 1] || '';
    if (!id) continue;
    out.push({ id, data: decodeFirestoreDocument(row.document) });
  }
  return out;
}

// =========================================================================
// HTML Escaping & Validation Helpers
// =========================================================================

export function escapeHtml(raw) {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function maskSecretValue(raw, last4) {
  const clean = String(raw || '').trim();
  const tail = last4 || (clean.length >= 4 ? clean.slice(-4) : '');
  if (!tail) return '';
  return `••••••••${tail}`;
}

export function isValidEmailAddress(email) {
  const clean = String(email || '').trim();
  return clean.length >= 5 && clean.length <= 254 && EMAIL_REGEX.test(clean) && !/[\r\n]/.test(clean);
}

export function isValidFromEmail(val) {
  const clean = String(val || '').trim();
  if (!clean || clean.length > 254 || /[\r\n]/.test(clean)) return false;
  if (isValidEmailAddress(clean)) return true;
  const match = clean.match(/^[^<>]{1,100}<([^<>]+)>$/);
  return Boolean(match && isValidEmailAddress(match[1].trim()));
}

export function isSafePublicSmtpHost(host) {
  const clean = String(host || '').trim().toLowerCase();
  if (!clean || clean.length > 160) return false;
  if (
    clean === 'localhost' ||
    clean === '127.0.0.1' ||
    clean === '0.0.0.0' ||
    clean === '::1' ||
    clean.endsWith('.local') ||
    clean.endsWith('.internal') ||
    /^10\./.test(clean) ||
    /^192\.168\./.test(clean) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(clean) ||
    /^169\.254\./.test(clean)
  ) {
    return false;
  }
  return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(clean);
}

export function isEvmAddress(addr) {
  return /^0x[a-fA-F0-9]{40}$/.test(String(addr || '').trim());
}

export function normalizeWhitelistNetwork(raw) {
  const clean = String(raw || '').trim().toUpperCase();
  if (clean === 'BEP20' || clean === 'USDT_BEP20') return 'BEP20';
  if (clean === 'POLYGON' || clean === 'USDT_POLYGON') return 'POLYGON';
  if (clean === 'TRC20' || clean === 'USDT_TRC20') return 'TRC20';
  if (clean === 'ERC20' || clean === 'USDT_ERC20') return 'ERC20';
  return null;
}

export function validateAndNormalizeUsdtAddress(network, rawAddress) {
  const clean = String(rawAddress || '').trim();
  if (network === 'BEP20' || network === 'POLYGON' || network === 'ERC20') {
    if (!isEvmAddress(clean)) {
      throw Object.assign(
        new Error(`${network} USDT requires a valid 42-character 0x... EVM wallet address.`),
        { statusCode: 400 }
      );
    }
    return clean;
  }
  if (!/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(clean)) {
    throw Object.assign(
      new Error('TRC-20 USDT requires a valid 34-character Tron wallet address starting with T.'),
      { statusCode: 400 }
    );
  }
  return clean;
}

export function addressesEqualForNetwork(network, a, b) {
  const ca = String(a || '').trim();
  const cb = String(b || '').trim();
  if (!ca || !cb) return false;
  if (network === 'TRC20') return ca === cb;
  return ca.toLowerCase() === cb.toLowerCase();
}

export function buildBrandedEmailHtml({ eyebrow = 'Alphatrdx Notification', heading = '', intro = '', rows = [] }) {
  const safeIntro = escapeHtml(intro).replace(/\n/g, '<br/>');
  const rowsHtml = Array.isArray(rows) && rows.length > 0
    ? `<table style="width:100%;border-collapse:collapse;margin:16px 0;background:#111B2E;border:1px solid #1E293B;border-radius:10px;overflow:hidden;">${rows
        .map(
          (r) =>
            `<tr><td style="padding:10px 14px;border-bottom:1px solid #1E293B;font-size:12px;color:#94A3B8;">${escapeHtml(
              r.label
            )}</td><td style="padding:10px 14px;border-bottom:1px solid #1E293B;font-size:12px;color:#F8FAFC;font-weight:600;text-align:right;">${escapeHtml(
              r.value
            )}</td></tr>`
        )
        .join('')}</table>`
    : '';

  return `<div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#0B111E;color:#F8FAFC;border-radius:14px;border:1px solid #1E293B;">
    <div style="font-size:11px;letter-spacing:1.2px;text-transform:uppercase;color:#34D399;font-weight:700;">${escapeHtml(eyebrow)}</div>
    <h2 style="margin:8px 0 12px;font-size:20px;color:#FFFFFF;">${escapeHtml(heading)}</h2>
    <p style="font-size:13px;color:#CBD5E1;line-height:1.6;">${safeIntro}</p>
    ${rowsHtml}
    <p style="font-size:11px;color:#64748B;margin-top:18px;">ALPHATRDX Security &amp; Treasury Desk · Never share OTP codes with anyone.</p>
  </div>`;
}

// =========================================================================
// Outbound Resend Email & Telegram Bot Helpers
// =========================================================================

export async function loadAdminNotificationSecrets(env, idToken, fb) {
  const [emailDoc, tgDoc] = idToken
    ? await Promise.all([
        fsGetDoc(idToken, fb, 'adminSecrets/emailConfig').catch(() => null),
        fsGetDoc(idToken, fb, 'adminSecrets/telegramConfig').catch(() => null),
      ])
    : [null, null];

  return {
    emailDoc: emailDoc || {},
    tgDoc: tgDoc || {},
    resendApiKey: String(emailDoc?.resendApiKey || '').trim() || readEnvClean(env?.RESEND_API_KEY),
    resendFromEmail:
      String(emailDoc?.resendFromEmail || '').trim() ||
      readEnvClean(env?.RESEND_FROM_EMAIL) ||
      DEFAULT_RESEND_FROM,
    telegramBotToken: String(tgDoc?.botToken || '').trim() || readEnvClean(env?.TELEGRAM_BOT_TOKEN),
    telegramChatId: String(tgDoc?.adminChatId || '').trim() || readEnvClean(env?.TELEGRAM_ADMIN_CHAT_ID),
  };
}

export async function sendResendEmail(env, secrets, { toEmail, subject, text, html }) {
  const apiKey = secrets?.resendApiKey || readEnvClean(env?.RESEND_API_KEY);
  const fromEmail = secrets?.resendFromEmail || readEnvClean(env?.RESEND_FROM_EMAIL) || DEFAULT_RESEND_FROM;
  if (!apiKey) {
    return {
      ok: false,
      providerUsed: 'none',
      errorMessage: 'RESEND_API_KEY is not configured in Cloudflare Workers or Super Admin vault.',
    };
  }
  if (!isValidEmailAddress(toEmail)) {
    return { ok: false, providerUsed: 'resend', errorMessage: 'Invalid recipient email address.' };
  }

  try {
    const res = await fetchWithTimeout(
      'https://api.resend.com/emails',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [toEmail],
          subject: String(subject || '').slice(0, 180),
          text: String(text || ''),
          ...(html ? { html } : {}),
        }),
      },
      8000
    );
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        providerUsed: 'resend',
        errorMessage: String(body?.message || body?.error || `Resend returned HTTP ${res.status}.`).slice(0, 220),
      };
    }
    return { ok: true, providerUsed: 'resend', id: String(body?.id || '') };
  } catch (err) {
    return {
      ok: false,
      providerUsed: 'resend',
      errorMessage: err instanceof Error ? err.message : 'Unable to reach Resend API.',
    };
  }
}

export async function sendTelegramAlert(env, secrets, htmlText) {
  const botToken = secrets?.telegramBotToken || readEnvClean(env?.TELEGRAM_BOT_TOKEN);
  const chatId = secrets?.telegramChatId || readEnvClean(env?.TELEGRAM_ADMIN_CHAT_ID);
  if (!botToken || !chatId || !BOT_TOKEN_REGEX.test(botToken) || !CHAT_ID_REGEX.test(chatId)) {
    return { ok: false, errorMessage: 'Telegram Bot credentials are not configured.' };
  }

  try {
    const res = await fetchWithTimeout(
      `https://api.telegram.org/bot${botToken}/sendMessage`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: String(htmlText || '').slice(0, 4000),
          parse_mode: 'HTML',
          disable_web_page_preview: true,
        }),
      },
      8000
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data?.ok !== true) {
      return {
        ok: false,
        errorMessage: String(data?.description || `Telegram HTTP ${res.status}`).replace(botToken, '[REDACTED]'),
      };
    }
    return { ok: true, messageId: String(data?.result?.message_id ?? '') };
  } catch (err) {
    return {
      ok: false,
      errorMessage: err instanceof Error ? err.message : 'Telegram request failed.',
    };
  }
}

export async function triggerEventNotifications(env, idToken, fb, payload) {
  const secrets = await loadAdminNotificationSecrets(env, idToken, fb);
  const {
    eventType,
    userEmail,
    userName = 'Valued Client',
    amountUsd,
    network = '',
    txHash = '',
    destinationAddress = '',
    reason = '',
    deviceSummary = '',
    sourceLabel = '',
  } = payload;

  const amtText = typeof amountUsd === 'number' && Number.isFinite(amountUsd) ? `$${amountUsd.toFixed(2)} USD` : '';
  const nowUtc = new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
  let subject = 'Alphatrdx Account Alert';
  let intro = 'There is a new update on your Alphatrdx account.';
  let tgLine = '';
  const rows = [];

  if (network) rows.push({ label: 'Network', value: network });
  if (amtText) rows.push({ label: 'Amount', value: amtText });
  if (destinationAddress) rows.push({ label: 'Destination', value: destinationAddress });
  if (txHash) rows.push({ label: 'Transaction', value: txHash });
  if (sourceLabel) rows.push({ label: 'Source', value: sourceLabel });
  if (reason) rows.push({ label: 'Note', value: reason });
  rows.push({ label: 'Time (UTC)', value: nowUtc });

  switch (eventType) {
    case 'welcome':
      subject = 'Welcome to Alphatrdx';
      intro = `Hello ${userName}, your Alphatrdx account is active. Enable 2FA and whitelist your payout wallet under Security Center.`;
      break;
    case 'deposit_submitted':
      subject = `Deposit Submitted${amtText ? `: ${amtText}` : ''}`;
      intro = `Hello ${userName}, your deposit request has been logged for review.`;
      tgLine = `💰 <b>Deposit Submitted</b>\nUser: ${escapeHtml(userName)} (${escapeHtml(userEmail)})\nAmount: <b>${escapeHtml(amtText || 'N/A')}</b>\nNetwork: ${escapeHtml(network || 'N/A')}`;
      break;
    case 'deposit_confirmed':
      subject = `Deposit Confirmed${amtText ? `: ${amtText}` : ''}`;
      intro = `Hello ${userName}, your deposit has been verified and credited to your Deposit Wallet.`;
      tgLine = `✅ <b>Deposit Confirmed</b>\nUser: ${escapeHtml(userName)} (${escapeHtml(userEmail)})\nAmount: <b>${escapeHtml(amtText || 'N/A')}</b>\nNetwork: ${escapeHtml(network || 'N/A')}\nTx: <code>${escapeHtml(txHash || '—')}</code>`;
      break;
    case 'withdrawal_requested':
      subject = `Withdrawal Request Queued${amtText ? `: ${amtText}` : ''}`;
      intro = `Hello ${userName}, your withdrawal request has been locked and queued for Super Admin approval.`;
      tgLine = `📤 <b>Withdrawal Requested</b>\nUser: ${escapeHtml(userName)} (${escapeHtml(userEmail)})\nAmount: <b>${escapeHtml(amtText || 'N/A')}</b>\nNetwork: ${escapeHtml(network || 'N/A')}\nTo: <code>${escapeHtml(destinationAddress || '—')}</code>`;
      break;
    case 'withdrawal_approved':
      subject = `Withdrawal Approved${amtText ? `: ${amtText}` : ''}`;
      intro = `Hello ${userName}, your withdrawal has been approved and processed.`;
      break;
    case 'withdrawal_rejected':
      subject = `Withdrawal Returned${amtText ? `: ${amtText}` : ''}`;
      intro = `Hello ${userName}, your withdrawal request was returned to your balance.${reason ? ` Reason: ${reason}` : ''}`;
      break;
    case 'kyc_submitted':
      subject = 'KYC Verification Submitted';
      intro = `Hello ${userName}, your identity verification documents are under review.`;
      tgLine = `🪪 <b>KYC Submitted</b>\nUser: ${escapeHtml(userName)} (${escapeHtml(userEmail)})`;
      break;
    case 'kyc_approved':
      subject = 'KYC Verification Approved';
      intro = `Hello ${userName}, your identity verification has been approved.`;
      break;
    case 'kyc_rejected':
      subject = 'KYC Verification Update Required';
      intro = `Hello ${userName}, your KYC submission needs attention.${reason ? ` Reason: ${reason}` : ''}`;
      break;
    case 'login_new_device':
      subject = 'New Device Sign-In Detected';
      intro = `Hello ${userName}, we detected a sign-in from a new device${deviceSummary ? ` (${deviceSummary})` : ''}.`;
      break;
    default:
      break;
  }

  const [emailResult, telegramResult] = await Promise.all([
    userEmail && isValidEmailAddress(userEmail)
      ? sendResendEmail(env, secrets, {
          toEmail: userEmail,
          subject,
          text: `${subject}\n\n${intro}\n${rows.map((r) => `${r.label}: ${r.value}`).join('\n')}`,
          html: buildBrandedEmailHtml({ eyebrow: 'Alphatrdx Alert', heading: subject, intro, rows }),
        })
      : Promise.resolve({ ok: false, providerUsed: 'none' }),
    tgLine && secrets.tgDoc?.enabled !== false
      ? sendTelegramAlert(env, secrets, tgLine)
      : Promise.resolve({ ok: false }),
  ]);

  return {
    emailSent: Boolean(emailResult?.ok),
    emailProvider: emailResult?.providerUsed || 'none',
    telegramSent: Boolean(telegramResult?.ok),
  };
}
