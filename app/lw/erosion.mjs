import {dims} from 'lw/grid.mjs';
// Erosion: moving water picks up ground where it can carry more, drops it where
// it slows, and over-steep banks slump to their angle of repose.
//
// Sediment capacity follows stream power: C = K · sin(slope) · discharge (Mei,
// Decaudin & Hu 2007 use speed; discharge keeps thin fast films, which are
// most of a creek, carrying what they should). Below capacity the water
// dissolves the bed, above it the water deposits. Following Štava et al. (2008), slow water dissolves
// gently and fast water cuts hard, so the same stroke makes gorges on steep
// ground and smooth beds on gentle ground. Thermal slumping (Musgrave, Kolb &
// Mace 1989) moves material downhill wherever a slope exceeds the material's
// talus angle.
//
// Everything here edits the authoritative bed. The app only runs it while the
// user is editing and for a few seconds after (the edit window), inside that
// edit's undo step, so flowing creeks never keep reshaping a map by themselves.
import {verticalScale} from 'lw/terrain3d.mjs';
import {WET} from 'lw/water-field.mjs';

// World Settings → Erosion. `power` scales capacity and rates; `slump` is the
// share of a bank's excess steepness removed per pass (0 = banks never slump).
export const EROSION_LEVELS = {
  off: {power: 0, slump: 0},
  gentle: {power: .5, slump: 0},
  lively: {power: 1, slump: .25},
  wild: {power: 2.5, slump: .5}
};
// Gentle is the default: the user found it the most consistent; stronger
// levels are a deliberate choice in World Settings.
export const DEFAULT_EROSION = 'gentle';

const CAPACITY = 400;         // K in C = K · sin(slope) · discharge (water per step)
const DEEP = 1;               // below this depth capacity follows discharge, deeper it follows speed
const MIN_SIN = .03;          // even nearly flat running water carries a little (if it runs downhill at all)
const DISSOLVE_SLOW = .03, DISSOLVE_FAST = .25, FAST = .6; // pick-up rate by speed
const DEPOSIT = .08;          // share of the excess dropped per step
const MAX_CUT = .08;          // most a cell can lose per step at power 1
const STEPS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [-1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, -1, Math.SQRT2]];

const smooth = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);

// One erosion pass over the region the water is moving in. Returns the total
// bed change (removed plus deposited).
// In the sea (`sea`), deposits build up to SEA_TOP below sea level at most: deltas.
export const SEA_TOP = .2;
// Ground within SHORE of sea level (beaches, shallows) is never picked up: the
// sea's ripples lapping on it are not running water, and eroding it muddied the
// whole coastline after every edit. Same margin the sea uses for small gaps.
export const SHORE = .25;
// `settling`: the closing moments of an edit window. Nothing is picked up and
// the load drops SETTLE_RATE of itself per step, so muddy water clears over a
// second instead of in one frame.
export const SETTLE_RATE = .12;
export function erodeField(bed, field, size, {power = 1, floor = 0, ceiling = 255, sea = -Infinity, settling = false, region = field.region()} = {}) {
  if (!(power > 0)) return 0;
  const {depth, flow, sediment} = field, {w: gw, h: gh} = dims(size);
  const x0 = Math.max(1, region.x0), y0 = Math.max(1, region.y0), x1 = Math.min(gw - 2, region.x1), y1 = Math.min(gh - 2, region.y1);
  const offsets = STEPS.map(([dx, dy, dist]) => [dy * gw + dx, dist]);
  let changed = 0, carrying = false;
  for (let y = y0; y <= y1; y++) for (let x = x0, i = y * gw + x0; x <= x1; x++, i++) {
    const d = depth[i];
    if (d <= WET) { if (sediment[i] > 0) carrying = true; continue; }
    let drop = 0;
    for (const [o, dist] of offsets) { const g = (bed[i] - bed[i + o]) / dist; if (g > drop) drop = g; }
    // water in a hollow (no downhill neighbor) cannot carry material out of it,
    // so it never digs a pit, under a pour or a creek's source for example
    const s = drop > 0 ? Math.max(MIN_SIN, drop / Math.sqrt(1 + drop * drop)) : 0, q = flow[i], v = q / Math.max(d, WET * 4);
    // shallow water carries by discharge; in deep water what counts is how fast it
    // moves over the bed, so a slow current in the sea barely carries anything
    const capacity = settling ? 0 : CAPACITY * power * s * q * Math.min(1, DEEP / d);
    const held = sediment[i];
    // the sea never picks up its own floor; rivers drop their load into it
    if (held < capacity && bed[i] >= sea + SHORE) {
      const rate = DISSOLVE_SLOW + (DISSOLVE_FAST - DISSOLVE_SLOW) * smooth(v / FAST);
      const take = Math.min(rate * (capacity - held), MAX_CUT * power, Math.max(0, bed[i] - floor));
      if (take > 0) { bed[i] -= take; sediment[i] = held + take; changed += take; }
    } else if (held > capacity) {
      // drop the excess, but never build the bed up through the water surface
      const give = Math.min((settling ? SETTLE_RATE : DEPOSIT) * (held - capacity), Math.max(0, d - WET * 2), Math.max(0, ceiling - bed[i]), bed[i] < sea ? Math.max(0, sea - SEA_TOP - bed[i]) : Infinity);
      if (give > 0) { bed[i] += give; sediment[i] = held - give; changed += give; }
    }
    if (sediment[i] > 0) carrying = true;
  }
  if (carrying) field.carrying = true;
  return changed;
}

