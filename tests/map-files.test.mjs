import test from 'node:test';
import assert from 'node:assert/strict';
import './support/app-modules.mjs';
const {mapPdf,heightmapText,groundFrom}=await import('../app/lw/map-files.mjs');

const picture=Uint8Array.from({length:700},(_,i)=>i*37%256);
async function read(blob){
 const bytes=new Uint8Array(await blob.arrayBuffer()),text=Buffer.from(bytes).toString('latin1');
 return {bytes,text,page:text.match(/\/MediaBox\s*\[0 0 ([\d.]+) ([\d.]+)\]/).slice(1).map(Number)};
}

test('the PDF is one page holding the picture as it was made',async()=>{
 const blob=mapPdf(picture,{wide:2250,high:2250,title:'Evergreen Island'}),{bytes,text}=await read(blob);
 assert.equal(blob.type,'application/pdf');
 assert.match(text,/^%PDF-1\.\d\n/);assert.match(text,/%%EOF\n$/);
 assert.match(text,/\/Count 1\b/);
 assert.match(text,/\/Width 2250 \/Height 2250/);
 const start=text.indexOf('stream\n',text.indexOf('/DCTDecode'))+7;
 assert.deepEqual(bytes.slice(start,start+picture.length),picture);
 assert.equal(text.slice(start+picture.length,start+picture.length+10),'\nendstream');
});

test('every part of the PDF is where its index says',async()=>{
 const {text}=await read(mapPdf(picture,{wide:2250,high:1590,title:'Evergreen Island'}));
 const at=+text.match(/startxref\n(\d+)/)[1],[,count,rows]=text.slice(at).match(/^xref\n0 (\d+)\n([\s\S]*?)trailer/);
 const lines=rows.match(/.{18}\r\n/g);
 assert.equal(lines.length,+count);
 lines.slice(1).forEach((line,i)=>assert.ok(text.startsWith(`${i+1} 0 obj`,parseInt(line)),`part ${i+1}`));
});

test('the page has the shape of the map and fits on Letter and A4 paper with room around it',async()=>{
 const inch=72,shapes=[[256,256],[512,362],[362,512],[512,64]];
 for(const [wide,high] of shapes){
  const {page:[w,h]}=await read(mapPdf(picture,{wide,high,title:''}));
  assert.ok(Math.abs(w/h-wide/high)<.01,`${wide} by ${high} keeps its shape`);
  const [short,long]=[Math.min(w,h),Math.max(w,h)];
  assert.ok(short<=7.5*inch&&long<=10*inch,`${wide} by ${high} fits`);
  assert.ok(short>=7.4*inch||long>=9.9*inch,`${wide} by ${high} is as large as it can be`);
 }
});

test('the PDF carries the name of the map, whatever it is called',async()=>{
 const {text}=await read(mapPdf(picture,{wide:10,high:10,title:'Île (north) 山'}));
 const hex=text.match(/\/Title <([0-9A-F]+)>/)[1];
 const name=Buffer.from(hex,'hex').swap16().toString('utf16le');
 assert.equal(name,'\uFEFFÎle (north) 山');
});

const ground={name:'Two "Peaks"',width:18,height:16,sea:62,heights:Float32Array.from({length:18*16},(_,i)=>i%7*20.12345)};

test('the heightmap is plain JSON: name, size, sea level and one row of heights after the other',()=>{
 const map=JSON.parse(heightmapText(ground));
 assert.deepEqual(Object.keys(map),['name','width','height','seaLevel','heights']);
 assert.deepEqual([map.name,map.width,map.height,map.seaLevel],['Two "Peaks"',18,16,62]);
 assert.equal(map.heights.length,16);assert.ok(map.heights.every(row=>row.length===18));
 for(const [x,y] of [[0,0],[5,0],[17,3],[2,15]])assert.ok(Math.abs(map.heights[y][x]-ground.heights[y*18+x])<=.0005,`${x}, ${y}`);
});

test('a downloaded heightmap can be opened again; other files are left alone',()=>{
 const back=groundFrom(JSON.parse(heightmapText(ground)));
 assert.deepEqual([back.name,back.width,back.height,back.sea],['Two "Peaks"',18,16,62]);
 assert.equal(back.heights.length,18*16);
 assert.ok(back.heights.every((h,i)=>Math.abs(h-ground.heights[i])<=.0005));
 for(const other of [null,[],{},{heights:[]},{version:9,size:256,heights:[1,2,3]}])assert.equal(groundFrom(other),null);
});

test('a heightmap with rows of different lengths is refused',()=>{
 const map=JSON.parse(heightmapText(ground));map.heights[4].pop();
 assert.throws(()=>groundFrom(map));
});
