import crypto from 'crypto';
import type { Express, Request } from 'express';
import QRCode from 'qrcode';

export interface TotpVerifiedCaller {
  uid: string;
  email: string;
  idToken: string;
}

export interface TotpServiceDeps {
  projectId: string;
  databaseId: string;
  verifyFirebaseBearerToken: (req: Request) => Promise<TotpVerifiedCaller>;
  fsGetDoc: (idToken: string, relPath: string) => Promise<Record<string, unknown> | null>;
  fsCommitWrites: (idToken: string, writes: unknown[]) => Promise<void>;
  buildUpsertWrite: (
    relPath: string,
    data: Record<string, unknown>,
    serverTimeFields: string[]
  ) => unknown;
  buildUpdateWrite: (
    relPath: string,
    data: Record<string, unknown>,
    serverTimeFields: string[]
  ) => unknown;
  buildWithdrawalBindingHash: (params: {
    uid: string;
    amountUsd: number;
    network: string;
    destinationAddress: string;
  }) => string;
  signWithdrawalAuthToken: (params: {
    uid: string;
    bindingHash: string;
    expMs: number;
    nonce: string;
    method?: 'email' | 'totp';
  }) => string;
}

// =========================================================================
// RFC 4648 Base32 & RFC 6238 TOTP (Google Authenticator Compatible)
// =========================================================================

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const TOTP_STEP_SECONDS = 30;
const TOTP_DIGITS = 6;
const TOTP_WINDOW_STEPS = 1; // ±30s clock drift tolerance
const ISSUER_LABEL = 'Alphatrdx.com';

