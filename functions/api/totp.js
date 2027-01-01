import QRCodeCore from 'qrcode/lib/core/qrcode.js';
import {
  base64ToBytes,
  buildUpdateWrite,
  buildUpsertWrite,
  buildWithdrawalBindingHash,
  bytesToBase64,
  bytesToHex,
  edgeStateDelete,
  edgeStateGet,
  edgeStateSet,
  errorResponse,
  fsCommitWrites,
  fsGetDoc,
  hmacBytes,
  jsonResponse,
  optionsResponse,
  randomHex,
  readEnvClean,
  readJsonBody,
  sha256Hex,
  signWithdrawalAuthToken,
  timingSafeEqualStr,
  verifyFirebaseBearerToken,
} from './_shared.js';

const POST_OPTIONS = 'POST, OPTIONS';
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const BACKUP_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const TOTP_STEP_SECONDS = 30;
const TOTP_DIGITS = 6;
const TOTP_WINDOW_STEPS = 1;
const ISSUER_LABEL = 'Alphatrdx.com';
const PBKDF2_ITERATIONS = 100_000;
const SETUP_TTL_SECONDS = 600;
const FAIL_WINDOW_SECONDS = 600;
const MAX_FAIL_ATTEMPTS = 5;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

// =========================================================================
// RFC 4648 Base32 & RFC 6238 TOTP (Pure Web Crypto APIs)
// =========================================================================

