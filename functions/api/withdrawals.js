import {
  addressesEqualForNetwork,
  base64UrlDecodeString,
  base64UrlEncode,
  buildBrandedEmailHtml,
  buildCreateWrite,
  buildDeleteWrite,
  buildUpdateWrite,
  buildWithdrawalBindingHash,
  edgeStateDelete,
  edgeStateGet,
  edgeStateSet,
  errorResponse,
  escapeHtml,
  fetchWithTimeout,
  fsCommitWrites,
  fsGetDoc,
  fsGetDocWithMeta,
  fsQueryByUid,
  hmacSha256Hex,
  isEvmAddress,
  jsonResponse,
  loadAdminNotificationSecrets,
  loadMergedPlatformCfg,
  makeServerDocId,
  normalizeWhitelistNetwork,
  optionsResponse,
  randomHex,
  randomOtp6,
  readJsonBody,
  resolveEdgeHmacSecret,
  sendResendEmail,
  signWithdrawalAuthToken,
  timingSafeEqualStr,
  triggerEventNotifications,
  validateAndNormalizeUsdtAddress,
  verifyAndConsumeWithdrawalAuthToken,
  verifyFirebaseBearerToken,
} from './_shared.js';

const ERC20_TRANSFER_TOPIC =
  '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';

const OFFICIAL_CHAINS = {
  BEP20: {
    key: 'BEP20',
    paymentMethodId: 'USDT_BEP20',
    chainId: 56,
    label: 'BNB Smart Chain (BEP-20 USDT)',
    usdtContract: '0x55d398326f99059ff775485246999027b3197955',
    usdtDecimals: 18,
    explorerTxBaseUrl: 'https://bscscan.com/tx/',
    rpcUrls: [
      'https://bsc-dataseed.binance.org',
      'https://bsc-dataseed1.defibit.io',
      'https://bsc-dataseed1.ninicoin.io',
      'https://bsc-rpc.publicnode.com',
    ],
  },
  POLYGON: {
    key: 'POLYGON',
    paymentMethodId: 'USDT_POLYGON',
    chainId: 137,
    label: 'Polygon PoS (USDT)',
    usdtContract: '0xc2132d05d31c914a87c6611c10748aeb04b58e8f',
    usdtDecimals: 6,
    explorerTxBaseUrl: 'https://polygonscan.com/tx/',
    rpcUrls: [
      'https://polygon-bor-rpc.publicnode.com',
      'https://polygon-rpc.com',
      'https://1rpc.io/matic',
    ],
  },
};

function formatUnitsBigInt(raw, decimals) {
  const neg = raw < 0n;
  const abs = neg ? -raw : raw;
  const base = 10n ** BigInt(decimals);
  const whole = abs / base;
  const frac = abs % base;
  if (frac === 0n) return `${neg ? '-' : ''}${whole.toString()}`;
  const fracStr = frac.toString().padStart(decimals, '0').replace(/0+$/, '');
  return `${neg ? '-' : ''}${whole.toString()}.${fracStr}`;
}

function parseHexToNumber(hex) {
  if (!hex || typeof hex !== 'string') return 0;
  return Number.parseInt(hex, 16) || 0;
}

function extractAddressFromTopic(topic) {
  if (!topic || !/^0x[a-fA-F0-9]{64}$/.test(topic)) return null;
  const candidate = `0x${topic.slice(26)}`;
  return isEvmAddress(candidate) ? candidate : null;
}

async function callEvmRpc(chain, method, params) {
  let lastErr = null;
  for (const rpcUrl of chain.rpcUrls) {
    try {
      const res = await fetchWithTimeout(
        rpcUrl,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
        },
        7000
      );
      if (!res.ok) {
        lastErr = new Error(`RPC ${rpcUrl} returned HTTP ${res.status}`);
        continue;
      }
      const payload = await res.json();
      if (payload?.error) {
        lastErr = new Error(payload.error.message || 'RPC error');
        continue;
      }
      return payload.result;
    } catch (err) {
      lastErr = err instanceof Error ? err : new Error(String(err));
    }
  }
  throw Object.assign(
    new Error(
      `Unable to reach ${chain.label} RPC nodes right now (${lastErr?.message || 'network timeout'}). Please retry in a few seconds.`
    ),
    { statusCode: 503, code: 'RPC_UNAVAILABLE' }
  );
}

function formatLockRemainingShort(unlockAtMs) {
  const diff = Math.max(0, unlockAtMs - Date.now());
  const hrs = Math.floor(diff / 3_600_000);
  const mins = Math.ceil((diff % 3_600_000) / 60_000);
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return `${Math.max(1, mins)}m`;
}

async function checkWithdrawalWhitelistPolicy(caller, userDoc, withdrawalNetwork, destinationAddress) {
  const strictEnabled = userDoc?.whitelistStrictMode === true;
  const normalizedNet = normalizeWhitelistNetwork(withdrawalNetwork);

  const wallets = await fsQueryByUid(
    caller.idToken,
    caller.fb,
    `users/${caller.uid}`,
    'whitelistedWallets',
    caller.uid
  );

  const nowMs = Date.now();
  const matchingWallet = wallets.find((w) => {
    const wNet = normalizeWhitelistNetwork(String(w.data.network || ''));
    const wAddr = String(w.data.address || '');
    if (normalizedNet && wNet && wNet !== normalizedNet) return false;
    return addressesEqualForNetwork(normalizedNet || wNet, wAddr, destinationAddress);
  });

  if (matchingWallet) {
    const unlockAtMs = Number(matchingWallet.data.unlockAtMs || 0);
    if (unlockAtMs > nowMs) {
      const remaining = formatLockRemainingShort(unlockAtMs);
      const unlockIso = new Date(unlockAtMs).toISOString();
      throw Object.assign(
        new Error(
          `24-Hour Security Lock active for "${String(
            matchingWallet.data.label || 'Whitelisted Wallet'
          )}". Withdrawals to this address unlock in ${remaining} (${unlockIso
            .slice(0, 16)
            .replace('T', ' ')} UTC).`
        ),
        { statusCode: 403, code: 'WHITELIST_24H_LOCK_ACTIVE' }
      );
    }
    return;
  }

  if (strictEnabled) {
    throw Object.assign(
      new Error(
        'Strict Withdrawal Whitelist Lock is enabled. Add and verify this destination address via Email OTP under Security & Whitelist before withdrawing.'
      ),
      { statusCode: 403, code: 'WHITELIST_ADDRESS_REQUIRED' }
    );
  }
}

function normalizePromoCode(raw) {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 24);
}

async function validatePromoForCaller(caller, rawCode, context, amountUsd) {
  const code = normalizePromoCode(rawCode);
  if (!/^[A-Z0-9_-]{3,24}$/.test(code)) {
    throw Object.assign(new Error('Invalid promo code format. Use 3-24 letters or numbers.'), {
      statusCode: 400,
    });
  }

  const promoMeta = await fsGetDocWithMeta(caller.idToken, caller.fb, `promoCodes/${code}`);
  const promoDoc = promoMeta?.data || null;
  if (!promoDoc) {
    throw Object.assign(new Error(`Promo code "${code}" does not exist.`), { statusCode: 404 });
  }
  if (promoDoc.active !== true) {
    throw Object.assign(new Error(`Promo code "${code}" is currently inactive.`), { statusCode: 400 });
  }
  const expiresAtMs = Number(promoDoc.expiresAtMs || 0);
  if (expiresAtMs > 0 && Date.now() > expiresAtMs) {
    throw Object.assign(new Error(`Promo code "${code}" has expired.`), { statusCode: 400 });
  }

  const currentUses = Math.max(0, Math.round(Number(promoDoc.currentUses || 0)));
  const maxTotalUses = Math.max(1, Math.round(Number(promoDoc.maxTotalUses || 1)));
  if (currentUses >= maxTotalUses) {
    throw Object.assign(new Error(`Promo code "${code}" has reached its global redemption limit.`), {
      statusCode: 400,
    });
  }

  const maxUsesPerUser = Math.max(1, Math.round(Number(promoDoc.maxUsesPerUser || 1)));
  const userRedemptions = await fsQueryByUid(
    caller.idToken,
    caller.fb,
    '',
    'promoRedemptions',
    caller.uid
  );
  const userUsesForCode = userRedemptions.filter(
    (r) => String(r.data.code || '').toUpperCase() === code
  ).length;
  if (userUsesForCode >= maxUsesPerUser) {
    throw Object.assign(
      new Error(`You have already redeemed promo code "${code}" (${userUsesForCode}/${maxUsesPerUser}).`),
      { statusCode: 400 }
    );
  }

  const type = String(promoDoc.type || '');
  if (context === 'withdrawal') {
    if (type !== 'withdrawal_fee_waiver' && type !== 'withdrawal_fee_discount') {
      throw Object.assign(
        new Error(`Code "${code}" is a bonus voucher, not a withdrawal fee voucher. Redeem it in Investor Tools -> Vouchers.`),
        { statusCode: 400 }
      );
    }
  } else if (type !== 'deposit_bonus_usd' && type !== 'milestone_bonus_usd') {
    throw Object.assign(
      new Error(`Code "${code}" is a withdrawal fee-waiver voucher. Apply it inside Withdrawal Management.`),
      { statusCode: 400 }
    );
  }

  const minAmountUsd = Math.max(0, Number(promoDoc.minAmountUsd || 0));
  if (context === 'withdrawal' && typeof amountUsd === 'number' && amountUsd < minAmountUsd) {
    throw Object.assign(
      new Error(`Promo code "${code}" requires a minimum withdrawal of $${minAmountUsd.toFixed(2)}.`),
      { statusCode: 400 }
    );
  }

  return {
    code,
    title: String(promoDoc.title || code),
    description: String(promoDoc.description || ''),
    type,
    discountPercent: Math.max(0, Math.min(100, Number(promoDoc.discountPercent || 0))),
    bonusUsd: Math.max(0, Math.min(10000, Number(promoDoc.bonusUsd || 0))),
    minAmountUsd,
    currentUses,
    maxTotalUses,
    maxUsesPerUser,
    updateTime: promoMeta?.updateTime,
  };
}

