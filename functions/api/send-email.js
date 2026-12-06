import appletFirebaseConfig from '../../firebase-applet-config.json';

const DEFAULT_SUPER_ADMIN_EMAIL = 'alphatrdx@gmail.com';
const DEFAULT_FROM_EMAIL = 'ALPHATRDX Security <onboarding@resend.dev>';
const EMAIL_REGEX = /^[^\s@<>()[\]\\,;:"']+@[^\s@<>()[\]\\,;:"']+\.[^\s@<>()[\]\\,;:"']{2,}$/;
const MAX_RECIPIENTS = 10;
const MAX_HTML_BYTES = 100000;
const MAX_TEXT_BYTES = 20000;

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

  if (allowedOrigins.has(origin)) {
    return origin;
  }
  return null;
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

function isValidEmailAddress(email) {
  const clean = String(email || '').trim();
  return clean.length >= 5 && clean.length <= 254 && !/[\r\n]/.test(clean) && EMAIL_REGEX.test(clean);
}

function isValidFromEmail(raw) {
  const clean = String(raw || '').trim();
  if (!clean || clean.length > 254 || /[\r\n]/.test(clean)) return false;
  const angleMatch = clean.match(/^[^<>]{1,120}<([^<>]+)>$/);
  if (angleMatch) {
    return isValidEmailAddress(angleMatch[1].trim());
  }
  return isValidEmailAddress(clean);
}

function normalizeRecipients(rawTo, rawToEmail, fallbackEmail) {
  const source = rawTo !== undefined ? rawTo : rawToEmail;
  if (source === undefined || source === null || source === '') {
    return fallbackEmail && isValidEmailAddress(fallbackEmail) ? [fallbackEmail] : [];
  }

  const list = Array.isArray(source) ? source : [source];
  const unique = [];
  const seen = new Set();

  for (const item of list) {
    if (typeof item !== 'string') return null;
    const clean = item.trim();
    if (!isValidEmailAddress(clean)) return null;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(clean);
    }
    if (unique.length > MAX_RECIPIENTS) return null;
  }

  return unique;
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
  const emailVerified = user.emailVerified === true;
  if (!emailVerified) {
    throw Object.assign(new Error('Super Admin email must be verified before sending live emails.'), {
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

async function fetchEmailSecretConfig(idToken, fb) {
  const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    fb.projectId
  )}/databases/${encodeURIComponent(fb.databaseId)}/documents/adminSecrets/emailConfig`;

  const res = await fetch(docUrl, {
    method: 'GET',
    headers: { Authorization: `Bearer ${idToken}` },
  });

  if (res.status === 404) {
    return {};
  }
  if (!res.ok) {
    return {};
  }

  const docJson = await res.json().catch(() => ({}));
  return decodeFirestoreDocument(docJson);
}

function buildBrandedTestHtml({ heading, intro, rows, customMessage }) {
  const safeRows = rows
    .map(
      (row) => `
      <tr>
        <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:12px;font-weight:700;color:#475569;width:36%;">${escapeHtml(
          row.label
        )}</td>
        <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:12px;color:#0f172a;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">${escapeHtml(
          row.value
        )}</td>
      </tr>`
    )
    .join('');

  const customBlock = customMessage
    ? `<div style="margin-top:16px;padding:14px 16px;border-radius:10px;background:#f8fafc;border:1px solid #e2e8f0;font-size:13px;line-height:1.6;color:#1e293b;white-space:pre-line;">${escapeHtml(
        customMessage
      )}</div>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:24px;background:#0b1120;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <div style="max-width:580px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
    <div style="background:linear-gradient(135deg,#0b1120 0%,#10203a 100%);padding:24px 28px;color:#ffffff;">
      <div style="font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#34d399;">ALPHATRDX Email &amp; Security Engine</div>
      <h1 style="margin:8px 0 0;font-size:20px;line-height:1.3;font-weight:700;">${escapeHtml(heading)}</h1>
    </div>
    <div style="padding:24px 28px;">
      <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#334155;">${escapeHtml(intro)}</p>
      <table style="width:100%;border-collapse:collapse;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;">
        ${safeRows}
      </table>
      ${customBlock}
      <p style="margin:20px 0 0;font-size:11px;color:#64748b;">
        Sent securely via ALPHATRDX Cloudflare Pages Function &amp; Resend API.
      </p>
    </div>
  </div>
