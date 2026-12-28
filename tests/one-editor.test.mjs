// Studio is the one desktop editor (December 27, 2026). Everything that used to
// open the original has to arrive there.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {JSDOM} from 'jsdom';
const read=name=>fs.readFile(new URL('../'+name,import.meta.url),'utf8');

test('the homepage opens on the water, with a single Keep shaping action',async()=>{
 const links=[...(await read('index.html')).matchAll(/href="([^"]*\.html[^"]*)"/g)].map(m=>m[1]);
 assert.ok((await read('index.html')).includes('href="https://landwright.vercel.app/"'));
 const on=new JSDOM(await read('app/pocket.html')).window.document.querySelectorAll('#onward a,#onward button');
 assert.equal(on.length,1);assert.equal(on[0].tagName,'BUTTON');
 assert.equal(on[0].textContent,'Keep shaping →');
});

test('the address of the original editor forwards to Studio and keeps what follows it',async()=>{
 const html=await read('editor.html'),script=new JSDOM(html).window.document.querySelector('script').textContent;
 for(const tail of ['','?new','?new#top']){
  const at=new URL('https://example.test/landwright/editor.html'+tail);let to;
  new Function('location',script)({search:at.search,hash:at.hash,replace:url=>{to=new URL(url,at).href}});
  assert.equal(to,'https://landwright.vercel.app/studio.html'+tail);
 }
 const page=new JSDOM(html).window.document;
 assert.equal(page.querySelector('a').getAttribute('href'),'https://landwright.vercel.app/studio.html','a link for browsers that do not forward');
 assert.match(html,/<noscript><meta http-equiv="refresh" content="0;url=https:\/\/landwright\.vercel\.app\/studio\.html"><\/noscript>/);
});

test('no page or guide sends anyone to the original editor',async()=>{
 for(const name of ['index.html','app/studio.html','app/pocket.html','README.md','docs/tutorial.md','desktop/main.mjs','desktop/menu.mjs'])
  assert.doesNotMatch(await read(name),/\/editor\.html/,name);
});