const POST_OPTIONS = 'POST, OPTIONS';
export const onPostOptions = async (context) => optionsResponse(context.request, context.env, POST_OPTIONS);

// =========================================================================
// 1. /api/web3/verify-deposit
// =========================================================================
export const verifyDepositHandler = {
  onRequestOptions: onPostOptions,
  async onRequestPost(context) {
    const { request, env, waitUntil } = context;
    try {
      const caller = await verifyFirebaseBearerToken(request, env);
      const body = await readJsonBody(request);

      const rawNetwork = String(body.network || '').toUpperCase().trim();
      if (rawNetwork !== 'BEP20' && rawNetwork !== 'POLYGON') {
        return jsonResponse(request, env, 400, {
          error: 'Unsupported Web3 auto-deposit network. Choose BEP20 (BSC) or POLYGON.',
          code: 'INVALID_NETWORK',
        }, POST_OPTIONS);
      }
      const chainKey = rawNetwork;
      const chain = OFFICIAL_CHAINS[chainKey];

      const rawHash = String(body.txHash || '').trim();
      if (!/^0x[a-fA-F0-9]{64}$/.test(rawHash)) {
        return jsonResponse(request, env, 400, {
          error: 'Invalid transaction hash format. Must be a 66-character 0x EVM txHash.',
          code: 'INVALID_TX_HASH',
        }, POST_OPTIONS);
      }
      const normalizedTxHash = rawHash.toLowerCase();
      const txKey = `${chainKey}_${normalizedTxHash}`;

      const platformCfg = await loadMergedPlatformCfg(caller.idToken, caller.fb);
      const web3Cfg = platformCfg.web3PaymentConfig || {};
      const depositWallets = platformCfg.depositWallets || {};
      const kycSettings = platformCfg.kycSettings || {};

      if (platformCfg.globalPaused === true || platformCfg.depositsPaused === true) {
        return jsonResponse(request, env, 403, {
          error: 'Deposits are currently paused by platform administration.',
          code: 'DEPOSITS_PAUSED',
        }, POST_OPTIONS);
      }
      if (web3Cfg.autoDepositEnabled === false) {
        return jsonResponse(request, env, 403, {
          error: 'Instant Web3 Auto-Deposit is currently disabled by administration.',
          code: 'AUTO_DEPOSIT_DISABLED',
        }, POST_OPTIONS);
      }
      if (chainKey === 'BEP20' && web3Cfg.bep20Enabled === false) {
        return jsonResponse(request, env, 403, {
          error: 'BNB Smart Chain (BEP-20) Web3 auto-deposits are currently disabled.',
          code: 'CHAIN_DISABLED',
        }, POST_OPTIONS);
      }
      if (chainKey === 'POLYGON' && web3Cfg.polygonEnabled === false) {
        return jsonResponse(request, env, 403, {
          error: 'Polygon PoS Web3 auto-deposits are currently disabled.',
          code: 'CHAIN_DISABLED',
        }, POST_OPTIONS);
      }

      const rawAdminReceiving =
        chainKey === 'BEP20'
          ? String(web3Cfg.bep20ReceivingAddress || depositWallets.usdtErc20 || '').trim()
          : String(web3Cfg.polygonReceivingAddress || depositWallets.usdtErc20 || '').trim();

      if (!rawAdminReceiving || !isEvmAddress(rawAdminReceiving)) {
        return jsonResponse(request, env, 503, {
          error: `Official ${chain.label} receiving wallet address is not configured yet. Contact Super Admin.`,
          code: 'ADMIN_WALLET_UNCONFIGURED',
        }, POST_OPTIONS);
      }
      const officialAdminAddress = rawAdminReceiving;

      const minConfirmations = Math.max(
        1,
        Math.min(
          60,
          Number(
            chainKey === 'BEP20'
              ? web3Cfg.minConfirmationsBsc ?? 3
              : web3Cfg.minConfirmationsPolygon ?? 5
          ) || (chainKey === 'BEP20' ? 3 : 5)
        )
      );
      const minDepositUsd = Math.max(1, Number(web3Cfg.minDepositUsd ?? 10) || 10);
      const maxDepositUsd = Math.max(minDepositUsd, Number(web3Cfg.maxDepositUsd ?? 50000) || 50000);

      try {
        const existingTxDoc = await fsGetDoc(caller.idToken, caller.fb, `web3VerifiedTxs/${txKey}`);
        if (existingTxDoc) {
          return jsonResponse(request, env, 409, {
            error: 'This transaction hash has already been verified and credited.',
            code: 'TX_ALREADY_CREDITED',
            depositId: existingTxDoc.depositId || '',
            amountUsd: Number(existingTxDoc.amountUsd || 0),
          }, POST_OPTIONS);
        }
      } catch (preCheckErr) {
        if (preCheckErr?.statusCode === 403) {
          return jsonResponse(request, env, 409, {
            error: 'This transaction hash has already been verified and credited to an account.',
            code: 'TX_ALREADY_CREDITED',
          }, POST_OPTIONS);
        }
        throw preCheckErr;
      }

      const [receipt, latestBlockHex] = await Promise.all([
        callEvmRpc(chain, 'eth_getTransactionReceipt', [normalizedTxHash]),
        callEvmRpc(chain, 'eth_blockNumber', []),
      ]);

      if (!receipt) {
        return jsonResponse(request, env, 202, {
          status: 'pending_mining',
          confirmations: 0,
          requiredConfirmations: minConfirmations,
          txHash: normalizedTxHash,
          network: chainKey,
          explorerUrl: `${chain.explorerTxBaseUrl}${normalizedTxHash}`,
          message: `Transaction broadcast detected on ${chain.label}. Waiting for first block inclusion...`,
        }, POST_OPTIONS);
      }

      if (String(receipt.status || '').toLowerCase() !== '0x1') {
        return jsonResponse(request, env, 400, {
          error: 'On-chain transaction failed or reverted (receipt status is not success).',
          code: 'TX_FAILED_ONCHAIN',
          explorerUrl: `${chain.explorerTxBaseUrl}${normalizedTxHash}`,
        }, POST_OPTIONS);
      }

      const receiptBlock = parseHexToNumber(receipt.blockNumber);
      const latestBlock = parseHexToNumber(latestBlockHex);
      const confirmations =
        receiptBlock > 0 && latestBlock >= receiptBlock ? latestBlock - receiptBlock + 1 : 1;

      const logs = Array.isArray(receipt.logs) ? receipt.logs : [];
      let totalTransferRaw = 0n;
      let matchedSenderAddress = '';
      let sawOfficialContractTransfer = false;

      for (const log of logs) {
        if (String(log?.address || '').toLowerCase() !== chain.usdtContract.toLowerCase()) continue;
        const topics = Array.isArray(log.topics) ? log.topics : [];
        if (topics.length < 3) continue;
        if (String(topics[0] || '').toLowerCase() !== ERC20_TRANSFER_TOPIC) continue;
        sawOfficialContractTransfer = true;

        const fromAddr = extractAddressFromTopic(topics[1]);
        const toAddr = extractAddressFromTopic(topics[2]);
        if (!toAddr || toAddr.toLowerCase() !== officialAdminAddress.toLowerCase()) continue;

        const rawData = String(log.data || '0x0');
        if (!/^0x[a-fA-F0-9]+$/.test(rawData)) continue;
        const transferValue = BigInt(rawData);
        if (transferValue > 0n) {
          totalTransferRaw += transferValue;
          if (!matchedSenderAddress && fromAddr) matchedSenderAddress = fromAddr;
        }
      }

      if (totalTransferRaw <= 0n) {
        return jsonResponse(request, env, 400, {
          error: sawOfficialContractTransfer
            ? `Recipient address in this USDT transfer does not match the official Alphatrdx receiving wallet (${officialAdminAddress}).`
            : `No official USDT (${chain.usdtContract}) Transfer event found in this transaction. Fake or non-USDT tokens are strictly rejected.`,
          code: sawOfficialContractTransfer ? 'RECIPIENT_MISMATCH' : 'INVALID_TOKEN_CONTRACT',
          expectedContract: chain.usdtContract,
          expectedRecipient: officialAdminAddress,
        }, POST_OPTIONS);
      }

      const verifiedAmountUsd = Number(Number(formatUnitsBigInt(totalTransferRaw, chain.usdtDecimals)).toFixed(2));
      if (!Number.isFinite(verifiedAmountUsd) || verifiedAmountUsd <= 0) {
        return jsonResponse(request, env, 400, {
          error: 'Verified on-chain USDT transfer amount is too small to credit.',
          code: 'AMOUNT_TOO_SMALL',
        }, POST_OPTIONS);
      }
      if (verifiedAmountUsd < minDepositUsd) {
        return jsonResponse(request, env, 400, {
          error: `On-chain USDT amount ($${verifiedAmountUsd.toFixed(2)}) is below the minimum auto-deposit limit ($${minDepositUsd.toFixed(2)}).`,
          code: 'BELOW_MIN_DEPOSIT',
          verifiedAmountUsd,
        }, POST_OPTIONS);
      }
      if (verifiedAmountUsd > maxDepositUsd) {
        return jsonResponse(request, env, 400, {
          error: `On-chain USDT amount ($${verifiedAmountUsd.toFixed(2)}) exceeds the maximum single auto-deposit limit ($${maxDepositUsd.toFixed(2)}). Contact Super Admin for manual clearance.`,
          code: 'ABOVE_MAX_DEPOSIT',
          verifiedAmountUsd,
        }, POST_OPTIONS);
      }

      const senderAddr =
        matchedSenderAddress && isEvmAddress(matchedSenderAddress)
          ? matchedSenderAddress
          : receipt.from && isEvmAddress(receipt.from)
          ? receipt.from
          : '0x0000000000000000000000000000000000000000';

      if (confirmations < minConfirmations) {
        return jsonResponse(request, env, 202, {
          status: 'confirming',
          confirmations,
          requiredConfirmations: minConfirmations,
          verifiedAmountUsd,
          fromAddress: senderAddr,
          toAddress: officialAdminAddress,
          tokenContract: chain.usdtContract,
          blockNumber: receiptBlock,
          txHash: normalizedTxHash,
          network: chainKey,
          explorerUrl: `${chain.explorerTxBaseUrl}${normalizedTxHash}`,
          message: `Confirmed on-chain ($${verifiedAmountUsd.toFixed(2)} USDT). Waiting for ${confirmations}/${minConfirmations} block confirmations...`,
        }, POST_OPTIONS);
      }

      const userMeta = await fsGetDocWithMeta(caller.idToken, caller.fb, `users/${caller.uid}`);
      const userDoc = userMeta?.data || null;
      if (!userDoc) {
        return jsonResponse(request, env, 404, { error: 'User vault profile not found.' }, POST_OPTIONS);
      }
      if (userDoc.suspended === true) {
        return jsonResponse(request, env, 403, {
          error: `Account suspended: ${String(userDoc.suspensionReason || 'Contact compliance support.')}`,
        }, POST_OPTIONS);
      }
      if (kycSettings.requireKycForDeposits === true && userDoc.kycStatus !== 'approved') {
        return jsonResponse(request, env, 403, {
          error: 'Approved KYC verification is required before deposits can be credited.',
        }, POST_OPTIONS);
      }

      const nextUsdBalance = Number((Number(userDoc.usdBalance || 0) + verifiedAmountUsd).toFixed(2));
      const userName = String(userDoc.fullName || caller.email).slice(0, 120);
      const depId = makeServerDocId('depw3');
      const wtId = makeServerDocId('wtx');
      const audId = makeServerDocId('aud');
      const nowIso = new Date().toISOString();

      await fsCommitWrites(caller.idToken, caller.fb, [
        buildCreateWrite(caller.fb, `web3VerifiedTxs/${txKey}`, {
          txKey,
          txHash: normalizedTxHash,
          network: chainKey,
          chainId: chain.chainId,
          uid: caller.uid,
          userEmail: caller.email,
          fromAddress: senderAddr,
          toAddress: officialAdminAddress,
          tokenContract: chain.usdtContract,
          amountUsd: verifiedAmountUsd,
          confirmations,
          blockNumber: receiptBlock,
          depositId: depId,
          verifiedAtIso: nowIso,
        }, ['createdAt']),
        buildUpdateWrite(caller.fb, `users/${caller.uid}`, { usdBalance: nextUsdBalance }, ['updatedAt'], userMeta?.updateTime),
        buildCreateWrite(caller.fb, `cryptoDeposits/${depId}`, {
          uid: caller.uid,
          userEmail: caller.email,
          userName,
          network: chain.paymentMethodId,
          walletAddress: officialAdminAddress,
          amountUsd: verifiedAmountUsd,
          txId: normalizedTxHash,
          status: 'approved',
          adminNote: `Auto-Verified On-Chain (${chain.label} · ${confirmations} confs · Block #${receiptBlock})`,
          verificationSource: 'web3_auto',
          web3TxKey: txKey,
          confirmations,
          tokenContract: chain.usdtContract,
          senderAddress: senderAddr,
        }, ['createdAt', 'updatedAt']),
        buildCreateWrite(caller.fb, `walletTransactions/${wtId}`, {
          uid: caller.uid,
          userEmail: caller.email,
          userName,
          type: 'web3_auto_deposit',
          wallet: 'deposit_wallet',
          direction: 'credit',
          amountUsd: verifiedAmountUsd,
          feeUsd: 0,
          netAmountUsd: verifiedAmountUsd,
          network: chain.paymentMethodId,
          txHash: normalizedTxHash,
          referenceId: depId,
          status: 'confirmed',
          details: `Verified ${chain.label} USDT deposit from ${senderAddr} (${confirmations} confirmations, Block #${receiptBlock})`,
        }, ['createdAt']),
        buildCreateWrite(caller.fb, `auditLogs/${audId}`, {
          actorUid: caller.uid,
          actorEmail: caller.email,
          actorRole: 'system_web3_verifier',
          eventType: 'WEB3_AUTO_DEPOSIT_CREDITED',
          targetUid: caller.uid,
          network: chain.paymentMethodId,
          txHash: normalizedTxHash,
          amountUsd: verifiedAmountUsd,
          details: `Worker RPC verified ${verifiedAmountUsd.toFixed(2)} USDT on ${chain.label} (${confirmations} confs) -> ${officialAdminAddress}`,
        }, ['createdAt']),
      ]);

      waitUntil?.(
        triggerEventNotifications(env, caller.idToken, caller.fb, {
          eventType: 'deposit_confirmed',
          userEmail: caller.email,
          userName,
          amountUsd: verifiedAmountUsd,
          network: chain.label,
          txHash: normalizedTxHash,
          sourceLabel: 'Web3 Auto-Deposit (On-Chain Verified)',
        }).catch(() => {})
      );

      return jsonResponse(request, env, 200, {
        status: 'credited',
        depositId: depId,
        walletTransactionId: wtId,
        auditLogId: audId,
        verifiedAmountUsd,
        newDepositBalance: nextUsdBalance,
        confirmations,
        requiredConfirmations: minConfirmations,
        blockNumber: receiptBlock,
        fromAddress: senderAddr,
        toAddress: officialAdminAddress,
        tokenContract: chain.usdtContract,
        txHash: normalizedTxHash,
        network: chainKey,
        explorerUrl: `${chain.explorerTxBaseUrl}${normalizedTxHash}`,
        message: `$${verifiedAmountUsd.toFixed(2)} USDT verified on ${chain.label} (${confirmations} confirmations) and credited to your Deposit Wallet.`,
      }, POST_OPTIONS);
    } catch (err) {
      return errorResponse(request, env, err, 'Web3 deposit verification failed.', 'WEB3_VERIFY_ERROR', POST_OPTIONS);
    }
  },
};

