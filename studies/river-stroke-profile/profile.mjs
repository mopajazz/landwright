// Phase 0 of the visual pass (docs/plans/2026-12-09-visual-pass.md): time one
// River stroke, part by part, in headless Chromium.
//
//   node studies/river-stroke-profile/profile.mjs [--runs 3] [--sizes 256,512] [--levels off,gentle,wild]
//
// Studio is served from the repository root. While it loads, this script
// rewrites app.mjs, map-picture.mjs and preview3d.mjs from app/lw/ in memory to
// wrap the parts of a frame in performance.now() timers (nothing on disk
// changes). A rewrite that no longer matches the source fails loudly instead of
// measuring nothing.
// Results go to results/<size>-<level>-<run>.json and summary.json beside this file.
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {dirname, join, extname, normalize} from 'node:path';
import {fileURLToPath} from 'node:url';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url)), root = join(here, '..', '..');
const arg = (name, fallback) => {const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : fallback;};
const RUNS = +arg('runs', 3), SIZES = arg('sizes', '256,512').split(',').map(Number), LEVELS = arg('levels', 'off,gentle,wild').split(',');
const STROKE_BLOCKS = 60, STROKE_MS = 2000, RELEASE_MS = 5000, SETTLE_MS = 4000;

// ---- source rewrites -------------------------------------------------------
const WRAP_IMPORTS = ['erodeField', 'slump', 'buildWoodland', 'packTerrainDetail', 'writeWater', 'planCourse', 'dabCourse'];
const WRAP_FUNCTIONS = ['renderFrame', 'flushTexture', 'updateSurface', 'growTrees', 'updateWater', 'erodeSession', 'stepRelief', 'redrawWater', 'draw', 'saveNow'];
function must(src, from, to, what) {
  if (!src.includes(from)) throw Error(`profile rewrite no longer matches the source: ${what}`);
  return src.replace(from, to);
}
function renameImports(src, names) {
  const seen = new Set();
  src = src.replace(/import\s*\{([^}]*)\}\s*from/g, (all, list) => 'import{' + list.split(',').map(spec => {
    const name = spec.trim();
    if (names.includes(name)) {seen.add(name); return `${name} as ${name}__raw`;}
    return spec;
  }).join(',') + '}from');
  for (const name of names) if (!seen.has(name)) throw Error(`profile rewrite: import ${name} not found`);
  return src;
}
const wrap = (name, raw) => `function ${name}(...a){const s=performance.now();try{return ${raw}(...a)}finally{globalThis.__lwprof.add(${JSON.stringify(name)},performance.now()-s);globalThis.__lwprof.count(${JSON.stringify(name)},1)}}`;
export function instrumentApp(src) {
  src = renameImports(src, WRAP_IMPORTS);
  for (const name of WRAP_FUNCTIONS) src = must(src, `function ${name}(`, `function ${name}__raw(`, `function ${name}`);
  src = must(src, 'for(let k=0;k<steps&&field.awake;k++){noteFlow();field.step(heights);if(performance.now()-started>budget)break;}',
    '{const __s=performance.now();let __n=0;for(let k=0;k<steps&&field.awake;k++){noteFlow();field.step(heights);__n++;if(performance.now()-started>budget)break;}__prof.add("water.step",performance.now()-__s);__prof.count("water.steps",__n);}', 'water step loop');
  src = must(src, 'const box=relief.step(heights,dt,markWet);',
    'const __rs=performance.now(),box=relief.step(heights,dt,markWet);__prof.add("relief.step",performance.now()-__rs);', 'relief.step');
  src = must(src, 'const picture=createMapPicture(groundMap);',
    'const picture=createMapPicture(groundMap);{const draw=picture.draw;picture.draw=(...a)=>{const s=performance.now();try{return draw(...a)}finally{globalThis.__lwprof.add("ground",performance.now()-s);globalThis.__lwprof.count("ground",1)}};}', 'the ground picture');
  const footer = [
    'const __prof=globalThis.__lwprof;',
    ...WRAP_IMPORTS.map(n => wrap(n, n + '__raw')),
    ...WRAP_FUNCTIONS.map(n => wrap(n, n + '__raw')),
    '{const move=map.onpointermove;map.onpointermove=e=>{const s=performance.now();try{return move(e)}finally{__prof.add("pointermove",performance.now()-s)}};}',
    'globalThis.__lw={get heights(){return heights},get N(){return N},get H(){return H},get field(){return field},get session(){return session},get sweeping(){return !!riverSweep},get river(){return routes.at(-1)},get sea(){return sea},get erosion(){return erosionLevel},transform,size:()=>+$("size").value,depth:()=>+$("wand-depth").value,tool:()=>tool};'
  ].join('\n');
  return src + '\n' + footer + '\n';
}
// The ground is drawn tile by tile, only where it changed.
export function instrumentPicture(src) {
  return renameImports(src, ['renderEarthen']) + '\n' + wrap('renderEarthen', 'renderEarthen__raw') + '\n';
}
export function instrumentPreview(src) {
  src = must(src, ' function frame(){', ' function frame(){const __s=performance.now();try{return frame__raw()}finally{globalThis.__lwprof.add("preview3d",performance.now()-__s)}}\n function frame__raw(){', 'preview3d frame');
  return src;
}