</body>
</html>`;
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
                eventType: { stringValue: 'EMAIL_API_TEST_SENT' },
                targetUid: { stringValue: caller.uid },
                network: { stringValue: 'RESEND' },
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
    // Non-fatal: never fail email delivery confirmation due to audit log write
  }
}

export async function onRequestOptions(context) {
  return new Response(null, {
    status: 204,
    headers: buildCorsHeaders(context.request, context.env),
  });
}

export async function onRequestPost(context) {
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

    // 1. Verify Firebase ID Token & Super Admin status
    const caller = await verifySuperAdmin(idToken, env, fb);

    // 2. Parse & validate request body
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return jsonResponse(request, env, 400, {
        ok: false,
        error: 'Invalid JSON request payload.',
        code: 'INVALID_JSON',
      });
    }

    const recipients = normalizeRecipients(body.to, body.toEmail, caller.email);
    if (!recipients || recipients.length === 0) {
      return jsonResponse(request, env, 400, {
        ok: false,
        error: `Invalid recipient email address ("to" must be a valid email or array of up to ${MAX_RECIPIENTS} emails).`,
        code: 'INVALID_RECIPIENT_EMAIL',
      });
    }

    const forceProvider =
      body.forceProvider === 'smtp' || body.forceProvider === 'resend'
        ? body.forceProvider
        : undefined;

    if (forceProvider === 'smtp') {
      return jsonResponse(request, env, 400, {
        ok: false,
        error:
          'Cloudflare Pages serverless functions cannot open raw TCP SMTP sockets (ports 465/587). Select "Resend API" or "Auto" with your RESEND_API_KEY configured to send live emails from Cloudflare Pages.',
        code: 'SMTP_UNSUPPORTED_ON_EDGE',
        providerUsed: 'smtp',
      });
    }

    // 3. Resolve Resend API key from context.env.RESEND_API_KEY, saved Firestore adminSecrets/emailConfig, or authenticated request payload
    const envResendKey = readEnvOrFallback(env?.RESEND_API_KEY, '');
    const dbConfig = await fetchEmailSecretConfig(idToken, fb);
    const dbResendKey = String(dbConfig.resendApiKey || '').trim();
    const payloadRawKey =
      typeof body.resendApiKey === 'string'
        ? body.resendApiKey.trim()
        : typeof body.apiKey === 'string'
        ? body.apiKey.trim()
        : '';
    const payloadResendKey =
      payloadRawKey && payloadRawKey.length <= 256 && !/[\r\n]/.test(payloadRawKey)
        ? payloadRawKey
        : '';

    const resendApiKey = envResendKey || dbResendKey || payloadResendKey;
    if (!resendApiKey) {
      return jsonResponse(request, env, 400, {
        ok: false,
        error:
          'RESEND_API_KEY is not configured. Set RESEND_API_KEY in Cloudflare Pages environment variables, save it in Super Admin email settings, or pass it in the authenticated request payload.',
        code: 'RESEND_API_KEY_MISSING',
        providerUsed: 'resend',
      });
    }

    // 4. Resolve and validate sender ("from")
    const requestedFrom = typeof body.from === 'string' ? body.from.trim() : '';
    if (requestedFrom && !isValidFromEmail(requestedFrom)) {
      return jsonResponse(request, env, 400, {
        ok: false,
        error: 'Invalid "from" email address format.',
        code: 'INVALID_FROM_EMAIL',
      });
    }
    const candidateFrom =
      requestedFrom ||
      String(dbConfig.resendFromEmail || '').trim() ||
      readEnvOrFallback(env?.RESEND_FROM_EMAIL, '') ||
      DEFAULT_FROM_EMAIL;
    const fromEmail = isValidFromEmail(candidateFrom) ? candidateFrom : DEFAULT_FROM_EMAIL;

    // 5. Resolve subject, html, and text bodies
    const sentAtIso = new Date().toISOString();
    const subject =
      typeof body.subject === 'string' && body.subject.trim()
        ? body.subject.replace(/[\r\n]+/g, ' ').trim().slice(0, 200)
        : 'ALPHATRDX Super Admin — Live Email Delivery Confirmation';

    const rawHtml = typeof body.html === 'string' ? body.html.trim() : '';
    const rawText = typeof body.text === 'string' ? body.text.trim() : '';

    if (rawHtml.length > MAX_HTML_BYTES) {
      return jsonResponse(request, env, 400, {
        ok: false,
        error: `HTML body exceeds maximum size of ${MAX_HTML_BYTES} characters.`,
        code: 'HTML_TOO_LARGE',
      });
    }
    if (rawText.length > MAX_TEXT_BYTES) {
      return jsonResponse(request, env, 400, {
        ok: false,
        error: `Text body exceeds maximum size of ${MAX_TEXT_BYTES} characters.`,
        code: 'TEXT_TOO_LARGE',
      });
    }

    const resendPayload = {
      from: fromEmail,
      to: recipients,
      subject,
    };

    if (rawHtml) {
      resendPayload.html = rawHtml;
      if (rawText) {
        resendPayload.text = rawText;
      }
    } else if (rawText) {
      resendPayload.text = rawText;
      resendPayload.html = buildBrandedTestHtml({
        heading: subject,
        intro: 'This message was dispatched securely from the ALPHATRDX Super Admin Desk.',
        rows: [
          { label: 'Triggered By', value: caller.email },
          { label: 'Recipient', value: recipients.join(', ') },
          { label: 'Delivery Engine', value: 'RESEND API (Cloudflare Pages Function)' },
          { label: 'UTC Timestamp', value: sentAtIso },
        ],
        customMessage: rawText,
      });
    } else {
      resendPayload.text = [
        'ALPHATRDX Email Automation & Security Verification',
        '',
        'Status: Live Resend API delivery pipeline verified successfully.',
        `Triggered By: ${caller.email}`,
        `Recipient: ${recipients.join(', ')}`,
        `Timestamp (UTC): ${sentAtIso}`,
      ].join('\n');
      resendPayload.html = buildBrandedTestHtml({
        heading: 'Live Email Delivery Confirmed',
        intro:
          'Your Resend API configuration is active and delivering live emails via Cloudflare Pages.',
        rows: [
          { label: 'Triggered By', value: caller.email },
          { label: 'Recipient', value: recipients.join(', ') },
          { label: 'Delivery Engine', value: 'RESEND API (Cloudflare Pages Function)' },
          { label: 'UTC Timestamp', value: sentAtIso },
        ],
        customMessage: '',
      });
    }

    // 6. Dispatch via Resend REST API
    const resendRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(resendPayload),
    });

    const resendData = await resendRes.json().catch(() => ({}));
    if (!resendRes.ok) {
      const apiErr =
        resendData?.message ||
        resendData?.error?.message ||
        `Resend API rejected the request (HTTP ${resendRes.status}).`;
      return jsonResponse(
        request,
        env,
        resendRes.status >= 400 && resendRes.status < 600 ? resendRes.status : 502,
        {
          ok: false,
          error: apiErr,
          code: 'RESEND_DELIVERY_FAILED',
          providerUsed: 'resend',
          fromEmail,
        }
      );
    }

    const messageId = typeof resendData?.id === 'string' ? resendData.id : '';
    const recipientSummary = recipients.join(', ');
    const auditDetails = `Live email delivered to ${recipientSummary} via RESEND (Cloudflare Pages Function).`;
    await writeSanitizedAuditLog(idToken, fb, caller, auditDetails, messageId);

    return jsonResponse(request, env, 200, {
      ok: true,
      id: messageId,
      messageId,
      to: recipients,
      fromEmail,
      providerUsed: 'resend',
      message: `Live email delivered to ${recipientSummary} via Resend API.`,
    });
  } catch (err) {
    const statusCode =
      typeof err === 'object' && err !== null && typeof err.statusCode === 'number'
        ? err.statusCode
        : 500;
    const code =
      typeof err === 'object' && err !== null && typeof err.code === 'string'
        ? err.code
        : 'SEND_EMAIL_ERROR';
    const message =
      err instanceof Error ? err.message : 'Unexpected error while sending live email.';

    return jsonResponse(request, env, statusCode, {
      ok: false,
      error: message,
      code,
    });
  }
}
