import {dims} from './grid.mjs?v=2.19.1';
import {verticalScale} from './terrain3d.mjs?v=2.19.1';
// Ground lighting (visual pass, Feature 2): a sun with soft cast shadows, a sky
// dimmed by ambient occlusion, and a little bounce, from the bed heights only.
// Nothing here is saved; it is derived like the ground raster it lights.
//
// bakeLight() works at grid resolution, one value per block, and keeps a cache
// so a stroke re-bakes only the changed box plus the ground its shadows reach.
// The same numbers are meant for the GPU path (GROUND_LIGHT_GLSL), so the
// constants live in one exported object that art direction can tune.
export const GROUND_LIGHT = {
  // The sun comes from the north-west, as it always has (earthen.mjs SUN).
  sun: [-.78, -.63],
  elevation: 30,      // degrees above the horizon: lower casts longer shadows (30: about 28% of Breath of the Mild's land in shadow)
  // Fitted (December 10, 2026) so open, unshadowed slopes on Breath of the
  // Mild keep the brightness of the old slope term: median within 2% (mean
  // error 4%), flat ground 3% brighter. The plan's sky term (.4 + .6 N.y) darkened every slope
  // by about 12%, so the sky does not dim with tilt (skyTilt 0) until Feature 5
  // brings a tone curve to absorb it.
  sunStrength: .66,
  skyStrength: .70,
  skyTilt: 0,         // how much a tilted face loses of the sky (the plan's .4 + .6 N.y is .6)
  bounce: .04,        // warm light bounced into shadow
  softness: 6,        // larger = harder shadow edges
  shadowSteps: 24,
  shadowLength: 40,   // blocks at 256 (twice that at 512): the longest shadow followed
  aoRadii: [2.5, 7],  // blocks
  aoStrength: .45,
  floor: .32,         // the darkest a lit cell may go
  ceiling: 1.4
};

const clamp = (v, lo = 0, hi = 1) => v < lo ? lo : v > hi ? hi : v;
const AO_DIRS = Array.from({length: 4}, (_, k) => [Math.cos(k * Math.PI / 4), Math.sin(k * Math.PI / 4)]);

function sampler(heights, gw, gh) {
  // bilinear height in blocks, clamped at the map edge
  return (x, y) => {
    x = x < 0 ? 0 : x > gw - 1 ? gw - 1 : x; y = y < 0 ? 0 : y > gh - 1 ? gh - 1 : y;
    const ix = x | 0, iy = y | 0, u = x - ix, v = y - iy, a = iy * gw + ix, b = ix + 1 < gw ? a + 1 : a, c = iy + 1 < gh ? a + gw : a, d = c + (b - a);
    return (heights[a] * (1 - u) + heights[b] * u) * (1 - v) + (heights[c] * (1 - u) + heights[d] * u) * v;
  };
}

// The longest shadow a bake follows, in blocks (the farthest ray step).
export const shadowReach = (n, L = GROUND_LIGHT) => {const {w, h} = dims(n); return Math.ceil(L.shadowLength * Math.max(w, h) / 256);};
// Ray steps grow so 24 of them span the shadow length: fine near the cell,
// coarse far out, as Deep Time's t = t*1.16 + .8.
const firstStep = reach => reach * .16 / (1.16 ** 24 - 1);

function bakeCell(x, y, i, heights, at, gw, gh, vs, L, sunX, sunY, tanE, reach, out) {
  const h = heights[i];
  // Shadow: march toward the sun and keep the softest clearance, as Deep Time's bakeA.
  const first = Math.max(.35, firstStep(reach));
  let sh = 1, t = first;
  for (let s = 0; s < L.shadowSteps; s++) {
    const px = x + sunX * t, py = y + sunY * t;
    if (px < 0 || py < 0 || px > gw - 1 || py > gh - 1) break;
    const clearance = (h - at(px, py)) * vs + tanE * t + .05;
    sh = Math.min(sh, clearance * L.softness / t);
    if (sh <= 0) {sh = 0; break;}
    t = t * 1.16 + first;
    if (t > reach) break;
  }
  // Ambient occlusion: how far the ground rises above this cell around it.
  // Measured across opposite pairs, so an even slope is open and only hollows,
  // channels and the feet of walls are occluded.
  let occlusion = 0;
  for (const r of L.aoRadii) for (let k = 0; k < 4; k++) {
    const [dx, dy] = AO_DIRS[k], rise = ((at(x + dx * r, y + dy * r) + at(x - dx * r, y - dy * r)) / 2 - h) * vs;
    if (rise > 0) occlusion += rise / r;
  }
  occlusion /= 4 * L.aoRadii.length;
  out.shadow[i] = clamp(sh) * 255;
  out.ao[i] = 255 / (1 + occlusion * L.aoStrength * 4);
}

