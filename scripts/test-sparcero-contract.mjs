import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {assertHistoryContract,normalizeHistory,marketHistory,instruments,ProviderContractError} from '../src/sparcero.mjs';

const fixture=async name=>JSON.parse(await readFile(new URL('./fixtures/sparcero/'+name+'.json',import.meta.url),'utf8'));
const valid=await fixture('eod-eur'),empty=await fixture('eod-empty'),incompatible=await fixture('eod-incompatible');
const now=new Date('2026-12-31T12:00:00Z'),from='2025-12-30',to='2026-12-30';
const env={SPARCERO_API_KEY:'synthetic-not-a-secret'};
const expected=[{date:'2026-12-29',close:12.5},{date:'2026-12-30',close:12.3456}];

test('synthetic EUR contract: dates, decimal number/string, unit EUR per share, no scaling, complete sessions only',()=>{
  assert.equal(assertHistoryContract(valid),valid);
  assert.deepEqual(normalizeHistory(valid,from,to),expected);
  assert.deepEqual(normalizeHistory(empty,from,to),[]);
  assert.deepEqual(normalizeHistory({EUR:{'2026-12-30':{incomplete:true}}},from,to),[]);
});
test('incompatible schema rejected even when HTTP would be 200',async()=>{
  for(const {label,payload} of incompatible){
    assert.throws(()=>normalizeHistory(payload,from,to),ProviderContractError,label);
    const result=await marketHistory(env,async()=>Response.json(payload),now);
    assert.equal(result.status,502,label);
    assert.deepEqual(result.body.series,{},label);
    assert.deepEqual(Object.values(result.body.errors),Object.keys(instruments).map(()=> 'Unexpected provider response format'),label);
  }
});
test('reject invalid close types, nonpositive and nonfinite numbers, malformed dates and incomplete flag',()=>{
  for(const c of [undefined,null,true,false,[],{},'', '12,34',' 12','1e2',0,-1,Infinity,NaN,'0','-1']){
    assert.throws(()=>assertHistoryContract({EUR:{'2026-12-30':{c}}}),ProviderContractError);
  }
  for(const incomplete of [null,0,1,'true',{},[]])
    assert.throws(()=>assertHistoryContract({EUR:{'2026-12-30':{c:12,incomplete}}}),ProviderContractError);
  for(const value of [null,[],{}, {EUR:null},{EUR:[]},{EUR:{'2026-12-30':null}}])
    assert.throws(()=>assertHistoryContract(value),ProviderContractError);
});
test('provider request and normalized response contract for all configured ISINs',async()=>{
  const seen=new Set();
  const result=await marketHistory(env,async(url,options)=>{
    const u=new URL(url),isin=u.searchParams.get('isin');
    assert.equal(u.origin,'https://mifid.sparcero.com');
    assert.equal(u.pathname,'/api/1.0/cgi/eod/');
    assert.equal(u.searchParams.get('operatingVenue'),instruments[isin]);
    assert.equal(u.searchParams.get('from'),from);
    assert.equal(u.searchParams.get('to'),to);
    assert.equal(options.headers.Authorization,'Bearer '+env.SPARCERO_API_KEY);
    assert.equal(options.redirect,'error');
    seen.add(isin);
    return Response.json(valid);
  },now);
  assert.deepEqual([...seen].sort(),Object.keys(instruments).sort());
  assert.equal(result.status,200);
  assert.deepEqual(result.body,{source:'Sparcero',from,to,series:Object.fromEntries(Object.entries(instruments).map(([id,mic])=>[id,{mic,currency:'EUR',points:expected}])),errors:{}});
});
test('partial provider failure isolated; no incompatible series exposed; empty and HTTP errors distinct',async()=>{
  const ids=Object.keys(instruments);
  const result=await marketHistory(env,async url=>{
    const id=new URL(url).searchParams.get('isin');
    if(id===ids[0])return Response.json(incompatible[0].payload);
    if(id===ids[1])return Response.json(empty);
    if(id===ids[2])return new Response('unavailable',{status:503});
    return Response.json(valid);
  },now);
  assert.equal(result.status,200);
  assert.deepEqual(Object.keys(result.body.series).sort(),ids.slice(3).sort());
  assert.deepEqual(result.body.errors,{[ids[0]]:'Unexpected provider response format',[ids[1]]:'No complete EUR prices',[ids[2]]:'HTTP 503'});
});

test('magnitude quarantine: inclusive limits, no rescaling, no contaminated suffix',async()=>{
 const raw=values=>({EUR:Object.fromEntries(values.map((c,i)=>['2026-12-'+(26+i),{c}]))});
 for(const [values,suspicious] of [[[10,100,101],true],[[10,99],false],[[10,1],true],[[1000,1100,1200],false]]){
  const result=await marketHistory(env,async()=>Response.json(raw(values)),now);
  assert.equal(result.status,200);
  assert.deepEqual(result.body.errors,{});
  for(const id of Object.keys(instruments)){
   if(suspicious){assert.equal(result.body.series[id],undefined);const s=result.body.suspect[id];assert.equal(s.referenceClose,values[0]);assert.equal(s.observedClose,values[1]);assert.deepEqual(s.trustedPoints.map(p=>p.close),values.slice(0,1));assert.deepEqual(s.candidatePoints.map(p=>p.close),values.slice(1));}
   else assert.deepEqual(result.body.series[id].points.map(p=>p.close),values);
  }
 }
});
