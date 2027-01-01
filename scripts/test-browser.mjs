import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import {marketHistory} from '../src/sparcero.mjs';
const root=resolve('public');
const expectedVersion=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8')).version;
const csp=(await readFile(resolve(root,'_headers'),'utf8')).match(/^\s*Content-Security-Policy-Report-Only:\s*(.+)$/m)?.[1];
assert.ok(csp,'Report-Only policy missing');
const mime={'.png':'image/png','.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.webmanifest':'application/manifest+json','.json':'application/json','.wasm':'application/wasm'};
const server=createServer(async(req,res)=>{
  try{
    const pathname=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
    if(pathname.startsWith('/api/')){res.statusCode=404;res.end();return}
    const path=resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
    if(!path.startsWith(root+sep)){res.statusCode=403;res.end();return}
    const file=await readFile(path);res.setHeader('Content-Type',mime[extname(path)]||'application/octet-stream');res.setHeader('Content-Security-Policy-Report-Only',csp);if(new URL(req.url,'http://127.0.0.1').searchParams.get('csp-test')==='enforce')res.setHeader('Content-Security-Policy',csp);res.end(file);
  }catch{res.statusCode=404;res.end()}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
// The isolated enforcement candidate now uses the exact Report-Only policy.
const strictCsp=csp;
assert.match(strictCsp,/(?:^|;\s*)style-src 'self'(?:;|$)/);assert.ok(!strictCsp.includes("'unsafe-inline'"));
const strictServer=createServer(async(req,res)=>{
 try{
  const pathname=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
  if(pathname.startsWith('/api/')){res.statusCode=401;res.setHeader('Content-Type','application/json');res.end(JSON.stringify({error:'Unauthorized'}));return}
  const path=resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
  if(!path.startsWith(root+sep)){res.statusCode=403;res.end();return}
  const file=await readFile(path);res.setHeader('Content-Type',mime[extname(path)]||'application/octet-stream');res.setHeader('Content-Security-Policy',strictCsp);res.end(file);
 }catch{res.statusCode=404;res.end()}
});
await new Promise(r=>strictServer.listen(0,'127.0.0.1',r));
let browser;
try{
 browser=await chromium.launch({headless:true});
 const page=await browser.newPage({viewport:{width:393,height:852},reducedMotion:'reduce'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>localStorage.setItem('dividend-pro',JSON.stringify({p:[{ticker:'TEST',qty:2,cost:20,price:12,div:1,tax:19,target:100,months:'1,7'}],t:[{ticker:'TEST',date:'2026-12-17',side:'buy',qty:2,price:10,fee:0}],d:[{ticker:'TEST',date:'2026-12-29',amount:.25}],h:[]})));
 await page.clock.setFixedTime(new Date('2026-12-31T12:00:00Z'));
 await page.addInitScript(()=>{window.__cspViolations=[];document.addEventListener('securitypolicyviolation',e=>window.__cspViolations.push({directive:e.effectiveDirective,disposition:e.disposition}));});
 const initial=await page.goto('http://127.0.0.1:'+server.address().port);
 assert.equal(initial.headers()['content-security-policy-report-only'],csp);
 assert.equal(initial.headers()['content-security-policy'],undefined);
 // Synthetic violation: an inline script must report, but still execute.
 await page.evaluate(()=>{const s=document.createElement('script');s.textContent='window.__cspProbeExecuted=true';document.head.append(s);s.remove()});
 await page.waitForFunction(()=>window.__cspViolations.some(v=>v.directive.startsWith('script-src')&&v.disposition==='report'));
 assert.equal(await page.evaluate(()=>window.__cspProbeExecuted),true);
 const enforcementPage=await browser.newPage();
 try{
  await enforcementPage.addInitScript(()=>{window.__cspViolations=[];document.addEventListener('securitypolicyviolation',e=>window.__cspViolations.push({directive:e.effectiveDirective,disposition:e.disposition}));});
  const response=await enforcementPage.goto('http://127.0.0.1:'+server.address().port+'/?csp-test=enforce');
  assert.equal(response.headers()['content-security-policy'],csp);
  await enforcementPage.evaluate(()=>{const s=document.createElement('script');s.textContent='window.__cspProbeExecuted=true';document.head.append(s);s.remove()});
  await enforcementPage.waitForFunction(()=>window.__cspViolations.some(v=>v.directive.startsWith('script-src')&&v.disposition==='enforce'));
  assert.equal(await enforcementPage.evaluate(()=>window.__cspProbeExecuted),undefined);
 }finally{await enforcementPage.close();}

 await page.locator('#overview .dividend-home').waitFor();
 assert.equal(await page.locator('header [data-tab="positions"], #accountName').count(),0);
 assert.equal(await page.locator('#accountButton').getAttribute('aria-label'),'Mi cuenta');
 assert.equal(await page.locator('#accountButton svg').count(),1);
 assert.equal(await page.locator('#addPosition').isVisible(),false);
 assert.equal(await page.locator('#overview .modern-valuation .valuation-footer').count(),1);
 assert.match(await page.locator('#overview .valuation-footer').innerText(),/20/);
 assert.equal(await page.locator('#overview .dividend-home .mini-symbol').count(),2);
 assert.equal(await page.locator('#overview .card-heading-icon').count(),2);
 assert.deepEqual(await page.evaluate(async()=>{const {assetBadge}=await import('/js/assets.js');return [assetBadge({ticker:'VGWD'}).kind,assetBadge({ticker:'IE00B8GKDB10'}).kind,assetBadge({ticker:'IBE'}).text,assetBadge({ticker:'TEST'}).kind]}),['vanguard','vanguard','IBE','generic']);
 assert.equal(await page.locator('header h1 small').innerText(),expectedVersion);
 assert.equal((await page.locator('#priceSourceFooter').innerText()).split(' · ')[0],expectedVersion);
 await page.locator('nav [data-tab="more"]').click();await page.locator('#more details').first().evaluate(el=>el.open=true);await page.locator('#uiTheme').selectOption('violet');
 assert.equal(await page.evaluate(()=>document.documentElement.dataset.theme),'violet');
 assert.equal(await page.locator('#nav .nav-liquid-indicator').count(),1);
 assert.equal(await page.locator('#nav .nav-liquid-indicator').evaluate(el=>getComputedStyle(el).transitionDuration),'0s');
 const navIndicator=await page.locator('#nav .nav-liquid-indicator').elementHandle();
 await page.locator('#uiTheme').selectOption('emerald');
 await page.locator('nav [data-tab="positions"]').click();assert.deepEqual(await page.locator('#positions > :not(#positionEditor)').evaluateAll(els=>els.map(e=>e.id)),['portfolioValuation','investmentList','portfolioAnalysis']);
 assert.equal(await page.locator('#portfolioAnalysis').evaluate(el=>el.open),false);
 assert.equal(await page.locator('#addPosition').isVisible(),true);
 assert.equal(await page.locator('#portfolioValuation .modern-valuation .gain-pill').count(),1);
 assert.equal(await page.locator('#positionCards .position-item').count(),1);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 assert.equal(await page.locator('#positionCards .asset-mark').getAttribute('data-brand'),'generic');
 assert.equal(await page.locator('#nav').evaluate(el=>el.style.getPropertyValue('--nav-index')),'1');
 assert.equal(await page.locator('#nav [aria-current="page"]').getAttribute('data-tab'),'positions');
 assert.equal(await navIndicator.evaluate(el=>el===document.querySelector('#nav .nav-liquid-indicator')),true);
 assert.equal(await page.locator('#positions').evaluate(el=>el.getAnimations().filter(a=>a.id==='liquid-motion').length),0);
 assert.deepEqual(await page.locator('#portfolioAnalysisContent > details').evaluateAll(els=>els.map(e=>e.dataset.overviewDetail)),['capital','performance','allocation']);
 assert.equal(await page.locator('#fundProfileEditor, #fundProfileImport, [data-overview-detail="concentration"]').count(),0);
 assert.equal(await page.locator('#positionCards').isVisible(),true);
 assert.equal(await page.locator('#assetCatalogSearch').isVisible(),false);
 await page.locator('#assetCatalogOptions summary').click();await page.locator('#assetCatalogSearch').fill('IE00B8GKDB10');assert.match(await page.locator('#assetCatalogResults').innerText(),/Vanguard/);
 await page.locator('nav [data-tab="upcoming"]').click();
 assert.equal(await page.locator('#upcoming > :first-child').evaluate(el=>!!el.querySelector('#monthGrid')),true);
 assert.equal(await page.locator('#upcoming > :last-child').getAttribute('id'),'dividendReminderOptions');
 assert.equal(await page.locator('#dividendReminderOptions').evaluate(el=>el.open),false);
 assert.equal(await page.locator('#monthGrid').isVisible(),true);
 assert.equal(await page.locator('#enableDividendReminders').isVisible(),false);
 await page.locator('#dividendReminderOptions summary').click();await page.locator('#enableDividendReminders').click();assert.match(await page.locator('#dividendReminderStatus').innerText(),/Avisos activos/);
 await page.locator('#enableDividendReminders').click();await page.locator('nav [data-tab="overview"]').click();
 assert.equal(await page.locator('.dividend-stat-grid').count(),1);
 await page.locator('nav [data-tab="more"]').click();await page.locator('#more [data-tab="reports"]').click();
 assert.match(await page.locator('#rebalanceResult').innerText(),/100\.00/);
 assert.equal(await page.locator('#incomeHeatmap .heatmap>div').count(),12);
 assert.match(await page.locator('#fiscalSummary').innerText(),/0\.25/);
 await page.locator('nav [data-tab="overview"]').click();
 
 assert.equal(await page.locator('#overview .hero').count(),0);
 assert.match(await page.locator('#overview .home-value .big').innerText(),/24/);
 assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--accent').trim().toLowerCase()),'#55f2bd');
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 assert.equal(await page.locator('#overview [data-overview-detail="allocation"]').count(),0);
 await page.locator('[data-income-month="11"]').click();
 assert.match(await page.locator('.received-month').innerText(),/0,25/);
 await page.locator('nav [data-tab="positions"]').click();
 await page.locator('#positions .hero').waitFor();
 assert.match(await page.locator('#positions .hero').innerText(),/24/);
 assert.equal(await page.locator('#positions [data-overview-detail="allocation"]').count(),1);
 await page.locator('#portfolioAnalysis > summary').click();
 await page.locator('#positions [data-overview-detail="capital"] summary').click();
 assert.equal(await page.locator('#positions [data-overview-detail="capital"]').getAttribute('open'),'');
 const chart=page.locator('#positions .interactive-chart');
 await chart.waitFor();
 await chart.press('Home');
 assert.equal(await chart.getAttribute('aria-valuenow'),'0');
 assert.match(await chart.getAttribute('aria-valuetext'),/2026-12-17/);
 assert.match(await page.locator('[data-chart-amount]').innerText(),/20,00/);
 await chart.press('End');
 assert.match(await chart.getAttribute('aria-valuetext'),/2026-12-31/);
 const first=await chart.locator('[data-chart-point="0"]').boundingBox();
 assert.ok(first);
 await page.mouse.click(first.x+first.width/2,first.y+first.height/2);
 assert.equal(await chart.getAttribute('aria-valuenow'),'0');
 assert.equal(await chart.locator('.chart-marker').getAttribute('cx'),await chart.locator('[data-chart-point="0"]').getAttribute('cx'));
 assert.equal(await page.evaluate(()=>getComputedStyle(document.querySelector('.portfolio-stroke')).animationName),'none');
 await page.locator('#positions [data-range="7"]').click();
 assert.equal(await page.locator('#positions .interactive-chart').count(),1);
 await page.locator('#positions [data-range="0"]').click();
 await page.locator('#positionCards summary').click();
 assert.match(await page.locator('#positionCards').innerText(),/TEST/);
 assert.equal(await page.locator('#positions #pt').count(),0);
 assert.equal(await page.locator('#positionEditor').isVisible(),false);
 await page.locator('#addPosition').click();
 assert.equal(await page.locator('#positionEditor').isVisible(),true);
 await page.locator('#cancel').click();
 assert.equal(await page.locator('#positionEditor').isVisible(),false);
 await page.locator('#positionFilterOptions > summary').click();
 await page.locator('#positionSearch').fill('NO_MATCH');
 assert.match(await page.locator('#positionCards').innerText(),/No hay activos/);
 await page.locator('#positionSearch').fill('');
 await page.locator('nav [data-tab="upcoming"]').click();
 await page.locator('#currentMonth').click();
 assert.match(await page.locator('#monthTotals').innerText(),/Cobrado real/);
 await page.locator('[data-dividend-day="2026-12-29"]').click();
 assert.match(await page.locator('#dayDetails').innerText(),/0,25/);
 assert.match(await page.locator('[data-dividend-day="2026-12-29"]').getAttribute('class'),/date-paid/);
 // Separate fixture for calendar states; no real user data is used.
 await page.evaluate(async()=>{const {data}=await import('/js/state.js');const {render}=await import('/js/app.js');data.p.push({ticker:'IBE',qty:1,cost:20,price:20,div:0,tax:19,target:0,months:''});data.e=[{ticker:'TEST',date:'2027-01-03',ex:'',amount:1,state:'estimated',source:''},{ticker:'TEST',date:'2027-01-04',ex:'',amount:2,state:'confirmed',source:''}];render()});
 await page.locator('nav [data-tab="overview"]').click();
 assert.match(await page.locator('.dividend-home').innerText(),/Iberdrola/);
 assert.doesNotMatch(await page.locator('.dividend-home').innerText(),/Bruto orientativo/);
 assert.equal(await page.locator('.dividend-home .div-home-line').filter({hasText:'Iberdrola'}).locator('.confirmed-amount').count(),0);
 assert.doesNotMatch(await page.locator('.dividend-home').innerText(),/Calendario orientativo|Mes orientativo|Pendiente estimado/);
 await page.locator('nav [data-tab="upcoming"]').click();
 await page.locator('#nextMonth').click();
 assert.match(await page.locator('[data-dividend-day="2027-01-03"]').getAttribute('class'),/date-estimated/);
 assert.match(await page.locator('[data-dividend-day="2027-01-04"]').getAttribute('class'),/date-confirmed/);
 await page.locator('#nextMonth').click();
 assert.match(await page.locator('[data-dividend-day="2027-02-01"]').getAttribute('class'),/date-confirmed/);
 await page.locator('[data-dividend-day="2027-02-01"]').click();
 assert.match(await page.locator('#dayDetails').innerText(),/Iberdrola/);
 assert.match(await page.locator('#dayDetails').innerText(),/Fecha publicada/);
 assert.equal(await page.locator('#dayDetails a.reference-source').count(),1);
 await page.evaluate(async()=>{const {data}=await import('/js/state.js');const {render}=await import('/js/app.js');data.p=data.p.filter(p=>p.ticker!=='IBE');data.e=[];render()});
 await page.locator('nav [data-tab="more"]').click();
 await page.locator('#more details').filter({has:page.locator('#uiLang')}).evaluate(el=>el.open=true);
 await page.locator('#uiLang').selectOption('en');
 assert.equal(await page.locator('html').getAttribute('lang'),'en');
 assert.match(await page.locator('nav').innerText(),/Portfolio/);
 await page.locator('#uiLang').selectOption('es');
 assert.equal(await page.locator('html').getAttribute('lang'),'es');
 await page.locator('#more [data-tab="trades"]').click();
 await page.locator('#tradeCards [data-receipt]').click();
 await page.locator('#receiptDialog[open]').waitFor();
 await page.locator('#closeReceipt').click();
 await page.locator('#tradeSearch').fill('NO_MATCH');
 assert.match(await page.locator('#tradeCards').innerText(),/No hay operaciones/);
 await page.evaluate(async()=>{const {encryptVault,decryptVault,vaultWrite,vaultRead}=await import('/js/vault.js');const snapshot={p:[],d:[],t:[],h:[]},password='synthetic-test-password';const encrypted=await encryptVault(snapshot,password);if(JSON.stringify(await decryptVault(encrypted,password))!==JSON.stringify(snapshot))throw Error('Encryption roundtrip');let rejected=false;try{await decryptVault(encrypted,'incorrect-password')}catch{rejected=true}if(!rejected)throw Error('Wrong password accepted');const tampered={...encrypted,ciphertext:encrypted.ciphertext.slice(0)};new Uint8Array(tampered.ciphertext)[0]^=1;rejected=false;try{await decryptVault(tampered,password)}catch{rejected=true}if(!rejected)throw Error('Tampering accepted');await vaultWrite(encrypted);const restored=await vaultRead();if(JSON.stringify(await decryptVault(restored,password))!==JSON.stringify(snapshot))throw Error('IndexedDB roundtrip');});
 const result=await page.evaluate(async()=>{const {tradeRepublicCSV,dividendDuplicate}=await import('/js/imports.js');const header=['date','category','type','symbol','amount','tax','fee','currency','transactionid'],rows=[['2026-12-29','CASH','DIVIDEND','IE00B8GKDB10','0.31','-0.06','','EUR','test-dividend']];const d=tradeRepublicCSV(rows,header).dividends[0];return {amount:d.amount,duplicate:dividendDuplicate(d,[d]),manualDuplicate:dividendDuplicate(d,[{ticker:'VGWD',date:d.date,amount:.25}])}});
 assert.deepEqual(result,{amount:.25,duplicate:true,manualDuplicate:true});
 // Independent automatic-market fixture: no user records, no provider credentials.
 const marketPage=await browser.newPage({viewport:{width:393,height:852},reducedMotion:'reduce'});
 marketPage.on('pageerror',e=>errors.push(e.message));
 await marketPage.clock.setFixedTime(new Date('2026-12-31T12:00:00Z'));
 await marketPage.addInitScript(()=>localStorage.setItem('dividend-pro',JSON.stringify({p:[{ticker:'IBE',qty:2,cost:20,price:11,div:1,tax:19,target:100,months:'2,7'}],t:[{ticker:'IBE',date:'2026-12-17',side:'buy',qty:2,price:10,fee:0}],d:[],h:[]})));
 let marketCalls=0,mode='ok';
 await marketPage.route('**/api/market-history',async route=>{marketCalls++;if(mode==='error')return route.fulfill({status:502,json:{error:'Unavailable'}});return route.fulfill({json:{source:'Sparcero',series:{ES0144580Y14:{mic:'BMEX',currency:'EUR',points:[{date:'2026-12-17',close:11},{date:'2026-12-30',close:13}]}}}})});
 await marketPage.goto('http://127.0.0.1:'+server.address().port);
 await marketPage.waitForFunction(async()=>{const {marketPayload,marketBusy}=await import('/js/market.js');return marketPayload!==null&&!marketBusy;});
 await marketPage.locator('nav [data-tab="positions"]').click();
 assert.match(await marketPage.locator('#positions .hero').innerText(),/26,00/);
 assert.match(await marketPage.locator('#positions .market-asof').innerText(),/2026-12-30/);
 assert.match(await marketPage.locator('#priceSourceFooter').innerText(),/Cierre de mercado · 2026-12-30 · Sparcero/);
 assert.match(await marketPage.locator('#positions .hero').innerText(),/30,00 %/);
 assert.match(await marketPage.locator('#positionCards summary').innerText(),/30,00 %/);
 assert.equal(await marketPage.evaluate(async()=>{const {formatPercent}=await import('/js/localization.js');return formatPercent(1.39,2);}),'1,39 %');
 await marketPage.evaluate(async()=>{const {render}=await import('/js/app.js');const {prefs}=await import('/js/localization.js');prefs.lang='en';render()});
 assert.match(await marketPage.locator('#priceSourceFooter').innerText(),/Market close · 2026-12-30 · Sparcero/);
 assert.match(await marketPage.locator('#positions .hero').innerText(),/30\.00 %/);
 assert.match(await marketPage.locator('#positionCards summary').innerText(),/30\.00 %/);
 assert.equal(await marketPage.evaluate(async()=>{const {formatPercent}=await import('/js/localization.js');return formatPercent(1.39,2);}),'1.39 %');
 await marketPage.evaluate(async()=>{const {render}=await import('/js/app.js');const {prefs}=await import('/js/localization.js');prefs.lang='es';render()});
 assert.match(await marketPage.locator('#positionCards summary').innerText(),/26,00/);
 await marketPage.locator('#positionCards summary').click();
 assert.match(await marketPage.locator('#positionCards').innerText(),/13,00/);
 assert.equal(await marketPage.evaluate(()=>JSON.parse(localStorage.getItem('dividend-pro')).p[0].price),11);
 await marketPage.locator('#portfolioAnalysis > summary').click();
 await marketPage.locator('#positions [data-overview-detail="capital"] summary').click();
 assert.match(await marketPage.locator('#positions .interactive-chart').getAttribute('aria-valuetext'),/2026-12-30/);
 assert.match(await marketPage.locator('#positions .chart-period').innerText(),/incluye aportaciones/);
 assert.equal(marketCalls,1);
 mode='error';
 await marketPage.locator('#loadMarketHistory').click();
 await marketPage.waitForFunction(async()=>{const {marketBusy}=await import('/js/market.js');return !marketBusy;});
 assert.match(await marketPage.locator('#positions .hero').innerText(),/26,00/);
 assert.equal(marketCalls,2);
 assert.match(await marketPage.locator('#priceSourceFooter').innerText(),/Cierre de mercado · 2026-12-30 · Sparcero/);
 await marketPage.evaluate(async()=>{const {render}=await import('/js/app.js');const {setMarketPayload}=await import('/js/market.js');setMarketPayload(null);render()});
 assert.match(await marketPage.locator('#priceSourceFooter').innerText(),/Precios manuales/);
 assert.doesNotMatch(await marketPage.locator('#priceSourceFooter').innerText(),/2026-12-30/);
 await marketPage.evaluate(async()=>{const {render}=await import('/js/app.js');const {prefs}=await import('/js/localization.js');prefs.lang='en';render()});
 assert.match(await marketPage.locator('#priceSourceFooter').innerText(),/Manual prices/);
 await marketPage.evaluate(async()=>{const {render}=await import('/js/app.js');const {prefs}=await import('/js/localization.js');prefs.lang='es';render()});
 assert.match(await marketPage.locator('#positions .hero').innerText(),/22,00/);
 assert.match(await marketPage.locator('#positions .hero').innerText(),/PRECIOS MANUALES/);
 assert.equal(await marketPage.evaluate(()=>JSON.parse(localStorage.getItem('dividend-pro')).p[0].price),11);
 await marketPage.waitForFunction(()=>navigator.serviceWorker.controller!==null);
 await marketPage.context().setOffline(true);
 await marketPage.reload();
 await marketPage.locator('#overview .dividend-home').waitFor();
 assert.match(await marketPage.locator('#overview .home-value').innerText(),/26,00/);
 assert.match(await marketPage.locator('#overview .home-value').innerText(),/Último cierre guardado/);
 await marketPage.context().setOffline(false);
 await marketPage.evaluate(async()=>{
  const {cleanMarket,reconcileMarket}=await import('/js/market.js');
  const {commonClosingQuotes,marketValuationHistory}=await import('/js/finance.js');
  const {data}=await import('/js/state.js');
  const id='ES0144580Y14',other='ES0184262212',at=Date.now();
  const series=(mic,points)=>({mic,currency:'EUR',points});
  const old=cleanMarket({source:'Sparcero',series:{[id]:series('BMEX',[{date:'2026-12-17',close:11},{date:'2026-12-30',close:13}])}},at,true);
  if(!old||old.suspect[id])throw Error('Legacy cache migration failed');
  const incoming=cleanMarket({source:'Sparcero',series:{[id]:series('BMEX',[{date:'2026-12-17',close:110},{date:'2026-12-30',close:130}])}});
  const bad=reconcileMarket(old,incoming);
  if(!bad.suspect[id]||bad.series[id]||bad.retained[id].points.at(-1).close!==13)throw Error('Local scale shift not quarantined');
  if(commonClosingQuotes(data.p,bad,'2026-12-31',data.t)!==null||marketValuationHistory(data.t,data.p,bad,'2026-12-31').points.length)throw Error('Quarantine leaked into calculations');
  const unrelated={...old,suspect:{[other]:{reason:'magnitude_jump'}}};
  if(commonClosingQuotes(data.p,unrelated,'2026-12-31',data.t)?.prices[id]!==13)throw Error('Unrelated ISIN blocked valuation');
  const recovered=reconcileMarket(bad,old);
  if(recovered.suspect[id]||!recovered.series[id])throw Error('Corrected history did not recover');
 });
 await marketPage.close();

 // Corporate-action quarantine through real Worker normalization, intercepted HTTP and browser UI.
 const sanityId='ES0144580Y14',sanityNow=new Date('2026-12-31T12:00:00Z');
 const legacyPoints=[{date:'2026-12-17',close:11},{date:'2026-12-27',close:13}];
 const rescaledPoints=legacyPoints.map(p=>({...p,close:p.close*10}));
 const eventPoints=[...legacyPoints,{date:'2026-12-28',close:130},{date:'2026-12-29',close:131},{date:'2026-12-30',close:132}];
 const secondJump=[...eventPoints.slice(0,-1),{date:'2026-12-30',close:1310}];
 const sanityPortfolio={p:[{ticker:'IBE',qty:2,cost:20,price:11,div:1,tax:19,target:100,months:'2,7'}],t:[{ticker:'IBE',date:'2026-12-17',side:'buy',qty:2,price:10,fee:0}],d:[],h:[]};
 const sanityURL='http://127.0.0.1:'+server.address().port;
 async function sanityFixture(ageDays){
  const page=await browser.newPage({viewport:{width:393,height:852},reducedMotion:'reduce'});
  page.on('pageerror',e=>errors.push(e.message));
  await page.clock.setFixedTime(sanityNow);
  const oldAt=+sanityNow-ageDays*86400000;
  const legacy={at:oldAt,payload:{source:'Sparcero',series:{[sanityId]:{mic:'BMEX',currency:'EUR',points:legacyPoints}}}};
  await page.addInitScript(({portfolio,legacy})=>{
   if(!localStorage.getItem('dividend-pro'))localStorage.setItem('dividend-pro',JSON.stringify(portfolio));
   if(!localStorage.getItem('dividend-pro-market-v1'))localStorage.setItem('dividend-pro-market-v1',JSON.stringify(legacy));
  },{portfolio:sanityPortfolio,legacy});
  const fixture={page,oldAt,points:rescaledPoints,calls:0,last:null};
  await page.route('**/api/market-history',async route=>{
   fixture.calls++;
   const raw={EUR:Object.fromEntries(fixture.points.map(p=>[p.date,{c:p.close}]))};
   const result=await marketHistory({SPARCERO_API_KEY:'synthetic'},async url=>Response.json(new URL(url).searchParams.get('isin')===sanityId?raw:{EUR:{}}),sanityNow);
   fixture.last=result.body;
   await route.fulfill({status:result.status,json:result.body});
  });
  await page.goto(sanityURL);
  return fixture;
 }
 const storedMarket=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('dividend-pro-market-v1')));
 const waitMarket=page=>page.waitForFunction(async()=>{const {marketPayload,marketBusy,marketLoadedAt}=await import('/js/market.js');return !!marketPayload&&!!marketLoadedAt&&!marketBusy});
 const refreshMarket=async fixture=>{
  await waitMarket(fixture.page);const before=fixture.calls;
  await fixture.page.evaluate(async()=>{const {loadMarketHistory}=await import('/js/market.js');await loadMarketHistory()});
  assert.ok(fixture.calls>before,'Expected a new market request');await waitMarket(fixture.page);
 };
 const sf=await sanityFixture(1),sp=sf.page;
 try{
  // Worker sees a uniformly rescaled series as structurally valid. Browser must quarantine before persisting.
  await sp.waitForFunction(async id=>{const {marketPayload,marketBusy}=await import('/js/market.js');return !!marketPayload?.suspect?.[id]&&!marketBusy},sanityId);
  assert.deepEqual(sf.last.series[sanityId].points,rescaledPoints);
  assert.equal(sf.last.suspect?.[sanityId],undefined);
  let saved=await storedMarket(sp);
  assert.equal(saved.payload.series[sanityId],undefined);
  assert.deepEqual(saved.payload.retained[sanityId].points,legacyPoints);
  assert.equal(saved.payload.retained[sanityId].at,sf.oldAt);
  assert.deepEqual(saved.payload.suspect[sanityId].candidatePoints,rescaledPoints);
  assert.match(await sp.locator('#overview .home-value .big').innerText(),/22,00/);
  assert.ok(await sp.locator('#overview [data-market-warning]').isVisible());
  assert.match(await sp.locator('#marketAnnouncement[role=status]').textContent(),/Cotizaciones sospechosas/);
  assert.equal(await sp.locator('#marketAnnouncement').getAttribute('aria-atomic'),'true');
  await sp.locator('nav [data-tab="positions"]').click();
  assert.ok(await sp.locator('#positionCards [data-market-suspect]').isVisible());
  await sp.locator('#portfolioAnalysis > summary').click();
  await sp.locator('#positions [data-overview-detail="performance"] summary').click();
  assert.match(await sp.locator('#positions .performance-total strong').innerText(),/2,00/);
  assert.equal(await sp.locator('#positions [data-chart-mode="market"]').count(),0);
  // Real Worker returns the first event and the entire candidate suffix, not an accepted series.
  sf.points=eventPoints;await refreshMarket(sf);
  assert.equal(sf.last.series[sanityId],undefined);
  assert.deepEqual(sf.last.suspect[sanityId].trustedPoints,legacyPoints);
  assert.deepEqual(sf.last.suspect[sanityId].candidatePoints,eventPoints.slice(2));
  await sp.locator('nav [data-tab="more"]').click();
  await sp.locator('#more [data-tab="reports"]').click();
  const confirmButton=sp.locator('#marketDiagnostics [data-confirm-market="'+sanityId+'"]');
  await confirmButton.waitFor();
  sp.once('dialog',d=>d.dismiss());await confirmButton.click();
  assert.ok((await storedMarket(sp)).payload.suspect[sanityId]);
  const beforeConfirm=sf.calls;
  sp.once('dialog',d=>d.accept());await confirmButton.click();
  await sp.waitForFunction(async id=>{const {marketPayload}=await import('/js/market.js');return !!marketPayload?.approvals?.[id]&&!marketPayload.suspect[id]},sanityId);
  assert.equal(sf.calls,beforeConfirm,'Confirmation must remain local');
  assert.match(await sp.locator('#marketAnnouncement').textContent(),/resuelto/);
  saved=await storedMarket(sp);
  assert.deepEqual(saved.payload.series[sanityId].points,eventPoints.slice(2));
  assert.equal(saved.payload.suspect[sanityId],undefined);
  assert.equal(saved.payload.approvals[sanityId].date,'2026-12-28');
  assert.equal(saved.payload.approvals[sanityId].referenceClose,13);
  assert.equal(saved.payload.approvals[sanityId].observedClose,130);
  assert.equal(await sp.evaluate(()=>JSON.parse(localStorage.getItem('dividend-pro')).p[0].price),11);
  await sp.locator('nav [data-tab="positions"]').click();
  assert.match(await sp.locator('#positions .hero .big').innerText(),/264,00/);
  assert.match(await sp.locator('#priceSourceFooter').innerText(),/Cierre de mercado · 2026-12-30/);
  assert.equal(await sp.locator('#positions [data-market-warning]').count(),0);
  if(!await sp.locator('#portfolioAnalysis').evaluate(el=>el.open))await sp.locator('#portfolioAnalysis > summary').click();
  if(!await sp.locator('#positions [data-overview-detail="capital"]').evaluate(el=>el.open))await sp.locator('#positions [data-overview-detail="capital"] summary').click();
  await sp.locator('#positions [data-chart-mode="market"]').click();
  assert.equal(await sp.locator('#positions .interactive-chart').getAttribute('aria-valuemax'),'2');
  assert.match(await sp.locator('#positions .interactive-chart').getAttribute('aria-valuetext'),/2026-12-30.*264,00/);
  // Cold offline reload: the approved segment and confirmation survive without a provider request.
  await sp.waitForFunction(()=>navigator.serviceWorker.controller!==null);
  await sp.context().setOffline(true);await sp.reload();await sp.locator('#overview .dividend-home').waitFor();
  assert.match(await sp.locator('#overview .home-value .big').innerText(),/264,00/);
  assert.ok((await storedMarket(sp)).payload.approvals[sanityId]);
  // The Worker still reports the same first jump; the local approval must continue to work.
  await sp.context().setOffline(false);await refreshMarket(sf);
  assert.equal(sf.last.series[sanityId],undefined);
  assert.equal(sf.last.suspect[sanityId].date,'2026-12-28');
  assert.deepEqual((await storedMarket(sp)).payload.series[sanityId].points,eventPoints.slice(2));
  assert.match(await sp.locator('#overview .home-value .big').innerText(),/264,00/);
  // A second jump in the candidate suffix must invalidate automatic acceptance of the old approval.
  sf.points=secondJump;await refreshMarket(sf);
  saved=await storedMarket(sp);
  assert.equal(saved.payload.series[sanityId],undefined);
  assert.equal(saved.payload.retained[sanityId].points.at(-1).close,132);
  assert.equal(saved.payload.suspect[sanityId].candidatePoints.at(-1).close,1310);
  assert.ok(saved.payload.approvals[sanityId]);
  assert.match(await sp.locator('#overview .home-value .big').innerText(),/22,00/);
  assert.ok(await sp.locator('#overview [data-market-warning]').isVisible());
  await sp.locator('nav [data-tab="more"]').click();await sp.locator('#more [data-tab="reports"]').click();
  assert.equal(await sp.locator('#marketDiagnostics [data-confirm-market="'+sanityId+'"]').count(),0);
  assert.match(await sp.locator('#marketDiagnostics').innerText(),/otra anomalía/);
  await sp.context().setOffline(true);await sp.reload();await sp.locator('#overview .dividend-home').waitFor();
  assert.match(await sp.locator('#overview .home-value .big').innerText(),/22,00/);
  assert.ok(await sp.locator('#overview [data-market-warning]').isVisible());
  assert.equal(await sp.evaluate(()=>JSON.parse(localStorage.getItem('dividend-pro')).p[0].price),11);
 }finally{await sp.close();}
 // Documented blind spot: a legacy reference older than 30 days cannot detect a uniform rescale.
 const expired=await sanityFixture(31);
 try{
  await expired.page.waitForFunction(async id=>{const {marketPayload,marketBusy}=await import('/js/market.js');return marketPayload?.series?.[id]?.points?.at(-1)?.close===130&&!marketBusy},sanityId);
  const saved=await storedMarket(expired.page);
  assert.deepEqual(saved.payload.series[sanityId].points,rescaledPoints);
  assert.equal(saved.payload.suspect[sanityId],undefined);
  assert.equal(saved.payload.retained[sanityId],undefined);
  assert.match(await expired.page.locator('#overview .home-value .big').innerText(),/260,00/);
 }finally{await expired.page.close();}

 // Legacy JSON migration, actual download/upload, and persistence across reloads.
 const backupPage=await browser.newPage({viewport:{width:393,height:852},acceptDownloads:true});
 backupPage.on('pageerror',e=>errors.push(e.message));
 const baseURL='http://127.0.0.1:'+server.address().port;
 const legacy={p:[{ticker:'TEST',qty:2,cost:20,price:12,div:1,tax:19,target:100,months:'1,7'}],d:[{ticker:'TEST',date:'2026-12-29',amount:.25}],h:[{date:'2026-12-29',cost:20,value:24}],extra:{preserved:true}};
 await backupPage.route('**/api/market-history',r=>r.fulfill({status:503,json:{error:'Unavailable'}}));
 await backupPage.goto(baseURL);
 await backupPage.evaluate(x=>localStorage.setItem('dividend-pro',JSON.stringify(x)),legacy);
 await backupPage.reload();
 await backupPage.waitForFunction(async()=>{const {data}=await import('/js/state.js');return data.schemaVersion===1;});
 assert.equal(await backupPage.evaluate(async()=>{const {localSnapshot}=await import('/js/state.js');return localSnapshot().d[0].amount;}),.25);
 assert.equal(await backupPage.evaluate(()=>JSON.parse(localStorage.getItem('dividend-pro')).schemaVersion),undefined);
 await backupPage.evaluate(async()=>{const {tab}=await import('/js/app.js');return tab('backup');});
 await backupPage.locator('#localBackupInfo').filter({hasText:'Sin exportación JSON registrada'}).waitFor();
 const downloadPromise=backupPage.waitForEvent('download');
 await backupPage.locator('#export').click();
 const download=await downloadPromise;
 const exported=JSON.parse(await readFile(await download.path(),'utf8'));
 assert.equal(exported.schemaVersion,1);
 assert.deepEqual(exported.t,[]);
 assert.deepEqual(exported.d,legacy.d);
 assert.deepEqual(exported.h,legacy.h);
 assert.deepEqual(exported.extra,legacy.extra);
 await backupPage.locator('#localBackupInfo').filter({hasText:'Sin cambios desde la exportación'}).waitFor();
 await backupPage.evaluate(async()=>{const {data,save}=await import('/js/state.js');data.d.push({ticker:'TEST',date:'2026-12-30',amount:.5});save()});
 await backupPage.locator('#localBackupInfo').filter({hasText:'Cambios sin exportar'}).waitFor();
 await backupPage.reload();
 await backupPage.evaluate(async()=>{const {tab}=await import('/js/app.js');return tab('backup');});
 await backupPage.locator('#localBackupInfo').filter({hasText:'Cambios sin exportar'}).waitFor();
 assert.equal(await backupPage.evaluate(async()=>{const {data}=await import('/js/state.js');return data.d.length;}),2);
 const before=await backupPage.evaluate(()=>localStorage.getItem('dividend-pro'));
 await backupPage.locator('#import').setInputFiles({name:'future.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...exported,schemaVersion:99}))});
 await backupPage.locator('#status').filter({hasText:'Versión de copia no compatible'}).waitFor();
 assert.equal(await backupPage.evaluate(()=>localStorage.getItem('dividend-pro')),before);
 backupPage.once('dialog',d=>d.accept());
 await backupPage.locator('#import').setInputFiles({name:'legacy.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(legacy))});
 await backupPage.waitForFunction(async()=>{const {data}=await import('/js/state.js');return data.d.length===1&&data.schemaVersion===1;});
 await backupPage.reload();
 assert.equal(await backupPage.evaluate(async()=>{const {data}=await import('/js/state.js');return data.d[0].amount;}),.25);
 assert.equal(await backupPage.evaluate(async()=>{const {data}=await import('/js/state.js');return data.extra.preserved;}),true);
 await backupPage.locator('#accountButton').click();
 await backupPage.locator('#portablePassword').fill('synthetic-portable-password');
 await backupPage.locator('#preparePortable').click();
 await backupPage.locator('#portableStatus').filter({hasText:'Copia cifrada preparada'}).waitFor();
 const portableDownloadPromise=backupPage.waitForEvent('download');
 await backupPage.locator('#downloadPortable').click();
 const portableDownloadFile=await portableDownloadPromise;
 const portableBytes=await readFile(await portableDownloadFile.path());
 const portableEnvelope=JSON.parse(portableBytes.toString('utf8'));
 await backupPage.evaluate(()=>{Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>true});Object.defineProperty(navigator,'share',{configurable:true,value:async()=>{throw new DOMException('Unsupported file','NotAllowedError')}})});
 const fallbackDownloadPromise=backupPage.waitForEvent('download');
 await backupPage.locator('#sharePortable').click();
 const fallbackDownload=await fallbackDownloadPromise;
 assert.deepEqual(await readFile(await fallbackDownload.path()),portableBytes);
 await backupPage.locator('#portableStatus').filter({hasText:'Compartir no disponible'}).waitFor();
 await backupPage.evaluate(()=>Object.defineProperty(navigator,'share',{configurable:true,value:async()=>{throw new DOMException('Cancelled','AbortError')}}));
 let cancelledDownloads=0;const onCancelledDownload=()=>cancelledDownloads++;backupPage.on('download',onCancelledDownload);
 await backupPage.locator('#sharePortable').click();
 await backupPage.locator('#portableStatus').filter({hasText:'Compartir cancelado'}).waitFor();
 assert.equal(cancelledDownloads,0);backupPage.off('download',onCancelledDownload);
 
 assert.equal(portableEnvelope.version,1);assert.equal(portableEnvelope.p,undefined);
 const decodedPortable=await backupPage.evaluate(async envelope=>{const {decryptSync}=await import('/js/sync-crypto.js');return decryptSync(envelope,'synthetic-portable-password')},portableEnvelope);
 assert.equal(decodedPortable.d[0].amount,.25);
 await backupPage.evaluate(async()=>{const {data,save}=await import('/js/state.js');data.d.push({ticker:'TEST',date:'2026-12-30',amount:3});save()});
 const changedBefore=await backupPage.evaluate(()=>localStorage.getItem('dividend-pro'));
 await backupPage.locator('#portablePassword').fill('wrong-portable-password');
 await backupPage.locator('#portableFile').setInputFiles({name:'encrypted.json',mimeType:'application/json',buffer:portableBytes});
 await backupPage.locator('#portableStatus').filter({hasText:'Contraseña incorrecta'}).waitFor();
 assert.equal(await backupPage.evaluate(()=>localStorage.getItem('dividend-pro')),changedBefore);
 await backupPage.locator('#portablePassword').fill('synthetic-portable-password');
 backupPage.once('dialog',d=>d.accept());
 await backupPage.locator('#portableFile').setInputFiles({name:'encrypted.json',mimeType:'application/json',buffer:portableBytes});
 await backupPage.locator('#portableStatus').filter({hasText:'Cartera recuperada'}).waitFor();
 assert.equal(await backupPage.evaluate(async()=>{const {data}=await import('/js/state.js');return data.d.length}),1);
 assert.equal(await backupPage.evaluate(async()=>{const {vaultRead,decryptVault}=await import('/js/vault.js');return (await decryptVault(await vaultRead(),'synthetic-portable-password')).d.length}),2);
 await backupPage.close();
 // Economic result reconciles purchases, partial sales, fees and net dividends.
 const performancePage=await browser.newPage({viewport:{width:393,height:852}});
 performancePage.on('pageerror',e=>errors.push(e.message));
 await performancePage.clock.setFixedTime(new Date('2026-12-31T12:00:00Z'));
 await performancePage.addInitScript(()=>localStorage.setItem('dividend-pro',JSON.stringify({p:[{ticker:'TEST',qty:6,cost:61.2,price:11,div:0,tax:19,target:100,months:''}],t:[{ticker:'TEST',date:'2026-12-01',side:'buy',qty:10,price:10,fee:2},{ticker:'TEST',date:'2026-12-15',side:'sell',qty:4,price:12,fee:1}],d:[{ticker:'TEST',date:'2026-12-20',amount:2,gross:2.5,tax:.5,fee:0}],h:[]})));
 await performancePage.route('**/api/market-history',r=>r.fulfill({status:503,json:{error:'Unavailable'}}));
 await performancePage.goto('http://127.0.0.1:'+server.address().port);
 await performancePage.waitForFunction(async()=>{const {marketBusy}=await import('/js/market.js');return !marketBusy;});
 await performancePage.locator('nav [data-tab="positions"]').click();
 const perf=performancePage.locator('[data-overview-detail="performance"]');
 await performancePage.locator('#portfolioAnalysis > summary').click();
 await perf.locator('summary').click();
 assert.match(await perf.locator('.performance-total').innerText(),/13,00/);
 assert.match(await perf.locator('.performance-row').filter({hasText:'Resultado realizado'}).innerText(),/6,20/);
 assert.match(await perf.locator('.performance-row').filter({hasText:'Resultado latente'}).innerText(),/4,80/);
 assert.match(await perf.locator('.performance-row').filter({hasText:'Dividendos netos'}).innerText(),/2,00/);
 assert.match(await perf.locator('.performance-row').filter({hasText:'Gastos de operaciones'}).innerText(),/3,00/);
 await performancePage.evaluate(async()=>{const {data}=await import('/js/state.js');const {render}=await import('/js/app.js');data.p[0].cost=60;render()});
 assert.match(await perf.locator('.performance-total').innerText(),/—/);
 assert.match(await perf.innerText(),/Historial insuficiente/);
 await performancePage.close();
 // Duplicate review: distinct broker IDs, ambiguous rows and repeated imports.
 const dupPage=await browser.newPage({viewport:{width:393,height:852}});
 dupPage.on('pageerror',e=>errors.push(e.message));
 await dupPage.clock.setFixedTime(new Date('2026-12-31T12:00:00Z'));
 await dupPage.route('**/api/market-history',r=>r.fulfill({status:503,json:{error:'Unavailable'}}));
 await dupPage.goto('http://127.0.0.1:'+server.address().port);
 await dupPage.evaluate(async()=>{const {tab}=await import('/js/app.js');const {stage}=await import('/js/import-ui.js');tab('importops');const t={ticker:'VHYL',date:'2026-12-17',side:'buy',qty:1,price:50,fee:1};stage([{...t,reference:'R1'},{...t,reference:'R2'},{...t,ticker:'IE00B8GKDB10'}])});
 const checks=dupPage.locator('#opReview input[data-op-row]');
 assert.equal(await checks.nth(0).isChecked(),true);
 assert.equal(await checks.nth(1).isChecked(),true);
 assert.equal(await checks.nth(2).isChecked(),false);
 assert.equal(await checks.nth(2).isEnabled(),true);
 await dupPage.locator('#opConfirm').check();
 await dupPage.locator('#opApply').click();
 await dupPage.waitForFunction(async()=>{const {data}=await import('/js/state.js');return data.t.length===2;});
 assert.equal(await dupPage.evaluate(async()=>{const {data}=await import('/js/state.js');return data.p[0].cost;}),102);
 await dupPage.evaluate(async()=>{const {data}=await import('/js/state.js');const {stage}=await import('/js/import-ui.js');const t=data.t[0];stage([{...t,reference:' R1 '},{...t,price:51},{...t,reference:''}])});
 assert.equal(await checks.nth(0).isDisabled(),true);
 assert.equal(await checks.nth(1).isDisabled(),true);
 assert.equal(await checks.nth(2).isChecked(),false);
 dupPage.once('dialog',d=>d.dismiss());
 await checks.nth(2).click();
 assert.equal(await checks.nth(2).isChecked(),false);
 dupPage.once('dialog',d=>d.accept());
 await checks.nth(2).check();
 await dupPage.locator('#opConfirm').check();
 await dupPage.locator('#opApply').click();
 await dupPage.waitForFunction(async()=>{const {data}=await import('/js/state.js');return data.t.length===3;});
 assert.equal(await dupPage.evaluate(async()=>{const {data}=await import('/js/state.js');return data.p.length;}),1);
 assert.equal(await dupPage.evaluate(async()=>{const {data}=await import('/js/state.js');return data.p[0].cost;}),153);
 await dupPage.close();
 // Calendar export: date-only events, opt-in tentative events and UTF-8 escaping.
 const icsPage=await browser.newPage({viewport:{width:393,height:852},acceptDownloads:true});
 icsPage.on('pageerror',e=>errors.push(e.message));
 await icsPage.clock.setFixedTime(new Date('2026-12-31T12:00:00Z'));
 await icsPage.addInitScript(()=>localStorage.setItem('dividend-pro',JSON.stringify({p:[],t:[],d:[],h:[],e:[{ticker:'TEST',date:'2027-01-15',ex:'2027-01-12',amount:123.45,state:'confirmed',source:'private note'},{ticker:'OTHER',date:'2027-02-01',ex:'',amount:42,state:'estimated',source:''},{ticker:'PAID',date:'2027-01-10',ex:'',amount:2,state:'confirmed',source:'',paid:true}]})));
 await icsPage.goto('http://127.0.0.1:'+server.address().port);
 await icsPage.evaluate(async()=>{const {tab}=await import('/js/app.js');return tab('upcoming');});
 await icsPage.locator('#calendarExportOptions summary').click();
 await icsPage.locator('#icsReminder').check();
 const dlPromise=icsPage.waitForEvent('download');
 await icsPage.locator('#exportICS').click();
 const dl=await dlPromise;
 const ics=await readFile(await dl.path(),'utf8');
 assert.equal(dl.suggestedFilename(),'dividend-calendar-2026-12-31.ics');
 assert.match(ics,/DTSTART;VALUE=DATE:20270115\r\nDTEND;VALUE=DATE:20270116/);
 assert.match(ics,/DTSTART;VALUE=DATE:20270112/);
 assert.equal((ics.match(/BEGIN:VEVENT/g)||[]).length,2);
 assert.match(ics,/TRIGGER:-P1D/);
 assert.doesNotMatch(ics,/123\.45|private note|OTHER|PAID/);
 await icsPage.locator('#icsEstimated').check();
 const dl2Promise=icsPage.waitForEvent('download');
 await icsPage.locator('#exportICS').click();
 const ics2=await readFile(await (await dl2Promise).path(),'utf8');
 assert.match(ics2,/STATUS:TENTATIVE/);
 assert.equal((ics2.match(/BEGIN:VEVENT/g)||[]).length,3);
 const edge=await icsPage.evaluate(async()=>{const {calendarExportEntries,buildDividendICS}=await import('/js/calendar.js');const entries=calendarExportEntries([{ticker:'VHYL',date:'2027-01-15',ex:'2026-12-01',state:'confirmed'},{ticker:'OTHER',date:'2028-01-01',state:'confirmed'}],[{ticker:'IE00B8GKDB10',date:'2027-01-15',ex:''},{ticker:'X',date:''}],'2026-12-31',{exDates:true});const payload=buildDividendICS([{asset:'X',ticker:'á'.repeat(60)+'\nBEGIN:VEVENT',date:'2027-01-15',type:'payment',kind:'manual'}],new Date('2026-12-31T12:00:00Z'));return {entries,payload,foldOK:payload.split('\r\n').every(l=>new TextEncoder().encode(l).length<=75)}});
 assert.equal(edge.entries.length,1);assert.equal(edge.entries[0].kind,'published');
 assert.equal(edge.foldOK,true);assert.equal((edge.payload.match(/(?:^|\r\n)BEGIN:VEVENT\r\n/g)||[]).length,1);
 await icsPage.close();
 const protectPage=await browser.newPage({viewport:{width:393,height:852}});
 protectPage.on('pageerror',e=>errors.push(e.message));
 await protectPage.goto('http://127.0.0.1:'+server.address().port);
 await protectPage.locator('#accountButton').click();
 await protectPage.locator('#accountProtectPassword').fill('synthetic-local-password');
 await protectPage.locator('#accountProtectForm button').click();
 await protectPage.locator('#accountProtectStatus').filter({hasText:'Respaldo local cifrado creado'}).waitFor();
 const protectedCopy=await protectPage.evaluate(async()=>{const {vaultRead,decryptVault}=await import('/js/vault.js');return decryptVault(await vaultRead(),'synthetic-local-password')});
 assert.ok(Array.isArray(protectedCopy.d));
 await protectPage.close();
 // Automatic encrypted cloud backup: first save, update, conflict protection.
 const cloudPage=await browser.newPage({viewport:{width:393,height:852}});
 cloudPage.on('pageerror',e=>errors.push(e.message));
 let remote={version:null,envelope:null},writes=0;
 const pw='synthetic-cloud-password';
 await cloudPage.route('**/api/account',r=>r.fulfill({json:{email:'test@example.invalid',syncAvailable:true,syncProtocol:1}}));
 await cloudPage.route('**/api/portfolio',async r=>{if(r.request().method()==='GET')return r.fulfill({json:remote});const input=r.request().postDataJSON();if(input.version!==remote.version)return r.fulfill({status:409,json:{error:'Conflict'}});assert.deepEqual(Object.keys(input.envelope).sort(),['ciphertext','iv','salt','version']);writes++;remote={version:String(writes).padStart(64,'0'),envelope:input.envelope};return r.fulfill({json:{version:remote.version}})});
 await cloudPage.goto('http://127.0.0.1:'+server.address().port);
 await cloudPage.locator('#accountButton').click();
 await cloudPage.locator('#cloudControls').waitFor();
 await cloudPage.locator('#syncPassword').fill(pw);
 cloudPage.once('dialog',d=>d.accept());
 await cloudPage.locator('#cloudAuto').click();
 await cloudPage.locator('#cloudStatus').filter({hasText:'Copia automática cifrada guardada'}).waitFor();
 assert.equal(writes,1);
 await cloudPage.evaluate(async()=>{const {data,save}=await import('/js/state.js');data.d.push({ticker:'TEST',date:'2026-12-30',amount:1});save();window.dispatchEvent(new Event('online'))});
 await cloudPage.waitForFunction(()=>document.querySelector('#cloudAuto').disabled===false);
 await cloudPage.waitForTimeout(100);
 assert.equal(writes,2);
 const restored=await cloudPage.evaluate(async({envelope,pw})=>{const {decryptSync}=await import('/js/sync-crypto.js');return decryptSync(envelope,pw)},{envelope:remote.envelope,pw});
 assert.equal(restored.d[0].amount,1);
 remote={...remote,version:'f'.repeat(64)};
 await cloudPage.evaluate(async()=>{const {data,save}=await import('/js/state.js');data.d.push({ticker:'TEST',date:'2026-12-31',amount:2});save();window.dispatchEvent(new Event('online'))});
 await cloudPage.locator('#cloudStatus').filter({hasText:'Guardado automático detenido'}).waitFor();
 assert.equal(writes,2);
 await cloudPage.close();


 // R09: actual strict policy on a separate origin, including worker responses.
 const strict=await browser.newPage({viewport:{width:393,height:852},reducedMotion:'reduce'});
 try{
  const strictOrigin='http://127.0.0.1:'+strictServer.address().port;
  const workerRequests=[],workerErrors=[],strictErrors=[],externalRequests=[];
  strict.on('pageerror',e=>strictErrors.push(e.message));
  strict.on('console',m=>{if(m.type()==='error'&&/Content Security Policy|violates.*directive|Refused to apply inline style|Refused to execute/i.test(m.text()))workerErrors.push(m.text())});
  strict.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==strictOrigin)externalRequests.push(r.url())});
  strict.on('response',r=>{if(/\/vendor\/(?:pdf\.worker\.mjs|worker\.min\.js|core\/.*(?:\.wasm|\.js)|lang\/.*\.gz)(?:\?|$)/.test(r.url()))workerRequests.push({path:new URL(r.url()).pathname,status:r.status(),csp:r.headers()['content-security-policy']})});
  await strict.addInitScript(()=>{window.__strictViolations=[];document.addEventListener('securitypolicyviolation',e=>window.__strictViolations.push({directive:e.effectiveDirective,disposition:e.disposition,blocked:e.blockedURI,source:e.sourceFile,line:e.lineNumber}));});
  await strict.addInitScript(()=>{if(!localStorage.getItem('dividend-pro'))localStorage.setItem('dividend-pro',JSON.stringify({p:[{ticker:'TEST',qty:2,cost:20,price:12,div:1,tax:19,target:60,months:'1,7'},{ticker:'OTHER',qty:1,cost:10,price:16,div:0,tax:19,target:40,months:''}],t:[{ticker:'TEST',date:'2026-12-17',side:'buy',qty:2,price:10,fee:0},{ticker:'OTHER',date:'2026-12-17',side:'buy',qty:1,price:10,fee:0}],d:[{ticker:'TEST',date:'2026-12-29',amount:.75},{ticker:'OTHER',date:'2026-11-29',amount:.25}],h:[]}))});
  await strict.clock.setFixedTime(new Date('2026-12-31T12:00:00Z'));
  const response=await strict.goto(strictOrigin+'/');assert.equal(response.headers()['content-security-policy'],strictCsp);
  await strict.locator('#overview .dividend-home').waitFor();
  const violations=()=>strict.evaluate(()=>window.__strictViolations);
  async function checkClean(component){
   // Deliver queued securitypolicyviolation events before evaluating the stage.
   await strict.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   const events=await violations();console.log('Strict CSP '+component+': '+events.length+' document violations; '+workerErrors.length+' CSP console errors');
   assert.deepEqual(events,[],component+' legitimate CSP violations');
   assert.deepEqual(workerErrors,[],component+' CSP console errors');
  }
  await checkClean('initial render');
  // Negative and positive probes use separate elements; compare computed values, not attribute text.
  const probe=await strict.evaluate(()=>{
   const results={};
   const host=document.createElement('div');host.id='strict-probe';document.body.append(host);
   const child=()=>{const el=document.createElement('div');host.append(el);return el};
   const style=document.createElement('style');style.textContent='#strict-probe .csp-sheet-probe {height:91px}';document.head.append(style);
   const sheet=child();sheet.className='csp-sheet-probe';results.sheet=getComputedStyle(sheet).height;
   const html=child();html.innerHTML='<div style="height:92px"></div>';results.html=getComputedStyle(html.firstElementChild).height;
   const attr=child();attr.setAttribute('style','height:93px');results.attr=getComputedStyle(attr).height;
   const text=child();text.style.cssText='height:94px';results.cssText=getComputedStyle(text).height;
   const prop=child();prop.style.height='95px';results.prop=getComputedStyle(prop).height;
   const custom=child();custom.style.setProperty('--probe-height','96px');custom.style.height='var(--probe-height)';results.custom=getComputedStyle(custom).height;
   style.remove();host.remove();return results;
  });
  assert.notEqual(probe.sheet,'91px');assert.notEqual(probe.html,'92px');assert.notEqual(probe.attr,'93px');
  // cssText behavior is measured rather than assumed; production does not use it.
  assert.equal(probe.prop,'95px');assert.equal(probe.custom,'96px');
  await strict.waitForFunction(()=>window.__strictViolations.filter(v=>v.disposition==='enforce'&&v.directive.startsWith('style-src')).length>=3);
  const negative=await violations();
  assert.ok(negative.every(v=>v.disposition==='enforce'&&v.directive.startsWith('style-src')));
  console.log('Strict CSP probes: '+JSON.stringify(probe)+'; deliberate violations='+negative.length);
  // New document and listeners isolate deliberate violations from actual application operations.
  await strict.reload();await strict.locator('#overview .dividend-home').waitFor();workerErrors.length=0;
  await checkClean('post-probe reload');
  const tabStrict=async id=>{await strict.evaluate(async id=>{const {tab}=await import('/js/app.js');tab(id)},id)};
  const computed=async(selector,property)=>strict.locator(selector).evaluate((el,p)=>getComputedStyle(el).getPropertyValue(p),property);
  const closeTo=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1,'Expected '+expected+' got '+actual);
  await strict.locator('#overview [data-overview-detail="income"]').evaluate(el=>el.open=true);
  const received=strict.locator('.received-track>span');
  assert.equal(await received.count(),12);
  closeTo(await received.nth(11).evaluate(e=>e.getBoundingClientRect().height),await received.nth(11).evaluate(e=>e.parentElement.clientHeight));
  closeTo(await received.nth(10).evaluate(e=>e.getBoundingClientRect().height),await received.nth(10).evaluate(e=>e.parentElement.clientHeight/3));
  const income=strict.locator('#overview .income-asset .track>div');
  assert.equal(await income.count(),2);
  const shares=await income.evaluateAll(es=>es.map(e=>e.getBoundingClientRect().width/e.parentElement.clientWidth).sort((a,b)=>a-b));
  closeTo(shares[0]*100,25);closeTo(shares[1]*100,75);
  for(const [id,index] of [['overview',0],['positions',1],['upcoming',2],['more',3]]){
   await tabStrict(id);
   assert.equal(await strict.locator('#nav').evaluate(e=>getComputedStyle(e).getPropertyValue('--nav-index').trim()),String(index));
   assert.equal(await strict.locator('#nav [aria-current="page"]').getAttribute('data-tab'),id);
  }
  await tabStrict('positions');await strict.locator('#portfolioAnalysis').evaluate(el=>el.open=true);await strict.locator('[data-overview-detail="allocation"]').evaluate(el=>el.open=true);
  const gradient=await computed('.allocation .donut','background-image');assert.match(gradient,/conic-gradient/);assert.match(gradient,/60%/);
  assert.equal(await computed('.allocation .dot.allocation-color-0','background-color'),'rgb(85, 242, 189)');
  assert.equal(await computed('.allocation .dot.allocation-color-1','background-color'),'rgb(145, 188, 255)');
  await strict.locator('[data-overview-detail="capital"]').evaluate(el=>el.open=true);
  await strict.locator('#positions .interactive-chart').press('Home');assert.equal(await strict.locator('#positions .interactive-chart').getAttribute('aria-valuenow'),'0');
  await tabStrict('calendar');await strict.locator('#year').fill('2026');
  const bars=strict.locator('#cal .bar');assert.equal(await bars.count(),24);
  assert.ok(await bars.nth(0).evaluate(e=>e.getBoundingClientRect().height)>0);
  assert.ok(await bars.nth(23).evaluate(e=>e.getBoundingClientRect().height)>0);
  await tabStrict('reports');await strict.locator('#reportYear').fill('2026');await strict.locator('#reportYear').dispatchEvent('change');
  assert.equal(await strict.locator('#incomeHeatmap .heatmap>div').count(),12);
  const heat=strict.locator('#incomeHeatmap .heatmap>div');
  assert.equal(await heat.nth(11).evaluate(e=>Number(getComputedStyle(e).getPropertyValue('--heat'))),1);
  assert.equal(await heat.nth(0).evaluate(e=>Number(getComputedStyle(e).getPropertyValue('--heat'))),0);
  assert.notEqual(await heat.nth(0).evaluate(e=>getComputedStyle(e).backgroundColor),await heat.nth(11).evaluate(e=>getComputedStyle(e).backgroundColor));
  assert.equal(await strict.locator('svg[style], svg [style]').count(),0);
  await checkClean('charts, navigation, SVG');
  await tabStrict('importops');await strict.locator('#photoTools').evaluate(el=>el.open=true);
  // Minimal valid text PDF with byte offsets and a standard font, no fixtures on disk.
  function syntheticPdf(){
   const stream='BT /F1 20 Tf 40 720 Td (SYNTHETIC PDF CHECK) Tj ET\n';
   const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+Buffer.byteLength(stream)+' >>\nstream\n'+stream+'endstream'];
   let pdf='%PDF-1.4\n',offsets=[0];for(let i=0;i<objects.length;i++){offsets.push(Buffer.byteLength(pdf));pdf+=(i+1)+' 0 obj\n'+objects[i]+'\nendobj\n'}
   const xref=Buffer.byteLength(pdf);pdf+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';return Buffer.from(pdf);
  }
  await strict.locator('#opFile').setInputFiles({name:'synthetic.pdf',mimeType:'application/pdf',buffer:syntheticPdf()});
  await strict.waitForFunction(()=>!document.querySelector('#opFile').disabled&&document.querySelector('#docText').value.trim().length>0,undefined,{timeout:60000});
  assert.match(await strict.locator('#docText').inputValue(),/SYNTHETIC PDF CHECK/);
  assert.equal(await strict.locator('#opDocument iframe').count(),0);
  const download= strict.waitForEvent('download');await strict.locator('#opDocument a[download]').click();assert.equal((await download).suggestedFilename(),'synthetic.pdf');
  await checkClean('PDF.js real text extraction');
  const png=await strict.evaluate(()=>{const canvas=document.createElement('canvas');canvas.width=1100;canvas.height=420;const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,1100,420);ctx.fillStyle='#000';ctx.font='bold 56px Arial';ctx.fillText('SYNTHETIC OCR CHECK',35,85);ctx.font='44px Arial';ctx.fillText('Compra',35,170);ctx.fillText('Cantidad: 2',35,250);ctx.fillText('Precio: 10 EUR',35,330);return canvas.toDataURL('image/png').split(',')[1]});
  await strict.locator('#autoPhotoImport').uncheck();
  await strict.locator('#opFile').setInputFiles({name:'synthetic.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  await strict.waitForFunction(()=>!document.querySelector('#opFile').disabled&&document.querySelector('#docText').value.trim().length>0,undefined,{timeout:120000});
  assert.match(await strict.locator('#docText').inputValue(),/SYNTHETIC\s+OCR\s+CHECK/i);
  await checkClean('Tesseract real image OCR');
  assert.ok(workerRequests.some(r=>r.path.endsWith('/pdf.worker.mjs')&&r.status===200&&r.csp===strictCsp),'PDF worker not loaded under strict CSP');
  assert.ok(workerRequests.some(r=>r.path.endsWith('/worker.min.js')&&r.status===200&&r.csp===strictCsp),'OCR worker not loaded under strict CSP');
  assert.ok(workerRequests.some(r=>r.path.includes('/core/')&&r.status===200),'OCR core not loaded');
  console.log('Strict CSP local worker resources: '+workerRequests.map(r=>r.path).join(', '));
  assert.deepEqual(externalRequests,[]);assert.deepEqual(strictErrors,[]);
  console.log('Strict CSP: chart geometry, navigation, SVG, PDF and OCR passed');
 }finally{await strict.close()}

 // Liquid Glass visual regression. Existing functional/security assertions above remain unchanged.
 const design=await browser.newPage({viewport:{width:393,height:852},reducedMotion:'reduce'});
 design.on('pageerror',e=>errors.push(e.message));
 const external=[];
 const origin='http://127.0.0.1:'+server.address().port;
 design.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==origin)external.push(r.url())});
 await design.addInitScript(()=>localStorage.setItem('dividend-pro',JSON.stringify({p:[{ticker:'TEST',qty:2,cost:20,price:12,div:1,tax:19,target:100,months:'1,7'}],t:[{ticker:'TEST',date:'2026-12-17',side:'buy',qty:2,price:10,fee:0}],d:[{ticker:'TEST',date:'2026-12-29',amount:.25}],h:[]})));
 await design.addInitScript(()=>{window.__designCsp=[];document.addEventListener('securitypolicyviolation',e=>window.__designCsp.push({directive:e.effectiveDirective,disposition:e.disposition,blocked:e.blockedURI}));});
 const designCspClean=async()=>{await design.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));assert.deepEqual(await design.evaluate(()=>window.__designCsp),[],'Unexpected Liquid Glass CSP violations')};
 await design.goto(origin);await design.locator('#overview .modern-valuation').waitFor();
 const blurInfo=()=>design.evaluate(()=>[...document.querySelectorAll('body *')].filter(e=>e.getClientRects().length).map(e=>({id:e.id||e.className,filter:getComputedStyle(e).backdropFilter})).filter(e=>e.filter&&e.filter!=='none'));
 function luminance(rgb){const c=rgb.map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return c[0]*.2126+c[1]*.7152+c[2]*.0722}
 function contrast(a,b){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
 // Capture the actual composited background beneath each text run, not the opaque token.
 // A test-only text-fill override removes glyphs without changing layout or backgrounds.
 async function renderedContrast(selector,theme){
  const target=design.locator(selector).first();
  await target.scrollIntoViewIfNeeded();
  const probe=await target.evaluate(el=>{
   const node=[...el.childNodes].find(n=>n.nodeType===Node.TEXT_NODE&&n.textContent.trim());
   const range=document.createRange();if(node)range.selectNodeContents(node);else range.selectNodeContents(el);
   const rects=[...range.getClientRects()].filter(r=>r.width>2&&r.height>2);
   const color=getComputedStyle(el).color.match(/[\d.]+/g).slice(0,3).map(Number);
   return {color,rects:rects.map(r=>({x:r.x,y:r.y,w:r.width,h:r.height}))};
  });
  assert.ok(probe.rects.length,selector+' has no rendered text');
  const previous=await target.evaluate(el=>{const old=['-webkit-text-fill-color','text-shadow'].map(p=>[p,el.style.getPropertyValue(p),el.style.getPropertyPriority(p)]);el.style.setProperty('-webkit-text-fill-color','transparent','important');el.style.setProperty('text-shadow','none','important');return old});
  let png;
  try{png=(await design.screenshot({scale:'css',animations:'disabled'})).toString('base64')}
  finally{await target.evaluate((el,old)=>{for(const [p,v,priority] of old){if(v)el.style.setProperty(p,v,priority);else el.style.removeProperty(p)}if(!el.style.length)el.removeAttribute('style')},previous)}
  const samples=await design.evaluate(async({png,rects})=>{
   const bytes=Uint8Array.from(atob(png),c=>c.charCodeAt(0));
   const bitmap=await createImageBitmap(new Blob([bytes],{type:'image/png'}));
   const canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height;
   const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(bitmap,0,0);bitmap.close();
   const colors=new Set();
   for(const r of rects){
    const x=Math.max(0,Math.ceil(r.x)+1),y=Math.max(0,Math.ceil(r.y)+1);
    const w=Math.min(canvas.width-x,Math.floor(r.x+r.w)-x-1),h=Math.min(canvas.height-y,Math.floor(r.y+r.h)-y-1);
    if(w<1||h<1)continue;
    const pixels=ctx.getImageData(x,y,w,h).data;
    for(let i=0;i<pixels.length;i+=4)colors.add(pixels[i]+','+pixels[i+1]+','+pixels[i+2]);
   }
   return [...colors].map(c=>c.split(',').map(Number));
  },{png,rects:probe.rects});
  assert.ok(samples.length,'No visible contrast samples: '+selector);
  const minimum=Math.min(...samples.map(bg=>contrast(probe.color,bg)));
  assert.ok(minimum>=4.5,theme+' '+selector+' composited contrast '+minimum.toFixed(2)+' < 4.5');
  return minimum;
 }
 async function selectAppearance(theme,glass){
  await design.locator('nav [data-tab="more"]').click();await design.locator('#more details').first().evaluate(el=>el.open=true);
  await design.locator('#uiTheme').selectOption(theme);await design.locator('#uiGlass').selectOption(glass);
  await design.locator('nav [data-tab="overview"]').click();await design.evaluate(()=>scrollTo(0,0));
 }
 try{
  for(const [theme,primary] of [['emerald','#55f2bd'],['midnight','#91b9ff'],['violet','#cca9ff']]){
   await selectAppearance(theme,'on');
   assert.equal(await design.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--primary').trim().toLowerCase()),primary);
   const surfaces=await blurInfo();assert.ok(surfaces.length<=3,'Blur budget exceeded');
   assert.ok(surfaces.every(e=>Number(e.filter.match(/blur\(([\d.]+)px\)/)?.[1])<=18),'Blur radius exceeded');
   const supported=await design.evaluate(()=>CSS.supports('backdrop-filter','blur(1px)')&&CSS.supports('selector(:has(*))'));
   if(supported)assert.equal(surfaces.length,3,'Expected exactly three glass surfaces');
   const measured=[];
   const ambient=await design.evaluate(()=>{const s=getComputedStyle(document.body,'::before');return {position:s.position,pointer:s.pointerEvents,attachment:s.backgroundAttachment,background:s.backgroundImage,animation:s.animationName,willChange:s.willChange}});
   assert.equal(ambient.position,'fixed');assert.equal(ambient.pointer,'none');assert.equal(ambient.animation,'none');assert.equal(ambient.willChange,'auto');assert.ok(!ambient.attachment.includes('fixed'));assert.equal((ambient.background.match(/radial-gradient/g)||[]).length,3);
   if(supported){assert.match(await design.locator('#nav').evaluate(e=>getComputedStyle(e).backdropFilter),/blur\(18px\)/);assert.match(await design.locator('#overview .modern-valuation').evaluate(e=>getComputedStyle(e).backdropFilter),/blur\(16px\)/);}
   assert.equal(await design.locator('#overview .dividend-home').evaluate(e=>getComputedStyle(e).backdropFilter),'none');
   for(const selector of ['header h1','header h1 small','#overview .modern-valuation .big','#overview .modern-valuation .div-home-head small','#overview .gain-pill','#nav button.active span','#nav button:not(.active) span']){
    measured.push(await renderedContrast(selector,theme));
   }
   measured.push(await renderedContrast('#overview .dividend-insights .big',theme));
   assert.equal(await design.locator('#overview .dividend-insights').evaluate(e=>getComputedStyle(e).backdropFilter),'none');
   // Render the peak of the primary orb across each text run, not merely the nominal tint.
   // A broad plateau at the actual 30% peak is a conservative test of blur over the brightest zone.
   const peak=await design.evaluate(()=>{const sheet=[...document.styleSheets].find(s=>s.href&&new URL(s.href).pathname==='/styles.css');if(!sheet)throw Error('Missing external stylesheet');return sheet.insertRule('body::before{background:radial-gradient(ellipse at center,var(--orb-primary) 0%,var(--orb-primary) 100%) !important}',sheet.cssRules.length)});
   try{
    const peakRatio=[];
    for(const selector of ['header h1','header h1 small','#overview .modern-valuation .big','#overview .modern-valuation .div-home-head small','#nav button.active span','#nav button:not(.active) span'])peakRatio.push(await renderedContrast(selector,theme+' primary peak'));
    measured.push(...peakRatio);console.log('Liquid Glass primary orb peak '+theme+': min '+Math.min(...peakRatio).toFixed(2)+':1');
   }finally{await design.evaluate(index=>{const sheet=[...document.styleSheets].find(s=>s.href&&new URL(s.href).pathname==='/styles.css');sheet.deleteRule(index)},peak)}
   await design.locator('#accountButton').click();await design.locator('#accountDialog[open]').waitFor();
   assert.ok((await blurInfo()).length<=1,'Modal must replace the background blur');
   if(supported)assert.match(await design.locator('#accountDialog').evaluate(e=>getComputedStyle(e).backdropFilter),/blur\(18px\)/);
   measured.push(await renderedContrast('#accountTitle',theme));
   measured.push(await renderedContrast('#accountDialog .portable-backup .muted',theme));
   await design.locator('#accountClose').click();
   await selectAppearance(theme,'off');assert.equal((await blurInfo()).length,0);
   measured.push(await renderedContrast('#overview .modern-valuation .div-home-head small',theme+' opaque'));
   measured.push(await renderedContrast('#nav button.active span',theme+' opaque'));
   assert.equal(await design.evaluate(()=>getComputedStyle(document.body,'::before').display),'none');
   await selectAppearance(theme,'on');await design.emulateMedia({contrast:'more'});assert.equal((await blurInfo()).length,0);assert.equal(await design.evaluate(()=>getComputedStyle(document.body,'::before').display),'none');
   for(const selector of ['header h1','header h1 small','#overview .modern-valuation .big','#overview .modern-valuation .div-home-head small','#nav button.active span','#nav button:not(.active) span'])measured.push(await renderedContrast(selector,theme+' contrast more'));
   await design.emulateMedia({contrast:'no-preference'});
   console.log('Liquid Glass rendered contrast '+theme+': min '+Math.min(...measured).toFixed(2)+':1');
  }
  await selectAppearance('emerald','off');
  await designCspClean();await design.reload();await design.locator('#overview .modern-valuation').waitFor();
  assert.equal(await design.locator('html').getAttribute('data-glass'),'off');assert.equal((await blurInfo()).length,0);
  for(const width of [320,360,393,768,1280]){
   await design.setViewportSize({width,height:852});
   for(const id of ['overview','positions','upcoming','more']){
    await design.locator('nav [data-tab="'+id+'"]').click();
    assert.ok(await design.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Overflow '+id+' at '+width);
   }
  }
  await design.setViewportSize({width:393,height:852});await selectAppearance('emerald','on');
  // Structural scroll check, not a hardware frame-rate benchmark.
  const beforeScroll=await design.evaluate(()=>({height:document.documentElement.scrollHeight,orb:getComputedStyle(document.body,'::before').backgroundImage}));
  await design.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight));
  assert.ok(await design.evaluate(()=>scrollY>0));assert.equal(await design.evaluate(()=>getComputedStyle(document.body,'::before').backgroundImage),beforeScroll.orb);assert.equal(await design.evaluate(()=>document.documentElement.scrollHeight),beforeScroll.height);
  assert.ok((await blurInfo()).length<=3);await design.evaluate(()=>scrollTo(0,0));
  await design.emulateMedia({contrast:'more'});assert.equal((await blurInfo()).length,0);
  await design.emulateMedia({contrast:'no-preference',reducedMotion:'no-preference'});
  await design.locator('nav [data-tab="positions"]').click();
  assert.equal(await design.locator('#nav .nav-liquid-indicator').evaluate(el=>getComputedStyle(el).transitionDuration),'0.24s');
  await design.emulateMedia({reducedMotion:'reduce'});
  await design.waitForFunction(()=>document.getAnimations().every(a=>a.id!=='liquid-motion'));
  assert.equal(await design.locator('#nav .nav-liquid-indicator').evaluate(el=>getComputedStyle(el).transitionDuration),'0s');
  // Simulate the positive @supports rules being unavailable. The base surfaces must remain opaque.
  await design.evaluate(()=>{for(const sheet of document.styleSheets){for(let i=sheet.cssRules.length-1;i>=0;i--){const rule=sheet.cssRules[i];if(rule instanceof CSSSupportsRule&&rule.conditionText.includes('backdrop-filter')&&!rule.conditionText.startsWith('not'))sheet.deleteRule(i)}}});
  assert.equal((await blurInfo()).length,0);
  assert.ok(await design.locator('#portfolioValuation .modern-valuation').isVisible());
  assert.deepEqual(external,[]);await designCspClean();console.log('Liquid Glass Report-Only: zero document violations');
  console.log('Liquid Glass: theme, blur budget, opaque fallback, responsive layout and reduced motion passed');
 }finally{await design.close();}

 // 0.10.4 Accessibility: exercise keyboard behavior on the isolated strict CSP origin.
 const access=await browser.newPage({viewport:{width:393,height:852},reducedMotion:'reduce'});
 try{
  const aOrigin='http://127.0.0.1:'+strictServer.address().port;
  const aErrors=[];access.on('pageerror',e=>aErrors.push(e.message));
  await access.addInitScript(()=>{window.__a11yCsp=[];document.addEventListener('securitypolicyviolation',e=>window.__a11yCsp.push(e.effectiveDirective));localStorage.setItem('dividend-pro',JSON.stringify({p:[{ticker:'TEST',qty:2,cost:20,price:12,div:1,tax:19,target:100,months:'1,7'}],t:[{ticker:'TEST',date:'2026-12-17',side:'buy',qty:2,price:10,fee:0}],d:[{ticker:'TEST',date:'2026-12-29',amount:.25}],h:[]}))});
  await access.clock.setFixedTime(new Date('2026-12-31T12:00:00Z'));
  const ar=await access.goto(aOrigin);assert.equal(ar.headers()['content-security-policy'],strictCsp);
  await access.locator('#overview .dividend-home').waitFor();
  const focused=selector=>access.locator(selector).evaluate(el=>el===document.activeElement);
  const press=async(selector,key)=>{await access.locator(selector).focus();await access.keyboard.press(key)};
  assert.equal(await access.getByRole('navigation',{name:'Navegación principal'}).count(),1);
  await press('#nav [data-tab="positions"]','Enter');
  assert.equal(await focused('#nav [data-tab="positions"]'),true);
  assert.equal(await access.locator('#nav [aria-current=page]').getAttribute('data-tab'),'positions');
  assert.equal(await access.locator('#positions').isVisible(),true);assert.equal(await access.locator('#overview').isVisible(),false);
  await access.keyboard.press('Tab');
  assert.notEqual(await access.evaluate(()=>document.activeElement.tagName),'BODY');
  await press('#addPosition','Enter');assert.equal(await focused('#pf [name=ticker]'),true);
  await press('#cancel','Enter');assert.equal(await focused('#addPosition'),true);
  await press('#nav [data-tab="upcoming"]','Enter');
  await press('[data-dividend-day="2026-12-29"]','Enter');
  assert.equal(await focused('[data-dividend-day="2026-12-29"]'),true);
  assert.equal(await access.getByRole('button',{name:'2026-12-29 · Cobrado'}).getAttribute('aria-pressed'),'true');
  assert.match(await access.getByRole('region',{name:'Detalle del día'}).innerText(),/0,25/);
  await press('#closeDayDetails','Enter');assert.equal(await focused('[data-dividend-day="2026-12-29"]'),true);
  await press('#nav [data-tab="overview"]','Enter');
  await press('[data-income-month="11"]','Enter');assert.equal(await focused('[data-income-month="11"]'),true);
  await access.locator('.monthly-accessible-list summary').click();assert.match(await access.locator('.monthly-accessible-list li').last().innerText(),/0,25/);
  await press('#accountButton','Enter');
  await access.getByRole('dialog',{name:'Mi cuenta'}).waitFor();
  assert.equal(await focused('#accountClose'),true);
  await access.keyboard.press('Shift+Tab');assert.ok(await access.evaluate(()=>document.querySelector('#accountDialog').contains(document.activeElement)));
  await access.keyboard.press('Tab');assert.equal(await focused('#accountClose'),true);
  const desc=await access.locator('#portablePassword').evaluate(el=>el.getAttribute('aria-describedby').split(/\s+/).map(id=>document.getElementById(id)?.textContent).join(' '));
  assert.match(desc,/sin ella no podrás recuperar/);
  await access.keyboard.press('Escape');await access.locator('#accountDialog').waitFor({state:'hidden'});await access.waitForFunction(()=>document.activeElement.id==='accountButton');
  await press('#nav [data-tab="more"]','Enter');await press('#more [data-tab="trades"]','Enter');
  assert.equal(await focused('#tradesTitle'),true);
  await press('#tradeCards [data-receipt]','Enter');
  await access.getByRole('dialog',{name:/TEST.*2026-12-17/}).waitFor();assert.equal(await focused('#closeReceipt'),true);
  await access.keyboard.press('Tab');assert.ok(await access.evaluate(()=>document.querySelector('#receiptDialog').contains(document.activeElement)));
  await access.keyboard.press('Escape');await access.locator('#receiptDialog').waitFor({state:'hidden'});await access.waitForFunction(()=>document.activeElement.matches('#tradeCards [data-receipt]'));
  await press('#nav [data-tab="more"]','Enter');await press('#more [data-tab="importops"]','Enter');
  assert.equal(await access.locator('#importops').isVisible(),true);
  assert.equal(await access.locator('#csvQuickFile').evaluate(el=>el.labels.length>0),true);
  assert.match(await access.locator('#csvQuickFile').evaluate(el=>el.getAttribute('aria-describedby').split(/\s+/).map(id=>document.getElementById(id)?.textContent).join(' ')),/revisa las filas/);
  await access.locator('#photoTools').evaluate(el=>el.open=true);
  assert.equal(await access.locator('#batchProgress').getAttribute('aria-label'),'Progreso de importación de fotos');
  const unlabelled=await access.evaluate(()=>[...document.querySelectorAll('input:not([type=hidden]),select,textarea')].filter(el=>el.getClientRects().length&&!el.closest('[hidden]')&&!el.labels?.length&&!el.getAttribute('aria-label')&&!el.getAttribute('aria-labelledby')).map(el=>el.id||el.name));assert.deepEqual(unlabelled,[]);
  await press('#nav [data-tab="more"]','Enter');await access.locator('#more details').first().evaluate(el=>el.open=true);
  await access.locator('#uiLang').selectOption('en');assert.equal(await access.getByRole('navigation',{name:'Main navigation'}).count(),1);
  await press('#more [data-tab="importops"]','Enter');assert.match(await access.locator('#csvSteps').innerText(),/review the rows/);
  await press('#nav [data-tab="more"]','Enter');await access.locator('#uiLang').selectOption('es');assert.equal(await access.getByRole('navigation',{name:'Navegación principal'}).count(),1);
  for(const width of [320,393,768]){
   await access.setViewportSize({width,height:852});
   await press('#nav [data-tab="upcoming"]','Enter');
   for(const selector of ['#prevMonth','#nextMonth','#nav [data-tab="overview"]']){const rect=await access.locator(selector).boundingBox();assert.ok(rect.width>=44&&rect.height>=44,selector+' target below 44px')}
   const cells=await access.locator('.daycell').evaluateAll(es=>es.map(e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}}));
   assert.ok(cells.every(r=>r.w>=24&&r.h>=44),'Calendar target below documented exception');
   assert.ok(cells.slice(1).every((r,i)=>r.y!==cells[i].y||r.x>=cells[i].x+cells[i].w+1),'Overlapping calendar targets');
   await press('#nav [data-tab="overview"]','Enter');
   const months=await access.locator('.received-bars button').evaluateAll(es=>es.map(e=>{const r=e.getBoundingClientRect();return {x:r.x,w:r.width,h:r.height}}));
   assert.ok(months.every(r=>r.h>=44));assert.ok(months.slice(1).every((r,i)=>r.x>=months[i].x+months[i].w+1));
   assert.ok(await access.locator('.monthly-accessible-list summary').isVisible());assert.ok(await access.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  }
  await access.evaluate(async()=>{const {data}=await import('/js/state.js');const {render}=await import('/js/app.js');data.p.push({ticker:'UNKNOWN',qty:1,cost:10,price:12,div:2,months:'12'});data.e=[{ticker:'TEST',date:'2026-12-20',ex:'',state:'confirmed',amount:3,source:''}];render()});
  await press('#nav [data-tab="overview"]','Enter');assert.match(await access.locator('.dividend-insights').innerText(),/No disponible/);
  await press('#nav [data-tab="upcoming"]','Enter');await access.locator('#dividendFilterStatus').selectOption('overdue');
  assert.match(await access.locator('#monthEvents').innerText(),/Vencido/);assert.doesNotMatch(await access.locator('#monthEvents').innerText(),/Estimado según configuración/);
  await access.locator('#dividendFilterStatus').focus();assert.equal(await access.locator('#dividendFilterStatus').evaluate(el=>el===document.activeElement),true);
  assert.ok((await access.locator('#dividendFilterStatus').boundingBox()).height>=44);
  await access.locator('#dividendFilterStatus').selectOption('all');
  await press('#nav [data-tab="more"]','Enter');await access.locator('#uiLang').selectOption('en');await press('#nav [data-tab="upcoming"]','Enter');assert.match(await access.locator('#monthEvents').innerText(),/Estimated from configuration/);assert.match(await access.locator('#monthEvents').innerText(),/Overdue/);
  await press('#nav [data-tab="more"]','Enter');await access.locator('#uiLang').selectOption('es');
  await access.setViewportSize({width:393,height:852});await press('#nav [data-tab="overview"]','Enter');await access.keyboard.press('Tab');
  const outline=await access.evaluate(()=>{const s=getComputedStyle(document.activeElement);return {width:parseFloat(s.outlineWidth),style:s.outlineStyle}});assert.ok(outline.width>=2&&outline.style!=='none','Keyboard focus indicator missing');
  assert.equal(await access.locator('svg[style], svg [style]').count(),0);
  await access.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  assert.deepEqual(await access.evaluate(()=>window.__a11yCsp),[]);assert.deepEqual(aErrors,[]);
  console.log('Accessibility Chromium: keyboard focus, native modal trap and Escape, accessible names/descriptions, ES/EN, compact target spacing and CSP passed');
 }finally{await access.close();}

 assert.deepEqual(errors,[]);
 console.log('Mobile Chromium smoke tests passed');
}finally{await browser?.close();await new Promise(r=>server.close(r));await new Promise(r=>strictServer.close(r))}
