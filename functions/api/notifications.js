import {
  BOT_TOKEN_REGEX,
  CHAT_ID_REGEX,
  buildBrandedEmailHtml,
  buildCreateWrite,
  buildUpsertWrite,
  errorResponse,
  escapeHtml,
  fsCommitWrites,
  fsGetDoc,
  isSafePublicSmtpHost,
  isValidEmailAddress,
  isValidFromEmail,
  jsonResponse,
  loadAdminNotificationSecrets,
  makeServerDocId,
  maskSecretValue,
  optionsResponse,
  readEnvClean,
  readJsonBody,
  sendResendEmail,
  triggerEventNotifications,
  verifyFirebaseBearerToken,
  verifySuperAdminCaller,
  DEFAULT_RESEND_FROM,
} from './_shared.js';

const GET_POST_OPTIONS = 'GET, POST, OPTIONS';
const POST_OPTIONS = 'POST, OPTIONS';

function buildMaskedEmailStatus(env, doc, message) {
  const dbResendKey = String(doc?.resendApiKey || '').trim();
  const envResendKey = readEnvClean(env?.RESEND_API_KEY);
  const effectiveKey = dbResendKey || envResendKey;
  const effectiveFrom =
    String(doc?.resendFromEmail || '').trim() ||
    readEnvClean(env?.RESEND_FROM_EMAIL) ||
    DEFAULT_RESEND_FROM;
  const hasSmtp = Boolean(
    (doc?.smtpHost || readEnvClean(env?.SMTP_HOST)) &&
      (doc?.smtpUser || readEnvClean(env?.SMTP_USER)) &&
      (doc?.smtpPass || readEnvClean(env?.SMTP_PASS))
  );

  return {
    ok: true,
    configured: Boolean(effectiveKey || hasSmtp),
    activeProvider: effectiveKey ? 'resend' : hasSmtp ? 'smtp' : 'none',
    providerMode: ['auto', 'smtp', 'resend'].includes(doc?.providerMode) ? doc.providerMode : 'auto',
    source: dbResendKey ? 'database' : envResendKey ? 'env' : 'none',
    hasDatabaseApiKey: Boolean(dbResendKey),
    hasEnvApiKey: Boolean(envResendKey),
    resendApiKeyMasked: effectiveKey ? maskSecretValue(effectiveKey, doc?.resendApiKeyLast4) : '',
    resendFromEmail: effectiveFrom,
    smtpHost: String(doc?.smtpHost || readEnvClean(env?.SMTP_HOST) || ''),
    smtpPort: Number(doc?.smtpPort || readEnvClean(env?.SMTP_PORT) || 587),
    smtpSecure: Boolean(doc?.smtpSecure ?? readEnvClean(env?.SMTP_SECURE) === 'true'),
    smtpUser: String(doc?.smtpUser || readEnvClean(env?.SMTP_USER) || ''),
    hasDatabaseSmtpPass: Boolean(String(doc?.smtpPass || '').trim()),
    hasEnvSmtpPass: Boolean(readEnvClean(env?.SMTP_PASS)),
    smtpPassMasked: doc?.smtpPassLast4 ? `••••••••${doc.smtpPassLast4}` : '',
    smtpFromName: String(doc?.smtpFromName || 'ALPHATRDX'),
    smtpFromEmail: String(doc?.smtpFromEmail || readEnvClean(env?.SMTP_FROM_EMAIL) || ''),
    edgeNote: 'Cloudflare Workers deliver outbound email via Resend HTTPS API (raw TCP SMTP requires the Node/Express server).',
    automation: {
      welcomeEmailEnabled: doc?.welcomeEmailEnabled !== false,
      depositConfirmedEmailEnabled: doc?.depositConfirmedEmailEnabled !== false,
      withdrawalStatusEmailEnabled: doc?.withdrawalStatusEmailEnabled !== false,
      kycStatusEmailEnabled: doc?.kycStatusEmailEnabled !== false,
      loginAlertEmailEnabled: doc?.loginAlertEmailEnabled !== false,
    },
    updatedByEmail: String(doc?.updatedByEmail || ''),
    updatedAtIso: String(doc?.updatedAtIso || ''),
    ...(message ? { message } : {}),
  };
}

