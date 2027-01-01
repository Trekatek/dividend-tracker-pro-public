import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {instruments} from '../src/sparcero.mjs';

const defaultVersion=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8')).version;
const fail=message=>{throw new Error(message)};
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const validDate=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;

export function smokeConfig(env=process.env){
  if(!env.SMOKE_BASE_URL)fail('SMOKE_BASE_URL is required');
  let base;
  try{base=new URL(env.SMOKE_BASE_URL)}catch{fail('Invalid SMOKE_BASE_URL')}
  if(base.protocol!=='https:'||base.username||base.password||base.pathname!=='/'||base.search||base.hash)
    fail('SMOKE_BASE_URL must be an HTTPS origin without credentials, path, query or fragment');
  const version=env.SMOKE_EXPECTED_VERSION??defaultVersion;
  if(!/^\d+\.\d+\.\d+$/.test(version))fail('Invalid expected version');
  const jwt=env.SMOKE_ACCESS_JWT;
  if(!jwt||jwt.length>16384||!/^[-_A-Za-z0-9]+\.[-_A-Za-z0-9]+\.[-_A-Za-z0-9]+$/.test(jwt))
    fail('SMOKE_ACCESS_JWT must be a short-lived authorized Access JWT');
  return {base:base.origin,version,jwt};
}
export function assertMarket(body){
  if(!record(body)||body.source!=='Sparcero'||!validDate(body.from)||!validDate(body.to)||body.from>body.to||!record(body.series)||!record(body.errors))
    fail('Market endpoint returned an incompatible response');
  // A smoke test must not turn a degraded, partial provider response into a pass.
  if(Object.keys(body.errors).length||Object.keys(body.series).length!==Object.keys(instruments).length)
    fail('Market endpoint returned incomplete instrument coverage');
  for(const [isin,mic] of Object.entries(instruments)){
    const s=body.series[isin];
    if(!record(s)||s.mic!==mic||s.currency!=='EUR'||!Array.isArray(s.points)||!s.points.length)
      fail('Market endpoint returned an invalid instrument series');
    let previous='';
    for(const q of s.points){
      if(!record(q)||!validDate(q.date)||q.date<body.from||q.date>body.to||q.date<=previous||typeof q.close!=='number'||!Number.isFinite(q.close)||q.close<=0)
        fail('Market endpoint returned an invalid closing price');
      previous=q.date;
    }
  }
}
export async function runSmoke({base,version,jwt},fetcher=fetch,log=console.log){
  const request=async(path,authenticated=false)=>{
    const headers={'Cache-Control':'no-cache'};
    if(authenticated)headers.Cookie='CF_Authorization='+jwt;
    try{return await fetcher(new URL(path,base),{method:'GET',headers,redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(25000)})}
    catch{fail('Network or timeout failure: '+path)}
  };
  for(const path of ['/api/account','/api/market-history']){
    const r=await request(path);
    await r.body?.cancel();
    if(![401,403].includes(r.status))fail('Unauthenticated '+path+' returned HTTP '+r.status+'; expected 401/403');
    log('PASS unauthenticated '+path+' rejected (HTTP '+r.status+')');
  }
  const html=await request('/',true);
  if(html.status!==200||!html.headers.get('content-type')?.includes('text/html')){
    await html.body?.cancel();fail('Authenticated HTML unavailable (HTTP '+html.status+')');
  }
  const text=await html.text();
  const heading=text.match(/<h1\b[^>]*>\s*Dividend Tracker Pro\s*<small>\s*(\d+\.\d+\.\d+)\s*<\/small>\s*<\/h1>/i);
  if(!heading||heading[1]!==version||!text.includes('id="accountButton"'))fail('Published HTML version does not match expected '+version);
  log('PASS authenticated HTML version '+version);
  const market=await request('/api/market-history',true);
  if(market.status!==200||!market.headers.get('content-type')?.includes('application/json')){
    await market.body?.cancel();fail('Authenticated market unavailable (HTTP '+market.status+')');
  }
  let body;
  try{body=await market.json()}catch{fail('Market endpoint returned invalid JSON')}
  assertMarket(body);
  log('PASS authenticated market: all configured EUR series available');
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{await runSmoke(smokeConfig());console.log('Smoke test passed.')}
  catch(error){console.error('Smoke test failed: '+error.message);process.exitCode=1}
}
