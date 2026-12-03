'use strict';

const { Pool } = require('pg');
let pool;

function getPool() {
  if (!process.env.DATABASE_URL || !process.env.SUPABASE_CA_CERT) throw new Error('Database configuration unavailable');
  if (!pool) {
    const databaseUrl = new URL(process.env.DATABASE_URL);
    for (const parameter of ['sslmode', 'sslrootcert', 'sslcert', 'sslkey']) {
      databaseUrl.searchParams.delete(parameter);
    }
    pool = new Pool({
      connectionString: databaseUrl.toString(),
      max: 1,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 5000,
      ssl: { ca: process.env.SUPABASE_CA_CERT, rejectUnauthorized: true },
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
    let connectionTarget = {};
    try {
      const target = new URL(process.env.DATABASE_URL);
      connectionTarget = { host: target.hostname, port: target.port, username: decodeURIComponent(target.username) };
    } catch {}
    console.error('IDAPay PostgreSQL health check failed', { name: error && error.name, code: error && error.code, connectionTarget });
    res.statusCode = 503;
    return res.end(JSON.stringify({ status: 'error', database: 'unavailable' }));
  }
}

handler._test = { query: null };
module.exports = handler;
