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

const GUIDES=['README.md','handoff.md','docs/tutorial.md','.agents/skills/landwright-development/SKILL.md','desktop/README.md'];
test('no page or guide sends anyone to an older address',async()=>{
 const kb=(await fs.readdir(new URL('../docs/kb/',import.meta.url))).map(name=>'docs/kb/'+name);
 for(const name of ['index.html','app/studio.html','app/pocket.html','app/images.html','desktop/main.mjs','desktop/menu.mjs','desktop/package.json',...GUIDES,...kb]){
  const text=await read(name);
  assert.doesNotMatch(text,/\/editor\.html/,name);
  // Only the way back to worlds kept at the GitHub address may be named, as ?legacy=1.
  assert.doesNotMatch(text,/mopajazz\.github\.io\/(?!landwright\/app\/(?:studio|pocket)\.html\?legacy=1)/,name);
 }
});

test('the skill carries the same handoff, with links that work outside the repository',async()=>{
 const full=(await read('handoff.md')).replace(/\]\((?!https?:|#)([^)]+)\)/g,'](https://github.com/mopajazz/landwright/blob/main/$1)');
 assert.ok(await read('.agents/skills/landwright-development/references/handoff.md')===full,'copy handoff.md again after changing it');
});