function encodeBase32(bytes) {
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < bytes.length; i += 1) {
    value = (value << 8) | bytes[i];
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

function decodeBase32(input) {
  const clean = String(input || '')
    .toUpperCase()
    .replace(/[\s\-=]/g, '');
  let bits = 0;
  let value = 0;
  const out = [];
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
  return new Uint8Array(out);
}

function formatBase32Secret(secret) {
  return String(secret || '')
    .replace(/(.{4})/g, '$1 ')
    .trim();
}

async function generateHotpCode(secretBytes, counter) {
  const counterBytes = new Uint8Array(8);
  const view = new DataView(counterBytes.buffer);
  const high = Math.floor(counter / 0x100000000);
  const low = counter >>> 0;
  view.setUint32(0, high, false);
  view.setUint32(4, low, false);

  const hmac = await hmacBytes('SHA-1', secretBytes, counterBytes);
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  const otp = binary % 10 ** TOTP_DIGITS;
  return String(otp).padStart(TOTP_DIGITS, '0');
}

async function verifyTotpCode(secretBase32, candidateCode, lastUsedStep = 0) {
  const clean = String(candidateCode || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(clean)) {
    return { valid: false, matchedStep: 0 };
  }
  const secretBytes = decodeBase32(secretBase32);
  const currentStep = Math.floor(Date.now() / 1000 / TOTP_STEP_SECONDS);

  for (let offset = -TOTP_WINDOW_STEPS; offset <= TOTP_WINDOW_STEPS; offset += 1) {
    const step = currentStep + offset;
    if (step <= 0 || step <= lastUsedStep) continue;
    const expected = await generateHotpCode(secretBytes, step);
    if (timingSafeEqualStr(clean, expected)) {
      return { valid: true, matchedStep: step };
    }
  }
  return { valid: false, matchedStep: 0 };
}

// =========================================================================
// Pure-JS QR SVG Data URL Generator (Zero Node.js canvas/fs deps)
// =========================================================================

function buildQrSvgDataUrl(otpauthUri) {
  const qr = QRCodeCore.create(otpauthUri, { errorCorrectionLevel: 'M' });
  const size = qr.modules.size;
  const margin = 2;
  const total = size + margin * 2;
  const pathParts = [];

  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      if (qr.modules.get(row, col)) {
        pathParts.push(`M${col + margin},${row + margin}h1v1h-1z`);
      }
    }
  }

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="224" height="224" shape-rendering="crispEdges">` +
    `<rect width="100%" height="100%" fill="#FFFFFF"/>` +
    `<path d="${pathParts.join('')}" fill="#0B111E"/>` +
    `</svg>`;
  return `data:image/svg+xml;base64,${bytesToBase64(textEncoder.encode(svg))}`;
}

// =========================================================================
// AES-256-GCM Secret Encryption (PBKDF2-SHA256) & Recovery Codes
// =========================================================================

async function deriveAesGcmKey(env, encMode, fb, uid) {
  const envKey = readEnvClean(env?.TOTP_ENCRYPTION_KEY);
  let passphrase = '';
  let saltStr = '';

  if (encMode === 'env_v1') {
    if (!envKey) {
      throw Object.assign(
        new Error('Server TOTP_ENCRYPTION_KEY is required to decrypt this 2FA record.'),
        { statusCode: 500, code: 'TOTP_KEY_MISSING' }
      );
    }
    passphrase = envKey;
    saltStr = `atx-totp-env:${fb.projectId}:${uid}`;
  } else {
    passphrase = `${fb.projectId}:${fb.databaseId}:atx-totp-v1`;
    saltStr = `atx-totp-proj:${uid}`;
  }

  const baseKey = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(passphrase),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: textEncoder.encode(saltStr),
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function encryptTotpSecret(env, secretBase32, fb, uid) {
  const envKey = readEnvClean(env?.TOTP_ENCRYPTION_KEY);
  const encMode = envKey ? 'env_v1' : 'project_v1';
  const key = await deriveAesGcmKey(env, encMode, fb, uid);
  const iv = new Uint8Array(12);
  crypto.getRandomValues(iv);

  const encryptedBuf = await crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv,
      additionalData: textEncoder.encode(`totp:${uid}`),
      tagLength: 128,
    },
    key,
    textEncoder.encode(secretBase32)
  );
  const combined = new Uint8Array(encryptedBuf);
  // Keep exact Node-compatible split layout (ciphertext + separate 16-byte GCM authTag)
  const ciphertext = combined.subarray(0, combined.length - 16);
  const authTag = combined.subarray(combined.length - 16);

  return {
    encMode,
    encryptedSecret: bytesToBase64(ciphertext),
    iv: bytesToBase64(iv),
    authTag: bytesToBase64(authTag),
  };
}

async function decryptTotpSecret(env, record, fb, uid) {
  const encMode = record.encMode === 'env_v1' ? 'env_v1' : 'project_v1';
  const encryptedSecret = String(record.encryptedSecret || '');
  const ivB64 = String(record.iv || '');
  const tagB64 = String(record.authTag || '');
  if (!encryptedSecret || !ivB64 || !tagB64) {
    throw Object.assign(new Error('Authenticator 2FA configuration is incomplete.'), {
      statusCode: 400,
      code: 'TOTP_RECORD_INCOMPLETE',
    });
  }

  const key = await deriveAesGcmKey(env, encMode, fb, uid);
  const ciphertext = base64ToBytes(encryptedSecret);
  const authTag = base64ToBytes(tagB64);
  const iv = base64ToBytes(ivB64);

  const combined = new Uint8Array(ciphertext.length + authTag.length);
  combined.set(ciphertext, 0);
  combined.set(authTag, ciphertext.length);

  try {
    const plainBuf = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv,
        additionalData: textEncoder.encode(`totp:${uid}`),
        tagLength: 128,
      },
      key,
      combined
    );
    return textDecoder.decode(plainBuf);
  } catch {
    throw Object.assign(
      new Error(
        'Unable to decrypt this Authenticator secret on the edge runtime. Please disable 2FA using a backup recovery code and re-enroll your Authenticator app.'
      ),
      { statusCode: 400, code: 'TOTP_DECRYPT_FAILED' }
    );
  }
}

function normalizeBackupCode(code) {
  return String(code || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

async function hashBackupCode(code, salt) {
  return sha256Hex(`${salt}:${normalizeBackupCode(code)}`);
}

async function generateRecoveryCodes(count = 8) {
  const saltBytes = new Uint8Array(16);
  crypto.getRandomValues(saltBytes);
  const salt = bytesToHex(saltBytes);
  const plaintextCodes = [];
  const hashes = [];

  for (let i = 0; i < count; i += 1) {
    const bytes = new Uint8Array(8);
    crypto.getRandomValues(bytes);
    let raw = '';
    for (let j = 0; j < 8; j += 1) {
      raw += BACKUP_ALPHABET[bytes[j] % BACKUP_ALPHABET.length];
    }
    const formatted = `${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
    plaintextCodes.push(formatted);
    hashes.push(await hashBackupCode(formatted, salt));
  }
  return { plaintextCodes, salt, hashes };
}

async function matchBackupCode(candidate, salt, hashes) {
  const normalized = normalizeBackupCode(candidate);
  if (normalized.length !== 8 || !salt || hashes.length === 0) {
    return { matchedIndex: -1 };
  }
  const candHash = await hashBackupCode(normalized, salt);
  for (let i = 0; i < hashes.length; i += 1) {
    if (timingSafeEqualStr(candHash, String(hashes[i] || ''))) {
      return { matchedIndex: i };
    }
  }
  return { matchedIndex: -1 };
}

