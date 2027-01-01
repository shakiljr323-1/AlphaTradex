import { jsonResponse, optionsResponse } from './_shared.js';

export const onRequestOptions = async (context) =>
  optionsResponse(context.request, context.env, 'GET, OPTIONS');

export const onRequestGet = async (context) =>
  jsonResponse(
    context.request,
    context.env,
    200,
    {
      ok: true,
      runtime: 'cloudflare-workers',
      autoPostIntervalMinutes: 30,
      timestamp: new Date().toISOString(),
    },
    'GET, OPTIONS'
  );
