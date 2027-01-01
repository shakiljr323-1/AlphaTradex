import * as sendEmailHandler from './functions/api/send-email.js';
import * as marketNewsHandler from './functions/api/market-news.js';
import * as marketNewsRefreshHandler from './functions/api/market-news/refresh.js';
import * as envHealthHandler from './functions/api/admin/env-health.js';
import * as telegramTestHandler from './functions/api/admin/telegram-config/test.js';

const API_ROUTES = new Map([
  ['/api/send-email', sendEmailHandler],
  ['/api/market-news', marketNewsHandler],
  ['/api/market-news/refresh', marketNewsRefreshHandler],
  ['/api/admin/env-health', envHealthHandler],
  ['/api/admin/telegram-config/test', telegramTestHandler],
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

function apiJsonError(status, error, code) {
  return new Response(
    JSON.stringify({
      ok: false,
      success: false,
      error,
      code,
    }),
    {
      status,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      },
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
          return new Response(null, {
            status: 204,
            headers: {
              'Access-Control-Allow-Origin': '*',
              'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
              'Access-Control-Allow-Headers': 'Content-Type, Authorization',
            },
          });
        }
        return apiJsonError(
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
            : apiJsonError(404, 'Static assets binding missing.', 'ASSETS_MISSING'),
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
