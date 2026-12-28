// One water field for the whole world: sea, lakes, poured water and the water
// a River stroke releases all live here and move together.
//
// Shallow water on a height field with "virtual pipes" (O'Brien & Hornus 1995;
// Mei, Decaudin & Hu 2007): every cell keeps an outflow to each of its eight
// neighbors, and that flow persists from one step to the next. That memory is
// momentum: water surges through a breach, runs over a lip and sloshes before it
// settles, instead of seeping. Diagonal pipes let water through channels whose
// cells only touch at the corners.
//
// The map edge is the boundary: edge cells below sea level are held at sea
// level, so the sea flows in through any opening; edge cells above it are dry,
// so rivers run off the map there. The field reads bed heights and never
// writes them. Nothing here is saved: a reopened world refills from its sources.

import {dims} from 'lw/grid.mjs';

export const SPILL_MARGIN = .25;
// Pipe conductance per step for straight and diagonal neighbors, and how much
// of last step's flow carries over. 4 × STRAIGHT + 4 × DIAGONAL stays well under
// 1, and the outflow limiter below keeps the step stable whatever the head.
export const STRAIGHT = .11, DIAGONAL = .055, CARRY = .985;
// A cell this shallow counts as dry for rendering and wetness tests. Thin
// sheets above it still show, as a faint sheen, so a flood is always visible.
export const WET = .005;

const STRAIGHT_STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIAGONAL_STEPS = [[1, 1], [-1, 1], [1, -1], [-1, -1]];
const STEPS = [...STRAIGHT_STEPS, ...DIAGONAL_STEPS];
// Opposite direction of each step: (1,1) pairs with (-1,-1), (-1,1) with (1,-1).
const OPPOSITE = [1, 0, 3, 2, 7, 6, 5, 4];

// Cells the sea reaches from the map edge through ground below sea + margin,
// through edges and (optionally) corners. Used to place the sea at once when a
// world opens, and for static images of worlds that are not open.
export function seaConnected(bed, size, sea, {margin = SPILL_MARGIN, diagonal = true} = {}) {
  const {w, h} = dims(size), count = w * h, open = new Uint8Array(count), queue = new Int32Array(count), limit = sea + margin;
  let tail = 0;
  const visit = i => { if (!open[i] && bed[i] < limit) { open[i] = 1; queue[tail++] = i; } };
  for (let x = 0; x < w; x++) { visit(x); visit(count - w + x); }
  for (let y = 1; y < h - 1; y++) { visit(y * w); visit(y * w + w - 1); }
  for (let head = 0; head < tail; head++) {
    const i = queue[head], x = i % w, left = x > 0, right = x < w - 1, up = i >= w, down = i < count - w;
    if (left) visit(i - 1);
    if (right) visit(i + 1);
    if (up) { visit(i - w); if (diagonal && left) visit(i - w - 1); if (diagonal && right) visit(i - w + 1); }
    if (down) { visit(i + w); if (diagonal && left) visit(i + w - 1); if (diagonal && right) visit(i + w + 1); }
  }
  return open;
}

// How deep water has to be to soak up waves, how much of one it takes away per
// step where it is deepest, and how small a wave has to be to count as gone.
const DEEP = 4, SOAK = .2, STILL = .002;
// How far above its level the sea can stand, in blocks.
const SWELL = 1;
// Steps after which to look again for closed-off sea, when water keeps moving.
const RECHECK = 300;

