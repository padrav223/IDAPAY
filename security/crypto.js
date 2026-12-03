'use strict';

// IDAPay cryptographic primitives (Node.js built-ins only).
// These helpers are not wired into the HTTP routes until the application
// integration and end-to-end tests are completed.

const {
  createHmac,
  createHash,
  timingSafeEqual,
  sign: cryptoSign,
  verify: cryptoVerify,
  randomBytes,
} = require('node:crypto');

const SIGNATURE_VERSION = 'v1';
const MAX_CLOCK_SKEW_SECONDS = 300;

function canonicalize(value) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') {
    return JSON.stringify(value);
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new TypeError('Non-finite numbers are not allowed');
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return '[' + value.map((item) => canonicalize(item)).join(',') + ']';
  }
  if (typeof value === 'object') {
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) {
      throw new TypeError('Only plain JSON objects are allowed');
    }
    const keys = Object.keys(value).sort();
    return '{' + keys.map((key) => JSON.stringify(key) + ':' + canonicalize(value[key])).join(',') + '}';
  }
  throw new TypeError('Value is not JSON serializable');
}

function sha256Hex(input) {
  return createHash('sha256').update(input).digest('hex');
}

function createNonce(bytes = 24) {
  if (!Number.isInteger(bytes) || bytes < 16 || bytes > 64) {
    throw new RangeError('Nonce size must be between 16 and 64 bytes');
  }
  return randomBytes(bytes).toString('base64url');
}

function safeEqualHex(expectedHex, receivedHex) {
  if (typeof expectedHex !== 'string' || typeof receivedHex !== 'string') return false;
  if (!/^[a-f0-9]{64}$/i.test(expectedHex) || !/^[a-f0-9]{64}$/i.test(receivedHex)) return false;
  const expected = Buffer.from(expectedHex, 'hex');
  const received = Buffer.from(receivedHex, 'hex');
  return expected.length === received.length && timingSafeEqual(expected, received);
}

function signHmac(payload, secret, timestamp = Math.floor(Date.now() / 1000), nonce = createNonce()) {
  if (typeof secret !== 'string' || Buffer.byteLength(secret) < 32) {
    throw new TypeError('Webhook secret must contain at least 32 bytes');
  }
  if (!Number.isSafeInteger(timestamp) || timestamp <= 0) throw new TypeError('Invalid timestamp');
  const body = canonicalize({ timestamp, nonce, payload });
  const digest = createHmac('sha256', secret).update(body, 'utf8').digest('hex');
  return { version: SIGNATURE_VERSION, timestamp, nonce, signature: SIGNATURE_VERSION + '=' + digest };
}

function verifyHmac(payload, headers, secret, now = Math.floor(Date.now() / 1000)) {
  if (!headers || typeof headers !== 'object') return false;
  if (typeof secret !== 'string' || Buffer.byteLength(secret) < 32) return false;
  const { timestamp, nonce, signature } = headers;
  if (!Number.isSafeInteger(timestamp) || typeof nonce !== 'string' ||
      !/^[A-Za-z0-9_-]{20,100}$/.test(nonce) || typeof signature !== 'string') return false;
  if (!Number.isSafeInteger(now) || Math.abs(now - timestamp) > MAX_CLOCK_SKEW_SECONDS) return false;
  const match = /^v1=([a-f0-9]{64})$/i.exec(signature);
  if (!match) return false;
  const expected = createHmac('sha256', secret)
    .update(canonicalize({ timestamp, nonce, payload }), 'utf8')
    .digest('hex');
  return safeEqualHex(expected, match[1]);
}

function signEd25519(payload, privateKeyPem) {
  if (typeof privateKeyPem !== 'string' || !privateKeyPem.includes('PRIVATE KEY')) {
    throw new TypeError('A PEM-encoded Ed25519 private key is required');
  }
  const bytes = Buffer.from(canonicalize(payload), 'utf8');
  return cryptoSign(null, bytes, privateKeyPem).toString('base64url');
}

function verifyEd25519(payload, signature, publicKeyPem) {
  if (typeof signature !== 'string' || !/^[A-Za-z0-9_-]{80,100}$/.test(signature)) return false;
  if (typeof publicKeyPem !== 'string' || !publicKeyPem.includes('PUBLIC KEY')) return false;
  try {
    return cryptoVerify(
      null,
      Buffer.from(canonicalize(payload), 'utf8'),
      publicKeyPem,
      Buffer.from(signature, 'base64url')
    );
  } catch {
    return false;
  }
}

module.exports = {
  SIGNATURE_VERSION,
  MAX_CLOCK_SKEW_SECONDS,
  canonicalize,
  sha256Hex,
  createNonce,
  signHmac,
  verifyHmac,
  signEd25519,
  verifyEd25519,
};
