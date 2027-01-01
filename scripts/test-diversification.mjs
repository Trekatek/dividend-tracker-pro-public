import test from 'node:test';
import assert from 'node:assert/strict';
import {concentration,exposure} from '../public/js/concentration.js';
import {profilesOK,overlap,usable} from '../public/js/fund-profiles.js';
const id='IE00B8GKDB10',date='2026-12-30',now='2026-12-31';
const p={date,source:'Synthetic test',sector:[{label:'Finanzas',weight:30}],country:[{label:'España',weight:20}],holdings:[{label:'ES0144580Y14',weight:10}]};
const positions=[{ticker:'VHYL',qty:1,price:40},{ticker:'IBE',qty:1,price:60}];
test('concentration and exposure preserve unknown weights',()=>{
 assert.equal(concentration(positions).largest.weight,60);
 const x=exposure(positions,v=>v.price,{[id]:p},now);
 assert.equal(x.financial.lower,12);assert.equal(x.financial.upper,40);
 assert.equal(x.financial.status,'unknown');
 assert.equal(exposure(positions,v=>v.price,{},now).financial.upper,40);
 assert.equal(exposure(positions,v=>v.price,{[id]:p},'2027-12-31').financial.lower,0);
});
test('profiles and overlap reject invalid data',()=>{
 assert.ok(profilesOK({[id]:p}));assert.ok(!profilesOK({[id]:{...p,sector:[{label:'Finanzas',weight:101}]}}));
 assert.equal(usable(p,'2026-12-29'),false);
 assert.deepEqual(overlap(p,p),{lower:10,upper:100,date});
 assert.equal(overlap(p,{...p,date:now}),null);
});
