'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { generateKeyPairSync } = require('node:crypto');
const {
  canonicalize, sha256Hex, createNonce, signHmac, verifyHmac,
  signEd25519, verifyEd25519,
} = require('./crypto');

test('canonical JSON sorts object keys recursively', () => {
  assert.equal(canonicalize({ z: 1, a: { y: true, b: 2 } }), '{"a":{"b":2,"y":true},"z":1}');
});

test('canonical JSON rejects unsupported values', () => {
  assert.throws(() => canonicalize({ value: undefined }), TypeError);
  assert.throws(() => canonicalize({ value: Infinity }), TypeError);
});

test('SHA-256 digest is deterministic', () => {
  assert.equal(sha256Hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});

test('nonce is random-looking and URL safe', () => {
  const nonce = createNonce();
  assert.match(nonce, /^[A-Za-z0-9_-]+$/);
  assert.ok(nonce.length >= 32);
  assert.notEqual(nonce, createNonce());
});

test('HMAC verifies correct payload and rejects tampering', () => {
  const secret = 's'.repeat(48);
  const payload = { transaction_id: 'sandbox_tx_001', amount: 2500 };
  const signed = signHmac(payload, secret, 1_800_000_000, 'n'.repeat(24));
  assert.equal(verifyHmac(payload, signed, secret, 1_800_000_001), true);
  assert.equal(verifyHmac({ ...payload, amount: 9999 }, signed, secret, 1_800_000_001), false);
});

test('HMAC rejects expired timestamps and malformed signatures', () => {
  const secret = 's'.repeat(48);
  const signed = signHmac({ ok: true }, secret, 1_800_000_000, 'n'.repeat(24));
  assert.equal(verifyHmac({ ok: true }, signed, secret, 1_800_000_400), false);
  assert.equal(verifyHmac({ ok: true }, { ...signed, signature: 'v1=xyz' }, secret, 1_800_000_000), false);
});

test('HMAC rejects weak secrets', () => {
  assert.throws(() => signHmac({}, 'short'), TypeError);
  assert.equal(verifyHmac({}, {}, 'short'), false);
});

test('Ed25519 signs and verifies exact canonical payload', () => {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const privatePem = privateKey.export({ type: 'pkcs8', format: 'pem' });
  const publicPem = publicKey.export({ type: 'spki', format: 'pem' });
  const payload = { event_id: 'evt_123', status: 'succeeded' };
  const signature = signEd25519(payload, privatePem);
  assert.equal(verifyEd25519(payload, signature, publicPem), true);
  assert.equal(verifyEd25519({ ...payload, status: 'failed' }, signature, publicPem), false);
});

test('Ed25519 rejects malformed signature and invalid key', () => {
  assert.equal(verifyEd25519({}, 'bad', 'not a key'), false);
});