// =========================================================================
// 2. /api/withdrawals/otp/request
// =========================================================================
export const withdrawalOtpRequestHandler = {
  onRequestOptions: onPostOptions,
  async onRequestPost(context) {
    const { request, env } = context;
    try {
      const caller = await verifyFirebaseBearerToken(request, env);
      const body = await readJsonBody(request);

      const amountUsd = Number(body.amountUsd);
      const network = String(body.network || '').trim().slice(0, 64);
      const destinationAddress = String(body.destinationAddress || '').trim().slice(0, 160);

      if (!Number.isFinite(amountUsd) || amountUsd <= 0 || !network || !destinationAddress) {
        return jsonResponse(request, env, 400, {
          ok: false,
          error: 'Enter valid withdrawal amount, network, and destination wallet before requesting 2FA OTP.',
          code: 'INVALID_WITHDRAWAL_PARAMS',
        }, POST_OPTIONS);
      }

      const userDoc = await fsGetDoc(caller.idToken, caller.fb, `users/${caller.uid}`);
      if (userDoc) {
        await checkWithdrawalWhitelistPolicy(caller, userDoc, network, destinationAddress);
      }

      const otpKey = `wd_otp:${caller.uid}`;
      const existing = await edgeStateGet(env, otpKey);
      const now = Date.now();
      if (existing && now - Number(existing.createdAtMs || 0) < 25_000) {
        const waitSec = Math.ceil((25_000 - (now - Number(existing.createdAtMs || 0))) / 1000);
        return jsonResponse(request, env, 429, {
          ok: false,
          error: `Please wait ${waitSec}s before requesting another 2FA verification code.`,
          code: 'OTP_RATE_LIMITED',
        }, POST_OPTIONS);
      }

      const code = randomOtp6();
      const secret = await resolveEdgeHmacSecret(env);
      const bindingHash = await buildWithdrawalBindingHash(env, {
        uid: caller.uid,
        amountUsd,
        network,
        destinationAddress,
      });
      const otpHash = await hmacSha256Hex(secret, `otp:${caller.uid}:${code}`);

      await edgeStateSet(
        env,
        otpKey,
        {
          uid: caller.uid,
          email: caller.email,
          otpHash,
          bindingHash,
          expiresAtMs: now + 5 * 60 * 1000,
          createdAtMs: now,
          attempts: 0,
        },
        330
      );

      const secrets = await loadAdminNotificationSecrets(env, caller.idToken, caller.fb);
      const emailRes = await sendResendEmail(env, secrets, {
        toEmail: caller.email,
        subject: `Alphatrdx Withdrawal 2FA Code: ${code}`,
        text: [
          `Your Alphatrdx withdrawal security verification code is: ${code}`,
          '',
          `Amount: $${amountUsd.toFixed(2)} USD`,
          `Network: ${network}`,
          `Destination: ${destinationAddress}`,
          '',
          'This code expires in 5 minutes. Never share this code with anyone.',
        ].join('\n'),
        html: buildBrandedEmailHtml({
          eyebrow: 'Alphatrdx Withdrawal Security',
          heading: 'Withdrawal 2FA Verification Code',
          intro: `Use this 6-digit verification code to authorize your withdrawal request: ${code}`,
          rows: [
            { label: 'Verification Code', value: code },
            { label: 'Amount', value: `$${amountUsd.toFixed(2)} USD` },
            { label: 'Network', value: network },
            { label: 'Destination', value: destinationAddress },
            { label: 'Validity', value: '5 minutes' },
          ],
        }),
      });

      const sentByEmail = Boolean(emailRes?.ok);
      return jsonResponse(request, env, 200, {
        ok: true,
        emailMasked: caller.email.replace(/(^.).*(@.*$)/, '$1***$2'),
        expiresInSeconds: 300,
        deliveryMode: sentByEmail ? 'email_sent' : 'security_inbox_preview',
        ...(sentByEmail ? {} : { previewCode: code }),
        message: sentByEmail
          ? `6-digit security OTP dispatched to ${caller.email}.`
          : `6-digit 2FA verification code generated for ${caller.email} (valid 5 min). Configure RESEND_API_KEY in Cloudflare Worker secrets to also deliver via external email.`,
      }, POST_OPTIONS);
    } catch (err) {
      return errorResponse(request, env, err, 'Unable to generate 2FA verification code.', 'OTP_REQUEST_ERROR', POST_OPTIONS);
    }
  },
};

