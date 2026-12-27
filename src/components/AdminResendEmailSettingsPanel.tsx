import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  Activity,
  AlertTriangle,
  Bell,
  Bot,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
  Megaphone,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Server,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { auth, db } from '../lib/firebase';
import { EnvironmentHealthCheckModal } from './EnvironmentHealthCheckModal';
import {
  AdminEmailConfigStatus,
  AdminTelegramConfigStatus,
  EmailAutomationToggles,
  EmailProviderMode,
  SecurityAuditLog,
  UserProfile,
} from '../types/platform';
import { formatTimestamp } from '../utils/investmentMath';
import {
  DEFAULT_RESEND_FROM_EMAIL,
  loadResendConfigFromFirestore,
  resolveSafeSenderEmail,
  sendViaSendEmailEndpoint,
} from '../utils/resendEmailClient';

interface AdminResendEmailSettingsPanelProps {
  authUserEmail: string;
  getIdToken: () => Promise<string>;
  allUsers?: UserProfile[];
  auditLogs: SecurityAuditLog[];
  onNotify: (type: 'ok' | 'err', text: string) => void;
}

type SubTab = 'credentials' | 'automation' | 'broadcast' | 'telegram';

const DEFAULT_FROM_EMAIL = DEFAULT_RESEND_FROM_EMAIL;
const EMAIL_REGEX = /^[^\s@<>()[\]\\,;:"']+@[^\s@<>()[\]\\,;:"']+\.[^\s@<>()[\]\\,;:"']{2,}$/;

const SMTP_PRESETS = [
  { id: 'hostinger', label: 'Hostinger Mail', host: 'smtp.hostinger.com', port: 465, secure: true },
  { id: 'zoho', label: 'Zoho Mail', host: 'smtp.zoho.com', port: 465, secure: true },
  { id: 'gmail', label: 'Gmail App Pass', host: 'smtp.gmail.com', port: 465, secure: true },
  { id: 'cpanel', label: 'cPanel / Domain', host: 'mail.yourdomain.com', port: 465, secure: true },
  { id: 'outlook', label: 'Outlook / 365', host: 'smtp.office365.com', port: 587, secure: false },
];

function isValidEmailAddress(email: string): boolean {
  const clean = String(email || '').trim();
  return clean.length >= 5 && clean.length <= 254 && !/[\r\n]/.test(clean) && EMAIL_REGEX.test(clean);
}

function isValidFromEmail(raw: string): boolean {
  const clean = String(raw || '').trim();
  if (!clean || clean.length > 254 || /[\r\n]/.test(clean)) return false;
  const angleMatch = clean.match(/^[^<>]{1,120}<([^<>]+)>$/);
  if (angleMatch) {
    return isValidEmailAddress(angleMatch[1].trim());
  }
  return isValidEmailAddress(clean);
}

function isFreeWebmailSender(raw: string): boolean {
  const clean = String(raw || '').trim().toLowerCase();
  if (!clean) return false;
  return clean.includes('@gmail.com') || clean.includes('@googlemail.com');
}

function isSafePublicSmtpHost(host: string): boolean {
  const clean = String(host || '').trim().toLowerCase();
  if (!clean || clean.length > 160 || /\s/.test(clean)) return false;
  if (
    clean === 'localhost' ||
    clean.endsWith('.local') ||
    clean.endsWith('.internal') ||
    /^(127\.|10\.|192\.168\.|169\.254\.|0\.|172\.(1[6-9]|2\d|3[01])\.)/.test(clean)
  ) {
    return false;
  }
  return /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(clean);
}

function maskSecretValue(raw: string, savedLast4?: string): string {
  const clean = String(raw || '').trim();
  const tail = clean.length >= 4 ? clean.slice(-4) : String(savedLast4 || '').trim().slice(-4);
  if (!clean && !tail) return 'Not Configured';
  if (!tail) return '••••••••';
  const prefix = clean.startsWith('re_') ? 're_' : '';
  return `${prefix}••••••••${tail}`;
}

function makeClientDocId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function buildMaskedEmailStatusFromDoc(
  data: Record<string, unknown> | undefined,
  message?: string
): AdminEmailConfigStatus {
  const rawMode = String(data?.providerMode || 'auto').trim();
  const providerMode: EmailProviderMode =
    rawMode === 'smtp' || rawMode === 'resend' ? rawMode : 'auto';

  const resendApiKey = String(data?.resendApiKey || '').trim();
  const resendApiKeyLast4 =
    String(data?.resendApiKeyLast4 || '').trim() ||
    (resendApiKey.length >= 4 ? resendApiKey.slice(-4) : '');
  const databaseFromEmail = String(data?.resendFromEmail || '').trim();

  const smtpHost = String(data?.smtpHost || '').trim();
  const parsedPort = Number(data?.smtpPort);
  const smtpPort =
    Number.isFinite(parsedPort) && parsedPort >= 1 && parsedPort <= 65535
      ? Math.round(parsedPort)
      : 465;
  const smtpSecure = typeof data?.smtpSecure === 'boolean' ? data.smtpSecure : smtpPort === 465;
  const smtpUser = String(data?.smtpUser || '').trim();
  const smtpPass = String(data?.smtpPass || '').trim();
  const smtpPassLast4 =
    String(data?.smtpPassLast4 || '').trim() || (smtpPass.length >= 4 ? smtpPass.slice(-4) : '');
  const smtpFromName = String(data?.smtpFromName || 'Alphatrdx.com').trim() || 'Alphatrdx.com';
  const smtpFromEmail = String(data?.smtpFromEmail || '').trim();

  const hasDatabaseApiKey = Boolean(resendApiKey);
  const hasDatabaseSmtpPass = Boolean(smtpPass);
  const smtpConfigured = Boolean(smtpHost && smtpUser && smtpPass);
  const apiKeyConfigured = hasDatabaseApiKey;

  let activeProvider: 'smtp' | 'resend' | 'none' = 'none';
  if (providerMode === 'smtp') {
    activeProvider = smtpConfigured ? 'smtp' : apiKeyConfigured ? 'resend' : 'none';
  } else if (providerMode === 'resend') {
    activeProvider = apiKeyConfigured ? 'resend' : smtpConfigured ? 'smtp' : 'none';
  } else {
    activeProvider = apiKeyConfigured ? 'resend' : smtpConfigured ? 'smtp' : 'none';
  }

  return {
    ok: true,
    providerMode,
    activeProvider,
    apiKeyConfigured,
    apiKeyMasked: apiKeyConfigured ? maskSecretValue(resendApiKey, resendApiKeyLast4) : 'Not Configured',
    apiKeyLast4: resendApiKeyLast4,
    hasDatabaseApiKey,
    hasEnvApiKey: false,
    activeApiKeySource: hasDatabaseApiKey ? 'database' : 'none',
    fromEmail: resolveSafeSenderEmail(databaseFromEmail || DEFAULT_FROM_EMAIL),
    databaseFromEmail,
    envFromEmail: '',
    activeFromEmailSource: databaseFromEmail ? 'database' : 'default',
    smtpConfigured,
    smtpHost,
    smtpPort,
    smtpSecure,
    smtpUser,
    smtpFromName,
    smtpFromEmail,
    smtpPassConfigured: hasDatabaseSmtpPass,
    smtpPassMasked: hasDatabaseSmtpPass ? maskSecretValue(smtpPass, smtpPassLast4) : 'Not Configured',
    smtpPassLast4,
    hasDatabaseSmtpPass,
    hasEnvSmtp: false,
    activeSmtpSource: smtpConfigured ? 'database' : 'none',
    automation: {
      welcomeEmailEnabled: data?.welcomeEmailEnabled !== false,
      depositConfirmedEmailEnabled: data?.depositConfirmedEmailEnabled !== false,
      withdrawalStatusEmailEnabled: data?.withdrawalStatusEmailEnabled !== false,
      kycStatusEmailEnabled: data?.kycStatusEmailEnabled !== false,
      loginAlertEmailEnabled: data?.loginAlertEmailEnabled !== false,
    },
    updatedByEmail: String(data?.updatedByEmail || ''),
    updatedAtIso: String(data?.updatedAtIso || ''),
    message,
  };
}

function buildMaskedTelegramStatusFromDoc(
  data: Record<string, unknown> | undefined,
  message?: string
): AdminTelegramConfigStatus {
  const botToken = String(data?.botToken || '').trim();
  const botTokenLast4 =
    String(data?.botTokenLast4 || '').trim() || (botToken.length >= 4 ? botToken.slice(-4) : '');
  const hasDatabaseBotToken = Boolean(botToken);
  const adminChatId = String(data?.adminChatId || '').trim();
  const parsedThreshold = Number(data?.largeDepositThresholdUsd);

  return {
    ok: true,
    enabled: data?.enabled === true,
    botTokenConfigured: hasDatabaseBotToken,
    botTokenMasked: hasDatabaseBotToken ? maskSecretValue(botToken, botTokenLast4) : 'Not Configured',
    botTokenLast4,
    hasDatabaseBotToken,
    hasEnvBotToken: false,
    activeTokenSource: hasDatabaseBotToken ? 'database' : 'none',
    adminChatId,
    envAdminChatId: '',
    alertOnDeposits: data?.alertOnDeposits !== false,
    largeDepositThresholdUsd:
      Number.isFinite(parsedThreshold) && parsedThreshold >= 0 ? parsedThreshold : 100,
    alertOnKyc: data?.alertOnKyc !== false,
    alertOnWithdrawals: data?.alertOnWithdrawals !== false,
    updatedByEmail: String(data?.updatedByEmail || ''),
    updatedAtIso: String(data?.updatedAtIso || ''),
    message,
  };
}

