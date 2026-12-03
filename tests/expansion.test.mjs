import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generate} from '../terrain.mjs';
test('shape presets produce distinct, deterministic, bounded landscapes',()=>{const names=['island','continent','atoll','blank'];const maps=names.map(shape=>generate(128,42,{shape}));assert.equal(new Set(maps.map(a=>Array.from(a).join(','))).size,4);for(let i=0;i<names.length;i++){assert.deepEqual(maps[i],generate(128,42,{shape:names[i]}));assert.ok(maps[i].every(v=>Number.isFinite(v)&&v>=0&&v<=255));}assert.ok(maps[3].every(v=>v===30));});
test('atoll has a flooded center and elevated ring',()=>{const a=generate(128,42,{shape:'atoll'});assert.ok(a[64*128+64]<62);let land=0;for(let i=0;i<a.length;i++)if(a[i]>62)land++;assert.ok(land>1500&&land<10000);});
test('relief changes heights while preserving deterministic generation',()=>{assert.notDeepEqual(generate(64,5,{relief:.4}),generate(64,5,{relief:1.4}));});
test('regional starts are deterministic, bounded and shaped like their names',()=>{const size={w:192,h:136};for(const shape of['kingdom','northlands','gulf']){const a=generate(size,42,{shape});assert.deepEqual(a,generate(size,42,{shape}));assert.ok(a.every(v=>Number.isFinite(v)&&v>=10&&v<=250));assert.notDeepEqual(a,generate(size,43,{shape}));}
 const at=(a,fx,fy)=>a[Math.floor(fy*136)*192+Math.floor(fx*192)];
 const k=generate(size,42,{shape:'kingdom'});let east=0,west=0;for(let y=40;y<96;y++){for(let x=110;x<160;x++)east=Math.max(east,k[y*192+x]);for(let x=40;x<90;x++)west=Math.max(west,k[y*192+x]);}assert.ok(east>west+20,`mountains in the east: ${east} vs ${west}`);
 const n=generate(size,42,{shape:'northlands'});assert.ok(at(n,.1,.05)>62&&at(n,.9,.95)<62,'land at the top-left, sea at the bottom-right');
 const g=generate(size,42,{shape:'gulf'});assert.ok(at(g,.05,.5)<62&&at(g,.95,.3)>62,'sea in the west, land in the east');});
