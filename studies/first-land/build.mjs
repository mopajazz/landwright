// Makes the playable study in dist/ from the Pocket and Studio in app/. Nothing in app/ is changed.
import {cp,mkdir,readFile,rm,writeFile} from 'node:fs/promises'
const here=new URL('./',import.meta.url),app=new URL('../../app/',here),dist=new URL('dist/',here)
await rm(dist,{recursive:true,force:true});await mkdir(dist)
await cp(app,dist,{recursive:true})
const read=(name,from=here)=>readFile(new URL(name,from),'utf8')
await writeFile(new URL('lw/first-land.mjs',dist),await read('lw/pocket.mjs',app)+await read('opening.mjs'))
let page=await read('pocket.html',app)
const put=(from,to)=>{if(page.split(from).length!==2)throw Error('Pocket’s page has changed: '+from);page=page.replace(from,()=>to)}
put('<title>Landwright Pocket</title>','<title>Landwright</title><meta name="robots" content="noindex">')
put('<body data-tools="bottom">','<body data-tools="bottom" class="intro">\n'+await read('opening.html'))
put('import "lw/pocket.mjs";',`import('lw/first-land.mjs').catch(error=>{console.error(error);document.body.classList.add('plain');document.querySelector('#forge').onclick=()=>location.href='studio.html'})`)
await writeFile(new URL('index.html',dist),page)
