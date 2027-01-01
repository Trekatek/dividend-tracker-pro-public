import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm,rename} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {stampServiceWorkers} from './stamp-sw.mjs';

test('both cache versions follow asset content, not previous stamps or timestamps',async t=>{
 const root=await mkdtemp(join(tmpdir(),'dividend-sw-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 await mkdir(join(root,'offline'));await mkdir(join(root,'js'));await mkdir(join(root,'vendor'));
 await writeFile(join(root,'sw.js'),"const CACHE='dividend-pro-static-unified-v6';\n// root\n");
 await writeFile(join(root,'offline/sw.js'),"const CACHE='dividend-offline-shell-v3';\n// offline\n");
 await writeFile(join(root,'js/app.js'),'export const value=1;');
 await writeFile(join(root,'vendor/data.bin'),Buffer.from([1,2,3]));
 const check=async version=>{
  assert.match(version,/^[a-f0-9]{24}$/);
  assert.ok((await readFile(join(root,'sw.js'),'utf8')).includes("const CACHE='dividend-pro-static-unified-"+version+"';"));
  assert.ok((await readFile(join(root,'offline/sw.js'),'utf8')).includes("const CACHE='dividend-offline-shell-"+version+"';"));
 };
 const first=await stampServiceWorkers(root);await check(first);
 assert.equal(await stampServiceWorkers(root),first);
 await writeFile(join(root,'js/app.js'),'export const value=2;');
 const second=await stampServiceWorkers(root);await check(second);assert.notEqual(second,first);
 assert.equal(await stampServiceWorkers(root),second);
 await writeFile(join(root,'js/app.js'),'export const value=1;');
 assert.equal(await stampServiceWorkers(root),first);
 await writeFile(join(root,'offline/sw.js'),(await readFile(join(root,'offline/sw.js'),'utf8'))+'// changed logic\n');
 const third=await stampServiceWorkers(root);await check(third);assert.notEqual(third,first);
 await rename(join(root,'vendor/data.bin'),join(root,'vendor/renamed.bin'));
 const fourth=await stampServiceWorkers(root);await check(fourth);assert.notEqual(fourth,third);
 await writeFile(join(root,'vendor/renamed.bin'),Buffer.from([1,2,4]));
 const fifth=await stampServiceWorkers(root);await check(fifth);assert.notEqual(fifth,fourth);
 assert.equal(await stampServiceWorkers(root),fifth);
});