function buildMaskedTelegramStatus(env, doc, message) {
  const dbToken = String(doc?.botToken || '').trim();
  const envToken = readEnvClean(env?.TELEGRAM_BOT_TOKEN);
  const effectiveToken = dbToken || envToken;
  const dbChat = String(doc?.adminChatId || '').trim();
  const envChat = readEnvClean(env?.TELEGRAM_ADMIN_CHAT_ID);
  const effectiveChat = dbChat || envChat;

  return {
    ok: true,
    enabled: doc?.enabled !== false && Boolean(effectiveToken && effectiveChat),
    configured: Boolean(effectiveToken && effectiveChat),
    source: dbToken ? 'database' : envToken ? 'env' : 'none',
    hasDatabaseBotToken: Boolean(dbToken),
    hasEnvBotToken: Boolean(envToken),
    botTokenMasked: effectiveToken ? maskSecretValue(effectiveToken, doc?.botTokenLast4) : '',
    adminChatId: effectiveChat,
    adminChatIdMasked: effectiveChat ? maskSecretValue(effectiveChat) : '',
    alertOnDeposits: doc?.alertOnDeposits !== false,
    largeDepositThresholdUsd: Number(doc?.largeDepositThresholdUsd ?? 100),
    alertOnKyc: doc?.alertOnKyc !== false,
    alertOnWithdrawals: doc?.alertOnWithdrawals !== false,
    updatedByEmail: String(doc?.updatedByEmail || ''),
    updatedAtIso: String(doc?.updatedAtIso || ''),
    ...(message ? { message } : {}),
  };
}

