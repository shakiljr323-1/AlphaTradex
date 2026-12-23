import appletFirebaseConfig from '../../../firebase-applet-config.json';

const DEFAULT_SUPER_ADMIN_EMAIL = 'alphatrdx@gmail.com';
const BOT_TOKEN_REGEX = /^[0-9]{5,15}:[A-Za-z0-9_-]{20,100}$/;
const CHAT_ID_REGEX = /^-?[0-9]{4,24}$/;

function isPlaceholder(val) {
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

function readEnvClean(envVal) {
  const cleanEnv = typeof envVal === 'string' ? envVal.trim() : '';
  return cleanEnv && !isPlaceholder(cleanEnv) ? cleanEnv : '';
}

function readEnvOrFallback(envVal, fallbackVal) {
  return readEnvClean(envVal) || (typeof fallbackVal === 'string' ? fallbackVal.trim() : '');
}

function resolveFirebaseSettings(env) {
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

  return { projectId, apiKey, databaseId };
}

function resolveAllowedOrigin(request, env) {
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

function buildCorsHeaders(request, env) {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    Vary: 'Origin',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  };
  const allowedOrigin = resolveAllowedOrigin(request, env);
  if (allowedOrigin) {
    headers['Access-Control-Allow-Origin'] = allowedOrigin;
  }
  return headers;
}

function jsonResponse(request, env, status, payload) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: buildCorsHeaders(request, env),
  });
}

function decodeFirestoreValue(val) {
  if (!val || typeof val !== 'object') return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('booleanValue' in val) return val.booleanValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('nullValue' in val) return null;
  return undefined;
}

function decodeFirestoreDocument(docJson) {
  const out = {};
  const fields = docJson?.fields;
  if (!fields || typeof fields !== 'object') return out;
  for (const [key, val] of Object.entries(fields)) {
    out[key] = decodeFirestoreValue(val);
  }
  return out;
}

