import {dims} from 'lw/grid.mjs';
import {MATERIAL_IDS} from 'lw/material-paint.mjs';
import {cutOut, gridOf, grow, join, tiles, whole, within} from 'lw/windows.mjs';
import {renderEarthen} from 'lw/earthen.mjs';
import {renderParchment} from 'lw/parchment.mjs';
import {renderWoodland} from 'lw/forests.mjs';
import {WET} from 'lw/water-field.mjs';
// The picture of the map: one canvas for the ground, one for the woods. A stroke
// draws only the box it changed. Asked for more, it goes through the map in
// tiles and draws those that differ from what they were last drawn from.
const TILE = 64, STROKE = 160, DAMP = 13, RUBBLE = 20, K = MATERIAL_IDS.length, SCREE = MATERIAL_IDS.indexOf(8);
const SEABED = [175, 166, 116];

// The plain colour of a cell, before its material: land by height, paint, light
// and contour lines.
function plainColour(s, i, x, y, w, h, out, o) {
  const {heights, sea, view} = s, z = heights[i];
  let r, g, b;
  if (view === 'height') r = g = b = z;
  else {
    if (z < sea + 4) { r = 175; g = 166; b = 116; }
    else if (z > 180) { r = 216; g = 216; b = 195; }
    else if (z > 145) { r = 140; g = 145; b = 116; }
    else if (z > 110) { r = 108; g = 132; b = 84; }
    else { r = 93; g = 126; b = 73; }
    if (view === 'biome') { if (z > 160) { r = 167; g = 183; b = 185; } else if (z > 120) { r = 105; g = 145; b = 106; } else { r = 114; g = 167; b = 89; } }
    const a = s.surface ? s.paintAlpha[i] : 0;
    if (a) { const c = s.paintColors, j = i * 3; r = r * (1 - a) + c[j] * a; g = g * (1 - a) + c[j + 1] * a; b = b * (1 - a) + c[j + 2] * a; }
    if (view !== 'biome') {
      let light = 1;
      if (s.groundLight) light = s.groundLight[i];
      else if (s.shade) {
        const dx = heights[x < w - 1 ? i + 1 : i] - heights[x ? i - 1 : i], dy = heights[y < h - 1 ? i + w : i] - heights[y ? i - w : i];
        light = Math.max(.47, Math.min(1.4, 1 + (dx + dy) * .055));
      }
      const grain = s.grain[i], shine = v => Math.max(0, Math.min(255, v * light + grain));
      r = shine(r); g = shine(g); b = shine(b);
    }
  }
  if (s.contours && view !== 'biome' && z > sea && y && Math.floor(z / 10) !== Math.floor(heights[i - w] / 10)) { r *= .78; g *= .78; b *= .78; }
  out[o] = r; out[o + 1] = g; out[o + 2] = b; out[o + 3] = 255;
}

// A short number for everything a tile is drawn from.
function stamp(pieces) {
  let a = 0x811c9dc5 | 0, b = 0x9e3779b9 | 0;
  for (const p of pieces) {
    const words = new Uint32Array(p.buffer, 0, p.byteLength >> 2);
    for (let i = 0; i < words.length; i++) {
      a = Math.imul(a ^ words[i], 0x01000193); a ^= a >>> 15;
      b = Math.imul(b ^ words[i], 0x85ebca77 | 0) + i | 0; b ^= b >>> 13;
    }
    const rest = new Uint8Array(p.buffer, words.length * 4);
    for (let i = 0; i < rest.length; i++) a = Math.imul(a ^ rest[i], 0x01000193);
  }
  return a + ',' + b;
}

