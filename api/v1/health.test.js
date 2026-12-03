'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const handler = require('./health');

function response() {
  return { headers: {}, setHeader(k,v){this.headers[k]=v;}, end(body){this.body=body;},
    get payload(){return JSON.parse(this.body);} };
}

test('reports database reachable only after a successful query', async () => {
  handler._test.query = async () => ({ rows: [{ ok: 1 }] });
  const res = response();
  await handler({ method: 'GET' }, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.payload, { status: 'ok', database: 'reachable' });
  handler._test.query = null;
});

test('does not disclose database errors and returns 503 on query failure', async () => {
  handler._test.query = async () => { throw new Error('secret connection string'); };
  const res = response();
  await handler({ method: 'GET' }, res);
  assert.equal(res.statusCode, 503);
  assert.deepEqual(res.payload, { status: 'error', database: 'unavailable' });
  assert.equal(res.body.includes('secret connection string'), false);
  handler._test.query = null;
});

test('allows only GET', async () => {
  const res = response();
  await handler({ method: 'POST' }, res);
  assert.equal(res.statusCode, 405);
  assert.equal(res.headers.Allow, 'GET');
});
