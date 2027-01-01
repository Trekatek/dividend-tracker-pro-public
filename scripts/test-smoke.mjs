import {readFile} from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';
import {smokeConfig,runSmoke,assertMarket} from './smoke.mjs';
import {instruments} from '../src/sparcero.mjs';
const expectedVersion=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8')).version;
const config=smokeConfig({SMOKE_BASE_URL:'https://test.example.invalid/',SMOKE_EXPECTED_VERSION:expectedVersion,SMOKE_ACCESS_JWT:'abc.def.ghi'});
const body=()=>({source:'Sparcero',from:'2026-12-01',to:'2026-12-30',series:Object.fromEntries(Object.entries(instruments).map(([id,mic])=>[id,{mic,currency:'EUR',points:[{date:'2026-12-30',close:12.34}]}])),errors:{}});
const html=version=>new Response('<h1>Dividend Tracker Pro <small>'+version+'</small></h1><button id="accountButton"></button>',{headers:{'Content-Type':'text/html'}});
const quiet=()=>{};
function mock({denied=401,version=expectedVersion,market=()=>Response.json(body())}={}){
  return async(url,options)=>{
    assert.equal(url.origin,config.base);
    assert.equal(options.redirect,'manual');
    assert.equal(options.method,'GET');
    if(!options.headers.Cookie)return new Response(null,{status:denied});
    assert.equal(options.headers.Cookie,'CF_Authorization='+config.jwt);
    return url.pathname==='/'?html(version):market();
  };
}
test('smoke checks reject unauthenticated API then verify authenticated HTML and full market',async()=>{
  for(const denied of [401,403])await runSmoke(config,mock({denied}),quiet);
});
test('public endpoint or redirect is not accepted as authentication denial',async()=>{
  for(const denied of [200,302,404,500])await assert.rejects(runSmoke(config,mock({denied}),quiet),/expected 401\/403/);
});
test('wrong version or login HTML cannot pass',async()=>{
  await assert.rejects(runSmoke(config,mock({version:expectedVersion==='0.0.0'?'0.0.1':'0.0.0'}),quiet),/version does not match/);
  await assert.rejects(runSmoke(config,async(url,o)=>o.headers.Cookie?new Response('login',{status:302}):new Response(null,{status:403}),quiet),/HTML unavailable/);
});
test('market must be authenticated, JSON, complete and structurally usable',async()=>{
  for(const status of [401,403,429,502,503])await assert.rejects(runSmoke(config,mock({market:()=>new Response(null,{status})}),quiet),/market unavailable/);
  await assert.rejects(runSmoke(config,mock({market:()=>new Response('{',{headers:{'Content-Type':'application/json'}})}),quiet),/invalid JSON/);
  const partial=body();delete partial.series[Object.keys(instruments)[0]];assert.throws(()=>assertMarket(partial),/incomplete/);
  const bad=body();bad.series[Object.keys(instruments)[0]].points[0].close='12';assert.throws(()=>assertMarket(bad),/invalid closing/);
  const errors=body();errors.errors[Object.keys(instruments)[0]]='HTTP 503';assert.throws(()=>assertMarket(errors),/incomplete/);
});
test('configuration fails closed and never accepts insecure or redirected credentials',()=>{
  for(const url of ['http://test.example.invalid','https://user:pass@test.example.invalid','https://test.example.invalid/path','https://test.example.invalid/?x=1'])
    assert.throws(()=>smokeConfig({SMOKE_BASE_URL:url,SMOKE_ACCESS_JWT:'abc.def.ghi'}),/HTTPS origin/);
  assert.throws(()=>smokeConfig({SMOKE_BASE_URL:config.base}),/JWT/);
  assert.throws(()=>smokeConfig({SMOKE_BASE_URL:config.base,SMOKE_ACCESS_JWT:'abc; x=y'}),/JWT/);
});

test('smoke defaults to the package version',()=>{
  assert.equal(smokeConfig({SMOKE_BASE_URL:config.base,SMOKE_ACCESS_JWT:config.jwt}).version,expectedVersion);
});
