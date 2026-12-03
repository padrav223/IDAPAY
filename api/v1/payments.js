'use strict';

const { randomUUID, timingSafeEqual, createHash, createHmac } = require('node:crypto');
const { Pool } = require('pg');

const ALLOWED_PROVIDERS = new Set(['orange_money', 'moov_money', 'wave', 'card']);
const ALLOWED_SCENARIOS = new Set(['success', 'failed', 'pending', 'timeout']);
const MAX_BODY_BYTES = 16 * 1024;
let pool;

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
  return String(env.IDAPAY_TEST_API_KEYS || '').split(',').map(v => v.trim())
    .filter(v => /^idp_test_[A-Za-z0-9_-]{32,}$/.test(v));
}
function authenticate(req, env) {
  const header = req.headers && req.headers.authorization;
  if (typeof header !== 'string' || !header.startsWith('Bearer ')) return null;
  const supplied = header.slice(7);
  if (!/^idp_test_[A-Za-z0-9_-]{32,}$/.test(supplied)) return null;
  return configuredKeys(env).some(key => safeTokenEqual(key, supplied)) ? supplied : null;
}
function validateBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body))
    return { error: 'invalid_json', message: 'A JSON object is required.' };
  const allowed = new Set(['amount', 'currency', 'provider', 'phone', 'reference', 'scenario']);
  if (Object.keys(body).some(key => !allowed.has(key)))
    return { error: 'unknown_field', message: 'The request contains an unsupported field.' };
  if (!Number.isSafeInteger(body.amount) || body.amount < 100 || body.amount > 10000000)
    return { error: 'invalid_amount', message: 'amount must be an integer between 100 and 10000000.' };
  if (body.currency !== 'XOF') return { error: 'invalid_currency', message: 'Only XOF is supported in this sandbox.' };
  if (!ALLOWED_PROVIDERS.has(body.provider)) return { error: 'invalid_provider', message: 'provider is not supported.' };
  if (typeof body.phone !== 'string' || !/^\d{6,15}$/.test(body.phone))
    return { error: 'invalid_phone', message: 'phone must contain 6 to 15 digits. Use a fictitious test number.' };
  if (body.reference !== undefined && (typeof body.reference !== 'string' || body.reference.length < 1 ||
      body.reference.length > 64 || !/^[A-Za-z0-9._:-]+$/.test(body.reference)))
    return { error: 'invalid_reference', message: 'reference must be 1 to 64 safe characters.' };
  const scenario = body.scenario === undefined ? 'pending' : body.scenario;
  if (!ALLOWED_SCENARIOS.has(scenario))
    return { error: 'invalid_scenario', message: 'scenario must be success, failed, pending or timeout.' };
  return { value: { amount: body.amount, currency: 'XOF', provider: body.provider,
    phone: body.phone, reference: body.reference || null, scenario } };
}
function getPool() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not configured');
  if (!process.env.SUPABASE_CA_CERT) throw new Error('SUPABASE_CA_CERT is not configured');
  if (!pool) {
    const databaseUrl = new URL(process.env.DATABASE_URL);
    for (const parameter of ['sslmode', 'sslrootcert', 'sslcert', 'sslkey']) {
      databaseUrl.searchParams.delete(parameter);
    }
    pool = new Pool({
      connectionString: databaseUrl.toString(),
      max: 2,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 5000,
      ssl: { ca: process.env.SUPABASE_CA_CERT, rejectUnauthorized: true },
      application_name: 'idapay-vercel-api'
    });
  }
  return pool;
}
function outcomeFor(scenario) {
  return {
    success: { status: 'succeeded', http: 201, code: 'PAYMENT_SUCCEEDED' },
    failed: { status: 'failed', http: 200, code: 'PAYMENT_FAILED' },
    pending: { status: 'pending', http: 202, code: 'PAYMENT_PENDING' },
    timeout: { status: 'timeout', http: 504, code: 'SIMULATED_TIMEOUT' }
  }[scenario];
}
function requestFingerprint(value) {
  return createHash('sha256').update(JSON.stringify(value)).digest();
}
async function persistPayment(clientPool, apiKey, value, idempotencyKey) {
  const keyFingerprint = createHash('sha256').update(apiKey).digest();
  const requestHash = requestFingerprint(value);
  const phoneFingerprint = createHmac('sha256', apiKey).update(value.phone).digest();
  const publicId = 'pay_test_' + randomUUID();
  const outcome = outcomeFor(value.scenario);
  const responseBody = {
    id: publicId, object: 'payment', reference: value.reference, amount: value.amount,
    currency: value.currency, provider: value.provider, status: outcome.status, code: outcome.code,
    sandbox: true, simulated: true, created_at: new Date().toISOString(),
    message: 'Simulation only. No real payment was initiated or verified.'
  };

  const client = await clientPool.connect();
  try {
    await client.query('BEGIN');
    const lockKey = keyFingerprint.toString('hex') + ':' + idempotencyKey;
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [lockKey]);
    await client.query(
      'DELETE FROM public.idapay_request_idempotency WHERE api_key_fingerprint=$1 AND idempotency_key=$2 AND expires_at <= now()',
      [keyFingerprint, idempotencyKey]
    );
    const existing = await client.query(
      'SELECT request_hash, response_status, response_body, state FROM public.idapay_request_idempotency WHERE api_key_fingerprint=$1 AND idempotency_key=$2 FOR UPDATE',
      [keyFingerprint, idempotencyKey]
    );
    if (existing.rows.length) {
      const row = existing.rows[0];
      if (!timingSafeEqual(Buffer.from(row.request_hash), requestHash)) {
        await client.query('ROLLBACK');
        return { status: 409, body: { error: 'idempotency_conflict', message: 'This Idempotency-Key was already used with a different request.' } };
      }
      if (row.state === 'completed') {
        await client.query('COMMIT');
        return { status: row.response_status, body: row.response_body, replayed: true };
      }
      await client.query('ROLLBACK');
      return { status: 409, body: { error: 'request_in_progress', message: 'A request with this Idempotency-Key is still processing.' } };
    }

    await client.query(
      `INSERT INTO public.idapay_request_idempotency
       (api_key_fingerprint,idempotency_key,request_hash,state,expires_at)
       VALUES ($1,$2,$3,'processing',now()+interval '24 hours')`,
      [keyFingerprint, idempotencyKey, requestHash]
    );
    const inserted = await client.query(
      `INSERT INTO public.idapay_payment_transactions
       (public_id,api_key_fingerprint,reference,amount,currency,provider,phone_fingerprint,status,scenario)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
      [publicId, keyFingerprint, value.reference, value.amount, value.currency, value.provider,
        phoneFingerprint, outcome.status, value.scenario]
    );
    await client.query(
      `UPDATE public.idapay_request_idempotency
       SET transaction_id=$3,response_status=$4,response_body=$5,state='completed'
       WHERE api_key_fingerprint=$1 AND idempotency_key=$2`,
      [keyFingerprint, idempotencyKey, inserted.rows[0].id, outcome.http, responseBody]
    );
    await client.query('COMMIT');
    return { status: outcome.http, body: responseBody, replayed: false };
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch {}
    throw error;
  } finally {
    client.release();
  }
}

async function listPayments(clientPool, apiKey, limit = 25, offset = 0) {
  const keyFingerprint = createHash('sha256').update(apiKey).digest();
  const result = await clientPool.query(
    `SELECT public_id AS id, reference, amount, currency, provider, status, scenario,
            sandbox, simulated, created_at
     FROM public.idapay_payment_transactions
     WHERE api_key_fingerprint=$1
     ORDER BY created_at DESC
     LIMIT $2 OFFSET $3`,
    [keyFingerprint, limit, offset]
  );
  return result.rows;
}

function paginationFromRequest(req) {
  const query = req.query || {};
  const parse = (value, fallback, max) => {
    if (value === undefined || value === null || value === '') return fallback;
    const raw = String(value);
    if (!/^[0-9]{1,6}$/.test(raw)) return null;
    const number = Number(raw);
    return Number.isSafeInteger(number) && number <= max ? number : null;
  };
  const limit = parse(query.limit, 25, 100);
  const offset = parse(query.offset, 0, 1000000);
  return limit === null || offset === null || limit < 1
    ? null : { limit, offset };
}

let testStore = null;
async function handler(req, res) {
  const env = process.env;
  const origins = String(env.CORS_ORIGINS || '').split(',').map(v => v.trim()).filter(Boolean);
  const origin = req.headers && req.headers.origin;
  const host = req.headers && req.headers.host;
  const forwardedProto = req.headers && req.headers['x-forwarded-proto'];
  let sameOrigin = false;
  if (origin && host) {
    try {
      const parsed = new URL(origin);
      sameOrigin = parsed.host === host && parsed.protocol === (forwardedProto === 'https' ? 'https:' : 'http:');
    } catch { sameOrigin = false; }
  }
  if (origin && (origins.includes(origin) || sameOrigin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, Idempotency-Key');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  } else if (origin) return json(res, 403, { error: 'origin_not_allowed', message: 'This origin is not allowed.' });

  if (req.method === 'OPTIONS') { res.statusCode = 204; return res.end(); }
  if (req.method !== 'POST' && req.method !== 'GET') {
    res.setHeader('Allow', 'GET, POST, OPTIONS');
    return json(res, 405, { error: 'method_not_allowed', message: 'Use GET or POST.' });
  }
  const apiKey = authenticate(req, env);
  if (!apiKey) return json(res, 401, { error: 'unauthorized', message: 'A valid sandbox API key is required.' });

  if (req.method === 'GET') {
    const page = paginationFromRequest(req);
    if (!page) return json(res, 400, { error: 'invalid_pagination', message: 'limit must be 1–100 and offset must be a non-negative integer.' });
    try {
      const rows = await listPayments(getPool(), apiKey, page.limit, page.offset);
      return json(res, 200, {
        object: 'list', data: rows, limit: page.limit, offset: page.offset,
        has_more: rows.length === page.limit, sandbox: true, simulated: true
      });
    } catch {
      return json(res, 503, { error: 'storage_unavailable', message: 'The sandbox storage service is temporarily unavailable.' });
    }
  }

  const rawLength = Number(req.headers && req.headers['content-length'] || 0);
  if (rawLength > MAX_BODY_BYTES) return json(res, 413, { error: 'payload_too_large', message: 'Request body exceeds 16 KB.' });
  const checked = validateBody(req.body);
  if (checked.error) return json(res, 400, checked);

  const suppliedIdempotency = req.headers && req.headers['idempotency-key'];
  const idempotencyKey = suppliedIdempotency === undefined ? randomUUID() : suppliedIdempotency;
  if (typeof idempotencyKey !== 'string' || !/^[A-Za-z0-9._:-]{1,128}$/.test(idempotencyKey))
    return json(res, 400, { error: 'invalid_idempotency_key', message: 'Idempotency-Key must contain 1 to 128 safe characters.' });
  try {
    const saved = await (testStore || persistPayment)(testStore ? null : getPool(), apiKey, checked.value, idempotencyKey);
    if (saved.replayed) res.setHeader('Idempotency-Replayed', 'true');
    return json(res, saved.status, saved.body);
  } catch {
    return json(res, 503, { error: 'storage_unavailable', message: 'The sandbox storage service is temporarily unavailable. No payment simulation was recorded; retry safely with the same Idempotency-Key.' });
  }
}

module.exports = handler;
module.exports._test = {
  safeTokenEqual, configuredKeys, validateBody, authenticate, outcomeFor, persistPayment, listPayments, paginationFromRequest,
  setStore(fn) { testStore = fn; },
  resetStore() { testStore = null; }
};