// =========================================================================
// 1. /api/admin/email-config (GET / POST)
// =========================================================================
export const adminEmailConfigHandler = {
  onRequestOptions: (ctx) => optionsResponse(ctx.request, ctx.env, GET_POST_OPTIONS),
  async onRequestGet(context) {
    const { request, env } = context;
    try {
      const caller = await verifyFirebaseBearerToken(request, env);
      await verifySuperAdminCaller(caller, env);
      const doc = await fsGetDoc(caller.idToken, caller.fb, 'adminSecrets/emailConfig').catch(() => null);
      return jsonResponse(request, env, 200, buildMaskedEmailStatus(env, doc), GET_POST_OPTIONS);
    } catch (err) {
      return errorResponse(request, env, err, 'Unable to load Email & SMTP configuration.', 'EMAIL_CONFIG_LOAD_ERROR', GET_POST_OPTIONS);
    }
  },
  async onRequestPost(context) {
    const { request, env } = context;
    try {
      const caller = await verifyFirebaseBearerToken(request, env);
      await verifySuperAdminCaller(caller, env);
      const body = await readJsonBody(request);

      const incomingKey = typeof body.resendApiKey === 'string' ? body.resendApiKey.trim() : '';
      const incomingFrom = typeof body.resendFromEmail === 'string' ? body.resendFromEmail.trim() : '';
      const incomingSmtpHost = typeof body.smtpHost === 'string' ? body.smtpHost.trim() : undefined;
      const incomingSmtpUser = typeof body.smtpUser === 'string' ? body.smtpUser.trim() : undefined;
      const incomingSmtpPass = typeof body.smtpPass === 'string' ? body.smtpPass.trim() : '';
      const incomingSmtpFromName = typeof body.smtpFromName === 'string' ? body.smtpFromName.trim().slice(0, 120) : undefined;
      const incomingSmtpFromEmail = typeof body.smtpFromEmail === 'string' ? body.smtpFromEmail.trim() : undefined;

      if (incomingKey && !/^[\x21-\x7E]{8,200}$/.test(incomingKey)) {
        return jsonResponse(request, env, 400, { error: 'Invalid RESEND_API_KEY format.', code: 'INVALID_API_KEY' }, GET_POST_OPTIONS);
      }
      if (incomingFrom && !isValidFromEmail(incomingFrom)) {
        return jsonResponse(request, env, 400, { error: 'Invalid RESEND_FROM_EMAIL format.', code: 'INVALID_FROM_EMAIL' }, GET_POST_OPTIONS);
      }
      if (incomingSmtpHost && !isSafePublicSmtpHost(incomingSmtpHost)) {
        return jsonResponse(request, env, 400, { error: 'Invalid SMTP Host.', code: 'INVALID_SMTP_HOST' }, GET_POST_OPTIONS);
      }
      if (incomingSmtpUser && !isValidEmailAddress(incomingSmtpUser)) {
        return jsonResponse(request, env, 400, { error: 'Invalid SMTP User email address.', code: 'INVALID_SMTP_USER' }, GET_POST_OPTIONS);
      }
      if (incomingSmtpFromEmail && !isValidEmailAddress(incomingSmtpFromEmail)) {
        return jsonResponse(request, env, 400, { error: 'Invalid SMTP From Email address.', code: 'INVALID_SMTP_FROM' }, GET_POST_OPTIONS);
      }

      const existing = (await fsGetDoc(caller.idToken, caller.fb, 'adminSecrets/emailConfig').catch(() => null)) || {};
      const nextKey = body.clearDatabaseApiKey ? '' : incomingKey || String(existing.resendApiKey || '').trim();
      const nextFrom = body.clearDatabaseFromEmail ? '' : incomingFrom || String(existing.resendFromEmail || '').trim();
      const nextSmtpPass = body.clearDatabaseSmtpPass ? '' : incomingSmtpPass || String(existing.smtpPass || '').trim();
      const nextPortRaw = Number(body.smtpPort ?? existing.smtpPort ?? 587);
      const nextPort = Number.isFinite(nextPortRaw) && nextPortRaw >= 1 && nextPortRaw <= 65535 ? Math.round(nextPortRaw) : 587;
      const auto = body.automation || {};
      const nowIso = new Date().toISOString();

      const nextRecord = {
        providerMode: ['auto', 'smtp', 'resend'].includes(body.providerMode)
          ? body.providerMode
          : ['auto', 'smtp', 'resend'].includes(existing.providerMode)
          ? existing.providerMode
          : 'auto',
        resendApiKey: nextKey,
        resendApiKeyLast4: nextKey.length >= 4 ? nextKey.slice(-4) : '',
        resendFromEmail: nextFrom,
        smtpHost: incomingSmtpHost !== undefined ? incomingSmtpHost : String(existing.smtpHost || ''),
        smtpPort: nextPort,
        smtpSecure: typeof body.smtpSecure === 'boolean' ? body.smtpSecure : Boolean(existing.smtpSecure),
        smtpUser: incomingSmtpUser !== undefined ? incomingSmtpUser : String(existing.smtpUser || ''),
        smtpPass: nextSmtpPass,
        smtpPassLast4: nextSmtpPass.length >= 4 ? nextSmtpPass.slice(-4) : '',
        smtpFromName: incomingSmtpFromName !== undefined ? incomingSmtpFromName : String(existing.smtpFromName || 'ALPHATRDX'),
        smtpFromEmail: incomingSmtpFromEmail !== undefined ? incomingSmtpFromEmail : String(existing.smtpFromEmail || ''),
        welcomeEmailEnabled: typeof auto.welcomeEmailEnabled === 'boolean' ? auto.welcomeEmailEnabled : existing.welcomeEmailEnabled !== false,
        depositConfirmedEmailEnabled: typeof auto.depositConfirmedEmailEnabled === 'boolean' ? auto.depositConfirmedEmailEnabled : existing.depositConfirmedEmailEnabled !== false,
        withdrawalStatusEmailEnabled: typeof auto.withdrawalStatusEmailEnabled === 'boolean' ? auto.withdrawalStatusEmailEnabled : existing.withdrawalStatusEmailEnabled !== false,
        kycStatusEmailEnabled: typeof auto.kycStatusEmailEnabled === 'boolean' ? auto.kycStatusEmailEnabled : existing.kycStatusEmailEnabled !== false,
        loginAlertEmailEnabled: typeof auto.loginAlertEmailEnabled === 'boolean' ? auto.loginAlertEmailEnabled : existing.loginAlertEmailEnabled !== false,
        updatedByUid: caller.uid,
        updatedByEmail: caller.email,
        updatedAtIso: nowIso,
      };

      const audId = makeServerDocId('aud');
      const adminLogId = makeServerDocId('alog');
      const details = `Email configuration updated (${nextRecord.providerMode.toUpperCase()}). Resend: ${nextKey ? maskSecretValue(nextKey) : 'Env/Unset'}.`.slice(0, 490);

      await fsCommitWrites(caller.idToken, caller.fb, [
        buildUpsertWrite(caller.fb, 'adminSecrets/emailConfig', nextRecord, ['updatedAt']),
        buildCreateWrite(caller.fb, `auditLogs/${audId}`, {
          actorUid: caller.uid,
          actorEmail: caller.email,
          actorRole: 'admin',
          eventType: 'EMAIL_API_CONFIG_UPDATED',
          targetUid: caller.uid,
          network: 'EMAIL_HUB',
          txHash: '',
          amountUsd: 0,
          details,
        }, ['createdAt']),
        buildCreateWrite(caller.fb, `adminLogs/${adminLogId}`, {
          adminUid: caller.uid,
          adminEmail: caller.email,
          action: 'EMAIL_API_CONFIG_UPDATED',
          targetUid: 'emailConfig',
          targetLabel: 'Email & SMTP Credentials',
          details,
          amountUsd: 0,
        }, ['createdAt']),
      ]);

      return jsonResponse(request, env, 200, buildMaskedEmailStatus(env, nextRecord, 'Email settings saved and active.'), GET_POST_OPTIONS);
    } catch (err) {
      return errorResponse(request, env, err, 'Unable to save Email & SMTP configuration.', 'EMAIL_CONFIG_SAVE_ERROR', GET_POST_OPTIONS);
    }
  },
};

