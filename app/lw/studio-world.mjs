// Studio's map: the same large square of points as Pocket's. A file holds the
// part of it that is in use; what lies outside is open sea.
//
// A map used to be a square with an edge. Such a map now lies in the middle, its
// home, and land that ran into the edge goes on into a coast. As long as nothing
// is drawn beyond that edge, the file stays as it always was.
import {N as WORLD, landBox} from 'lw/pocket-world.mjs';
import {REACH, coastAround, placeOf} from 'lw/pocket-surround.mjs';
import {SEA_DROP} from 'lw/pocket-coast.mjs';
import {MATERIAL_IDS, encodeProjectMaterials, loadProjectMaterials} from 'lw/material-paint.mjs';
import {NEUTRAL_CHARACTER, decodeCharacter, encodeCharacter} from 'lw/material-character.mjs';
import {BLOCK} from 'lw/map-history.mjs';
export {WORLD};
const K = MATERIAL_IDS.length, CELLS = WORLD * WORLD;
// Everything drawn on the ground, with the number of values in each cell.
export const LAYERS = {heights: 1, paint: 1, paintColors: 3, paintAlpha: 1, forest: 1, surfaceMaterials: K, surfaceCharacter: 1};
export const seabed = sea => Math.max(0, sea - SEA_DROP);
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const round = (v, by) => Math.round(v * by) / by;

export const emptyLayers = open => ({heights: new Float32Array(CELLS).fill(open), paint: new Uint8Array(CELLS), paintColors: new Uint8ClampedArray(CELLS * 3),
  paintAlpha: new Float32Array(CELLS), forest: new Float32Array(CELLS), surfaceMaterials: new Uint8Array(CELLS * K), surfaceCharacter: new Uint8Array(CELLS).fill(NEUTRAL_CHARACTER)});
// The world as a grid: hills as tall as they were made, patterns where they were.
export const gridFor = home => ({w: WORLD, h: WORLD, hills: Math.max(home.w, home.h), x: -home.x || 0, y: -home.y || 0});

// Moves everything that has a place on the map. `far` is the row length after.
function shift({routes = [], marks = [], shapes = [], springs = [], waterDrops = [], pouredWater = []}, dx, dy, from, far) {
  const spot = p => ({...p, x: p.x + dx, y: p.y + dy}), cell = i => (Math.floor(i / from) + dy) * far + i % from + dx;
  return {
    routes: routes.map(r => ({...r, points: r.points.map(spot)})), marks: marks.map(spot),
    shapes: shapes.map(s => ({...s, x1: s.x1 + dx, y1: s.y1 + dy, x2: s.x2 + dx, y2: s.y2 + dy, points: s.points.map(spot)})),
    springs: springs.map(([i, ...rest]) => [cell(i), ...rest]), waterDrops: waterDrops.map(d => ({...d, cell: cell(d.cell)})),
    pouredWater: pouredWater.map(([i, amount]) => [cell(i), amount])
  };
}