function sourceOf(hasEnv, hasDb) {
  if (hasEnv && hasDb) return 'both';
  if (hasDb) return 'database';
  if (hasEnv) return 'env';
  return 'none';
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 5000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function verifySuperAdmin(idToken, env, fb) {
  if (!fb.apiKey) {
    throw Object.assign(new Error('Firebase API key is not configured on the edge function.'), {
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
  if (user.emailVerified !== true) {
    throw Object.assign(new Error('Super Admin email must be verified before viewing health checks.'), {
      statusCode: 403,
      code: 'EMAIL_NOT_VERIFIED',
    });
  }

  const primaryAdminEmail = readEnvOrFallback(env?.SUPER_ADMIN_EMAIL, DEFAULT_SUPER_ADMIN_EMAIL).toLowerCase();
  let isAdmin = email.toLowerCase() === primaryAdminEmail;

  if (!isAdmin) {
    const adminDocUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      fb.projectId
    )}/databases/${encodeURIComponent(fb.databaseId)}/documents/admins/${encodeURIComponent(
      user.localId
    )}`;
    const adminDocRes = await fetchWithTimeout(
      adminDocUrl,
      { method: 'GET', headers: { Authorization: `Bearer ${idToken}` } },
      5000
    );
    if (adminDocRes.ok) {
      isAdmin = true;
    }
  }

  if (!isAdmin) {
    throw Object.assign(new Error('Forbidden: Super Admin privileges required.'), {
      statusCode: 403,
      code: 'SUPER_ADMIN_REQUIRED',
    });
  }

  return { uid: user.localId, email };
}

async function fetchSecretDoc(idToken, fb, docName) {
  const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    fb.projectId
  )}/databases/${encodeURIComponent(fb.databaseId)}/documents/adminSecrets/${encodeURIComponent(
    docName
  )}`;
  const res = await fetchWithTimeout(
    docUrl,
    { method: 'GET', headers: { Authorization: `Bearer ${idToken}` } },
    5000
  );
  if (!res.ok) return {};
  const json = await res.json().catch(() => ({}));
  return decodeFirestoreDocument(json);
}

export const onRequestOptions = async (context) => {
  return new Response(null, {
    status: 204,
    headers: buildCorsHeaders(context.request, context.env),
  });
};

export const onRequestGet = async (context) => {
  const { request, env } = context;

  try {
    const authHeader = request.headers.get('Authorization') || '';
    const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!bearerMatch || !bearerMatch[1].trim()) {
      return jsonResponse(request, env, 401, {
        error: 'Missing Authorization Bearer token.',
        code: 'MISSING_AUTH_TOKEN',
      });
    }
    const idToken = bearerMatch[1].trim();
    const fb = resolveFirebaseSettings(env);
    await verifySuperAdmin(idToken, env, fb);

    const [emailDoc, tgDoc] = await Promise.all([
      fetchSecretDoc(idToken, fb, 'emailConfig').catch(() => ({})),
      fetchSecretDoc(idToken, fb, 'telegramConfig').catch(() => ({})),
    ]);

    const envResendKey = readEnvClean(env?.RESEND_API_KEY);
    const dbResendKey = String(emailDoc.resendApiKey || '').trim();
    const resendKey = dbResendKey || envResendKey;

    const envResendFrom = readEnvClean(env?.RESEND_FROM_EMAIL);
    const dbResendFrom = String(emailDoc.resendFromEmail || '').trim();

    const envSmtpHost = readEnvClean(env?.SMTP_HOST);
    const dbSmtpHost = String(emailDoc.smtpHost || '').trim();
    const envSmtpUser = readEnvClean(env?.SMTP_USER);
    const dbSmtpUser = String(emailDoc.smtpUser || '').trim();
    const envSmtpPass = readEnvClean(env?.SMTP_PASS);
    const dbSmtpPass = String(emailDoc.smtpPass || '').trim();
    const envSmtpFrom = readEnvClean(env?.SMTP_FROM_EMAIL);
    const dbSmtpFrom = String(emailDoc.smtpFromEmail || '').trim();

    const envTgToken = readEnvClean(env?.TELEGRAM_BOT_TOKEN);
    const dbTgToken = String(tgDoc.botToken || '').trim();
    const tgToken = dbTgToken || envTgToken;

    const envTgChatId = readEnvClean(env?.TELEGRAM_ADMIN_CHAT_ID);
    const dbTgChatId = String(tgDoc.adminChatId || '').trim();
    const tgChatId = dbTgChatId || envTgChatId;

    const geminiKey = readEnvClean(env?.GEMINI_API_KEY);
    const totpKey = readEnvClean(env?.TOTP_ENCRYPTION_KEY);
    const superAdminEmail = readEnvClean(env?.SUPER_ADMIN_EMAIL);

    // Live non-destructive verification probes (never return secret values)
    const [resendProbe, tgProbe, phoneProbe] = await Promise.all([
      (async () => {
        if (!resendKey) return { ok: false, state: 'skipped' };
        try {
          const r = await fetchWithTimeout(
            'https://api.resend.com/domains',
            { headers: { Authorization: `Bearer ${resendKey}` } },
            5000
          );
          if (r.ok) return { ok: true, state: 'full_access' };
          const body = await r.json().catch(() => ({}));
          if (body?.name === 'restricted_api_key') return { ok: true, state: 'send_only' };
          return { ok: false, state: `http_${r.status}` };
        } catch {
          return { ok: false, state: 'unreachable' };
        }
      })(),
      (async () => {
        if (!tgToken || !BOT_TOKEN_REGEX.test(tgToken)) return { ok: false, state: 'skipped' };
        try {
          const r = await fetchWithTimeout(
            `https://api.telegram.org/bot${tgToken}/getMe`,
            {},
            5000
          );
          const body = await r.json().catch(() => ({}));
          if (r.ok && body?.ok === true) {
            return { ok: true, state: 'connected', username: String(body?.result?.username || '') };
          }
          return { ok: false, state: 'unauthorized' };
        } catch {
          return { ok: false, state: 'unreachable' };
        }
      })(),
      (async () => {
        if (!fb.apiKey) return { ok: false, state: 'skipped' };
        try {
          const r = await fetchWithTimeout(
            `https://identitytoolkit.googleapis.com/v1/accounts:sendVerificationCode?key=${encodeURIComponent(
              fb.apiKey
            )}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                phoneNumber: '+8801711000000',
                recaptchaToken: 'health_check_dry_run',
              }),
            },
            5000
          );
          const body = await r.json().catch(() => ({}));
          const msg = String(body?.error?.message || '');
          if (/SMS unable to be sent until this region enabled/i.test(msg)) {
            return { ok: false, state: 'region_disabled' };
          }
          if (/BILLING_NOT_ENABLED/i.test(msg)) {
            return { ok: false, state: 'billing_disabled' };
          }
          if (/OPERATION_NOT_ALLOWED/i.test(msg)) {
            return { ok: false, state: 'provider_disabled' };
          }
          return { ok: true, state: 'enabled' };
        } catch {
          return { ok: false, state: 'unreachable' };
        }
      })(),
    ]);

    const smtpAllSet = Boolean((envSmtpHost || dbSmtpHost) && (envSmtpUser || dbSmtpUser) && (envSmtpPass || dbSmtpPass));
    const smtpAnySet = Boolean(envSmtpHost || dbSmtpHost || envSmtpUser || dbSmtpUser || envSmtpPass || dbSmtpPass);

    const items = [
      {
        key: 'RESEND_API_KEY',
        label: 'Resend API Key',
        category: 'email',
        required: !smtpAllSet,
        status: !resendKey ? 'missing' : resendProbe.ok ? 'ok' : 'warning',
        source: sourceOf(Boolean(envResendKey), Boolean(dbResendKey)),
        checkedLive: Boolean(resendKey),
        summary: !resendKey
          ? 'Not set in Cloudflare env or Firestore vault.'
          : resendProbe.state === 'send_only'
          ? 'Live & verified (send-only permission).'
          : resendProbe.state === 'full_access'
          ? 'Live & verified (full domain + send access).'
          : resendProbe.state === 'unreachable'
          ? 'Configured, but Resend API timed out.'
          : 'Configured, but Resend rejected this key.',
        fixHint:
          'Add RESEND_API_KEY as an encrypted secret in Cloudflare Pages -> Settings -> Environment variables, or save it in Super Admin -> Integration & Notifications.',
      },
      {
        key: 'RESEND_FROM_EMAIL',
        label: 'Resend Sender Address',
        category: 'email',
        required: false,
        status: envResendFrom || dbResendFrom ? 'ok' : 'warning',
        source: envResendFrom || dbResendFrom ? sourceOf(Boolean(envResendFrom), Boolean(dbResendFrom)) : 'default',
        summary:
          envResendFrom || dbResendFrom
            ? 'Custom verified sender address configured.'
            : 'Using onboarding@resend.dev (restricted to account owner).',
        fixHint: 'Verify alphatrdx.com in Resend Dashboard and set RESEND_FROM_EMAIL to ALPHATRDX <no-reply@alphatrdx.com>.',
      },
      {
        key: 'SMTP_CONFIG',
        label: 'Company Mail (SMTP)',
        category: 'email',
        required: false,
        status: smtpAllSet ? 'warning' : smtpAnySet ? 'warning' : 'info',
        source: sourceOf(Boolean(envSmtpHost && envSmtpUser && envSmtpPass), Boolean(dbSmtpHost && dbSmtpUser && dbSmtpPass)),
        summary: smtpAllSet
          ? 'SMTP fields saved, note Cloudflare Pages cannot open raw TCP SMTP ports (use Resend API on edge).'
          : smtpAnySet
          ? 'Partial SMTP fields detected (SMTP_HOST, SMTP_USER, or SMTP_PASS missing).'
          : 'Optional backup not configured (Resend API is recommended on Cloudflare).',
        fixHint: 'On Cloudflare Pages, use Resend API for outbound mail; SMTP works only on Node/Express servers.',
      },
      {
        key: 'SMTP_FROM_EMAIL',
        label: 'SMTP Sender Header',
        category: 'email',
        required: false,
        status: envSmtpFrom || dbSmtpFrom ? 'ok' : 'info',
        source: sourceOf(Boolean(envSmtpFrom), Boolean(dbSmtpFrom)),
        summary: envSmtpFrom || dbSmtpFrom ? 'Custom SMTP sender header set.' : 'Optional when using Resend API.',
        fixHint: 'Set SMTP_FROM_EMAIL if you run the Node/Express SMTP server.',
      },
      {
        key: 'TELEGRAM_BOT_TOKEN',
        label: 'Telegram Bot Token',
        category: 'telegram',
        required: true,
        status: !tgToken
          ? 'missing'
          : !BOT_TOKEN_REGEX.test(tgToken)
          ? 'warning'
          : tgProbe.ok
          ? 'ok'
          : 'warning',
        source: sourceOf(Boolean(envTgToken), Boolean(dbTgToken)),
        checkedLive: Boolean(tgToken && BOT_TOKEN_REGEX.test(tgToken)),
        summary: !tgToken
          ? 'Missing in Cloudflare env and Firestore vault.'
          : !BOT_TOKEN_REGEX.test(tgToken)
          ? 'Token format looks invalid (expected digits:secret from @BotFather).'
          : tgProbe.ok
          ? `Connected to Telegram${tgProbe.username ? ` (@${tgProbe.username})` : ''}.`
          : tgProbe.state === 'unreachable'
          ? 'Token saved, but Telegram API timed out.'
          : 'Token rejected by Telegram API (check @BotFather).',
        fixHint: 'Create or copy a token from @BotFather and save it in Cloudflare env or Super Admin -> Telegram Credentials.',
      },
      {
        key: 'TELEGRAM_ADMIN_CHAT_ID',
        label: 'Telegram Admin Chat ID',
        category: 'telegram',
        required: true,
        status: !tgChatId ? 'missing' : CHAT_ID_REGEX.test(tgChatId) ? 'ok' : 'warning',
        source: sourceOf(Boolean(envTgChatId), Boolean(dbTgChatId)),
        summary: !tgChatId
          ? 'Missing numeric Chat or Channel ID.'
          : CHAT_ID_REGEX.test(tgChatId)
          ? 'Numeric Chat/Channel ID configured.'
          : 'Chat ID format should be numeric (e.g. -1001234567890).',
        fixHint: 'Add your numeric Telegram user or channel ID as TELEGRAM_ADMIN_CHAT_ID.',
      },
      {
        key: 'FIREBASE_PHONE_SMS',
        label: 'Firebase Phone SMS (+880)',
        category: 'auth',
        required: false,
        status: phoneProbe.ok ? 'ok' : phoneProbe.state === 'unreachable' ? 'warning' : 'missing',
        source: 'live',
        checkedLive: true,
        summary: phoneProbe.ok
          ? 'Phone Auth SMS region enabled and reachable.'
          : phoneProbe.state === 'region_disabled'
          ? 'Blocked: SMS region policy for +880 is disabled in Firebase Console.'
          : phoneProbe.state === 'billing_disabled'
          ? 'Blocked: Firebase Blaze billing plan is required for live SMS.'
          : phoneProbe.state === 'provider_disabled'
          ? 'Blocked: Phone Sign-In provider is disabled in Firebase.'
          : 'Could not verify Firebase Phone Auth status.',
        fixHint: 'Open Firebase Console -> Authentication -> Settings -> SMS region policy and allow Bangladesh (+880).',
      },
      {
        key: 'EDGE_FUNCTIONS_RUNTIME',
        label: 'Cloudflare Pages Functions',
        category: 'auth',
        required: true,
        status: 'ok',
        source: 'live',
        checkedLive: true,
        summary: 'Edge API (/api/admin/env-health) is active and responding.',
        fixHint: 'Keep deploying from the repo root with /functions enabled.',
      },
      {
        key: 'GEMINI_API_KEY',
        label: 'Gemini AI API Key',
        category: 'optional',
        required: false,
        status: geminiKey ? 'ok' : 'info',
        source: geminiKey ? 'env' : 'none',
        summary: geminiKey ? 'Configured on edge environment.' : 'Optional — only needed for AI server routes.',
        fixHint: 'Set GEMINI_API_KEY in server/Cloudflare secrets if using AI generation endpoints.',
      },
      {
        key: 'TOTP_ENCRYPTION_KEY',
        label: '2FA Secret Encryption Key',
        category: 'optional',
        required: false,
        status: totpKey && totpKey.length >= 32 ? 'ok' : totpKey ? 'warning' : 'info',
        source: totpKey ? 'env' : 'none',
        summary:
          totpKey && totpKey.length >= 32
            ? '32+ character encryption key active.'
            : totpKey
            ? 'Set, but shorter than the recommended 32 characters.'
            : 'Optional — recommended for encrypting server-stored 2FA secrets.',
        fixHint: 'Generate a random 32+ character string and set TOTP_ENCRYPTION_KEY in encrypted environment secrets.',
      },
      {
        key: 'SUPER_ADMIN_EMAIL',
        label: 'Primary Super Admin Email',
        category: 'optional',
        required: false,
        status: 'ok',
        source: superAdminEmail ? 'env' : 'default',
        summary: superAdminEmail ? 'Custom env override active.' : `Using default (${DEFAULT_SUPER_ADMIN_EMAIL}).`,
        fixHint: 'Optional override for the primary Super Admin email.',
      },
    ];

    const readyCount = items.filter((i) => i.status === 'ok').length;
    const warningCount = items.filter((i) => i.status === 'warning').length;
    const missingCount = items.filter((i) => i.status === 'missing').length;
    const criticalMissing = items.filter((i) => i.required && i.status === 'missing').map((i) => i.key);
    const overallStatus =
      criticalMissing.length > 0 ? 'critical' : warningCount > 0 || missingCount > 0 ? 'degraded' : 'healthy';

    const missingTemplateKeys = items
      .filter((i) => i.status === 'missing' && i.key !== 'FIREBASE_PHONE_SMS' && i.key !== 'EDGE_FUNCTIONS_RUNTIME')
      .map((i) => (i.key === 'SMTP_CONFIG' ? 'SMTP_HOST=\nSMTP_PORT=587\nSMTP_SECURE=false\nSMTP_USER=\nSMTP_PASS=' : `${i.key}=`));

    return jsonResponse(request, env, 200, {
      checkedAtIso: new Date().toISOString(),
      runtime: 'cloudflare-pages',
      overallStatus,
      summary: {
        readyCount,
        warningCount,
        missingCount,
        totalCount: items.length,
        criticalMissing,
      },
      items,
      missingEnvTemplate: missingTemplateKeys.join('\n'),
    });
  } catch (err) {
    const statusCode =
      typeof err === 'object' && err !== null && typeof err.statusCode === 'number'
        ? err.statusCode
        : 500;
    const code =
      typeof err === 'object' && err !== null && typeof err.code === 'string'
        ? err.code
        : 'ENV_HEALTH_ERROR';
    const message =
      err instanceof Error ? err.message : 'Unable to run environment health check.';
    return jsonResponse(request, env, statusCode, { error: message, code });
  }
};
