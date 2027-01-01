import {createHash} from 'node:crypto';
import {readdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const workers=new Map([['sw.js','dividend-pro-static-unified-'],['offline/sw.js','dividend-offline-shell-']]);
function normalizedWorker(source,prefix){
 const pattern=new RegExp("const CACHE='"+prefix+"[^'\\r\\n]+';");
 if(!pattern.test(source))throw Error('Missing cache declaration: '+prefix);
 return source.replace(pattern,"const CACHE='"+prefix+"BUILD';");
}
async function files(dir,relative=''){
 const result=[];
 for(const entry of await readdir(join(dir,relative),{withFileTypes:true})){
  const name=relative?relative+'/'+entry.name:entry.name;
  if(entry.isDirectory())result.push(...await files(dir,name));
  else if(entry.isFile())result.push(name);
  else throw Error('Unsupported asset: '+name);
 }
 return result;
}
export async function stampServiceWorkers(root='public'){
 const hash=createHash('sha256'),sources=new Map();
 for(const name of (await files(root)).sort()){
  let bytes=await readFile(join(root,name));
  if(workers.has(name)){
   const source=normalizedWorker(bytes.toString('utf8'),workers.get(name));
   sources.set(name,source);bytes=Buffer.from(source);
  }
  hash.update(JSON.stringify([name,bytes.length])+'\n');hash.update(bytes);
 }
 if(sources.size!==workers.size)throw Error('Missing service worker');
 const version=hash.digest('hex').slice(0,24);
 for(const [name,source] of sources){
  const prefix=workers.get(name),output=source.replace("const CACHE='"+prefix+"BUILD';","const CACHE='"+prefix+version+"';");
  const path=join(root,name);
  if(await readFile(path,'utf8')!==output)await writeFile(path,output);
 }
 return version;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))console.log('Service worker cache version:',await stampServiceWorkers());