// A project as it lies in the world. `project` has been through normalizeProject.
export function placeProject(project) {
  const {width: w, height: h, sea, world} = project, size = {w, h}, at = world ?? placeOf(size);
  const home = world ? {...world.home} : {x: at.x, y: at.y, w, h}, open = world?.open ?? seabed(sea), layers = emptyLayers(open);
  const pieces = {...project, surfaceMaterials: loadProjectMaterials(project.surfaceMaterials, size, project.version), surfaceCharacter: decodeCharacter(project.surfaceCharacter, size)};
  for (const [name, per] of Object.entries(LAYERS)) {
    const piece = layers[name].constructor.from(pieces[name]), row = w * per;
    for (let y = 0; y < h; y++) layers[name].set(piece.subarray(y * row, y * row + row), ((y + at.y) * WORLD + at.x) * per);
  }
  if (!world) coast(layers, home, sea, open);
  return {...project, ...layers, ...shift(project, at.x, at.y, w, WORLD), grid: gridFor(home), home, open, beyond: !!world};
}
// Lays a natural coast around a map that had an edge. Paint and woods that
// reached the edge carry on as a mirror image and give way to the beach.
function coast(layers, {x: left, y: top, w, h}, sea, open) {
  const inside = new Float32Array(w * h), fold = (v, n) => v < 0 ? -v : v > n - 1 ? 2 * (n - 1) - v : v;
  for (let y = 0; y < h; y++) inside.set(layers.heights.subarray((y + top) * WORLD + left, (y + top) * WORLD + left + w), y * w);
  const height = coastAround(inside, {w, h}, sea), {heights, paint, paintColors, paintAlpha, forest, surfaceMaterials, surfaceCharacter} = layers;
  for (let y = Math.max(-REACH, -top); y < Math.min(h + REACH, WORLD - top); y++) for (let x = Math.max(-REACH, -left); x < Math.min(w + REACH, WORLD - left); x++) {
    if (x >= 0 && y >= 0 && x < w && y < h) { x = w - 1; continue; }
    const i = (y + top) * WORLD + x + left, z = heights[i] = clamp(round(height(x, y), 1000), 0, 255);
    if (z <= sea + 1.5) continue;
    const past = Math.max(-x, -y, x - w + 1, y - h + 1), keep = ease(1.5, 6, z - sea) * (1 - ease(9, 30, past));
    const j = (clamp(fold(y, h), 0, h - 1) + top) * WORLD + clamp(fold(x, w), 0, w - 1) + left;
    forest[i] = round(forest[j] * keep, 1e4);
    const alpha = round(paintAlpha[j] * keep, 1e4);
    if (!alpha) continue;
    paintAlpha[i] = alpha; paint[i] = paint[j]; surfaceCharacter[i] = surfaceCharacter[j];
    for (let k = 0; k < 3; k++) paintColors[i * 3 + k] = paintColors[j * 3 + k];
    for (let k = 0; k < K; k++) surfaceMaterials[i * K + k] = Math.floor(surfaceMaterials[j * K + k] * keep);
  }
}

// The part of the world that holds anything but open sea, and the home.
function used(world) {
  const {home, open, heights, paint, paintAlpha, forest, surfaceMaterials, surfaceCharacter} = world;
  let x0 = home.x, y0 = home.y, x1 = home.x + home.w, y1 = home.y + home.h;
  const add = (x, y) => { x0 = Math.min(x0, Math.floor(x)); y0 = Math.min(y0, Math.floor(y)); x1 = Math.max(x1, Math.ceil(x) + 1); y1 = Math.max(y1, Math.ceil(y) + 1); };
  const holds = i => {
    if (heights[i] !== open || paint[i] || paintAlpha[i] || forest[i] || surfaceCharacter[i] !== NEUTRAL_CHARACTER) return true;
    for (let k = i * K; k < i * K + K; k++) if (surfaceMaterials[k]) return true;
    return false;
  };
  for (let y = 0; y < WORLD; y++) {
    const inside = y >= y0 && y < y1;
    // Within the box so far only what lies to the left and right can widen it.
    for (let x = 0; x < (inside ? x0 : WORLD); x++) if (holds(y * WORLD + x)) { add(x, y); break; }
    for (let x = WORLD - 1; x >= (inside ? x1 : 0); x--) if (holds(y * WORLD + x)) { add(x, y); break; }
  }
  for (const r of world.routes) for (const p of r.points) add(p.x, p.y);
  for (const m of world.marks) add(m.x, m.y);
  for (const s of world.shapes) { add(s.x1, s.y1); add(s.x2, s.y2); for (const p of s.points) add(p.x, p.y); }
  for (const i of [...world.springs.map(s => s[0]), ...world.waterDrops.map(d => d.cell), ...world.pouredWater.map(p => p[0])]) add(i % WORLD, Math.floor(i / WORLD));
  return {x0: Math.max(0, x0), y0: Math.max(0, y0), x1: Math.min(WORLD, x1), y1: Math.min(WORLD, y1)};
}
// The project to save: everything in use, and where it lies if that is needed.
export function cutProject(world) {
  const {home, open, beyond, grid, heights, paint, paintColors, paintAlpha, forest, surfaceMaterials, surfaceCharacter, springs = [], waterDrops = [], pouredWater = [], ...rest} = world;
  const all = {...rest, home, springs, waterDrops, pouredWater};
  const {x0, y0, x1, y1} = beyond ? used({...world, ...all}) : {x0: home.x, y0: home.y, x1: home.x + home.w, y1: home.y + home.h}, w = x1 - x0, h = y1 - y0;
  const piece = (a, per = 1) => { const out = new a.constructor(w * h * per); for (let y = 0; y < h; y++) out.set(a.subarray(((y + y0) * WORLD + x0) * per, ((y + y0) * WORLD + x1) * per), y * w * per); return out; };
  const kinds = piece(paint), character = encodeCharacter(piece(surfaceCharacter)), moved = shift(all, -x0, -y0, WORLD, w);
  const out = {...rest, ...moved, ...encodeProjectMaterials(piece(surfaceMaterials, K), kinds), heights: Array.from(piece(heights), v => round(v, 1000)), paint: Array.from(kinds),
    paintColors: Array.from(piece(paintColors, 3)), paintAlpha: Array.from(piece(paintAlpha), v => round(v, 1e4)), forest: Array.from(piece(forest), v => round(v, 1e4))};
  delete out.home;
  if (character) out.surfaceCharacter = character; else delete out.surfaceCharacter;
  for (const key of ['springs', 'waterDrops', 'pouredWater']) if (!out[key].length) delete out[key];
  Object.assign(out, {size: w, width: w, height: h});
  if (beyond || w !== h || ![128, 192, 256, 512].includes(w)) out.version = 11;
  if (beyond) out.world = {x: x0, y: y0, open, home: {...home}}; else delete out.world;
  return out;
}