function encodeBase32(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < buf.length; i += 1) {
    value = (value << 8) | buf[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function decodeBase32(input: string): Buffer {
  const clean = input.toUpperCase().replace(/[\s\-=]/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (let i = 0; i < clean.length; i += 1) {
    const idx = BASE32_ALPHABET.indexOf(clean[i]);
    if (idx === -1) {
      throw new Error('Invalid Base32 TOTP secret.');
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

function generateHotpCode(secretBytes: Buffer, counter: number): string {
  const counterBuf = Buffer.alloc(8);
  const high = Math.floor(counter / 0x100000000);
  const low = counter >>> 0;
  counterBuf.writeUInt32BE(high, 0);
  counterBuf.writeUInt32BE(low, 4);

  const hmac = crypto.createHmac('sha1', secretBytes).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  const otp = binary % Math.pow(10, TOTP_DIGITS);
  return String(otp).padStart(TOTP_DIGITS, '0');
}

function verifyTotpCode(
  secretBase32: string,
  candidateCode: string,
  lastUsedStep = 0
): { valid: boolean; matchedStep: number } {
  const clean = candidateCode.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(clean)) {
    return { valid: false, matchedStep: 0 };
  }
  const secretBytes = decodeBase32(secretBase32);
  const currentStep = Math.floor(Date.now() / 1000 / TOTP_STEP_SECONDS);
  const candBuf = Buffer.from(clean, 'utf-8');

  for (let offset = -TOTP_WINDOW_STEPS; offset <= TOTP_WINDOW_STEPS; offset += 1) {
    const step = currentStep + offset;
    if (step <= 0 || step <= lastUsedStep) continue;
    const expected = generateHotpCode(secretBytes, step);
    const expBuf = Buffer.from(expected, 'utf-8');
    if (candBuf.length === expBuf.length && crypto.timingSafeEqual(candBuf, expBuf)) {
      return { valid: true, matchedStep: step };
    }
  }
  return { valid: false, matchedStep: 0 };
}

function formatBase32Secret(secret: string): string {
  return secret.replace(/(.{4})/g, '$1 ').trim();
}

// =========================================================================
// AES-256-GCM Secret Encryption at Rest & Salted Recovery Codes
// =========================================================================

type EncMode = 'env_v1' | 'project_v1';

function deriveAesKey(
  mode: EncMode,
  projectId: string,
  databaseId: string,
  uid: string
): Buffer {
  const envKey = process.env.TOTP_ENCRYPTION_KEY?.trim() || '';
  if (mode === 'env_v1') {
    if (!envKey) {
      throw new Error('Server TOTP_ENCRYPTION_KEY is required to decrypt this 2FA record.');
    }
    return crypto.scryptSync(envKey, `atx-totp-env:${projectId}:${uid}`, 32);
  }
  // Preview fallback when TOTP_ENCRYPTION_KEY env var is not configured yet
  const seed = `${projectId}:${databaseId}:atx-totp-v1`;
  return crypto.scryptSync(seed, `atx-totp-proj:${uid}`, 32);
}

function encryptTotpSecret(
  secretBase32: string,
  projectId: string,
  databaseId: string,
  uid: string
): { encMode: EncMode; encryptedSecret: string; iv: string; authTag: string } {
  const envKey = process.env.TOTP_ENCRYPTION_KEY?.trim() || '';
  const encMode: EncMode = envKey ? 'env_v1' : 'project_v1';
  const key = deriveAesKey(encMode, projectId, databaseId, uid);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(`totp:${uid}`, 'utf-8'));
  const encrypted = Buffer.concat([cipher.update(secretBase32, 'utf-8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    encMode,
    encryptedSecret: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
  };
}

function decryptTotpSecret(
  record: Record<string, unknown>,
  projectId: string,
  databaseId: string,
  uid: string
): string {
  const encMode = record.encMode === 'env_v1' ? 'env_v1' : 'project_v1';
  const encryptedSecret = String(record.encryptedSecret || '');
  const ivB64 = String(record.iv || '');
  const tagB64 = String(record.authTag || '');
  if (!encryptedSecret || !ivB64 || !tagB64) {
    throw new Error('Authenticator 2FA configuration is incomplete.');
  }
  const key = deriveAesKey(encMode, projectId, databaseId, uid);
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    key,
    Buffer.from(ivB64, 'base64')
  );
  decipher.setAAD(Buffer.from(`totp:${uid}`, 'utf-8'));
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(encryptedSecret, 'base64')),
    decipher.final(),
  ]);
  return decrypted.toString('utf-8');
}

const BACKUP_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateRecoveryCodes(count = 8): {
  plaintextCodes: string[];
  salt: string;
  hashes: string[];
} {
  const salt = crypto.randomBytes(16).toString('hex');
  const plaintextCodes: string[] = [];
  const hashes: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const bytes = crypto.randomBytes(8);
    let raw = '';
    for (let j = 0; j < 8; j += 1) {
      raw += BACKUP_ALPHABET[bytes[j] % BACKUP_ALPHABET.length];
    }
    const formatted = `${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
    plaintextCodes.push(formatted);
    hashes.push(hashBackupCode(formatted, salt));
  }
  return { plaintextCodes, salt, hashes };
}

function normalizeBackupCode(code: string): string {
  return String(code || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

function hashBackupCode(code: string, salt: string): string {
  const normalized = normalizeBackupCode(code);
  return crypto.createHash('sha256').update(`${salt}:${normalized}`).digest('hex');
}

function matchBackupCode(
  candidate: string,
  salt: string,
  hashes: string[]
): { matchedIndex: number } {
  const normalized = normalizeBackupCode(candidate);
  if (normalized.length !== 8 || !salt || hashes.length === 0) {
    return { matchedIndex: -1 };
  }
  const candHashBuf = Buffer.from(hashBackupCode(normalized, salt), 'utf-8');
  for (let i = 0; i < hashes.length; i += 1) {
    const hBuf = Buffer.from(String(hashes[i] || ''), 'utf-8');
    if (hBuf.length === candHashBuf.length && crypto.timingSafeEqual(candHashBuf, hBuf)) {
      return { matchedIndex: i };
    }
  }
  return { matchedIndex: -1 };
}

// =========================================================================
// In-Memory Pending Setup Sessions & Brute-Force Rate Limiting
// =========================================================================

interface PendingTotpSetup {
  secretBase32: string;
  expiresAtMs: number;
  attempts: number;
}

interface TotpFailureState {
  count: number;
  resetAtMs: number;
}

const pendingTotpSetups = new Map<string, PendingTotpSetup>();
const totpVerifyFailures = new Map<string, TotpFailureState>();

function assertNotRateLimited(uid: string): void {
  const now = Date.now();
  const state = totpVerifyFailures.get(uid);
  if (state && state.resetAtMs > now && state.count >= 5) {
    const mins = Math.max(1, Math.ceil((state.resetAtMs - now) / 60000));
    throw Object.assign(
      new Error(`Too many invalid 2FA attempts. Please try again in ${mins} minute(s).`),
      { statusCode: 429 }
    );
  }
  if (state && state.resetAtMs <= now) {
    totpVerifyFailures.delete(uid);
  }
}

function recordFailure(uid: string): number {
  const now = Date.now();
  const prev = totpVerifyFailures.get(uid);
  if (!prev || prev.resetAtMs <= now) {
    totpVerifyFailures.set(uid, { count: 1, resetAtMs: now + 10 * 60 * 1000 });
    return 4;
  }
  prev.count += 1;
  return Math.max(0, 5 - prev.count);
}

function clearFailures(uid: string): void {
  totpVerifyFailures.delete(uid);
}

function prunePendingSetups(): void {
  const now = Date.now();
  for (const [k, v] of pendingTotpSetups.entries()) {
    if (v.expiresAtMs <= now) pendingTotpSetups.delete(k);
  }
}

// =========================================================================
// Shared Verification Helper against Firestore users/{uid}/security/totp
// =========================================================================

async function verifyUserTotpOrBackup(params: {
  caller: TotpVerifiedCaller;
  code: string;
  allowBackupCode: boolean;
  deps: TotpServiceDeps;
}): Promise<{
  usedBackupCode: boolean;
  remainingBackupHashes: string[];
  nextLastUsedStep: number;
  totpRecord: Record<string, unknown>;
}> {
  const { caller, code, allowBackupCode, deps } = params;
  assertNotRateLimited(caller.uid);

  const totpRecord = await deps.fsGetDoc(caller.idToken, `users/${caller.uid}/security/totp`);
  if (!totpRecord || totpRecord.enabled !== true) {
    throw Object.assign(
      new Error('Google Authenticator 2FA is not enabled on this account.'),
      { statusCode: 400 }
    );
  }

  const cleanCode = String(code || '').trim();
  const lastUsedStep = Number(totpRecord.lastUsedStep || 0);
  const existingHashes = Array.isArray(totpRecord.backupCodeHashes)
    ? totpRecord.backupCodeHashes.map((h) => String(h || '')).filter(Boolean)
    : [];
  const backupSalt = String(totpRecord.backupSalt || '');

  // Try 6-digit TOTP first
  if (/^\d{6}$/.test(cleanCode.replace(/\s+/g, ''))) {
    const secretBase32 = decryptTotpSecret(
      totpRecord,
      deps.projectId,
      deps.databaseId,
      caller.uid
    );
    const check = verifyTotpCode(secretBase32, cleanCode, lastUsedStep);
    if (check.valid) {
      clearFailures(caller.uid);
      return {
        usedBackupCode: false,
        remainingBackupHashes: existingHashes,
        nextLastUsedStep: check.matchedStep,
        totpRecord,
      };
    }
  } else if (allowBackupCode) {
    const backupCheck = matchBackupCode(cleanCode, backupSalt, existingHashes);
    if (backupCheck.matchedIndex >= 0) {
      clearFailures(caller.uid);
      const nextHashes = existingHashes.filter((_, idx) => idx !== backupCheck.matchedIndex);
      return {
        usedBackupCode: true,
        remainingBackupHashes: nextHashes,
        nextLastUsedStep: lastUsedStep,
        totpRecord,
      };
    }
  }

  const remaining = recordFailure(caller.uid);
  throw Object.assign(
    new Error(
      remaining > 0
        ? `Invalid Authenticator code (${remaining} attempts remaining). Ensure your device clock is synchronized.`
        : 'Too many invalid 2FA attempts. Please wait 10 minutes before trying again.'
    ),
    { statusCode: 400 }
  );
}

// =========================================================================
// Express Routes Registration
// =========================================================================

export function registerTotpSecurityRoutes(app: Express, deps: TotpServiceDeps): void {
  // 1. Start Authenticator App Enrollment (Generates 160-bit Base32 Secret + Local QR Code)
  app.post('/api/security/totp/setup', async (req, res) => {
    try {
      const caller = await deps.verifyFirebaseBearerToken(req);
      prunePendingSetups();

      const existing = await deps
        .fsGetDoc(caller.idToken, `users/${caller.uid}/security/totp`)
        .catch(() => null);
      if (existing && existing.enabled === true) {
        res.status(409).json({
          error: 'Google Authenticator 2FA is already active on this account. Disable it first to re-enroll.',
        });
        return;
      }

      const secretBytes = crypto.randomBytes(20);
      const secretBase32 = encodeBase32(secretBytes);
      const expiresInSeconds = 600;
      pendingTotpSetups.set(caller.uid, {
        secretBase32,
        expiresAtMs: Date.now() + expiresInSeconds * 1000,
        attempts: 0,
      });

      const accountLabel = encodeURIComponent(`${ISSUER_LABEL}:${caller.email}`);
      const otpauthUri = `otpauth://totp/${accountLabel}?secret=${secretBase32}&issuer=${encodeURIComponent(
        ISSUER_LABEL
      )}&algorithm=SHA1&digits=${TOTP_DIGITS}&period=${TOTP_STEP_SECONDS}`;

      const qrDataUrl = await QRCode.toDataURL(otpauthUri, {
        errorCorrectionLevel: 'M',
        margin: 2,
        width: 224,
        color: {
          dark: '#0B111E',
          light: '#FFFFFF',
        },
      });

      res.json({
        ok: true,
        secretFormatted: formatBase32Secret(secretBase32),
        otpauthUri,
        qrDataUrl,
        issuer: ISSUER_LABEL,
        expiresInSeconds,
      });
    } catch (err) {
      const e = err as Error & { statusCode?: number };
      res.status(e.statusCode || 500).json({
        error: e.message || 'Unable to initialize Authenticator 2FA setup.',
      });
    }
  });

  // 2. Confirm First 6-Digit Code & Enable Google Authenticator 2FA
  app.post('/api/security/totp/enable', async (req, res) => {
    try {
      const caller = await deps.verifyFirebaseBearerToken(req);
      prunePendingSetups();
      const body = (req.body || {}) as { code?: string };
      const code = String(body.code || '').replace(/\s+/g, '');

      const pending = pendingTotpSetups.get(caller.uid);
      if (!pending || Date.now() > pending.expiresAtMs) {
        pendingTotpSetups.delete(caller.uid);
        res.status(400).json({
          error: '2FA setup session expired. Click "Set Up Authenticator" to generate a fresh QR code.',
        });
        return;
      }

      if (pending.attempts >= 5) {
        pendingTotpSetups.delete(caller.uid);
        res.status(429).json({
          error: 'Too many invalid verification attempts. Start setup again for a new QR code.',
        });
        return;
      }

      const check = verifyTotpCode(pending.secretBase32, code, 0);
      if (!check.valid) {
        pending.attempts += 1;
        res.status(400).json({
          error: `Incorrect 6-digit Authenticator code (${5 - pending.attempts} attempts left). Verify your phone clock is set to automatic.`,
        });
        return;
      }

      const encrypted = encryptTotpSecret(
        pending.secretBase32,
        deps.projectId,
        deps.databaseId,
        caller.uid
      );
      const recovery = generateRecoveryCodes(8);
      const enrolledAtMs = Date.now();

      await deps.fsCommitWrites(caller.idToken, [
        deps.buildUpsertWrite(
          `users/${caller.uid}/security/totp`,
          {
            uid: caller.uid,
            enabled: true,
            encMode: encrypted.encMode,
            encryptedSecret: encrypted.encryptedSecret,
            iv: encrypted.iv,
            authTag: encrypted.authTag,
            backupSalt: recovery.salt,
            backupCodeHashes: recovery.hashes,
            lastUsedStep: check.matchedStep,
            enrolledAtMs,
          },
          ['updatedAt']
        ),
        deps.buildUpdateWrite(
          `users/${caller.uid}`,
          {
            twoFactorEnabled: true,
            twoFactorRequireForWithdrawals: true,
            twoFactorRequireForSensitiveChanges: true,
            twoFactorEnrolledAtMs: enrolledAtMs,
            twoFactorBackupCodesRemaining: recovery.hashes.length,
          },
          ['updatedAt']
        ),
      ]);

      pendingTotpSetups.delete(caller.uid);
      clearFailures(caller.uid);

      res.json({
        ok: true,
        enabled: true,
        enrolledAtMs,
        backupCodes: recovery.plaintextCodes,
        backupCodesRemaining: recovery.hashes.length,
      });
    } catch (err) {
      const e = err as Error & { statusCode?: number };
      res.status(e.statusCode || 500).json({
        error: e.message || 'Unable to enable Google Authenticator 2FA.',
      });
    }
  });

  // 3. Verify Authenticator Code for Withdrawal Submission (Issues Parameter-Bound TOTP Token)
  app.post('/api/security/totp/verify-withdrawal', async (req, res) => {
    try {
      const caller = await deps.verifyFirebaseBearerToken(req);
      const body = (req.body || {}) as {
        code?: string;
        amountUsd?: number;
        network?: string;
        destinationAddress?: string;
      };

      const amountUsd = Number(Number(body.amountUsd || 0).toFixed(2));
      const network = String(body.network || 'USDT_BEP20').trim().slice(0, 64);
      const destinationAddress = String(body.destinationAddress || '').trim().slice(0, 160);
      if (!Number.isFinite(amountUsd) || amountUsd <= 0 || destinationAddress.length < 10) {
        res.status(400).json({ error: 'Invalid withdrawal parameters for 2FA verification.' });
        return;
      }

      const verified = await verifyUserTotpOrBackup({
        caller,
        code: String(body.code || ''),
        allowBackupCode: true,
        deps,
      });

      const writes: unknown[] = [
        deps.buildUpdateWrite(
          `users/${caller.uid}/security/totp`,
          {
            lastUsedStep: verified.nextLastUsedStep,
            backupCodeHashes: verified.remainingBackupHashes,
          },
          ['updatedAt']
        ),
      ];
      if (verified.usedBackupCode) {
        writes.push(
          deps.buildUpdateWrite(
            `users/${caller.uid}`,
            {
              twoFactorBackupCodesRemaining: verified.remainingBackupHashes.length,
            },
            ['updatedAt']
          )
        );
      }
      await deps.fsCommitWrites(caller.idToken, writes);

      const bindingHash = deps.buildWithdrawalBindingHash({
        uid: caller.uid,
        amountUsd,
        network,
        destinationAddress,
      });
      const expMs = Date.now() + 5 * 60 * 1000;
      const otpVerificationToken = deps.signWithdrawalAuthToken({
        uid: caller.uid,
        bindingHash,
        expMs,
        nonce: crypto.randomBytes(12).toString('hex'),
        method: 'totp',
      });

      res.json({
        ok: true,
        verified: true,
        method: 'totp',
        usedBackupCode: verified.usedBackupCode,
        backupCodesRemaining: verified.remainingBackupHashes.length,
        otpVerificationToken,
        expiresAtIso: new Date(expMs).toISOString(),
      });
    } catch (err) {
      const e = err as Error & { statusCode?: number };
      res.status(e.statusCode || 500).json({
        error: e.message || 'Unable to verify Authenticator 2FA code.',
      });
    }
  });

  // 4. Verify Authenticator Code for Sensitive Account Changes (Email / Phone / Capital Requests)
  app.post('/api/security/totp/verify-action', async (req, res) => {
    try {
      const caller = await deps.verifyFirebaseBearerToken(req);
      const body = (req.body || {}) as { code?: string; action?: string };

      const verified = await verifyUserTotpOrBackup({
        caller,
        code: String(body.code || ''),
        allowBackupCode: true,
        deps,
      });

      const writes: unknown[] = [
        deps.buildUpdateWrite(
          `users/${caller.uid}/security/totp`,
          {
            lastUsedStep: verified.nextLastUsedStep,
            backupCodeHashes: verified.remainingBackupHashes,
          },
          ['updatedAt']
        ),
      ];
      if (verified.usedBackupCode) {
        writes.push(
          deps.buildUpdateWrite(
            `users/${caller.uid}`,
            {
              twoFactorBackupCodesRemaining: verified.remainingBackupHashes.length,
            },
            ['updatedAt']
          )
        );
      }
      await deps.fsCommitWrites(caller.idToken, writes);

      res.json({
        ok: true,
        verified: true,
        action: String(body.action || 'sensitive_change').slice(0, 64),
        usedBackupCode: verified.usedBackupCode,
        backupCodesRemaining: verified.remainingBackupHashes.length,
      });
    } catch (err) {
      const e = err as Error & { statusCode?: number };
      res.status(e.statusCode || 500).json({
        error: e.message || 'Authenticator 2FA verification failed.',
      });
    }
  });

  // 5. Update 2FA Enforcement Policies (Requires Live Authenticator Code)
  app.post('/api/security/totp/policies', async (req, res) => {
    try {
      const caller = await deps.verifyFirebaseBearerToken(req);
      const body = (req.body || {}) as {
        code?: string;
        requireForWithdrawals?: boolean;
        requireForSensitiveChanges?: boolean;
      };

      const verified = await verifyUserTotpOrBackup({
        caller,
        code: String(body.code || ''),
        allowBackupCode: true,
        deps,
      });

      const requireForWithdrawals = body.requireForWithdrawals !== false;
      const requireForSensitiveChanges = body.requireForSensitiveChanges !== false;

      await deps.fsCommitWrites(caller.idToken, [
        deps.buildUpdateWrite(
          `users/${caller.uid}/security/totp`,
          {
            lastUsedStep: verified.nextLastUsedStep,
            backupCodeHashes: verified.remainingBackupHashes,
          },
          ['updatedAt']
        ),
        deps.buildUpdateWrite(
          `users/${caller.uid}`,
          {
            twoFactorRequireForWithdrawals: requireForWithdrawals,
            twoFactorRequireForSensitiveChanges: requireForSensitiveChanges,
            twoFactorBackupCodesRemaining: verified.remainingBackupHashes.length,
          },
          ['updatedAt']
        ),
      ]);

      res.json({
        ok: true,
        requireForWithdrawals,
        requireForSensitiveChanges,
        backupCodesRemaining: verified.remainingBackupHashes.length,
      });
    } catch (err) {
      const e = err as Error & { statusCode?: number };
      res.status(e.statusCode || 500).json({
        error: e.message || 'Unable to update 2FA protection policies.',
      });
    }
  });

  // 6. Regenerate 8 Fresh Recovery Backup Codes (Requires Live 6-Digit TOTP Code)
  app.post('/api/security/totp/regenerate-backup-codes', async (req, res) => {
    try {
      const caller = await deps.verifyFirebaseBearerToken(req);
      const body = (req.body || {}) as { code?: string };

      const verified = await verifyUserTotpOrBackup({
        caller,
        code: String(body.code || ''),
        allowBackupCode: false,
        deps,
      });

      const recovery = generateRecoveryCodes(8);
      await deps.fsCommitWrites(caller.idToken, [
        deps.buildUpdateWrite(
          `users/${caller.uid}/security/totp`,
          {
            lastUsedStep: verified.nextLastUsedStep,
            backupSalt: recovery.salt,
            backupCodeHashes: recovery.hashes,
          },
          ['updatedAt']
        ),
        deps.buildUpdateWrite(
          `users/${caller.uid}`,
          {
            twoFactorBackupCodesRemaining: recovery.hashes.length,
          },
          ['updatedAt']
        ),
      ]);

      res.json({
        ok: true,
        backupCodes: recovery.plaintextCodes,
        backupCodesRemaining: recovery.hashes.length,
      });
    } catch (err) {
      const e = err as Error & { statusCode?: number };
      res.status(e.statusCode || 500).json({
        error: e.message || 'Unable to regenerate recovery backup codes.',
      });
    }
  });

  // 7. Disable Google Authenticator 2FA (Requires Live TOTP or Backup Code)
  app.post('/api/security/totp/disable', async (req, res) => {
    try {
      const caller = await deps.verifyFirebaseBearerToken(req);
      const body = (req.body || {}) as { code?: string };

      await verifyUserTotpOrBackup({
        caller,
        code: String(body.code || ''),
        allowBackupCode: true,
        deps,
      });

      await deps.fsCommitWrites(caller.idToken, [
        deps.buildUpsertWrite(
          `users/${caller.uid}/security/totp`,
          {
            uid: caller.uid,
            enabled: false,
            encMode: 'project_v1',
            encryptedSecret: '',
            iv: '',
            authTag: '',
            backupSalt: '',
            backupCodeHashes: [],
            lastUsedStep: 0,
            enrolledAtMs: 0,
          },
          ['updatedAt']
        ),
        deps.buildUpdateWrite(
          `users/${caller.uid}`,
          {
            twoFactorEnabled: false,
            twoFactorRequireForWithdrawals: false,
            twoFactorRequireForSensitiveChanges: false,
            twoFactorEnrolledAtMs: 0,
            twoFactorBackupCodesRemaining: 0,
          },
          ['updatedAt']
        ),
      ]);

      pendingTotpSetups.delete(caller.uid);
      clearFailures(caller.uid);

      res.json({ ok: true, enabled: false });
    } catch (err) {
      const e = err as Error & { statusCode?: number };
      res.status(e.statusCode || 500).json({
        error: e.message || 'Unable to disable Google Authenticator 2FA.',
      });
    }
  });
}
