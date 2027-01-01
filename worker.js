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

    if (env?.ASSETS && typeof env.ASSETS.fetch === 'function') {
      return env.ASSETS.fetch(request);
    }

    return new Response('Static assets binding (ASSETS) is not configured.', {
      status: 500,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  },
};