// The profiler lives on the page before any module runs. A separate rAF loop
// cuts the work into frame intervals while recording.
const PROFILER = () => {
  const p = globalThis.__lwprof = {recording: false, cur: {}, counts: {}, frames: [], last: 0,
    add(k, ms) {this.cur[k] = (this.cur[k] || 0) + ms;},
    count(k, n) {this.counts[k] = (this.counts[k] || 0) + n;},
    start() {this.recording = true; this.frames = []; this.cur = {}; this.counts = {}; this.last = performance.now();},
    stop() {this.recording = false;}};
  const loop = t => {
    if (p.recording) {p.frames.push({t, dt: t - p.last, parts: p.cur, counts: p.counts}); p.last = t;}
    p.cur = {}; p.counts = {};
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
};

// ---- static server ---------------------------------------------------------
const TYPES = {'.html': 'text/html', '.mjs': 'text/javascript', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.woff2': 'font/woff2'};
function serve() {
  const server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
    try {
      let body = await readFile(join(root, path || 'index.html'));
      if (path === 'app/lw/app.mjs') body = instrumentApp(body.toString());
      if (path === 'app/lw/map-picture.mjs') body = instrumentPicture(body.toString());
      if (path === 'app/lw/preview3d.mjs') body = instrumentPreview(body.toString());
      res.writeHead(200, {'content-type': TYPES[extname(path)] || 'application/octet-stream', 'cache-control': 'no-store'});
      res.end(body);
    } catch {res.writeHead(404); res.end();}
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server)));
}

// ---- the map ---------------------------------------------------------------
// One island with hills, the same at every size and on every run. New world only
// makes level ground, so the study opens this as a saved map.
function hills(size) {
  const hash = (x, y) => {const v = Math.sin(x * 127.1 + y * 311.7 + 33.18) * 43758.5453; return v - Math.floor(v);};
  const noise = (x, y) => {
    const a = Math.floor(x), b = Math.floor(y), ease = t => t * t * (3 - 2 * t), u = ease(x - a), v = ease(y - b);
    return (hash(a, b) * (1 - u) + hash(a + 1, b) * u) * (1 - v) + (hash(a, b + 1) * (1 - u) + hash(a + 1, b + 1) * u) * v;
  };
  const cells = size * size, heights = new Array(cells);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const fx = x / size, fy = y / size, far = Math.hypot(fx * 2 - 1, fy * 2 - 1);
    const rough = noise(fx * 4, fy * 4) * .6 + noise(fx * 9, fy * 9) * .28 + noise(fx * 22, fy * 22) * .12;
    heights[y * size + x] = Math.max(20, Math.min(190, 62 + (.78 - far) * 130 + (rough - .48) * 130));
  }
  const none = n => new Array(n).fill(0);
  return {version: 9, size, name: 'Hills', heights, paint: none(cells), paintColors: none(cells * 3), paintAlpha: none(cells), forest: none(cells), surfaceMaterials: '', sea: 62, water: true, shade: true, routes: [], marks: [], shapes: []};
}

