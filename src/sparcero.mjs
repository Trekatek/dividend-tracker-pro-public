import {inspectHistoryMagnitude} from '../public/js/market-sanity.js';
export const instruments=Object.freeze({'IE00B8GKDB10':'XETR','NL0011683594':'XETR','IE00BZ56RN96':'XETR','ES0144580Y14':'BMEX','ES0184262212':'BMEX'});
const MAX_RESPONSE_BYTES=2000000;
function validDate(date){return /^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(Date.parse(date))&&new Date(date).toISOString().slice(0,10)===date}
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const validClose=value=>(typeof value==='number'||typeof value==='string'&&/^\d+(?:\.\d+)?$/.test(value))&&Number.isFinite(Number(value))&&Number(value)>0;
export class ProviderContractError extends Error {
  constructor(){super('Unexpected provider response format');this.name='ProviderContractError'}
}
// The accepted EUR EOD contract. Extra fields are ignored; changed required fields
// must not silently turn into missing prices or partial, apparently valid history.
export function assertHistoryContract(raw){
  if(!record(raw)||!Object.hasOwn(raw,'EUR')||!record(raw.EUR))throw new ProviderContractError();
  for(const [date,row] of Object.entries(raw.EUR)){
    if(!validDate(date)||!record(row))throw new ProviderContractError();
    if(Object.hasOwn(row,'incomplete')&&typeof row.incomplete!=='boolean')throw new ProviderContractError();
    // Incomplete sessions may lack a closing price; they are never consumed.
    if(row.incomplete===true)continue;
    if(!Object.hasOwn(row,'c')||!validClose(row.c))throw new ProviderContractError();
  }
  return raw;
}
export function normalizeHistory(raw,from,to){
  assertHistoryContract(raw);
  return Object.entries(raw.EUR).filter(([date,row])=>date>=from&&date<=to&&row.incomplete!==true)
    .sort(([a],[b])=>a.localeCompare(b)).map(([date,row])=>({date,close:Number(row.c)}));
}
async function boundedJSON(response){
  const length=response.headers.get('Content-Length');
  if(length!==null&&Number(length)>MAX_RESPONSE_BYTES){await response.body?.cancel();throw Error('Response too large')}
  const reader=response.body?.getReader();
  if(!reader)throw Error('Missing response');
  const chunks=[];let size=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_RESPONSE_BYTES){await reader.cancel();throw Error('Response too large')}chunks.push(value)}}finally{reader.releaseLock()}
  const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength}
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
}
export async function marketHistory(env,fetcher=fetch,now=new Date(),timeout=()=>AbortSignal.timeout(10000)){
  if(!env.SPARCERO_API_KEY)return {status:503,body:{error:'Market data not configured'}};
  const to=new Date(now.getTime()-86400000).toISOString().slice(0,10),from=new Date(now.getTime()-366*86400000).toISOString().slice(0,10);
  const series={},errors={},suspect={};
  await Promise.all(Object.entries(instruments).map(async([isin,mic])=>{
    try{
      const url='https://mifid.sparcero.com/api/1.0/cgi/eod/?isin='+isin+'&operatingVenue='+mic+'&from='+from+'&to='+to;
      const r=await fetcher(url,{headers:{Authorization:'Bearer '+env.SPARCERO_API_KEY},signal:timeout(),redirect:'error'});
      if(!r.ok){errors[isin]='HTTP '+r.status;return}
      const points=normalizeHistory(await boundedJSON(r),from,to);
      if(!points.length){errors[isin]='No complete EUR prices';return}
      const anomaly=inspectHistoryMagnitude(points);
      if(anomaly){suspect[isin]={mic,currency:'EUR',...anomaly};return}
      series[isin]={mic,currency:'EUR',points};
    }catch(error){errors[isin]=error instanceof ProviderContractError?'Unexpected provider response format':'Connection unavailable'}
  }));
  return {status:Object.keys(series).length||Object.keys(suspect).length?200:502,body:{source:'Sparcero',from,to,series,errors,...(Object.keys(suspect).length?{suspect}:{})}};
}
