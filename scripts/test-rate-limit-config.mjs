import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolveRateLimits, assertRateLimits} from './rate-limit-config.mjs';

const registry = {MARKET_LIMITER: '1234'};
const config = () => ({
  name: 'test-worker',
  ratelimits: [{name:'MARKET_LIMITER', namespace_id:'1234', simple:{limit:10,period:60}}],
  preview_urls: false
});

test('checked-in configuration matches its registry', async () => {
  const read = async path => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'));
  const registered = await read('../config/rate-limiters.json');
  const deployed = await read('../wrangler.jsonc');
  assertRateLimits(registered, deployed);
  assert.equal(registered.MARKET_LIMITER,'1001');
  assert.equal(registered.SYNC_LIMITER,'1002');
  assert.deepEqual(deployed.ratelimits.find(b=>b.name==='MARKET_LIMITER').simple,{limit:10,period:60});
  assert.deepEqual(deployed.ratelimits.find(b=>b.name==='SYNC_LIMITER').simple,{limit:5,period:60});
});

test('explicit configuration updates only the namespace, preserving Worker settings and quotas', () => {
  const original = config();
  const result = resolveRateLimits({MARKET_LIMITER:'5678'}, original);
  assert.deepEqual(result, {...original, ratelimits:[{...original.ratelimits[0], namespace_id:'5678'}]});
  assert.equal(original.ratelimits[0].namespace_id, '1234');
});

test('regeneration preserves both quotas and is idempotent without mutating input', () => {
  const original = config();
  original.ratelimits.push({name:'SYNC_LIMITER',namespace_id:'1235',simple:{limit:5,period:60}});
  const before = structuredClone(original);
  const target = {MARKET_LIMITER:'1001',SYNC_LIMITER:'1002'};
  assert.throws(() => assertRateLimits(target,original), /differs/);
  const result = resolveRateLimits(target,original);
  assert.deepEqual(result,{...before,ratelimits:[
    {...before.ratelimits[0],namespace_id:'1001'},
    {...before.ratelimits[1],namespace_id:'1002'}
  ]});
  assert.deepEqual(original,before);
  assert.deepEqual(resolveRateLimits(target,result),result);
  assert.deepEqual(assertRateLimits(target,result),result);
});

test('missing, zero, non-canonical or non-string namespace fails validation', () => {
  for (const id of [undefined, null, '', '0', '-1', '1.2', '01', ' 12', 1234])
    assert.throws(() => assertRateLimits({MARKET_LIMITER:id}, config()), /Invalid/);
  assert.throws(() => assertRateLimits({}, config()), /missing/);
});

test('missing or stale compiled namespace fails without repairing the file', () => {
  const c = config();
  delete c.ratelimits[0].namespace_id;
  assert.throws(() => assertRateLimits(registry,c), /differs/);
  c.ratelimits[0].namespace_id = '9999';
  assert.throws(() => assertRateLimits(registry,c), /differs/);
});

test('namespace collisions and duplicate binding names fail', () => {
  const c = config();
  c.ratelimits.push({name:'SYNC_LIMITER',namespace_id:'1234',simple:{limit:10,period:60}});
  assert.throws(() => assertRateLimits({...registry,SYNC_LIMITER:'1234'},c), /Duplicate rate limiter namespace/);
  assert.throws(() => assertRateLimits({...registry,SYNC_LIMITER:'1235'},c), /differs/);
  c.ratelimits[1].namespace_id = '1235';
  assert.doesNotThrow(() => assertRateLimits({...registry,SYNC_LIMITER:'1235'},c));
  c.ratelimits[1].name = 'MARKET_LIMITER';
  assert.throws(() => assertRateLimits(registry,c), /Duplicate rate limiter binding/);
});

test('missing and unregistered bindings and unsupported named environments fail closed', () => {
  assert.throws(() => assertRateLimits(registry,{...config(),ratelimits:[]}), /Missing Wrangler/);
  assert.throws(() => assertRateLimits({...registry,SYNC_LIMITER:'1235'},config()), /Missing Wrangler/);
  const c = config();
  c.ratelimits.push({name:'SYNC_LIMITER',namespace_id:'1235'});
  assert.throws(() => assertRateLimits(registry,c), /Unregistered/);
  assert.throws(() => assertRateLimits(registry,{...config(),env:{preview:{}}}), /Named Wrangler environments/);
});
