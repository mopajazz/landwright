// Burg study: pure logic, no DOM. Heights are in map units, sea level 0.
// Layers, in order:
//   base     – authoritative ground. Castles reshape it for good.
//   density  – where you painted burg. The brush decides where; nothing else does.
//   settled  – derived: base eased and terraced under dense burg (redone live).
//   walls    – drawn objects; each bakes a thin ridge into the derived ground.
//   roofs    – derived from density; each adds a small bump so it catches light.
export const W = 240, H = 160;

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const smoothstep = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export function hash(x, y, s = 0) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function valueNoise(x, y, s) {
  const ix = Math.floor(x), iy = Math.floor(y), u = smoothstep(0, 1, x - ix), v = smoothstep(0, 1, y - iy);
  return (hash(ix, iy, s) * (1 - u) + hash(ix + 1, iy, s) * u) * (1 - v) + (hash(ix, iy + 1, s) * (1 - u) + hash(ix + 1, iy + 1, s) * u) * v;
}
export const fbm = (x, y, s = 1) => .55 * valueNoise(x / 46, y / 46, s) + .28 * valueNoise(x / 19, y / 19, s + 1) + .12 * valueNoise(x / 8, y / 8, s + 2) + .05 * valueNoise(x / 3.5, y / 3.5, s + 3);

export function segmentDistance(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
  const t = l ? clamp(((px - ax) * dx + (py - ay) * dy) / l) : 0;
  return { d: Math.hypot(px - ax - t * dx, py - ay - t * dy), t };
}
export function polylineDistance(px, py, pts, closed = false) {
  let best = Infinity;
  const n = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; best = Math.min(best, segmentDistance(px, py, a.x, a.y, b.x, b.y).d); }
  return best;
}
export function pointInPolygon(x, y, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

// A coast on the west, a river from the north-east hills, and a lone hill
// above the river bend that asks for a castle.
export function makeTerrain(seed = 7) {
  const base = new Float32Array(W * H);
  const river = [];
  for (let i = 0; i <= 48; i++) {
    const t = i / 48;
    river.push({ x: 232 - t * 236 + Math.sin(t * 7.5) * 8, y: 18 + t * 104 + Math.sin(t * 4 + 1) * 14 });
  }
  const riverT = new Float32Array(W * H), riverD = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let best = Infinity, bt = 0;
    for (let i = 0; i < river.length - 1; i++) {
      const r = segmentDistance(x, y, river[i].x, river[i].y, river[i + 1].x, river[i + 1].y);
      if (r.d < best) { best = r.d; bt = (i + r.t) / (river.length - 1); }
    }
    riverD[y * W + x] = best; riverT[y * W + x] = bt;
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    const coast = 34 + 16 * Math.sin(y / 23) + 10 * fbm(x, y, seed + 9);
    let h = Math.min(.24, (x - coast) * .0026) + .26 * fbm(x, y, seed) - .07;
    h += .16 * Math.exp(-((x - 148) ** 2 + (y - 34) ** 2) / 150);           // castle hill
    h += .08 * Math.exp(-((x - 196) ** 2 + (y - 128) ** 2) / 600);          // south-east downs
    const t = riverT[i], bed = .15 * (1 - t) - .012 - .06 * smoothstep(.86, 1, t); // the river falls to the sea
    const dd = Math.max(0, riverD[i] - 1.5), wide = .55 + .9 * fbm(x * 1.7, y * 1.7, seed + 4);
    const valley = bed + dd * .009 * wide + dd * dd * .0004;
    h -= .1 * Math.exp(-((x - 4) ** 2 + (y - 116) ** 2) / 260);               // the bay at the mouth
    // soft minimum: the valley side rolls into the land instead of creasing
    const k = .035, m = clamp(.5 + .5 * (valley - h) / k);
    if (h > 0 || riverD[i] < 6) h = valley * (1 - m) + h * m - k * m * (1 - m);
    base[i] = h;
  }
  return { base, river, riverD };
}

export function blur(src, radius) {
  const tmp = new Float32Array(src.length), out = new Float32Array(src.length), k = 2 * radius + 1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let s = 0; for (let d = -radius; d <= radius; d++) s += src[y * W + clamp(x + d, 0, W - 1)]; tmp[y * W + x] = s / k;
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let s = 0; for (let d = -radius; d <= radius; d++) s += tmp[clamp(y + d, 0, H - 1) * W + x]; out[y * W + x] = s / k;
  }
  return out;
}

