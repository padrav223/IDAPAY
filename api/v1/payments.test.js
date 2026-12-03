'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const handler = require('./payments');

function mockReq({ method = 'POST', key, body, origin, contentLength, idempotencyKey } = {}) {
  return { method, body, headers: {
    authorization: key ? 'Bearer ' + key : undefined,
    origin, 'content-length': contentLength, 'idempotency-key': idempotencyKey
  }};
}
function mockRes() {
  return { headers: {}, setHeader(k,v){this.headers[k]=v;}, end(body){this.body=body;},
    get payload(){return this.body ? JSON.parse(this.body) : null;} };
}
const key = 'idp_test_' + 'a'.repeat(48);
const valid = { amount:1500,currency:'XOF',provider:'orange_money',phone:'70000000',scenario:'success' };
async function withKey(run) {
  const old=process.env.IDAPAY_TEST_API_KEYS;
  process.env.IDAPAY_TEST_API_KEYS=key;
  try { return await run(); } finally {
    if(old===undefined) delete process.env.IDAPAY_TEST_API_KEYS;
    else process.env.IDAPAY_TEST_API_KEYS=old;
  }
}

test('rejects missing or invalid API key', async()=>{
  await withKey(async()=>{const res=mockRes(); await handler(mockReq({body:valid}),res); assert.equal(res.statusCode,401);});
});
test('persists all four simulated outcomes and returns explicit sandbox markers', async()=>{
  const cases=[['success',201,'succeeded','PAYMENT_SUCCEEDED'],['failed',200,'failed','PAYMENT_FAILED'],['pending',202,'pending','PAYMENT_PENDING'],['timeout',504,'timeout','SIMULATED_TIMEOUT']];
  await withKey(async()=>{
    for(const [scenario,http,status,code] of cases){
      let saved;
      handler._test.setStore(async(_pool,apiKey,value,idem)=>{saved={apiKey,value,idem};const o=handler._test.outcomeFor(value.scenario);return {status:o.http,body:{id:'pay_test_test',status:o.status,code:o.code,sandbox:true,simulated:true,message:'No real payment was initiated or verified.'}};});
      const res=mockRes(); await handler(mockReq({key,body:{...valid,scenario},idempotencyKey:'test-'+scenario}),res);
      assert.equal(res.statusCode,http); assert.equal(res.payload.status,status); assert.equal(res.payload.code,code);
      assert.equal(res.payload.sandbox,true); assert.equal(res.payload.simulated,true); assert.equal(saved.value.scenario,scenario);
    }
  });
  handler._test.resetStore();
});
test('rejects unknown fields and malformed amounts',()=>{
  assert.equal(handler._test.validateBody({...valid,pin:'123456'}).error,'unknown_field');
  assert.equal(handler._test.validateBody({...valid,amount:0}).error,'invalid_amount');
});
test('rejects malformed phone values',()=>{
  assert.equal(handler._test.validateBody({...valid,phone:'+22370000000'}).error,'invalid_phone');
});
test('rejects unapproved CORS origins',async()=>{
  const old=process.env.CORS_ORIGINS; process.env.CORS_ORIGINS='https://allowed.example';
  try {const res=mockRes();await handler(mockReq({key,body:valid,origin:'https://evil.example'}),res);assert.equal(res.statusCode,403);}
  finally {if(old===undefined)delete process.env.CORS_ORIGINS;else process.env.CORS_ORIGINS=old;}
});
test('rejects methods other than GET and POST',async()=>{
  const res=mockRes();await handler(mockReq({method:'PUT'}),res);assert.equal(res.statusCode,405);
});
test('rejects declared request bodies larger than 16 KB',async()=>{
  await withKey(async()=>{const res=mockRes();await handler(mockReq({key,body:valid,contentLength:String(16*1024+1)}),res);assert.equal(res.statusCode,413);});
});
test('validates idempotency key format',async()=>{
  await withKey(async()=>{const res=mockRes();await handler(mockReq({key,body:valid,idempotencyKey:'bad key'}),res);assert.equal(res.statusCode,400);assert.equal(res.payload.error,'invalid_idempotency_key');});
});
test('returns 503 without silently simulating when database configuration is absent',async()=>{
  await withKey(async()=>{
    const old=process.env.DATABASE_URL;delete process.env.DATABASE_URL;
    try {const res=mockRes();await handler(mockReq({key,body:valid,idempotencyKey:'db-down'}),res);assert.equal(res.statusCode,503);assert.equal(res.payload.error,'storage_unavailable');}
    finally {if(old!==undefined)process.env.DATABASE_URL=old;}
  });
  handler._test.resetStore();
});


