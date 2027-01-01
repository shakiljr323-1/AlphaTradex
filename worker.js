import * as sendEmailHandler from './functions/api/send-email.js';
import * as marketNewsHandler from './functions/api/market-news.js';
import * as marketNewsRefreshHandler from './functions/api/market-news/refresh.js';
import * as envHealthHandler from './functions/api/admin/env-health.js';
import * as telegramTestHandler from './functions/api/admin/telegram-config/test.js';
import * as healthHandler from './functions/api/health.js';
import {
  priceAlertTriggeredHandler,
  promoRedeemBonusHandler,
  promoValidateHandler,
  verifyDepositHandler,
  whitelistConfirmHandler,
  whitelistRequestOtpHandler,
  withdrawalOtpRequestHandler,
  withdrawalOtpVerifyHandler,
  withdrawalSubmitHandler,
} from './functions/api/withdrawals.js';
import {
  totpDisableHandler,
  totpEnableHandler,
  totpPoliciesHandler,
  totpRegenerateBackupCodesHandler,
  totpSetupHandler,
  totpVerifyActionHandler,
  totpVerifyWithdrawalHandler,
} from './functions/api/totp.js';
import {
  adminEmailBroadcastHandler,
  adminEmailConfigHandler,
  adminTelegramConfigHandler,
  notificationsDispatchHandler,
} from './functions/api/notifications.js';
import {
  aiMotionGuideHandler,
  cryptoHeatmapHandler,
  exchangerWaitlistHandler,
  kycOcrExtractHandler,
  kycProviderStatusHandler,
} from './functions/api/public-services.js';
import { buildCorsHeaders, optionsResponse } from './functions/api/_shared.js';

const API_ROUTES = new Map([
  // Existing active routes (kept intact)
  ['/api/send-email', sendEmailHandler],
  ['/api/market-news', marketNewsHandler],
  ['/api/market-news/refresh', marketNewsRefreshHandler],
  ['/api/admin/env-health', envHealthHandler],
  ['/api/admin/telegram-config/test', telegramTestHandler],

  // Health & public services
  ['/api/health', healthHandler],
  ['/api/exchanger/waitlist', exchangerWaitlistHandler],
  ['/api/kyc/provider-status', kycProviderStatusHandler],
  ['/api/kyc/ocr-extract', kycOcrExtractHandler],
  ['/api/crypto-heatmap', cryptoHeatmapHandler],
  ['/api/ai-motion-guide/generate', aiMotionGuideHandler],

  // Web3 deposits, withdrawals, OTP, whitelist, promos & price alerts
  ['/api/web3/verify-deposit', verifyDepositHandler],
  ['/api/withdrawals/otp/request', withdrawalOtpRequestHandler],
  ['/api/withdrawals/otp/verify', withdrawalOtpVerifyHandler],
  ['/api/withdrawals/submit', withdrawalSubmitHandler],
  ['/api/security/whitelist/request-otp', whitelistRequestOtpHandler],
  ['/api/security/whitelist/confirm', whitelistConfirmHandler],
  ['/api/promo/validate', promoValidateHandler],
  ['/api/promo/redeem-bonus', promoRedeemBonusHandler],
  ['/api/alerts/price-triggered', priceAlertTriggeredHandler],

  // Google Authenticator TOTP 2FA routes
  ['/api/security/totp/setup', totpSetupHandler],
  ['/api/security/totp/enable', totpEnableHandler],
  ['/api/security/totp/verify-withdrawal', totpVerifyWithdrawalHandler],
  ['/api/security/totp/verify-action', totpVerifyActionHandler],
  ['/api/security/totp/policies', totpPoliciesHandler],
  ['/api/security/totp/regenerate-backup-codes', totpRegenerateBackupCodesHandler],
  ['/api/security/totp/disable', totpDisableHandler],

  // Admin notification configs, broadcast & event dispatcher
  ['/api/admin/email-config', adminEmailConfigHandler],
  ['/api/admin/email-config/test', sendEmailHandler],
  ['/api/admin/email/broadcast', adminEmailBroadcastHandler],
  ['/api/admin/telegram-config', adminTelegramConfigHandler],
  ['/api/notifications/dispatch', notificationsDispatchHandler],
]);

const METHOD_EXPORT_MAP = {
  GET: 'onRequestGet',
  POST: 'onRequestPost',
  PUT: 'onRequestPut',
  PATCH: 'onRequestPatch',
  DELETE: 'onRequestDelete',
  OPTIONS: 'onRequestOptions',
  HEAD: 'onRequestHead',
};