// ---- one run ---------------------------------------------------------------
async function run(browser, base, size, level, index) {
  const context = await browser.newContext({viewport: {width: 1440, height: 900}, deviceScaleFactor: 1});
  await context.addInitScript(PROFILER);
  await context.addInitScript(lvl => {try {localStorage.setItem('landwright-erosion', lvl);} catch {}}, level);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(`${base}/app/studio.html?new`);
  await page.waitForSelector('#newdialog[open]');
  await page.evaluate(() => document.getElementById('newdialog').close('cancel'));
  const created = performance.now();
  await page.setInputFiles('#file', {name: 'hills.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(hills(size)))});
  await page.waitForFunction(n => document.getElementById('worldname').value === 'Hills' && globalThis.__lw?.N === n, size, {timeout: 120000});
  const createMs = performance.now() - created;
  await page.waitForTimeout(500);
  await page.click('[data-tool="river"]');
  await page.waitForTimeout(SETTLE_MS);

  // A deterministic stroke: from the land cell with the steepest 60-block
  // descent (sampled on a coarse lattice in page fractions, so 256 and 512
  // start in the same place), follow the steepest neighbour downhill.
  const plan = await page.evaluate(({blocks}) => {
    const {heights, N, H, sea} = globalThis.__lw, at = (x, y) => heights[y * N + x];
    const descend = (x, y) => {
      const path = [[x, y]], seen = new Set([y * N + x]);
      while (path.length < blocks) {
        let best = null;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          const nx = x + dx, ny = y + dy;
          if (nx < 2 || ny < 2 || nx > N - 3 || ny > H - 3 || seen.has(ny * N + nx)) continue;
          const drop = (at(x, y) - at(nx, ny)) / Math.hypot(dx, dy);
          if (!best || drop > best.drop) best = {nx, ny, drop};
        }
        if (!best || at(best.nx, best.ny) <= sea + 1) break;
        x = best.nx; y = best.ny; seen.add(y * N + x); path.push([x, y]);
      }
      return path;
    };
    let pick = null;
    for (let fy = .1; fy <= .9; fy += .04) for (let fx = .1; fx <= .9; fx += .04) {
      const x = Math.round(fx * N), y = Math.round(fy * H);
      if (at(x, y) <= sea + 4) continue;
      const path = descend(x, y);
      if (path.length < blocks) continue;
      const fall = at(...path[0]) - at(...path.at(-1));
      if (!pick || fall > pick.fall) pick = {fx, fy, path, fall};
    }
    const t = globalThis.__lw.transform(), r = document.getElementById('map').getBoundingClientRect();
    const screen = pick.path.map(([x, y]) => ({x: r.left + t.x + (x + .5) * t.scale, y: r.top + t.y + (y + .5) * t.scale}));
    const cells = pick.path.map(([x, y]) => y * N + x);
    return {start: [pick.fx, pick.fy], fall: pick.fall, cells, screen, pre: cells.map(i => heights[i]), brush: globalThis.__lw.size(), depth: globalThis.__lw.depth(), tool: globalThis.__lw.tool(), erosion: globalThis.__lw.erosion, scale: t.scale};
  }, {blocks: STROKE_BLOCKS});
  if (plan.tool !== 'river') throw Error('River tool not selected');

  await page.evaluate(() => {globalThis.__pre = globalThis.__lw.heights.slice(); globalThis.__lwprof.start();});
  const t0 = Date.now();
  await page.mouse.move(plan.screen[0].x, plan.screen[0].y);
  await page.mouse.down();
  // The hand moves at its own speed: each move goes to where the pointer
  // should be by now, so a busy page gets fewer, longer moves (as the browser
  // coalesces real pointer events) and every stroke lasts about STROKE_MS.
  const last = plan.screen.length - 1;
  let moves = 0;
  const sent = [0];
  for (let k = 0; k < last;) {
    const due = Math.ceil((Date.now() - t0) / STROKE_MS * last);
    k = Math.min(last, Math.max(k + 1, due));
    await page.mouse.move(plan.screen[k].x, plan.screen[k].y);
    moves++; sent.push(k);
    const wait = t0 + k / last * STROKE_MS - Date.now();
    if (wait > 0) await page.waitForTimeout(wait);
  }
  await page.mouse.up();
  const released = await page.evaluate(() => performance.now());
  const strokeMs = Date.now() - t0;
  // The river carves itself in about a second after release.
  await page.waitForFunction(() => !globalThis.__lw.sweeping && globalThis.__lw.river?.type === 'river', null, {timeout: 60000, polling: 'raf'});
  const carveMs = Date.now() - t0 - strokeMs;
  // Along the river that was made: straight chords between its points, sampled
  // every half block.
  const pts = await page.evaluate(() => globalThis.__lw.river.points.map(p => [p.x, p.y]));
  const corridor = (() => {
    const N = size, cells = [], seen = new Set();
    for (let j = 1; j < pts.length; j++) {
      const [ax, ay] = pts[j - 1], [bx, by] = pts[j], steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) * 2));
      for (let s = 0; s <= steps; s++) {const i = Math.round(ay + (by - ay) * s / steps) * N + Math.round(ax + (bx - ax) * s / steps); if (!seen.has(i)) {seen.add(i); cells.push(i);}}
    }
    return cells;
  })();
  const bed = () => page.evaluate(cells => ({pre: cells.map(i => globalThis.__pre[i]), now: cells.map(i => globalThis.__lw.heights[i])}), corridor);
  const atRelease = await bed();
  await page.waitForTimeout(Math.max(0, RELEASE_MS - carveMs));
  const after = await bed();
  const prof = await page.evaluate(() => {globalThis.__lwprof.stop(); return {frames: globalThis.__lwprof.frames, sessionOpen: !!globalThis.__lw.session};});
  await context.close();

  const cut = b => b.now.map((h, k) => b.pre[k] - h);
  const stats = c => ({max: Math.max(...c), mean: c.reduce((s, v) => s + v, 0) / c.length});
  return {size, level, run: index, createMs, errors, stroke: {ms: strokeMs, carveMs, moves, start: plan.start, blocks: plan.cells.length, fall: plan.fall, brush: plan.brush, carveDepth: plan.depth, pxPerBlock: plan.scale},
    corridorCells: corridor.length, sent,
    minBedBefore: Math.min(...after.pre), minBedAtRelease: Math.min(...atRelease.now), minBedAfter5s: Math.min(...after.now),
    cutAtRelease: stats(cut(atRelease)), cutAfter5s: stats(cut(after)), sessionOpenAfter5s: prof.sessionOpen,
    released, frames: prof.frames};
}

