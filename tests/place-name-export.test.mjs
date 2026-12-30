import test from 'node:test'
import assert from 'node:assert/strict'
import {JSDOM} from 'jsdom'
import {initNames,namesKey,nameAt} from '../app/lw/place-names.mjs'

test('map artwork keeps curved lettering, uses the requested world and respects Hide and zoom',()=>{
 const {window:w}=new JSDOM('<aside id="left-panel"><div id="tools"><button id="naming"></button></div></aside><canvas id="map"></canvas>',{url:'https://example.test/'})
 const doc=w.document
 Object.assign(globalThis,{document:doc,localStorage:w.localStorage,matchMedia:()=>({matches:true}),requestAnimationFrame:fn=>{fn();return 0}})
 w.HTMLCanvasElement.prototype.getContext=()=>({measureText:t=>({width:t.length*8})})
 const frame={W:256,H:256,sea:62,z:new Float32Array(65536),f:new Float32Array(65536),view:'terrain',zoom:1,x:0,y:0,scale:3,id:'sound'}
 const panel=initNames({center:()=>{},info:()=>frame,tool:()=>''})
 const entries=[
  {name:'Labrynthian Sound',mode:'line',path:[[20,110],[120,60],[225,120]],kind:'River',visibility:'always'},
  {...nameAt({name:'Needle & Rock',x:80,y:180}),visibility:'local'}
 ]
 localStorage.setItem(namesKey('sound'),JSON.stringify(entries))
 localStorage.setItem(namesKey('other'),JSON.stringify([nameAt({name:'Elsewhere',x:100,y:100})]))
 doc.getElementById('naming').click()
 const art=(id='sound',width=4096)=>panel.artwork(id,width,width,width/255)
 const picture=art(),curve=picture.querySelector('textPath')
 assert.equal(curve.textContent,'Labrynthian Sound')
 assert.ok(picture.querySelector(curve.getAttribute('href')))
 assert.equal(picture.textContent,'Labrynthian Sound')
 assert.equal(picture.getAttribute('viewBox'),art('sound',1024).getAttribute('viewBox'))
 assert.equal(art('other').textContent,'Elsewhere')
 assert.equal(art('missing'),null)
 frame.zoom=2
 assert.match(art().textContent,/Needle & Rock/)
 const root=doc.getElementById('names-panel').shadowRoot
 root.querySelector('.item').click()
 root.getElementById('name').value='Unfinished'
 root.getElementById('name').oninput()
 assert.match(art().textContent,/Labrynthian Sound/)
 assert.equal(art().querySelector('rect,polyline'),null)
 root.getElementById('eye').click()
 assert.equal(art(),null)
 root.getElementById('eye').click()
 frame.view='height'
 assert.equal(art(),null)
 w.close()
})
