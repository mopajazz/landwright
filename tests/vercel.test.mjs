import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync,readdirSync} from 'node:fs';

const root=new URL('../',import.meta.url),read=p=>readFileSync(new URL(p,root),'utf8');
const {routes}=JSON.parse(read('vercel.json'));
// The file Vercel answers an address with: the first route that matches, else the file itself.
function served(address){
  for(const r of routes){
    const m=new RegExp('^'+r.src+'$').exec(address);
    if(m&&r.dest)return r.dest.replace(/\$(\d)/g,(_,n)=>m[n]).slice(1);
  }
  return address.slice(1);
}
const found=address=>{const file=served(address);assert.ok(file&&existsSync(new URL(file,root)),`${address} -> ${file}`);return file};

const PAGES=['studio','pocket','images'];
const tag=(html,name)=>new RegExp(`(?:property|name)="${name}" content="([^"]*)"`).exec(html)?.[1];

test('the front address opens the water, and the addresses the testers have still work',()=>{
  for(const address of ['/','/index.html'])assert.equal(found(address),'app/pocket.html');
  for(const page of PAGES)for(const address of [`/${page}`,`/${page}.html`])assert.equal(found(address),`app/${page}.html`);
});
test('everything those pages load is found from the short addresses too',()=>{
  for(const page of PAGES){
    const html=read(`app/${page}.html`);
    for(const [,link] of html.matchAll(/<(?:a|link|img|script)[^>]* (?:href|src)="([^"#:]+)"/g))for(const from of ['/','/app/'])found(new URL(link,'https://landwright.test'+from).pathname);
    assert.match(html,/"imports":\{"lw\/":"\.\/lw\/"\}/);
  }
  for(const file of readdirSync(new URL('app/lw/',root)))assert.equal(found('/lw/'+file),'app/lw/'+file);
});
test('the GitHub homepage leads to the same page, by itself or by its link',()=>{
  const html=read('index.html'),to=/http-equiv="refresh" content="0;url=([^"]+)"/.exec(html)[1];
  assert.equal(to,'https://landwright.vercel.app/');assert.equal(found(new URL(to).pathname),'app/pocket.html');
  assert.ok(html.includes('<a href="'+to+'">'));
});
test('a shared link shows the name, the line and the empty sea',()=>{
  for(const [page,host] of [['app/pocket.html','landwright.vercel.app'],['index.html','landwright.vercel.app']]){
    const html=read(page),picture=new URL(tag(html,'og:image'));
    assert.equal(tag(html,'og:title'),'Landwright');assert.equal(tag(html,'og:description'),'It’s just water.');
    assert.equal(tag(html,'twitter:card'),'summary_large_image');
    assert.equal(picture.host,host);assert.ok(existsSync(new URL(picture.pathname.replace(/^\/(landwright\/)?/,''),root)),picture.href);
  }
});