// ---- summary ---------------------------------------------------------------
const PARTS = ['pointermove', 'planCourse', 'dabCourse', 'water.step', 'erodeField', 'slump', 'erodeSession', 'relief.step', 'updateSurface', 'buildWoodland', 'growTrees', 'ground', 'renderEarthen', 'packTerrainDetail', 'redrawWater', 'writeWater', 'draw', 'preview3d', 'renderFrame', 'saveNow'];
const q = (a, p) => {if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))];};
const round = v => Math.round(v * 100) / 100;
function summarize(runs) {
  const phases = {stroke: f => f.t <= f.released, release: f => f.t > f.released};
  const out = {};
  for (const [phase, keep] of Object.entries(phases)) {
    const frames = runs.flatMap(r => r.frames.map(f => ({...f, released: r.released}))).filter(keep);
    const parts = {};
    for (const k of PARTS) {
      const v = frames.map(f => f.parts[k] || 0);
      parts[k] = {median: round(q(v, .5)), p95: round(q(v, .95)), totalPerSecond: round(v.reduce((s, x) => s + x, 0) / (frames.reduce((s, f) => s + f.dt, 0) / 1000))};
    }
    const dt = frames.map(f => f.dt);
    const seconds = frames.reduce((s, f) => s + f.dt, 0) / 1000;
    const calls = k => round(frames.reduce((s, f) => s + (f.counts[k] || 0), 0) / seconds);
    out[phase] = {seconds: round(seconds / runs.length), erosionStepsPerSecond: calls('erodeField'), groundRepaintsPerSecond: calls('ground'), groundTilesPerSecond: calls('renderEarthen'), framesDrawnPerSecond: calls('renderFrame'), frames: frames.length, interval: {median: round(q(dt, .5)), p95: round(q(dt, .95)), over20: dt.filter(d => d > 20).length}, waterStepsPerSecond: round(frames.reduce((s, f) => s + (f.counts['water.steps'] || 0), 0) / (frames.reduce((s, f) => s + f.dt, 0) / 1000)), parts};
  }
  const mean = k => round(runs.reduce((s, r) => s + k(r), 0) / runs.length);
  out.carving = {fall: mean(r => r.stroke.fall), maxCutAtRelease: mean(r => r.cutAtRelease.max), meanCutAtRelease: mean(r => r.cutAtRelease.mean), maxCutAfter5s: mean(r => r.cutAfter5s.max), meanCutAfter5s: mean(r => r.cutAfter5s.mean), minBedDropAfter5s: mean(r => r.minBedBefore - r.minBedAfter5s), sessionOpenAfter5s: runs.filter(r => r.sessionOpenAfter5s).length};
  out.runs = runs.map(r => ({run: r.run, strokeMs: r.stroke.ms, pointerMoves: r.stroke.moves, corridorCells: r.corridorCells, meanCutAtRelease: round(r.cutAtRelease.mean), meanCutAfter5s: round(r.cutAfter5s.mean), maxCutAfter5s: round(r.cutAfter5s.max), erosionAfterRelease: round(r.cutAfter5s.mean - r.cutAtRelease.mean)}));
  out.carving.erosionAfterRelease = mean(r => r.cutAfter5s.mean - r.cutAtRelease.mean);
  out.createMs = mean(r => r.createMs);
  out.strokeMs = mean(r => r.stroke.ms);
  out.errors = runs.flatMap(r => r.errors);
  return out;
}

