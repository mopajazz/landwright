// Before/after screenshots for visual-pass PRs: Breath of the Mild, Square,
// seed 42, 4K, at fit zoom and at the closest zoom on the NE volcano, in 2D
// and 3D. Serves a directory (default: the repository root) on a local port.
//
//   node studies/visual-pass/screens.mjs <out-dir> [repo-root] [label]
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {readFile, mkdir} from 'node:fs/promises';
import {dirname, join, extname, normalize, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const [out = 'screens', root = join(here, '..', '..'), label = 'shot'] = process.argv.slice(2);
const TYPES = {'.html': 'text/html', '.mjs': 'text/javascript', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json'};
const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
  try {const body = await readFile(join(resolve(root), path || 'index.html')); res.writeHead(200, {'content-type': TYPES[extname(path)] || 'application/octet-stream'}); res.end(body);}
  catch {res.writeHead(404); res.end();}
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const {chromium} = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch();
const page = await browser.newPage({viewport: {width: 1440, height: 900}, deviceScaleFactor: 2});
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
await page.goto(`http://127.0.0.1:${server.address().port}/editor.html?new`);
await page.waitForSelector('#newdialog[open]');
await page.click('[data-detail="256"]');
await page.click('[data-frame="square"]');
await page.click('[data-shape="heartland"]');
await page.click('#generate');
await page.waitForFunction(() => !document.getElementById('newdialog').open);
await page.waitForTimeout(800);
const skip = page.locator('[data-tour="skip"]');
await skip.waitFor({state: 'visible', timeout: 8000}).then(() => skip.click()).catch(() => {});
await page.waitForTimeout(3000);
await mkdir(out, {recursive: true});
const map = page.locator('#map'), box = await map.boundingBox();
await map.screenshot({path: join(out, `${label}-2d-fit.png`)});
for (let i = 0; i < 9; i++) await page.click('#plus');
// bring the NE volcano to the centre with a middle-button pan
await page.keyboard.down('Space');
await page.mouse.move(box.x + box.width * .5, box.y + box.height * .5);
await page.mouse.down();
await page.mouse.move(box.x + box.width * .5 - box.width * .6, box.y + box.height * .5 + box.height * .9, {steps: 12});
await page.mouse.up();
await page.keyboard.up('Space');
await page.waitForTimeout(800);
await map.screenshot({path: join(out, `${label}-2d-close.png`)});
await page.click('#mode3d');
await page.waitForTimeout(2500);
await page.locator('#preview').screenshot({path: join(out, `${label}-3d.png`)});
console.log(label, 'errors:', errors.length ? errors : 'none', 'renderer:', await page.evaluate(() => document.getElementById('render-stats')?.dataset.renderer));
await browser.close(); server.close();
