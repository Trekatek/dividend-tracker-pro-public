import {createRemoteJWKSet,jwtVerify} from 'jose';

const keys=new Map();
function remoteKey(origin){
  if(!keys.has(origin)) keys.set(origin,createRemoteJWKSet(new URL(origin+'/cdn-cgi/access/certs'),{timeoutDuration:5000}));
  return keys.get(origin);
}
// The optional key resolver is for offline cryptographic tests, never request input.
export async function verifyAccess(request,env,keyResolver=remoteKey){
  const issuer=typeof env.ACCESS_ISSUER==='string'?env.ACCESS_ISSUER.trim():'';
  const audience=typeof env.ACCESS_AUD==='string'?env.ACCESS_AUD.trim():'';
  if(!issuer)return {reason:'issuer_missing'};
  if(!audience)return {reason:'audience_missing'};
  let url;
  try{url=new URL(issuer.includes('://')?issuer:'https://'+issuer)}catch{return {reason:'issuer_invalid'}}
  if(url.protocol!=='https:'||!url.hostname.endsWith('.cloudflareaccess.com')||url.username||url.password||url.port||url.pathname!=='/'||url.search||url.hash)return {reason:'issuer_invalid'};
  const token=request.headers.get('Cf-Access-Jwt-Assertion');
  if(!token)return {reason:'token_missing'};
  if(token.length>16384)return {reason:'token_invalid'};
  try{
    const {payload}=await jwtVerify(token,keyResolver(url.origin),{issuer:url.origin,audience,algorithms:['RS256'],requiredClaims:['exp','sub','email']});
    if(typeof payload.sub!=='string'||!payload.sub.trim()||typeof payload.email!=='string'||!payload.email.trim())return {reason:'identity_invalid'};
    return {reason:'ok',user:{issuer:url.origin,sub:payload.sub,email:payload.email,name:typeof payload.name==='string'?payload.name:payload.email}};
  }catch(e){
    if(e?.claim==='aud')return {reason:'audience_mismatch'};
    if(e?.claim==='iss')return {reason:'issuer_mismatch'};
    if(e?.code==='ERR_JWT_EXPIRED')return {reason:'token_expired'};
    return {reason:'token_invalid'};
  }
}
export const json=(body,status=200,extra={})=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',...extra}});
export const isAPI=path=>path==='/api'||path.startsWith('/api/');
