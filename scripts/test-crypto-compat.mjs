import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {pbkdf2Sync,createDecipheriv} from 'node:crypto';
import {encryptSync,decryptSync,validEnvelope} from '../public/js/sync-crypto.js';
import {encryptVault,decryptVault} from '../public/js/vault.js';

// Fixed synthetic v1 vectors generated independently with Python hashlib and AESGCM.
// Fixed salt/IV are test data only, never examples for production encryption.
// The two vectors describe separate formats, not a recommended shared-key usage.
const fixture=JSON.parse(await readFile(new URL('./fixtures/crypto/v1.json',import.meta.url),'utf8'));
const {password,snapshot,portable,vault}=fixture;
const bytes=b64=>Uint8Array.from(Buffer.from(b64,'base64'));
const vaultRecord=()=>({...vault,salt:bytes(vault.salt),iv:bytes(vault.iv),ciphertext:bytes(vault.ciphertext).buffer});
const aad=Buffer.from('Dividend Tracker Pro encrypted snapshot v1','utf8');
function legacyRead(salt,iv,ciphertext,additionalData){
  const key=pbkdf2Sync(password,salt,600000,32,'sha256');
  const data=Buffer.from(ciphertext);
  const decipher=createDecipheriv('aes-256-gcm',key,iv,{authTagLength:16});
  if(additionalData)decipher.setAAD(additionalData);
  decipher.setAuthTag(data.subarray(-16));
  return JSON.parse(Buffer.concat([decipher.update(data.subarray(0,-16)),decipher.final()]).toString('utf8'));
}

test('historical portable v1 decrypts with unchanged parameters',async()=>{
  assert.equal(validEnvelope(portable),true);
  assert.deepEqual(await decryptSync(portable,password),snapshot);
});
test('historical IndexedDB v1 decrypts with unchanged parameters',async()=>{
  assert.deepEqual(await decryptVault(vaultRecord(),password),snapshot);
});
test('new v1 copies are readable by independent fixed-parameter reader',async()=>{
  const p=await encryptSync(snapshot,password);
  assert.equal(p.version,1);
  assert.equal(bytes(p.salt).length,16);
  assert.equal(bytes(p.iv).length,12);
  assert.deepEqual(legacyRead(bytes(p.salt),bytes(p.iv),bytes(p.ciphertext),aad),snapshot);
  const v=await encryptVault(snapshot,password);
  assert.equal(v.version,1);
  assert.equal(v.salt.length,16);
  assert.equal(v.iv.length,12);
  assert.deepEqual(legacyRead(v.salt,v.iv,v.ciphertext,null),snapshot);
});
test('unsupported versions, wrong passwords and tampering are rejected',async()=>{
  assert.equal(validEnvelope({...portable,version:2}),false);
  await assert.rejects(decryptSync({...portable,version:2},password));
  await assert.rejects(decryptVault({...vaultRecord(),version:2},password));
  await assert.rejects(decryptSync(portable,'incorrect-password'));
  await assert.rejects(decryptVault(vaultRecord(),'incorrect-password'));
  const damaged=bytes(portable.ciphertext);damaged[0]^=1;
  await assert.rejects(decryptSync({...portable,ciphertext:Buffer.from(damaged).toString('base64')},password));
  const local=vaultRecord();new Uint8Array(local.ciphertext)[0]^=1;
  await assert.rejects(decryptVault(local,password));
});