export const AdminResendEmailSettingsPanel: React.FC<AdminResendEmailSettingsPanelProps> = ({
  authUserEmail,
  getIdToken,
  allUsers = [],
  auditLogs,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<SubTab>('credentials');

  // Email & SMTP Config State
  const [config, setConfig] = useState<AdminEmailConfigStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [providerMode, setProviderMode] = useState<EmailProviderMode>('auto');

  // Company Email (SMTP + Pass Key) Form State
  const [smtpHost, setSmtpHost] = useState('');
  const [smtpPort, setSmtpPort] = useState('465');
  const [smtpSecure, setSmtpSecure] = useState(true);
  const [smtpUser, setSmtpUser] = useState('');
  const [newSmtpPass, setNewSmtpPass] = useState('');
  const [showNewSmtpPass, setShowNewSmtpPass] = useState(false);
  const [smtpFromName, setSmtpFromName] = useState('Alphatrdx.com');
  const [smtpFromEmail, setSmtpFromEmail] = useState('');

  // Resend API Form State
  const [newApiKey, setNewApiKey] = useState('');
  const [showNewKey, setShowNewKey] = useState(false);
  const [fromEmailInput, setFromEmailInput] = useState('');

  // Automation Event Toggles
  const [automation, setAutomation] = useState<EmailAutomationToggles>({
    welcomeEmailEnabled: true,
    depositConfirmedEmailEnabled: true,
    withdrawalStatusEmailEnabled: true,
    kycStatusEmailEnabled: true,
    loginAlertEmailEnabled: true,
  });

  const [saving, setSaving] = useState(false);
  const [healthModalOpen, setHealthModalOpen] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  // Test Email State
  const [testRecipient, setTestRecipient] = useState(authUserEmail || '');
  const [testProvider, setTestProvider] = useState<'auto' | 'smtp' | 'resend'>('auto');
  const [sendingTest, setSendingTest] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
    messageId?: string;
    providerUsed?: string;
    fromEmail?: string;
  } | null>(null);

  // Bulk Email Broadcast State
  const [broadcastSegment, setBroadcastSegment] = useState<
    'all' | 'investors' | 'kyc_approved' | 'kyc_pending' | 'mentors' | 'custom'
  >('all');
  const [customEmailsRaw, setCustomEmailsRaw] = useState('');
  const [broadcastSubject, setBroadcastSubject] = useState('');
  const [broadcastBody, setBroadcastBody] = useState(
    'Hello {{name}},\n\nWe have an important platform update from the Alphatrdx.com Desk.'
  );
  const [sendingBroadcast, setSendingBroadcast] = useState(false);
  const [broadcastResult, setBroadcastResult] = useState<{
    ok: boolean;
    message: string;
    sentCount?: number;
    failedCount?: number;
  } | null>(null);

  // Telegram Admin Bot State
  const [tgConfig, setTgConfig] = useState<AdminTelegramConfigStatus | null>(null);
  const [tgEnabled, setTgEnabled] = useState(true);
  const [newTgToken, setNewTgToken] = useState('');
  const [showNewTgToken, setShowNewTgToken] = useState(false);
  const [tgChatId, setTgChatId] = useState('');
  const [showTgChatId, setShowTgChatId] = useState(false);
  const [tgAlertDeposits, setTgAlertDeposits] = useState(true);
  const [tgDepositThreshold, setTgDepositThreshold] = useState('100');
  const [tgAlertKyc, setTgAlertKyc] = useState(true);
  const [tgAlertWithdrawals, setTgAlertWithdrawals] = useState(true);
  const [savingTg, setSavingTg] = useState(false);
  const [testingTg, setTestingTg] = useState(false);
  const [tgFeedback, setTgFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const maskShortValue = (raw: string): string => {
    const clean = String(raw || '').trim();
    if (!clean) return 'Not Configured';
    if (clean.length <= 4) return '••••';
    return `••••••${clean.slice(-4)}`;
  };

  useEffect(() => {
    if (authUserEmail && !testRecipient) {
      setTestRecipient(authUserEmail);
    }
  }, [authUserEmail, testRecipient]);

  const applyEmailConfigState = (st: AdminEmailConfigStatus) => {
    setConfig(st);
    setProviderMode(st.providerMode || 'auto');
    setSmtpHost(st.smtpHost || '');
    setSmtpPort(String(st.smtpPort || 465));
    setSmtpSecure(st.smtpSecure ?? true);
    setSmtpUser(st.smtpUser || '');
    setSmtpFromName(st.smtpFromName || 'Alphatrdx.com');
    setSmtpFromEmail(st.smtpFromEmail || '');
    setFromEmailInput(st.databaseFromEmail || '');
    if (st.automation) setAutomation(st.automation);
  };

  const applyTelegramConfigState = (st: AdminTelegramConfigStatus) => {
    setTgConfig(st);
    setTgEnabled(st.botTokenConfigured ? st.enabled : true);
    setTgChatId(st.adminChatId || '');
    setTgAlertDeposits(st.alertOnDeposits);
    setTgDepositThreshold(String(st.largeDepositThresholdUsd ?? 100));
    setTgAlertKyc(st.alertOnKyc);
    setTgAlertWithdrawals(st.alertOnWithdrawals);
  };

  const fetchAllConfigs = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setLoadError(null);
    try {
      const [emailSnap, tgSnap] = await Promise.all([
        getDoc(doc(db, 'adminSecrets', 'emailConfig')),
        getDoc(doc(db, 'adminSecrets', 'telegramConfig')),
      ]);

      const emailRaw = emailSnap.exists()
        ? (emailSnap.data() as Record<string, unknown>)
        : undefined;
      applyEmailConfigState(buildMaskedEmailStatusFromDoc(emailRaw));

      const tgRaw = tgSnap.exists() ? (tgSnap.data() as Record<string, unknown>) : undefined;
      applyTelegramConfigState(buildMaskedTelegramStatusFromDoc(tgRaw));
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Unable to load Email & Telegram configuration from Firestore.'
      );
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchAllConfigs(false);
  }, [fetchAllConfigs]);

  const broadcastRecipients = useMemo(() => {
    if (broadcastSegment === 'custom') {
      return customEmailsRaw
        .split(/[\n,;]+/)
        .map((s) => s.trim())
        .filter((s) => s.includes('@'))
        .map((email) => ({ email, name: 'Valued Client' }));
    }
    const filtered = allUsers.filter((u) => {
      if (!u.email) return false;
      if (broadcastSegment === 'investors') return Number(u.totalInvested || 0) > 0;
      if (broadcastSegment === 'kyc_approved') return u.kycStatus === 'approved';
      if (broadcastSegment === 'kyc_pending') return u.kycStatus !== 'approved';
      if (broadcastSegment === 'mentors') return u.isMentor === true;
      return true;
    });
    return filtered.map((u) => ({ email: u.email, name: u.fullName || u.handle || 'Investor' }));
  }, [allUsers, broadcastSegment, customEmailsRaw]);

  const relevantAuditLogs = useMemo(
    () =>
      auditLogs
        .filter(
          (l) =>
            l.eventType === 'EMAIL_API_CONFIG_UPDATED' ||
            l.eventType === 'EMAIL_API_TEST_SENT' ||
            l.eventType === 'TELEGRAM_CONFIG_UPDATED' ||
            l.eventType === 'TELEGRAM_TEST_SENT' ||
            l.eventType === 'BULK_EMAIL_BROADCAST_SENT'
        )
        .slice(0, 25),
    [auditLogs]
  );

  const handleSaveEmailConfig = async (overrides?: {
    clearDatabaseApiKey?: boolean;
    clearDatabaseFromEmail?: boolean;
    clearDatabaseSmtpPass?: boolean;
  }) => {
    setSaveFeedback(null);
    setSaving(true);
    try {
      const currentUser = auth.currentUser;
      if (!currentUser?.uid) {
        throw new Error('Super Admin Firebase session not active. Please sign in again.');
      }

      const incomingKey = newApiKey.trim();
      const incomingFrom = fromEmailInput.trim();
      const incomingSmtpHost = smtpHost.trim();
      const incomingSmtpUser = smtpUser.trim();
      const incomingSmtpPass = newSmtpPass.trim();
      const incomingSmtpFromName = smtpFromName.trim().slice(0, 120) || 'Alphatrdx.com';
      const incomingSmtpFromEmail = smtpFromEmail.trim();
      const parsedPort = Number(smtpPort);

      if (incomingKey && !/^[\x21-\x7E]{8,200}$/.test(incomingKey)) {
        throw new Error(
          'Invalid RESEND_API_KEY format. Enter 8–200 printable characters with no spaces.'
        );
      }

      if (incomingFrom && !isValidFromEmail(incomingFrom)) {
        throw new Error(
          'Invalid RESEND_FROM_EMAIL format. Use sender@yourdomain.com or "ALPHATRDX <sender@yourdomain.com>".'
        );
      }

      if (incomingSmtpHost && !isSafePublicSmtpHost(incomingSmtpHost)) {
        throw new Error(
          'Invalid SMTP Host. Enter a valid public mail server hostname (e.g. smtp.gmail.com, smtp.zoho.com, smtp.hostinger.com).'
        );
      }

      if (incomingSmtpUser && !isValidEmailAddress(incomingSmtpUser)) {
        throw new Error('Invalid Company Email (SMTP Username). Enter a valid email address.');
      }

      if (incomingSmtpFromEmail && !isValidFromEmail(incomingSmtpFromEmail)) {
        throw new Error(
          'Invalid SMTP From Email format. Use support@yourdomain.com or "ALPHATRDX <support@yourdomain.com>".'
        );
      }

      if (incomingSmtpPass && (incomingSmtpPass.length < 4 || incomingSmtpPass.length > 220)) {
        throw new Error('SMTP Pass Key / App Password must be between 4 and 220 characters.');
      }

      // Try Node/Express backend first so in-memory cache + Firestore + sanitized audit logs update atomically.
      // Fall back cleanly to direct Firestore write when deployed statically (e.g. Cloudflare Pages).
      let syncedViaServer = false;
      let serverMsg = '';
      try {
        const token = await getIdToken();
        const apiRes = await fetch('/api/admin/email-config', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            providerMode,
            resendApiKey: incomingKey || undefined,
            resendFromEmail: overrides?.clearDatabaseFromEmail ? '' : incomingFrom,
            clearDatabaseApiKey: Boolean(overrides?.clearDatabaseApiKey),
            clearDatabaseFromEmail: Boolean(overrides?.clearDatabaseFromEmail),
            smtpHost: incomingSmtpHost,
            smtpPort:
              Number.isFinite(parsedPort) && parsedPort >= 1 && parsedPort <= 65535
                ? Math.round(parsedPort)
                : 465,
            smtpSecure,
            smtpUser: incomingSmtpUser,
            smtpPass: incomingSmtpPass || undefined,
            smtpFromName: incomingSmtpFromName,
            smtpFromEmail: incomingSmtpFromEmail,
            clearDatabaseSmtpPass: Boolean(overrides?.clearDatabaseSmtpPass),
            automation: {
              welcomeEmailEnabled: Boolean(automation.welcomeEmailEnabled),
              depositConfirmedEmailEnabled: Boolean(automation.depositConfirmedEmailEnabled),
              withdrawalStatusEmailEnabled: Boolean(automation.withdrawalStatusEmailEnabled),
              kycStatusEmailEnabled: Boolean(automation.kycStatusEmailEnabled),
              loginAlertEmailEnabled: Boolean(automation.loginAlertEmailEnabled),
            },
          }),
        });

        if (apiRes.status !== 404 && apiRes.status !== 405) {
          const apiData = (await apiRes.json().catch(() => ({}))) as AdminEmailConfigStatus & {
            error?: string;
          };
          if (!apiRes.ok || !apiData.ok) {
            throw new Error(apiData.error || `Failed to save email settings (HTTP ${apiRes.status}).`);
          }
          applyEmailConfigState(apiData);
          serverMsg = apiData.message || '';
          syncedViaServer = true;
        }
      } catch (apiErr) {
        // Re-throw explicit API validation/auth errors; only fall back on network/static 404/405.
        if (apiErr instanceof Error && !/failed to fetch|networkerror/i.test(apiErr.message)) {
          throw apiErr;
        }
      }

      if (!syncedViaServer) {
        const configRef = doc(db, 'adminSecrets', 'emailConfig');
        const existingSnap = await getDoc(configRef);
        const existingDoc = existingSnap.exists()
          ? (existingSnap.data() as Record<string, unknown>)
          : {};

        const prevResendKey = String(existingDoc.resendApiKey || '').trim();
        const prevSmtpPass = String(existingDoc.smtpPass || '').trim();

        const nextResendKey = overrides?.clearDatabaseApiKey ? '' : incomingKey || prevResendKey;
        const nextResendLast4 = nextResendKey.length >= 4 ? nextResendKey.slice(-4) : '';
        const nextResendFrom = overrides?.clearDatabaseFromEmail ? '' : incomingFrom;

        const nextSmtpPort =
          Number.isFinite(parsedPort) && parsedPort >= 1 && parsedPort <= 65535
            ? Math.round(parsedPort)
            : 465;
        const nextSmtpPass = overrides?.clearDatabaseSmtpPass ? '' : incomingSmtpPass || prevSmtpPass;
        const nextSmtpPassLast4 = nextSmtpPass.length >= 4 ? nextSmtpPass.slice(-4) : '';

        const nowIso = new Date().toISOString();
        const actorEmail = (currentUser.email || authUserEmail || 'alphatrdx@gmail.com').trim();

        const nextRecord = {
          providerMode,
          resendApiKey: nextResendKey,
          resendApiKeyLast4: nextResendLast4,
          resendFromEmail: nextResendFrom,
          smtpHost: incomingSmtpHost,
          smtpPort: nextSmtpPort,
          smtpSecure,
          smtpUser: incomingSmtpUser,
          smtpPass: nextSmtpPass,
          smtpPassLast4: nextSmtpPassLast4,
          smtpFromName: incomingSmtpFromName,
          smtpFromEmail: incomingSmtpFromEmail,
          welcomeEmailEnabled: Boolean(automation.welcomeEmailEnabled),
          depositConfirmedEmailEnabled: Boolean(automation.depositConfirmedEmailEnabled),
          withdrawalStatusEmailEnabled: Boolean(automation.withdrawalStatusEmailEnabled),
          kycStatusEmailEnabled: Boolean(automation.kycStatusEmailEnabled),
          loginAlertEmailEnabled: Boolean(automation.loginAlertEmailEnabled),
          updatedByUid: currentUser.uid,
          updatedByEmail: actorEmail,
          updatedAtIso: nowIso,
          updatedAt: serverTimestamp(),
        };

        await setDoc(configRef, nextRecord);

        // Write sanitized audit logs (non-fatal; raw keys & passwords are NEVER logged)
        const summaryParts = [
          `Mode: ${providerMode.toUpperCase()}`,
          incomingSmtpPass
            ? `SMTP Pass Key updated (${maskSecretValue(nextSmtpPass, nextSmtpPassLast4)})`
            : overrides?.clearDatabaseSmtpPass
            ? 'SMTP Pass Key cleared'
            : incomingSmtpUser
            ? `SMTP User: ${incomingSmtpUser}`
            : 'SMTP not set',
          incomingKey
            ? `Resend Key updated (${maskSecretValue(nextResendKey, nextResendLast4)})`
            : overrides?.clearDatabaseApiKey
            ? 'Resend Key cleared'
            : nextResendKey
            ? `Resend Key active (${maskSecretValue(nextResendKey, nextResendLast4)})`
            : 'Resend Key unset',
        ];
        const auditDetails = `Email & SMTP settings saved to Firestore. ${summaryParts.join(' | ')}.`.slice(
          0,
          490
        );

        await Promise.allSettled([
          setDoc(doc(db, 'auditLogs', makeClientDocId('aud')), {
            actorUid: currentUser.uid,
            actorEmail,
            actorRole: 'admin',
            eventType: 'EMAIL_API_CONFIG_UPDATED',
            targetUid: currentUser.uid,
            network: 'EMAIL_ENGINE',
            txHash: '',
            amountUsd: 0,
            details: auditDetails,
            createdAt: serverTimestamp(),
          }),
          setDoc(doc(db, 'adminLogs', makeClientDocId('alog')), {
            adminUid: currentUser.uid,
            adminEmail: actorEmail,
            action: 'EMAIL_API_CONFIG_UPDATED',
            targetUid: 'emailConfig',
            targetLabel: 'Email, Company SMTP & Alerts',
            details: auditDetails,
            amountUsd: 0,
            createdAt: serverTimestamp(),
          }),
        ]);

        const fallbackMsg =
          !overrides?.clearDatabaseFromEmail && isFreeWebmailSender(incomingFrom)
            ? `Settings saved to Firestore. Note: Free Gmail senders are rejected by Resend, so outbound Resend mail automatically uses ${DEFAULT_FROM_EMAIL}.`
            : 'Resend API, Company Mail & automation settings saved securely to Firestore.';
        applyEmailConfigState(buildMaskedEmailStatusFromDoc(nextRecord, fallbackMsg));
        serverMsg = fallbackMsg;
      }

      // Immediately clear unsaved secrets from browser state
      setNewApiKey('');
      setShowNewKey(false);
      setNewSmtpPass('');
      setShowNewSmtpPass(false);

      const okMsg =
        serverMsg || 'Resend API, Company Mail & automation settings saved securely.';
      setSaveFeedback({ type: 'ok', text: okMsg });
      onNotify('ok', okMsg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save Email & SMTP settings.';
      setSaveFeedback({ type: 'err', text: msg });
      onNotify('err', msg);
    } finally {
      setSaving(false);
    }
  };

  const handleSendTestEmail = async () => {
    setTestResult(null);
    setSendingTest(true);
    try {
      const token = await getIdToken();
      const targetEmail = (testRecipient.trim() || authUserEmail || '').trim();
      if (!isValidEmailAddress(targetEmail)) {
        throw new Error('Enter a valid recipient email address before sending a test email.');
      }

      const savedCfg = await loadResendConfigFromFirestore();
      const effectiveApiKey = newApiKey.trim() || savedCfg.resendApiKey;
      const effectiveFrom = resolveSafeSenderEmail(
        fromEmailInput.trim() || smtpFromEmail.trim() || savedCfg.fromEmail || DEFAULT_FROM_EMAIL
      );

      const result = await sendViaSendEmailEndpoint({
        idToken: token,
        to: targetEmail,
        apiKey: effectiveApiKey || undefined,
        from: effectiveFrom,
        forceProvider: testProvider === 'auto' ? undefined : testProvider,
      });

      if (!result.success) {
        const errMsg = result.error || 'Failed to send test email via /api/send-email.';
        setTestResult({
          ok: false,
          message: errMsg,
          providerUsed: result.providerUsed,
          fromEmail: result.fromEmail,
        });
        onNotify('err', errMsg);
        return;
      }

      const okMsg =
        result.message ||
        `Live test email delivered to ${targetEmail}${result.id ? ` (ID: ${result.id})` : ''}.`;
      setTestResult({
        ok: true,
        message: okMsg,
        messageId: result.messageId || result.id,
        providerUsed: result.providerUsed,
        fromEmail: result.fromEmail,
      });
      onNotify('ok', okMsg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to send test email.';
      setTestResult({ ok: false, message: msg });
      onNotify('err', msg);
    } finally {
      setSendingTest(false);
    }
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    setBroadcastResult(null);
    if (broadcastRecipients.length === 0) {
      setBroadcastResult({ ok: false, message: 'No recipients in selected audience segment.' });
      return;
    }
    setSendingBroadcast(true);
    try {
      const token = await getIdToken();
      const segmentNames: Record<typeof broadcastSegment, string> = {
        all: 'All Platform Clients',
        investors: 'Active Investors',
        kyc_approved: 'KYC Verified Clients',
        kyc_pending: 'Pending / Unverified KYC Clients',
        mentors: 'Active Mentors',
        custom: 'Custom Recipient List',
      };
      const res = await fetch('/api/admin/email/broadcast', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          segmentLabel: segmentNames[broadcastSegment],
          subject: broadcastSubject.trim(),
          message: broadcastBody.trim(),
          recipients: broadcastRecipients,
        }),
      });

      // Cloudflare Pages deployment fallback: dispatch via /api/send-email edge function
      if (res.status === 404 || res.status === 405) {
        const savedCfg = await loadResendConfigFromFirestore();
        const effectiveApiKey = newApiKey.trim() || savedCfg.resendApiKey;
        const effectiveFrom = resolveSafeSenderEmail(
          fromEmailInput.trim() || smtpFromEmail.trim() || savedCfg.fromEmail || DEFAULT_FROM_EMAIL
        );
        const batch = broadcastRecipients.slice(0, 150);
        const rawBody = broadcastBody.trim();
        const hasNameToken = /\{\{\s*name\s*\}\}/i.test(rawBody);

        if (!hasNameToken) {
          const bulkRes = await sendViaSendEmailEndpoint({
            idToken: token,
            to: batch.map((r) => r.email),
            subject: broadcastSubject.trim(),
            text: rawBody,
            apiKey: effectiveApiKey || undefined,
            from: effectiveFrom,
          });
          const sentCount = bulkRes.sentCount ?? (bulkRes.success ? batch.length : 0);
          const failedCount = bulkRes.failedCount ?? (bulkRes.success ? 0 : batch.length);
          const msg = bulkRes.success
            ? bulkRes.message ||
              `Broadcast dispatched via /api/send-email: ${sentCount} delivered${
                failedCount > 0 ? `, ${failedCount} failed` : ''
              }.`
            : bulkRes.error || 'Broadcast failed via /api/send-email.';
          setBroadcastResult({ ok: bulkRes.success, message: msg, sentCount, failedCount });
          onNotify(bulkRes.success ? 'ok' : 'err', msg);
          return;
        }

        let sentCount = 0;
        let failedCount = 0;
        let lastError = '';
        for (let i = 0; i < batch.length; i += 5) {
          const slice = batch.slice(i, i + 5);
          const chunkResults = await Promise.all(
            slice.map((recipient) => {
              const personalized = rawBody.replace(
                /\{\{\s*name\s*\}\}/gi,
                recipient.name || 'Valued Client'
              );
              return sendViaSendEmailEndpoint({
                idToken: token,
                to: recipient.email,
                subject: broadcastSubject.trim(),
                text: personalized,
                apiKey: effectiveApiKey || undefined,
                from: effectiveFrom,
              });
            })
          );
          for (const singleRes of chunkResults) {
            if (singleRes.success) {
              sentCount += 1;
            } else {
              failedCount += 1;
              if (!lastError && singleRes.error) lastError = singleRes.error;
            }
          }
        }
        const ok = sentCount > 0;
        const msg = ok
          ? `Broadcast dispatched via /api/send-email: ${sentCount} delivered${
              failedCount > 0 ? `, ${failedCount} failed${lastError ? ` (${lastError})` : ''}` : ''
            }.`
          : lastError || 'Broadcast could not be delivered. Verify your saved RESEND_API_KEY first.';
        setBroadcastResult({ ok, message: msg, sentCount, failedCount });
        onNotify(ok ? 'ok' : 'err', msg);
        return;
      }

      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        sentCount?: number;
        failedCount?: number;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || data.message || 'Broadcast failed.');
      }
      const msg = data.message || 'Broadcast completed.';
      setBroadcastResult({
        ok: Boolean(data.ok),
        message: msg,
        sentCount: data.sentCount,
        failedCount: data.failedCount,
      });
      onNotify(data.ok ? 'ok' : 'err', msg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Broadcast request failed.';
      setBroadcastResult({ ok: false, message: msg });
      onNotify('err', msg);
    } finally {
      setSendingBroadcast(false);
    }
  };

  const handleSaveTelegram = async (clearToken = false) => {
    setTgFeedback(null);
    setSavingTg(true);
    try {
      const currentUser = auth.currentUser;
      if (!currentUser?.uid) {
        throw new Error('Super Admin Firebase session not active. Please sign in again.');
      }

      const incomingToken = newTgToken.trim();
      const incomingChatId = tgChatId.trim();

      if (incomingToken && !/^[0-9]{5,15}:[A-Za-z0-9_-]{20,100}$/.test(incomingToken)) {
        throw new Error(
          'Invalid Telegram Bot Token format. Expected format like 123456789:ABCdefGHIjklMNO... from @BotFather.'
        );
      }

      if (incomingChatId && !/^-?[0-9]{4,24}$/.test(incomingChatId)) {
        throw new Error(
          'Invalid Telegram Chat ID. Enter a numeric Chat/Channel ID (e.g. 123456789 or -1001234567890).'
        );
      }

      const tgRef = doc(db, 'adminSecrets', 'telegramConfig');
      const existingSnap = await getDoc(tgRef);
      const existingDoc = existingSnap.exists()
        ? (existingSnap.data() as Record<string, unknown>)
        : {};

      const prevToken = String(existingDoc.botToken || '').trim();
      const nextToken = clearToken ? '' : incomingToken || prevToken;
      const nextLast4 = nextToken.length >= 4 ? nextToken.slice(-4) : '';
      const parsedThreshold = Number(tgDepositThreshold);
      const nextThreshold =
        Number.isFinite(parsedThreshold) && parsedThreshold >= 0
          ? Math.min(10_000_000, parsedThreshold)
          : 100;

      const nowIso = new Date().toISOString();
      const actorEmail = (currentUser.email || authUserEmail || 'alphatrdx@gmail.com').trim();

      const nextRecord = {
        enabled: Boolean(tgEnabled),
        botToken: nextToken,
        botTokenLast4: nextLast4,
        adminChatId: incomingChatId,
        alertOnDeposits: Boolean(tgAlertDeposits),
        largeDepositThresholdUsd: nextThreshold,
        alertOnKyc: Boolean(tgAlertKyc),
        alertOnWithdrawals: Boolean(tgAlertWithdrawals),
        updatedByUid: currentUser.uid,
        updatedByEmail: actorEmail,
        updatedAtIso: nowIso,
        updatedAt: serverTimestamp(),
      };

      await setDoc(tgRef, nextRecord);

      const maskedChatAudit = incomingChatId ? maskShortValue(incomingChatId) : 'Unset';
      const auditDetails = `Telegram Admin Bot updated in Firestore. Enabled: ${
        nextRecord.enabled ? 'ON' : 'OFF'
      }, Chat ID: ${maskedChatAudit}, Token: ${
        nextToken ? maskSecretValue(nextToken, nextLast4) : 'Cleared'
      }, Deposit Threshold: $${nextThreshold}.`.slice(0, 490);

      await Promise.allSettled([
        setDoc(doc(db, 'auditLogs', makeClientDocId('aud')), {
          actorUid: currentUser.uid,
          actorEmail,
          actorRole: 'admin',
          eventType: 'TELEGRAM_CONFIG_UPDATED',
          targetUid: currentUser.uid,
          network: 'TELEGRAM_BOT',
          txHash: '',
          amountUsd: 0,
          details: auditDetails,
          createdAt: serverTimestamp(),
        }),
        setDoc(doc(db, 'adminLogs', makeClientDocId('alog')), {
          adminUid: currentUser.uid,
          adminEmail: actorEmail,
          action: 'TELEGRAM_CONFIG_UPDATED',
          targetUid: 'telegramConfig',
          targetLabel: 'Telegram Admin Bot Alerts',
          details: auditDetails,
          amountUsd: 0,
          createdAt: serverTimestamp(),
        }),
      ]);

      const okMsg = 'Telegram Admin Bot settings saved directly to Firebase Firestore.';
      applyTelegramConfigState(buildMaskedTelegramStatusFromDoc(nextRecord, okMsg));
      setNewTgToken('');
      setShowNewTgToken(false);
      setTgFeedback({ type: 'ok', text: okMsg });
      onNotify('ok', okMsg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save Telegram settings.';
      setTgFeedback({ type: 'err', text: msg });
      onNotify('err', msg);
    } finally {
      setSavingTg(false);
    }
  };

  const handleTestTelegram = async () => {
    setTgFeedback(null);
    setTestingTg(true);
    try {
      const token = await getIdToken();
      const res = await fetch('/api/admin/telegram-config/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };

      // Static-only host fallback (e.g. GitHub Pages / Workers Static Assets / dist-only upload):
      // when the /api/admin/telegram-config/test edge function is unavailable (404/405),
      // let the authenticated Super Admin verify their own saved Firestore bot config directly.
      if (res.status === 404 || res.status === 405) {
        const currentUser = auth.currentUser;
        if (!currentUser?.uid) {
          throw new Error('Super Admin Firebase session not active. Please sign in again.');
        }
        const tgSnap = await getDoc(doc(db, 'adminSecrets', 'telegramConfig'));
        const tgDoc = tgSnap.exists() ? (tgSnap.data() as Record<string, unknown>) : {};
        const botToken = String(tgDoc.botToken || '').trim();
        const adminChatId = String(tgDoc.adminChatId || '').trim();

        if (!botToken || !adminChatId) {
          throw new Error(
            'Save a valid Telegram Bot Token and Admin Chat ID first, then click Send Test Alert.'
          );
        }
        if (!/^[0-9]{5,15}:[A-Za-z0-9_-]{20,100}$/.test(botToken)) {
          throw new Error('Saved Telegram Bot Token format is invalid. Please update it from @BotFather.');
        }
        if (!/^-?[0-9]{4,24}$/.test(adminChatId)) {
          throw new Error('Saved Telegram Admin Chat ID must be numeric (e.g. 123456789 or -1001234567890).');
        }

        const escapeHtml = (raw: string) =>
          raw
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
        const actorEmail = (currentUser.email || authUserEmail || 'alphatrdx@gmail.com').trim();
        const nowUtc = new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
        const messageText =
          `✅ <b>ALPHATRDX Admin Bot Connected!</b>\n` +
          `Triggered by: <b>${escapeHtml(actorEmail)}</b>\n` +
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
        const tgData = (await tgRes.json().catch(() => ({}))) as {
          ok?: boolean;
          description?: string;
          result?: { message_id?: number | string };
        };
        if (!tgRes.ok || tgData.ok !== true) {
          const safeDesc = String(tgData.description || `Telegram API error (HTTP ${tgRes.status}).`)
            .replaceAll(botToken, '[REDACTED]')
            .slice(0, 220);
          throw new Error(safeDesc);
        }

        const messageId =
          tgData.result?.message_id !== undefined ? String(tgData.result.message_id) : '';
        try {
          await setDoc(doc(db, 'auditLogs', makeClientDocId('aud')), {
            actorUid: currentUser.uid,
            actorEmail,
            actorRole: 'admin',
            eventType: 'TELEGRAM_TEST_SENT',
            targetUid: currentUser.uid,
            network: 'TELEGRAM_BOT',
            txHash: messageId.slice(0, 120),
            amountUsd: 0,
            details: `Sent Telegram Admin Bot test alert to Chat ID ${maskShortValue(adminChatId)} (direct fallback).`,
            createdAt: serverTimestamp(),
          });
        } catch {
          // Non-blocking audit log write
        }

        const okMsg = `Telegram test alert delivered successfully${
          messageId ? ` (Message #${messageId})` : ''
        }.`;
        setTgFeedback({ type: 'ok', text: okMsg });
        onNotify('ok', okMsg);
        return;
      }

      if (!res.ok || !data.ok) {
        const errMsg = data.error || `Telegram test alert failed (HTTP ${res.status}).`;
        throw new Error(errMsg);
      }
      const okMsg = data.message || 'Telegram test alert sent!';
      setTgFeedback({ type: 'ok', text: okMsg });
      onNotify('ok', okMsg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to send Telegram test alert.';
      setTgFeedback({ type: 'err', text: msg });
      onNotify('err', msg);
    } finally {
      setTestingTg(false);
    }
  };

  return (
    <section className="space-y-6">
      {/* Top Hero Banner */}
      <div className="bg-gradient-to-r from-[#0B111E] via-[#101C33] to-[#0D2136] text-white rounded-2xl p-6 border border-slate-800 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-[11px] font-semibold">
              <ShieldCheck className="w-3.5 h-3.5" />
              Database-Primary Secret Vault &bull; Masked UI &bull; Zero-Redeploy Updates
            </div>
            <h2 className="font-display font-bold text-xl tracking-tight flex items-center gap-2">
              <Mail className="w-5 h-5 text-emerald-400" />
              Integration &amp; Notifications
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              Securely manage your outbound transactional email engine via{' '}
              <code className="text-emerald-300">RESEND_API_KEY</code> and{' '}
              <code className="text-emerald-300">RESEND_FROM_EMAIL</code> (defaults to{' '}
              <code className="text-emerald-300">{DEFAULT_FROM_EMAIL}</code>), plus optional Company
              SMTP (<code className="text-slate-200">SMTP_*</code>) and Telegram Bot alerts (
              <code className="text-sky-300">TELEGRAM_BOT_TOKEN</code>,{' '}
              <code className="text-sky-300">TELEGRAM_ADMIN_CHAT_ID</code>). All credentials are
              stored strictly in the admin-only Firestore vault, masked in the UI, and never logged.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setHealthModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/35 text-xs font-bold text-amber-200 transition-colors"
            >
              <Activity className="w-3.5 h-3.5" />
              Env Health Check
            </button>
            <button
              type="button"
              onClick={() => void fetchAllConfigs(false)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white transition-colors disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Sub-Navigation Pills */}
        <div className="mt-5 flex flex-wrap gap-2 border-t border-white/10 pt-4">
          {[
            { id: 'credentials' as const, label: 'Resend, SMTP & Telegram', Icon: KeyRound },
            { id: 'automation' as const, label: 'Auto-Email Alerts', Icon: Bell },
            { id: 'broadcast' as const, label: 'Bulk Email Campaign', Icon: Megaphone },
            { id: 'telegram' as const, label: 'Telegram Setup Guide', Icon: Bot },
          ].map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                subTab === id
                  ? 'bg-emerald-500 text-slate-950 shadow-xs'
                  : 'bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {loadError && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl p-4 flex items-start gap-3 text-xs">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
          <div>
            <div className="font-bold">Could not load settings</div>
            <p className="mt-0.5 text-rose-700">{loadError}</p>
          </div>
        </div>
      )}

      {!loading &&
        ((!config?.apiKeyConfigured && !config?.smtpConfigured) ||
          !tgConfig?.botTokenConfigured ||
          !tgConfig?.adminChatId) && (
          <div className="rounded-2xl border border-amber-400/35 bg-gradient-to-r from-[#171206] via-[#13110c] to-[#0b0f1a] text-amber-100 p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm">
            <div className="flex items-start gap-3 min-w-0">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs">
                <div className="font-bold text-amber-200">
                  Missing backend secrets detected in Firestore vault
                </div>
                <p className="text-slate-300 mt-0.5">
                  Run the automated environment health check to verify server env vars (
                  <code className="text-amber-300">RESEND_API_KEY</code>,{' '}
                  <code className="text-amber-300">TELEGRAM_BOT_TOKEN</code>,{' '}
                  <code className="text-amber-300">SMTP_*</code>) and live API connectivity.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setHealthModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold transition shrink-0"
            >
              <Activity className="w-3.5 h-3.5" />
              Run Health Check
            </button>
          </div>
        )}

      <EnvironmentHealthCheckModal
        isOpen={healthModalOpen}
        onClose={() => setHealthModalOpen(false)}
        getIdToken={getIdToken}
        onJumpToCredentials={() => setSubTab('credentials')}
      />

      {/* Live Engine Summary Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 uppercase">
            <span>Active Email Engine</span>
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                config?.activeProvider && config.activeProvider !== 'none'
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-amber-50 text-amber-700 border border-amber-200'
              }`}
            >
              {config?.activeProvider === 'smtp'
                ? 'COMPANY SMTP LIVE'
                : config?.activeProvider === 'resend'
                ? 'RESEND API LIVE'
                : 'NOT CONFIGURED'}
            </span>
          </div>
          <div className="font-mono text-xs font-bold text-slate-900 mt-2 truncate">
            {config?.activeProvider === 'smtp'
              ? config.smtpUser || 'SMTP Active'
              : config?.activeProvider === 'resend'
              ? config.apiKeyMasked
              : 'Add Company Mail or Resend Key below'}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Mode: <strong className="uppercase">{config?.providerMode || 'auto'}</strong>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 uppercase">
            <span>Company Mail (SMTP)</span>
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                config?.smtpConfigured
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {config?.smtpConfigured ? 'CONFIGURED' : 'READY TO ADD'}
            </span>
          </div>
          <div className="font-mono text-xs font-bold text-slate-900 mt-2 truncate">
            {config?.smtpPassConfigured
              ? `${config.smtpUser || 'SMTP'} (${config.smtpPassMasked})`
              : 'Pass Key Not Set'}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 truncate">
            Host: {config?.smtpHost || 'Not set yet'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 uppercase">
            <span>Telegram Admin Bot</span>
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                tgConfig?.enabled && tgConfig?.botTokenConfigured
                  ? 'bg-sky-50 text-sky-700 border border-sky-200'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {tgConfig?.enabled && tgConfig?.botTokenConfigured ? 'ALERTS ON' : 'STANDBY'}
            </span>
          </div>
          <div className="font-mono text-xs font-bold text-slate-900 mt-2 truncate">
            {tgConfig?.botTokenConfigured ? tgConfig.botTokenMasked : 'Bot Token Not Set'}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Chat ID: <span className="font-mono">{maskShortValue(tgConfig?.adminChatId || '')}</span>{' '}
            &bull; Source: <strong className="uppercase">{tgConfig?.activeTokenSource || 'none'}</strong>
          </div>
        </div>
      </div>

      {/* SUB-TAB 1: COMPANY MAIL (SMTP + PASS KEY) & RESEND CREDENTIALS */}
      {subTab === 'credentials' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 space-y-6">
            {/* Delivery Provider Mode */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display font-bold text-slate-900 text-sm">
                    Email Delivery Priority Mode
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Choose whether to send via your own Company Email + Pass Key (SMTP), Resend API,
                    or Auto (automatically uses whichever you configure).
                  </p>
                </div>
                <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
                  {(
                    [
                      { id: 'auto', label: 'Auto' },
                      { id: 'smtp', label: 'Company SMTP' },
                      { id: 'resend', label: 'Resend API' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setProviderMode(m.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                        providerMode === m.id
                          ? 'bg-[#0B111E] text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Primary Resend Transactional Email API Card */}
            <div className="bg-white border border-emerald-200 rounded-2xl p-6 shadow-xs space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display font-bold text-slate-900 text-base flex items-center gap-2">
                      <KeyRound className="w-4 h-4 text-emerald-600" />
                      Resend Transactional Email API
                    </h3>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                        config?.apiKeyConfigured
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}
                    >
                      {config?.apiKeyConfigured ? 'Configured & Masked' : 'Not Configured'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    Powers KYC decisions, account alerts, live test emails, and bulk broadcasts via{' '}
                    <code className="font-mono text-slate-700">/api/send-email</code>. Saved in the
                    admin-only Firestore vault <code className="font-mono">/adminSecrets/emailConfig</code>.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {config?.databaseFromEmail && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSaveEmailConfig({ clearDatabaseFromEmail: true })}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Reset Sender
                    </button>
                  )}
                  {config?.hasDatabaseApiKey && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSaveEmailConfig({ clearDatabaseApiKey: true })}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 hover:text-amber-800"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Clear Resend Key
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Resend API Key{' '}
                    <span className="font-mono text-[10px] text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded ml-1">
                      RESEND_API_KEY
                    </span>
                  </label>
                  <div className="relative">
                    <input
                      type={showNewKey ? 'text' : 'password'}
                      value={newApiKey}
                      onChange={(e) => setNewApiKey(e.target.value)}
                      autoComplete="new-password"
                      placeholder={
                        config?.apiKeyConfigured
                          ? `Saved (${config.apiKeyMasked}) — enter new to replace`
                          : 're_xxxxxxxxxxxxxxxxxxxxxxxxx'
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-500 px-3 py-2.5 pr-9 text-xs font-mono text-slate-900 outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewKey((v) => !v)}
                      aria-label={showNewKey ? 'Hide API key' : 'Show API key'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    >
                      {showNewKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <div className="mt-1.5 text-[11px] text-slate-500 flex items-center justify-between gap-2">
                    <span>
                      Source:{' '}
                      <strong className="uppercase text-slate-700">
                        {config?.activeApiKeySource === 'database'
                          ? 'Firestore Vault'
                          : config?.activeApiKeySource === 'env'
                          ? 'Server Env'
                          : 'Not Set'}
                      </strong>
                    </span>
                    {newApiKey.trim() && !newApiKey.trim().startsWith('re_') && (
                      <span className="text-amber-700 font-semibold">
                        Tip: Resend keys typically start with re_
                      </span>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Default Sender Email{' '}
                    <span className="font-mono text-[10px] text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded ml-1">
                      RESEND_FROM_EMAIL
                    </span>
                  </label>
                  <input
                    type="text"
                    value={fromEmailInput}
                    onChange={(e) => setFromEmailInput(e.target.value)}
                    placeholder={config?.envFromEmail || DEFAULT_FROM_EMAIL}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-500 px-3 py-2.5 text-xs font-mono text-slate-900 outline-none"
                  />
                  <div className="mt-1.5 text-[11px] text-slate-500 truncate">
                    Effective sender:{' '}
                    <strong className="font-mono text-slate-700">
                      {resolveSafeSenderEmail(
                        fromEmailInput.trim() || config?.envFromEmail || DEFAULT_FROM_EMAIL
                      )}
                    </strong>
                  </div>
                </div>
              </div>

              {isFreeWebmailSender(fromEmailInput) && (
                <div className="rounded-xl px-3.5 py-2.5 bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    Resend rejects unverified free domains like <code className="font-mono">@gmail.com</code>.
                    Outbound Resend emails will automatically use{' '}
                    <strong className="font-mono">{DEFAULT_FROM_EMAIL}</strong> until you set a
                    verified custom domain sender.
                  </span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                <div className="text-[11px] text-slate-500">
                  {config?.updatedAtIso
                    ? `Last updated ${formatTimestamp(config.updatedAtIso)}${
                        config.updatedByEmail ? ` by ${config.updatedByEmail}` : ''
                      }`
                    : 'Enter your key and verified sender, then click Save Resend Settings.'}
                </div>
                <button
                  type="button"
                  disabled={saving || loading}
                  onClick={() => void handleSaveEmailConfig()}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition disabled:opacity-50"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  {saving ? 'Saving...' : 'Save Resend Settings'}
                </button>
              </div>
            </div>

            {/* Company Email + Pass Key (SMTP) Card */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <h3 className="font-display font-bold text-slate-900 text-base flex items-center gap-2">
                    <Server className="w-4 h-4 text-emerald-600" />
                    Company Email &amp; Pass Key (SMTP)
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Whenever you purchase your custom company domain email (or use Gmail/Zoho App
                    Password), enter your email &amp; pass key here — activates immediately with zero
                    code changes.
                  </p>
                </div>
                {config?.hasDatabaseSmtpPass && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSaveEmailConfig({ clearDatabaseSmtpPass: true })}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 hover:text-amber-800"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Clear Saved Pass Key
                  </button>
                )}
              </div>

              {/* Quick Mail Provider Presets */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold text-slate-600">Quick SMTP Presets:</div>
                <div className="flex flex-wrap gap-1.5">
                  {SMTP_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setSmtpHost(p.host);
                        setSmtpPort(String(p.port));
                        setSmtpSecure(p.secure);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-emerald-50 hover:text-emerald-800 border border-slate-200 text-[11px] font-semibold text-slate-700 transition"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
                <div className="sm:col-span-6">
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    SMTP Mail Server Host <span className="font-mono text-[10px] text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded ml-1">SMTP_HOST</span>
                  </label>
                  <input
                    type="text"
                    value={smtpHost}
                    onChange={(e) => setSmtpHost(e.target.value)}
                    placeholder="smtp.hostinger.com or smtp.gmail.com"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-500 px-3 py-2.5 text-xs font-mono text-slate-900 outline-none"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Port <span className="font-mono text-[10px] text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded ml-1">SMTP_PORT</span>
                  </label>
                  <input
                    type="number"
                    value={smtpPort}
                    onChange={(e) => {
                      setSmtpPort(e.target.value);
                      if (e.target.value === '465') setSmtpSecure(true);
                      if (e.target.value === '587') setSmtpSecure(false);
                    }}
                    placeholder="465 or 587"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-500 px-3 py-2.5 text-xs font-mono text-slate-900 outline-none"
                  />
                </div>
                <div className="sm:col-span-3 flex items-end">
                  <label className="w-full flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={smtpSecure}
                      onChange={(e) => setSmtpSecure(e.target.checked)}
                      className="rounded border-slate-300 text-emerald-600"
                    />
                    <span className="truncate">SMTP_SECURE (SSL)</span>
                  </label>
                </div>

                <div className="sm:col-span-6">
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    SMTP Username / Email <span className="font-mono text-[10px] text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded ml-1">SMTP_USER</span>
                  </label>
                  <input
                    type="email"
                    value={smtpUser}
                    onChange={(e) => setSmtpUser(e.target.value)}
                    placeholder="support@alphatrdx.com"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-500 px-3 py-2.5 text-xs font-mono text-slate-900 outline-none"
                  />
                </div>

                <div className="sm:col-span-6">
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    SMTP Password / Pass Key <span className="font-mono text-[10px] text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded ml-1">SMTP_PASS</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showNewSmtpPass ? 'text' : 'password'}
                      value={newSmtpPass}
                      onChange={(e) => setNewSmtpPass(e.target.value)}
                      autoComplete="new-password"
                      placeholder={
                        config?.smtpPassConfigured
                          ? `Saved & Masked (${config.smtpPassMasked}) — enter new to replace`
                          : 'Enter SMTP password or App Pass Key'
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-500 px-3 py-2.5 pr-9 text-xs font-mono text-slate-900 outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewSmtpPass((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    >
                      {showNewSmtpPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="sm:col-span-5">
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Sender Display Name
                  </label>
                  <input
                    type="text"
                    value={smtpFromName}
                    onChange={(e) => setSmtpFromName(e.target.value)}
                    placeholder="Alphatrdx.com Security"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-500 px-3 py-2.5 text-xs text-slate-900 outline-none"
                  />
                </div>

                <div className="sm:col-span-7">
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    From Email Address <span className="font-mono text-[10px] text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded ml-1">SMTP_FROM_EMAIL</span>
                  </label>
                  <input
                    type="text"
                    value={smtpFromEmail}
                    onChange={(e) => setSmtpFromEmail(e.target.value)}
                    placeholder="ALPHATRDX <noreply@alphatrdx.com>"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-500 px-3 py-2.5 text-xs font-mono text-slate-900 outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Primary Telegram Admin Bot Card (All Requested Keys Together) */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <h3 className="font-display font-bold text-slate-900 text-base flex items-center gap-2">
                    <Bot className="w-4 h-4 text-sky-600" />
                    Telegram Admin Bot Alerts (Primary Database Config)
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Saved in Firestore <code className="font-mono">/adminSecrets/telegramConfig</code>, masked in the UI, and used as the primary configuration for all real-time deposit, withdrawal, and KYC bot alerts.
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tgEnabled}
                      onChange={(e) => setTgEnabled(e.target.checked)}
                      className="rounded border-slate-300 text-sky-600 w-4 h-4"
                    />
                    Alerts Enabled
                  </label>
                  {tgConfig?.hasDatabaseBotToken && (
                    <button
                      type="button"
                      disabled={savingTg}
                      onClick={() => void handleSaveTelegram(true)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 hover:text-amber-800"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Clear Token
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
                <div className="sm:col-span-6">
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Bot Token <span className="font-mono text-[10px] text-sky-700 bg-sky-50 px-1.5 py-0.5 rounded ml-1">TELEGRAM_BOT_TOKEN</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showNewTgToken ? 'text' : 'password'}
                      value={newTgToken}
                      onChange={(e) => setNewTgToken(e.target.value)}
                      autoComplete="new-password"
                      placeholder={
                        tgConfig?.botTokenConfigured
                          ? `Saved & Masked (${tgConfig.botTokenMasked}) — enter new to replace`
                          : '123456789:ABCdefGHIjklMNOpqrSTUvwxYZ'
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-sky-500 px-3 py-2.5 pr-9 text-xs font-mono text-slate-900 outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewTgToken((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    >
                      {showNewTgToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="sm:col-span-6">
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Admin Chat ID <span className="font-mono text-[10px] text-sky-700 bg-sky-50 px-1.5 py-0.5 rounded ml-1">TELEGRAM_ADMIN_CHAT_ID</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showTgChatId ? 'text' : 'password'}
                      value={tgChatId}
                      onChange={(e) => setTgChatId(e.target.value)}
                      placeholder={
                        tgConfig?.adminChatId
                          ? `Saved & Masked (${maskShortValue(tgConfig.adminChatId)})`
                          : 'e.g. 6123456789 or -1001234567890'
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-sky-500 px-3 py-2.5 pr-9 text-xs font-mono text-slate-900 outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowTgChatId((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      title={showTgChatId ? 'Hide Chat ID' : 'Reveal Chat ID'}
                    >
                      {showTgChatId ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="sm:col-span-4">
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Large Deposit Alert Threshold (USD)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={tgDepositThreshold}
                    onChange={(e) => setTgDepositThreshold(e.target.value)}
                    placeholder="100"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-sky-500 px-3 py-2 text-xs font-mono text-slate-900 outline-none"
                  />
                </div>

                <div className="sm:col-span-8 flex flex-wrap items-end gap-2">
                  <label className="flex-1 min-w-[95px] flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tgAlertDeposits}
                      onChange={(e) => setTgAlertDeposits(e.target.checked)}
                      className="rounded border-slate-300 text-sky-600"
                    />
                    Deposits
                  </label>
                  <label className="flex-1 min-w-[110px] flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tgAlertWithdrawals}
                      onChange={(e) => setTgAlertWithdrawals(e.target.checked)}
                      className="rounded border-slate-300 text-sky-600"
                    />
                    Withdrawals
                  </label>
                  <label className="flex-1 min-w-[95px] flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tgAlertKyc}
                      onChange={(e) => setTgAlertKyc(e.target.checked)}
                      className="rounded border-slate-300 text-sky-600"
                    />
                    KYC Alerts
                  </label>
                </div>
              </div>

              {tgFeedback && (
                <div
                  className={`rounded-xl px-4 py-3 text-xs border flex items-start gap-2 ${
                    tgFeedback.type === 'ok'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-rose-50 border-rose-200 text-rose-900'
                  }`}
                >
                  {tgFeedback.type === 'ok' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  )}
                  <span>{tgFeedback.text}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={testingTg || !tgConfig?.botTokenConfigured}
                  onClick={() => void handleTestTelegram()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0B111E] hover:bg-slate-800 text-white text-xs font-bold transition disabled:opacity-50"
                >
                  {testingTg ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4 text-sky-400" />
                  )}
                  Send Test Telegram Alert
                </button>
                <button
                  type="button"
                  disabled={savingTg || loading}
                  onClick={() => void handleSaveTelegram(false)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shadow-xs transition disabled:opacity-50"
                >
                  {savingTg ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  {savingTg ? 'Saving Telegram...' : 'Save Telegram Bot Settings'}
                </button>
              </div>
            </div>

            {saveFeedback && (
              <div
                className={`rounded-xl px-4 py-3 text-xs flex items-start gap-2.5 border ${
                  saveFeedback.type === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                {saveFeedback.type === 'ok' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                )}
                <span>{saveFeedback.text}</span>
              </div>
            )}

            <div className="flex items-center justify-end">
              <button
                type="button"
                disabled={saving || loading}
                onClick={() => void handleSaveEmailConfig()}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition disabled:opacity-50"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                {saving ? 'Saving Securely...' : 'Save Company Mail & Email API Settings'}
              </button>
            </div>
          </div>

          {/* Right Column: Live Test Email */}
          <div className="lg:col-span-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4 sticky top-6">
              <div className="border-b border-slate-100 pb-3">
                <h3 className="font-display font-bold text-slate-900 text-base flex items-center gap-2">
                  <Send className="w-4 h-4 text-sky-600" />
                  Send Live Test Email
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Verify your saved Company SMTP Pass Key or Resend API key anytime.
                </p>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Recipient Email
                  </label>
                  <input
                    type="email"
                    value={testRecipient}
                    onChange={(e) => setTestRecipient(e.target.value)}
                    placeholder={authUserEmail || 'admin@yourdomain.com'}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono text-slate-900 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Test Engine
                  </label>
                  <select
                    value={testProvider}
                    onChange={(e) => setTestProvider(e.target.value as 'auto' | 'smtp' | 'resend')}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 outline-none"
                  >
                    <option value="auto">Active Default ({config?.activeProvider?.toUpperCase() || 'AUTO'})</option>
                    <option value="smtp">Force Test Company SMTP</option>
                    <option value="resend">Force Test Resend API</option>
                  </select>
                </div>

                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1.5 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 font-semibold">Resend Key</span>
                    <span
                      className={`font-mono font-bold ${
                        newApiKey.trim()
                          ? 'text-amber-700'
                          : config?.apiKeyConfigured
                          ? 'text-emerald-700'
                          : 'text-slate-500'
                      }`}
                    >
                      {newApiKey.trim()
                        ? 'Unsaved draft key'
                        : config?.apiKeyConfigured
                        ? config.apiKeyMasked
                        : 'Server env / unset'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 font-semibold shrink-0">Sender</span>
                    <span className="font-mono text-slate-800 truncate">
                      {resolveSafeSenderEmail(
                        fromEmailInput.trim() || config?.fromEmail || DEFAULT_FROM_EMAIL
                      )}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={sendingTest || loading}
                  onClick={() => void handleSendTestEmail()}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B111E] hover:bg-slate-800 text-white text-xs font-bold transition disabled:opacity-50"
                >
                  {sendingTest ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4 text-emerald-400" />
                  )}
                  {sendingTest ? 'Sending Test...' : 'Send Test Email'}
                </button>

                {testResult && (
                  <div
                    className={`rounded-xl p-3.5 border text-xs space-y-1.5 ${
                      testResult.ok
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-rose-50 border-rose-200 text-rose-900'
                    }`}
                  >
                    <div className="font-bold flex items-center gap-1.5">
                      {testResult.ok ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                      )}
                      {testResult.ok ? 'Delivered Successfully' : 'Delivery Failed'}
                    </div>
                    <p className="text-[11px] break-words">{testResult.message}</p>
                    {(testResult.providerUsed || testResult.fromEmail || testResult.messageId) && (
                      <div className="pt-1 border-t border-current/15 font-mono text-[10px] opacity-85 space-y-0.5 break-all">
                        {testResult.providerUsed && (
                          <div>Engine: {testResult.providerUsed.toUpperCase()}</div>
                        )}
                        {testResult.fromEmail && <div>From: {testResult.fromEmail}</div>}
                        {testResult.messageId && <div>ID: {testResult.messageId}</div>}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: AUTOMATED LIFECYCLE EMAIL TOGGLES */}
      {subTab === 'automation' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h3 className="font-display font-bold text-slate-900 text-base flex items-center gap-2">
                <Bell className="w-4 h-4 text-emerald-600" />
                Automated Lifecycle &amp; Security Email Alerts
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Automatically sends branded HTML receipts &amp; alerts using your active Company
                Email (SMTP) or Resend API whenever key account events occur.
              </p>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveEmailConfig()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              Save Automation Rules
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {[
              {
                key: 'welcomeEmailEnabled' as const,
                title: 'Welcome Email on New Account',
                desc: 'Sends a branded onboarding email immediately after a new investor verifies & creates their account.',
              },
              {
                key: 'depositConfirmedEmailEnabled' as const,
                title: 'Deposit Confirmed Receipt Email',
                desc: 'Sends an instant USD receipt with TX Hash when Web3 Auto-Deposit verifies or Admin approves a manual deposit.',
              },
              {
                key: 'withdrawalStatusEmailEnabled' as const,
                title: 'Withdrawal Status Email (Pending / Paid / Refunded)',
                desc: 'Emails the client when a withdrawal is queued, approved with payout TX Hash, or rejected & refunded.',
              },
              {
                key: 'kycStatusEmailEnabled' as const,
                title: 'KYC Approved / Rejected Alert Email',
                desc: 'Notifies clients immediately when Super Admin approves, rejects, or requests KYC resubmission.',
              },
              {
                key: 'loginAlertEmailEnabled' as const,
                title: 'New Device / Suspicious Login Alert Email',
                desc: 'Alerts the user via email whenever their account signs in from an unrecognized browser or device.',
              },
            ].map((item) => (
              <label
                key={item.key}
                className="flex items-start gap-3 p-4 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-slate-50 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={automation[item.key]}
                  onChange={(e) =>
                    setAutomation((prev) => ({ ...prev, [item.key]: e.target.checked }))
                  }
                  className="mt-1 rounded border-slate-300 text-emerald-600 w-4 h-4"
                />
                <div>
                  <div className="font-bold text-xs text-slate-900">{item.title}</div>
                  <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">{item.desc}</p>
                </div>
              </label>
            ))}
          </div>
        </div>
      )}

      {/* SUB-TAB 3: BULK EMAIL / BROADCAST CAMPAIGN */}
      {subTab === 'broadcast' && (
        <form
          onSubmit={handleSendBroadcast}
          className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h3 className="font-display font-bold text-slate-900 text-base flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-amber-600" />
                Bulk Email &amp; Client Broadcast Campaign
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Send one-click announcements to all users or specific segments using your active
                Company SMTP or Resend engine.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-emerald-300 text-xs font-mono font-bold">
              <Users className="w-3.5 h-3.5" />
              {broadcastRecipients.length} Recipients Ready
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {[
              { id: 'all' as const, label: 'All Clients' },
              { id: 'investors' as const, label: 'Active Investors' },
              { id: 'kyc_approved' as const, label: 'KYC Verified' },
              { id: 'kyc_pending' as const, label: 'Pending KYC' },
              { id: 'mentors' as const, label: 'Mentors Only' },
              { id: 'custom' as const, label: 'Custom Emails' },
            ].map((seg) => (
              <button
                key={seg.id}
                type="button"
                onClick={() => setBroadcastSegment(seg.id)}
                className={`px-3 py-2 rounded-xl text-xs font-bold border transition ${
                  broadcastSegment === seg.id
                    ? 'bg-[#0B111E] text-white border-[#0B111E]'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {seg.label}
              </button>
            ))}
          </div>

          {broadcastSegment === 'custom' && (
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                Custom Email List (comma or line separated)
              </label>
              <textarea
                rows={3}
                value={customEmailsRaw}
                onChange={(e) => setCustomEmailsRaw(e.target.value)}
                placeholder="client1@example.com, client2@example.com"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-mono text-slate-900 outline-none"
              />
            </div>
          )}

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                Campaign Email Subject
              </label>
              <input
                type="text"
                required
                value={broadcastSubject}
                onChange={(e) => setBroadcastSubject(e.target.value)}
                placeholder="e.g. Important Update: New Web3 Instant Deposit & AI Package Rewards"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-500 px-3.5 py-2.5 text-xs text-slate-900 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                Announcement Body (use <code className="font-mono text-emerald-700">{'{{name}}'}</code> for client name)
              </label>
              <textarea
                rows={6}
                required
                value={broadcastBody}
                onChange={(e) => setBroadcastBody(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-500 px-3.5 py-2.5 text-xs text-slate-900 outline-none"
              />
            </div>
          </div>

          {broadcastResult && (
            <div
              className={`rounded-xl p-4 border text-xs flex items-start gap-2.5 ${
                broadcastResult.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              {broadcastResult.ok ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              )}
              <div>
                <div className="font-bold">{broadcastResult.message}</div>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <span className="text-[11px] text-slate-500">
              Max 150 recipients per campaign batch &bull; Logged in Security Audit Trail
            </span>
            <button
              type="submit"
              disabled={sendingBroadcast || broadcastRecipients.length === 0}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold transition disabled:opacity-50"
            >
              {sendingBroadcast ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              {sendingBroadcast
                ? 'Sending Campaign...'
                : `Send Broadcast to ${broadcastRecipients.length} Recipient(s)`}
            </button>
          </div>
        </form>
      )}

      {/* SUB-TAB 4: TELEGRAM ADMIN BOT ALERTS */}
      {subTab === 'telegram' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-5">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h3 className="font-display font-bold text-slate-900 text-base flex items-center gap-2">
                  <Bot className="w-4 h-4 text-sky-600" />
                  Telegram Admin Bot Instant Alerts
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Receive real-time Telegram alerts on your phone whenever a large deposit, KYC
                  submission, or withdrawal request arrives.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={tgEnabled}
                  onChange={(e) => setTgEnabled(e.target.checked)}
                  className="rounded border-slate-300 text-sky-600 w-4 h-4"
                />
                Enable Alerts
              </label>
            </div>

            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-slate-800">
                    Telegram Bot Token (from @BotFather)
                  </label>
                  {tgConfig?.hasDatabaseBotToken && (
                    <button
                      type="button"
                      disabled={savingTg}
                      onClick={() => void handleSaveTelegram(true)}
                      className="text-[11px] font-semibold text-amber-700 hover:text-amber-800"
                    >
                      Clear Saved Token
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    type={showNewTgToken ? 'text' : 'password'}
                    value={newTgToken}
                    onChange={(e) => setNewTgToken(e.target.value)}
                    autoComplete="new-password"
                    placeholder={
                      tgConfig?.botTokenConfigured
                        ? `Hidden (${tgConfig.botTokenMasked}) — enter new token to replace`
                        : '123456789:ABCdefGHIjklMNOpqrSTUvwxYZ'
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-sky-500 px-3.5 py-2.5 pr-9 text-xs font-mono text-slate-900 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewTgToken((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    {showNewTgToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    TELEGRAM_ADMIN_CHAT_ID
                  </label>
                  <div className="relative">
                    <input
                      type={showTgChatId ? 'text' : 'password'}
                      value={tgChatId}
                      onChange={(e) => setTgChatId(e.target.value)}
                      placeholder={
                        tgConfig?.adminChatId
                          ? `Saved & Masked (${maskShortValue(tgConfig.adminChatId)})`
                          : 'e.g. 6123456789 or -1001234567890'
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-sky-500 px-3.5 py-2.5 pr-9 text-xs font-mono text-slate-900 outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowTgChatId((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    >
                      {showTgChatId ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Large Deposit Alert Threshold (USD)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={tgDepositThreshold}
                    onChange={(e) => setTgDepositThreshold(e.target.value)}
                    placeholder="100"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-sky-500 px-3.5 py-2.5 text-xs font-mono text-slate-900 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <label className="flex items-center gap-2 p-3 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tgAlertDeposits}
                    onChange={(e) => setTgAlertDeposits(e.target.checked)}
                    className="rounded border-slate-300 text-sky-600"
                  />
                  Deposits
                </label>
                <label className="flex items-center gap-2 p-3 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tgAlertWithdrawals}
                    onChange={(e) => setTgAlertWithdrawals(e.target.checked)}
                    className="rounded border-slate-300 text-sky-600"
                  />
                  Withdrawals
                </label>
                <label className="flex items-center gap-2 p-3 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tgAlertKyc}
                    onChange={(e) => setTgAlertKyc(e.target.checked)}
                    className="rounded border-slate-300 text-sky-600"
                  />
                  KYC Submissions
                </label>
              </div>

              {tgFeedback && (
                <div
                  className={`rounded-xl px-4 py-3 text-xs border flex items-start gap-2 ${
                    tgFeedback.type === 'ok'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-rose-50 border-rose-200 text-rose-900'
                  }`}
                >
                  {tgFeedback.type === 'ok' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  )}
                  <span>{tgFeedback.text}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={savingTg}
                  onClick={() => void handleSaveTelegram(false)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold transition disabled:opacity-50"
                >
                  {savingTg ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  Save Telegram Settings
                </button>
                <button
                  type="button"
                  disabled={testingTg || !tgConfig?.botTokenConfigured}
                  onClick={() => void handleTestTelegram()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B111E] hover:bg-slate-800 text-white text-xs font-bold transition disabled:opacity-50"
                >
                  {testingTg ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4 text-sky-400" />
                  )}
                  Send Test Telegram Alert
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 bg-slate-900 text-slate-200 rounded-2xl p-6 border border-slate-800 space-y-4">
            <div className="inline-flex items-center gap-1.5 text-sky-400 text-xs font-bold uppercase">
              <Sparkles className="w-3.5 h-3.5" />
              3-Step Telegram Setup
            </div>
            <ol className="list-decimal list-inside space-y-2.5 text-xs text-slate-300 leading-relaxed">
              <li>
                Open Telegram and message <strong className="text-white">@BotFather</strong> &rarr;
                send <code className="text-emerald-300">/newbot</code> and copy the HTTP API Token.
              </li>
              <li>
                Open your new bot and tap <strong className="text-white">Start</strong> so it is
                allowed to message you.
              </li>
              <li>
                Message <strong className="text-white">@userinfobot</strong> to copy your numeric{' '}
                <strong className="text-white">Chat ID</strong>, paste both here, click Save, and
                send a Test Alert.
              </li>
            </ol>
            <div className="rounded-xl bg-white/5 border border-white/10 p-3.5 text-[11px] text-slate-400">
              Your Bot Token is stored exclusively in the Super-Admin-only secret vault, masked in
              the UI, and never exposed to regular clients.
            </div>
          </div>
        </div>
      )}

      {/* Sanitized Audit Trail */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
        <div className="px-6 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display font-bold text-slate-900 text-sm">
              Email, Broadcast &amp; Telegram Security Audit Trail
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Immutable record of credential rotations, broadcasts, and test alerts. Raw pass keys
              and tokens are never written to logs.
            </p>
          </div>
          <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-md">
            {relevantAuditLogs.length} Recent Events
          </span>
        </div>

        {relevantAuditLogs.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No email, broadcast, or Telegram audit events recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3">Timestamp</th>
                  <th className="px-5 py-3">Event</th>
                  <th className="px-5 py-3">Super Admin</th>
                  <th className="px-5 py-3">Sanitized Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {relevantAuditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                      {formatTimestamp(log.createdAt)}
                    </td>
                    <td className="px-5 py-3 whitespace-nowrap">
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-800 border border-slate-200">
                        {log.eventType}
                      </span>
                    </td>
                    <td className="px-5 py-3 font-mono text-[11px] text-slate-700 whitespace-nowrap">
                      {log.actorEmail}
                    </td>
                    <td className="px-5 py-3 text-slate-600 max-w-xl">{log.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
};