// =========================================================================
// 2. /api/admin/email/broadcast
// =========================================================================
export const adminEmailBroadcastHandler = {
  onRequestOptions: (ctx) => optionsResponse(ctx.request, ctx.env, POST_OPTIONS),
  async onRequestPost(context) {
    const { request, env } = context;
    try {
      const caller = await verifyFirebaseBearerToken(request, env);
      await verifySuperAdminCaller(caller, env);
      const secrets = await loadAdminNotificationSecrets(env, caller.idToken, caller.fb);
      if (!secrets.resendApiKey) {
        return jsonResponse(request, env, 400, {
          error: 'Configure your Resend API Key before sending a broadcast campaign on Cloudflare Workers.',
          code: 'NO_EMAIL_PROVIDER',
        }, POST_OPTIONS);
      }

      const body = await readJsonBody(request);
      const subject = String(body.subject || '').trim().slice(0, 160);
      const message = String(body.message || '').trim().slice(0, 4000);
      const segmentLabel = String(body.segmentLabel || 'Selected Clients').trim().slice(0, 80);

      if (!subject || subject.length < 3 || /[\r\n]/.test(subject)) {
        return jsonResponse(request, env, 400, { error: 'Enter a valid email subject line (3–160 characters).' }, POST_OPTIONS);
      }
      if (!message || message.length < 10) {
        return jsonResponse(request, env, 400, { error: 'Enter an announcement message (at least 10 characters).' }, POST_OPTIONS);
      }

      const rawRecipients = Array.isArray(body.recipients) ? body.recipients : [];
      const deduped = new Map();
      for (const item of rawRecipients) {
        const email = String(item?.email || '').trim().toLowerCase();
        if (isValidEmailAddress(email) && !deduped.has(email)) {
          deduped.set(email, String(item?.name || 'Valued Client').trim().slice(0, 80));
        }
        if (deduped.size >= 150) break;
      }
      if (deduped.size === 0) {
        return jsonResponse(request, env, 400, { error: 'No valid recipient email addresses found for this segment.' }, POST_OPTIONS);
      }

      let sentCount = 0;
      let failedCount = 0;
      let firstError = '';
      for (const [email, name] of deduped.entries()) {
        const personalizedBody = message.replace(/\{\{name\}\}/gi, name);
        const r = await sendResendEmail(env, secrets, {
          toEmail: email,
          subject,
          text: personalizedBody,
          html: buildBrandedEmailHtml({
            eyebrow: 'Alphatrdx Official Announcement',
            heading: subject,
            intro: personalizedBody,
            rows: [
              { label: 'Recipient', value: `${name} (${email})` },
              { label: 'Audience', value: segmentLabel },
            ],
          }),
        });
        if (r.ok) sentCount += 1;
        else {
          failedCount += 1;
          if (!firstError && r.errorMessage) firstError = r.errorMessage;
        }
      }

      const audId = makeServerDocId('aud');
      const adminLogId = makeServerDocId('alog');
      const details = `Broadcast "${subject}" to ${segmentLabel}: ${sentCount} sent, ${failedCount} failed via RESEND.`.slice(0, 490);
      await fsCommitWrites(caller.idToken, caller.fb, [
        buildCreateWrite(caller.fb, `auditLogs/${audId}`, {
          actorUid: caller.uid,
          actorEmail: caller.email,
          actorRole: 'admin',
          eventType: 'BULK_EMAIL_BROADCAST_SENT',
          targetUid: caller.uid,
          network: 'RESEND',
          txHash: '',
          amountUsd: 0,
          details,
        }, ['createdAt']),
        buildCreateWrite(caller.fb, `adminLogs/${adminLogId}`, {
          adminUid: caller.uid,
          adminEmail: caller.email,
          action: 'BULK_EMAIL_BROADCAST_SENT',
          targetUid: 'broadcast',
          targetLabel: segmentLabel,
          details,
          amountUsd: 0,
        }, ['createdAt']),
      ]).catch(() => {});

      return jsonResponse(request, env, 200, {
        ok: sentCount > 0,
        sentCount,
        failedCount,
        totalAttempted: deduped.size,
        providerUsed: 'resend',
        firstError: firstError || undefined,
        message:
          sentCount > 0
            ? `Broadcast completed via RESEND: ${sentCount} delivered${failedCount > 0 ? `, ${failedCount} failed` : ''}.`
            : firstError || 'Broadcast failed to deliver.',
      }, POST_OPTIONS);
    } catch (err) {
      return errorResponse(request, env, err, 'Unable to execute broadcast campaign.', 'BROADCAST_ERROR', POST_OPTIONS);
    }
  },
};

