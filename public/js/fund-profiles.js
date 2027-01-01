import {dateOK} from './shared.js';
const fundIds=['IE00B8GKDB10','NL0011683594','IE00BZ56RN96'];
const sectors=['Finanzas','Tecnología','Servicios públicos','Consumo básico','Consumo discrecional','Industria','Salud','Energía','Materiales','Inmobiliario','Comunicaciones'];
function rowsOK(rows,kind){
 if(!Array.isArray(rows)||rows.length>3000)return false;
 const seen=new Set();let sum=0;
 for(const r of rows){if(!r||typeof r.label!=='string'||!r.label.trim()||r.label.length>80||!Number.isFinite(r.weight)||r.weight<=0||r.weight>100)return false;
 if(kind==='sector'&&!sectors.includes(r.label))return false;
 if(kind==='holdings'&&!/^[A-Z]{2}[A-Z0-9]{9}[0-9]$/.test(r.label))return false;
 const key=r.label.trim().toUpperCase();if(seen.has(key))return false;seen.add(key);sum+=r.weight}
 return sum<=100.000001;
}
function profilesOK(x){return !!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).every(id=>fundIds.includes(id))&&Object.values(x).every(p=>p&&dateOK(p.date)&&typeof p.source==='string'&&p.source.trim().length>0&&p.source.length<=500&&['sector','country','holdings'].every(k=>rowsOK(p[k],k)))}
function usable(p,now){return !!p&&dateOK(now)&&p.date<=now&&Date.parse(now)-Date.parse(p.date)<=120*86400000}
function overlap(a,b){if(!a||!b||a.date!==b.date||!a.holdings.length||!b.holdings.length)return null;const m=new Map(b.holdings.map(r=>[r.label,r.weight]));const lower=a.holdings.reduce((n,r)=>n+Math.min(r.weight,m.get(r.label)||0),0),aTotal=a.holdings.reduce((n,r)=>n+r.weight,0),bTotal=b.holdings.reduce((n,r)=>n+r.weight,0);return {lower,upper:Math.min(100,lower+Math.max(0,100-aTotal)+Math.max(0,100-bTotal)),date:a.date}}
export {fundIds,sectors,profilesOK,usable,overlap};