// =========================================================================
// Cross-Isolate Setup State & Brute-Force Rate Limiting
// =========================================================================

async function assertNotRateLimited(env, uid) {
  const state = await edgeStateGet(env, `totp_fail:${uid}`);
  const now = Date.now();
  if (state && state.resetAtMs > now && state.count >= MAX_FAIL_ATTEMPTS) {
    const mins = Math.max(1, Math.ceil((state.resetAtMs - now) / 60000));
    throw Object.assign(
      new Error(`Too many invalid 2FA attempts. Please try again in ${mins} minute(s).`),
      { statusCode: 429, code: 'TOTP_RATE_LIMITED' }
    );
  }
}

async function recordFailure(env, uid) {
  const now = Date.now();
  const key = `totp_fail:${uid}`;
  const prev = await edgeStateGet(env, key);
  if (!prev || prev.resetAtMs <= now) {
    await edgeStateSet(
      env,
      key,
      { count: 1, resetAtMs: now + FAIL_WINDOW_SECONDS * 1000 },
      FAIL_WINDOW_SECONDS
    );
    return MAX_FAIL_ATTEMPTS - 1;
  }
  const nextCount = Number(prev.count || 0) + 1;
  const remainingSec = Math.max(10, Math.ceil((prev.resetAtMs - now) / 1000));
  await edgeStateSet(env, key, { count: nextCount, resetAtMs: prev.resetAtMs }, remainingSec);
  return Math.max(0, MAX_FAIL_ATTEMPTS - nextCount);
}

async function clearFailures(env, uid) {
  await edgeStateDelete(env, `totp_fail:${uid}`);
}

async function verifyUserTotpOrBackup({ env, caller, code, allowBackupCode }) {
  await assertNotRateLimited(env, caller.uid);

  const totpRecord = await fsGetDoc(caller.idToken, caller.fb, `users/${caller.uid}/security/totp`);
  if (!totpRecord || totpRecord.enabled !== true) {
    throw Object.assign(new Error('Google Authenticator 2FA is not enabled on this account.'), {
      statusCode: 400,
      code: 'TOTP_NOT_ENABLED',
    });
  }

  const cleanCode = String(code || '').trim();
  const lastUsedStep = Number(totpRecord.lastUsedStep || 0);
  const existingHashes = Array.isArray(totpRecord.backupCodeHashes)
    ? totpRecord.backupCodeHashes.map((h) => String(h || '')).filter(Boolean)
    : [];
  const backupSalt = String(totpRecord.backupSalt || '');

  if (/^\d{6}$/.test(cleanCode.replace(/\s+/g, ''))) {
    const secretBase32 = await decryptTotpSecret(env, totpRecord, caller.fb, caller.uid);
    const check = await verifyTotpCode(secretBase32, cleanCode, lastUsedStep);
    if (check.valid) {
      await clearFailures(env, caller.uid);
      return {
        usedBackupCode: false,
        remainingBackupHashes: existingHashes,
        nextLastUsedStep: check.matchedStep,
        totpRecord,
      };
    }
  } else if (allowBackupCode) {
    const backupCheck = await matchBackupCode(cleanCode, backupSalt, existingHashes);
    if (backupCheck.matchedIndex >= 0) {
      await clearFailures(env, caller.uid);
      return {
        usedBackupCode: true,
        remainingBackupHashes: existingHashes.filter((_, idx) => idx !== backupCheck.matchedIndex),
        nextLastUsedStep: lastUsedStep,
        totpRecord,
      };
    }
  }

  const remaining = await recordFailure(env, caller.uid);
  throw Object.assign(
    new Error(
      remaining > 0
        ? `Invalid Authenticator code (${remaining} attempts remaining). Ensure your device clock is synchronized.`
        : 'Too many invalid 2FA attempts. Please wait 10 minutes before trying again.'
    ),
    { statusCode: 400, code: 'TOTP_INVALID_CODE' }
  );
}

const onPostOptions = async (context) => optionsResponse(context.request, context.env, POST_OPTIONS);

