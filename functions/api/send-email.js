import appletFirebaseConfig from '../../firebase-applet-config.json';

const DEFAULT_SUPER_ADMIN_EMAIL = 'alphatrdx@gmail.com';
const DEFAULT_FROM_EMAIL = 'ALPHATRDX <noreply@alphatrdx.com>';
const EMAIL_REGEX = /^[^\s@<>()[\]\\,;:"']+@[^\s@<>()[\]\\,;:"']+\.[^\s@<>()[\]\\,;:"']{2,}$/;
const MAX_RECIPIENTS = 150;
const BATCH_CONCURRENCY = 5;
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

function buildCorsHeaders() {
  return {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  };
}

function jsonResponse(status, payload) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: buildCorsHeaders(),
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

function extractEmailAddress(raw) {
  const clean = String(raw || '').trim();
  if (!clean) return '';
  const angleMatch = clean.match(/^[^<>]{1,120}<([^<>]+)>$/);
  return angleMatch ? angleMatch[1].trim() : clean;
}

function isValidFromEmail(raw) {
  const clean = String(raw || '').trim();
  if (!clean || clean.length > 254 || /[\r\n]/.test(clean)) return false;
  return isValidEmailAddress(extractEmailAddress(clean));
}

function resolveSafeFromEmail(rawCandidate) {
  const clean = String(rawCandidate || '').trim();
  if (!clean || !isValidFromEmail(clean)) {
    return DEFAULT_FROM_EMAIL;
  }
  const emailPart = extractEmailAddress(clean).toLowerCase();
  if (!emailPart || emailPart.includes('@gmail.com') || emailPart.includes('@googlemail.com')) {
    return DEFAULT_FROM_EMAIL;
  }
  return clean;
}

