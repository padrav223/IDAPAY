'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { appendAuditRecord, verifyAuditChain, GENESIS_HASH } = require('./audit-chain');

const key = 'audit-key-for-tests-only-' + 'x'.repeat(32);
function sample(overrides = {}) {
  return {
    timestamp: 1800000000,
    actor_id: 'developer_01',
    action: 'transaction.simulated',
    resource_type: 'transaction',
    resource_id: 'txn_test_01',
    outcome: 'success',
    correlation_id: 'req_test_01',
    ...overrides,
  };
}

test('creates a verifiable audit chain', () => {
  const rows = [];
  appendAuditRecord(rows, sample(), key);
  appendAuditRecord(rows, sample({ action: 'webhook.delivered', resource_id: 'evt_01' }), key);
  assert.equal(rows[0].previous_hash, GENESIS_HASH);
  assert.equal(verifyAuditChain(rows, key).valid, true);
  assert.equal(verifyAuditChain(rows, key).count, 2);
});

test('detects modified audit data', () => {
  const rows = [];
  appendAuditRecord(rows, sample(), key);
  rows[0].outcome = 'forged';
  assert.equal(verifyAuditChain(rows, key).reason, 'record_hash_mismatch');
});

test('detects deletion and reordering', () => {
  const rows = [];
  appendAuditRecord(rows, sample(), key);
  appendAuditRecord(rows, sample({ action: 'key.rotated' }), key);
  appendAuditRecord(rows, sample({ action: 'user.approved' }), key);
  assert.equal(verifyAuditChain(rows.slice(1), key).valid, false);
  assert.equal(verifyAuditChain([rows[1], rows[0], rows[2]], key).valid, false);
});

test('detects a changed key', () => {
  const rows = [];
  appendAuditRecord(rows, sample(), key);
  assert.equal(verifyAuditChain(rows, key + 'different').valid, false);
});

test('rejects malformed audit inputs', () => {
  assert.throws(() => appendAuditRecord([], sample({ timestamp: 0 }), key), TypeError);
  assert.throws(() => appendAuditRecord([], sample({ actor_id: '' }), key), TypeError);
  assert.throws(() => appendAuditRecord([], sample(), 'weak'), TypeError);
});

test('does not claim an empty chain is tampered', () => {
  assert.equal(verifyAuditChain([], key).valid, true);
});