// =========================================================================
// 3. /api/admin/telegram-config (GET / POST)
// =========================================================================
export const adminTelegramConfigHandler = {
  onRequestOptions: (ctx) => optionsResponse(ctx.request, ctx.env, GET_POST_OPTIONS),
  async onRequestGet(context) {
    const { request, env } = context;
    try {
      const caller = await verifyFirebaseBearerToken(request, env);
      await verifySuperAdminCaller(caller, env);
      const doc = await fsGetDoc(caller.idToken, caller.fb, 'adminSecrets/telegramConfig').catch(() => null);
      return jsonResponse(request, env, 200, buildMaskedTelegramStatus(env, doc), GET_POST_OPTIONS);
    } catch (err) {
      return errorResponse(request, env, err, 'Unable to load Telegram Admin Bot configuration.', 'TELEGRAM_CONFIG_LOAD_ERROR', GET_POST_OPTIONS);
    }
  },
  async onRequestPost(context) {
    const { request, env } = context;
    try {
      const caller = await verifyFirebaseBearerToken(request, env);
      await verifySuperAdminCaller(caller, env);
      const body = await readJsonBody(request);

      const incomingToken = typeof body.botToken === 'string' ? body.botToken.trim() : '';
      const incomingChatId = typeof body.adminChatId === 'string' ? body.adminChatId.trim() : undefined;

      if (incomingToken && !BOT_TOKEN_REGEX.test(incomingToken)) {
        return jsonResponse(request, env, 400, {
          error: 'Invalid Telegram Bot Token format. Expected digits:secret from @BotFather.',
          code: 'INVALID_TELEGRAM_TOKEN',
        }, GET_POST_OPTIONS);
      }
      if (incomingChatId && !CHAT_ID_REGEX.test(incomingChatId)) {
        return jsonResponse(request, env, 400, {
          error: 'Invalid Telegram Chat ID. Enter a numeric Chat/Channel ID.',
          code: 'INVALID_TELEGRAM_CHAT_ID',
        }, GET_POST_OPTIONS);
      }

      const existing = (await fsGetDoc(caller.idToken, caller.fb, 'adminSecrets/telegramConfig').catch(() => null)) || {};
      const prevToken = String(existing.botToken || '').trim();
      const nextToken = body.clearDatabaseBotToken ? '' : incomingToken || prevToken;
      const nextLast4 = nextToken.length >= 4 ? nextToken.slice(-4) : '';
      const nextChatId = incomingChatId !== undefined ? incomingChatId : String(existing.adminChatId || '').trim();
      const nextThresholdRaw = Number(body.largeDepositThresholdUsd ?? existing.largeDepositThresholdUsd ?? 100);
      const nextThreshold =
        Number.isFinite(nextThresholdRaw) && nextThresholdRaw >= 0 ? Math.min(10_000_000, nextThresholdRaw) : 100;
      const hasNewCredentials = Boolean(incomingToken && nextChatId && !prevToken);
      const resolvedEnabled =
        typeof body.enabled === 'boolean'
          ? body.enabled || (hasNewCredentials && existing.enabled !== false)
          : Boolean(nextToken && nextChatId) || existing.enabled === true;

      const nextRecord = {
        enabled: resolvedEnabled,
        botToken: nextToken,
        botTokenLast4: nextLast4,
        adminChatId: nextChatId,
        alertOnDeposits: typeof body.alertOnDeposits === 'boolean' ? body.alertOnDeposits : existing.alertOnDeposits !== false,
        largeDepositThresholdUsd: nextThreshold,
        alertOnKyc: typeof body.alertOnKyc === 'boolean' ? body.alertOnKyc : existing.alertOnKyc !== false,
        alertOnWithdrawals: typeof body.alertOnWithdrawals === 'boolean' ? body.alertOnWithdrawals : existing.alertOnWithdrawals !== false,
        updatedByUid: caller.uid,
        updatedByEmail: caller.email,
        updatedAtIso: new Date().toISOString(),
      };

      const audId = makeServerDocId('aud');
      const adminLogId = makeServerDocId('alog');
      const auditDetails = `Telegram Admin Bot updated. Enabled: ${nextRecord.enabled ? 'ON' : 'OFF'}, Chat ID: ${
        nextChatId ? maskSecretValue(nextChatId) : 'Unset'
      }, Deposit Threshold: $${nextThreshold}.`.slice(0, 490);

      await fsCommitWrites(caller.idToken, caller.fb, [
        buildUpsertWrite(caller.fb, 'adminSecrets/telegramConfig', nextRecord, ['updatedAt']),
        buildCreateWrite(caller.fb, `auditLogs/${audId}`, {
          actorUid: caller.uid,
          actorEmail: caller.email,
          actorRole: 'admin',
          eventType: 'TELEGRAM_CONFIG_UPDATED',
          targetUid: caller.uid,
          network: 'TELEGRAM_BOT',
          txHash: '',
          amountUsd: 0,
          details: auditDetails,
        }, ['createdAt']),
        buildCreateWrite(caller.fb, `adminLogs/${adminLogId}`, {
          adminUid: caller.uid,
          adminEmail: caller.email,
          action: 'TELEGRAM_CONFIG_UPDATED',
          targetUid: 'telegramConfig',
          targetLabel: 'Telegram Admin Bot Alerts',
          details: auditDetails,
          amountUsd: 0,
        }, ['createdAt']),
      ]);

      return jsonResponse(request, env, 200, buildMaskedTelegramStatus(env, nextRecord, 'Telegram Admin Bot settings saved and activated live.'), GET_POST_OPTIONS);
    } catch (err) {
      return errorResponse(request, env, err, 'Unable to save Telegram Bot configuration.', 'TELEGRAM_CONFIG_SAVE_ERROR', GET_POST_OPTIONS);
    }
  },
};

