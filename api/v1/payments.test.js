'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const handler = require('./payments');

function mockReq({ method = 'POST', key, body, origin, contentLength } = {}) {
  return {
    method,
    body,
    headers: {
      authorization: key ? 'Bearer ' + key : undefined,
      origin,
      'content-length': contentLength
    }
  };
}
function mockRes() {
  return {
    headers: {},
    setHeader(k, v) { this.headers[k] = v; },
    end(body) { this.body = body; },
    get payload() { return this.body ? JSON.parse(this.body) : null; }
  };
}
const key = 'idp_test_' + 'a'.repeat(48);
const valid = { amount: 1500, currency: 'XOF', provider: 'orange_money', phone: '70000000', scenario: 'success' };

test('rejects missing or invalid API key', () => {
  const old = process.env.IDAPAY_TEST_API_KEYS;
  process.env.IDAPAY_TEST_API_KEYS = key;
  try {
    const res = mockRes();
    handler(mockReq({ body: valid }), res);
    assert.equal(res.statusCode, 401);
  } finally {
    if (old === undefined) delete process.env.IDAPAY_TEST_API_KEYS;
    else process.env.IDAPAY_TEST_API_KEYS = old;
  }
});

test('returns a clearly marked sandbox success response', () => {
  const old = process.env.IDAPAY_TEST_API_KEYS;
  process.env.IDAPAY_TEST_API_KEYS = key;
  try {
    const res = mockRes();
    handler(mockReq({ key, body: valid }), res);
    assert.equal(res.statusCode, 201);
    assert.equal(res.payload.status, 'succeeded');
    assert.equal(res.payload.sandbox, true);
    assert.equal(res.payload.simulated, true);
    assert.match(res.payload.id, /^pay_test_/);
  } finally {
    if (old === undefined) delete process.env.IDAPAY_TEST_API_KEYS;
    else process.env.IDAPAY_TEST_API_KEYS = old;
  }
});

test('rejects unknown fields and malformed amounts', () => {
  const { validateBody } = handler._test;
  assert.equal(validateBody({ ...valid, pin: '123456' }).error, 'unknown_field');
  assert.equal(validateBody({ ...valid, amount: 0 }).error, 'invalid_amount');
});

test('rejects real-looking malformed phone values', () => {
  const { validateBody } = handler._test;
  assert.equal(validateBody({ ...valid, phone: '+22370000000' }).error, 'invalid_phone');
});

test('rejects unapproved CORS origins', () => {
  const oldKeys = process.env.IDAPAY_TEST_API_KEYS;
  const oldOrigins = process.env.CORS_ORIGINS;
  process.env.IDAPAY_TEST_API_KEYS = key;
  process.env.CORS_ORIGINS = 'https://allowed.example';
  try {
    const res = mockRes();
    handler(mockReq({ key, body: valid, origin: 'https://evil.example' }), res);
    assert.equal(res.statusCode, 403);
    assert.equal(res.payload.error, 'origin_not_allowed');
  } finally {
    if (oldKeys === undefined) delete process.env.IDAPAY_TEST_API_KEYS;
    else process.env.IDAPAY_TEST_API_KEYS = oldKeys;
    if (oldOrigins === undefined) delete process.env.CORS_ORIGINS;
    else process.env.CORS_ORIGINS = oldOrigins;
  }
});

test('rejects methods other than POST', () => {
  const res = mockRes();
  handler(mockReq({ method: 'GET' }), res);
  assert.equal(res.statusCode, 405);
});
