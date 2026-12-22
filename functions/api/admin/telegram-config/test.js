import appletFirebaseConfig from '../../../../firebase-applet-config.json';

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

function readEnvOrFallback(envVal, fallbackVal) {
  const cleanEnv = typeof envVal === 'string' ? envVal.trim() : '';
  if (cleanEnv && !isPlaceholder(cleanEnv)) return cleanEnv;
  return typeof fallbackVal === 'string' ? fallbackVal.trim() : '';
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
  const rawDb = readEnvOrFallback(
    env?.FIREBASE_DATABASE_ID ||
      env?.VITE_FIREBASE_DATABASE_ID ||
      env?.VITE_FIREBASE_FIRESTORE_DATABASE_ID,
    ''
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
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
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

function escapeHtml(raw) {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function maskChatId(raw) {
  const clean = String(raw || '').trim();
  if (clean.length <= 4) return '****';
  return `${clean.slice(0, 2)}••••${clean.slice(-3)}`;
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

async function verifySuperAdmin(idToken, env, fb) {
  if (!fb.apiKey) {
    throw Object.assign(new Error('Firebase API key is not configured on the edge function.'), {
      statusCode: 500,
      code: 'FIREBASE_CONFIG_MISSING',
    });
  }

  const lookupRes = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(fb.apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    }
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
    throw Object.assign(new Error('Super Admin email must be verified before sending test alerts.'), {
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
    const adminDocRes = await fetch(adminDocUrl, {
      method: 'GET',
      headers: { Authorization: `Bearer ${idToken}` },
    });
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

async function fetchTelegramSecretConfig(idToken, fb) {
  const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    fb.projectId
  )}/databases/${encodeURIComponent(fb.databaseId)}/documents/adminSecrets/telegramConfig`;

  const res = await fetch(docUrl, {
    method: 'GET',
    headers: { Authorization: `Bearer ${idToken}` },
  });

  if (!res.ok) {
    return {};
  }

  const docJson = await res.json().catch(() => ({}));
  return decodeFirestoreDocument(docJson);
}

async function writeSanitizedAuditLog(idToken, fb, caller, details, messageId) {
  try {
    const audId = `aud_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    const docName = `projects/${fb.projectId}/databases/${fb.databaseId}/documents/auditLogs/${audId}`;
    const commitUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      fb.projectId
    )}/databases/${encodeURIComponent(fb.databaseId)}/documents:commit`;

    await fetch(commitUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        writes: [
          {
            update: {
              name: docName,
              fields: {
                actorUid: { stringValue: caller.uid },
                actorEmail: { stringValue: caller.email },
                actorRole: { stringValue: 'admin' },
                eventType: { stringValue: 'TELEGRAM_TEST_SENT' },
                targetUid: { stringValue: caller.uid },
                network: { stringValue: 'TELEGRAM_BOT' },
                txHash: { stringValue: String(messageId || '').slice(0, 120) },
                amountUsd: { doubleValue: 0 },
                details: { stringValue: String(details || '').slice(0, 490) },
              },
            },
            updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
            currentDocument: { exists: false },
          },
        ],
      }),
    });
  } catch {
    // Non-blocking audit log write
  }
}

export const onRequestOptions = async (context) => {
  return new Response(null, {
    status: 204,
    headers: buildCorsHeaders(context.request, context.env),
  });
};

export const onRequestPost = async (context) => {
  const { request, env } = context;

  try {
    const authHeader = request.headers.get('Authorization') || '';
    const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!bearerMatch || !bearerMatch[1].trim()) {
      return jsonResponse(request, env, 401, {
        ok: false,
        error: 'Missing Authorization Bearer token.',
        code: 'MISSING_AUTH_TOKEN',
      });
    }
    const idToken = bearerMatch[1].trim();
    const fb = resolveFirebaseSettings(env);

    // 1. Verify Firebase ID Token & Super Admin privileges
    const caller = await verifySuperAdmin(idToken, env, fb);

    // 2. Load Telegram config (Firestore primary, Cloudflare env fallback)
    const dbConfig = await fetchTelegramSecretConfig(idToken, fb);
    const botToken =
      String(dbConfig.botToken || '').trim() || readEnvOrFallback(env?.TELEGRAM_BOT_TOKEN, '');
    const adminChatId =
      String(dbConfig.adminChatId || '').trim() ||
      readEnvOrFallback(env?.TELEGRAM_ADMIN_CHAT_ID, '');

    if (!botToken || !adminChatId) {
      return jsonResponse(request, env, 400, {
        ok: false,
        error:
          'Telegram Bot Token or Admin Chat ID is not configured yet. Save them above or set TELEGRAM_BOT_TOKEN and TELEGRAM_ADMIN_CHAT_ID in Cloudflare Pages environment variables.',
        code: 'TELEGRAM_CONFIG_MISSING',
      });
    }

    if (!BOT_TOKEN_REGEX.test(botToken)) {
      return jsonResponse(request, env, 400, {
        ok: false,
        error: 'Saved Telegram Bot Token format is invalid. Please update it from @BotFather.',
        code: 'INVALID_TELEGRAM_TOKEN',
      });
    }

    if (!CHAT_ID_REGEX.test(adminChatId)) {
      return jsonResponse(request, env, 400, {
        ok: false,
        error: 'Saved Telegram Admin Chat ID must be numeric (e.g. 123456789 or -1001234567890).',
        code: 'INVALID_TELEGRAM_CHAT_ID',
      });
    }

    // 3. Send test alert via official Telegram Bot API
    const nowUtc = new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
    const messageText =
      `✅ <b>ALPHATRDX Admin Bot Connected!</b>\n` +
      `Triggered by: <b>${escapeHtml(caller.email)}</b>\n` +
      `Time: ${escapeHtml(nowUtc)}\n` +
      `You will now receive instant alerts for deposits, KYC submissions, and withdrawal requests.`;

    const tgRes = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: adminChatId,
        text: messageText,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      }),
    });

    const tgData = await tgRes.json().catch(() => ({}));
    if (!tgRes.ok || tgData?.ok !== true) {
      const safeDesc = String(tgData?.description || `Telegram API error (HTTP ${tgRes.status}).`)
        .replace(botToken, '[REDACTED]')
        .slice(0, 220);
      return jsonResponse(request, env, 400, {
        ok: false,
        error: safeDesc,
        code: 'TELEGRAM_TEST_FAILED',
      });
    }

    const messageId =
      tgData?.result?.message_id !== undefined ? String(tgData.result.message_id) : '';
    await writeSanitizedAuditLog(
      idToken,
      fb,
      caller,
      `Sent Telegram Admin Bot test alert to Chat ID ${maskChatId(adminChatId)} via Cloudflare Pages Function.`,
      messageId
    );

    return jsonResponse(request, env, 200, {
      ok: true,
      messageId,
      message: `Telegram test alert delivered successfully${messageId ? ` (Message #${messageId})` : ''}.`,
    });
  } catch (err) {
    const statusCode =
      typeof err === 'object' && err !== null && typeof err.statusCode === 'number'
        ? err.statusCode
        : 500;
    const code =
      typeof err === 'object' && err !== null && typeof err.code === 'string'
        ? err.code
        : 'TELEGRAM_TEST_ERROR';
    const message =
      err instanceof Error ? err.message : 'Unable to send Telegram test alert.';

    return jsonResponse(request, env, statusCode, {
      ok: false,
      error: message,
      code,
    });
  }
};