export function createMapPicture(ground, woods, image = (data, w, h) => new ImageData(data, w, h)) {
  const paper = ground.getContext('2d'), leaf = woods.getContext('2d'), drawn = new Map();
  const put = (context, {data, width, height}, x, y) => context.putImageData(image(data, width, height), x, y);

  // Everything one area is drawn from, cut out with room around it.
  function gather(s, area) {
    const {n} = s, {w, h} = dims(n), win = grow(area, RUBBLE, n), cut = (a, per) => a && cutOut(a, n, win, per);
    const depth = cut(s.depth), count = depth.length, ocean = new Uint8Array(count), level = s.parchment ? WET : .2;
    for (let i = 0; i < count; i++) ocean[i] = (s.parchment ? depth[i] > level : depth[i] >= level) ? 1 : 0;
    const p = {n: gridOf(n, win), area: within(area, win), heights: cut(s.heights), weights: cut(s.materials, K), paintAlpha: cut(s.paintAlpha), ocean};
    if (s.parchment) {
      p.canopy = s.forests ? cut(s.woodland.coverage) : null;
      p.stamped = [p.heights, p.weights, p.paintAlpha, ocean, ...(p.canopy ? [p.canopy] : [])];
      return p;
    }
    p.groundLight = cut(s.groundLight);
    p.character = cut(s.character); p.beds = cut(s.beds);
    p.colours = new Uint8ClampedArray(count * 4);
    const near = grow(area, 1, n), width = win.x1 - win.x0;
    for (let y = near.y0; y < near.y1; y++) for (let x = near.x0; x < near.x1; x++) plainColour(s, y * w + x, x, y, w, h, p.colours, ((y - win.y0) * width + x - win.x0) * 4);
    p.stamped = [p.heights, p.weights, p.paintAlpha, ocean, p.character, p.beds, p.colours];
    if (p.groundLight) p.stamped.push(p.groundLight);
    return p;
  }
  function paint(s, area, p = gather(s, area)) {
    const {n, sea, water, shade, contours, parchment, surface, view} = s, scale = s.scale, common = {n: p.n, area: p.area, heights: p.heights, sea, water, shade};
    put(paper, parchment
      ? renderParchment({...common, ocean: p.ocean, river: s.none(p.heights.length), canopy: p.canopy, weights: surface ? p.weights : null, paintAlpha: p.paintAlpha, contours})
      : renderEarthen({...common, groundLight:p.groundLight, scale, view, rawRiverWater: p.beds, paintAlpha: p.paintAlpha, weights: p.weights, character: p.character, baseColors: p.colours, surfaceVisible: surface, oceanOpaque: p.ocean}),
      area.x0 * scale, area.y0 * scale);
    put(leaf, renderWoodland({...s.woodland, n}, area), area.x0 * 4, area.y0 * 4);
  }
  // Deep water hides the ground: no need to draw every grain of it.
  function deep(s, area) {
    if (!s.oceanShown) return false;
    const {w} = dims(s.n), {x0, y0, x1, y1} = grow(area, 1, s.n);
    for (let y = y0; y < y1; y++) for (let i = y * w + x0, end = y * w + x1; i < end; i++) if (!(s.depth[i] > 2)) return false;
    return true;
  }
  function tile(s, area) {
    const key = area.x0 + ',' + area.y0;
    if (deep(s, area)) {
      if (drawn.get(key) === 'deep') return false;
      drawn.set(key, 'deep');
      const k = s.scale, w = area.x1 - area.x0, h = area.y1 - area.y0;
      paper.fillStyle = `rgb(${SEABED})`; paper.fillRect(area.x0 * k, area.y0 * k, w * k, h * k);
      leaf.clearRect(area.x0 * 4, area.y0 * 4, w * 4, h * 4);
      return true;
    }
    const p = gather(s, area), win = grow(area, 3, s.n), cut = a => cutOut(a, s.n, win), {coverage, allowed, light} = s.woodland;
    const mark = [s.view, s.sea, s.water, s.shade, s.contours, s.surface, s.forests, s.oceanShown, stamp([...p.stamped, cut(coverage), cut(allowed), cut(light)])].join();
    if (drawn.get(key) === mark) return false;
    drawn.set(key, mark);
    paint(s, area, p);
    return true;
  }
  let empties = new Float32Array(0);
  const none = length => { if (empties.length !== length) empties = new Float32Array(length).fill(-1); return empties; };

  return {
    // Brings a box of cells up to date and returns the box that was drawn, or
    // null when nothing needed it.
    draw(scene, box = whole(scene.n)) {
      const {n, view} = scene, {w, h} = dims(n), parchment = view === 'parchment', scale = view === 'terrain' || parchment ? 4 : 1;
      const s = {...scene, parchment, scale, none};
      if (ground.width !== w * scale || ground.height !== h * scale || woods.width !== w * 4 || woods.height !== h * 4) {
        ground.width = w * scale; ground.height = h * scale; woods.width = w * 4; woods.height = h * 4;
        drawn.clear(); box = whole(n);
      }
      let rubble = false;
      const far = grow(box, RUBBLE, n);
      for (let y = far.y0; y < far.y1 && !rubble; y++) for (let x = far.x0; x < far.x1; x++) if (s.materials[(y * w + x) * K + SCREE]) { rubble = true; break; }
      let area = grow(box, rubble ? RUBBLE : DAMP, n);
      if (area.x1 - area.x0 <= STROKE && area.y1 - area.y0 <= STROKE) {
        for (let y = Math.floor(area.y0 / TILE) * TILE; y < area.y1; y += TILE) for (let x = Math.floor(area.x0 / TILE) * TILE; x < area.x1; x += TILE) drawn.delete(x + ',' + y);
        paint(s, area);
        return area;
      }
      area = {x0: Math.floor(area.x0 / TILE) * TILE, y0: Math.floor(area.y0 / TILE) * TILE, x1: Math.min(w, Math.ceil(area.x1 / TILE) * TILE), y1: Math.min(h, Math.ceil(area.y1 / TILE) * TILE)};
      let done = null;
      for (const t of tiles(area, TILE)) if (tile(s, t)) done = join(done, t);
      return done;
    },
    // Draw every tile afresh next time.
    forget() { drawn.clear(); }
  };
}
