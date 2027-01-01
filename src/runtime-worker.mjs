import {verifyAccess,json,isAPI} from './access.mjs';
import {createAccount} from './account-worker.mjs';
import {marketHistory,instruments} from './sparcero.mjs';

export function createRuntime({authenticate=verifyAccess,loadMarket=marketHistory,clock=Date.now}={}){
  let cached=null;
  const trusted={};
  const account=createAccount({authenticate});
  return {async fetch(request,env){
    const url=new URL(request.url);
    if(!isAPI(url.pathname))return env.ASSETS.fetch(request);
    if(['/api/account','/api/portfolio'].includes(url.pathname))return account.fetch(request,env);
    if(url.pathname!=='/api/market-history')return json({error:'Not found'},404);
    if(request.method!=='GET')return json({error:'Method not allowed'},405,{Allow:'GET'});
    const access=await authenticate(request,env);
    if(access.reason!=='ok')return json({error:'Unauthorized',reason:access.reason},401);
    try{
      // The binding is mandatory: a missing or failed limiter must not bypass the quota.
      if(!env.MARKET_LIMITER)return json({error:'Market data unavailable'},503);
      const key=JSON.stringify([access.user.issuer,access.user.sub]);
      const {success}=await env.MARKET_LIMITER.limit({key});
      if(!success)return json({error:'Too many requests'},429,{'Retry-After':'60'});
      if(!env.SPARCERO_API_KEY)return json({error:'Market data not configured'},503);
      if(cached&&clock()-cached.at<cached.ttl)return json(cached.body);
      const result=await loadMarket(env);
      if(result.status===200){
        for(const [id,v] of Object.entries(result.body.series))if(Array.isArray(v.points))trusted[id]=v;
        for(const [id,v] of Object.entries(result.body.suspect||{}))if(trusted[id])v.previousTrusted=trusted[id].points;
        const full=!Object.keys(result.body.suspect||{}).length&&Object.keys(result.body.series).length===Object.keys(instruments).length;
        cached={at:clock(),ttl:full?3600000:300000,body:result.body};
      }
      return json(result.body,result.status);
    }catch{return json({error:'Market data unavailable'},502)}
  }};
}
export default createRuntime();
