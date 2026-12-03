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
test('rejects methods other than POST',async()=>{
  const res=mockRes();await handler(mockReq({method:'GET'}),res);assert.equal(res.statusCode,405);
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