// =========================================================================
// 3. /api/withdrawals/otp/verify
// =========================================================================
export const withdrawalOtpVerifyHandler = {
  onRequestOptions: onPostOptions,
  async onRequestPost(context) {
    const { request, env } = context;
    try {
      const caller = await verifyFirebaseBearerToken(request, env);
      const body = await readJsonBody(request);

      const code = String(body.code || '').replace(/\D/g, '').slice(0, 6);
      const amountUsd = Number(body.amountUsd);
      const network = String(body.network || '').trim().slice(0, 64);
      const destinationAddress = String(body.destinationAddress || '').trim().slice(0, 160);

      if (code.length !== 6) {
        return jsonResponse(request, env, 400, {
          ok: false,
          error: 'Enter the 6-digit numeric 2FA verification code.',
          code: 'INVALID_OTP_FORMAT',
        }, POST_OPTIONS);
      }

      const otpKey = `wd_otp:${caller.uid}`;
      const record = await edgeStateGet(env, otpKey);
      if (!record) {
        return jsonResponse(request, env, 400, {
          ok: false,
          error: 'No active 2FA code found. Please request a fresh verification code.',
          code: 'OTP_NOT_FOUND',
        }, POST_OPTIONS);
      }
      if (Date.now() > Number(record.expiresAtMs || 0)) {
        await edgeStateDelete(env, otpKey);
        return jsonResponse(request, env, 400, {
          ok: false,
          error: '2FA verification code has expired. Please request a new code.',
          code: 'OTP_EXPIRED',
        }, POST_OPTIONS);
      }
      if (Number(record.attempts || 0) >= 5) {
        await edgeStateDelete(env, otpKey);
        return jsonResponse(request, env, 429, {
          ok: false,
          error: 'Too many invalid 2FA attempts. Please request a new code.',
          code: 'OTP_TOO_MANY_ATTEMPTS',
        }, POST_OPTIONS);
      }

      const bindingHash = await buildWithdrawalBindingHash(env, {
        uid: caller.uid,
        amountUsd,
        network,
        destinationAddress,
      });
      if (!timingSafeEqualStr(bindingHash, String(record.bindingHash || ''))) {
        return jsonResponse(request, env, 400, {
          ok: false,
          error: 'Withdrawal amount, network, or destination address changed after requesting OTP. Please request a new code.',
          code: 'OTP_BINDING_MISMATCH',
        }, POST_OPTIONS);
      }

      const secret = await resolveEdgeHmacSecret(env);
      const candidateHash = await hmacSha256Hex(secret, `otp:${caller.uid}:${code}`);
      if (!timingSafeEqualStr(candidateHash, String(record.otpHash || ''))) {
        const nextAttempts = Number(record.attempts || 0) + 1;
        const remainingTtl = Math.max(30, Math.ceil((Number(record.expiresAtMs) - Date.now()) / 1000));
        await edgeStateSet(env, otpKey, { ...record, attempts: nextAttempts }, remainingTtl);
        return jsonResponse(request, env, 400, {
          ok: false,
          error: `Incorrect 2FA code (${Math.max(0, 5 - nextAttempts)} attempts remaining).`,
          code: 'OTP_INCORRECT',
        }, POST_OPTIONS);
      }

      await edgeStateDelete(env, otpKey);
      const expMs = Date.now() + 5 * 60 * 1000;
      const otpVerificationToken = await signWithdrawalAuthToken(env, {
        uid: caller.uid,
        bindingHash,
        expMs,
        nonce: randomHex(12),
        method: 'email',
      });

      return jsonResponse(request, env, 200, {
        ok: true,
        verified: true,
        otpVerificationToken,
        expiresAtIso: new Date(expMs).toISOString(),
      }, POST_OPTIONS);
    } catch (err) {
      return errorResponse(request, env, err, 'Unable to verify 2FA code.', 'OTP_VERIFY_ERROR', POST_OPTIONS);
    }
  },
};

