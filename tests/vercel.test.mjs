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

test('the addresses the testers have open the same three pages',()=>{
  assert.equal(found('/'),'app/index.html');
  for(const page of ['studio','pocket'])for(const address of [`/${page}`,`/${page}.html`])assert.equal(found(address),`app/${page}.html`);
});
test('everything those pages load is found from the short addresses too',()=>{
  const html=read('app/index.html'),links=[...html.matchAll(/(?:href|src|poster)="([^"#]+)"/g)].map(m=>m[1]);
  assert.ok(links.length>=5);
  for(const link of links)for(const page of ['/','/app/'])found(new URL(link,'https://landwright.test'+page).pathname);
  for(const page of ['studio','pocket'])assert.match(read(`app/${page}.html`),/"imports":\{"lw\/":"\.\/lw\/"\}/);
  for(const file of readdirSync(new URL('app/lw/',root)))assert.equal(found('/lw/'+file),'app/lw/'+file);
});
