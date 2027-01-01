import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {valid,migrateSnapshot,SCHEMA_VERSION} from '../public/js/schema.js';
import {profilesOK,usable,overlap} from '../public/js/fund-profiles.js';
import {encryptSync,decryptSync} from '../public/js/sync-crypto.js';
import {encryptVault,decryptVault} from '../public/js/vault.js';

const fixture=JSON.parse(await readFile(new URL('./fixtures/compat/snapshot-0.9.1.json',import.meta.url),'utf8'));
const password='synthetic-profile-password';
const clone=()=>structuredClone(fixture);
const id='IE00B8GKDB10';

test('0.9.1 schema v1 profiles survive JSON migration and round trip unchanged',()=>{
  assert.equal(SCHEMA_VERSION,1);
  assert.equal(valid(fixture),true);
  const migrated=migrateSnapshot(clone());
  assert.deepEqual(migrated,fixture);
  assert.deepEqual(migrateSnapshot(JSON.parse(JSON.stringify(migrated))),fixture);
  assert.equal(usable(migrated.fundProfiles[id],'2027-01-01'),false);
  assert.deepEqual(migrated.fundProfiles,fixture.fundProfiles);
  assert.equal(overlap(migrated.fundProfiles[id],migrated.fundProfiles.NL0011683594).lower,4);
  for(const field of ['concentration','exposure','overlap','financial'])
    assert.equal(Object.hasOwn(migrated,field),false);
});
test('pre-0.9.1 copies without profiles and schema v0 or missing version remain readable',()=>{
  for(const version of [undefined,0,1]){
    const older=clone();delete older.fundProfiles;
    if(version===undefined)delete older.schemaVersion;else older.schemaVersion=version;
    const migrated=migrateSnapshot(older);
    assert.equal(migrated.schemaVersion,1);
    assert.equal(Object.hasOwn(migrated,'fundProfiles'),false);
    assert.deepEqual(migrated.p,fixture.p);
    assert.deepEqual(migrated.t,fixture.t);
    assert.deepEqual(migrated.d,fixture.d);
  }
  for(const version of [undefined,0]){
    const older=clone();if(version===undefined)delete older.schemaVersion;else older.schemaVersion=version;
    assert.deepEqual(migrateSnapshot(older),fixture);
  }
  assert.throws(()=>migrateSnapshot({...fixture,schemaVersion:2}),/Versión de copia no compatible/);
});
test('historical profiles survive portable encrypted and IndexedDB backup round trips',async()=>{
  const portable=await encryptSync(clone(),password);
  const restored=await decryptSync(JSON.parse(JSON.stringify(portable)),password);
  assert.deepEqual(restored,fixture);
  assert.deepEqual(migrateSnapshot(JSON.parse(JSON.stringify(restored))),fixture);
  const vault=await encryptVault(clone(),password);
  assert.deepEqual(migrateSnapshot(await decryptVault(vault,password)),fixture);
});
test('invalid historical compositions are rejected rather than silently removed',async()=>{
  for(const mutate of [
    x=>{x.fundProfiles[id].sector[0].weight=101},
    x=>{x.fundProfiles[id].holdings[0].label='invalid'},
    x=>{x.fundProfiles[id].source=''},
    x=>{x.fundProfiles[id].date='2026-02-30'},
    x=>{x.fundProfiles.UNKNOWN=x.fundProfiles[id]}
  ]){
    const bad=clone();mutate(bad);
    assert.equal(profilesOK(bad.fundProfiles),false);
    assert.equal(valid(bad),false);
    assert.throws(()=>migrateSnapshot(bad),/Copia JSON no válida/);
    await assert.rejects(encryptSync(bad,password),/Copia JSON no válida/);
    assert.ok(Object.hasOwn(bad,'fundProfiles'));
  }
});
