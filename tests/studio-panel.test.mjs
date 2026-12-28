import {test} from 'node:test';
import assert from 'node:assert/strict';
import {openStudio} from './support/studio.mjs';

const studio=await openStudio();
const {$,brush,doc,pictures,tool,turn}=studio;
const shown=el=>!el.closest('[hidden]');
const buttons=()=>[...$('brush-presets').querySelectorAll('button')];
const pressed=()=>buttons().filter(b=>b.getAttribute('aria-pressed')==='true').map(b=>b.textContent.trim());
await studio.newMap();

test('Raise starts Rough and Paint starts Soft until a brush is chosen',()=>{
  tool('raise');assert.deepEqual(pressed(),['Rough']);
  tool('paint');assert.deepEqual(pressed(),['Soft']);
  tool('raise');assert.deepEqual(pressed(),['Rough']);
});
test('the brushes have names, and each tool shows those it can use',()=>{
  assert.deepEqual(buttons().map(b=>b.textContent.trim()),['Soft','Sharp','Rough','Scattered']);
  assert.equal($('square').textContent.trim(),'Square');assert.equal($('straight').textContent.trim(),'Straight line');
  const uses={raise:[4,true,true],lower:[4,true,true],smooth:[0,false,true],flatten:[4,true,true],river:[0,false,false],land:[0,false,false],path:[4,true,true],paint:[4,true,true]};
  for(const [t,[count,square,line]] of Object.entries(uses)){
    tool(t);
    assert.equal(buttons().filter(shown).length,count,t);assert.equal(shown($('square')),square,t);assert.equal(shown($('straight')),line,t);
    assert.ok([...buttons(),$('square'),$('straight')].every(b=>!b.disabled),`${t} greys something out`);
    if(!count&&!line)assert.ok($('brush-settings').hidden,`${t} shows an empty section`);
  }
});
test('the brush and its switches stay in hand from tool to tool',()=>{
  tool('raise');brush('rough',{square:true,straight:true});assert.deepEqual(pressed(),['Rough']);
  for(const t of ['smooth','river','land','paint','path','lower']){
    tool(t);assert.deepEqual(pressed(),['Rough']);
    assert.equal($('square').getAttribute('aria-pressed'),'true');assert.equal($('straight').getAttribute('aria-pressed'),'true');
  }
  brush('soft');assert.deepEqual(pressed(),['Soft']);assert.equal($('square').getAttribute('aria-pressed'),'false');
});
test('every brush shows a picture of what it does with the tool in hand',()=>{
  const latest=()=>{turn(200);const now=new Map;for(const {button,image} of pictures)if(button.dataset.brush)now.set(button.textContent.trim(),Buffer.from(image.data).toString('base64'));return now};
  tool('raise');const raise=latest();assert.equal(raise.size,4);assert.equal(new Set(raise.values()).size,4);
  const other=what=>{const now=latest();for(const [name,data] of now)assert.notEqual(data,raise.get(name),`${name} looks the same for ${what}`);return now};
  tool('lower');other('Lower');tool('flatten');other('Flatten');
  tool('paint');doc.querySelector('[data-material="2"]').click();const sand=other('Sand');
  doc.querySelector('[data-material="12"]')?.click();for(const [name,data] of latest())assert.notEqual(data,sand.get(name),`${name} shows the same paint`);
  doc.querySelector('[data-biome-brush="alpine"]').click();for(const [name,data] of latest())assert.notEqual(data,sand.get(name));
  tool('path');const loam=latest();$('path-material').value='3';$('path-material').dispatchEvent(new studio.w.Event('change'));
  for(const [name,data] of latest())assert.notEqual(data,loam.get(name),`${name}: the path looks the same in stone`);
  tool('raise');$('square').click();const square=latest();assert.notEqual(square.get('Soft'),raise.get('Soft'));$('square').click();
});
test('on parchment the pictures show the ink in hand',()=>{
  const middle=()=>{turn(200);const {image}=pictures.findLast(p=>p.button.dataset.brush==='sharp'),i=4*(Math.floor(image.height/2)*image.width+(image.width>>1));return [...image.data.slice(i,i+3)]};
  tool('paint');doc.querySelector('[data-material="1"]').click();const [r,g]=middle();assert.ok(g>r,'grass is green');
  doc.querySelector('[data-view="parchment"]').click();doc.querySelector('[data-ink][data-material="1"]').click();
  const ink=middle();assert.ok(ink[0]>ink[1]&&ink[1]>ink[2],`hatching is ${ink}, not brown`);
  doc.querySelector('[data-view="terrain"]').click();const back=middle();assert.ok(back[1]>back[0],`back on the terrain it is ${back}`);
});
test('the keys do what the help and the tour say',async()=>{
  const size=()=>+$('size').value,step=(k,shiftKey)=>{const before=size();studio.key(k,'keydown',{shiftKey});return size()-before};
  tool('raise');studio.set('size',40);
  assert.equal(step('w'),1);assert.equal(step('W',true),10);assert.equal(step('s'),-1);assert.equal(step('S',true),-10);
  assert.match($('size-shortcuts').title,/W bigger · S smaller/);
  const help=[...$('helpdialog').querySelectorAll('li')].find(li=>li.textContent.includes('W')&&/bigger/i.test(li.textContent));
  assert.match(help.textContent,/^Bigger \/ smallerW\/S$/);
  const {TOURS}=await import('../app/lw/tours.mjs'),steps=TOURS.flatMap(t=>t.steps),text=JSON.stringify(TOURS);
  assert.match(text,/W makes the brush bigger and S makes it smaller/);
  assert.doesNotMatch(text,/Soft Round|Hard Round|Coastline for|Grain/);
  const brushes=steps.find(s=>/brush shape/i.test(s.title));
  for(const b of buttons())assert.ok(brushes.body.includes(b.textContent.trim()),b.textContent);
  assert.ok(doc.querySelector(brushes.target));
});
test('the line under the map says what holding, Shift and Escape do',()=>{
  brush('soft');
  for(const t of ['raise','lower']){tool(t);assert.match($('toolkeys').textContent,/hold/i);assert.match($('toolkeys').textContent,/Shift/)}
  for(const t of ['raise','smooth','flatten','paint','path']){
    tool(t);if($('straight').getAttribute('aria-pressed')!=='true')$('straight').click();
    assert.match($('toolkeys').textContent,/aim/i,t);assert.match($('toolkeys').textContent,/Esc/,t);
    assert.equal(/hold/i.test($('toolkeys').textContent),!['paint','path'].includes(t),t);
  }
  tool('land');assert.doesNotMatch($('toolkeys').textContent,/aim/i);$('straight').click();
});
