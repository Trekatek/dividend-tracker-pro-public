import {data} from './state.js';
import {isSuspiciousMagnitude,inspectHistoryMagnitude,compareTrustedHistory} from './market-sanity.js';
import {sum,today,dateOK} from './shared.js';
import {commonClosingQuotes,displayPrice,marketValuationHistory} from './finance.js';
// Persist only allowlisted public market prices, never credentials, holdings or API responses.
const MARKET_KEY='dividend-pro-market-v1',VENUES={'IE00B8GKDB10':'XETR','NL0011683594':'XETR','IE00BZ56RN96':'XETR','ES0144580Y14':'BMEX','ES0184262212':'BMEX'};
const MAX_AGE=30*86400000;
function object(v){return v!==null&&typeof v==='object'&&!Array.isArray(v)}
function validClose(v){return typeof v==='number'&&Number.isFinite(v)&&v>0}
function stampOK(v){return Number.isFinite(v)&&v>0&&v<=Date.now()}
function cleanPoints(points){
 if(!Array.isArray(points)||points.length>400)return [];
 return [...new Map(points.filter(q=>dateOK(q?.date)&&q.date<=today()&&validClose(q.close)).map(q=>[q.date,{date:q.date,close:q.close}])).values()].sort((a,b)=>a.date.localeCompare(b.date));
}
function cleanSeries(v,mic,at){
 if(v?.mic!==mic||v.currency!=='EUR')return null;
 const points=cleanPoints(v.points),time=stampOK(v.at)?v.at:at;
 return points.length?{mic,currency:'EUR',points,at:time}:null;
}
function cleanDiagnostic(v,mic){
 if(v?.mic!==mic||v.currency!=='EUR'||v.reason!=='magnitude_jump'||!dateOK(v.date)||!dateOK(v.referenceDate)||v.referenceDate>v.date||v.date>today()||!validClose(v.referenceClose)||!validClose(v.observedClose)||!isSuspiciousMagnitude(v.referenceClose,v.observedClose))return null;
 const factor=v.observedClose/v.referenceClose;
 if(!Number.isFinite(factor))return null;
 return {mic,currency:'EUR',reason:'magnitude_jump',date:v.date,referenceDate:v.referenceDate,referenceClose:v.referenceClose,observedClose:v.observedClose,factor,
  candidatePoints:cleanPoints(v.candidatePoints).filter(p=>p.date>=v.date),trustedPoints:cleanPoints(v.trustedPoints).filter(p=>p.date<v.date)};
}
function sameEvent(a,b){return !!a&&!!b&&a.date===b.date&&a.referenceDate===b.referenceDate&&a.referenceClose===b.referenceClose&&a.observedClose===b.observedClose}
function cleanApproval(v,mic){
 const d=cleanDiagnostic(v,mic);
 return d&&stampOK(v.confirmedAt)?{mic,currency:'EUR',reason:d.reason,date:d.date,referenceDate:d.referenceDate,referenceClose:d.referenceClose,observedClose:d.observedClose,factor:d.factor,confirmedAt:v.confirmedAt}:null;
}
function cleanMarket(p,at=Date.now(),stored=false){
 if(p?.source!=='Sparcero'||!object(p.series))return null;
 const series={},suspect={},retained={},approvals={};
 for(const [id,mic] of Object.entries(VENUES)){
  const s=cleanSeries(p.series[id],mic,at),d=cleanDiagnostic(p.suspect?.[id],mic);
  if(d)suspect[id]=d;
  // A malformed explicit diagnostic must never turn into an accepted series.
  if(s&&!Object.hasOwn(p.suspect||{},id)&&(!stored||Date.now()-s.at<=MAX_AGE))series[id]=stored?s:{...s,at};
  if(stored){
   const old=cleanSeries(p.retained?.[id],mic,at);
   if(old&&Date.now()-old.at<=MAX_AGE)retained[id]=old;
   const approval=cleanApproval(p.approvals?.[id],mic);if(approval)approvals[id]=approval;
  }
 }
 return Object.keys(series).length||Object.keys(suspect).length||Object.keys(approvals).length?{source:'Sparcero',series,suspect,retained,approvals}:null;
}
function readCachedMarket(){try{
 const raw=localStorage.getItem(MARKET_KEY);if(!raw||raw.length>400000)return null;
 const v=JSON.parse(raw);if(!stampOK(v.at))return null;
 const payload=cleanMarket(v.payload,v.at,true);return payload?{payload,at:v.at}:null
}catch{return null}}
function saveCachedMarket(payload){try{localStorage.setItem(MARKET_KEY,JSON.stringify({payload,at:Date.now()}))}catch{}}
function eligibleCandidate(d){const points=d?.candidatePoints||[];return points.length&&points[0].date===d.date&&points[0].close===d.observedClose&&!inspectHistoryMagnitude(points)?points:null}
function diagnosticFor(v,d,points){return {mic:v.mic,currency:'EUR',...d,candidatePoints:points.filter(p=>p.date>=d.date),trustedPoints:(d.trustedPoints||[]).filter(p=>p.date<d.date)}}
function reconcileMarket(previous,incoming,at=Date.now()){
 const result={source:'Sparcero',series:{},suspect:{},retained:{},approvals:{...previous?.approvals}};
 for(const [id,mic] of Object.entries(VENUES)){
  const old=previous?.series?.[id]||previous?.retained?.[id],prior=previous?.suspect?.[id],approval=result.approvals[id];
  const trusted=old&&at-old.at<=MAX_AGE?old:null;
  let v=incoming.series[id],d=incoming.suspect[id];
  if(d&&sameEvent(d,approval)){
   const candidate=eligibleCandidate(d);
   if(candidate){v={mic,currency:'EUR',points:candidate,at};d=null}
  }
  if(v&&approval){v={...v,points:v.points.filter(p=>p.date>=approval.date)};if(!v.points.length)v=null}
  if(v&&!d){
   const reference=trusted?.points|| (prior?[{date:prior.referenceDate,close:prior.referenceClose}]:[]);
   const anomaly=inspectHistoryMagnitude(v.points)||compareTrustedHistory(reference,v.points);
   if(anomaly)d=diagnosticFor(v,anomaly,v.points);
   else if(!prior||v.points.at(-1).date>=prior.date){result.series[id]={...v,at};continue}
  }
  if(d||prior){
   result.suspect[id]=d||prior;
   if(trusted)result.retained[id]=trusted;
   else if(!prior&&d?.trustedPoints?.length)result.retained[id]={mic,currency:'EUR',points:d.trustedPoints,at};
   continue;
  }
  // Missing/failed instruments do not become automatically accepted.
 }
 return result;
}
function canConfirmMarketEvent(id){return !!eligibleCandidate(marketPayload?.suspect?.[id])}
function confirmMarketEvent(id){
 if(marketBusy||!Object.hasOwn(VENUES,id)||!canConfirmMarketEvent(id))return false;
 const d=marketPayload.suspect[id],points=eligibleCandidate(d),at=Date.now();
 const approval=cleanApproval({...d,confirmedAt:at},VENUES[id]);if(!approval)return false;
 const next={...marketPayload,series:{...marketPayload.series,[id]:{mic:VENUES[id],currency:'EUR',points,at}},suspect:{...marketPayload.suspect},retained:{...marketPayload.retained},approvals:{...marketPayload.approvals,[id]:approval}};
 delete next.suspect[id];delete next.retained[id];setMarketPayload(next);saveCachedMarket(next);
 marketNotice='Nueva escala confirmada localmente.';render();return true;
}
let chartMode='cost';
let marketPayload=null,marketBusy=false,marketNotice='',marketCached=false;
function closingQuotes(){return commonClosingQuotes(data.p,marketPayload,today(),data.t)}
function displayedPortfolioValue(quotes=closingQuotes()){return sum(data.p,p=>p.qty*displayPrice(p,quotes))}
let lastMarketAttempt=0,marketLoadedAt=null;
function maybeLoadMarket(){if(!navigator.onLine||!data.p.some(p=>p.qty>0)||marketBusy||Date.now()-lastMarketAttempt<3600000&&lastMarketAttempt!==0)return;loadMarketHistory(true)}
async function loadMarketHistory(automatic=false){if(!navigator.onLine){marketNotice='Sin conexión. Se muestran los datos locales disponibles.';render();return}if(marketBusy)return;lastMarketAttempt=Date.now();marketBusy=true;marketNotice='Consultando cotizaciones…';render();try{const r=await fetch('/api/market-history',{credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)});if(r.status===401||r.status===403){let reason='';try{reason=(await r.json()).reason}catch{}const messages={issuer_missing:'Falta ACCESS_ISSUER en Producción.',audience_missing:'Falta ACCESS_AUD en Producción.',issuer_invalid:'ACCESS_ISSUER no es un dominio válido de Cloudflare Access.',token_missing:'Cloudflare no está enviando el token de Access al Worker. Revisa la protección del dominio y la ruta /api/*.',audience_mismatch:'ACCESS_AUD no coincide con la aplicación de Access que protege este dominio.',issuer_mismatch:'ACCESS_ISSUER no coincide con el equipo de Access del token.',token_expired:'Sesión de Access caducada. Vuelve a iniciar sesión.',identity_invalid:'La identidad de Access no es válida.',token_invalid:'No se pudo verificar la firma del token de Access.'};marketNotice=Object.hasOwn(messages,reason)?messages[reason]:'Acceso no verificado. Revisa las variables de Cloudflare Access.';return}if(r.status===503)throw Error('Proveedor sin configurar. Revisa SPARCERO_API_KEY.');if(!r.ok||!r.headers.get('content-type')?.includes('application/json'))throw Error('No se pudieron consultar los cierres de mercado.');const p=await r.json();if(p?.source!=='Sparcero'||!p.series||typeof p.series!=='object')throw Error('Respuesta de mercado no válida.');const incoming=cleanMarket(p);if(!incoming)throw Error('Respuesta de mercado no válida.');const cleaned=reconcileMarket(marketPayload,incoming);setMarketPayload(cleaned);saveCachedMarket(cleaned);marketCached=false;marketLoadedAt=new Date();const result=marketValuationHistory(data.t,data.p,cleaned,today());if(result.points.length>=2){if(!automatic||chartMode==='cost')chartMode='market';marketNotice='Cierres de mercado cargados.'}else{marketNotice=result.invalid?'El historial de operaciones no permite reconstruir la cartera.':'No hay suficientes sesiones completas para representar la cartera.'}}catch(e){marketNotice=typeof e.message==='string'&&['Acceso no verificado. Revisa las variables de Cloudflare Access.','Proveedor sin configurar. Revisa SPARCERO_API_KEY.','No se pudieron consultar los cierres de mercado.','Respuesta de mercado no válida.'].includes(e.message)?e.message:'No se pudieron consultar los cierres de mercado.'}finally{marketBusy=false;render()}}
let render;
function initMarket(renderView){render=renderView;const cached=readCachedMarket();if(cached){marketPayload=cached.payload;marketLoadedAt=new Date(cached.at);marketCached=true;marketNotice='Últimos cierres guardados en el dispositivo.';if(marketValuationHistory(data.t,data.p,marketPayload,today()).points.length>=2)chartMode='market'}window.addEventListener('offline',()=>{marketNotice='Sin conexión. Se muestran los datos locales disponibles.';render()});window.addEventListener('online',()=>{lastMarketAttempt=0;maybeLoadMarket()})}
function setChartMode(value){chartMode=value}
function setMarketPayload(value){marketPayload=value}

export {marketCached,chartMode,marketPayload,marketBusy,marketNotice,marketLoadedAt,closingQuotes,displayedPortfolioValue,maybeLoadMarket,loadMarketHistory,initMarket,setChartMode,setMarketPayload,canConfirmMarketEvent,confirmMarketEvent,cleanMarket,reconcileMarket};