function fakePgPool() {
  const idem = new Map();
  let paymentCount = 0;
  const client = {
    async query(sql, params = []) {
      const q = sql.replace(/\\s+/g, ' ').trim();
      if (q === 'BEGIN' || q === 'COMMIT' || q === 'ROLLBACK' || q.startsWith('SELECT pg_advisory_xact_lock')) return { rows: [] };
      if (q.startsWith('DELETE FROM public.idapay_request_idempotency')) return { rows: [] };
      if (q.startsWith('SELECT request_hash')) {
        const row = idem.get(params[0].toString('hex') + ':' + params[1]);
        return { rows: row ? [{ request_hash: row.request_hash, response_status: row.response_status, response_body: row.response_body, state: row.state }] : [] };
      }
      if (q.startsWith('INSERT INTO public.idapay_request_idempotency')) {
        idem.set(params[0].toString('hex') + ':' + params[1], { request_hash: params[2], state: 'processing' });
        return { rows: [] };
      }
      if (q.startsWith('INSERT INTO public.idapay_payment_transactions')) {
        paymentCount += 1;
        return { rows: [{ id: paymentCount }] };
      }
      if (q.startsWith('UPDATE public.idapay_request_idempotency')) {
        const row = idem.get(params[0].toString('hex') + ':' + params[1]);
        Object.assign(row, { transaction_id: params[2], response_status: params[3], response_body: params[4], state: 'completed' });
        return { rows: [] };
      }
      throw new Error('Unexpected SQL in idempotency test: ' + q);
    },
    release() {}
  };
  return { async connect() { return client; }, get paymentCount() { return paymentCount; } };
}

test('same idempotency key and same payload replay the original persisted response', async () => {
  const db = fakePgPool();
  const first = await handler._test.persistPayment(db, key, valid, 'same-request');
  const second = await handler._test.persistPayment(db, key, valid, 'same-request');
  assert.equal(first.status, 201);
  assert.equal(first.replayed, false);
  assert.equal(second.status, 201);
  assert.equal(second.replayed, true);
  assert.equal(second.body.id, first.body.id);
  assert.equal(db.paymentCount, 1);
});

test('same idempotency key with a different payload returns conflict without another payment', async () => {
  const db = fakePgPool();
  await handler._test.persistPayment(db, key, valid, 'conflicting-request');
  const conflict = await handler._test.persistPayment(db, key, { ...valid, amount: 2500 }, 'conflicting-request');
  assert.equal(conflict.status, 409);
  assert.equal(conflict.body.error, 'idempotency_conflict');
  assert.equal(db.paymentCount, 1);
});


test('paginates transaction history using the API key fingerprint only', async () => {
  let received;
  const pool = { async query(sql, params) {
    received = { sql, params };
    return { rows: [{ id: 'pay_test_1', amount: 1500, status: 'succeeded', sandbox: true, simulated: true }] };
  }};
  const rows = await handler._test.listPayments(pool, key, 10, 20);
  assert.equal(rows.length, 1);
  assert.match(received.sql, /WHERE api_key_fingerprint=\$1/);
  assert.deepEqual(received.params.slice(1), [10, 20]);
  assert.equal(received.params[0].length, 32);
  assert.equal(received.sql.includes('phone'), false);
});

test('validates transaction history pagination bounds', () => {
  assert.deepEqual(handler._test.paginationFromRequest({ query: {} }), { limit: 25, offset: 0 });
  assert.deepEqual(handler._test.paginationFromRequest({ query: { limit: '100', offset: '50' } }), { limit: 100, offset: 50 });
  assert.equal(handler._test.paginationFromRequest({ query: { limit: '101' } }), null);
  assert.equal(handler._test.paginationFromRequest({ query: { offset: '-1' } }), null);
  assert.equal(handler._test.paginationFromRequest({ query: { limit: '1.5' } }), null);
});
