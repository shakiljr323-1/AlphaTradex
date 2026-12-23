import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import {
  Activity,
  AlertTriangle,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Info,
  KeyRound,
  Loader2,
  Mail,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { db, firebaseConfig } from '../lib/firebase';
import {
  EnvHealthCategory,
  EnvHealthCheckItem,
  EnvHealthReport,
  EnvHealthStatus,
} from '../types/envHealth';

interface EnvironmentHealthCheckModalProps {
  isOpen: boolean;
  onClose: () => void;
  getIdToken: () => Promise<string>;
  onJumpToCredentials?: () => void;
}

const CATEGORY_META: Array<{
  id: 'all' | EnvHealthCategory;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'all', label: 'All Checks', Icon: Activity },
  { id: 'email', label: 'Email & SMTP', Icon: Mail },
  { id: 'telegram', label: 'Telegram Bot', Icon: Bot },
  { id: 'auth', label: 'Auth & Edge', Icon: ShieldCheck },
  { id: 'optional', label: 'Optional', Icon: KeyRound },
];

const SOURCE_LABEL: Record<string, string> = {
  env: 'ENV SECRET',
  database: 'FIRESTORE',
  both: 'ENV + DB',
  live: 'LIVE PROBE',
  default: 'DEFAULT',
  none: 'UNSET',
};

const BOT_TOKEN_REGEX = /^[0-9]{5,15}:[A-Za-z0-9_-]{20,100}$/;
const CHAT_ID_REGEX = /^-?[0-9]{4,24}$/;