// Talus: the steepest stable slope, in height units per cell. Angles are as the
// slope is drawn in 3D, so they mean the same at every map size.
export const TALUS_DEGREES = {sand: 33, soil: 42, rock: 58};
export function talusSlope(size, kind = 'soil') {
  return Math.tan((TALUS_DEGREES[kind] ?? TALUS_DEGREES.soil) * Math.PI / 180) / verticalScale(size);
}

// Banks steeper than their talus slide toward their lowest neighbors until they
// are stable. Mass is conserved. `talusAt(i)` gives each cell's talus slope.
let slumpDelta = new Float32Array(0), slumpW = 0, slumpOffsets = [];
const excess = new Float32Array(8);
export function slump(bed, size, region, {rate = .25, floor = 0, talusAt = () => talusSlope(size)} = {}) {
  const {w: gw, h: gh} = dims(size);
  if (!(rate > 0)) return 0;
  if (slumpDelta.length !== bed.length) slumpDelta = new Float32Array(bed.length);
  if (slumpW !== gw) { slumpW = gw; slumpOffsets = STEPS.map(([dx, dy, dist]) => [dy * gw + dx, dist]); }
  const delta = slumpDelta, offsets = slumpOffsets;
  const x0 = Math.max(1, region.x0), y0 = Math.max(1, region.y0), x1 = Math.min(gw - 2, region.x1), y1 = Math.min(gh - 2, region.y1);
  for (let y = y0 - 1; y <= y1 + 1; y++) if (y >= 0 && y < gh) delta.fill(0, y * gw + Math.max(0, x0 - 1), y * gw + Math.min(gw, x1 + 2));
  let moved = 0;
  for (let y = y0; y <= y1; y++) for (let x = x0, i = y * gw + x0; x <= x1; x++, i++) {
    const limit = talusAt(i);
    let total = 0, most = 0;
    for (let k = 0; k < 8; k++) {
      const [o, dist] = offsets[k], e = bed[i] - bed[i + o] - limit * dist;
      excess[k] = e > 0 ? e : 0;
      total += excess[k];
      if (excess[k] > most) most = excess[k];
    }
    if (!total) continue;
    // move part of the worst excess, shared by how far past talus each side is
    const amount = Math.min(most * .5 * rate, Math.max(0, bed[i] - floor));
    if (amount <= 0) continue;
    delta[i] -= amount;
    for (let k = 0; k < 8; k++) if (excess[k]) delta[i + offsets[k][0]] += amount * excess[k] / total;
    moved += amount;
  }
  if (moved) for (let y = y0 - 1; y <= y1 + 1; y++) for (let x = x0 - 1; x <= x1 + 1; x++) {
    const i = y * gw + x;
    if (delta[i]) bed[i] += delta[i];
  }
  return moved;
}

// When the edit window closes, whatever the water still carries settles where
// it is; in the sea it builds up to just below sea level and the rest washes out.
export function settleSuspended(bed, field, {ceiling = 255, sea = -Infinity} = {}) {
  const {sediment, w} = field;
  let x0 = Infinity, y0 = Infinity, x1 = 0, y1 = 0;
  for (let i = 0; i < bed.length; i++) {
    const s = sediment[i];
    if (s > 0) {
      const x = i % w, y = (i - x) / w;
      if (x < x0) x0 = x; if (x >= x1) x1 = x + 1; if (y < y0) y0 = y; if (y >= y1) y1 = y + 1;
      bed[i] = Math.min(bed[i] < sea ? Math.max(bed[i], sea - SEA_TOP) : ceiling, bed[i] + s); sediment[i] = 0; }
  }
  field.carrying = false;
  return x1 ? {x0, y0, x1, y1} : null;
}
