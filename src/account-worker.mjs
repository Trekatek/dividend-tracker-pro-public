import {verifyAccess,json,isAPI} from './access.mjs';
import {validEnvelope,MAX_BYTES} from '../public/js/sync-envelope.js';
const BODY_LIMIT=MAX_BYTES+1024;
const versionOK=x=>x===null||typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
async function digest(s){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('')}
async function readBounded(body,limit){
  if(!body)throw Error('invalid');
  const reader=body.getReader(),chunks=[];let size=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){await reader.cancel();throw Error('oversize')}chunks.push(value)}}
  finally{reader.releaseLock()}
  const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.byteLength}
  return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
}
const enabled=env=>env.ENCRYPTED_SYNC_ENABLED==='true'&&!!env.PORTFOLIO&&!!env.SYNC_LIMITER;
export function createAccount({authenticate=verifyAccess}={}){
  return {async fetch(request,env){
    const url=new URL(request.url);
    if(!isAPI(url.pathname))return env.ASSETS.fetch(request);
    const access=await authenticate(request,env);
    if(access.reason!=='ok')return json({error:'Unauthorized'},401);
    if(url.pathname==='/api/account'){
      if(request.method!=='GET')return json({error:'Method not allowed'},405,{Allow:'GET'});
      const {email,name}=access.user;
      return json({email,name,syncAvailable:enabled(env),syncProtocol:1});
    }
    if(url.pathname!=='/api/portfolio')return json({error:'Not found'},404);
    if(!enabled(env))return json({error:'Synchronization disabled'},503);
    if(!['GET','PUT'].includes(request.method))return json({error:'Method not allowed'},405,{Allow:'GET, PUT'});
    try{
      const key='encrypted-v1/'+await digest(JSON.stringify([access.user.issuer,access.user.sub]));
      if(!(await env.SYNC_LIMITER.limit({key})).success)return json({error:'Too many requests'},429,{'Retry-After':'60'});
      if(request.method==='GET'){
        const object=await env.PORTFOLIO.get(key);
        if(!object)return json({version:null,envelope:null});
        if(object.size>BODY_LIMIT)return json({error:'Stored copy invalid'},502);
        const raw=await readBounded(object.body,BODY_LIMIT);
        const envelope=JSON.parse(raw);
        if(!validEnvelope(envelope))return json({error:'Stored copy invalid'},502);
        return json({version:await digest(object.etag),envelope});
      }
      if(request.headers.get('Origin')!==url.origin||request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase()!=='application/json')return json({error:'Forbidden'},403);
      if(Number(request.headers.get('Content-Length'))>BODY_LIMIT)return json({error:'Too large'},413);
      let input;
      try{input=JSON.parse(await readBounded(request.body,BODY_LIMIT))}catch(e){return json({error:'Invalid body'},e.message==='oversize'?413:400)}
      if(!input||typeof input!=='object'||Object.keys(input).sort().join(',')!=='envelope,version'||!versionOK(input.version)||!validEnvelope(input.envelope))return json({error:'Invalid encrypted copy'},400);
      const old=await env.PORTFOLIO.head(key);
      if((old?await digest(old.etag):null)!==input.version)return json({error:'Version conflict'},409);
      const saved=await env.PORTFOLIO.put(key,JSON.stringify(input.envelope),{onlyIf:old?{etagMatches:old.etag}:{etagDoesNotMatch:'*'},httpMetadata:{contentType:'application/json'}});
      if(!saved)return json({error:'Version conflict'},409);
      return json({version:await digest(saved.etag)});
    }catch{return json({error:'Storage unavailable'},503)}
  }};
}
export default createAccount();
