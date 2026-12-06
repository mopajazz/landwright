// Renders build/icon.png (1024×1024) from the Rivercut logo. electron-builder
// turns it into the macOS .icns and Windows .ico. Needs Playwright's Chromium:
//   node scripts/make-icon.mjs
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

// Playwright may be installed globally rather than in this folder.
const require = createRequire(import.meta.url);
const { chromium } = require(require.resolve('playwright', { paths: [process.cwd(), ...(process.env.NODE_PATH || '').split(path.delimiter).filter(Boolean)] }));

const here = path.dirname(fileURLToPath(import.meta.url));
const logo = readFileSync(path.join(here, '../../rivercut.svg'), 'utf8')
  .replace(/<\?xml[^>]*>/, '').replace('fill="#004b4c"', 'fill="#f2ecd8"');

// A rounded tile in Landwright's deep teal, with the two landmasses centred.
const html = `<!doctype html><html><body style="margin:0;background:transparent">
<div style="width:1024px;height:1024px;display:grid;place-items:center">
  <div style="width:824px;height:824px;border-radius:184px;background:linear-gradient(160deg,#0a6466,#004b4c 60%,#003637);display:grid;place-items:center;box-shadow:inset 0 -12px 0 rgba(0,0,0,.18)">
    ${logo.replace('<svg ', '<svg width="600" height="323" ')}
  </div>
</div></body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1024, height: 1024 }, deviceScaleFactor: 1 });
await page.setContent(html);
await page.screenshot({ path: path.join(here, '../build/icon.png'), omitBackground: true });
await browser.close();
console.log('Wrote build/icon.png');
