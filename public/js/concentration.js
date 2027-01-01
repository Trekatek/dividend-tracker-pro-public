import {profilesOK,usable} from './fund-profiles.js';
import {operationAsset} from './assets.js';
const types=new Map([['IE00B8GKDB10','ETF'],['NL0011683594','ETF'],['IE00BZ56RN96','ETF'],['ES0144580Y14','Acciones'],['ES0184262212','Acciones'],['US69608A1088','Acciones']]);
function concentration(positions,price=p=>p.price){
 const values=new Map(),groups=new Map();let total=0,unpriced=0;
 for(const p of positions){if(!(p.qty>0))continue;const v=p.qty*price(p);if(!Number.isFinite(v)||v<=0){unpriced++;continue}const id=operationAsset(p),type=types.get(id)||'Sin clasificar';values.set(id,(values.get(id)||0)+v);groups.set(type,(groups.get(type)||0)+v);total+=v}
 if(!Number.isFinite(total)||total<=0)return {total:0,unpriced,groups:[],count:0,largest:null,effective:null};
 const ordered=[...values.entries()].sort((a,b)=>b[1]-a[1]);const hhi=ordered.reduce((s,[,v])=>s+(v/total)**2,0);
 return {total,unpriced,count:values.size,largest:{id:ordered[0][0],weight:ordered[0][1]/total*100},effective:1/hhi,groups:[...groups].map(([label,value])=>({label,value,weight:value/total*100})).sort((a,b)=>b.value-a.value)};
}
export {concentration};

const direct=new Map([['ES0144580Y14',{sector:'Servicios públicos',country:'España'}],['ES0184262212',{sector:'Consumo básico',country:'España'}],['US69608A1088',{sector:'Tecnología',country:'Estados Unidos'}]]);
function exposure(positions,price=p=>p.price,profiles={},now=new Date().toISOString().slice(0,10)){if(!profilesOK(profiles))profiles={};
 const maps={sector:new Map(),country:new Map()};let total=0,unpriced=0;
 for(const p of positions){if(!(p.qty>0))continue;const v=p.qty*price(p);if(!Number.isFinite(v)||v<=0){unpriced++;continue}total+=v;const id=operationAsset(p),m=direct.get(id),profile=profiles[id];for(const axis of ['sector','country']){const map=maps[axis],add=(k,n)=>map.set(k,(map.get(k)||0)+n);if(m){add(m[axis],v);continue}if(!usable(profile,now)){add('Sin desglose',v);continue}let allocated=0;for(const row of profile[axis]){const n=Math.min(Math.max(0,v-allocated),v*row.weight/100);add(row.label,n);allocated+=n}if(v-allocated>1e-8)add('Sin desglose',v-allocated)}}
 const result={total,unpriced,sector:[],country:[],financial:null};
 if(!Number.isFinite(total)||total<=0)return result;
 for(const axis of ['sector','country'])result[axis]=[...maps[axis]].map(([label,value])=>({label,weight:value/total*100})).sort((a,b)=>b.weight-a.weight);
 const lower=(maps.sector.get('Finanzas')||0)/total*100,upper=Math.min(100,lower+(maps.sector.get('Sin desglose')||0)/total*100);
 result.financial={lower,upper,status:unpriced?'unknown':lower>=25?'limit':upper<25?'below':'unknown'};
 return result;
}
export {exposure};
