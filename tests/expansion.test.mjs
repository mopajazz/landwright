import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generate} from '../terrain.mjs';
test('shape presets produce distinct, deterministic, bounded landscapes',()=>{const names=['island','heartland','province','tiers','blank'];const maps=names.map(shape=>generate(128,42,{shape}));assert.equal(new Set(maps.map(a=>Array.from(a).join(','))).size,5);for(let i=0;i<names.length;i++){assert.deepEqual(maps[i],generate(128,42,{shape:names[i]}));assert.ok(maps[i].every(v=>Number.isFinite(v)&&v>=0&&v<=255));}assert.ok(maps[4].every(v=>v===30));});
test('relief changes heights while preserving deterministic generation',()=>{assert.notDeepEqual(generate(64,5,{relief:.4}),generate(64,5,{relief:1.4}));});
test('regional starts are deterministic, bounded and shaped like their names',()=>{const size={w:192,h:136};for(const shape of['kingdom','northlands','gulf','heartland','province','tiers','realm','wester']){const a=generate(size,42,{shape});assert.deepEqual(a,generate(size,42,{shape}));assert.ok(a.every(v=>Number.isFinite(v)&&v>=10&&v<=250));assert.notDeepEqual(a,generate(size,43,{shape}));}
 const at=(a,fx,fy)=>a[Math.floor(fy*136)*192+Math.floor(fx*192)];
 const k=generate(size,42,{shape:'kingdom'});assert.ok(at(k,.985,.5)<62,'Nearly Narnia: ocean in the east');assert.ok(at(k,.55,.765)>at(k,.5,.6)+30,'the Archen-ish Mountains rise above the southern downs');assert.ok(at(k,.05,.35)>120,'the Western Wild stands high');
 const n=generate(size,42,{shape:'northlands'});assert.ok(at(n,.015,.5)<62,'North-ish Kingdoms: sea in the west');assert.ok(at(n,.65,.05)>at(n,.65,.5)+30,'the Blue-ish Mountains wall off the north');
 const g=generate(size,42,{shape:'gulf'});assert.ok(at(g,.49,.51)<62&&at(g,.015,.5)<62,'Semi-Final Fantasy: an inland sea in the middle, open sea around');assert.ok(at(g,.81,.24)>at(g,.85,.35)+40,'Mount Gulp towers in the north-east');});
test('each start lays down its own biome regions on land only',async()=>{const {fitHeightRange,startBiomes,BIOME_ZONES}=await import('../terrain.mjs');const size={w:192,h:136};
 const expect={heartland:['desert','volcanic','alpine','jungle'],province:['tundra','alpine','forest'],tiers:['steppe','volcanic','swamp'],realm:['volcanic','forest','steppe'],wester:['alpine','swamp','desert']};
 for(const [shape,keys] of Object.entries(expect)){const h=fitHeightRange(generate(size,42,{shape}));const {zone,weight}=startBiomes(size,42,shape,h);const seen=new Set();for(let i=0;i<zone.length;i++){if(!zone[i])continue;assert.ok(h[i]>62,'no biome under the sea');assert.ok(weight[i]>0&&weight[i]<=1);seen.add(BIOME_ZONES[zone[i]]);}for(const k of keys)assert.ok(seen.has(k),`${shape} has ${k}`);}
 const flat=startBiomes(size,42,'flat',new Float32Array(192*136).fill(80));assert.ok(flat.zone.every(z=>z===0),'level starts stay unpainted');});
test('Medium Earth: sea in the west, Mount Mildly Doomed above the ash, the Lonely-ish Mountain north-east',()=>{const w=256,h=181,a=generate({w,h},42,{shape:'realm'}),at=(u,v)=>a[Math.floor((v+1)/2*h)*w+Math.floor((u+1)/2*w)];
 assert.ok(at(-.97,0)<62,'western sea');assert.ok(at(.58,.24)>at(.5,.42)+40,'the fiery peak rises above the ash plain');assert.ok(at(.62,-.72)>at(.45,-.72)+35,'a lone mountain stands in the north-east');});
test("Wester-O's: a wall of ice across the north, sea on both sides, desert in the south",()=>{const w=181,h=256,a=generate({w,h},42,{shape:'wester'}),at=(u,v)=>a[Math.floor((v+1)/2*h)*w+Math.floor((u+1)/2*w)];
 assert.ok(at(.0,-.62)>at(.0,-.5)+40&&at(.0,-.62)>at(.0,-.75)+25,'the wall stands above the land on both sides');assert.ok(at(-.97,0)<62&&at(.97,0)<62,'sea to the west and east');assert.ok(at(0,.86)>62,'land reaches the far south');});

test('every start names its landmarks, once each, with a kind for its chip',async()=>{const {startLandmarks,STARTS}=await import('../starts.mjs');
 for(const shape of Object.keys(STARTS)){const list=startLandmarks(shape);assert.ok(list.length>=8,`${shape} has landmarks`);assert.equal(new Set(list.map(l=>l.name)).size,list.length,`${shape} lists each name once`);for(const l of list)assert.match(l.kind,/^(wall|volcano|range|plateau|peak|site|desert|lowland|lake)$/);}
 assert.ok(startLandmarks('kingdom').some(l=>l.name==='Mount Pyre-ish'),'twin peaks share one chip');assert.deepEqual(startLandmarks('flat'),[]);});
