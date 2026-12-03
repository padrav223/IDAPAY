'use strict';

const { randomUUID, timingSafeEqual } = require('node:crypto');

const ALLOWED_PROVIDERS = new Set(['orange_money', 'moov_money', 'wave', 'card']);
const ALLOWED_SCENARIOS = new Set(['success', 'failed', 'pending', 'timeout']);
const MAX_BODY_BYTES = 16 * 1024;

function json(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify(payload));
}

function safeTokenEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const left = Buffer.from(a, 'utf8');
  const right = Buffer.from(b, 'utf8');
  return left.length === right.length && timingSafeEqual(left, right);
}

function configuredKeys(env) {
  return String(env.IDAPAY_TEST_API_KEYS || '')
    .split(',')
    .map((value) => value.trim())
    .filter((value) => /^idp_test_[A-Za-z0-9_-]{32,}$/.test(value));
}

function authenticate(req, env) {
  const header = req.headers && req.headers.authorization;
  if (typeof header !== 'string' || !header.startsWith('Bearer ')) return false;
  const supplied = header.slice(7);
  if (!/^idp_test_[A-Za-z0-9_-]{32,}$/.test(supplied)) return false;
  return configuredKeys(env).some((key) => safeTokenEqual(key, supplied));
}

function validateBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'invalid_json', message: 'A JSON object is required.' };
  }
  const allowed = new Set(['amount', 'currency', 'provider', 'phone', 'reference', 'scenario']);
  if (Object.keys(body).some((key) => !allowed.has(key))) {
    return { error: 'unknown_field', message: 'The request contains an unsupported field.' };
  }
  if (!Number.isSafeInteger(body.amount) || body.amount < 100 || body.amount > 10000000) {
    return { error: 'invalid_amount', message: 'amount must be an integer between 100 and 10000000.' };
  }
  if (body.currency !== 'XOF') {
    return { error: 'invalid_currency', message: 'Only XOF is supported in this sandbox.' };
  }
  if (!ALLOWED_PROVIDERS.has(body.provider)) {
    return { error: 'invalid_provider', message: 'provider is not supported.' };
  }
  if (typeof body.phone !== 'string' || !/^\d{6,15}$/.test(body.phone)) {
    return { error: 'invalid_phone', message: 'phone must contain 6 to 15 digits. Use a fictitious test number.' };
  }
  if (body.reference !== undefined &&
      (typeof body.reference !== 'string' || body.reference.length < 1 || body.reference.length > 64 ||
       !/^[A-Za-z0-9._:-]+$/.test(body.reference))) {
    return { error: 'invalid_reference', message: 'reference must be 1 to 64 safe characters.' };
  }
  const scenario = body.scenario === undefined ? 'pending' : body.scenario;
  if (!ALLOWED_SCENARIOS.has(scenario)) {
    return { error: 'invalid_scenario', message: 'scenario must be success, failed, pending or timeout.' };
  }
  return { value: { amount: body.amount, currency: 'XOF', provider: body.provider,
    phone: body.phone, reference: body.reference || null, scenario } };
}

function handler(req, res) {
  const env = process.env;
  const origins = String(env.CORS_ORIGINS || '').split(',').map((v) => v.trim()).filter(Boolean);
  const origin = req.headers && req.headers.origin;
  const host = req.headers && req.headers.host;
  const forwardedProto = req.headers && req.headers['x-forwarded-proto'];
  let sameOrigin = false;
  if (origin && host) {
    try {
      const parsedOrigin = new URL(origin);
      const expectedProtocol = forwardedProto === 'https' ? 'https:' : 'http:';
      sameOrigin = parsedOrigin.host === host && parsedOrigin.protocol === expectedProtocol;
    } catch { sameOrigin = false; }
  }
  if (origin && (origins.includes(origin) || sameOrigin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  } else if (origin) {
    return json(res, 403, { error: 'origin_not_allowed', message: 'This origin is not allowed.' });
  }

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    return res.end();
  }
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    return json(res, 405, { error: 'method_not_allowed', message: 'Use POST.' });
  }
  if (!authenticate(req, env)) {
    return json(res, 401, { error: 'unauthorized', message: 'A valid sandbox API key is required.' });
  }

  const rawLength = Number(req.headers && req.headers['content-length'] || 0);
  if (rawLength > MAX_BODY_BYTES) {
    return json(res, 413, { error: 'payload_too_large', message: 'Request body exceeds 16 KB.' });
  }
  const checked = validateBody(req.body);
  if (checked.error) return json(res, 400, checked);

  const { amount, currency, provider, reference, scenario } = checked.value;
  const statuses = {
    success: { status: 'succeeded', http: 201, code: 'PAYMENT_SUCCEEDED' },
    failed: { status: 'failed', http: 200, code: 'PAYMENT_FAILED' },
    pending: { status: 'pending', http: 202, code: 'PAYMENT_PENDING' },
    timeout: { status: 'timeout', http: 504, code: 'SIMULATED_TIMEOUT' }
  };
  const outcome = statuses[scenario];
  return json(res, outcome.http, {
    id: 'pay_test_' + randomUUID(),
    object: 'payment',
    reference,
    amount,
    currency,
    provider,
    status: outcome.status,
    code: outcome.code,
    sandbox: true,
    simulated: true,
    created_at: new Date().toISOString(),
    message: 'Simulation only. No real payment was initiated or verified.'
  });
}

module.exports = handler;
module.exports._test = { safeTokenEqual, configuredKeys, validateBody, authenticate };
