import {$,key,sum,today,finite} from './shared.js';
import {prefs} from './localization.js';
import {valid,migrateSnapshot,historyOK,eventsOK} from './schema.js';
let data={p:[],d:[],t:[],h:[]},storageFailed=false,legacyStored=null;
function status(s){$('status').textContent=s}
let render;
function initStorage(renderView){render=renderView;
try{let raw=localStorage.getItem(key);if(raw){let x=JSON.parse(raw);data=migrateSnapshot(x);legacyStored=raw}}catch{storageFailed=true;status('No se pudo leer el almacenamiento. Exporta o recupera tus datos antes de guardar.')}
}
function save(){try{if(storageFailed)throw Error();if(!valid(data))throw Error();localStorage.setItem(key,JSON.stringify(data));legacyStored=null;status('')}catch{storageFailed=true;status('No se guardaron los datos en el navegador. Exporta una copia ahora.')}render()}
function history(){return historyOK(data.h)?data.h:[]}
function capture(){let h=history().filter(v=>v.date!==today());h.push({date:today(),value:sum(data.p,p=>p.qty*p.price),cost:sum(data.p,p=>p.cost)});data.h=h.sort((a,b)=>a.date.localeCompare(b.date)).slice(-5000);save()}
function events(){return eventsOK(data.e)?data.e:[]}
const settingIds=['contrib','return','yield','tax','goal'];
function settingsSnapshot(){return Object.fromEntries(settingIds.map(id=>[id,+$(id).value]))}
function validSettings(x){return x&&typeof x==='object'&&settingIds.every(id=>{let el=$(id);return finite(x[id],el.min===''?-Infinity:+el.min,el.max===''?Infinity:+el.max)})}
function applySettings(x){if(!validSettings(x))return;for(const id of settingIds)$(id).value=x[id];try{localStorage.setItem(key+'-settings',JSON.stringify(x))}catch{}}
function initSettings(){
try{const saved=JSON.parse(localStorage.getItem(key+'-settings')||'{}');for(const id of settingIds){const el=$(id);if(typeof saved[id]==='number'&&finite(saved[id],el.min===''?-Infinity:+el.min,el.max===''?Infinity:+el.max))el.value=saved[id]}}catch{}
}
function currentExportSnapshot(){return migrateSnapshot({...data,settings:settingsSnapshot(),display:{...prefs}})}
function localSnapshot(){if(storageFailed)throw Error('El almacenamiento local necesita revisión. Exporta una copia.');const stored=localStorage.getItem(key);if((stored===null&&(data.p.length||data.t.length||data.d.length||data.e?.length||data.h?.length))||(stored!==null&&JSON.stringify(migrateSnapshot(JSON.parse(stored)))!==JSON.stringify(migrateSnapshot(data))))throw Error('Hay cambios locales sin guardar o cambios en otra pestaña. Exporta una copia antes de continuar.');return {...data,settings:settingsSnapshot(),display:{...prefs}}}
function setData(value){data=value}
function setStorageFailed(value){storageFailed=value}

export {data,storageFailed,status,initStorage,save,history,capture,events,settingIds,settingsSnapshot,validSettings,applySettings,initSettings,currentExportSnapshot,localSnapshot,setData,setStorageFailed};
