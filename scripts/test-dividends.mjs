import test from 'node:test';
import assert from 'node:assert/strict';
import {dividendInsights,positionDividendInsights,paymentFrequency,trailingYearStart} from '../public/js/finance.js';
import {configurationSchedule,referenceSchedule,paymentStatus,visibleDividendItems,visibleMonthTotals,nextDividendPayments,daysUntil,dividendOverview,calendarExportEntries} from '../public/js/calendar.js';
import {migrateSnapshot,valid} from '../public/js/schema.js';
const now='2026-12-31',p=(ticker='TEST',extra={})=>({ticker,qty:2.5,cost:100,price:50,div:2,months:'1,4,7,10',tax:20,...extra});
const event=(ticker,date,amount=1,extra={})=>({ticker,date,amount,state:'confirmed',ex:'',source:'',...extra});
const receipt=(ticker,date,amount=1)=>({ticker,date,amount});
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-10);
test('empty, no distribution, missing months and sold',()=>{
 const empty=dividendInsights([],[],now);assert.equal(empty.active,0);assert.equal(empty.ttm,0);assert.equal(empty.net,null);assert.equal(empty.grossYoc,null);
 for(const asset of [p('ZERO',{div:0}),p('NOMONTH',{months:''}),p('NODIV',{div:undefined}),p('SOLD',{qty:0,cost:0})]){assert.equal(positionDividendInsights(asset).gross,null);assert.equal(configurationSchedule([asset],[],[],[],now).length,0)}
});
test('fractional shares, accounting cost, unknown tax and coverage',()=>{
 const a=p('UNKNOWN');delete a.tax;const b=p('ZERO',{tax:0});const r=dividendInsights([a,b],[],now);
 assert.equal(r.active,2);assert.equal(r.gross,10);assert.equal(r.net,5);assert.equal(r.netCoverage,1);assert.equal(r.grossCoverage,2);assert.equal(r.netYoc,null);close(r.grossYoc,5);
 const i=positionDividendInsights(p());close(i.gross,5);close(i.net,4);close(i.paymentGross,1.25);close(i.paymentNet,1);close(i.grossYoc,5);close(i.netYoc,4);
 for(const cost of [0,undefined])assert.equal(positionDividendInsights(p('COST',{cost})).grossYoc,null);
 assert.equal(positionDividendInsights(p('FULL',{tax:100})).net,0);
 for(const [months,kind] of [['1','annual'],['1,7','semiannual'],['1,4,7,10','quarterly'],['1,3,5','irregular'],['','unknown'],[Array.from({length:12},(_,i)=>i+1).join(','),'monthly']])assert.equal(paymentFrequency(p('F',{months})).kind,kind);
});
test('TTM calendar boundary, leap year, sold receipts and alias matching',()=>{
 const assets=[p('VHYL'),p('SOLD',{qty:0,cost:0})],receipts=[receipt('VHYL','2025-12-31',100),receipt('IE00B8GKDB10','2026-01-01',2),receipt('VGWD',now,3),receipt('SOLD','2026-06-01',4),receipt('VHYL','2027-01-01',1000)];
 const r=dividendInsights(assets,receipts,now);assert.equal(r.ttm,9);assert.equal(r.active,1);assert.equal(r.ttmByAsset[0].amount,5);assert.equal(r.ttmByAsset[1].amount,4);assert.equal(dividendOverview(assets,receipts,[],now).all,109);
 assert.equal(trailingYearStart('2028-02-29'),'2027-02-28');assert.equal(daysUntil('2027-01-01',now),1);assert.equal(daysUntil('2028-03-01','2028-02-28'),2);
});
test('monthly windows cross year and official reference wins',()=>{
 const assets=[p('VHYL'),p('IBE',{months:'2,7'})],planned=[event('VGWD','2027-01-15',2)],refs=referenceSchedule(assets,[],planned,now),windows=configurationSchedule(assets,[],planned,refs,now);
 assert.equal(refs[0].date,'2027-02-01');assert.ok(windows.every(v=>v.date===''&&v.kind==='configuration'));assert.ok(!windows.some(v=>v.ticker==='VHYL'&&v.month==='2027-01'));assert.ok(!windows.some(v=>v.ticker==='IBE'&&v.month==='2027-02'));assert.ok(windows.some(v=>v.month==='2027-04'));
 const view=visibleDividendItems(assets,[],planned,refs,windows,now);assert.equal(nextDividendPayments(view,now).find(v=>v.ticker==='IBE').kind,'published');assert.equal(calendarExportEntries([],windows,now,{estimated:true}).length,0);
});
test('manual marks, overdue, future receipts and filter totals',()=>{
 const assets=[p('VHYL',{months:'12'}),p('OTHER',{months:'12'}),p('X',{months:'12'})],planned=[event('VHYL','2026-12-20',2),event('OTHER','2026-12-21',3),event('X','2026-12-22',4,{paid:true}),event('X',now,5),event('OTHER','2027-01-01',6)],receipts=[receipt('IE00B8GKDB10','2026-12-20',2),receipt('OTHER','2027-01-01',10)];
 assert.deepEqual(planned.map(v=>paymentStatus(v,receipts,now)),['received','overdue','marked','confirmed','confirmed']);
 const windows=configurationSchedule(assets,receipts,planned,[],now),view=(status='all',query='')=>visibleDividendItems(assets,receipts,planned,[],windows,now,{status,query});
 assert.deepEqual(visibleMonthTotals(view(),'2026-12'),{pending:{amount:5,unknown:0},overdue:{amount:3,unknown:0},estimated:{amount:0,unknown:0},received:2,marked:1});
 assert.equal(visibleMonthTotals(view('overdue'),'2026-12').received,0);assert.equal(visibleMonthTotals(view('overdue'),'2026-12').overdue.amount,3);assert.equal(visibleMonthTotals(view('marked'),'2026-12').marked,1);assert.equal(visibleMonthTotals(view('received','IE00B8GKDB10'),'2026-12').received,2);assert.equal(dividendInsights(assets,receipts,now).ttm,2);
});
test('legacy snapshot, canonical coverage and no invented tax',()=>{
 const a=p('VHYL'),b=p('IE00B8GKDB10');delete b.tax;const r=dividendInsights([a,b],[],now);assert.equal(r.active,1);assert.equal(r.netCoverage,0);assert.equal(r.net,4);
 const old={p:[a,b,p('NO_MONTH',{months:''})],d:[],extra:{keep:true}},m=migrateSnapshot(old);assert.equal(m.schemaVersion,1);assert.deepEqual(m.p,old.p);assert.deepEqual(m.extra,old.extra);assert.equal(valid({...m,p:[p('BAD',{tax:null})]}),false);assert.equal(valid({...m,p:[p('BAD',{tax:101})]}),false);
});

import {tr,setPrefs} from '../public/js/localization.js';
test('ES/EN dividend labels',()=>{
 setPrefs({lang:'en',currency:'EUR',rate:null});assert.equal(tr('Estimado según configuración'),'Estimated from configuration');assert.equal(tr('Vencido'),'Overdue');assert.equal(tr('No disponible'),'Not available');assert.equal(tr('Marcado como cobrado'),'Marked as received');setPrefs({lang:'es',currency:'EUR',rate:null});assert.equal(tr('Vencido'),'Vencido');
});
