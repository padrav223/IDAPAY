'use strict';

// Tamper-evident audit-chain primitives.
// Persistence, transaction locking, and external checkpoint anchoring must be
// implemented by the database adapter before this is used in production.

const { createHash, createHmac, timingSafeEqual } = require('node:crypto');
const { canonicalize } = require('./crypto');

const GENESIS_HASH = '0'.repeat(64);

function digestRecord(record, previousHash, auditKey) {
  if (typeof auditKey !== 'string' || Buffer.byteLength(auditKey) < 32) {
    throw new TypeError('Audit HMAC key must contain at least 32 bytes');
  }
  const body = canonicalize({ previous_hash: previousHash, record });
  return createHmac('sha256', auditKey).update(body, 'utf8').digest('hex');
}

function appendAuditRecord(records, input, auditKey) {
  if (!Array.isArray(records)) throw new TypeError('records must be an array');
  const previous = records.length ? records[records.length - 1].record_hash : GENESIS_HASH;
  const record = {
    sequence: records.length + 1,
    timestamp: input.timestamp,
    actor_id: input.actor_id,
    action: input.action,
    resource_type: input.resource_type,
    resource_id: input.resource_id,
    outcome: input.outcome,
    correlation_id: input.correlation_id,
    details_digest: input.details_digest || null,
  };
  if (!Number.isSafeInteger(record.timestamp) || record.timestamp <= 0) {
    throw new TypeError('timestamp must be a positive Unix timestamp');
  }
  for (const key of ['actor_id', 'action', 'resource_type', 'resource_id', 'outcome', 'correlation_id']) {
    if (typeof record[key] !== 'string' || record[key].length < 1 || record[key].length > 200) {
      throw new TypeError(key + ' must be a non-empty string of at most 200 characters');
    }
  }
  if (record.details_digest !== null && !/^[a-f0-9]{64}$/i.test(record.details_digest)) {
    throw new TypeError('details_digest must be a SHA-256 hex digest');
  }
  const recordHash = digestRecord(record, previous, auditKey);
  const entry = { ...record, previous_hash: previous, record_hash: recordHash };
  records.push(entry);
  return entry;
}

function safeHexEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' ||
      !/^[a-f0-9]{64}$/i.test(a) || !/^[a-f0-9]{64}$/i.test(b)) return false;
  return timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
}

function verifyAuditChain(records, auditKey) {
  if (!Array.isArray(records)) return { valid: false, index: -1, reason: 'invalid_records' };
  let previous = GENESIS_HASH;
  for (let i = 0; i < records.length; i += 1) {
    const entry = records[i];
    if (!entry || entry.sequence !== i + 1 || entry.previous_hash !== previous) {
      return { valid: false, index: i, reason: 'sequence_or_link_mismatch' };
    }
    const { previous_hash, record_hash, ...record } = entry;
    let expected;
    try {
      expected = digestRecord(record, previous, auditKey);
    } catch {
      return { valid: false, index: i, reason: 'invalid_audit_key' };
    }
    if (!safeHexEqual(expected, record_hash)) {
      return { valid: false, index: i, reason: 'record_hash_mismatch' };
    }
    previous = record_hash;
  }
  return { valid: true, count: records.length, head: previous };
}

module.exports = { GENESIS_HASH, appendAuditRecord, verifyAuditChain };
