import {sum,dateOK,finite,net,months,paymentFrequency,positionDividendInsights,trailingYearStart,dividendSummary} from './shared.js';
import {assetMeta,sameDividendAsset,operationAsset} from './assets.js';
import {valid} from './schema.js';
function transactionCostHistory(trades,now,positions){const balances=new Map(),points=[];const rows=trades.map((t,i)=>({t,i})).filter(({t})=>t.date<=now).sort((a,b)=>a.t.date.localeCompare(b.t.date)||(a.t.time||'').localeCompare(b.t.time||'')||a.i-b.i);for(const {t} of rows){const k=t.ticker.toUpperCase(),p=balances.get(k)||{qty:0,cost:0};if(t.side==='buy'){p.qty+=t.qty;p.cost+=t.qty*t.price+t.fee}else{if(t.qty>p.qty+1e-8)return null;if(t.qty>=p.qty-1e-8){p.qty=0;p.cost=0}else{p.cost*=1-t.qty/p.qty;p.qty-=t.qty}}balances.set(k,p);const v={date:t.date,cost:[...balances.values()].reduce((n,p)=>n+p.cost,0)};if(points.at(-1)?.date===v.date)points[points.length-1]=v;else points.push(v)}if(!points.length)return [];for(const p of positions){const r=balances.get(p.ticker.toUpperCase())||{qty:0,cost:0};if(Math.abs(r.qty-p.qty)>1e-7||Math.abs(r.cost-p.cost)>.02)return null}for(const [k,p] of balances){if(p.qty>1e-8&&!positions.some(v=>v.ticker.toUpperCase()===k))return null}if(points.at(-1).date<now)points.push({date:now,cost:points.at(-1).cost});return points}
// Economic performance, average-cost basis, not fiscal FIFO or time-weighted return.
function portfolioPerformance(trades,positions,receipts,value,asOf){
 const dividends=sum(receipts.filter(d=>d.date<=asOf),d=>d.amount),cost=sum(positions,p=>p.cost),latent=value-cost;
 const result={dividends,cost,latent,realized:null,total:null,buyCapital:null,fees:null,returnOnPurchases:null,complete:false};
 if(!Number.isFinite(value)||trades.some(t=>t.date>asOf)||!transactionCostHistory(trades,asOf,positions)?.length)return result;
 const rows=trades.map((t,i)=>({t,i})).sort((a,b)=>a.t.date.localeCompare(b.t.date)||(a.t.time||'').localeCompare(b.t.time||'')||a.i-b.i).map(r=>r.t),balances=new Map();
 let realized=0,buyCapital=0,fees=0,proceeds=0;
 for(const t of rows){const k=t.ticker.toUpperCase(),p=balances.get(k)||{qty:0,cost:0};fees+=t.fee;if(t.side==='buy'){const gross=t.qty*t.price+t.fee;buyCapital+=gross;p.qty+=t.qty;p.cost+=gross}else{if(t.qty>p.qty+1e-8||p.qty<=0)return result;const disposed=t.qty>=p.qty-1e-8?p.cost:p.cost*t.qty/p.qty,net=t.qty*t.price-t.fee;realized+=net-disposed;proceeds+=net;p.qty=Math.max(0,p.qty-t.qty);p.cost=Math.max(0,p.cost-disposed)}balances.set(k,p)}
 const total=latent+realized+dividends;
 if(![total,realized,buyCapital,fees,proceeds].every(Number.isFinite)||Math.abs(total-(value+proceeds+dividends-buyCapital))>.03)return result;
 return {...result,realized,total,buyCapital,fees,proceeds,returnOnPurchases:buyCapital>0?total/buyCapital*100:null,complete:true};
}
function periodPoints(points,cutoff,now,carry){const sorted=points.filter(p=>p.date<=now).slice().sort((a,b)=>a.date.localeCompare(b.date));if(!cutoff)return sorted;const result=sorted.filter(p=>p.date>=cutoff),prior=sorted.filter(p=>p.date<cutoff).at(-1);if(carry&&prior&&result[0]?.date!==cutoff)result.unshift({...prior,date:cutoff});return result}
function chartPointIndex(points,x,kind){if(!points.length)return -1;if(kind==='cost'){let i=0;while(i+1<points.length&&points[i+1]<=x+.001)i++;return i}let best=0;for(let i=1;i<points.length;i++)if(Math.abs(points[i]-x)<Math.abs(points[best]-x))best=i;return best}
function marketValuationHistory(trades,positions,payload,now){
 const series=payload?.series,ledger=transactionCostHistory(trades,now,positions);if(!series||!ledger?.length)return {points:[],omitted:0,invalid:true};
 const rows=trades.filter(t=>t.date<=now).map((t,i)=>({t,i})).sort((a,b)=>a.t.date.localeCompare(b.t.date)||(a.t.time||'').localeCompare(b.t.time||'')||a.i-b.i).map(r=>r.t);
 if(!rows.length)return {points:[],omitted:0,invalid:true};
 const prices=new Map(),dates=new Set();
 const venues={'IE00B8GKDB10':'XETR','NL0011683594':'XETR','IE00BZ56RN96':'XETR','ES0144580Y14':'BMEX','ES0184262212':'BMEX'};
 for(const [id,v] of Object.entries(series)){if(payload?.suspect?.[id]||!Object.hasOwn(venues,id)||v?.currency!=='EUR'||v.mic!==venues[id]||!Array.isArray(v.points)||v.points.length>400)continue;const map=new Map();for(const p of v.points){if(dateOK(p?.date)&&p.date>=rows[0].date&&p.date<=now&&typeof p.close==='number'&&Number.isFinite(p.close)&&p.close>0){map.set(p.date,p.close);dates.add(p.date)}}prices.set(id,map)}
 const holdings=new Map(),points=[];let i=0,omitted=0;
 for(const date of [...dates].sort()){while(i<rows.length&&rows[i].date<=date){const t=rows[i++],id=assetMeta(t)[1]||t.ticker.toUpperCase();holdings.set(id,(holdings.get(id)||0)+(t.side==='buy'?t.qty:-t.qty))}
 let value=0,complete=true,active=0;for(const [id,qty] of holdings){if(qty< -1e-7){complete=false;break}if(qty<=1e-8)continue;active++;const price=prices.get(id)?.get(date);if(!price){complete=false;break}value+=qty*price}
 if(complete&&active&&Number.isFinite(value)){const cost=ledger.filter(p=>p.date<=date).at(-1)?.cost;if(Number.isFinite(cost))points.push({date,value,cost,gain:value-cost});else omitted++}else if(!complete)omitted++}
 return {points,omitted,invalid:false}
}
// One common closing session for every open holding; never mix manual and market prices silently.
function commonClosingQuotes(positions,payload,now,trades=[]){
 const active=positions.filter(p=>p.qty>0),venues={'IE00B8GKDB10':'XETR','NL0011683594':'XETR','IE00BZ56RN96':'XETR','ES0144580Y14':'BMEX','ES0184262212':'BMEX'},maps=new Map();if(!active.length)return null;
 for(const p of active){const id=assetMeta(p)[1],v=payload?.series?.[id];if(payload?.suspect?.[id]||!Object.hasOwn(venues,id)||v?.currency!=='EUR'||v.mic!==venues[id]||!Array.isArray(v.points)||v.points.length>400)return null;const m=new Map(v.points.filter(q=>dateOK(q?.date)&&q.date<=now&&typeof q.close==='number'&&Number.isFinite(q.close)&&q.close>0).map(q=>[q.date,q.close]));if(!m.size)return null;maps.set(id,m)}
 const latestTrade=trades.filter(t=>active.some(p=>sameDividendAsset(p,t))).map(t=>t.date).sort().at(-1)||'';
 const date=[...maps.values()][0]&&[...[...maps.values()][0].keys()].sort().reverse().find(d=>d>=latestTrade&&[...maps.values()].every(m=>m.has(d)));if(!date)return null;
 if(Date.parse(now+'T12:00Z')-Date.parse(date+'T12:00Z')>7*86400000)return null;
 return {date,prices:Object.fromEntries([...maps].map(([id,m])=>[id,m.get(date)]))};
}
function displayPrice(p,quotes){return p.qty>0&&quotes&&Object.hasOwn(quotes.prices,assetMeta(p)[1])?quotes.prices[assetMeta(p)[1]]:p.price}
function visiblePosition(p,showClosed){return p.qty>0||showClosed}
function pruneEmptyPositions(base){return {...base,p:base.p.filter(p=>p.qty!==0||p.cost!==0||base.t.some(t=>t.ticker.toUpperCase()===p.ticker.toUpperCase()))}}
function portfolioSummary(positions,receipts,year){const active=positions.filter(p=>p.qty>0),cost=sum(active,p=>p.cost),value=sum(active,p=>p.qty*p.price),received=sum(receipts.filter(d=>d.date.startsWith(String(year)+'-')),d=>d.amount);return {count:active.length,cost,value,gain:value-cost,received}}
function filterTrades(trades,query,side,from,to){query=query.trim().toUpperCase();return trades.map((t,i)=>({t,i})).filter(({t})=>(!query||t.ticker.toUpperCase().includes(query))&&(!side||t.side===side)&&(!from||t.date>=from)&&(!to||t.date<=to)).sort((a,b)=>b.t.date.localeCompare(a.t.date)||(b.t.time||'').localeCompare(a.t.time||'')||b.i-a.i)}
function tradeTotals(rows){return rows.reduce((acc,{t})=>{acc[t.side]+=t.qty*t.price;acc.fee+=t.fee;acc.count++;return acc},{buy:0,sell:0,fee:0,count:0})}
function incomeByAsset(positions,receipts,year){const key=p=>assetMeta(p)[1]||p.ticker.toUpperCase(),rows=new Map();for(const p of positions){if(p.qty<=0)continue;const k=key(p),r=rows.get(k)||{ticker:p.ticker,name:assetMeta(p)[0],received:0,expected:0,configured:true,open:true};const insight=positionDividendInsights(p);if(insight.net!==null)r.expected+=insight.net;r.configured=r.configured&&insight.net!==null;rows.set(k,r)}for(const d of receipts){if(!d.date.startsWith(String(year)+'-'))continue;const k=key(d),r=rows.get(k)||{ticker:d.ticker,name:assetMeta(d)[0],received:0,expected:0,configured:false,open:false};r.received+=d.amount;rows.set(k,r)}return [...rows.values()].sort((a,b)=>b.received-a.received||b.expected-a.expected||a.name.localeCompare(b.name))}
function receiptBreakdown(receipts){const known=receipts.filter(d=>Number.isFinite(d.gross)&&Number.isFinite(d.tax)&&Number.isFinite(d.fee)&&d.gross>=0&&d.tax>=0&&d.fee>=0&&Math.abs(d.gross-d.tax-d.fee-d.amount)<=.011);return {count:receipts.length,known:known.length,gross:sum(known,d=>d.gross),tax:sum(known,d=>d.tax),fees:sum(known,d=>d.fee),net:sum(receipts,d=>d.amount)}}
function removeTrade(base,index){if(!Number.isInteger(index)||!base.t[index])throw Error('Operación no encontrada.');const next=JSON.parse(JSON.stringify(base)),target=next.t[index],p=next.p.find(p=>p.ticker.toUpperCase()===target.ticker.toUpperCase());if(!p)throw Error('No se encuentra la posición asociada.');const rows=next.t.map((t,i)=>({t,i})).filter(({t})=>t.ticker.toUpperCase()===target.ticker.toUpperCase());let qty=p.qty,cost=p.cost;const tol=1e-8;let openingQty=p.qty-rows.reduce((n,{t})=>n+(t.side==='buy'?t.qty:-t.qty),0);if(Math.abs(openingQty)<=tol){let q=0,c=0;for(const {t} of rows){if(t.side==='buy'){q+=t.qty;c+=t.qty*t.price+t.fee}else{if(t.qty>q+tol)throw Error('Historial incoherente.');if(t.qty>=q-tol){q=0;c=0}else{c*=1-t.qty/q;q-=t.qty}}}if(Math.abs(q-p.qty)>tol||Math.abs(c-p.cost)>1e-6)throw Error('El coste registrado no coincide con el historial.');qty=0;cost=0}else for(let j=rows.length-1;j>=0;j--){const t=rows[j].t;if(t.side==='buy'){qty-=t.qty;cost-=t.qty*t.price+t.fee;if(qty< -tol||cost< -tol)throw Error('El historial no permite reconstruir el coste inicial.');qty=Math.max(0,qty);cost=Math.max(0,cost)}else{if(qty<=tol)throw Error('Una venta agotó la posición y no se conserva su coste anterior.');cost*= (qty+t.qty)/qty;qty+=t.qty}}if(qty<=tol&&cost>tol)throw Error('Coste inicial incoherente.');if(qty<=tol){qty=0;cost=0}for(const {t,i} of rows){if(i===index)continue;if(t.side==='buy'){qty+=t.qty;cost+=t.qty*t.price+t.fee}else{if(t.qty>qty+tol)throw Error('Eliminar esta compra dejaría una venta sin participaciones suficientes.');if(t.qty>=qty-tol){qty=0;cost=0}else{cost*=1-t.qty/qty;qty-=t.qty}}}p.qty=qty;p.cost=cost;next.t.splice(index,1);next.p=pruneEmptyPositions(next).p;if(!valid(next))throw Error('El resultado no es válido.');return next}
export {transactionCostHistory,portfolioPerformance,periodPoints,chartPointIndex,marketValuationHistory,commonClosingQuotes,displayPrice,visiblePosition,pruneEmptyPositions,portfolioSummary,filterTrades,tradeTotals,incomeByAsset,receiptBreakdown,removeTrade};

// Use the shared pure calculations in both offline editions.
function dividendInsights(positions,receipts,asOf){
 const result=dividendSummary(positions,receipts,asOf,operationAsset),start=result.ttmStart;
 const trailing=start?receipts.filter(d=>dateOK(d.date)&&d.date>start&&d.date<=asOf&&finite(d.amount)):[];
 return {...result,ttmByAsset:positions.map(p=>({ticker:p.ticker,amount:sum(trailing.filter(d=>sameDividendAsset(d,p)),d=>d.amount)}))};
}
export {paymentFrequency,positionDividendInsights,trailingYearStart,dividendInsights};
