import test from 'node:test';
import assert from 'node:assert/strict';
import {encryptSync,decryptSync,validEnvelope} from '../public/js/sync-crypto.js';
import {createRuntime} from '../src/runtime-worker.mjs';
const password='synthetic-test-password';
const snapshot={p:[],d:[],t:[],h:[],schemaVersion:1};
test('encrypted snapshot authenticates contents and rejects wrong passwords',async()=>{
  const a=await encryptSync(snapshot,password),b=await encryptSync(snapshot,password);
  assert.ok(validEnvelope(a));assert.notEqual(a.ciphertext,b.ciphertext);
  assert.deepEqual(await decryptSync(a,password),snapshot);
  await assert.rejects(decryptSync(a,'incorrect-password'));
  const damaged={...a,ciphertext:(a.ciphertext[0]==='A'?'B':'A')+a.ciphertext.slice(1)};
  await assert.rejects(decryptSync(damaged,password));
  await assert.rejects(decryptSync({...a,snapshot},password));
  await assert.rejects(encryptSync({p:[],d:[]},'short'));
});
test('encrypted storage is disabled by default, isolated and conflict-safe',async()=>{
  const items=new Map();let sequence=0,limited=false;
  const PORTFOLIO={
    async get(k){const x=items.get(k);return x?{...x,size:new TextEncoder().encode(x.raw).length,body:new Response(x.raw).body}:null},
    async head(k){return items.get(k)||null},
    async put(k,raw,{onlyIf}){const old=items.get(k);if(old?onlyIf.etagMatches!==old.etag:onlyIf.etagDoesNotMatch!=='*')return null;const item={raw,etag:String(++sequence).padStart(32,'0')};items.set(k,item);return item}
  };
  const authenticate=async r=>{const sub=r.headers.get('x-test-user');return sub?{reason:'ok',user:{issuer:'https://test.cloudflareaccess.com',sub,email:sub+'@example.invalid',name:sub}}:{reason:'token_missing'}};
  const worker=createRuntime({authenticate}),env={PORTFOLIO,ENCRYPTED_SYNC_ENABLED:'true',SYNC_LIMITER:{limit:async()=>({success:!limited})}};
  const call=(user,method='GET',body,origin='https://app.example.invalid',e=env,path='/api/portfolio')=>worker.fetch(new Request('https://app.example.invalid'+path,{method,headers:{...(user?{'x-test-user':user}:{}),Origin:origin,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})}),e);
  assert.equal((await call(null)).status,401);
  assert.equal((await call('a','GET',undefined,undefined,{...env,ENCRYPTED_SYNC_ENABLED:'false'})).status,503);
  assert.equal((await (await call('a','GET',undefined,undefined,env,'/api/account')).json()).syncAvailable,true);
  assert.equal((await call('a','GET',undefined,undefined,{...env,SYNC_LIMITER:null})).status,503);
  const envelope=await encryptSync(snapshot,password);
  assert.equal((await call('a','PUT',{version:null,snapshot})).status,400);
  assert.equal((await call('a','PUT',{version:null,envelope},'https://evil.example')).status,403);
  const first=await call('a','PUT',{version:null,envelope});assert.equal(first.status,200);const {version}=await first.json();
  assert.equal(items.size,1);assert.deepEqual(JSON.parse([...items.values()][0].raw),envelope);
  assert.deepEqual(await (await call('b')).json(),{version:null,envelope:null});
  assert.deepEqual(await (await call('a')).json(),{version,envelope});
  assert.equal((await call('a','PUT',{version:null,envelope})).status,409);
  const fresh=await encryptSync(snapshot,password);
  const concurrent=await Promise.all([call('a','PUT',{version,envelope:fresh}),call('a','PUT',{version,envelope})]);
  assert.deepEqual(concurrent.map(r=>r.status).sort(),[200,409]);
  limited=true;assert.equal((await call('a')).status,429);
});