// The bottom of the sea lies as far below the sea as ever when the sea rises or
// falls. Slopes just above it stretch; higher ground stays as it is.
export function moveSeabed(heights, from, to) {
  const a = seabed(from), b = seabed(to), top = Math.max(a, b) + 10, stretch = (top - b) / (top - a);
  const out = new Float32Array(heights.length);
  for (let i = 0; i < out.length; i++) { const z = heights[i]; out[i] = z >= top ? z : z > a ? top - (top - z) * stretch : Math.max(0, z + b - a); }
  return out;
}

// Whether anything outside the home differs from what was there at the start.
// `kept` is the same map as a step of undo: blocks it shares are the same.
export function drawnBeyond(start, now, {x, y, w, h}, layers = LAYERS, kept = null) {
  const across = Math.ceil(WORLD / BLOCK);
  for (const [name, per] of Object.entries(layers)) {
    const a = now[name];
    for (let b = 0; b < start[name].length; b++) {
      const bx = b % across * BLOCK, by = Math.floor(b / across) * BLOCK, wide = Math.min(BLOCK, WORLD - bx), high = Math.min(BLOCK, WORLD - by), was = start[name][b];
      if (kept?.[name][b] === was) continue;
      if (bx >= x && by >= y && bx + wide <= x + w && by + high <= y + h) continue;
      for (let v = 0; v < high; v++) {
        const row = by + v >= y && by + v < y + h;
        for (let u = 0, i = v * wide * per, j = ((by + v) * WORLD + bx) * per; u < wide; u++) {
          const inside = row && bx + u >= x && bx + u < x + w;
          for (let k = 0; k < per; k++, i++, j++) if (!inside && a[j] !== was[i]) return true;
        }
      }
    }
  }
  return false;
}

// What there is to see of a map: its home, and land beyond it with some sea around.
const MARGIN = 12;
export function extentOf({home, heights, sea, beyond}) {
  const land = beyond && landBox(heights, sea);
  if (!land) return {...home};
  const x = Math.max(0, Math.min(home.x, land.x0 - MARGIN)), y = Math.max(0, Math.min(home.y, land.y0 - MARGIN));
  return {x, y, w: Math.min(WORLD, Math.max(home.x + home.w, land.x1 + 1 + MARGIN)) - x, h: Math.min(WORLD, Math.max(home.y + home.h, land.y1 + 1 + MARGIN)) - y};
}
// Whether a road, drawing, spring or anything else with a place lies beyond it.
export function placesBeyond({routes = [], marks = [], shapes = [], springs = [], waterDrops = [], pouredWater = []}, {x, y, w, h}) {
  const out = p => p.x < x || p.y < y || p.x > x + w - 1 || p.y > y + h - 1, cell = i => out({x: i % WORLD, y: Math.floor(i / WORLD)});
  return routes.some(r => r.points.some(out)) || marks.some(m => m.x < x || m.y < y || m.x >= x + w || m.y >= y + h)
    || shapes.some(s => [{x: s.x1, y: s.y1}, {x: s.x2, y: s.y2}, ...s.points].some(p => p.x < x || p.y < y || p.x >= x + w || p.y >= y + h))
    || springs.some(s => cell(s[0])) || waterDrops.some(d => cell(d.cell)) || pouredWater.some(p => cell(p[0]));
}