// =========================================================================
// 4. /api/withdrawals/submit
// =========================================================================
export const withdrawalSubmitHandler = {
  onRequestOptions: onPostOptions,
  async onRequestPost(context) {
    const { request, env, waitUntil } = context;
    try {
      const caller = await verifyFirebaseBearerToken(request, env);
      const body = await readJsonBody(request);

      const amountUsd = Number(Number(body.amountUsd || 0).toFixed(2));
      const network = String(body.network || 'USDT_BEP20')
        .trim()
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .slice(0, 64);
      const destinationAddress = String(body.destinationAddress || '').trim().slice(0, 160);
      const rawSource = String(body.source || 'package_profit');
      const source = ['package_profit', 'mlm_commission', 'mentor_profit'].includes(rawSource)
        ? rawSource
        : 'package_profit';

      if (!Number.isFinite(amountUsd) || amountUsd <= 0) {
        return jsonResponse(request, env, 400, { ok: false, error: 'Enter a valid withdrawal USD amount.' }, POST_OPTIONS);
      }
      if (!destinationAddress || destinationAddress.length < 10) {
        return jsonResponse(request, env, 400, { ok: false, error: 'Enter a valid destination wallet address.' }, POST_OPTIONS);
      }

      const platformCfg = await loadMergedPlatformCfg(caller.idToken, caller.fb);
      const web3Cfg = platformCfg.web3PaymentConfig || {};
      const kycSettings = platformCfg.kycSettings || {};

      if (platformCfg.globalPaused === true || platformCfg.withdrawalsPaused === true) {
        return jsonResponse(request, env, 403, {
          ok: false,
          error: 'Withdrawals are currently paused by platform administration.',
        }, POST_OPTIONS);
      }

      const nowUtcDay = new Date().getUTCDay();
      if (nowUtcDay !== 5) {
        const daysUntilFriday = (5 - nowUtcDay + 7) % 7;
        const nextFriday = new Date(Date.now() + daysUntilFriday * 86_400_000);
        nextFriday.setUTCHours(0, 0, 0, 0);
        const nextFridayLabel = nextFriday.toLocaleDateString('en-US', {
          weekday: 'short',
          year: 'numeric',
          month: 'short',
          day: 'numeric',
          timeZone: 'UTC',
        });
        return jsonResponse(request, env, 403, {
          ok: false,
          error: `Weekly withdrawal requests are open on Fridays only (UTC). Next withdrawal window opens ${nextFridayLabel} (${daysUntilFriday} day${daysUntilFriday === 1 ? '' : 's'} remaining).`,
          code: 'FRIDAY_WITHDRAWAL_WINDOW_ONLY',
        }, POST_OPTIONS);
      }

      const paymentMethods = Array.isArray(platformCfg.paymentMethods) ? platformCfg.paymentMethods : [];
      const activeMethod = paymentMethods.find((m) => String(m?.id || '') === network);
      if (activeMethod && (activeMethod.enabled === false || activeMethod.allowWithdrawal === false)) {
        return jsonResponse(request, env, 403, {
          ok: false,
          error: `Withdrawals are currently disabled for ${String(activeMethod.name || network)}.`,
        }, POST_OPTIONS);
      }

      const baseMinWd = Math.max(
        Number(platformCfg.minWithdrawalUsd ?? 10) || 10,
        Number(web3Cfg.minWithdrawalUsd ?? 10) || 10,
        Number(activeMethod?.minWithdrawalUsd ?? 0) || 0
      );

      const userMeta = await fsGetDocWithMeta(caller.idToken, caller.fb, `users/${caller.uid}`);
      const userDoc = userMeta?.data || null;
      if (!userDoc) {
        return jsonResponse(request, env, 404, { ok: false, error: 'User profile not found.' }, POST_OPTIONS);
      }
      if (userDoc.suspended === true) {
        return jsonResponse(request, env, 403, {
          ok: false,
          error: `Account suspended: ${String(userDoc.suspensionReason || 'Contact compliance support.')}`,
        }, POST_OPTIONS);
      }

      const isMentorWithdrawal = userDoc.isMentor === true || source === 'mentor_profit';
      const minWd = isMentorWithdrawal ? Math.max(baseMinWd, 50) : baseMinWd;
      const maxWd = Math.max(minWd, Number(web3Cfg.maxWithdrawalUsd ?? 25000) || 25000);

      if (amountUsd < minWd) {
        return jsonResponse(request, env, 400, {
          ok: false,
          error:
            isMentorWithdrawal && minWd >= 50
              ? `Minimum withdrawal amount for Mentor accounts is $${minWd.toFixed(2)} USD.`
              : `Minimum withdrawal amount is $${minWd.toFixed(2)} USD.`,
        }, POST_OPTIONS);
      }
      if (amountUsd > maxWd) {
        return jsonResponse(request, env, 400, {
          ok: false,
          error: `Maximum single withdrawal request is $${maxWd.toFixed(2)} USD.`,
        }, POST_OPTIONS);
      }

      const userRequiresTotp =
        userDoc.twoFactorEnabled === true && userDoc.twoFactorRequireForWithdrawals !== false;
      const require2fa = userRequiresTotp || web3Cfg.require2faForWithdrawals !== false;
      let twoFactorVerified = false;
      if (require2fa) {
        const bindingHash = await buildWithdrawalBindingHash(env, {
          uid: caller.uid,
          amountUsd,
          network,
          destinationAddress,
        });
        const tokenCheck = await verifyAndConsumeWithdrawalAuthToken(
          env,
          String(body.otpVerificationToken || ''),
          caller.uid,
          bindingHash,
          userRequiresTotp
        );
        if (!tokenCheck.ok) {
          return jsonResponse(request, env, 403, {
            ok: false,
            error:
              tokenCheck.reason === 'TOTP_REQUIRED' || userRequiresTotp
                ? 'Google Authenticator 2FA is active on your account. Verify your 6-digit Authenticator code before submitting.'
                : 'Valid Email OTP / 2FA verification is required before submitting a withdrawal request.',
            code: userRequiresTotp ? 'TOTP_TWO_FACTOR_REQUIRED' : 'TWO_FACTOR_REQUIRED',
          }, POST_OPTIONS);
        }
        twoFactorVerified = true;
      }

      const configuredFeePercent = Math.max(0, Math.min(15, Number(web3Cfg.withdrawalFeePercent ?? 0) || 0));
      const isMentorCommissionFee = isMentorWithdrawal && source === 'mlm_commission';
      const feePercent = isMentorCommissionFee ? 25 : isMentorWithdrawal ? 15 : configuredFeePercent;
      const flatFeeUsd = Math.max(0, Math.min(50, Number(web3Cfg.withdrawalFlatFeeUsd ?? 0) || 0));
      const rawFeeUsd = Number(((amountUsd * feePercent) / 100 + flatFeeUsd).toFixed(2));
      const requestedPromoCode = normalizePromoCode(body.promoCode);
      let appliedPromo = null;
      let feeDiscountUsd = 0;
      let feeUsd = rawFeeUsd;
      let netPayoutUsd = Number((amountUsd - feeUsd).toFixed(2));

      if (!requestedPromoCode && netPayoutUsd <= 0) {
        return jsonResponse(request, env, 400, {
          ok: false,
          error: `Withdrawal amount ($${amountUsd.toFixed(2)}) must exceed the withdrawal fee ($${feeUsd.toFixed(2)}).`,
        }, POST_OPTIONS);
      }

      const requireKyc =
        web3Cfg.requireKycForWithdrawals === true || kycSettings.requireKycForWithdrawals === true;
      if (requireKyc && userDoc.kycStatus !== 'approved') {
        return jsonResponse(request, env, 403, {
          ok: false,
          error: 'Verified KYC is mandatory before requesting withdrawals.',
          code: 'KYC_REQUIRED',
        }, POST_OPTIONS);
      }

      const isMentor = userDoc.isMentor === true;
      const mentorGifted = Number(userDoc.mentorGiftedCapital || 0);
      const mentorVolMult = Number(platformCfg.mentorConfig?.volumeMultiplier ?? 4) || 4;
      const rawMentorReq = Number(userDoc.mentorRequiredVolume || 0);
      const mentorReq =
        rawMentorReq > 0
          ? rawMentorReq
          : mentorGifted > 0
          ? Number((mentorGifted * mentorVolMult).toFixed(2))
          : 0;
      const mentorBrought = Number(userDoc.mentorBroughtVolume || 0);
      if (isMentor && mentorGifted > 0 && mentorBrought < mentorReq) {
        return jsonResponse(request, env, 403, {
          ok: false,
          error: `Mentor Volume Rule Active: Bring $${(mentorReq - mentorBrought).toFixed(
            2
          )} more in referred volume ($${mentorBrought.toFixed(2)} / $${mentorReq.toFixed(
            2
          )}) to unlock profit withdrawals.`,
        }, POST_OPTIONS);
      }

      const currentProfitBalance = Number(userDoc.profitBalance || 0);
      if (currentProfitBalance < amountUsd) {
        return jsonResponse(request, env, 400, {
          ok: false,
          error: `Insufficient available balance ($${currentProfitBalance.toFixed(2)} USD).`,
        }, POST_OPTIONS);
      }

      await checkWithdrawalWhitelistPolicy(caller, userDoc, network, destinationAddress);

      if (requestedPromoCode) {
        appliedPromo = await validatePromoForCaller(caller, requestedPromoCode, 'withdrawal', amountUsd);
        const effectiveDiscountPct =
          appliedPromo.type === 'withdrawal_fee_waiver' ? 100 : appliedPromo.discountPercent;
        feeDiscountUsd = Number(((rawFeeUsd * effectiveDiscountPct) / 100).toFixed(2));
        feeUsd = Number(Math.max(0, rawFeeUsd - feeDiscountUsd).toFixed(2));
        netPayoutUsd = Number((amountUsd - feeUsd).toFixed(2));
      }

      if (netPayoutUsd <= 0) {
        return jsonResponse(request, env, 400, {
          ok: false,
          error: `Withdrawal amount ($${amountUsd.toFixed(2)}) must exceed the withdrawal fee ($${feeUsd.toFixed(2)}).`,
        }, POST_OPTIONS);
      }

      const nextProfitBalance = Number((currentProfitBalance - amountUsd).toFixed(2));
      const userName = String(userDoc.fullName || caller.email).slice(0, 120);
      const wdId = makeServerDocId('wdp');
      const wtId = makeServerDocId('wtx');
      const audId = makeServerDocId('aud');

      const writes = [
        buildUpdateWrite(caller.fb, `users/${caller.uid}`, { profitBalance: nextProfitBalance }, ['updatedAt'], userMeta?.updateTime),
        buildCreateWrite(caller.fb, `withdrawals/${wdId}`, {
          uid: caller.uid,
          userEmail: caller.email,
          userName,
          type: 'instant_profit',
          source,
          investmentId: '',
          packageNumber: 0,
          investmentDate: '',
          principalCapital: 0,
          totalProfitGenerated: 0,
          amountUsd,
          feeUsd,
          feeDiscountUsd,
          promoCode: appliedPromo ? appliedPromo.code : '',
          netPayoutUsd,
          network,
          destinationAddress,
          status: 'pending',
          adminNote: '',
          payoutTxHash: '',
          twoFactorVerified,
          reviewedByUid: '',
          reviewedByEmail: '',
        }, ['createdAt', 'updatedAt']),
        buildCreateWrite(caller.fb, `walletTransactions/${wtId}`, {
          uid: caller.uid,
          userEmail: caller.email,
          userName,
          type: 'withdrawal_hold',
          wallet: 'income_wallet',
          direction: 'hold',
          amountUsd,
          feeUsd,
          netAmountUsd: netPayoutUsd,
          network,
          txHash: '',
          referenceId: wdId,
          status: 'pending',
          details: `Funds locked pending Super Admin manual payout review (${network} -> ${destinationAddress}, 2FA: ${
            twoFactorVerified ? 'Verified' : 'Optional'
          }${appliedPromo ? `, Promo: ${appliedPromo.code}` : ''})`,
        }, ['createdAt']),
        buildCreateWrite(caller.fb, `auditLogs/${audId}`, {
          actorUid: caller.uid,
          actorEmail: caller.email,
          actorRole: 'user',
          eventType: 'WITHDRAWAL_REQUESTED_2FA',
          targetUid: caller.uid,
          network,
          txHash: '',
          amountUsd,
          details: `Safe withdrawal request ${wdId} locked ($${amountUsd.toFixed(2)} gross, $${feeUsd.toFixed(2)} fee${
            appliedPromo ? ` after promo ${appliedPromo.code}` : ''
          }, $${netPayoutUsd.toFixed(2)} net) -> ${destinationAddress}`,
        }, ['createdAt']),
      ];

      if (appliedPromo) {
        const redId = makeServerDocId('prd');
        writes.push(
          buildUpdateWrite(caller.fb, `promoCodes/${appliedPromo.code}`, { currentUses: appliedPromo.currentUses + 1 }, ['updatedAt'], appliedPromo.updateTime),
          buildCreateWrite(caller.fb, `promoRedemptions/${redId}`, {
            uid: caller.uid,
            userEmail: caller.email,
            code: appliedPromo.code,
            type: appliedPromo.type,
            appliedTo: 'withdrawal',
            referenceId: wdId,
            feeSavedUsd: feeDiscountUsd,
            bonusCreditedUsd: 0,
          }, ['createdAt'])
        );
      }

      await fsCommitWrites(caller.idToken, caller.fb, writes);

      waitUntil?.(
        triggerEventNotifications(env, caller.idToken, caller.fb, {
          eventType: 'withdrawal_requested',
          userEmail: caller.email,
          userName,
          amountUsd,
          network,
          destinationAddress,
          sourceLabel: appliedPromo ? `2FA Withdrawal Request (Promo ${appliedPromo.code})` : '2FA Withdrawal Request',
        }).catch(() => {})
      );

      return jsonResponse(request, env, 200, {
        ok: true,
        withdrawalId: wdId,
        status: 'pending',
        amountUsd,
        feePercent,
        isMentorFee: isMentorWithdrawal,
        feeUsd,
        feeDiscountUsd,
        promoCode: appliedPromo?.code || '',
        netPayoutUsd,
        twoFactorVerified,
        newProfitBalance: nextProfitBalance,
        message: `Withdrawal request #${wdId} ($${netPayoutUsd.toFixed(2)} net after $${feeUsd.toFixed(2)} ${
          isMentorCommissionFee ? 'referral commission fee (25%)' : isMentorWithdrawal ? 'mentor fee (15%)' : 'fee'
        }${
          appliedPromo ? `, promo ${appliedPromo.code} saved $${feeDiscountUsd.toFixed(2)}` : ''
        }) is locked and queued for Super Admin manual approval.`,
      }, POST_OPTIONS);
    } catch (err) {
      return errorResponse(request, env, err, 'Unable to submit withdrawal request.', 'WITHDRAWAL_SUBMIT_ERROR', POST_OPTIONS);
    }
  },
};

