import {setupDialog} from './ui-helpers.js';
import {$,key,today} from './shared.js';
import {prefs,tr,applyDisplay} from './localization.js';
import {valid,migrateSnapshot} from './schema.js';
import {data,storageFailed,settingsSnapshot,validSettings,applySettings,currentExportSnapshot,localSnapshot,status,setData,setStorageFailed} from './state.js';
import {resetImportReview} from './import-ui.js';
import {maybeLoadMarket} from './market.js';
import {snapshotDigest,vaultRead,vaultWrite,encryptVault,decryptVault} from './vault.js';
import {encryptSync,decryptSync,validEnvelope} from './sync-crypto.js';
let cloudUser=null,cloudVersion=undefined,cloudBusy=false,lastCloudSnapshot=null,lastCloudAt=null;
let cloudAutoPassword=null,cloudAutoTimer=null,cloudAutoEpoch=0;
let autoPassword=null,autoHash=null,autoTimer=null,autoEpoch=0;
function stopAuto(){autoEpoch++;autoPassword=null;autoHash=null;clearInterval(autoTimer);autoTimer=null;$('vaultAuto').textContent='Activar copias automáticas durante esta sesión'}
async function autoBackup(){if(!autoPassword||vaultBusy||storageFailed)return;const epoch=autoEpoch;vaultLock(true);try{const snapshot=migrateSnapshot(localSnapshot()),hash=await snapshotDigest(snapshot);if(epoch!==autoEpoch||hash===autoHash)return;const record=await encryptVault(snapshot,autoPassword);if(epoch!==autoEpoch)return;await vaultWrite(record);if(epoch===autoEpoch)autoHash=hash;await vaultStatus()}catch{stopAuto();vaultNote('Copias automáticas detenidas: revisa el almacenamiento y exporta una copia.')}finally{vaultLock(false)}}
function connectionState(){ $('accountSaveSummary').textContent=storageFailed?'Guardado local necesita revisión. Exporta una copia.':'Guardado local automático activo';$('accountCloudSummary').textContent=!navigator.onLine?'Sin conexión · tus cambios permanecen en el dispositivo':$('cloudControls').hidden?'Copia remota no disponible todavía':cloudAutoPassword?'Copia automática cifrada activa durante esta sesión':'Protege tu cartera con una contraseña de recuperación'; $('connectionStatus').textContent=navigator.onLine?'Con conexión':'Sin conexión';try{$('backupState').textContent=$('cloudControls').hidden?'Nube pendiente de configuración':lastCloudSnapshot===null?'Sin copia remota verificada':(lastCloudSnapshot===JSON.stringify(currentExportSnapshot())?'Copia verificada sin cambios locales':'Cambios locales pendientes de copia')+(lastCloudAt?' · '+new Date(lastCloudAt).toLocaleString():'')}catch{$('backupState').textContent='Estado de copia no disponible: revisa los datos locales.'} }
// Store only the hash and timestamp, not a second unencrypted portfolio copy.
let backupGeneration=0;
function backupMessage(text,detail){for(const id of ['localBackupInfo','accountBackupInfo']){const el=$(id);if(!el)continue;el.replaceChildren();const strong=document.createElement('strong');strong.textContent=tr(text);const small=document.createElement('small');small.textContent=detail;el.append(strong,small)}}
async function refreshBackupIndicator(){const gen=++backupGeneration;try{const meta=JSON.parse(localStorage.getItem(key+'-backup-meta')||'null');if(!meta||typeof meta.hash!=='string'||!Number.isFinite(meta.at)||meta.at<=0||meta.at>Date.now()){backupMessage('Sin exportación JSON registrada','');return}const hash=await snapshotDigest(currentExportSnapshot());if(gen!==backupGeneration)return;backupMessage(hash===meta.hash?'Sin cambios desde la exportación':'Cambios sin exportar',tr('Última exportación solicitada')+': '+new Date(meta.at).toLocaleString(prefs.lang==='en'?'en-GB':'es-ES'))}catch{if(gen===backupGeneration)backupMessage('Estado de copia no disponible','')}}
async function exportCurrentJSON(){try{const snapshot=currentExportSnapshot();downloadSnapshot(snapshot,'dividend-tracker-'+today()+'.json');const hash=await snapshotDigest(snapshot);localStorage.setItem(key+'-backup-meta',JSON.stringify({hash,at:Date.now()}));refreshBackupIndicator()}catch{status('No se pudo registrar la exportación. Comprueba el archivo descargado.');refreshBackupIndicator()}}
function downloadSnapshot(snapshot,name){snapshot=migrateSnapshot(snapshot);const u=URL.createObjectURL(new Blob([JSON.stringify(snapshot,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
function cloudNote(s){$('cloudStatus').textContent=s}
function cloudLock(b){cloudBusy=b;$('cloudAuto').disabled=b;$('syncPassword').disabled=b;$('cloudSave').disabled=b;$('cloudRestore').disabled=b;$('cloudExport').disabled=b}
async function cloudRequest(path,opts={}){const r=await fetch(path,{credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000),...opts});if(r.status===409)throw Error('Conflicto: otro dispositivo guardó una versión diferente. Exporta tu copia local antes de recuperar la remota.');if(!r.ok||!r.headers.get('content-type')?.includes('application/json'))throw Error('Servicio privado no disponible ('+r.status+').');return r.json()}
function snapshotCounts(x){return {positions:x.p.length,operations:x.t.length,dividends:x.d.length,receipts:x.t.filter(t=>t.receipt).length}}
function summaryCounts(x){const c=snapshotCounts(x);return prefs.lang==='en'?c.positions+' positions · '+c.operations+' trades · '+c.dividends+' payments · '+c.receipts+' receipts':c.positions+' posiciones · '+c.operations+' operaciones · '+c.dividends+' cobros · '+c.receipts+' capturas'}
async function refreshAccount(){if(cloudBusy||!navigator.onLine){connectionState();return;}try{const a=await cloudRequest('/api/account');if(typeof a.email!=='string'||!a.email)throw Error();if(cloudUser!==a.email){stopCloudAuto();cloudVersion=undefined;lastCloudSnapshot=null;lastCloudAt=null}cloudUser=a.email;$('accountButton').dataset.verified='true';$('accountEmail').textContent=a.email;$('accountStatus').textContent='Sesión verificada';$('accountLogin').hidden=true;$('cloudControls').hidden=!(a.syncAvailable&&a.syncProtocol===1);if(!$('cloudControls').hidden)cloudNote('Almacenamiento cifrado disponible. La sincronización requiere confirmación.')}catch{stopCloudAuto();cloudUser=null;cloudVersion=undefined;lastCloudSnapshot=null;lastCloudAt=null;delete $('accountButton').dataset.verified;$('accountEmail').textContent='';$('accountStatus').textContent='Perfil local';$('accountLogin').hidden=false;$('cloudControls').hidden=true}}
function stopCloudAuto(){cloudAutoEpoch++;cloudAutoPassword=null;clearInterval(cloudAutoTimer);cloudAutoTimer=null;$('cloudAuto').textContent='Activar guardado automático en esta sesión'}
async function cloudAutoSave(){
 if(!cloudAutoPassword||cloudBusy||storageFailed||!navigator.onLine||!cloudUser)return;
 const epoch=cloudAutoEpoch,user=cloudUser;
 cloudLock(true);
 try{
 const snapshot=migrateSnapshot(localSnapshot()),serialized=JSON.stringify(snapshot);
 if(serialized===lastCloudSnapshot)return;
 const account=await cloudRequest('/api/account');
 if(account.email!==user||!account.syncAvailable||account.syncProtocol!==1)throw Error('La cuenta o el servicio cambió.');
 const remote=await cloudRequest('/api/portfolio');
 if(remote.version!==cloudVersion)throw Error('La copia remota cambió. Recupera o exporta los datos antes de continuar.');
 const envelope=await encryptSync(snapshot,cloudAutoPassword);
 if(epoch!==cloudAutoEpoch||user!==cloudUser||serialized!==JSON.stringify(migrateSnapshot(localSnapshot())))return;
 const result=await cloudRequest('/api/portfolio',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({version:remote.version,envelope})});
 if(epoch!==cloudAutoEpoch)return;
 if(typeof result.version!=='string')throw Error('Respuesta inesperada.');
 cloudVersion=result.version;lastCloudSnapshot=serialized;lastCloudAt=Date.now();connectionState();cloudNote('Copia automática cifrada guardada.');
 }catch(e){stopCloudAuto();cloudNote('Guardado automático detenido: '+e.message)}finally{cloudLock(false)}
}

let vaultBusy=false;
function vaultNote(t){$('localVaultStatus').textContent=t}
function vaultLock(b){vaultBusy=b;$('vaultPrevious').disabled=b;$('vaultAuto').disabled=b;$('localVaultSave').disabled=b;$('localVaultRestore').disabled=b}
async function vaultStatus(){try{const r=await vaultRead();vaultNote(r?.version===1?'Respaldo cifrado: '+new Date(r.savedAt).toLocaleString():r&&valid(r.snapshot)?'Respaldo antiguo sin cifrar: '+new Date(r.savedAt).toLocaleString():'No hay respaldo local ampliado todavía.')}catch{vaultNote('Almacenamiento ampliado no disponible.')}}
let cancel,cancelEvent,reopenTab;

let portable=null,portableBusy=false,portableEpoch=0;
function portableNote(message){$('portableStatus').textContent=message}
function portableButtons(){ $('preparePortable').disabled=portableBusy;$('restorePortable').disabled=portableBusy;$('sharePortable').disabled=portableBusy||!portable;$('downloadPortable').disabled=portableBusy||!portable; }
function clearPortable(){portableEpoch++;portable=null;$('portablePassword').value='';portableButtons()}
function portableDownload(){if(!portable)return;const u=URL.createObjectURL(portable.file),a=document.createElement('a');a.href=u;a.download=portable.file.name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);portableNote('Descarga solicitada. Guarda el archivo en Drive y verifica que esté allí.')}
async function preparePortable(){
 if(portableBusy)return;
 const password=$('portablePassword').value;
 if(password.length<12||password.length>1024){portableNote('Usa una contraseña de entre 12 y 1024 caracteres.');return}
 clearPortable();const epoch=portableEpoch;portableBusy=true;portableButtons();
 try{
 const snapshot=migrateSnapshot(currentExportSnapshot()),serialized=JSON.stringify(snapshot);
 const envelope=await encryptSync(snapshot,password);
 if(epoch!==portableEpoch)return;
 if(serialized!==JSON.stringify(migrateSnapshot(currentExportSnapshot())))throw Error('La cartera cambió. Prepara otra copia.');
 portable={file:new File([JSON.stringify(envelope)],'dividend-tracker-cifrado-'+today()+'.json',{type:'application/json'}),serialized};
 portableNote('Copia cifrada preparada. Pulsa Compartir copia en Drive o Descargar copia cifrada.');
 }catch(e){if(epoch===portableEpoch)portableNote(e.message)}finally{portableBusy=false;portableButtons()}
}
async function sharePortable(){
 if(!portable||portableBusy)return;
 const prepared=portable,epoch=portableEpoch;
 const current=()=>epoch===portableEpoch&&portable===prepared&&prepared.serialized===JSON.stringify(migrateSnapshot(currentExportSnapshot()));
 try{
 if(!current()){clearPortable();portableNote('La cartera cambió. Prepara otra copia.');return}
 }catch{portableNote('No se pudo verificar la cartera. Prepara otra copia.');return}
 portableBusy=true;portableButtons();
 try{
 const payload={files:[prepared.file]};
 if(!navigator.share||!navigator.canShare?.(payload)){portableDownload();return}
 await navigator.share(payload);
 if(epoch===portableEpoch)portableNote('Comprueba que la copia esté guardada en Drive.');
 }catch(e){
 if(epoch!==portableEpoch)return;
 if(e.name==='AbortError'){portableNote('Compartir cancelado.');return}
 try{
 if(!current()){clearPortable();portableNote('La cartera cambió. Prepara otra copia.');return}
 portableDownload();
 portableNote('Compartir no disponible. Descarga solicitada: abre Drive, pulsa + y Subir archivo. Si no se descargó, pulsa Descargar copia cifrada.');
 }catch{portableNote('No se pudo descargar automáticamente. Pulsa Descargar copia cifrada.')}
 }finally{portableBusy=false;portableButtons()}
}
async function restorePortable(file){
 if(!file)return;if(portableBusy||vaultBusy||cloudBusy){portableNote('Hay otra copia en curso. Inténtalo de nuevo cuando termine.');return;}
 const password=$('portablePassword').value;
 if(password.length<12||password.length>1024){portableNote('Introduce primero la contraseña de la copia que quieres recuperar.');return}
 clearPortable();const epoch=portableEpoch;portableBusy=true;portableButtons();vaultLock(true);
 try{
 if(file.size>15000000)throw Error('La copia supera el límite de tamaño.');
 const envelope=JSON.parse(await file.text());
 if(!validEnvelope(envelope))throw Error('Selecciona una copia cifrada compatible.');
 const snapshot=await decryptSync(envelope,password);
 if(epoch!==portableEpoch)return;
 const before=migrateSnapshot(localSnapshot()),serialized=JSON.stringify(before);
 if(!confirm('¿Recuperar esta cartera?\nActual: '+summaryCounts(before)+'\nCopia: '+summaryCounts(snapshot)+'\nSe conservará un respaldo cifrado local de la cartera anterior.'))return;
 const existing=await vaultRead();if(existing?.version===1)await decryptVault(existing,password);
 const safety=await encryptVault(before,password);
 if(epoch!==portableEpoch||serialized!==JSON.stringify(migrateSnapshot(localSnapshot())))throw Error('La cartera cambió. No se ha reemplazado nada.');
 stopAuto();stopCloudAuto();await vaultWrite(safety);
 if(epoch!==portableEpoch||serialized!==JSON.stringify(migrateSnapshot(localSnapshot())))throw Error('La cartera cambió durante el respaldo. No se ha reemplazado nada.');
 localStorage.setItem(key,JSON.stringify(snapshot));setData(snapshot);setStorageFailed(false);
 cancel();cancelEvent();resetImportReview();if(validSettings(snapshot.settings))applySettings(snapshot.settings);applyDisplay(snapshot.display);reopenTab();
 portableNote('Cartera recuperada. Se conserva un respaldo cifrado local de los datos anteriores.');await vaultStatus();connectionState();
 }catch(e){if(epoch===portableEpoch)portableNote(e.message)}finally{portableBusy=false;vaultLock(false);portableButtons()}
}

function initBackupUI(actions){({cancel,cancelEvent,reopenTab}=actions);
$('preparePortable').onclick=preparePortable;$('sharePortable').onclick=sharePortable;$('downloadPortable').onclick=()=>{try{if(portable&&portable.serialized!==JSON.stringify(migrateSnapshot(currentExportSnapshot()))){clearPortable();portableNote('La cartera cambió. Prepara otra copia.');return}portableDownload()}catch{portableNote('No se pudo descargar la copia.')}};
$('restorePortable').onclick=()=>{if($('portablePassword').value.length<12){portableNote('Introduce primero la contraseña de la copia.');$('portablePassword').focus();return}$('portableFile').click()};$('portableFile').onchange=async e=>{try{await restorePortable(e.target.files[0])}finally{e.target.value=''}};
$('accountDialog').addEventListener('close',clearPortable);
$('cloudAuto').onclick=async()=>{
 if(cloudBusy||!cloudUser)return;
 if(cloudAutoPassword){stopCloudAuto();cloudNote('Guardado automático desactivado.');return}
 cloudLock(true);try{
 const password=$('syncPassword').value;
 if(password.length<12||password.length>1024)throw Error('Usa una contraseña de entre 12 y 1024 caracteres.');
 const remote=await cloudRequest('/api/portfolio');
 if(remote.version!==null){
 const snapshot=await decryptSync(remote.envelope,password);
 if(JSON.stringify(snapshot)!==JSON.stringify(migrateSnapshot(localSnapshot()))&&cloudVersion!==remote.version)throw Error('Existe una copia distinta. Recupérala o revisa tus datos primero.');
 cloudVersion=remote.version;
 }else{if(cloudVersion!==undefined&&cloudVersion!==null)throw Error('La copia remota cambió.');cloudVersion=null}
 if(!confirm('¿Guardar automáticamente copias cifradas de esta cartera mientras la aplicación esté abierta?'))return;
 cloudAutoPassword=password;lastCloudSnapshot=null;$('cloudAuto').textContent='Desactivar guardado automático';cloudAutoTimer=setInterval(cloudAutoSave,60000);
 }catch(e){cloudNote(e.message)}finally{$('syncPassword').value='';cloudLock(false)}
 await cloudAutoSave();
};
$('cloudSave').onclick=async()=>{if(cloudBusy||!cloudUser)return;cloudLock(true);try{const snapshot=migrateSnapshot(localSnapshot()),password=$('syncPassword').value;const remote=await cloudRequest('/api/portfolio');if(remote.version!==null){if(cloudVersion!==remote.version)throw Error('Existe una copia remota no sincronizada. Recupérala antes de guardar.');await decryptSync(remote.envelope,password)}else if(cloudVersion!==undefined&&cloudVersion!==null)throw Error('La copia remota ha cambiado.');if(!confirm('¿Guardar una copia cifrada en tu cuenta?\n'+summaryCounts(snapshot)))return;const envelope=await encryptSync(snapshot,password);if(JSON.stringify(snapshot)!==JSON.stringify(migrateSnapshot(localSnapshot())))throw Error('La cartera cambió durante el cifrado. Inténtalo otra vez.');const result=await cloudRequest('/api/portfolio',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({version:remote.version,envelope})});if(typeof result.version!=='string')throw Error('Respuesta inesperada');cloudVersion=result.version;lastCloudSnapshot=JSON.stringify(snapshot);lastCloudAt=Date.now();connectionState();cloudNote('Copia cifrada guardada.')}catch(e){cloudNote(e.message)}finally{$('syncPassword').value='';cloudLock(false)}};
$('cloudRestore').onclick=async()=>{if(cloudBusy||!cloudUser)return;cloudLock(true);try{const before=migrateSnapshot(localSnapshot()),password=$('syncPassword').value,remote=await cloudRequest('/api/portfolio');if(!remote.envelope){cloudNote('No existe una copia remota.');return}const x=await decryptSync(remote.envelope,password);$('backupPreview').textContent='Local: '+summaryCounts(before)+' | Nube: '+summaryCounts(x);if(!confirm('Se sustituirá la cartera local.\nLocal: '+summaryCounts(before)+'\nNube: '+summaryCounts(x)+'\n¿Continuar? Se guardará primero un respaldo local cifrado.'))return;if(vaultBusy)throw Error('Hay una copia local en curso.');vaultLock(true);try{stopAuto();await vaultWrite(await encryptVault(before,password));if(JSON.stringify(before)!==JSON.stringify(migrateSnapshot(localSnapshot())))throw Error('Los datos locales cambiaron. No se ha reemplazado nada.');localStorage.setItem(key,JSON.stringify(x));setData(x);setStorageFailed(false);cancel();cancelEvent();resetImportReview();if(validSettings(x.settings))applySettings(x.settings);applyDisplay(x.display);cloudVersion=remote.version;lastCloudSnapshot=JSON.stringify(currentExportSnapshot());lastCloudAt=Date.now();reopenTab();connectionState();cloudNote('Copia recuperada. Se conserva un respaldo local anterior.');await vaultStatus()}finally{vaultLock(false)}}catch(e){cloudNote(e.message)}finally{$('syncPassword').value='';cloudLock(false)}};
$('localVaultSave').onclick=async()=>{if(vaultBusy)return;stopAuto();vaultLock(true);try{const snapshot=localSnapshot();if(!valid(snapshot))throw Error('Datos inválidos');const password=$('vaultPassword').value;if(password.length<12||password.length>1024)throw Error('Usa una contraseña de entre 12 y 1024 caracteres.');if(!confirm('¿Crear respaldo cifrado? Guarda bien la contraseña.'))return;const existing=await vaultRead();if(existing?.version===1)await decryptVault(existing,password);await vaultWrite(await encryptVault(snapshot,password));await vaultStatus()}catch(e){vaultNote('No se guardó el respaldo: '+e.message)}finally{$('vaultPassword').value='';vaultLock(false)}};
$('localVaultRestore').onclick=async()=>{if(vaultBusy)return;vaultLock(true);try{const record=await vaultRead();if(!record)throw Error('No hay respaldo compatible');const snapshot=record.version===1?await decryptVault(record,$('vaultPassword').value):record.snapshot;if(!valid(snapshot))throw Error('No hay respaldo compatible');if(!confirm('El respaldo contiene '+summaryCounts(snapshot)+'. Se descargará como JSON SIN cifrar para revisión antes de restaurar.'))return;downloadSnapshot(snapshot,'dividend-tracker-respaldo-local.json');vaultNote('Respaldo exportado. Para recuperarlo, usa Datos y privacidad > Importar copia JSON.')}catch(e){vaultNote(e.message)}finally{$('vaultPassword').value='';vaultLock(false)}};
const openAccount=setupDialog($('accountDialog'),()=>$('accountButton'));
$('accountButton').onclick=()=>{openAccount();$('backupPreview').textContent='Local: '+summaryCounts(data);connectionState();refreshAccount().then(connectionState);vaultStatus();persistentState()};
$('accountProtectForm').onsubmit=async e=>{
 e.preventDefault();if(vaultBusy||cloudBusy)return;
 const input=$('accountProtectPassword'),password=input.value;
 const note=s=>$('accountProtectStatus').textContent=s;
 if(password.length<12||password.length>1024){note('Usa una contraseña de entre 12 y 1024 caracteres.');return}
 vaultLock(true);
 try{
 const snapshot=migrateSnapshot(localSnapshot()),hash=await snapshotDigest(snapshot),existing=await vaultRead();
 if(existing?.version===1)await decryptVault(existing,password);
 const record=await encryptVault(snapshot,password);
 if(hash!==await snapshotDigest(migrateSnapshot(localSnapshot())))throw Error('La cartera cambió. Vuelve a intentarlo.');
 stopAuto();await vaultWrite(record);autoPassword=password;autoHash=hash;
 autoTimer=setInterval(autoBackup,60000);$('vaultAuto').textContent='Desactivar copias automáticas';
 note('Respaldo local cifrado creado. Las copias se actualizarán durante esta sesión. Conserva la contraseña.');
 await vaultStatus();
 }catch(e){note('No se pudo proteger la copia: '+e.message)}finally{input.value='';vaultLock(false);connectionState()}
};
async function restoreLocalVault(slot,password){
 if(vaultBusy||cloudBusy)return;
 vaultLock(true);
 try{
 const record=await vaultRead(slot);
 if(!record||record.version!==1)throw Error('No existe una copia cifrada compatible.');
 const snapshot=migrateSnapshot(await decryptVault(record,password));
 const before=migrateSnapshot(localSnapshot()),serialized=JSON.stringify(before);
 if(!confirm('¿Recuperar esta cartera?\nActual: '+summaryCounts(before)+'\\nRespaldo: '+summaryCounts(snapshot)+'\nSe conservará una copia cifrada de la cartera actual.'))return;
 const safety=await encryptVault(before,password);
 if(serialized!==JSON.stringify(migrateSnapshot(localSnapshot())))throw Error('La cartera cambió. No se ha reemplazado nada.');
 stopAuto();stopCloudAuto();
 await vaultWrite(safety);
 if(serialized!==JSON.stringify(migrateSnapshot(localSnapshot())))throw Error('La cartera cambió durante el respaldo. No se ha reemplazado nada.');
 localStorage.setItem(key,JSON.stringify(snapshot));setData(snapshot);setStorageFailed(false);
 cancel();cancelEvent();resetImportReview();if(validSettings(snapshot.settings))applySettings(snapshot.settings);applyDisplay(snapshot.display);reopenTab();
 $('accountProtectStatus').textContent='Cartera recuperada. Se conserva un respaldo cifrado de los datos anteriores.';
 await vaultStatus();connectionState();
 }catch(e){$('accountProtectStatus').textContent=e.message;vaultNote(e.message)}finally{vaultLock(false)}
}
$('accountRecover').onclick=async()=>{const input=$('accountProtectPassword');if(input.value.length<12){$('accountProtectStatus').textContent='Introduce la contraseña de protección local para recuperar tu cartera.';input.focus();return}const password=input.value;input.value='';await restoreLocalVault('latest',password)};
async function persistentState(request=false){
 const el=$('accountPersistStatus');
 try{if(!navigator.storage?.persisted)throw Error();let granted=await navigator.storage.persisted();if(request&&!granted&&navigator.storage.persist)granted=await navigator.storage.persist();el.textContent=granted?'Almacenamiento persistente concedido. Conserva también una copia externa.':'El navegador no garantiza la conservación permanente. Descarga una copia de seguridad.'}catch{el.textContent='Protección persistente no disponible en este navegador.'}
}
$('accountPersist').onclick=()=>persistentState(true);
$('accountLocalExport').onclick=exportCurrentJSON;
$('accountQuickExport').onclick=exportCurrentJSON;
$('accountOffline').onclick=()=>location.assign('/offline/index.html');
$('cloudExport').onclick=async()=>{if(cloudBusy||!cloudUser)return;cloudLock(true);try{const remote=await cloudRequest('/api/portfolio');if(!validEnvelope(remote.envelope))throw Error('No existe una copia cifrada compatible.');const u=URL.createObjectURL(new Blob([JSON.stringify(remote.envelope)],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download='dividend-tracker-cloud-encrypted.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);cloudNote('Copia cifrada exportada sin modificar la cartera.')}catch(e){cloudNote(e.message)}finally{cloudLock(false)}};
$('vaultAuto').onclick=async()=>{if(vaultBusy)return;if(autoPassword){stopAuto();vaultNote('Copias automáticas desactivadas.');return}const password=$('vaultPassword').value;if(password.length<12||password.length>1024){vaultNote('Usa una contraseña de entre 12 y 1024 caracteres.');return}if(!confirm('¿Activar respaldos locales cifrados cada minuto mientras esta página permanezca abierta?'))return;vaultLock(true);try{const existing=await vaultRead();if(existing?.version===1)await decryptVault(existing,password)}catch(e){vaultNote('No se activaron las copias: '+e.message);return}finally{vaultLock(false)}autoPassword=password;$('vaultPassword').value='';$('vaultAuto').textContent='Desactivar copias automáticas';autoTimer=setInterval(autoBackup,60000);await autoBackup()};
$('vaultPrevious').onclick=async()=>{if(vaultBusy)return;vaultLock(true);try{const r=await vaultRead('previous');if(!r)throw Error('No hay respaldo anterior.');const x=migrateSnapshot(await decryptVault(r,$('vaultPassword').value));if(confirm('¿Exportar el respaldo anterior como JSON SIN cifrar?'))downloadSnapshot(x,'dividend-tracker-respaldo-anterior.json')}catch(e){vaultNote(e.message)}finally{$('vaultPassword').value='';vaultLock(false)}};
window.addEventListener('pagehide',stopAuto);
window.addEventListener('pagehide',stopCloudAuto);
window.addEventListener('online',cloudAutoSave);
window.addEventListener('online',connectionState);
window.addEventListener('online',()=>refreshAccount().then(connectionState));
window.addEventListener('online',maybeLoadMarket);window.addEventListener('load',maybeLoadMarket);document.addEventListener('visibilitychange',()=>{if(!document.hidden)maybeLoadMarket()});window.addEventListener('offline',connectionState);
window.addEventListener('storage',e=>{if(e.key===key){stopAuto();stopCloudAuto();lastCloudSnapshot=null;connectionState();status('Otra pestaña modificó la cartera. Exporta tus cambios y recarga antes de seguir.');setStorageFailed(true)}});
$('accountClose').onclick=()=>$('accountDialog').close();$('accountDialog').addEventListener('close',()=>{$('vaultPassword').value='';$('syncPassword').value='';$('accountProtectPassword').value=''})
$('accountLogin').onclick=()=>refreshAccount().then(connectionState);
refreshAccount().then(connectionState);
}

export {refreshBackupIndicator,exportCurrentJSON,downloadSnapshot,cloudRequest,summaryCounts,initBackupUI};
