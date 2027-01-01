import {readFile, writeFile} from 'node:fs/promises';
import {isDeepStrictEqual} from 'node:util';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';

const root = new URL('../', import.meta.url);
const registryPath = new URL('config/rate-limiters.json', root);
const wranglerPath = new URL('wrangler.jsonc', root);
const plainObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const validName = value => typeof value === 'string' && /^[A-Z][A-Z0-9_]*$/.test(value);
const validId = value => typeof value === 'string' && /^[1-9][0-9]*$/.test(value);
const fail = message => { throw new Error(message); };

// The registry is authoritative; Wrangler receives a concrete, static binding ID.
// Preserve the other Worker settings and the existing quotas.
export function resolveRateLimits(registry, config) {
  if (!plainObject(registry) || !Object.hasOwn(registry, 'MARKET_LIMITER'))
    fail('MARKET_LIMITER namespace is missing from config/rate-limiters.json');
  if (!plainObject(config) || !Array.isArray(config.ratelimits))
    fail('Wrangler ratelimits must be an array');
  // Named deployments need an explicit per-environment registry design first.
  if (config.env !== undefined && (!plainObject(config.env) || Object.keys(config.env).length))
    fail('Named Wrangler environments are not supported by this production namespace registry');
  const ids = new Set();
  for (const [name, id] of Object.entries(registry)) {
    if (!validName(name) || !validId(id))
      fail('Invalid rate limiter name or namespace: ' + name);
    if (ids.has(id)) fail('Duplicate rate limiter namespace: ' + id);
    ids.add(id);
  }
  const names = new Set();
  const ratelimits = config.ratelimits.map(binding => {
    if (!plainObject(binding) || !validName(binding.name))
      fail('Invalid Wrangler rate limiter binding');
    const {name} = binding;
    if (names.has(name)) fail('Duplicate rate limiter binding: ' + name);
    if (!Object.hasOwn(registry, name)) fail('Unregistered rate limiter binding: ' + name);
    names.add(name);
    return {...binding, namespace_id: registry[name]};
  });
  for (const name of Object.keys(registry))
    if (!names.has(name)) fail('Missing Wrangler rate limiter binding: ' + name);
  return {...config, ratelimits};
}

export function assertRateLimits(registry, config) {
  const expected = resolveRateLimits(registry, config);
  if (!isDeepStrictEqual(config, expected))
    fail('Wrangler namespace configuration differs from the registry; run npm run configure:rate-limits');
  return expected;
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length === 1 && args[0] !== '--write'))
    fail('Usage: node scripts/rate-limit-config.mjs [--write]');
  // wrangler.jsonc is deliberately kept in strict JSON syntax.
  const registry = JSON.parse(await readFile(registryPath, 'utf8'));
  const config = JSON.parse(await readFile(wranglerPath, 'utf8'));
  if (args[0] === '--write') {
    const expected = resolveRateLimits(registry, config);
    await writeFile(wranglerPath, JSON.stringify(expected, null, 2) + '\n');
    console.log('Wrangler namespace configuration generated.');
  } else {
    assertRateLimits(registry, config);
    console.log('Rate limiter configuration validated.');
  }
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url)
  main().catch(error => { console.error('Rate limiter configuration: ' + error.message); process.exitCode = 1; });
