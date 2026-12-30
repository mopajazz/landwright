import test from 'node:test'
import assert from 'node:assert/strict'
import {openStudio} from './support/studio.mjs'

const order=['Land','Text','Raise','Lower','Smooth','Flatten','Water','Path','Paint']
test('Studio opens on Land and Text yields to the terrain tools',async()=>{
 const {doc,$,newMap,turn}=await openStudio()
 await newMap()
 const buttons=[...doc.querySelectorAll('#tools button')]
 assert.deepEqual(buttons.map(b=>b.childNodes[1].textContent.trim()),order)
 assert.ok(buttons[0].classList.contains('selected'))
 $('naming').click()
 assert.equal($('naming').getAttribute('aria-pressed'),'true')
 buttons[2].click();turn(60)
 assert.equal($('naming').getAttribute('aria-pressed'),'false')
 assert.ok(buttons[2].classList.contains('selected'))
})
