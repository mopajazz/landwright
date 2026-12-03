import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generate} from '../terrain.mjs';
test('shape presets produce distinct, deterministic, bounded landscapes',()=>{const names=['island','heartland','province','tiers','blank'];const maps=names.map(shape=>generate(128,42,{shape}));assert.equal(new Set(maps.map(a=>Array.from(a).join(','))).size,5);for(let i=0;i<names.length;i++){assert.deepEqual(maps[i],generate(128,42,{shape:names[i]}));assert.ok(maps[i].every(v=>Number.isFinite(v)&&v>=0&&v<=255));}assert.ok(maps[4].every(v=>v===30));});
test('relief changes heights while preserving deterministic generation',()=>{assert.notDeepEqual(generate(64,5,{relief:.4}),generate(64,5,{relief:1.4}));});
test('regional starts are deterministic, bounded and shaped like their names',()=>{const size={w:192,h:136};for(const shape of['kingdom','northlands','gulf','heartland','province','tiers','realm','wester']){const a=generate(size,42,{shape});assert.deepEqual(a,generate(size,42,{shape}));assert.ok(a.every(v=>Number.isFinite(v)&&v>=10&&v<=250));assert.notDeepEqual(a,generate(size,43,{shape}));}
 const at=(a,fx,fy)=>a[Math.floor(fy*136)*192+Math.floor(fx*192)];
 const k=generate(size,42,{shape:'kingdom'});let east=0,west=0;for(let y=40;y<96;y++){for(let x=110;x<160;x++)east=Math.max(east,k[y*192+x]);for(let x=40;x<90;x++)west=Math.max(west,k[y*192+x]);}assert.ok(east>west+20,`mountains in the east: ${east} vs ${west}`);
 const n=generate(size,42,{shape:'northlands'});assert.ok(at(n,.1,.05)>62&&at(n,.9,.95)<62,'land at the top-left, sea at the bottom-right');
 const g=generate(size,42,{shape:'gulf'});assert.ok(at(g,.05,.5)<62&&at(g,.95,.3)>62,'sea in the west, land in the east');});
test('each start lays down its own biome regions on land only',async()=>{const {fitHeightRange,startBiomes,BIOME_ZONES}=await import('../terrain.mjs');const size={w:192,h:136};
 const expect={heartland:['desert','volcanic','alpine','jungle'],province:['tundra','alpine','forest'],tiers:['steppe','volcanic','swamp'],realm:['volcanic','forest','steppe'],wester:['alpine','swamp','desert']};
 for(const [shape,keys] of Object.entries(expect)){const h=fitHeightRange(generate(size,42,{shape}));const {zone,weight}=startBiomes(size,42,shape,h);const seen=new Set();for(let i=0;i<zone.length;i++){if(!zone[i])continue;assert.ok(h[i]>62,'no biome under the sea');assert.ok(weight[i]>0&&weight[i]<=1);seen.add(BIOME_ZONES[zone[i]]);}for(const k of keys)assert.ok(seen.has(k),`${shape} has ${k}`);}
 const flat=startBiomes(size,42,'flat',new Float32Array(192*136).fill(80));assert.ok(flat.zone.every(z=>z===0),'level starts stay unpainted');});
test('The Westlands: sea in the west, a fiery peak inside the south-east ring, a lone mountain north-east',()=>{const w=256,h=181,a=generate({w,h},42,{shape:'realm'}),at=(u,v)=>a[Math.floor((v+1)/2*h)*w+Math.floor((u+1)/2*w)];
 assert.ok(at(-.97,0)<62,'western sea');assert.ok(at(.68,.45)>at(.5,.42)+20,'the fiery peak rises above the ash plain');assert.ok(at(.58,-.64)>at(.4,-.64)+25,'a lone mountain stands in the north-east');});
test("Wester-O's: a wall of ice across the north, sea on both sides, desert in the south",()=>{const w=181,h=256,a=generate({w,h},42,{shape:'wester'}),at=(u,v)=>a[Math.floor((v+1)/2*h)*w+Math.floor((u+1)/2*w)];
 assert.ok(at(.0,-.58)>at(.0,-.5)+40,'the wall stands above the land south of it');assert.ok(at(-.97,0)<62&&at(.97,0)<62,'sea to the west and east');assert.ok(at(.1,.8)>62,'land reaches the far south');});