function normalizeRecipientsWithErrors(rawTo, rawToEmail, fallbackEmail) {
  const source = rawTo !== undefined ? rawTo : rawToEmail;
  if (source === undefined || source === null || source === '') {
    return {
      valid: fallbackEmail && isValidEmailAddress(fallbackEmail) ? [fallbackEmail] : [],
      invalid: [],
      tooMany: false,
    };
  }

  const list = Array.isArray(source) ? source : [source];
  const valid = [];
  const invalid = [];
  const seen = new Set();

  for (const item of list) {
    if (typeof item !== 'string') {
      invalid.push(String(item || ''));
      continue;
    }
    const clean = item.trim();
    if (!clean) continue;
    if (!isValidEmailAddress(clean)) {
      invalid.push(clean);
      continue;
    }
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      valid.push(clean);
    }
    if (valid.length > MAX_RECIPIENTS) {
      return { valid: valid.slice(0, MAX_RECIPIENTS), invalid, tooMany: true };
    }
  }

  return { valid, invalid, tooMany: false };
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
  try {
    const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      fb.projectId
    )}/databases/${encodeURIComponent(fb.databaseId)}/documents/adminSecrets/emailConfig`;

    const res = await fetch(docUrl, {
      method: 'GET',
      headers: { Authorization: `Bearer ${idToken}` },
    });

    if (!res.ok) {
      return {};
    }

    const docJson = await res.json().catch(() => ({}));
    return decodeFirestoreDocument(docJson);
  } catch {
    return {};
  }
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

async function writeSanitizedAuditLog(idToken, fb, caller, eventType, details, messageId) {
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
                eventType: { stringValue: eventType },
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

function extractResendError(resendData, status) {
  const candidates = [
    resendData?.message,
    resendData?.error?.message,
    typeof resendData?.error === 'string' ? resendData.error : '',
    resendData?.name,
  ];
  for (const item of candidates) {
    if (typeof item === 'string' && item.trim()) {
      return item.trim();
    }
  }
  return `Resend API rejected the request (HTTP ${status}).`;
}

async function sendSingleResendEmail(apiKey, payload) {
  const resendRes = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const resendData = await resendRes.json().catch(() => ({}));
  if (!resendRes.ok) {
    return {
      ok: false,
      status: resendRes.status >= 400 && resendRes.status < 600 ? resendRes.status : 502,
      error: extractResendError(resendData, resendRes.status),
    };
  }

  return {
    ok: true,
    status: 200,
    id: typeof resendData?.id === 'string' ? resendData.id : '',
  };
}

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: buildCorsHeaders(),
  });
}

export async function onRequestGet() {
  return jsonResponse(200, {
    ok: true,
    active: true,
    endpoint: '/api/send-email',
    runtime: 'cloudflare-pages-function',
    methodRequired: 'POST',
  });
}

export async function onRequestPost(context) {
  const { request, env } = context;

  try {
    const authHeader = request.headers.get('Authorization') || '';
    const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!bearerMatch || !bearerMatch[1].trim()) {
      return jsonResponse(401, {
        success: false,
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
      return jsonResponse(400, {
        success: false,
        ok: false,
        error: 'Invalid JSON request payload.',
        code: 'INVALID_JSON',
      });
    }

    const parsedRecipients = normalizeRecipientsWithErrors(body.to, body.toEmail, caller.email);
    if (parsedRecipients.tooMany) {
      return jsonResponse(400, {
        success: false,
        ok: false,
        error: `Too many recipients. Maximum ${MAX_RECIPIENTS} recipients per request.`,
        code: 'TOO_MANY_RECIPIENTS',
      });
    }
    const recipients = parsedRecipients.valid;
    if (recipients.length === 0) {
      return jsonResponse(400, {
        success: false,
        ok: false,
        error:
          parsedRecipients.invalid.length > 0
            ? `Invalid recipient email address: ${parsedRecipients.invalid[0]}`
            : `Invalid recipient email address ("to" must be a valid email or array of up to ${MAX_RECIPIENTS} emails).`,
        code: 'INVALID_RECIPIENT_EMAIL',
      });
    }

    const forceProvider =
      body.forceProvider === 'smtp' || body.forceProvider === 'resend'
        ? body.forceProvider
        : undefined;

    if (forceProvider === 'smtp') {
      return jsonResponse(400, {
        success: false,
        ok: false,
        error:
          'Cloudflare Pages serverless functions cannot open raw TCP SMTP sockets (ports 465/587). Select "Resend API" or "Auto" with your RESEND_API_KEY configured to send live emails from Cloudflare Pages.',
        code: 'SMTP_UNSUPPORTED_ON_EDGE',
        providerUsed: 'smtp',
      });
    }

    // 3. Resolve Resend API key in priority order:
    //    1) payload.apiKey / payload.resendApiKey (passed from Firestore Secret Vault in Admin Panel)
    //    2) context.env.RESEND_API_KEY (Cloudflare Pages environment variable fallback)
    //    3) saved Firestore adminSecrets/emailConfig (server-side fallback)
    const payloadRawKey =
      typeof body.apiKey === 'string' && body.apiKey.trim()
        ? body.apiKey.trim()
        : typeof body.resendApiKey === 'string'
        ? body.resendApiKey.trim()
        : '';
    const payloadResendKey =
      payloadRawKey && payloadRawKey.length <= 256 && !/[\r\n]/.test(payloadRawKey)
        ? payloadRawKey
        : '';
    const envResendKey = readEnvOrFallback(env?.RESEND_API_KEY, '');

    let dbConfig = null;
    if (!payloadResendKey || !body.from) {
      dbConfig = await fetchEmailSecretConfig(idToken, fb);
    }
    const dbResendKey = String(dbConfig?.resendApiKey || '').trim();
    const resendApiKey = payloadResendKey || envResendKey || dbResendKey;

    if (!resendApiKey) {
      return jsonResponse(400, {
        success: false,
        ok: false,
        error:
          'RESEND_API_KEY is not configured. Save your Resend API key in Super Admin -> Integration & Notifications or set RESEND_API_KEY in Cloudflare Pages environment variables.',
        code: 'RESEND_API_KEY_MISSING',
        providerUsed: 'resend',
      });
    }

    // 4. Resolve "from" address: default to ALPHATRDX <noreply@alphatrdx.com>
    //    and auto-override empty or @gmail.com senders so Resend never rejects free domains.
    const candidateFrom =
      (typeof body.from === 'string' ? body.from.trim() : '') ||
      String(dbConfig?.resendFromEmail || '').trim() ||
      String(dbConfig?.smtpFromEmail || '').trim() ||
      readEnvOrFallback(env?.RESEND_FROM_EMAIL, '') ||
      readEnvOrFallback(env?.SMTP_FROM_EMAIL, '') ||
      DEFAULT_FROM_EMAIL;
    const fromEmail = resolveSafeFromEmail(candidateFrom);

    // 5. Resolve subject, html, and text bodies
    const sentAtIso = new Date().toISOString();
    const subject =
      typeof body.subject === 'string' && body.subject.trim()
        ? body.subject.replace(/[\r\n]+/g, ' ').trim().slice(0, 200)
        : 'ALPHATRDX Super Admin — Live Email Delivery Confirmation';

    const rawHtml = typeof body.html === 'string' ? body.html.trim() : '';
    const rawText = typeof body.text === 'string' ? body.text.trim() : '';

    if (rawHtml.length > MAX_HTML_BYTES) {
      return jsonResponse(400, {
        success: false,
        ok: false,
        error: `HTML body exceeds maximum size of ${MAX_HTML_BYTES} characters.`,
        code: 'HTML_TOO_LARGE',
      });
    }
    if (rawText.length > MAX_TEXT_BYTES) {
      return jsonResponse(400, {
        success: false,
        ok: false,
        error: `Text body exceeds maximum size of ${MAX_TEXT_BYTES} characters.`,
        code: 'TEXT_TOO_LARGE',
      });
    }

    const baseMessageBody = {};
    if (rawHtml) {
      baseMessageBody.html = rawHtml;
      if (rawText) {
        baseMessageBody.text = rawText;
      }
    } else if (rawText) {
      baseMessageBody.text = rawText;
      baseMessageBody.html = buildBrandedTestHtml({
        heading: subject,
        intro: 'This message was dispatched securely from the ALPHATRDX Super Admin Desk.',
        rows: [
          { label: 'Triggered By', value: caller.email },
          { label: 'Delivery Engine', value: 'RESEND API (Cloudflare Pages Function)' },
          { label: 'Sender', value: fromEmail },
          { label: 'UTC Timestamp', value: sentAtIso },
        ],
        customMessage: rawText,
      });
    } else {
      baseMessageBody.text = [
        'ALPHATRDX Email Automation & Security Verification',
        '',
        'Status: Live Resend API delivery pipeline verified successfully.',
        `Triggered By: ${caller.email}`,
        `Recipient: ${recipients.join(', ')}`,
        `Sender: ${fromEmail}`,
        `Timestamp (UTC): ${sentAtIso}`,
      ].join('\n');
      baseMessageBody.html = buildBrandedTestHtml({
        heading: 'Live Email Delivery Confirmed',
        intro:
          'Your Resend API configuration is active and delivering live emails via Cloudflare Pages.',
        rows: [
          { label: 'Triggered By', value: caller.email },
          { label: 'Recipient', value: recipients.join(', ') },
          { label: 'Delivery Engine', value: 'RESEND API (Cloudflare Pages Function)' },
          { label: 'Sender', value: fromEmail },
          { label: 'UTC Timestamp', value: sentAtIso },
        ],
        customMessage: '',
      });
    }

    // 6A. Single recipient path
    if (recipients.length === 1 && parsedRecipients.invalid.length === 0) {
      const targetEmail = recipients[0];
      const sendRes = await sendSingleResendEmail(resendApiKey, {
        from: fromEmail,
        to: [targetEmail],
        subject,
        ...baseMessageBody,
      });

      if (!sendRes.ok) {
        return jsonResponse(sendRes.status, {
          success: false,
          ok: false,
          error: sendRes.error,
          code: 'RESEND_DELIVERY_FAILED',
          providerUsed: 'resend',
          fromEmail,
        });
      }

      const auditDetails = `Live email delivered to ${targetEmail} via RESEND (Cloudflare Pages Function) from ${fromEmail}.`;
      await writeSanitizedAuditLog(
        idToken,
        fb,
        caller,
        'EMAIL_API_TEST_SENT',
        auditDetails,
        sendRes.id
      );

      return jsonResponse(200, {
        success: true,
        ok: true,
        id: sendRes.id,
        messageId: sendRes.id,
        to: [targetEmail],
        fromEmail,
        providerUsed: 'resend',
        sentCount: 1,
        failedCount: 0,
        message: `Live email delivered to ${targetEmail} via Resend API.`,
      });
    }

    // 6B. Bulk array path: send individually in safe batches so one bad email never fails the broadcast
    const failed = parsedRecipients.invalid.map((email) => ({
      email,
      error: 'Invalid email address format.',
    }));
    const results = [];
    let firstId = '';
    let lastStatus = 502;

    for (let i = 0; i < recipients.length; i += BATCH_CONCURRENCY) {
      const slice = recipients.slice(i, i + BATCH_CONCURRENCY);
      const settled = await Promise.all(
        slice.map(async (targetEmail) => {
          try {
            const sendRes = await sendSingleResendEmail(resendApiKey, {
              from: fromEmail,
              to: [targetEmail],
              subject,
              ...baseMessageBody,
            });
            return { email: targetEmail, ...sendRes };
          } catch (err) {
            return {
              email: targetEmail,
              ok: false,
              status: 502,
              error: err instanceof Error ? err.message : 'Unexpected network error contacting Resend.',
            };
          }
        })
      );

      for (const item of settled) {
        if (item.ok) {
          if (!firstId && item.id) firstId = item.id;
          results.push({ email: item.email, success: true, id: item.id });
        } else {
          lastStatus = item.status || 502;
          failed.push({ email: item.email, error: item.error });
          results.push({ email: item.email, success: false, error: item.error });
        }
      }
    }

    const sentCount = results.filter((r) => r.success).length;
    const failedCount = failed.length;
    const allSucceeded = sentCount > 0;

    if (allSucceeded) {
      await writeSanitizedAuditLog(
        idToken,
        fb,
        caller,
        'BULK_EMAIL_BROADCAST_SENT',
        `Bulk email delivered via RESEND (Cloudflare Pages Function): ${sentCount} sent, ${failedCount} failed from ${fromEmail}.`,
        firstId
      );
    }

    if (!allSucceeded) {
      const primaryError =
        failed[0]?.error || 'Resend API failed to deliver emails to the requested recipients.';
      return jsonResponse(lastStatus, {
        success: false,
        ok: false,
        error: primaryError,
        code: 'RESEND_DELIVERY_FAILED',
        providerUsed: 'resend',
        fromEmail,
        sentCount,
        failedCount,
        failed: failed.slice(0, 20),
        results,
      });
    }

    return jsonResponse(200, {
      success: true,
      ok: true,
      id: firstId,
      messageId: firstId,
      fromEmail,
      providerUsed: 'resend',
      sentCount,
      failedCount,
      failed: failed.slice(0, 20),
      results,
      message: `Broadcast delivered via Resend API: ${sentCount} sent${
        failedCount > 0 ? `, ${failedCount} failed` : ''
      }.`,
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

    return jsonResponse(statusCode, {
      success: false,
      ok: false,
      error: message,
      code,
    });
  }
}
