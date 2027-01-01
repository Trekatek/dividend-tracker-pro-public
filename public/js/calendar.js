import {sum,net,months,dateOK,finite} from './shared.js';
import {positionDividendInsights} from './finance.js';
import {assetMeta,sameDividendAsset,operationAsset} from './assets.js';
function calendarMonth(date,offset=0){return new Date(date.getFullYear(),date.getMonth()+offset,1,12)}
function monthPaymentSummary(selected,approximate,receipts,prefix){return {dated:sum(selected.filter(a=>!a.v.paid),a=>a.v.amount),estimate:sum(approximate,p=>positionDividendInsights(p).paymentNet??0),received:sum(receipts.filter(d=>d.date.startsWith(prefix)),d=>d.amount),marked:selected.filter(a=>a.v.paid).length}}
function calendarDayState(items,paid,published){return [items.some(a=>!a.v.paid&&a.v.state==='confirmed')||published.length?'date-confirmed':'',paid.length?'date-paid':'',items.some(a=>!a.v.paid&&a.v.state==='estimated')?'date-estimated':''].filter(Boolean).join(' ')}
function dayPaymentSummary(date,receipts,planned){const paid=receipts.filter(d=>d.date===date),pending=planned.filter(a=>a.v.date===date&&!a.v.paid);return {paid,pending,total:sum(paid,d=>d.amount),expected:sum(pending,a=>a.v.amount)}}
// Published payment patterns, not confirmed future distributions. No portfolio data leaves the browser.
const dividendReferences={
'IE00B8GKDB10':{months:[4,7,9,12],lastPaid:'2026-12-29',source:'https://www.es.vanguard/profesionales/producto/etf/renta-variable/9506/ftse-all-world-high-dividend-yield-ucits',note:'Meses de pago de 2026; pueden variar entre marzo/abril y junio/julio.'},
'NL0011683594':{months:[3,6,9,12],lastPaid:'2026-12-09',source:'https://www.vaneck.com/es/es/inversiones/dividend-etf/distribuciones',note:'Ventanas trimestrales habituales; un pago puede omitirse.'},
'IE00BZ56RN96':{months:[1,4,7,10],source:'https://www.wisdomtree.com/es/products/equities/wisdomtree-global-quality-dividend-growth-ucits-etf---usd',note:'Meses de pago históricos, no fechas anunciadas.'},
'ES0144580Y14':{months:[2,7],source:'https://www.iberdrola.com/accionistas-inversores/dividendos/dividendos-iberdrola-retribucion-flexible/calendario',note:'Retribución flexible; depende de la opción de cobro.',specific:{date:'2027-02-01',ex:'2027-01-12',gross:.275}},
'ES0184262212':{months:[6,12],lastPaid:'2026-12-21',source:'https://www.viscofan.com/es/accionistas-inversores/dividendos',note:'Meses de pago históricos; retribución flexible.'}
};
// Historical source months are context only. Only a specific published date is a dated reference.
function referenceSchedule(positions,receipts,planned,now){
 const out=[],seen=new Set();
 for(const p of positions){
  if(!finite(p.qty,Number.MIN_VALUE))continue;
  const id=assetMeta(p)[1],ref=dividendReferences[id],specific=ref?.specific;
  if(!specific||seen.has(id))continue;
  // Preserve editable manually entered payments; the official reference remains visible
  // unless the date has been manually marked or a real receipt is registered.
  if(planned.some(v=>sameDividendAsset(v,p)&&v.date===specific.date&&v.paid)||receipts.some(v=>sameDividendAsset(v,p)&&v.date===specific.date&&v.date<=now))continue;
  const qty=sum(positions.filter(q=>q.qty>0&&sameDividendAsset(q,p)),q=>q.qty),gross=specific.gross*qty;
  const matching=positions.filter(q=>q.qty>0&&sameDividendAsset(q,p));
  const netAmount=matching.every(q=>finite(q.tax,0,100))?sum(matching,q=>specific.gross*q.qty*(1-q.tax/100)):null;
  out.push({ticker:p.ticker,name:assetMeta(p)[0],month:specific.date.slice(0,7),date:specific.date,ex:specific.ex,gross,net:netAmount,source:ref.source,note:ref.note,kind:'published'});seen.add(id);
 }
 return out.sort((a,b)=>a.date.localeCompare(b.date)||a.name.localeCompare(b.name));
}
function paymentStatus(v,receipts,now){
 if(v.paid)return 'marked';
 if(v.date&&receipts.some(d=>d.date===v.date&&d.date<=now&&sameDividendAsset(d,v)))return 'received';
 if(v.date&&v.date<now)return 'overdue';
 if(v.kind==='published')return 'published';
 return v.state==='confirmed'?'confirmed':'estimated';
}
function daysUntil(date,now){
 if(!dateOK(date)||!dateOK(now)||date<now)return null;
 return (Date.parse(date)-Date.parse(now))/86400000;
}
function configurationSchedule(positions,receipts,planned,refs,now,startMonth=now.slice(0,7),count=12){
 if(!/^\d{4}-\d{2}$/.test(startMonth)||!dateOK(startMonth+'-01'))return [];
 const start=Number(startMonth.slice(0,4))*12+Number(startMonth.slice(5,7))-1,out=new Map();
 for(const p of positions){
  const insight=positionDividendInsights(p);
  if(insight.paymentGross===null)continue;
  const ref=dividendReferences[assetMeta(p)[1]];
  for(let offset=0;offset<count;offset++){
   const index=start+offset,year=Math.floor(index/12),m=index%12+1,prefix=String(year).padStart(4,'0')+'-'+String(m).padStart(2,'0');
   if(prefix<now.slice(0,7)||!months(p).includes(m))continue;
   if(ref?.specific?.date.startsWith(prefix)||refs.some(v=>sameDividendAsset(v,p)&&v.month===prefix)||planned.some(v=>sameDividendAsset(v,p)&&v.date.startsWith(prefix))||receipts.some(v=>dateOK(v.date)&&v.date<=now&&sameDividendAsset(v,p)&&v.date.startsWith(prefix)))continue;
   const key=operationAsset(p)+'|'+prefix,previous=out.get(key),historical=ref?.months.includes(m);
   if(previous){previous.gross+=insight.paymentGross;previous.net=previous.net===null||insight.paymentNet===null?null:previous.net+insight.paymentNet;if(previous.frequency.kind!==insight.frequency.kind||previous.frequency.count!==insight.frequency.count)previous.frequency={kind:'unknown',count:0};continue}
   out.set(key,{ticker:p.ticker,name:assetMeta(p)[0],month:prefix,date:'',gross:insight.paymentGross,net:insight.paymentNet,kind:'configuration',frequency:insight.frequency,source:historical?ref.source:'',note:historical?ref.note:''});
  }
 }
 return [...out.values()].sort((a,b)=>a.month.localeCompare(b.month)||a.name.localeCompare(b.name));
}
function visibleDividendItems(positions,receipts,planned,refs,windows,now,filters={}){
 const state=filters.status||'all',query=String(filters.query||'').trim().toUpperCase();
 const accepts=(v,status)=> (state==='all'||state===status||(state==='confirmed'&&status==='published'))&&(!query||[v.ticker,...assetMeta(v),operationAsset(v)].some(x=>x.toUpperCase().includes(query)));
 const actual=receipts.filter(d=>dateOK(d.date)&&d.date<=now&&accepts(d,'received'));
 const dated=planned.map((v,i)=>({v,i,status:paymentStatus(v,receipts,now)})).filter(a=>accepts(a.v,a.status));
 const published=refs.map(v=>({...v,status:paymentStatus(v,receipts,now)})).filter(v=>accepts(v,v.status));
 const estimated=windows.filter(v=>accepts(v,'estimated'));
 return {actual,dated,published,estimated};
}
function visibleMonthTotals(view,prefix){
 const dated=view.dated.filter(a=>a.v.date.startsWith(prefix)),published=view.published.filter(v=>v.month===prefix),windows=view.estimated.filter(v=>v.month===prefix),actual=view.actual.filter(v=>v.date.startsWith(prefix));
 // Published amounts take precedence over a same-date manual entry in estimates;
 // both records remain available for review/editing. Real receipts are never inferred.
 const pending=dated.filter(a=>['confirmed','estimated'].includes(a.status)&&!published.some(v=>v.date===a.v.date&&sameDividendAsset(v,a.v))).map(a=>a.v.amount);
 const officialPending=published.filter(v=>v.status==='published');
 const overdue=dated.filter(a=>a.status==='overdue'&&!published.some(v=>v.date===a.v.date&&sameDividendAsset(v,a.v))).map(a=>a.v.amount),officialOverdue=published.filter(v=>v.status==='overdue');
 const total=(items,official)=>({amount:items.reduce((n,x)=>n+x,0)+sum(official.filter(v=>v.net!==null),v=>v.net),unknown:official.filter(v=>v.net===null).length});
 return {pending:total(pending,officialPending),overdue:total(overdue,officialOverdue),estimated:{amount:sum(windows.filter(v=>v.net!==null),v=>v.net),unknown:windows.filter(v=>v.net===null).length},received:sum(actual,d=>d.amount),marked:dated.filter(a=>a.status==='marked').length};
}
function nextDividendPayments(view,now){
 const rows=[...view.dated.filter(a=>['confirmed','estimated'].includes(a.status)&&a.v.date>=now).map(a=>({...a.v,kind:a.status,net:a.v.amount})),...view.published.filter(v=>v.status==='published'&&v.date>=now),...view.estimated];
 const rank={published:0,confirmed:1,estimated:2,configuration:3},byAsset=new Map();
 for(const v of rows.sort((a,b)=>(a.date||a.month+'-99').localeCompare(b.date||b.month+'-99')||rank[a.kind]-rank[b.kind])){
  const id=operationAsset(v),previous=byAsset.get(id),month=v.month||v.date.slice(0,7),oldMonth=previous&&(previous.month||previous.date.slice(0,7));
  if(!previous||(month===oldMonth&&rank[v.kind]<rank[previous.kind]))byAsset.set(id,v);
 }
 return [...byAsset.values()].sort((a,b)=>(a.date||a.month+'-99').localeCompare(b.date||b.month+'-99'));
}
function dividendOverview(positions,receipts,planned,now){receipts=receipts.filter(d=>dateOK(d.date)&&d.date<=now);const year=now.slice(0,4),month=now.slice(0,7),active=positions.filter(p=>p.qty>0),configured=active.filter(p=>p.div>0&&months(p).length),future=planned.filter(v=>!v.paid&&v.date>=now).sort((a,b)=>a.date.localeCompare(b.date));return {all:sum(receipts,d=>d.amount),year:sum(receipts.filter(d=>d.date.startsWith(year)),d=>d.amount),month:sum(receipts.filter(d=>d.date.startsWith(month)),d=>d.amount),future,confirmed:sum(future.filter(v=>v.state==='confirmed'),v=>v.amount),estimated:sum(future.filter(v=>v.state!=='confirmed'),v=>v.amount),configured:configured.length,active:active.length,annual:sum(configured,p=>positionDividendInsights(p).net??0)}}
function monthlyReceipts(receipts,year){return Array.from({length:12},(_,i)=>receipts.filter(d=>d.date.slice(0,7)===year+'-'+String(i+1).padStart(2,'0')).reduce((n,d)=>n+d.amount,0))}
function calendarExportEntries(planned,refs,now,options={}){const end=new Date(now+'T12:00:00Z');end.setUTCMonth(end.getUTCMonth()+12);const limit=end.toISOString().slice(0,10),out=new Map(),add=(v,kind,type,date)=>{if(!dateOK(date)||date<now||date>=limit)return;const asset=operationAsset(v),key=JSON.stringify([asset,type,date]),rank={estimated:0,manual:1,published:2}[kind],previous=out.get(key);if(!previous||rank>previous.rank)out.set(key,{asset,ticker:v.ticker,date,kind,type,rank})};for(const v of planned){if(v.paid||!dateOK(v.date)||v.date<now||v.date>=limit||v.state!=='confirmed'&&!options.estimated)continue;const kind=v.state==='confirmed'?'manual':'estimated';add(v,kind,'payment',v.date);if(options.exDates&&v.ex&&v.ex<=v.date)add(v,kind,'ex',v.ex)}for(const v of refs){if(!dateOK(v.date)||v.date<now||v.date>=limit)continue;add(v,'published','payment',v.date);if(options.exDates&&v.ex&&v.ex<=v.date)add(v,'published','ex',v.ex)}return [...out.values()].sort((a,b)=>a.date.localeCompare(b.date)||a.asset.localeCompare(b.asset)||a.type.localeCompare(b.type))}
function icsEscape(value){return String(value).replace(/\\/g,'\\\\').replace(/\r\n|\r|\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,'')}
function icsFold(line){let result='',part='',size=0;const encoder=new TextEncoder();for(const char of line){const n=encoder.encode(char).length;if(size+n>75){result+=part+'\r\n';part=' ';size=1}part+=char;size+=n}return result+part}
function buildDividendICS(entries,stamp,options={}){const en=options.lang==='en',dt=stamp.toISOString().replace(/[-:]|\.\d{3}/g,''),lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Dividend Tracker Pro//Dividend Calendar//EN','CALSCALE:GREGORIAN','METHOD:PUBLISH'];for(const e of entries){const date=e.date.replace(/-/g,''),next=new Date(e.date+'T12:00:00Z');next.setUTCDate(next.getUTCDate()+1);const label=e.type==='ex'?(en?'Ex-dividend':'Exdividendo'):(en?'Dividend payment':'Pago de dividendo'),state=e.kind==='published'?(en?'Published date':'Fecha publicada'):e.kind==='manual'?(en?'User confirmed':'Confirmado por ti'):(en?'Estimated date':'Fecha estimada'),summary=label+' · '+e.ticker+' · '+state,uid=encodeURIComponent(e.asset)+'-'+e.type+'-'+date+'@dividend-tracker-pro';lines.push('BEGIN:VEVENT','UID:'+uid,'DTSTAMP:'+dt,'DTSTART;VALUE=DATE:'+date,'DTEND;VALUE=DATE:'+next.toISOString().slice(0,10).replace(/-/g,''),'SUMMARY:'+icsEscape(summary),'STATUS:'+(e.kind==='estimated'?'TENTATIVE':'CONFIRMED'),'TRANSP:TRANSPARENT');if(options.reminder)lines.push('BEGIN:VALARM','TRIGGER:-P1D','ACTION:DISPLAY','DESCRIPTION:'+icsEscape(summary),'END:VALARM');lines.push('END:VEVENT')}lines.push('END:VCALENDAR');return lines.map(icsFold).join('\r\n')+'\r\n'}
function confirmedHomePayments(planned,refs,now){return [...planned.filter(v=>!v.paid&&v.state==='confirmed'&&v.date>=now&&!refs.some(ref=>ref.date===v.date&&sameDividendAsset(ref,v))).map(v=>({ticker:v.ticker,date:v.date,amount:v.amount,kind:'manual'})),...refs.filter(v=>v.date&&v.date>=now).map(v=>({ticker:v.ticker,date:v.date,amount:v.gross,kind:'published'}))].sort((a,b)=>a.date.localeCompare(b.date))}
export {paymentStatus,daysUntil,configurationSchedule,visibleDividendItems,visibleMonthTotals,nextDividendPayments,calendarMonth,monthPaymentSummary,calendarDayState,dayPaymentSummary,referenceSchedule,dividendOverview,monthlyReceipts,calendarExportEntries,icsEscape,icsFold,buildDividendICS,confirmedHomePayments};
