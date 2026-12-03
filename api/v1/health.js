'use strict';

const { Pool } = require('pg');
let pool;

function getPool() {
  if (!process.env.DATABASE_URL) throw new Error('Database unavailable');
  if (!pool) {
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 1,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 5000,
      ssl: { rejectUnauthorized: true },
      application_name: 'idapay-health-check'
    });
  }
  return pool;
}

async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    res.statusCode = 405;
    return res.end(JSON.stringify({ status: 'error', error: 'method_not_allowed' }));
  }
  try {
    await (handler._test.query || (async () => getPool().query('SELECT 1 AS ok')))();
    res.statusCode = 200;
    return res.end(JSON.stringify({ status: 'ok', database: 'reachable' }));
  } catch (error) {
    const safeMessage = String(error && error.message || 'Unknown database error').replace(/postgres(?:ql)?:\\/\\/[^\\s]+/gi, '[redacted]');
    console.error('IDAPay PostgreSQL health check failed', { name: error && error.name, code: error && error.code, message: safeMessage });
    res.statusCode = 503;
    return res.end(JSON.stringify({ status: 'error', database: 'unavailable' }));
  }
}

handler._test = { query: null };
module.exports = handler;
