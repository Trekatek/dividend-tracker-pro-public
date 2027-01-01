import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const headers=await readFile(new URL('../public/_headers',import.meta.url),'utf8');
test('CSP is report-only and retains existing static protections',()=>{
  const lines=headers.split(/\r?\n/);
  const csp=lines.filter(l=>/^\s*Content-Security-Policy-Report-Only:/i.test(l));
  assert.equal(csp.length,1);
  assert.equal(lines.filter(l=>/^\s*Content-Security-Policy:/i.test(l)).length,0);
  assert.match(headers,/X-Content-Type-Options: nosniff/);
  assert.match(headers,/X-Frame-Options: DENY/);
  assert.match(headers,/Referrer-Policy: no-referrer/);
  assert.match(headers,/\/sw\.js\s+Cache-Control: no-cache/);
  const directives=Object.fromEntries(csp[0].split(':').slice(1).join(':').split(';').map(d=>d.trim().split(/\s+/)).map(([key,...values])=>[key,values]));
  assert.deepEqual(directives,{'default-src':["'none'"],'script-src':["'self'","'wasm-unsafe-eval'"],'style-src':["'self'","'unsafe-inline'"],'img-src':["'self'",'data:','blob:'],'font-src':["'self'"],'connect-src':["'self'"],'worker-src':["'self'"],'frame-src':["'none'"],'manifest-src':["'self'"],'object-src':["'none'"],'base-uri':["'none'"],'form-action':["'self'"],'frame-ancestors':["'none'"]});
});
