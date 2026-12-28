import test from 'node:test';
import assert from 'node:assert/strict';
import './support/app-modules.mjs';
const {EARTHEN_MATERIALS,renderEarthen}=await import('../app/lw/earthen.mjs');
const {MATERIAL_IDS}=await import('../app/lw/material-paint.mjs');
const {MATERIAL_CHARACTER,NEUTRAL_CHARACTER,characterByte,applyCharacter,encodeCharacter,decodeCharacter}=await import('../app/lw/material-character.mjs');
const {normalizeProject}=await import('../app/lw/editor.mjs');

function scene(id,character){
  const n=16,size=n*n,channels=MATERIAL_IDS.length;
  const weights=new Uint8Array(size*channels),baseColors=new Uint8ClampedArray(size*4);
  for(let i=0;i<size;i++){weights[i*channels+MATERIAL_IDS.indexOf(id)]=255;baseColors.set([125,125,125,255],i*4);}
  const heights=Float32Array.from({length:size},(_,i)=>90+(i%n)*.8+Math.floor(i/n)*.3);
  return {n,resolution:64,heights,sea:30,rawRiverWater:new Float32Array(size).fill(-1),riverWater:new Float32Array(size).fill(-1),
    paintAlpha:new Float32Array(size).fill(1),weights,baseColors,...(character===undefined?{}:{character:new Uint8Array(size).fill(character)})};
}

test('every ground material has a named character dial with two ends',()=>{
  for(const {id} of EARTHEN_MATERIALS){const dial=MATERIAL_CHARACTER[id];assert.ok(dial?.name&&dial.low&&dial.high,`material ${id}`);}
  assert.equal(MATERIAL_CHARACTER[4],undefined,'Forest keeps its own Density dial');
  assert.equal(characterByte(50),NEUTRAL_CHARACTER);assert.equal(characterByte(0),0);assert.equal(characterByte(100),255);
});

test('the neutral dial draws exactly the ordinary texture; both ends change every material',()=>{
  for(const {id} of EARTHEN_MATERIALS){
    const plain=renderEarthen(scene(id)).data,neutral=renderEarthen(scene(id,NEUTRAL_CHARACTER)).data;
    assert.deepEqual(neutral,plain,`material ${id} neutral`);
    const low=renderEarthen(scene(id,0)).data,high=renderEarthen(scene(id,255)).data;
    assert.notDeepEqual(low,plain,`material ${id} low`);assert.notDeepEqual(high,plain,`material ${id} high`);assert.notDeepEqual(low,high);
  }
});

test('hidden surface paint ignores the dial',()=>{
  const id=3;assert.deepEqual(renderEarthen({...scene(id,255),surfaceVisible:false}).data,renderEarthen({...scene(id),surfaceVisible:false}).data);
});

test('character strokes feather from the stroke start and erasing returns to neutral',()=>{
  const field=new Uint8Array(4).fill(NEUTRAL_CHARACTER),initial=field.slice();
  applyCharacter(field,0,{target:255,weight:1,initial});assert.equal(field[0],255);
  applyCharacter(field,1,{target:255,weight:.25,initial});assert.equal(field[1],192);
  applyCharacter(field,1,{target:255,weight:.25,initial});assert.equal(field[1],192,'repeat samples in one stroke do not compound');
  applyCharacter(field,0,{weight:1,erase:true,initial:field.slice()});assert.equal(field[0],NEUTRAL_CHARACTER);
});

test('character saves compactly, round-trips through import and rejects malformed data',()=>{
  const field=new Uint8Array(16*16).fill(NEUTRAL_CHARACTER);assert.equal(encodeCharacter(field),'');
  field[5]=240;const encoded=encodeCharacter(field);assert.deepEqual(decodeCharacter(encoded,16),field);
  assert.ok(decodeCharacter(undefined,16).every(v=>v===NEUTRAL_CHARACTER));
  assert.throws(()=>decodeCharacter('abc',16));assert.throws(()=>decodeCharacter(7,16));
  const cells=128*128,project={version:9,size:128,heights:Array(cells).fill(90),paint:Array(cells).fill(0),paintColors:Array(cells*3).fill(0),paintAlpha:Array(cells).fill(0),sea:62,forest:Array(cells).fill(0),surfaceMaterials:''};
  assert.equal(normalizeProject(project).surfaceCharacter,undefined);
  const big=new Uint8Array(cells).fill(NEUTRAL_CHARACTER);big[0]=10;
  assert.equal(normalizeProject({...project,surfaceCharacter:encodeCharacter(big)}).surfaceCharacter,encodeCharacter(big));
  assert.throws(()=>normalizeProject({...project,surfaceCharacter:encoded}));
});