// =========================================================================
// 4. /api/notifications/dispatch
// =========================================================================
export const notificationsDispatchHandler = {
  onRequestOptions: (ctx) => optionsResponse(ctx.request, ctx.env, POST_OPTIONS),
  async onRequestPost(context) {
    const { request, env } = context;
    try {
      const caller = await verifyFirebaseBearerToken(request, env, { requireEmailVerified: false });
      const body = await readJsonBody(request);

      const adminOnlyEvents = [
        'deposit_confirmed',
        'withdrawal_approved',
        'withdrawal_rejected',
        'kyc_approved',
        'kyc_rejected',
      ];
      const selfEvents = [
        'welcome',
        'deposit_submitted',
        'withdrawal_requested',
        'kyc_submitted',
        'login_new_device',
      ];

      const eventType = String(body.eventType || '');
      if (!adminOnlyEvents.includes(eventType) && !selfEvents.includes(eventType)) {
        return jsonResponse(request, env, 400, { error: 'Unsupported notification event type.' }, POST_OPTIONS);
      }

      let targetEmail = caller.email;
      if (adminOnlyEvents.includes(eventType)) {
        await verifySuperAdminCaller(caller, env);
        targetEmail = String(body.userEmail || '').trim();
      }

      const result = await triggerEventNotifications(env, caller.idToken, caller.fb, {
        eventType,
        userEmail: targetEmail,
        userName: String(body.userName || '').trim().slice(0, 120),
        amountUsd: typeof body.amountUsd === 'number' ? body.amountUsd : undefined,
        network: typeof body.network === 'string' ? body.network.slice(0, 64) : undefined,
        txHash: typeof body.txHash === 'string' ? body.txHash.slice(0, 160) : undefined,
        destinationAddress: typeof body.destinationAddress === 'string' ? body.destinationAddress.slice(0, 160) : undefined,
        reason: typeof body.reason === 'string' ? body.reason.slice(0, 300) : undefined,
        deviceSummary: typeof body.deviceSummary === 'string' ? body.deviceSummary.slice(0, 160) : undefined,
        sourceLabel: typeof body.sourceLabel === 'string' ? body.sourceLabel.slice(0, 80) : undefined,
      });

      return jsonResponse(request, env, 200, { ok: true, ...result }, POST_OPTIONS);
    } catch (err) {
      return errorResponse(request, env, err, 'Unable to dispatch notification.', 'NOTIFICATION_DISPATCH_ERROR', POST_OPTIONS);
    }
  },
};
