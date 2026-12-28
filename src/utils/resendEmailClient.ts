import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';

export const DEFAULT_RESEND_FROM_EMAIL = 'ALPHATRDX <noreply@alphatrdx.com>';

function extractEmailFromHeader(raw: string): string {
  const clean = String(raw || '').trim();
  if (!clean) return '';
  const angleMatch = clean.match(/^[^<>]{1,120}<([^<>]+)>$/);
  return angleMatch ? angleMatch[1].trim() : clean;
}

export function resolveSafeSenderEmail(rawFrom?: string | null): string {
  const clean = String(rawFrom || '').trim();
  if (!clean || /[\r\n]/.test(clean)) return DEFAULT_RESEND_FROM_EMAIL;
  const emailPart = extractEmailFromHeader(clean).toLowerCase();
  if (
    !emailPart ||
    !emailPart.includes('@') ||
    emailPart.includes('@gmail.com') ||
    emailPart.includes('@googlemail.com')
  ) {
    return DEFAULT_RESEND_FROM_EMAIL;
  }
  return clean;
}

export interface FirestoreResendConfig {
  resendApiKey: string;
  fromEmail: string;
  kycStatusEmailEnabled: boolean;
}

export async function loadResendConfigFromFirestore(): Promise<FirestoreResendConfig> {
  try {
    const snap = await getDoc(doc(db, 'adminSecrets', 'emailConfig'));
    if (!snap.exists()) {
      return {
        resendApiKey: '',
        fromEmail: DEFAULT_RESEND_FROM_EMAIL,
        kycStatusEmailEnabled: true,
      };
    }
    const data = snap.data() as Record<string, unknown>;
    const rawKey = String(data.resendApiKey || '').trim();
    const rawFrom =
      String(data.resendFromEmail || '').trim() || String(data.smtpFromEmail || '').trim();
    return {
      resendApiKey: rawKey,
      fromEmail: resolveSafeSenderEmail(rawFrom),
      kycStatusEmailEnabled: data.kycStatusEmailEnabled !== false,
    };
  } catch {
    return {
      resendApiKey: '',
      fromEmail: DEFAULT_RESEND_FROM_EMAIL,
      kycStatusEmailEnabled: true,
    };
  }
}

export interface SendEmailApiResponse {
  success: boolean;
  id?: string;
  messageId?: string;
  fromEmail?: string;
  providerUsed?: string;
  sentCount?: number;
  failedCount?: number;
  error?: string;
  message?: string;
}

export async function sendViaSendEmailEndpoint(params: {
  idToken: string;
  to: string | string[];
  subject?: string;
  html?: string;
  text?: string;
  apiKey?: string;
  from?: string;
  forceProvider?: 'smtp' | 'resend';
}): Promise<SendEmailApiResponse> {
  const safeFrom = resolveSafeSenderEmail(params.from);
  const res = await fetch('/api/send-email', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.idToken}`,
    },
    body: JSON.stringify({
      to: params.to,
      toEmail: Array.isArray(params.to) ? params.to[0] : params.to,
      ...(params.subject ? { subject: params.subject } : {}),
      ...(params.html ? { html: params.html } : {}),
      ...(params.text ? { text: params.text } : {}),
      ...(params.apiKey ? { apiKey: params.apiKey } : {}),
      from: safeFrom,
      ...(params.forceProvider ? { forceProvider: params.forceProvider } : {}),
    }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    success?: boolean;
    ok?: boolean;
    id?: string;
    messageId?: string;
    fromEmail?: string;
    providerUsed?: string;
    sentCount?: number;
    failedCount?: number;
    error?: string;
    message?: string;
  };

  const isSuccess = res.ok && (data.success === true || data.ok === true);
  if (!isSuccess) {
    const errMsg =
      (typeof data.error === 'string' && data.error.trim()) ||
      (res.status === 404 || res.status === 405
        ? `Email function (/api/send-email) is not active on this deployment (HTTP ${res.status}). Deploy this repo as a Cloudflare Pages project (Git connect, root dir empty, output "dist") — not Workers Static Assets, Direct Upload of dist/, or GitHub Pages.`
        : `Email delivery failed (HTTP ${res.status}).`);
    return {
      success: false,
      error: errMsg,
      providerUsed: data.providerUsed,
      fromEmail: data.fromEmail || safeFrom,
      sentCount: data.sentCount,
      failedCount: data.failedCount,
    };
  }

  return {
    success: true,
    id: data.id || data.messageId || '',
    messageId: data.messageId || data.id || '',
    fromEmail: data.fromEmail || safeFrom,
    providerUsed: data.providerUsed || 'resend',
    sentCount: data.sentCount,
    failedCount: data.failedCount,
    message: data.message,
  };
}

function escapeEmailHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildKycStatusEmail(params: {
  status: 'approved' | 'rejected' | 'resubmit';
  userName?: string;
  note?: string;
}): { subject: string; text: string; html: string } {
  const safeName = (params.userName || 'Valued Client').trim();
  const detail = (params.note || '').trim();

  let subject = 'ALPHATRDX KYC Verification Update';
  let heading = 'KYC Verification Status Updated';
  let bodyLine = 'Your identity verification status has been updated by our compliance team.';
  let badgeColor = '#0284c7';

  if (params.status === 'approved') {
    subject = 'ALPHATRDX — Your KYC Verification Is Approved';
    heading = 'KYC Verification Approved';
    bodyLine =
      'Congratulations! Your identity verification has been approved. Full trading, deposits, and withdrawal features are now unlocked on your account.';
    badgeColor = '#059669';
  } else if (params.status === 'rejected') {
    subject = 'ALPHATRDX — Action Required: KYC Verification Rejected';
    heading = 'KYC Verification Not Approved';
    bodyLine =
      'We could not approve your submitted KYC documents. Please review the reason below and submit updated verification documents inside your account.';
    badgeColor = '#dc2626';
  } else {
    subject = 'ALPHATRDX — KYC Re-submission Requested';
    heading = 'Please Re-submit Your KYC Documents';
    bodyLine =
      'Our compliance team needs clearer or updated verification documents to complete your KYC approval.';
    badgeColor = '#d97706';
  }

  const text = [
    `Hello ${safeName},`,
    '',
    bodyLine,
    detail ? `Note: ${detail}` : '',
    '',
    'Thank you,',
    'ALPHATRDX Compliance Desk',
  ]
    .filter(Boolean)
    .join('\n');

  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:24px;background:#0b1120;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e2e8f0;">
    <div style="background:${badgeColor};padding:22px 26px;color:#ffffff;">
      <div style="font-size:11px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;opacity:0.9;">ALPHATRDX Compliance Desk</div>
      <h1 style="margin:6px 0 0;font-size:20px;font-weight:700;">${escapeEmailHtml(heading)}</h1>
    </div>
    <div style="padding:24px 26px;color:#1e293b;font-size:14px;line-height:1.6;">
      <p style="margin:0 0 12px;">Hello <strong>${escapeEmailHtml(safeName)}</strong>,</p>
      <p style="margin:0 0 14px;">${escapeEmailHtml(bodyLine)}</p>
      ${
        detail
          ? `<div style="margin:14px 0;padding:12px 14px;border-radius:8px;background:#f8fafc;border:1px solid #e2e8f0;font-size:13px;"><strong>Compliance Note:</strong> ${escapeEmailHtml(
              detail
            )}</div>`
          : ''
      }
      <p style="margin:18px 0 0;font-size:12px;color:#64748b;">
        Alphatrdx Compliance &bull; Automated Security Notification
      </p>
    </div>
  </div>
</body>
</html>`;

  return { subject, text, html };
}