// =========================================================================
// 1. /api/security/totp/setup
// =========================================================================
export const totpSetupHandler = {
  onRequestOptions: onPostOptions,
  async onRequestPost(context) {
    const { request, env } = context;
    try {
      const caller = await verifyFirebaseBearerToken(request, env);
      const existing = await fsGetDoc(
        caller.idToken,
        caller.fb,
        `users/${caller.uid}/security/totp`
      ).catch(() => null);
      if (existing && existing.enabled === true) {
        return jsonResponse(
          request,
          env,
          409,
          {
            error:
              'Google Authenticator 2FA is already active on this account. Disable it first to re-enroll.',
          },
          POST_OPTIONS
        );
      }

      const secretBytes = new Uint8Array(20);
      crypto.getRandomValues(secretBytes);
      const secretBase32 = encodeBase32(secretBytes);

      await edgeStateSet(
        env,
        `totp_setup:${caller.uid}`,
        {
          secretBase32,
          expiresAtMs: Date.now() + SETUP_TTL_SECONDS * 1000,
          attempts: 0,
        },
        SETUP_TTL_SECONDS
      );

      const accountLabel = encodeURIComponent(`${ISSUER_LABEL}:${caller.email}`);
      const otpauthUri =
        `otpauth://totp/${accountLabel}?secret=${secretBase32}` +
        `&issuer=${encodeURIComponent(ISSUER_LABEL)}` +
        `&algorithm=SHA1&digits=${TOTP_DIGITS}&period=${TOTP_STEP_SECONDS}`;
      const qrDataUrl = buildQrSvgDataUrl(otpauthUri);

      return jsonResponse(
        request,
        env,
        200,
        {
          ok: true,
          secretFormatted: formatBase32Secret(secretBase32),
          otpauthUri,
          qrDataUrl,
          issuer: ISSUER_LABEL,
          expiresInSeconds: SETUP_TTL_SECONDS,
        },
        POST_OPTIONS
      );
    } catch (err) {
      return errorResponse(
        request,
        env,
        err,
        'Unable to initialize Authenticator 2FA setup.',
        'TOTP_SETUP_FAILED',
        POST_OPTIONS
      );
    }
  },
};