// Light at one cell from its 4-neighbour slope, shadow and AO (0..1 each).
export function shadeCell(l, r, u, d, shadow, ao, vs, L = GROUND_LIGHT) {
  const e = L.elevation * Math.PI / 180, ce = Math.cos(e), se = Math.sin(e);
  const gx = (r - l) / 2 * vs, gy = (d - u) / 2 * vs, len = Math.hypot(gx, gy, 1);
  const nx = -gx / len, ny = -gy / len, nz = 1 / len;
  const lx = L.sun[0] * ce, ly = L.sun[1] * ce, ll = Math.hypot(L.sun[0], L.sun[1]) || 1;
  const ndl = Math.max(0, (nx * lx + ny * ly) / ll + nz * se);
  const sun = L.sunStrength * ndl * shadow, sky = L.skyStrength * (1 - L.skyTilt + L.skyTilt * nz) * ao, bounce = L.bounce * (1 - shadow) * ao;
  return clamp(sun + sky + bounce, L.floor, L.ceiling);
}

// Fill `light` (Float32Array, one per cell) for the whole grid or update it in
// place. `cache` carries the previous heights and the baked shadow and AO; a
// cache made for another grid size is rebuilt.
//
// With `defer`, used while a stroke or its edit window is open, only the slope
// term is refreshed for the cells that changed and their neighbours; shadow and
// AO keep their last values and the changed box is remembered. The next call
// without `defer` bakes everything that was put off. This keeps the light field,
// and so the ground repaint, as local as the stroke itself.
export function bakeLight(heights, n, cache = {}, L = GROUND_LIGHT, {defer = false} = {}) {
  const {w: gw, h: gh} = dims(n), length = gw * gh, vs = verticalScale(n);
  const fresh = cache.gw !== gw || cache.gh !== gh || cache.L !== L;
  if (fresh) Object.assign(cache, {gw, gh, L, pending: null, heights: Float32Array.from(heights), shadow: new Uint8ClampedArray(length), ao: new Uint8ClampedArray(length), light: new Float32Array(length)});
  let x0 = 0, y0 = 0, x1 = gw - 1, y1 = gh - 1;
  const relight = (bx0, by0, bx1, by1) => {
    for (let y = by0; y <= by1; y++) for (let x = bx0, i = y * gw + x; x <= bx1; x++, i++) {
      const l = heights[x ? i - 1 : i], r = heights[x < gw - 1 ? i + 1 : i], u = heights[y ? i - gw : i], d = heights[y < gh - 1 ? i + gw : i];
      cache.light[i] = shadeCell(l, r, u, d, cache.shadow[i] / 255, cache.ao[i] / 255, vs, L);
    }
  };
  if (!fresh) {
    x0 = gw; y0 = gh; x1 = -1; y1 = -1;
    const prev = cache.heights;
    for (let i = 0; i < length; i++) if (heights[i] !== prev[i]) {prev[i] = heights[i]; const x = i % gw, y = (i - x) / gw; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;}
    const p = cache.pending;
    if (defer) {
      if (x1 < 0) return {light: cache.light, box: null};
      cache.pending = p ? {x0: Math.min(p.x0, x0), y0: Math.min(p.y0, y0), x1: Math.max(p.x1, x1), y1: Math.max(p.y1, y1)} : {x0, y0, x1, y1};
      const box = {x0: Math.max(0, x0 - 1), y0: Math.max(0, y0 - 1), x1: Math.min(gw - 1, x1 + 1), y1: Math.min(gh - 1, y1 + 1)};
      relight(box.x0, box.y0, box.x1, box.y1);
      return {light: cache.light, box, deferred: true};
    }
    if (p) {x0 = Math.min(x0, p.x0); y0 = Math.min(y0, p.y0); x1 = Math.max(x1, p.x1); y1 = Math.max(y1, p.y1); cache.pending = null;}
    if (x1 < 0) return {light: cache.light, box: null};
    // A change reaches cells down-sun of it (their rays cross it), AO's widest
    // radius all round, and the slope of its neighbours.
    const reach = shadowReach(n, L), m = Math.ceil(Math.max(...L.aoRadii)) + 2;
    const sx = -L.sun[0] / Math.hypot(...L.sun), sy = -L.sun[1] / Math.hypot(...L.sun);
    x0 = Math.max(0, Math.floor(x0 - m + Math.min(0, sx * reach))); x1 = Math.min(gw - 1, Math.ceil(x1 + m + Math.max(0, sx * reach)));
    y0 = Math.max(0, Math.floor(y0 - m + Math.min(0, sy * reach))); y1 = Math.min(gh - 1, Math.ceil(y1 + m + Math.max(0, sy * reach)));
  }
  const at = sampler(heights, gw, gh), e = L.elevation * Math.PI / 180, tanE = Math.tan(e), norm = Math.hypot(...L.sun) || 1;
  const sunX = L.sun[0] / norm, sunY = L.sun[1] / norm, reach = shadowReach(n, L);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) bakeCell(x, y, y * gw + x, heights, at, gw, gh, vs, L, sunX, sunY, tanE, reach, cache);
  relight(x0, y0, x1, y1);
  return {light: cache.light, box: {x0, y0, x1, y1}};
}
