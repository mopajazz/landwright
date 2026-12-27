import test from 'node:test';
import assert from 'node:assert/strict';
import './support/app-modules.mjs';
const {fromGrown,bringBack}=await import('../app/lw/pocket-grown.mjs');

const WIDE=769,BLOCK=64,PER=12,OPEN=44;
// A saved block of the growing map, as Pocket wrote them.
function block(cells,{paint=new Map,coats=new Map,more=[]}={}){
 const n=BLOCK*BLOCK,bytes=new Uint8Array(1+2*n+(paint.size?3*n:0)+(coats.size?5*n:0)+more.reduce((s,[,l])=>s+3+4*l.length,0)),view=new DataView(bytes.buffer);
 bytes[0]=(paint.size?1:0)|(coats.size?2:0)|(more.length?4:0);let o=1;
 for(let k=0;k<n;k++,o+=2)view.setUint16(o,Math.round((cells.get(k)??OPEN)*100),true);
 if(paint.size)for(let k=0;k<n;k++,o+=3){const c=paint.get(k)??0;bytes[o]=c;bytes[o+1]=c>>8;bytes[o+2]=c>>16}
 if(coats.size)for(let k=0;k<n;k++,o+=5){const [cover,base]=coats.get(k)??[255,0];bytes[o]=cover;view.setUint32(o+1,base,true)}
 for(const [k,list] of more){view.setUint16(o,k,true);bytes[o+2]=list.length;o+=3;for(const c of list){view.setUint32(o,c,true);o+=4}}
 return bytes;
}
const place=(x,y)=>[Math.floor(y/BLOCK)*PER+Math.floor(x/BLOCK),y%BLOCK*BLOCK+x%BLOCK];

test('land inside the old square comes back exactly, with its paint',()=>{
 const [b,k]=place(300,310);
 const s=fromGrown({bare:true,blocks:new Map([[b,block(new Map([[k,90.25]]),{paint:new Map([[k,70001]]),coats:new Map([[k,[200,4000000000]]]),more:[[k,[7,9]]]})]])});
 const i=(310-256)*256+300-256;
 assert.equal(s.h.length,256*256);assert.equal(s.h[i],90.25);assert.equal(s.h[0],OPEN);
 assert.equal(s.p[i],70001);assert.equal(s.alpha[i],200);assert.equal(s.base[i],4000000000);assert.deepEqual(s.extra.get(i),[7,9]);
 assert.equal(s.bare,true);
});

test('land drawn far out is brought into the middle of the canvas',()=>{
 const [b,k]=place(600,620),s=fromGrown({blocks:new Map([[b,block(new Map([[k,80]]))]])});
 const i=s.h.findIndex(h=>h===80);
 assert.ok(i>=0,'the land is on the map');
 assert.ok(Math.abs(i%256-128)<=1&&Math.abs((i>>8)-128)<=1);
});

test('maps are brought back once; one that can’t be read stays listed as it was',async()=>{
 const [b,k]=place(300,300),good={bare:true,blocks:new Map([[b,block(new Map([[k,90]]))]])};
 const maps=[{id:6,name:'New',vault:true},{id:7,name:'Broken',vault:true},{id:8,name:'Old'}],saved=[],settled=[];
 const store={list:()=>maps,save:(id,data)=>{saved.push([id,data]);return true},settled:id=>{settled.push(id);delete maps.find(m=>m.id===id).vault}};
 const read=async id=>{if(id===7)throw Error('Incomplete map');return good};
 await bringBack(store,read,s=>'ground '+s.h[(300-256)*257]);
 assert.deepEqual(saved,[[6,'ground 90']]);assert.deepEqual(settled,[6]);
 await bringBack(store,read,()=>'again');
 assert.equal(saved.length,1);
});

test('with no room to save, the map keeps its mark so it can be tried again',async()=>{
 const maps=[{id:6,name:'New',vault:true}],settled=[];
 await bringBack({list:()=>maps,save:()=>false,settled:id=>settled.push(id)},async()=>({blocks:new Map}),()=>'x');
 assert.deepEqual(settled,[]);
});