// Burg brush: blends once per gesture against the starting field, like the
// forest brush, so dabbing over the same spot never piles up.
export function burgStroke(density, cx, cy, r, { strength = .8, erase = false, initial, coverage }) {
  for (let y = Math.max(0, Math.floor(cy - r)); y < Math.min(H, Math.ceil(cy + r)); y++)
    for (let x = Math.max(0, Math.floor(cx - r)); x < Math.min(W, Math.ceil(cx + r)); x++) {
      const i = y * W + x, d = Math.hypot(x - cx, y - cy) / r;
      if (d >= 1) continue;
      const w = 1 - smoothstep(.35, 1, d);
      if (coverage && w <= coverage[i]) continue;
      if (coverage) coverage[i] = w;
      const start = initial ? initial[i] : density[i];
      density[i] = clamp(start + ((erase ? 0 : strength) - start) * w);
    }
}

// Ground settles under burg: eased toward its neighbourhood, then terraced.
// Derived each time, so turning the sliders down gives the old slope back.
export function settleGround(base, density, { settle = .5, terraces = .4, step = .028 } = {}) {
  const smooth = blur(blur(base, 3), 3), out = new Float32Array(base.length);
  for (let i = 0; i < base.length; i++) {
    const d = smoothstep(0, .85, density[i]);
    let h = base[i];
    if (d > 0 && h > .004) {
      h += (smooth[i] - h) * settle * d;
      const k = h / step, f = k - Math.floor(k);
      const shelf = (Math.floor(k) + smoothstep(.42, .58, f)) * step;
      h += (shelf - h) * terraces * d;
    }
    out[i] = h;
  }
  return out;
}

// A stamp reshapes the ground for good: its site is levelled (a castle
// slightly raised on its own platform). Deleting the stamp leaves the earthwork.
export const STAMPS = {
  castle: { radius: 9, core: .55, raise: .012, label: 'Castle' },
  tower: { radius: 3.5, core: .5, raise: .008, label: 'Watchtower' },
  lighthouse: { radius: 3.5, core: .5, raise: .004, label: 'Lighthouse' },
};
export function stampGround(base, stamp) {
  const spec = STAMPS[stamp.type], R = spec.radius;
  const cx = Math.round(stamp.x), cy = Math.round(stamp.y);
  const target = Math.max(base[clamp(cy, 0, H - 1) * W + clamp(cx, 0, W - 1)], .01) + spec.raise;
  for (let y = Math.max(0, Math.floor(stamp.y - R)); y < Math.min(H, Math.ceil(stamp.y + R)); y++)
    for (let x = Math.max(0, Math.floor(stamp.x - R)); x < Math.min(W, Math.ceil(stamp.x + R)); x++) {
      const d = Math.hypot(x - stamp.x, y - stamp.y) / R;
      if (d >= 1) continue;
      const w = 1 - smoothstep(spec.core, 1, d);
      base[y * W + x] += (target - base[y * W + x]) * w;
    }
}

// Shift snaps a wall segment to the nearest 45° from the last point.
export function snapPoint(from, to) {
  const a = Math.atan2(to.y - from.y, to.x - from.x), len = Math.hypot(to.x - from.x, to.y - from.y);
  const s = Math.round(a / (Math.PI / 4)) * Math.PI / 4;
  const proj = len * Math.cos(a - s);
  return { x: from.x + Math.cos(s) * proj, y: from.y + Math.sin(s) * proj };
}

export function wallRidge(walls, height = .014, width = 1.6) {
  const out = new Float32Array(W * H);
  for (const wall of walls) {
    if (wall.points.length < 2) continue;
    const xs = wall.points.map(p => p.x), ys = wall.points.map(p => p.y);
    const x0 = Math.max(0, Math.floor(Math.min(...xs) - width)), x1 = Math.min(W - 1, Math.ceil(Math.max(...xs) + width));
    const y0 = Math.max(0, Math.floor(Math.min(...ys) - width)), y1 = Math.min(H - 1, Math.ceil(Math.max(...ys) + width));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const d = polylineDistance(x, y, wall.points, wall.closed);
      if (d < width) out[y * W + x] = Math.max(out[y * W + x], height * (1 - smoothstep(0, width, d)));
    }
  }
  return out;
}

