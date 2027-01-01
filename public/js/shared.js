const $=id=>document.getElementById(id), esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])), sum=(a,f)=>a.reduce((s,x)=>s+f(x),0), finite=(x,min=0,max=Infinity)=>typeof x==='number'&&Number.isFinite(x)&&x>=min&&x<=max, dateOK=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s, tickerOK=s=>typeof s==='string'&&s.trim().length>0&&s.length<=60;
const months=p=>[...new Set(String(p.months).split(',').map(Number).filter(n=>Number.isInteger(n)&&n>=1&&n<=12))], annual=p=>p.qty*p.div, net=p=>annual(p)*(1-p.tax/100), key='dividend-pro', labels='Ene Feb Mar Abr May Jun Jul Ago Sep Oct Nov Dic'.split(' ');
const form=e=>Object.fromEntries(new FormData(e.target)), today=()=>new Date().toLocaleDateString('sv-SE');
export {$,esc,sum,finite,dateOK,tickerOK,months,annual,net,key,labels,form,today};

// Dividend insights are derived locally. div is the configured annual gross EUR per share,
// not an individual distribution; no tax rate or missing cost is inferred.
function paymentFrequency(p){
 const schedule=months(p).sort((a,b)=>a-b),count=schedule.length;
 if(!count)return {count,kind:'unknown'};
 const gaps=schedule.map((m,i)=>(schedule[(i+1)%count]+(i===count-1?12:0))-m);
 const kind=gaps.every(g=>g===12/count)?({1:'annual',2:'semiannual',4:'quarterly',12:'monthly'}[count]||'irregular'):'irregular';
 return {count,kind};
}
function positionDividendInsights(p){
 const frequency=paymentFrequency(p),active=finite(p.qty,Number.MIN_VALUE);
 const raw=active&&finite(p.div,Number.MIN_VALUE)&&frequency.count?p.qty*p.div:null;
 const gross=finite(raw)?raw:null;
 const afterTax=gross!==null&&finite(p.tax,0,100)?gross*(1-p.tax/100):null;
 const cost=active&&finite(p.cost,Number.MIN_VALUE)?p.cost:null;
 const ratio=n=>{const v=n!==null&&cost!==null?n/cost*100:null;return finite(v)?v:null};
 return {ticker:p.ticker,active,frequency,gross,net:afterTax,cost,grossYoc:ratio(gross),netYoc:ratio(afterTax),paymentGross:gross===null?null:gross/frequency.count,paymentNet:afterTax===null?null:afterTax/frequency.count};
}
function trailingYearStart(asOf){
 if(!dateOK(asOf))return null;
 const [year,month,day]=asOf.split('-').map(Number),last=new Date(Date.UTC(year-1,month,0)).getUTCDate();
 return String(year-1).padStart(4,'0')+'-'+String(month).padStart(2,'0')+'-'+String(Math.min(day,last)).padStart(2,'0');
}
function dividendSummary(positions,receipts,asOf,assetKey=p=>p.ticker.toUpperCase()){
 const start=trailingYearStart(asOf),trailing=start?receipts.filter(d=>dateOK(d.date)&&d.date>start&&d.date<=asOf&&finite(d.amount)):[];
 const rows=positions.map(positionDividendInsights).filter(p=>p.active),groups=new Map();
 for(const row of rows){const key=assetKey(row),group=groups.get(key)||[];group.push(row);groups.set(key,group)}
 const active=groups.size,grossRows=rows.filter(p=>p.gross!==null),netRows=rows.filter(p=>p.net!==null);
 const gross=grossRows.length?sum(grossRows,p=>p.gross):null,net=netRows.length?sum(netRows,p=>p.net):null;
 const grossCoverage=[...groups.values()].filter(g=>g.every(p=>p.gross!==null)).length,netCoverage=[...groups.values()].filter(g=>g.every(p=>p.net!==null)).length;
 const cost=active&&rows.every(p=>p.cost!==null)?sum(rows,p=>p.cost):null;
 const ratio=(n,count)=>{const v=n!==null&&cost!==null&&count===active?n/cost*100:null;return finite(v)?v:null};
 return {rows,active,gross,net,grossCoverage,netCoverage,cost,grossYoc:ratio(gross,grossCoverage),netYoc:ratio(net,netCoverage),ttm:sum(trailing,d=>d.amount),ttmStart:start};
}
export {paymentFrequency,positionDividendInsights,trailingYearStart,dividendSummary};