// With `calmSea` deep water that belongs to the sea soaks waves up, as if the
// far shore lay just beyond it. Otherwise one stroke would keep a whole ocean
// moving. Shallows, rivers and lakes move the same either way.
export function createWaterField(size, {sea = 62, calmSea = false} = {}) {
  const {w, h} = dims(size);
  if (w < 3 || h < 3) throw new RangeError('Invalid grid size');
  const count = w * h, n = size;
  const depth = new Float32Array(count);
  const flux = new Float32Array(count * 8);
  const speed = new Float32Array(count);
  // water passing through each cell last step (in + out) / 2: discharge
  const flow = new Float32Array(count);
  // Material suspended in the water (same units as bed height), carried with
  // the flow: each cell sends the same share of its sediment as of its water.
  const sediment = new Float32Array(count), conc = new Float32Array(count);
  let carrying = false;
  const offset = STEPS.map(([dx, dy]) => dy * w + dx), DX = STEPS.map(([dx]) => dx), DY = STEPS.map(([, dy]) => dy);
  const conductance = STEPS.map((_, k) => k < 4 ? STRAIGHT : DIAGONAL);
  const edge = new Uint8Array(count);
  for (let i = 0; i < count; i++) {
    const x = i % w, y = (i - x) / w;
    edge[i] = x === 0 || y === 0 || x === w - 1 || y === h - 1 ? 1 : 0;
  }
  // No flow out of a cell. Written out: it runs for every cell of the sea.
  const stop = i => { const f = i * 8; flux[f] = flux[f + 1] = flux[f + 2] = flux[f + 3] = flux[f + 4] = flux[f + 5] = flux[f + 6] = flux[f + 7] = 0; };
  let level = sea, seaOn = true, awake = true, calm = 0;
  // Which cells are the sea, for calmSea. Follows the shore as it moves.
  let ocean = calmSea ? new Uint8Array(count) : null;
  // Land may have closed off a part of the sea; found out once water is added
  // or everything has come to rest, as it takes a walk over the whole map.
  let stale = false, added = false, waited = 0;
  const findOcean = bed => { ocean = seaConnected(bed, size, level, {margin: 0}); stale = added = false; waited = 0; };
  const soak = bed => { const drop = level - bed; return drop > DEEP ? SOAK * Math.min(1, (drop - DEEP) / 8) : 0; };
  // Only the region that is moving is stepped. It grows to cover wherever water
  // moved last step (plus a margin) and wherever something woke it.
  let x0 = 0, y0 = 0, x1 = w - 1, y1 = h - 1;
  const MOVING = 1e-4, PAD = 2;
  const wakeBox = (ax, ay, bx, by) => {
    if (!awake) { x0 = ax; y0 = ay; x1 = bx; y1 = by; }
    else { x0 = Math.min(x0, ax); y0 = Math.min(y0, ay); x1 = Math.max(x1, bx); y1 = Math.max(y1, by); }
    x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(w - 1, x1); y1 = Math.min(h - 1, y1);
    awake = true; calm = 0;
  };
  const wakeAll = () => wakeBox(0, 0, w - 1, h - 1);

  // Edge cells are the sea: held at sea level below it, dry above it.
  function holdEdges(bed) {
    for (let i = 0; i < count; i += i >= w && i < count - w && i % w === 0 ? w - 1 : 1) {
      depth[i] = seaOn ? Math.max(0, level - bed[i]) : 0;
      stop(i);
    }
  }

  function step(bed) {
    if (!awake) return 0;
    if (stale && (added || ++waited > RECHECK)) findOcean(bed);
    const bx0 = Math.max(1, x0), by0 = Math.max(1, y0), bx1 = Math.min(w - 2, x1), by1 = Math.min(h - 2, y1);
    // 1. Update each cell's outflow from the head across each pipe, keeping
    //    most of last step's flow (momentum). Never send more than the cell holds.
    for (let y = by0; y <= by1; y++) for (let x = bx0, i = y * w + bx0; x <= bx1; x++, i++) {
      const base = i * 8;
      let d = depth[i];
      // Ground that rises pushes the sea aside instead of lifting it.
      if (ocean && ocean[i] && seaOn) {
        const drop = level - bed[i], most = drop > 0 ? drop + SWELL : 0;
        if (drop <= 0) { ocean[i] = 0; stale = true; }
        if (d > most) d = depth[i] = most;
      }
      if (d <= 1e-5) {
        for (let k = 0; k < 8; k++) flux[base + k] = 0;
        conc[i] = 0;
        continue;
      }
      const surface = bed[i] + d, carry = ocean && ocean[i] && seaOn ? CARRY * (1 - soak(bed[i])) : CARRY;
      let total = 0;
      for (let k = 0; k < 8; k++) {
        const j = i + offset[k];
        let f = flux[base + k] * carry + conductance[k] * (surface - bed[j] - depth[j]);
        if (f < 0) f = 0;
        flux[base + k] = f;
        total += f;
      }
      if (total > d) {
        const scale = d / total;
        for (let k = 0; k < 8; k++) flux[base + k] *= scale;
      }
      if (carrying) conc[i] = sediment[i] / d;
    }
    // 2. Move the water: each cell loses its outflow and gains its neighbors'
    //    flow toward it. Flow into edge cells leaves the map; edge cells below
    //    sea level feed their neighbors from the sea.
    //    A one-cell ring around the region takes in what flows out to it, so
    //    water leaving the region is never lost; ring cells send nothing.
    let change = 0, mx0 = w, my0 = h, mx1 = -1, my1 = -1;
    const ry0 = Math.max(1, by0 - 1), ry1 = Math.min(h - 2, by1 + 1), rx0 = Math.max(1, bx0 - 1), rx1 = Math.min(w - 2, bx1 + 1);
    for (let y = ry0; y <= ry1; y++) for (let x = rx0, i = y * w + rx0; x <= rx1; x++, i++) {
      const base = i * 8, d = depth[i], inside = x >= bx0 && x <= bx1 && y >= by0 && y <= by1;
      if (!inside) for (let k = 0; k < 8; k++) flux[base + k] = 0;
      let out = 0, inflow = 0, carried = 0;
      for (let k = 0; k < 8; k++) {
        out += flux[base + k];
        const j = i + offset[k];
        if (!edge[j]) {
          // only neighbors stepped this time: one outside the region had its
          // outflow neither updated nor taken from it
          const jx = x + DX[k], jy = y + DY[k];
          if (jx < bx0 || jx > bx1 || jy < by0 || jy > by1) continue;
          const f = flux[j * 8 + OPPOSITE[k]]; inflow += f; if (carrying) carried += f * conc[j];
        }
        else if (seaOn && bed[j] < level) {
          const head = level - bed[i] - d;
          if (head > 0) inflow += Math.min(conductance[k] * head, level - bed[j]);
        }
      }
      if (!out && !inflow && !d) continue;
      let next = Math.max(0, d + inflow - out);
      if (ocean && seaOn) {
        const drop = level - bed[i];
        if (ocean[i]) {
          const share = soak(bed[i]);
          if (drop <= 0) { ocean[i] = 0; stale = true; }
          else if (share) {
            next += (drop - next) * share;
            if (Math.abs(next - drop) < STILL && out < STILL) { next = drop; out = 0; for (let k = 0; k < 8; k++) flux[base + k] = 0; }
          }
        } else if (drop > 0 && Math.abs(next - drop) < .1) for (let k = 0; k < 8; k++) if (ocean[i + offset[k]]) { ocean[i] = 1; break; }
      }
      const moved = Math.abs(next - d);
      flow[i] = (out + inflow) * .5;
      speed[i] = flow[i] / Math.max(.25, next);
      depth[i] = next;
      if (carrying) sediment[i] = Math.max(0, sediment[i] - out * conc[i] + carried);
      if (moved > change) change = moved;
      if (moved > MOVING || out > MOVING) {
        if (x < mx0) mx0 = x; if (x > mx1) mx1 = x;
        if (y < my0) my0 = y; if (y > my1) my1 = y;
      }
    }
    if (mx1 < 0) { calm++; }
    else { calm = 0; x0 = Math.max(0, mx0 - PAD); y0 = Math.max(0, my0 - PAD); x1 = Math.min(w - 1, mx1 + PAD); y1 = Math.min(h - 1, my1 + PAD); }
    if (calm >= 3) {
      awake = false;
      for (let y = by0; y <= by1; y++) for (let x = bx0, i = y * w + bx0; x <= bx1; x++, i++) speed[i] = flow[i] = 0;
      if (ocean && stale) findOcean(bed);
    }
    return change;
  }

  // Place the sea at once in every cell it reaches (no animation).
  function fillSea(bed) {
    if (!seaOn) return;
    const open = seaConnected(bed, size, level);
    if (!ocean) {
      for (let i = 0; i < count; i++) if (open[i]) depth[i] = Math.max(depth[i], level - bed[i]);
      holdEdges(bed);
      wakeAll();
      return;
    }
    ocean = open; stale = added = false;
    for (let i = 0; i < count; i++) if (open[i]) { depth[i] = Math.max(0, level - bed[i]); stop(i); }
    holdEdges(bed);
    rest(open);
  }
  // The sea lies still, so only other water has to move.
  function rest(open) {
    let ax = w, ay = h, bx = -1, by = -1;
    for (let i = 0; i < count; i++) if (depth[i] > 0 && !open[i]) { const x = i % w, y = (i - x) / w; ax = Math.min(ax, x); bx = Math.max(bx, x); ay = Math.min(ay, y); by = y; }
    awake = false;
    if (bx >= 0) wakeBox(ax - PAD, ay - PAD, bx + PAD, by + PAD);
  }

  // The same where water is moving, for people who prefer to see no waves: the
  // sea there lies still at once and reaches whatever ground has opened to it.
  // Returns the box of cells it newly reached, or null: that can be far beyond
  // where water was moving.
  function settleSea(bed) {
    if (!ocean || !seaOn || !awake) { fillSea(bed); return {x0: 0, y0: 0, x1: w, y1: h}; }
    let ax = w, ay = h, bx = 0, by = 0;
    const fresh = [], reach = i => { if (!ocean[i] && !edge[i] && level > bed[i]) { ocean[i] = 1; fresh.push(i); } };
    const still = i => { depth[i] = level - bed[i]; stop(i); };
    for (let y = Math.max(1, y0); y <= Math.min(h - 2, y1); y++) for (let x = Math.max(1, x0), i = y * w + x; x <= Math.min(w - 2, x1); x++, i++) {
      if (!ocean[i]) continue;
      if (level > bed[i]) { still(i); for (let k = 0; k < 8; k++) reach(i + offset[k]); }
      else { ocean[i] = 0; stale = true; depth[i] = 0; stop(i); }
    }
    for (let i; (i = fresh.pop()) !== undefined;) {
      const x = i % w, y = (i - x) / w;
      ax = Math.min(ax, x); ay = Math.min(ay, y); bx = Math.max(bx, x + 1); by = Math.max(by, y + 1);
      still(i); for (let k = 0; k < 8; k++) reach(i + offset[k]);
    }
    return bx ? {x0: ax, y0: ay, x1: bx, y1: by} : null;
  }

  function add(i, volume) {
    if (!(volume > 0) || edge[i]) return;
    depth[i] += volume; if (ocean?.[i]) added = true;
    const x = i % w, y = (i - x) / w;
    wakeBox(x - PAD, y - PAD, x + PAD, y + PAD);
  }

  function clear() { depth.fill(0); flux.fill(0); speed.fill(0); flow.fill(0); sediment.fill(0); carrying = false; wakeAll(); }
  // Start afresh with nothing but the sea.
  function restart(bed, sea) { clear(); level = sea; fillSea(bed); }

  // Keep only the sea (everything connected to the edge below sea level).
  function clearInland(bed) {
    const open = seaOn ? seaConnected(bed, size, level, {margin: 0}) : new Uint8Array(count);
    for (let i = 0; i < count; i++) if (!open[i]) { depth[i] = 0; stop(i); }
    wakeAll();
  }

  // Move the sea to a new level at once (the Sea level slider): water the sea
  // held at the old level takes the new one, then the sea fills what it now reaches.
  function relevel(bed, next) {
    if (next === level) return;
    if (ocean && stale) findOcean(bed);
    const held = !seaOn ? null : ocean ? ocean.slice() : seaConnected(bed, size, level, {margin: 0});
    level = next;
    if (held) for (let i = 0; i < count; i++) if (held[i]) { depth[i] = Math.max(0, level - bed[i]); stop(i); }
    fillSea(bed);
  }

  function volume() { let v = 0; for (let i = 0; i < count; i++) if (!edge[i]) v += depth[i]; return v; }

  return {
    n, w, h, depth, speed, flow, sediment, step,
    // Mark that sediment is in suspension (the step then carries it), or that
    // all of it has settled.
    set carrying(value) { carrying = !!value; },
    get carrying() { return carrying; },
    // The region being stepped (inclusive cell bounds), for erosion to work in.
    region() { return {x0, y0, x1, y1}; }, fillSea, settleSea, relevel, add, clear, restart, clearInland, volume,
    // Wake the whole field, or only a region (cells x0..x1, y0..y1) where the
    // bed changed; a margin around it is added.
    wake(ax, ay, bx, by) { if (ax === undefined) wakeAll(); else wakeBox(Math.floor(ax) - PAD, Math.floor(ay) - PAD, Math.ceil(bx) + PAD, Math.ceil(by) + PAD); },
    // Remove water (drying a spot), waking the region around it.
    remove(i, amount = Infinity) { const x = i % w, y = (i - x) / w; depth[i] = Math.max(0, depth[i] - amount); stop(i); wakeBox(x - PAD, y - PAD, x + PAD, y + PAD); },
    get awake() { return awake; },
    // Whether a cell belongs to the sea, as last seen.
    isSea(i) { return !!ocean?.[i]; },
    get sea() { return level; },
    set sea(value) { if (value !== level) { level = value; wakeAll(); } },
    get seaOn() { return seaOn; },
    set seaOn(value) { seaOn = !!value; wakeAll(); }
  };
}

