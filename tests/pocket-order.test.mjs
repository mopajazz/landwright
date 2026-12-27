import test from 'node:test'
import assert from 'node:assert/strict'
import {openPocket} from './support/pocket.mjs'

const order=['Land','Text','Raise','Lower','Smooth','Flatten','River','Path','Paint']
test('Pocket gives Text its own tap and undo, and Path its own brush size',async()=>{
 const phone=await openPocket(),{doc,$,touch,turn}=phone
 phone.start('Land','Land')
 const buttons=()=>[...doc.querySelectorAll('nav button')]
 assert.deepEqual(buttons().map(b=>b.textContent),[...order,'Lake'])
 buttons()[1].click()
 touch('down',195,350);touch('up',195,350)
 const dialog=$('labeler')
 assert.ok(dialog.open)
 dialog.querySelector('input').value='Wolf Gap'
 dialog.querySelector('form').onsubmit({preventDefault(){}})
 turn(60)
 assert.equal($('placenames').textContent,'Wolf Gap')
 $('undo').click();turn(60)
 assert.equal($('placenames').textContent,'')
 buttons()[7].click()
 assert.equal($('size').value,'4')
 buttons()[2].click()
 assert.equal(buttons()[2].className,'sel')
})