export {serve};
if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv.includes('--summarize')) {
  // Rebuild summary.json from results/ without running the browser again.
  const {readdir} = await import('node:fs/promises');
  const prior = JSON.parse(await readFile(join(here, 'summary.json'), 'utf8')), byCase = {};
  for (const f of (await readdir(join(here, 'results'))).sort()) {const r = JSON.parse(await readFile(join(here, 'results', f), 'utf8')); (byCase[`${r.size}-${r.level}`] ??= []).push(r);}
  for (const [k, runs] of Object.entries(byCase)) prior.cases[k] = summarize(runs.sort((a, b) => a.run - b.run));
  await writeFile(join(here, 'summary.json'), JSON.stringify(prior, null, 1));
} else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const server = await serve(), base = `http://127.0.0.1:${server.address().port}`;
  const {chromium} = require('playwright');
  const browser = await chromium.launch();
  await mkdir(join(here, 'results'), {recursive: true});
  const summary = {date: new Date().toISOString(), browser: browser.version(), viewport: '1440x900 DPR 1', strokeBlocks: STROKE_BLOCKS, strokeMs: STROKE_MS, releaseMs: RELEASE_MS, cases: {}};
  for (const size of SIZES) for (const level of LEVELS) {
    const runs = [];
    for (let i = 1; i <= RUNS; i++) {
      const r = await run(browser, base, size, level, i);
      await writeFile(join(here, 'results', `${size}-${level}-${i}.json`), JSON.stringify(r));
      console.log(size, level, i, 'frames', r.frames.length, 'cut@5s', r.cutAfter5s.max.toFixed(2), 'errors', r.errors.length);
      runs.push(r);
    }
    summary.cases[`${size}-${level}`] = summarize(runs);
  }
  await writeFile(join(here, 'summary.json'), JSON.stringify(summary, null, 1));
  await browser.close(); server.close();
}
