import {migrateSnapshot} from './schema.js';
import {validEnvelope,MAX_BYTES} from './sync-envelope.js';
const enc=new TextEncoder();
const dec=new TextDecoder('utf-8',{fatal:true});
const b64=bytes=>{let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s)};
function bytes(value){return Uint8Array.from(atob(value),c=>c.charCodeAt(0))}
async function derive(password,salt){if(typeof password!=='string'||password.length<12||password.length>1024)throw Error('Usa una contraseña de entre 12 y 1024 caracteres.');const material=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
const aad=enc.encode('Dividend Tracker Pro encrypted snapshot v1');
async function encryptSync(snapshot,password){const plain=enc.encode(JSON.stringify(migrateSnapshot(snapshot)));if(plain.length>Math.floor(MAX_BYTES*3/4)-32)throw Error('Copia demasiado grande.');const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));const key=await derive(password,salt);const ciphertext=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad},key,plain));return {version:1,salt:b64(salt),iv:b64(iv),ciphertext:b64(ciphertext)}}
async function decryptSync(record,password){if(!validEnvelope(record))throw Error('Formato cifrado incompatible.');try{const key=await derive(password,bytes(record.salt));const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(record.iv),additionalData:aad},key,bytes(record.ciphertext));return migrateSnapshot(JSON.parse(dec.decode(plain)))}catch{throw Error('Contraseña incorrecta o copia cifrada dañada.')}}
export {encryptSync,decryptSync,validEnvelope,MAX_BYTES};