function apiJsonError(request, env, status, error, code) {
  return new Response(
    JSON.stringify({
      ok: false,
      success: false,
      error,
      code,
    }),
    {
      status,
      headers: buildCorsHeaders(request, env, 'GET, POST, DELETE, OPTIONS'),
    }
  );
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const normalizedPath = url.pathname.replace(/\/+$/, '') || '/';

    if (normalizedPath === '/api' || normalizedPath.startsWith('/api/')) {
      const moduleHandlers = API_ROUTES.get(normalizedPath);
      if (!moduleHandlers) {
        if (request.method === 'OPTIONS') {
          return optionsResponse(request, env, 'GET, POST, DELETE, OPTIONS');
        }
        return apiJsonError(
          request,
          env,
          404,
          `API route ${normalizedPath} is not active on this Cloudflare Worker.`,
          'API_ROUTE_NOT_FOUND'
        );
      }

      const method = request.method.toUpperCase();
      const exportName = METHOD_EXPORT_MAP[method];
      const handler =
        (exportName && moduleHandlers[exportName]) ||
        (method === 'HEAD' ? moduleHandlers.onRequestGet : null) ||
        moduleHandlers.onRequest;

      if (typeof handler !== 'function') {
        const allowed = Object.entries(METHOD_EXPORT_MAP)
          .filter(([, name]) => typeof moduleHandlers[name] === 'function')
          .map(([m]) => m);
        const res = apiJsonError(
          request,
          env,
          405,
          `Method ${method} is not allowed on ${normalizedPath}.`,
          'METHOD_NOT_ALLOWED'
        );
        if (allowed.length > 0) {
          res.headers.set('Allow', allowed.join(', '));
        }
        return res;
      }

      return handler({
        request,
        env,
        ctx,
        waitUntil: ctx && typeof ctx.waitUntil === 'function' ? ctx.waitUntil.bind(ctx) : () => {},
        passThroughOnException:
          ctx && typeof ctx.passThroughOnException === 'function'
            ? ctx.passThroughOnException.bind(ctx)
            : () => {},
        params: {},
        next: () =>
          env?.ASSETS
            ? env.ASSETS.fetch(request)
            : apiJsonError(request, env, 404, 'Static assets binding missing.', 'ASSETS_MISSING'),
      });
    }

    if (
      normalizedPath === '/__/auth' ||
      normalizedPath.startsWith('/__/auth/') ||
      normalizedPath === '/__/firebase' ||
      normalizedPath.startsWith('/__/firebase/')
    ) {
      const projectId =
        (env && typeof env.FIREBASE_PROJECT_ID === 'string' && env.FIREBASE_PROJECT_ID.trim()) ||
        'shining-matrix-wbvhw';
      const targetUrl = new URL(url.pathname + url.search, `https://${projectId}.firebaseapp.com`);
      const proxyHeaders = new Headers(request.headers);
      proxyHeaders.set('X-Forwarded-Host', url.hostname);
      proxyHeaders.delete('host');
      proxyHeaders.delete('cf-connecting-ip');
      proxyHeaders.delete('cf-ipcountry');
      proxyHeaders.delete('cf-ray');
      proxyHeaders.delete('cf-visitor');
      const init = {
        method: request.method,
        headers: proxyHeaders,
        redirect: 'manual',
      };
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        init.body = request.body;
      }
      try {
        const upstream = await fetch(targetUrl.toString(), init);
        const responseHeaders = new Headers(upstream.headers);
        responseHeaders.delete('content-encoding');
        responseHeaders.delete('content-length');
        responseHeaders.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
        if (normalizedPath === '/__/auth/handler' || normalizedPath === '/__/auth/iframe') {
          responseHeaders.set('Cache-Control', 'no-store');
        }
        return new Response(upstream.body, {
          status: upstream.status,
          statusText: upstream.statusText,
          headers: responseHeaders,
        });
      } catch (proxyErr) {
        console.error('Auth proxy error:', proxyErr);
        return apiJsonError(
          request,
          env,
          502,
          'Authentication proxy could not reach upstream handler.',
          'AUTH_PROXY_ERROR'
        );
      }
    }

    if (env?.ASSETS && typeof env.ASSETS.fetch === 'function') {
      return env.ASSETS.fetch(request);
    }

    return new Response('Static assets binding (ASSETS) is not configured.', {
      status: 500,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  },
};
