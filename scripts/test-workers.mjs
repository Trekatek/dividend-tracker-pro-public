import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPair,SignJWT} from 'jose';
import {verifyAccess} from '../src/access.mjs';
import {createRuntime} from '../src/runtime-worker.mjs';
import {createAccount} from '../src/account-worker.mjs';
import {normalizeHistory,marketHistory,instruments} from '../src/sparcero.mjs';

const origin='https://test.cloudflareaccess.com',env={ACCESS_ISSUER:origin,ACCESS_AUD:'test-audience',SPARCERO_API_KEY:'synthetic'};
const pair=await generateKeyPair('RS256'),other=await generateKeyPair('RS256');
const token=(claims={},key=pair.privateKey)=>new SignJWT({iss:origin,aud:env.ACCESS_AUD,sub:'user-a',email:'a@example.invalid',exp:Math.floor(Date.now()/1000)+600,...claims}).setProtectedHeader({alg:'RS256'}).sign(key);
const request=(path='/api/market-history',jwt,method='GET')=>new Request('https://app.example.invalid'+path,{method,headers:jwt?{'Cf-Access-Jwt-Assertion':jwt}:{}});
const authenticate=(req,e)=>verifyAccess(req,e,()=>pair.publicKey);

test('JWT signature, issuer, audience, expiry and nonempty identity',async()=>{
  assert.equal((await authenticate(request(),env)).reason,'token_missing');
  assert.equal((await authenticate(request('/api/market-history',await token()),env)).reason,'ok');
  for(const [claims,reason] of [[{aud:'wrong'},'audience_mismatch'],[{iss:'https://other.cloudflareaccess.com'},'issuer_mismatch'],[{exp:1},'token_expired'],[{sub:''},'identity_invalid'],[{email:' '},'identity_invalid']]){
    assert.equal((await authenticate(request('/api/market-history',await token(claims)),env)).reason,reason);
  }
  assert.equal((await authenticate(request('/api/market-history',await token({},other.privateKey)),env)).reason,'token_invalid');
  assert.equal((await authenticate(new Request('https://app.example.invalid',{headers:{'Cf-Access-Authenticated-User-Email':'a@example.invalid'}}),env)).reason,'token_missing');
  assert.equal((await authenticate(request(),{...env,ACCESS_ISSUER:'https://evil.example'})).reason,'issuer_invalid');
});

test('API routes, authentication before cache, rate limit and partial cache expiry',async()=>{
  let now=0,calls=0,limit=true,assets=0,keys=[];
  const worker=createRuntime({authenticate,clock:()=>now,loadMarket:async()=>{calls++;return {status:200,body:{series:{one:{}},errors:{}}}}});
  const e={...env,ASSETS:{fetch:async()=>{assets++;return new Response('asset')}},MARKET_LIMITER:{limit:async({key})=>{keys.push(key);return {success:limit}}}};
  const jwt=await token();
  assert.equal((await worker.fetch(request('/api/unknown'),e)).status,404);
  assert.equal((await worker.fetch(request('/api'),e)).status,404);
  assert.equal(assets,0);
  assert.equal((await worker.fetch(request('/styles.css'),e)).status,200);
  assert.equal((await worker.fetch(request('/api/market-history',jwt,'POST'),e)).status,405);
  assert.equal((await worker.fetch(request(),e)).status,401);
  assert.equal(calls,0);
  const first=await worker.fetch(request('/api/market-history',jwt),e);
  assert.equal(first.status,200);assert.equal(first.headers.get('Cache-Control'),'private, no-store');
  assert.equal((await worker.fetch(request(),e)).status,401);
  assert.equal((await worker.fetch(request('/api/market-history',jwt),e)).status,200);assert.equal(calls,1);
  limit=false;assert.equal((await worker.fetch(request('/api/market-history',jwt),e)).status,429);
  limit=true;now=300001;assert.equal((await worker.fetch(request('/api/market-history',jwt),e)).status,200);assert.equal(calls,2);
  assert.equal((await worker.fetch(request('/api/market-history',jwt),{...e,MARKET_LIMITER:null})).status,503);
  await worker.fetch(request('/api/market-history',await token({sub:'user-b'})),e);
  assert.ok(keys.includes(JSON.stringify([origin,'user-a'])));assert.ok(keys.includes(JSON.stringify([origin,'user-b'])));
});

test('account synchronization stays fail closed even with storage binding',async()=>{
  let touches=0;
  const worker=createAccount({authenticate}),e={...env,PORTFOLIO:{get(){touches++},put(){touches++}}},jwt=await token();
  assert.equal((await worker.fetch(request('/api/portfolio'),e)).status,401);
  const account=await worker.fetch(request('/api/account',jwt),e);
  assert.equal((await account.json()).syncAvailable,false);
  for(const method of ['GET','PUT'])assert.equal((await worker.fetch(request('/api/portfolio',jwt,method),e)).status,503);
  assert.equal(touches,0);
});

test('provider validation and bounded responses',async()=>{
  assert.deepEqual(normalizeHistory({EUR:{'2026-02-28':{c:'12.34'},'2026-03-03':{c:4,incomplete:true}}},'2026-02-01','2026-03-31'),[{date:'2026-02-28',close:12.34}]);
  assert.throws(()=>normalizeHistory({EUR:{'2026-02-28':{c:'12.34'},'2026-03-01':{c:true}}},'2026-02-01','2026-03-31'),/Unexpected provider response format/);
  const now=new Date('2026-12-31T12:00:00Z');
  let calls=0;
  const result=await marketHistory(env,async(url,options)=>{calls++;assert.ok(url.startsWith('https://mifid.sparcero.com/'));assert.equal(options.redirect,'error');return Response.json({EUR:{'2026-12-30':{c:12}}})},now);
  assert.equal(result.status,200);assert.equal(calls,Object.keys(instruments).length);
  const oversized=await marketHistory(env,async()=>new Response('x'.repeat(2000001)),now);
  assert.equal(oversized.status,502);
  const broken=await marketHistory(env,async()=>{throw Error('SECRET')},now);
  assert.equal(broken.status,502);assert.ok(!JSON.stringify(broken).includes('SECRET'));
});

test('suspect response retains previous trusted closes and uses partial TTL',async()=>{
 let time=0,calls=0;const id='ES0144580Y14',point={date:'2026-12-29',close:13};
 const runtime=createRuntime({authenticate,clock:()=>time,loadMarket:async()=>{calls++;return calls===1?{status:200,body:{series:{[id]:{mic:'BMEX',currency:'EUR',points:[point]}},errors:{}}}:{status:200,body:{series:{},errors:{},suspect:{[id]:{reason:'magnitude_jump'}}}}}});
 const e={...env,MARKET_LIMITER:{limit:async()=>({success:true})}},jwt=await token();
 await runtime.fetch(request('/api/market-history',jwt),e);time=300001;
 const r=await runtime.fetch(request('/api/market-history',jwt),e),body=await r.json();assert.equal(r.status,200);assert.deepEqual(body.suspect[id].previousTrusted,[point]);assert.deepEqual(body.series,{});
 time+=299999;await runtime.fetch(request('/api/market-history',jwt),e);assert.equal(calls,2);
 time+=2;await runtime.fetch(request('/api/market-history',jwt),e);assert.equal(calls,3);
});