const sample = (f, x, y) => f[clamp(Math.round(y), 0, H - 1) * W + clamp(Math.round(x), 0, W - 1)];
export function gradient(f, x, y) {
  return { gx: (sample(f, x + 1, y) - sample(f, x - 1, y)) / 2, gy: (sample(f, x, y + 1) - sample(f, x, y - 1)) / 2 };
}

// Roofs sit on fixed jittered sites, so the same painted spot always gives the
// same village. Density decides how many sites are lit; slope turns each ridge
// to run along the contour; flat ground falls back to a slow "street grain".
// `orient` is the hillside before it settled: terraces are flat on each shelf,
// so they can't say which way the slope runs, but the original land can.
export function layoutRoofs({ density, ground, orient = ground, riverD, walls = [], stamps = [], size = 1.4, pack = true }) {
  const taken = new Map(), key = (x, y) => Math.floor(x / size) + ',' + Math.floor(y / size);
  const crowded = (x, y) => {
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++)
      for (const r of taken.get((Math.floor(x / size) + a) + ',' + (Math.floor(y / size) + b)) || []) if (Math.hypot(r.x - x, r.y - y) < size * .95) return true;
    return false;
  };
  const roofs = [], cell = size * 1.6, closed = walls.filter(w => w.closed && w.points.length > 2);
  for (let j = 0; j * cell < H; j++) for (let i = 0; i * cell < W; i++) {
    for (let k = 0; k < 2; k++) {
      const x = (i + .15 + .7 * hash(i, j, 11 + k * 7)) * cell, y = (j + .15 + .7 * hash(i, j, 23 + k * 7)) * cell;
      if (x < 1 || y < 1 || x > W - 2 || y > H - 2) continue;
      let d = sample(density, x, y);
      if (d < .03) continue;
      const inside = pack && closed.some(w => pointInPolygon(x, y, w.points));
      if (inside) d = Math.min(1, d * 1.35 + .1);
      // the second site in a cell only fills in where the burg is dense
      const p = k ? smoothstep(.45, .95, d) * .85 : smoothstep(.04, .6, d);
      if (hash(i, j, 41 + k * 13) >= p) continue;
      if (sample(ground, x, y) < .006 || riverD && sample(riverD, x, y) < 2.4) continue;
      if (walls.some(w => w.points.length > 1 && polylineDistance(x, y, w.points, w.closed) < 1.5 + size * .4)) continue;
      if (stamps.some(s => Math.hypot(x - s.x, y - s.y) < STAMPS[s.type].radius * .8)) continue;
      if (crowded(x, y)) continue;
      const { gx, gy } = gradient(orient, x, y), slope = Math.hypot(gx, gy);
      const grain = fbm(x * .6, y * .6, 77) * Math.PI * 2;
      const contour = Math.atan2(gy, gx) + Math.PI / 2;
      const flat = grain + (hash(i, j, 5) > .8 ? Math.PI / 2 : 0), lean = smoothstep(.0008, .003, slope);
      const angle = lean > .5 ? contour : flat;
      const big = d > .8 && hash(i, j, 61) > .82;
      const roof = {
        x, y, angle: angle + (hash(i, j, 3 + k) - .5) * .25,
        length: size * (big ? 2.1 : 1.05 + .55 * hash(i, j, 17 + k)),
        width: size * (.62 + .22 * hash(i, j, 29 + k)),
        seed: i * 977 + j * 131 + k, height: sample(ground, x, y),
      };
      roofs.push(roof);
      const kk = key(x, y); if (!taken.has(kk)) taken.set(kk, []); taken.get(kk).push(roof);
    }
  }
  return roofs;
}

export function roofBumps(ground, roofs, bump = .006) {
  const out = ground.slice();
  for (const r of roofs) {
    const R = Math.max(r.length, r.width) * .6;
    for (let y = Math.max(0, Math.floor(r.y - R)); y <= Math.min(H - 1, Math.ceil(r.y + R)); y++)
      for (let x = Math.max(0, Math.floor(r.x - R)); x <= Math.min(W - 1, Math.ceil(r.x + R)); x++) {
        const d = Math.hypot(x - r.x, y - r.y) / R;
        if (d < 1) out[y * W + x] += bump * (1 - d * d);
      }
  }
  return out;
}