// =========================================================================
// 2. /api/security/totp/enable
// =========================================================================
export const totpEnableHandler = {
  onRequestOptions: onPostOptions,
  async onRequestPost(context) {
    const { request, env } = context;
    try {
      const caller = await verifyFirebaseBearerToken(request, env);
      const body = await readJsonBody(request, 16_000);
      const code = String(body.code || '').replace(/\s+/g, '');

      const setupKey = `totp_setup:${caller.uid}`;
      const pending = await edgeStateGet(env, setupKey);
      if (!pending || Date.now() > Number(pending.expiresAtMs || 0)) {
        await edgeStateDelete(env, setupKey);
        return jsonResponse(
          request,
          env,
          400,
          {
            error:
              '2FA setup session expired. Click "Set Up Authenticator" to generate a fresh QR code.',
          },
          POST_OPTIONS
        );
      }

      if (Number(pending.attempts || 0) >= MAX_FAIL_ATTEMPTS) {
        await edgeStateDelete(env, setupKey);
        return jsonResponse(
          request,
          env,
          429,
          {
            error: 'Too many invalid verification attempts. Start setup again for a new QR code.',
          },
          POST_OPTIONS
        );
      }

      const check = await verifyTotpCode(pending.secretBase32, code, 0);
      if (!check.valid) {
        const nextAttempts = Number(pending.attempts || 0) + 1;
        const remainingSec = Math.max(
          10,
          Math.ceil((Number(pending.expiresAtMs) - Date.now()) / 1000)
        );
        await edgeStateSet(
          env,
          setupKey,
          { ...pending, attempts: nextAttempts },
          remainingSec
        );
        return jsonResponse(
          request,
          env,
          400,
          {
            error: `Incorrect 6-digit Authenticator code (${Math.max(0, MAX_FAIL_ATTEMPTS - nextAttempts)} attempts left). Verify your phone clock is set to automatic.`,
          },
          POST_OPTIONS
        );
      }

      const encrypted = await encryptTotpSecret(env, pending.secretBase32, caller.fb, caller.uid);
      const recovery = await generateRecoveryCodes(8);
      const enrolledAtMs = Date.now();

      await fsCommitWrites(caller.idToken, caller.fb, [
        buildUpsertWrite(
          caller.fb,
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
        buildUpdateWrite(
          caller.fb,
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

      await edgeStateDelete(env, setupKey);
      await clearFailures(env, caller.uid);

      return jsonResponse(
        request,
        env,
        200,
        {
          ok: true,
          enabled: true,
          enrolledAtMs,
          backupCodes: recovery.plaintextCodes,
          backupCodesRemaining: recovery.hashes.length,
        },
        POST_OPTIONS
      );
    } catch (err) {
      return errorResponse(
        request,
        env,
        err,
        'Unable to enable Google Authenticator 2FA.',
        'TOTP_ENABLE_FAILED',
        POST_OPTIONS
      );
    }
  },
};

// =========================================================================
// 3. /api/security/totp/verify-withdrawal
// =========================================================================
export const totpVerifyWithdrawalHandler = {
  onRequestOptions: onPostOptions,
  async onRequestPost(context) {
    const { request, env } = context;
    try {
      const caller = await verifyFirebaseBearerToken(request, env);
      const body = await readJsonBody(request, 16_000);

      const amountUsd = Number(Number(body.amountUsd || 0).toFixed(2));
      const network = String(body.network || 'USDT_BEP20').trim().slice(0, 64);
      const destinationAddress = String(body.destinationAddress || '').trim().slice(0, 160);
      if (!Number.isFinite(amountUsd) || amountUsd <= 0 || destinationAddress.length < 10) {
        return jsonResponse(
          request,
          env,
          400,
          { error: 'Invalid withdrawal parameters for 2FA verification.' },
          POST_OPTIONS
        );
      }

      const verified = await verifyUserTotpOrBackup({
        env,
        caller,
        code: String(body.code || ''),
        allowBackupCode: true,
      });

      const writes = [
        buildUpdateWrite(
          caller.fb,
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
          buildUpdateWrite(
            caller.fb,
            `users/${caller.uid}`,
            {
              twoFactorBackupCodesRemaining: verified.remainingBackupHashes.length,
            },
            ['updatedAt']
          )
        );
      }
      await fsCommitWrites(caller.idToken, caller.fb, writes);

      const bindingHash = await buildWithdrawalBindingHash(env, {
        uid: caller.uid,
        amountUsd,
        network,
        destinationAddress,
      });
      const expMs = Date.now() + 5 * 60 * 1000;
      const otpVerificationToken = await signWithdrawalAuthToken(env, {
        uid: caller.uid,
        bindingHash,
        expMs,
        nonce: randomHex(12),
        method: 'totp',
      });

      return jsonResponse(
        request,
        env,
        200,
        {
          ok: true,
          verified: true,
          method: 'totp',
          usedBackupCode: verified.usedBackupCode,
          backupCodesRemaining: verified.remainingBackupHashes.length,
          otpVerificationToken,
          expiresAtIso: new Date(expMs).toISOString(),
        },
        POST_OPTIONS
      );
    } catch (err) {
      return errorResponse(
        request,
        env,
        err,
        'Unable to verify Authenticator 2FA code.',
        'TOTP_VERIFY_WITHDRAWAL_FAILED',
        POST_OPTIONS
      );
    }
  },
};

// =========================================================================
// 4. /api/security/totp/verify-action
// =========================================================================
export const totpVerifyActionHandler = {
  onRequestOptions: onPostOptions,
  async onRequestPost(context) {
    const { request, env } = context;
    try {
      const caller = await verifyFirebaseBearerToken(request, env);
      const body = await readJsonBody(request, 16_000);

      const verified = await verifyUserTotpOrBackup({
        env,
        caller,
        code: String(body.code || ''),
        allowBackupCode: true,
      });

      const writes = [
        buildUpdateWrite(
          caller.fb,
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
          buildUpdateWrite(
            caller.fb,
            `users/${caller.uid}`,
            {
              twoFactorBackupCodesRemaining: verified.remainingBackupHashes.length,
            },
            ['updatedAt']
          )
        );
      }
      await fsCommitWrites(caller.idToken, caller.fb, writes);

      return jsonResponse(
        request,
        env,
        200,
        {
          ok: true,
          verified: true,
          action: String(body.action || 'sensitive_change').slice(0, 64),
          usedBackupCode: verified.usedBackupCode,
          backupCodesRemaining: verified.remainingBackupHashes.length,
        },
        POST_OPTIONS
      );
    } catch (err) {
      return errorResponse(
        request,
        env,
        err,
        'Authenticator 2FA verification failed.',
        'TOTP_VERIFY_ACTION_FAILED',
        POST_OPTIONS
      );
    }
  },
};

// =========================================================================
// 5. /api/security/totp/policies
// =========================================================================
export const totpPoliciesHandler = {
  onRequestOptions: onPostOptions,
  async onRequestPost(context) {
    const { request, env } = context;
    try {
      const caller = await verifyFirebaseBearerToken(request, env);
      const body = await readJsonBody(request, 16_000);

      const verified = await verifyUserTotpOrBackup({
        env,
        caller,
        code: String(body.code || ''),
        allowBackupCode: true,
      });

      const requireForWithdrawals = body.requireForWithdrawals !== false;
      const requireForSensitiveChanges = body.requireForSensitiveChanges !== false;

      await fsCommitWrites(caller.idToken, caller.fb, [
        buildUpdateWrite(
          caller.fb,
          `users/${caller.uid}/security/totp`,
          {
            lastUsedStep: verified.nextLastUsedStep,
            backupCodeHashes: verified.remainingBackupHashes,
          },
          ['updatedAt']
        ),
        buildUpdateWrite(
          caller.fb,
          `users/${caller.uid}`,
          {
            twoFactorRequireForWithdrawals: requireForWithdrawals,
            twoFactorRequireForSensitiveChanges: requireForSensitiveChanges,
            twoFactorBackupCodesRemaining: verified.remainingBackupHashes.length,
          },
          ['updatedAt']
        ),
      ]);

      return jsonResponse(
        request,
        env,
        200,
        {
          ok: true,
          requireForWithdrawals,
          requireForSensitiveChanges,
          backupCodesRemaining: verified.remainingBackupHashes.length,
        },
        POST_OPTIONS
      );
    } catch (err) {
      return errorResponse(
        request,
        env,
        err,
        'Unable to update 2FA protection policies.',
        'TOTP_POLICIES_FAILED',
        POST_OPTIONS
      );
    }
  },
};

// =========================================================================
// 6. /api/security/totp/regenerate-backup-codes
// =========================================================================
export const totpRegenerateBackupCodesHandler = {
  onRequestOptions: onPostOptions,
  async onRequestPost(context) {
    const { request, env } = context;
    try {
      const caller = await verifyFirebaseBearerToken(request, env);
      const body = await readJsonBody(request, 16_000);

      const verified = await verifyUserTotpOrBackup({
        env,
        caller,
        code: String(body.code || ''),
        allowBackupCode: false,
      });

      const recovery = await generateRecoveryCodes(8);
      await fsCommitWrites(caller.idToken, caller.fb, [
        buildUpdateWrite(
          caller.fb,
          `users/${caller.uid}/security/totp`,
          {
            lastUsedStep: verified.nextLastUsedStep,
            backupSalt: recovery.salt,
            backupCodeHashes: recovery.hashes,
          },
          ['updatedAt']
        ),
        buildUpdateWrite(
          caller.fb,
          `users/${caller.uid}`,
          {
            twoFactorBackupCodesRemaining: recovery.hashes.length,
          },
          ['updatedAt']
        ),
      ]);

      return jsonResponse(
        request,
        env,
        200,
        {
          ok: true,
          backupCodes: recovery.plaintextCodes,
          backupCodesRemaining: recovery.hashes.length,
        },
        POST_OPTIONS
      );
    } catch (err) {
      return errorResponse(
        request,
        env,
        err,
        'Unable to regenerate recovery backup codes.',
        'TOTP_REGEN_BACKUP_FAILED',
        POST_OPTIONS
      );
    }
  },
};

// =========================================================================
// 7. /api/security/totp/disable
// =========================================================================
export const totpDisableHandler = {
  onRequestOptions: onPostOptions,
  async onRequestPost(context) {
    const { request, env } = context;
    try {
      const caller = await verifyFirebaseBearerToken(request, env);
      const body = await readJsonBody(request, 16_000);

      await verifyUserTotpOrBackup({
        env,
        caller,
        code: String(body.code || ''),
        allowBackupCode: true,
      });

      await fsCommitWrites(caller.idToken, caller.fb, [
        buildUpsertWrite(
          caller.fb,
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
        buildUpdateWrite(
          caller.fb,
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

      await edgeStateDelete(env, `totp_setup:${caller.uid}`);
      await clearFailures(env, caller.uid);

      return jsonResponse(request, env, 200, { ok: true, enabled: false }, POST_OPTIONS);
    } catch (err) {
      return errorResponse(
        request,
        env,
        err,
        'Unable to disable Google Authenticator 2FA.',
        'TOTP_DISABLE_FAILED',
        POST_OPTIONS
      );
    }
  },
};