// Water layer for drawing: color by depth, foam where it runs fast, alpha
// rising on a square-root curve to full at 0.1 blocks deep. `surface` (optional)
// receives the visible water surface for 3D, never below `base` (the ground or
// authored creek surface). With `inland: false` only water on ground below
// sea level shows (the River and lake water layer is hidden). Returns true when
// any water is visible.
// With `w` and `box` only that box of cells is written.
// `wet` (optional, 0..1 per cell): ground that has just risen out of the water,
// drawn as a dark sheen that fades as it dries.
export function writeWater(bed, field, base, rgba, surface, {inland = true, sea = -Infinity, wet = null, w = bed.length, box = {x0: 0, y0: 0, x1: w, y1: bed.length / w}} = {}) {
  const {depth, speed, sediment} = field;
  let any = false;
  for (let y = box.y0; y < box.y1; y++) for (let i = y * w + box.x0, end = y * w + box.x1; i < end; i++) {
    const d = depth[i], o = i * 4;
    const level = bed[i] + d;
    const visible = d > WET && level >= base[i] && (inland || bed[i] < sea);
    if (surface) surface[i] = visible ? Math.max(base[i], level) : base[i];
    if (!rgba) { any ||= visible; continue; }
    if (!visible) {
      const damp = wet ? wet[i] : 0;
      if (damp > 0) { any = true; rgba[o] = 22; rgba[o + 1] = 30; rgba[o + 2] = 26; rgba[o + 3] = damp * 120; }
      else rgba[o + 3] = 0;
      continue;
    }
    any = true;
    const tint = Math.min(1, d / 65), foam = Math.min(1, Math.max(0, speed[i] - .35) * 1.4) * Math.min(1, d * 2);
    // water carrying sediment turns the colour of the ground it carved
    const mud = sediment ? Math.min(.5, sediment[i] / d * 3) : 0;
    rgba[o] = (46 - tint * 17) * (1 - mud) + 122 * mud + foam * 150;
    rgba[o + 1] = (83 - tint * 31) * (1 - mud) + 98 * mud + foam * 140;
    rgba[o + 2] = (88 - tint * 28) * (1 - mud) + 66 * mud + foam * 125;
    rgba[o + 3] = Math.min(1, Math.sqrt((d - WET) / .1)) * 255;
  }
  return any;
}