async function runStaticFallbackHealthCheck(): Promise<EnvHealthReport> {
  const [emailSnap, tgSnap, phoneRes] = await Promise.all([
    getDoc(doc(db, 'adminSecrets', 'emailConfig')).catch(() => null),
    getDoc(doc(db, 'adminSecrets', 'telegramConfig')).catch(() => null),
    (async () => {
      if (!firebaseConfig.apiKey) return { ok: false, state: 'skipped' as const };
      try {
        const r = await fetch(
          `https://identitytoolkit.googleapis.com/v1/accounts:sendVerificationCode?key=${encodeURIComponent(
            firebaseConfig.apiKey
          )}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              phoneNumber: '+8801711000000',
              recaptchaToken: 'health_check_dry_run',
            }),
          }
        );
        const body = (await r.json().catch(() => ({}))) as { error?: { message?: string } };
        const msg = String(body?.error?.message || '');
        if (/SMS unable to be sent until this region enabled/i.test(msg)) {
          return { ok: false, state: 'region_disabled' as const };
        }
        if (/BILLING_NOT_ENABLED/i.test(msg)) {
          return { ok: false, state: 'billing_disabled' as const };
        }
        if (/OPERATION_NOT_ALLOWED/i.test(msg)) {
          return { ok: false, state: 'provider_disabled' as const };
        }
        return { ok: true, state: 'enabled' as const };
      } catch {
        return { ok: false, state: 'unreachable' as const };
      }
    })(),
  ]);

  const emailDoc = emailSnap?.exists() ? (emailSnap.data() as Record<string, unknown>) : {};
  const tgDoc = tgSnap?.exists() ? (tgSnap.data() as Record<string, unknown>) : {};

  const dbResendKey = String(emailDoc.resendApiKey || '').trim();
  const dbResendFrom = String(emailDoc.resendFromEmail || '').trim();
  const dbSmtpHost = String(emailDoc.smtpHost || '').trim();
  const dbSmtpUser = String(emailDoc.smtpUser || '').trim();
  const dbSmtpPass = String(emailDoc.smtpPass || '').trim();
  const dbSmtpFrom = String(emailDoc.smtpFromEmail || '').trim();
  const dbTgToken = String(tgDoc.botToken || '').trim();
  const dbTgChatId = String(tgDoc.adminChatId || '').trim();

  const smtpAllSet = Boolean(dbSmtpHost && dbSmtpUser && dbSmtpPass);
  const smtpAnySet = Boolean(dbSmtpHost || dbSmtpUser || dbSmtpPass);

  let tgLive: { ok: boolean; username?: string; state: string } = {
    ok: false,
    state: 'skipped',
  };
  if (dbTgToken && BOT_TOKEN_REGEX.test(dbTgToken)) {
    try {
      const r = await fetch(`https://api.telegram.org/bot${dbTgToken}/getMe`);
      const body = (await r.json().catch(() => ({}))) as {
        ok?: boolean;
        result?: { username?: string };
      };
      if (r.ok && body.ok === true) {
        tgLive = {
          ok: true,
          state: 'connected',
          username: String(body.result?.username || ''),
        };
      } else {
        tgLive = { ok: false, state: 'unauthorized' };
      }
    } catch {
      tgLive = { ok: false, state: 'unreachable' };
    }
  }

  const items: EnvHealthCheckItem[] = [
    {
      key: 'RESEND_API_KEY',
      label: 'Resend API Key',
      category: 'email',
      required: true,
      status: dbResendKey ? 'warning' : 'missing',
      source: dbResendKey ? 'database' : 'none',
      summary: dbResendKey
        ? 'Saved in Firestore vault, but backend /api/admin/env-health is offline on this static host.'
        : 'Not saved in Firestore vault (server env cannot be read without active backend).',
      fixHint:
        'Deploy from repo root to Cloudflare Pages with RESEND_API_KEY set in Environment variables so /api/send-email can verify and send live mail.',
    },
    {
      key: 'RESEND_FROM_EMAIL',
      label: 'Resend Sender Address',
      category: 'email',
      required: false,
      status: dbResendFrom ? 'ok' : 'warning',
      source: dbResendFrom ? 'database' : 'default',
      summary: dbResendFrom
        ? 'Custom sender address saved in Firestore.'
        : 'No custom sender saved (defaults to onboarding@resend.dev).',
      fixHint: 'Verify alphatrdx.com in Resend Dashboard and set RESEND_FROM_EMAIL.',
    },
    {
      key: 'SMTP_CONFIG',
      label: 'Company Mail (SMTP)',
      category: 'email',
      required: false,
      status: smtpAllSet ? 'warning' : smtpAnySet ? 'warning' : 'info',
      source: smtpAllSet ? 'database' : 'none',
      summary: smtpAllSet
        ? 'SMTP fields saved in Firestore (requires Node/Express server; edge hosts cannot open raw SMTP ports).'
        : smtpAnySet
        ? 'Partial SMTP fields saved (verify host, user, and pass).'
        : 'Optional backup not set (Resend API is recommended on Cloudflare Pages).',
      fixHint: 'Use Resend API for outbound mail on Cloudflare Pages, or run server.ts for SMTP.',
    },
    {
      key: 'SMTP_FROM_EMAIL',
      label: 'SMTP Sender Header',
      category: 'email',
      required: false,
      status: dbSmtpFrom ? 'ok' : 'info',
      source: dbSmtpFrom ? 'database' : 'none',
      summary: dbSmtpFrom ? 'Custom SMTP sender header saved.' : 'Optional when using Resend API.',
      fixHint: 'Configure SMTP_FROM_EMAIL if running SMTP.',
    },
    {
      key: 'TELEGRAM_BOT_TOKEN',
      label: 'Telegram Bot Token',
      category: 'telegram',
      required: true,
      status: !dbTgToken
        ? 'missing'
        : !BOT_TOKEN_REGEX.test(dbTgToken)
        ? 'warning'
        : tgLive.ok
        ? 'ok'
        : 'warning',
      source: dbTgToken ? 'database' : 'none',
      checkedLive: Boolean(dbTgToken && BOT_TOKEN_REGEX.test(dbTgToken)),
      summary: !dbTgToken
        ? 'Missing in Firestore vault.'
        : !BOT_TOKEN_REGEX.test(dbTgToken)
        ? 'Saved token format looks invalid.'
        : tgLive.ok
        ? `Connected to Telegram${tgLive.username ? ` (@${tgLive.username})` : ''}.`
        : 'Saved token could not be verified with Telegram API.',
      fixHint: 'Save a valid @BotFather token inside Telegram Credentials or Cloudflare environment secrets.',
    },
    {
      key: 'TELEGRAM_ADMIN_CHAT_ID',
      label: 'Telegram Admin Chat ID',
      category: 'telegram',
      required: true,
      status: !dbTgChatId ? 'missing' : CHAT_ID_REGEX.test(dbTgChatId) ? 'ok' : 'warning',
      source: dbTgChatId ? 'database' : 'none',
      summary: !dbTgChatId
        ? 'Missing numeric Chat or Channel ID.'
        : CHAT_ID_REGEX.test(dbTgChatId)
        ? 'Numeric Chat/Channel ID configured in Firestore.'
        : 'Chat ID must be numeric (e.g. -1001234567890).',
      fixHint: 'Save your numeric Telegram chat or channel ID.',
    },
    {
      key: 'FIREBASE_PHONE_SMS',
      label: 'Firebase Phone SMS (+880)',
      category: 'auth',
      required: false,
      status: phoneRes.ok ? 'ok' : phoneRes.state === 'unreachable' ? 'warning' : 'missing',
      source: 'live',
      checkedLive: true,
      summary: phoneRes.ok
        ? 'Phone Auth SMS region enabled and reachable.'
        : phoneRes.state === 'region_disabled'
        ? 'Blocked: SMS region policy for +880 is disabled in Firebase Console.'
        : phoneRes.state === 'billing_disabled'
        ? 'Blocked: Firebase Blaze billing plan is required for live SMS.'
        : phoneRes.state === 'provider_disabled'
        ? 'Blocked: Phone Sign-In provider is disabled in Firebase.'
        : 'Could not verify Firebase Phone Auth status.',
      fixHint:
        'Enable Phone Sign-In, Blaze billing, and allow Bangladesh (+880) in Firebase Authentication -> Settings -> SMS region policy.',
    },
    {
      key: 'EDGE_FUNCTIONS_RUNTIME',
      label: 'Cloudflare Pages Functions',
      category: 'auth',
      required: true,
      status: 'missing',
      source: 'live',
      checkedLive: true,
      summary:
        'Static-only deployment detected (/api/admin/env-health returned 404/405). Server env vars cannot be inspected here.',
      fixHint:
        'Deploy from the repository root using Cloudflare Pages (not Workers Static Assets or GitHub Pages) so /functions/api/* routes are active.',
    },
    {
      key: 'GEMINI_API_KEY',
      label: 'Gemini AI API Key',
      category: 'optional',
      required: false,
      status: 'info',
      source: 'none',
      summary: 'Cannot verify server-only env var without active backend/edge API.',
      fixHint: 'Set GEMINI_API_KEY in server or Cloudflare Pages secrets if using AI endpoints.',
    },
    {
      key: 'TOTP_ENCRYPTION_KEY',
      label: '2FA Secret Encryption Key',
      category: 'optional',
      required: false,
      status: 'info',
      source: 'none',
      summary: 'Cannot verify server-only env var without active backend/edge API.',
      fixHint: 'Set a 32+ character TOTP_ENCRYPTION_KEY in encrypted server secrets.',
    },
    {
      key: 'SUPER_ADMIN_EMAIL',
      label: 'Primary Super Admin Email',
      category: 'optional',
      required: false,
      status: 'ok',
      source: 'default',
      summary: 'Using default (alphatrdx@gmail.com).',
      fixHint: 'Optional override via SUPER_ADMIN_EMAIL env var.',
    },
  ];

  const readyCount = items.filter((i) => i.status === 'ok').length;
  const warningCount = items.filter((i) => i.status === 'warning').length;
  const missingCount = items.filter((i) => i.status === 'missing').length;
  const criticalMissing = items
    .filter((i) => i.required && i.status === 'missing')
    .map((i) => i.key);

  const missingEnvTemplate = items
    .filter(
      (i) =>
        i.status === 'missing' &&
        i.key !== 'FIREBASE_PHONE_SMS' &&
        i.key !== 'EDGE_FUNCTIONS_RUNTIME'
    )
    .map((i) =>
      i.key === 'SMTP_CONFIG'
        ? 'SMTP_HOST=\nSMTP_PORT=587\nSMTP_SECURE=false\nSMTP_USER=\nSMTP_PASS='
        : `${i.key}=`
    )
    .join('\n');

  return {
    checkedAtIso: new Date().toISOString(),
    runtime: 'static-fallback',
    overallStatus: criticalMissing.length > 0 ? 'critical' : warningCount > 0 ? 'degraded' : 'healthy',
    summary: {
      readyCount,
      warningCount,
      missingCount,
      totalCount: items.length,
      criticalMissing,
    },
    items,
    missingEnvTemplate,
  };
}

function StatusIcon({ status }: { status: EnvHealthStatus }) {
  if (status === 'ok') {
    return <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />;
  }
  if (status === 'warning') {
    return <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />;
  }
  if (status === 'missing') {
    return <XCircle className="w-4 h-4 text-rose-400 shrink-0" />;
  }
  return <Info className="w-4 h-4 text-sky-400 shrink-0" />;
}

export const EnvironmentHealthCheckModal: React.FC<EnvironmentHealthCheckModalProps> = ({
  isOpen,
  onClose,
  getIdToken,
  onJumpToCredentials,
}) => {
  const [report, setReport] = useState<EnvHealthReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<'all' | EnvHealthCategory>('all');
  const [copiedTemplate, setCopiedTemplate] = useState(false);

  const runHealthCheck = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const token = await getIdToken();
      const res = await fetch('/api/admin/env-health', {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });
      if (res.status === 404 || res.status === 405) {
        const fallbackReport = await runStaticFallbackHealthCheck();
        setReport(fallbackReport);
        return;
      }
      const data = (await res.json().catch(() => null)) as
        | (EnvHealthReport & { error?: string })
        | null;
      if (!res.ok || !data || !Array.isArray(data.items)) {
        throw new Error(data?.error || `Health check failed (HTTP ${res.status}).`);
      }
      setReport(data);
    } catch (err) {
      try {
        const fallbackReport = await runStaticFallbackHealthCheck();
        setReport(fallbackReport);
      } catch {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to run environment diagnostics.');
      }
    } finally {
      setLoading(false);
    }
  }, [getIdToken]);

  useEffect(() => {
    if (isOpen) {
      void runHealthCheck();
    }
  }, [isOpen, runHealthCheck]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const filteredItems = useMemo(() => {
    if (!report) return [];
    if (activeCategory === 'all') return report.items;
    return report.items.filter((i) => i.category === activeCategory);
  }, [report, activeCategory]);

  const readinessPct = useMemo(() => {
    if (!report || report.summary.totalCount === 0) return 0;
    const weighted = report.summary.readyCount + report.summary.warningCount * 0.5;
    return Math.min(100, Math.round((weighted / report.summary.totalCount) * 100));
  }, [report]);

  const handleCopyTemplate = async () => {
    if (!report?.missingEnvTemplate) return;
    try {
      await navigator.clipboard.writeText(report.missingEnvTemplate);
      setCopiedTemplate(true);
      setTimeout(() => setCopiedTemplate(false), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-5 bg-black/75 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="env-health-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-3xl max-h-[90vh] flex flex-col rounded-3xl overflow-hidden border border-amber-400/25 bg-gradient-to-b from-[#0b101d]/95 via-[#070a13]/95 to-[#05070e]/98 text-slate-100 shadow-[0_28px_90px_rgba(0,0,0,0.85),0_0_0_1px_rgba(245,197,66,0.08)]">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-5 sm:px-6 pt-5 pb-4 border-b border-white/10 bg-[radial-gradient(circle_at_top_left,rgba(245,197,66,0.12),transparent_55%)]">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 text-[10px] font-mono font-bold uppercase tracking-[0.18em] text-amber-300/90">
              <Activity className="w-3.5 h-3.5" />
              <span>
                Automated Diagnostics &bull;{' '}
                {report?.runtime === 'cloudflare-pages'
                  ? 'Cloudflare Pages Edge'
                  : report?.runtime === 'static-fallback'
                  ? 'Static Fallback Mode'
                  : 'Server & Vault'}
              </span>
            </div>
            <h2
              id="env-health-modal-title"
              className="font-display text-lg sm:text-xl font-bold text-white tracking-tight flex items-center gap-2"
            >
              Environment Secret &amp; Integration Health
            </h2>
            <p className="text-xs text-slate-400">
              Verifies presence and live reachability of backend secrets without exposing any key values.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void runHealthCheck()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-amber-400/15 hover:bg-amber-400/25 text-amber-200 border border-amber-400/30 transition disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Re-scan</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close environment health modal"
              className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Summary Strip */}
        <div className="px-5 sm:px-6 py-4 border-b border-white/10 bg-black/25">
          {loading && !report ? (
            <div className="flex items-center gap-3 py-2 text-xs text-amber-200">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Scanning environment secrets, Firestore vault, and live API endpoints...</span>
            </div>
          ) : report ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div
                  className={`w-11 h-11 rounded-2xl flex items-center justify-center border shrink-0 ${
                    report.overallStatus === 'healthy'
                      ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                      : report.overallStatus === 'critical'
                      ? 'bg-rose-500/15 border-rose-400/40 text-rose-300'
                      : 'bg-amber-500/15 border-amber-400/40 text-amber-300'
                  }`}
                >
                  {report.overallStatus === 'healthy' ? (
                    <ShieldCheck className="w-5 h-5" />
                  ) : (
                    <ShieldAlert className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <div className="text-sm font-bold text-white flex items-center gap-2">
                    {report.overallStatus === 'healthy'
                      ? 'All Core Integrations Healthy'
                      : report.overallStatus === 'critical'
                      ? `${report.summary.criticalMissing.length} Critical Issue${
                          report.summary.criticalMissing.length === 1 ? '' : 's'
                        } Detected`
                      : 'Partial Configuration — Warnings Found'}
                  </div>
                  <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                    <span className="text-emerald-400">{report.summary.readyCount} Ready</span>
                    {' · '}
                    <span className="text-amber-300">{report.summary.warningCount} Warn</span>
                    {' · '}
                    <span className="text-rose-400">{report.summary.missingCount} Missing</span>
                    {' · '}
                    <span>Checked {new Date(report.checkedAtIso).toLocaleTimeString()}</span>
                  </div>
                </div>
              </div>

              <div className="w-full sm:w-44 shrink-0">
                <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 mb-1.5">
                  <span>READINESS</span>
                  <span className="text-amber-300 font-bold">{readinessPct}%</span>
                </div>
                <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      report.overallStatus === 'healthy'
                        ? 'bg-gradient-to-r from-emerald-500 to-teal-300'
                        : report.overallStatus === 'critical'
                        ? 'bg-gradient-to-r from-rose-500 via-amber-400 to-amber-300'
                        : 'bg-gradient-to-r from-amber-500 to-emerald-400'
                    }`}
                    style={{ width: `${readinessPct}%` }}
                  />
                </div>
              </div>
            </div>
          ) : errorMsg ? (
            <div className="text-xs text-rose-300 flex items-center gap-2">
              <XCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          ) : null}

          {/* Category Filter Bar */}
          {report && (
            <div className="mt-4 flex flex-wrap gap-1.5">
              {CATEGORY_META.map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveCategory(id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold transition border ${
                    activeCategory === id
                      ? 'bg-amber-400 text-slate-950 border-amber-300 shadow-xs'
                      : 'bg-white/[0.04] hover:bg-white/[0.09] text-slate-300 border-white/10'
                  }`}
                >
                  <Icon className="w-3 h-3" />
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Checklist Body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 space-y-2.5">
          {filteredItems.map((item) => {
            const borderTone =
              item.status === 'ok'
                ? 'border-emerald-500/20 bg-emerald-500/[0.04]'
                : item.status === 'warning'
                ? 'border-amber-500/25 bg-amber-500/[0.05]'
                : item.status === 'missing'
                ? 'border-rose-500/30 bg-rose-500/[0.06]'
                : 'border-white/10 bg-white/[0.03]';

            return (
              <div
                key={item.key}
                className={`rounded-2xl border p-3.5 transition ${borderTone}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="mt-0.5">
                      <StatusIcon status={item.status} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-white">{item.label}</span>
                        <code className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-black/40 border border-white/10 text-amber-200">
                          {item.key}
                        </code>
                        {item.required && item.status === 'missing' && (
                          <span className="text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-400/30">
                            Required
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-300 mt-1 leading-relaxed">
                        {item.summary}
                      </p>
                      {(item.status === 'missing' || item.status === 'warning') && (
                        <p className="text-[11px] text-amber-200/80 mt-1.5 leading-relaxed">
                          <span className="font-semibold text-amber-300">Fix:</span> {item.fixHint}
                        </p>
                      )}
                    </div>
                  </div>

                  <span className="text-[9px] font-mono font-bold uppercase tracking-wider px-2 py-1 rounded-lg bg-black/40 border border-white/10 text-slate-300 shrink-0">
                    {SOURCE_LABEL[item.source] || item.source.toUpperCase()}
                  </span>
                </div>
              </div>
            );
          })}

          {/* Copyable Empty .env Template for Missing Keys */}
          {report?.missingEnvTemplate && (
            <div className="mt-4 rounded-2xl border border-amber-400/20 bg-black/45 p-4">
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="text-[11px] font-bold text-amber-200 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5" />
                  Missing Secret Names (.env template — values intentionally blank)
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyTemplate()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold bg-amber-400/15 hover:bg-amber-400/25 text-amber-200 border border-amber-400/30 transition"
                >
                  {copiedTemplate ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-300" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      Copy Names
                    </>
                  )}
                </button>
              </div>
              <pre className="text-[11px] font-mono text-slate-300 bg-[#05070e] border border-white/10 rounded-xl p-3 overflow-x-auto leading-relaxed">
                {report.missingEnvTemplate}
              </pre>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-3.5 border-t border-white/10 bg-black/35 flex flex-wrap items-center justify-between gap-2">
          <div className="text-[10px] font-mono text-slate-400">
            Zero raw secrets returned &bull; Super Admin verified
          </div>
          <div className="flex items-center gap-2">
            {onJumpToCredentials && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onJumpToCredentials();
                }}
                className="px-3.5 py-2 rounded-xl text-xs font-bold bg-amber-400 hover:bg-amber-300 text-slate-950 transition"
              >
                Open Credentials Vault
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-white/10 hover:bg-white/15 text-white border border-white/10 transition"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
