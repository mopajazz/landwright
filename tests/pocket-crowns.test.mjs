import test from 'node:test';
import assert from 'node:assert/strict';
import {createCrowns,CROWN} from '../app/lw/pocket-crowns.mjs';
const crowns=createCrowns(),{side,count,pixels}=crowns;
for(let n=0;n<count;n++)crowns.draw(n);
const at=(n,x,y)=>{const o=(n*side*side+y*side+x)*4;return {right:pixels[o],up:pixels[o+1],bright:pixels[o+2],cover:pixels[o+3]}};

test('there are round trees and firs, each a full crown',()=>{
  assert.equal(count,CROWN.broad+CROWN.conifer);
  for(let n=0;n<count;n++){let full=0;for(let y=0;y<side;y++)for(let x=0;x<side;x++)if(at(n,x,y).cover>200)full++;assert.ok(full>side*side*.2,`picture ${n}: ${full}`)}
});
test('no crown is cut off by the edge of its picture',()=>{
  for(let n=0;n<count;n++)for(let t=0;t<side;t++)for(const [x,y] of [[t,0],[t,1],[t,side-1],[t,side-2],[0,t],[1,t],[side-1,t],[side-2,t]])assert.ok(at(n,x,y).cover<100,`picture ${n} at ${x},${y}`);
});
test('leaves face outward, so any sun can light them',()=>{
  const c=side/2,facing=(n,x,y,channel)=>{let sum=0,all=0;for(let j=-6;j<=6;j++)for(let i=-6;i<=6;i++){const p=at(n,Math.round(x)+i,Math.round(y)+j);sum+=p[channel];all+=p.cover}return sum/all};
  for(let n=0;n<CROWN.broad;n++){
    assert.ok(facing(n,c+side*.22,c,'right')>facing(n,c-side*.22,c,'right')+.2);
    assert.ok(facing(n,c,c-side*.22,'up')>facing(n,c,c+side*.22,'up')+.2);
  }
});
test('shape and brightness are weighted by coverage, so shrunken edges stay clean',()=>{
  for(let i=0;i<pixels.length;i+=4)assert.ok(pixels[i]<=pixels[i+3]&&pixels[i+1]<=pixels[i+3]&&pixels[i+2]<=pixels[i+3]);
});
test('pictures come out the same in any order',()=>{
  const other=createCrowns();for(let n=count-1;n>=0;n--)other.draw(n);
  assert.deepEqual(other.pixels,pixels);
});