// =========================================================================
// 5. /api/security/whitelist/request-otp
// =========================================================================
export const whitelistRequestOtpHandler = {
  onRequestOptions: onPostOptions,
  async onRequestPost(context) {
    const { request, env } = context;
    try {
      const caller = await verifyFirebaseBearerToken(request, env);
      const body = await readJsonBody(request);
      const nowMs = Date.now();

      const rateKey = `wl_rate:${caller.uid}`;
      const lastReqAt = Number((await edgeStateGet(env, rateKey)) || 0);
      if (lastReqAt && nowMs - lastReqAt < 20_000) {
        const waitSec = Math.ceil((20_000 - (nowMs - lastReqAt)) / 1000);
        return jsonResponse(request, env, 429, {
          error: `Please wait ${waitSec}s before requesting another whitelist OTP.`,
          code: 'WHITELIST_OTP_RATE_LIMITED',
        }, POST_OPTIONS);
      }

      const action = ['add', 'update', 'remove', 'update_policy'].includes(body.action) ? body.action : 'add';
      let walletId = String(body.walletId || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
      let cleanLabel = String(body.label || '').trim().slice(0, 80);
      let normalizedNet = 'BEP20';
      let normalizedAddr = '';
      let apply24hLock = Boolean(body.apply24hLock);
      let nextStrictMode;
      let next24hLockPolicy;
      let actionSummary = '';

      if (action === 'add' || action === 'update') {
        const parsedNet = normalizeWhitelistNetwork(String(body.network || 'BEP20'));
        if (!parsedNet) {
          return jsonResponse(request, env, 400, { error: 'Select a valid USDT network (BEP20, TRC20, POLYGON, or ERC20).' }, POST_OPTIONS);
        }
        normalizedNet = parsedNet;
        if (!cleanLabel) {
          return jsonResponse(request, env, 400, { error: 'Enter a wallet label (e.g. Binance Main USDT).' }, POST_OPTIONS);
        }
        normalizedAddr = validateAndNormalizeUsdtAddress(normalizedNet, String(body.address || ''));

        const existingWallets = await fsQueryByUid(caller.idToken, caller.fb, `users/${caller.uid}`, 'whitelistedWallets', caller.uid);
        if (action === 'update') {
          if (!walletId) return jsonResponse(request, env, 400, { error: 'Missing whitelisted wallet ID to update.' }, POST_OPTIONS);
          if (!existingWallets.find((w) => w.id === walletId)) {
            return jsonResponse(request, env, 404, { error: 'Whitelisted address not found on your account.' }, POST_OPTIONS);
          }
        } else if (existingWallets.length >= 20) {
          return jsonResponse(request, env, 400, { error: 'Maximum of 20 trusted withdrawal addresses allowed per account.' }, POST_OPTIONS);
        }

        const duplicate = existingWallets.find((w) => {
          if (action === 'update' && w.id === walletId) return false;
          const wNet = normalizeWhitelistNetwork(String(w.data.network || ''));
          return wNet === normalizedNet && addressesEqualForNetwork(normalizedNet, String(w.data.address || ''), normalizedAddr);
        });
        if (duplicate) {
          return jsonResponse(request, env, 409, {
            error: `This ${normalizedNet} USDT address is already saved as "${String(duplicate.data.label || 'Trusted Wallet')}".`,
          }, POST_OPTIONS);
        }

        actionSummary =
          action === 'add'
            ? `Add trusted ${normalizedNet} USDT address "${cleanLabel}" (${normalizedAddr})${apply24hLock ? ' with a 24-hour new-address security lock' : ' (instant activation after OTP)'}`
            : `Update whitelisted ${normalizedNet} USDT address "${cleanLabel}" (${normalizedAddr})${apply24hLock ? ' with a 24-hour security lock on address change' : ''}`;
      } else if (action === 'remove') {
        if (!walletId) return jsonResponse(request, env, 400, { error: 'Missing whitelisted wallet ID to remove.' }, POST_OPTIONS);
        const existingDoc = await fsGetDoc(caller.idToken, caller.fb, `users/${caller.uid}/whitelistedWallets/${walletId}`);
        if (!existingDoc) return jsonResponse(request, env, 404, { error: 'Whitelisted address not found.' }, POST_OPTIONS);
        cleanLabel = String(existingDoc.label || 'Trusted Wallet').slice(0, 80);
        normalizedNet = normalizeWhitelistNetwork(String(existingDoc.network || 'BEP20')) || 'BEP20';
        normalizedAddr = String(existingDoc.address || '').slice(0, 160);
        apply24hLock = false;
        actionSummary = `Remove whitelisted ${normalizedNet} USDT address "${cleanLabel}" (${normalizedAddr})`;
      } else {
        if (typeof body.whitelistStrictMode === 'boolean') nextStrictMode = body.whitelistStrictMode;
        if (typeof body.whitelist24hLockEnabled === 'boolean') next24hLockPolicy = body.whitelist24hLockEnabled;
        if (nextStrictMode === undefined && next24hLockPolicy === undefined) {
          return jsonResponse(request, env, 400, { error: 'Specify a whitelist security policy change.' }, POST_OPTIONS);
        }
        const parts = [];
        if (nextStrictMode !== undefined) parts.push(`Strict Whitelist Lock -> ${nextStrictMode ? 'ENABLED' : 'DISABLED'}`);
        if (next24hLockPolicy !== undefined) parts.push(`24-Hour New-Address Lock -> ${next24hLockPolicy ? 'ENABLED' : 'DISABLED'}`);
        actionSummary = `Update security policy (${parts.join(', ')})`;
      }

      const code = randomOtp6();
      const jti = randomHex(12);
      const expiresAtMs = nowMs + 5 * 60 * 1000;
      const secret = await resolveEdgeHmacSecret(env);
      const payloadStr = base64UrlEncode(
        JSON.stringify({
          jti,
          uid: caller.uid,
          purpose: 'whitelist_mutation',
          action,
          walletId,
          label: cleanLabel,
          network: normalizedNet,
          address: normalizedAddr,
          apply24hLock,
          whitelistStrictMode: nextStrictMode,
          whitelist24hLockEnabled: next24hLockPolicy,
          codeHash: await hmacSha256Hex(secret, `wl_code:${jti}:${code}`),
          exp: expiresAtMs,
        })
      );
      const sig = await hmacSha256Hex(secret, `wl_tok:${payloadStr}`);
      const challengeToken = `${payloadStr}.${sig}`;
      await edgeStateSet(env, rateKey, nowMs, 30);

      const secrets = await loadAdminNotificationSecrets(env, caller.idToken, caller.fb);
      const emailRes = await sendResendEmail(env, secrets, {
        toEmail: caller.email,
        subject: `Alphatrdx Withdrawal Whitelist OTP: ${code}`,
        text: `Alphatrdx Withdrawal Whitelist Verification\n\nRequested Action: ${actionSummary}\n6-Digit Verification Code: ${code}\n\nThis code expires in 5 minutes.`,
        html: `<div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#0B111E;color:#F8FAFC;border-radius:14px;border:1px solid #1E293B;">
          <div style="font-size:12px;letter-spacing:1.2px;text-transform:uppercase;color:#34D399;font-weight:700;">Alphatrdx Security Desk</div>
          <h2 style="margin:8px 0 12px;font-size:20px;color:#FFFFFF;">Withdrawal Whitelist Verification Code</h2>
          <div style="margin:14px 0;padding:12px 14px;background:#111B2E;border:1px solid #334155;border-radius:10px;font-size:12px;color:#E2E8F0;">${escapeHtml(actionSummary)}</div>
          <div style="margin:18px 0;padding:16px;background:#064E3B;border:1px solid #10B981;border-radius:12px;text-align:center;font-family:monospace;font-size:30px;font-weight:800;letter-spacing:8px;color:#FFFFFF;">${escapeHtml(code)}</div>
          <p style="font-size:11px;color:#94A3B8;">Expires in 5 minutes. Never share this code with anyone.</p>
        </div>`,
      });

      return jsonResponse(request, env, 200, {
        ok: true,
        action,
        challengeToken,
        expiresAtMs,
        deliveryChannel: emailRes.ok ? 'email' : 'in_app_security_inbox',
        maskedEmail: caller.email.replace(/(^[^@]{2})[^@]*(@.*$)/, '$1***$2'),
        ...(emailRes.ok ? {} : { securityInboxCode: code }),
        message: emailRes.ok
          ? `6-digit Email OTP sent to ${caller.email} to confirm this whitelist action.`
          : 'Email provider not yet configured — use the instant Security Inbox OTP code shown below.',
      }, POST_OPTIONS);
    } catch (err) {
      return errorResponse(request, env, err, 'Unable to generate whitelist OTP.', 'WHITELIST_OTP_ERROR', POST_OPTIONS);
    }
  },
};

// =========================================================================
// 6. /api/security/whitelist/confirm
// =========================================================================
export const whitelistConfirmHandler = {
  onRequestOptions: onPostOptions,
  async onRequestPost(context) {
    const { request, env, waitUntil } = context;
    try {
      const caller = await verifyFirebaseBearerToken(request, env);
      const body = await readJsonBody(request);
      const cleanOtp = String(body.otpCode || '').replace(/\D/g, '').slice(0, 6);
      if (cleanOtp.length !== 6) {
        return jsonResponse(request, env, 400, { error: 'Enter the 6-digit numeric Email OTP code.' }, POST_OPTIONS);
      }

      const parts = String(body.challengeToken || '').split('.');
      if (parts.length !== 2) {
        return jsonResponse(request, env, 400, { error: 'Invalid or expired whitelist OTP challenge.' }, POST_OPTIONS);
      }
      const [payloadStr, sig] = parts;
      const secret = await resolveEdgeHmacSecret(env);
      const expectedSig = await hmacSha256Hex(secret, `wl_tok:${payloadStr}`);
      if (!timingSafeEqualStr(sig, expectedSig)) {
        return jsonResponse(request, env, 400, { error: 'Invalid whitelist OTP signature.' }, POST_OPTIONS);
      }

      const parsed = JSON.parse(base64UrlDecodeString(payloadStr));
      const nowMs = Date.now();
      if (!parsed?.jti || parsed.uid !== caller.uid || parsed.purpose !== 'whitelist_mutation') {
        return jsonResponse(request, env, 400, { error: 'Invalid or expired whitelist OTP challenge.' }, POST_OPTIONS);
      }
      if (nowMs > Number(parsed.exp || 0)) {
        return jsonResponse(request, env, 400, { error: 'Whitelist Email OTP expired. Please request a fresh code.' }, POST_OPTIONS);
      }

      const usedKey = `wl_used:${parsed.jti}`;
      if (await edgeStateGet(env, usedKey)) {
        return jsonResponse(request, env, 400, { error: 'This Email OTP has already been used. Request a new code.' }, POST_OPTIONS);
      }

      const attKey = `wl_att:${parsed.jti}`;
      const attempts = Number((await edgeStateGet(env, attKey)) || 0);
      if (attempts >= 5) {
        await edgeStateSet(env, usedKey, true, 300);
        return jsonResponse(request, env, 429, { error: 'Too many invalid OTP attempts. Request a fresh verification code.' }, POST_OPTIONS);
      }

      const submittedHash = await hmacSha256Hex(secret, `wl_code:${parsed.jti}:${cleanOtp}`);
      if (!timingSafeEqualStr(submittedHash, String(parsed.codeHash || ''))) {
        const nextAtt = attempts + 1;
        await edgeStateSet(env, attKey, nextAtt, 300);
        return jsonResponse(request, env, 400, {
          error: `Incorrect 6-digit OTP code (${Math.max(0, 5 - nextAtt)} attempts remaining).`,
        }, POST_OPTIONS);
      }

      await edgeStateSet(env, usedKey, true, 360);
      await edgeStateDelete(env, attKey);

      const audId = makeServerDocId('aud');
      const writes = [];
      let responseMessage = 'Whitelist updated.';
      let resultWalletId = parsed.walletId || '';
      let resultUnlockAtMs = nowMs;
      let emailNoticeDetails = '';

      if (parsed.action === 'add') {
        const network = normalizeWhitelistNetwork(String(parsed.network || 'BEP20'));
        if (!network) throw Object.assign(new Error('Invalid USDT network.'), { statusCode: 400 });
        const cleanLabel = String(parsed.label || '').trim().slice(0, 80);
        const cleanAddr = validateAndNormalizeUsdtAddress(network, String(parsed.address || ''));
        const applyLock = Boolean(parsed.apply24hLock);
        const unlockAtMs = applyLock ? nowMs + 86_400_000 : nowMs;
        resultWalletId = makeServerDocId('wl');
        resultUnlockAtMs = unlockAtMs;

        writes.push(
          buildCreateWrite(caller.fb, `users/${caller.uid}/whitelistedWallets/${resultWalletId}`, {
            uid: caller.uid,
            label: cleanLabel,
            network,
            address: cleanAddr,
            verifiedViaOtp: true,
            lockDelayHours: applyLock ? 24 : 0,
            createdAtMs: nowMs,
            updatedAtMs: nowMs,
            unlockAtMs,
          }, ['createdAt', 'updatedAt']),
          buildCreateWrite(caller.fb, `auditLogs/${audId}`, {
            actorUid: caller.uid,
            actorEmail: caller.email,
            actorRole: 'user',
            eventType: 'WHITELIST_WALLET_ADDED',
            targetUid: caller.uid,
            network,
            txHash: '',
            amountUsd: 0,
            details: `Added OTP-verified ${network} USDT whitelist address "${cleanLabel}" (${cleanAddr})`.slice(0, 500),
          }, ['createdAt'])
        );
        responseMessage = applyLock
          ? `Address "${cleanLabel}" verified via Email OTP and saved with a 24-hour security lock before its first withdrawal.`
          : `Address "${cleanLabel}" verified via Email OTP and immediately unlocked for withdrawals.`;
        emailNoticeDetails = `Added ${network} USDT wallet "${cleanLabel}" (${cleanAddr}).`;
      } else if (parsed.action === 'update') {
        const walletId = String(parsed.walletId || '').trim();
        const existingMeta = await fsGetDocWithMeta(caller.idToken, caller.fb, `users/${caller.uid}/whitelistedWallets/${walletId}`);
        const existingDoc = existingMeta?.data || null;
        if (!existingDoc) throw Object.assign(new Error('Whitelisted wallet not found.'), { statusCode: 404 });
        const network = normalizeWhitelistNetwork(String(parsed.network || 'BEP20'));
        if (!network) throw Object.assign(new Error('Invalid USDT network.'), { statusCode: 400 });
        const cleanLabel = String(parsed.label || '').trim().slice(0, 80);
        const cleanAddr = validateAndNormalizeUsdtAddress(network, String(parsed.address || ''));
        const prevNet = normalizeWhitelistNetwork(String(existingDoc.network || ''));
        const destinationChanged =
          prevNet !== network || !addressesEqualForNetwork(network, String(existingDoc.address || ''), cleanAddr);
        const applyLock = Boolean(parsed.apply24hLock);
        const nextUnlockAtMs = destinationChanged ? (applyLock ? nowMs + 86_400_000 : nowMs) : Number(existingDoc.unlockAtMs || nowMs);
        const lockDelayHours = destinationChanged ? (applyLock ? 24 : 0) : Number(existingDoc.lockDelayHours || 0);
        resultUnlockAtMs = nextUnlockAtMs;

        writes.push(
          buildUpdateWrite(caller.fb, `users/${caller.uid}/whitelistedWallets/${walletId}`, {
            label: cleanLabel,
            network,
            address: cleanAddr,
            verifiedViaOtp: true,
            lockDelayHours,
            unlockAtMs: nextUnlockAtMs,
            updatedAtMs: nowMs,
          }, ['updatedAt'], existingMeta?.updateTime),
          buildCreateWrite(caller.fb, `auditLogs/${audId}`, {
            actorUid: caller.uid,
            actorEmail: caller.email,
            actorRole: 'user',
            eventType: 'WHITELIST_WALLET_UPDATED',
            targetUid: caller.uid,
            network,
            txHash: '',
            amountUsd: 0,
            details: `Updated OTP-verified ${network} USDT whitelist address "${cleanLabel}" (${cleanAddr})`.slice(0, 500),
          }, ['createdAt'])
        );
        responseMessage =
          destinationChanged && applyLock
            ? `Updated "${cleanLabel}" via Email OTP. A 24-hour security lock is now active for the changed destination address.`
            : `Updated whitelisted address "${cleanLabel}" via Email OTP.`;
        emailNoticeDetails = `Updated ${network} USDT wallet "${cleanLabel}" (${cleanAddr}).`;
      } else if (parsed.action === 'remove') {
        const walletId = String(parsed.walletId || '').trim();
        const existingDoc = await fsGetDoc(caller.idToken, caller.fb, `users/${caller.uid}/whitelistedWallets/${walletId}`);
        if (!existingDoc) throw Object.assign(new Error('Whitelisted wallet not found.'), { statusCode: 404 });
        const prevLabel = String(existingDoc.label || 'Trusted Wallet');
        const prevNet = String(existingDoc.network || 'BEP20');
        const prevAddr = String(existingDoc.address || '');
        writes.push(
          buildDeleteWrite(caller.fb, `users/${caller.uid}/whitelistedWallets/${walletId}`),
          buildCreateWrite(caller.fb, `auditLogs/${audId}`, {
            actorUid: caller.uid,
            actorEmail: caller.email,
            actorRole: 'user',
            eventType: 'WHITELIST_WALLET_REMOVED',
            targetUid: caller.uid,
            network: prevNet,
            txHash: '',
            amountUsd: 0,
            details: `Removed whitelisted ${prevNet} USDT address "${prevLabel}" (${prevAddr}) via Email OTP.`.slice(0, 500),
          }, ['createdAt'])
        );
        responseMessage = `Removed "${prevLabel}" from your Withdrawal Address Whitelist.`;
        emailNoticeDetails = `Removed ${prevNet} USDT wallet "${prevLabel}" (${prevAddr}).`;
      } else if (parsed.action === 'update_policy') {
        const policyUpdate = {};
        const summaryParts = [];
        if (typeof parsed.whitelistStrictMode === 'boolean') {
          policyUpdate.whitelistStrictMode = parsed.whitelistStrictMode;
          summaryParts.push(`Strict Whitelist Lock: ${parsed.whitelistStrictMode ? 'ENABLED' : 'DISABLED'}`);
        }
        if (typeof parsed.whitelist24hLockEnabled === 'boolean') {
          policyUpdate.whitelist24hLockEnabled = parsed.whitelist24hLockEnabled;
          summaryParts.push(`24-Hour New-Address Lock: ${parsed.whitelist24hLockEnabled ? 'ENABLED' : 'DISABLED'}`);
        }
        writes.push(
          buildUpdateWrite(caller.fb, `users/${caller.uid}`, policyUpdate, ['updatedAt']),
          buildCreateWrite(caller.fb, `auditLogs/${audId}`, {
            actorUid: caller.uid,
            actorEmail: caller.email,
            actorRole: 'user',
            eventType: 'WHITELIST_POLICY_UPDATED',
            targetUid: caller.uid,
            network: '',
            txHash: '',
            amountUsd: 0,
            details: `Updated whitelist security policy via Email OTP (${summaryParts.join(', ')}).`.slice(0, 500),
          }, ['createdAt'])
        );
        responseMessage = `Security policy updated (${summaryParts.join(' · ')}).`;
        emailNoticeDetails = `Updated Withdrawal Whitelist settings: ${summaryParts.join(', ')}.`;
      } else {
        throw Object.assign(new Error('Unsupported whitelist action.'), { statusCode: 400 });
      }

      await fsCommitWrites(caller.idToken, caller.fb, writes);

      if (emailNoticeDetails) {
        waitUntil?.(
          (async () => {
            const secrets = await loadAdminNotificationSecrets(env, caller.idToken, caller.fb);
            await sendResendEmail(env, secrets, {
              toEmail: caller.email,
              subject: 'Alphatrdx Security Notice: Withdrawal Whitelist Updated',
              text: `Hello,\n\nYour Withdrawal Address Whitelist was updated via Email OTP:\n${emailNoticeDetails}\n\nIf you did not authorize this change, contact support immediately.`,
            });
          })().catch(() => {})
        );
      }

      return jsonResponse(request, env, 200, {
        ok: true,
        action: parsed.action,
        walletId: resultWalletId,
        unlockAtMs: resultUnlockAtMs,
        message: responseMessage,
      }, POST_OPTIONS);
    } catch (err) {
      return errorResponse(request, env, err, 'Unable to verify whitelist OTP.', 'WHITELIST_CONFIRM_ERROR', POST_OPTIONS);
    }
  },
};

// =========================================================================
// 7. /api/promo/validate
// =========================================================================
export const promoValidateHandler = {
  onRequestOptions: onPostOptions,
  async onRequestPost(context) {
    const { request, env } = context;
    try {
      const caller = await verifyFirebaseBearerToken(request, env);
      const body = await readJsonBody(request);
      const ctxMode = body.context === 'bonus' ? 'bonus' : 'withdrawal';
      const amountUsd = Number(body.amountUsd || 0);

      const promo = await validatePromoForCaller(caller, String(body.code || ''), ctxMode, Number.isFinite(amountUsd) ? amountUsd : 0);
      const cfgDoc = await loadMergedPlatformCfg(caller.idToken, caller.fb);
      const userMeta = await fsGetDocWithMeta(caller.idToken, caller.fb, `users/${caller.uid}`).catch(() => null);
      const isMentorWithdrawal = userMeta?.data?.isMentor === true || body.source === 'mentor_profit';
      const isMentorCommissionFee = isMentorWithdrawal && String(body.source || '') === 'mlm_commission';
      const web3Cfg = cfgDoc.web3PaymentConfig || {};
      const configuredFeePercent = Math.max(0, Math.min(15, Number(web3Cfg.withdrawalFeePercent ?? 0) || 0));
      const feePercent = isMentorCommissionFee ? 25 : isMentorWithdrawal ? 15 : configuredFeePercent;
      const flatFeeUsd = Math.max(0, Math.min(50, Number(web3Cfg.withdrawalFlatFeeUsd ?? 0) || 0));
      const baseFeeUsd = Number(((Math.max(0, amountUsd) * feePercent) / 100 + flatFeeUsd).toFixed(2));
      const discountPct = promo.type === 'withdrawal_fee_waiver' ? 100 : promo.discountPercent;
      const feeSavedUsd = ctxMode === 'withdrawal' ? Number(((baseFeeUsd * discountPct) / 100).toFixed(2)) : 0;

      return jsonResponse(request, env, 200, {
        ok: true,
        promo: {
          code: promo.code,
          title: promo.title,
          description: promo.description,
          type: promo.type,
          discountPercent: discountPct,
          bonusUsd: promo.bonusUsd,
          minAmountUsd: promo.minAmountUsd,
          feeSavedUsd,
          discountedFeeUsd: Number(Math.max(0, baseFeeUsd - feeSavedUsd).toFixed(2)),
        },
      }, POST_OPTIONS);
    } catch (err) {
      return errorResponse(request, env, err, 'Unable to validate promo code.', 'PROMO_VALIDATE_ERROR', POST_OPTIONS);
    }
  },
};

// =========================================================================
// 8. /api/promo/redeem-bonus
// =========================================================================
export const promoRedeemBonusHandler = {
  onRequestOptions: onPostOptions,
  async onRequestPost(context) {
    const { request, env } = context;
    try {
      const caller = await verifyFirebaseBearerToken(request, env);
      const body = await readJsonBody(request);
      const promo = await validatePromoForCaller(caller, String(body.code || ''), 'bonus');

      if (promo.bonusUsd <= 0) {
        return jsonResponse(request, env, 400, { error: 'This voucher does not carry a USD bonus credit.' }, POST_OPTIONS);
      }

      const userMeta = await fsGetDocWithMeta(caller.idToken, caller.fb, `users/${caller.uid}`);
      const userDoc = userMeta?.data || null;
      if (!userDoc) return jsonResponse(request, env, 404, { error: 'User profile not found.' }, POST_OPTIONS);

      if (promo.type === 'deposit_bonus_usd' && promo.minAmountUsd > 0) {
        const deposits = await fsQueryByUid(caller.idToken, caller.fb, '', 'cryptoDeposits', caller.uid);
        const approvedTotal = deposits
          .filter((d) => d.data.status === 'approved')
          .reduce((sum, d) => sum + Number(d.data.amountUsd || 0), 0);
        if (approvedTotal < promo.minAmountUsd) {
          return jsonResponse(request, env, 400, {
            error: `Code "${promo.code}" requires at least $${promo.minAmountUsd.toFixed(2)} in approved deposits (your total: $${approvedTotal.toFixed(2)}).`,
          }, POST_OPTIONS);
        }
      }

      if (promo.type === 'milestone_bonus_usd' && promo.minAmountUsd > 0) {
        const totalInvested = Number(userDoc.totalInvested || 0);
        if (totalInvested < promo.minAmountUsd) {
          return jsonResponse(request, env, 400, {
            error: `Code "${promo.code}" requires at least $${promo.minAmountUsd.toFixed(2)} in active/total investments (your total: $${totalInvested.toFixed(2)}).`,
          }, POST_OPTIONS);
        }
      }

      const creditToDeposit = promo.type === 'deposit_bonus_usd';
      const nextDepositBalance = creditToDeposit
        ? Number((Number(userDoc.usdBalance || 0) + promo.bonusUsd).toFixed(2))
        : Number(userDoc.usdBalance || 0);
      const nextProfitBalance = !creditToDeposit
        ? Number((Number(userDoc.profitBalance || 0) + promo.bonusUsd).toFixed(2))
        : Number(userDoc.profitBalance || 0);

      const redId = makeServerDocId('prd');
      const audId = makeServerDocId('aud');
      await fsCommitWrites(caller.idToken, caller.fb, [
        buildUpdateWrite(
          caller.fb,
          `users/${caller.uid}`,
          creditToDeposit ? { usdBalance: nextDepositBalance } : { profitBalance: nextProfitBalance },
          ['updatedAt'],
          userMeta?.updateTime
        ),
        buildUpdateWrite(caller.fb, `promoCodes/${promo.code}`, { currentUses: promo.currentUses + 1 }, ['updatedAt'], promo.updateTime),
        buildCreateWrite(caller.fb, `promoRedemptions/${redId}`, {
          uid: caller.uid,
          userEmail: caller.email,
          code: promo.code,
          type: promo.type,
          appliedTo: 'bonus_claim',
          referenceId: redId,
          feeSavedUsd: 0,
          bonusCreditedUsd: promo.bonusUsd,
        }, ['createdAt']),
        buildCreateWrite(caller.fb, `auditLogs/${audId}`, {
          actorUid: caller.uid,
          actorEmail: caller.email,
          actorRole: 'user',
          eventType: 'PROMO_VOUCHER_REDEEMED',
          targetUid: caller.uid,
          network: 'VOUCHER',
          txHash: promo.code,
          amountUsd: promo.bonusUsd,
          details: `Redeemed ${promo.type} voucher ${promo.code} (+$${promo.bonusUsd.toFixed(2)} credited to ${creditToDeposit ? 'Deposit Wallet' : 'Income Wallet'}).`,
        }, ['createdAt']),
      ]);

      return jsonResponse(request, env, 200, {
        ok: true,
        code: promo.code,
        bonusUsd: promo.bonusUsd,
        creditedWallet: creditToDeposit ? 'Deposit Wallet' : 'Income Wallet',
        message: `Voucher "${promo.code}" redeemed! +$${promo.bonusUsd.toFixed(2)} credited to your ${creditToDeposit ? 'Deposit Wallet' : 'Income Wallet'}.`,
      }, POST_OPTIONS);
    } catch (err) {
      return errorResponse(request, env, err, 'Unable to redeem bonus voucher.', 'PROMO_REDEEM_ERROR', POST_OPTIONS);
    }
  },
};

// =========================================================================
// 9. /api/alerts/price-triggered
// =========================================================================
export const priceAlertTriggeredHandler = {
  onRequestOptions: onPostOptions,
  async onRequestPost(context) {
    const { request, env } = context;
    try {
      const caller = await verifyFirebaseBearerToken(request, env);
      const body = await readJsonBody(request);
      const alertId = String(body.alertId || '').trim();
      const livePrice = Number(body.livePrice || 0);

      if (!/^[a-zA-Z0-9_-]{3,128}$/.test(alertId) || !Number.isFinite(livePrice) || livePrice <= 0) {
        return jsonResponse(request, env, 400, { error: 'Invalid alertId or livePrice.' }, POST_OPTIONS);
      }

      const alertDoc = await fsGetDoc(caller.idToken, caller.fb, `users/${caller.uid}/priceAlerts/${alertId}`);
      if (!alertDoc || alertDoc.uid !== caller.uid) {
        return jsonResponse(request, env, 404, { error: 'Price alert not found.' }, POST_OPTIONS);
      }
      if (alertDoc.notifyEmail !== true) {
        return jsonResponse(request, env, 200, { ok: true, emailSent: false, message: 'Email notifications disabled for this alert.' }, POST_OPTIONS);
      }
      if (alertDoc.emailSent === true) {
        return jsonResponse(request, env, 200, { ok: true, emailSent: true, message: 'Alert email already dispatched.' }, POST_OPTIONS);
      }

      const symbol = String(alertDoc.symbol || 'MARKET');
      const condition = alertDoc.condition === 'below' ? 'dropped below' : 'rose above';
      const targetPrice = Number(alertDoc.targetPrice || 0);
      const note = String(alertDoc.note || '').trim();
      const decimals = symbol.includes('JPY') ? 3 : symbol.startsWith('EUR') || symbol.startsWith('GBP') || symbol.startsWith('AUD') ? 5 : 2;

      const secrets = await loadAdminNotificationSecrets(env, caller.idToken, caller.fb);
      const sendRes = await sendResendEmail(env, secrets, {
        toEmail: caller.email,
        subject: `Price Alert Triggered: ${symbol} ${condition} ${targetPrice.toFixed(decimals)}`,
        text: `Alphatrdx Live Market Alert\n\nPair: ${symbol}\nCondition: Price ${condition} ${targetPrice.toFixed(decimals)}\nLive Market Price: ${livePrice.toFixed(decimals)}${note ? `\nYour Note: ${note}` : ''}\nTriggered At: ${new Date().toISOString().replace('T', ' ').slice(0, 19)} UTC`,
      });

      if (sendRes.ok) {
        await fsCommitWrites(caller.idToken, caller.fb, [
          buildUpdateWrite(caller.fb, `users/${caller.uid}/priceAlerts/${alertId}`, { emailSent: true }, ['updatedAt']),
        ]).catch(() => {});
      }

      return jsonResponse(request, env, 200, {
        ok: true,
        emailSent: sendRes.ok,
        provider: sendRes.providerUsed,
        message: sendRes.ok
          ? `Price alert email sent to ${caller.email}.`
          : sendRes.errorMessage || 'In-app alert triggered (email provider not configured).',
      }, POST_OPTIONS);
    } catch (err) {
      return errorResponse(request, env, err, 'Failed to dispatch price alert email.', 'PRICE_ALERT_ERROR', POST_OPTIONS);
    }
  },
};
