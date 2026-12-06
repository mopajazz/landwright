import {dims} from './grid.mjs?v=2.18.5';
// Water routing over a heightmap, used when a new world is generated.
//
// flowRoute() floods inward from every outlet (sea cells and the page edge)
// in height order, so each land cell drains to the neighbour it was reached
// from, even out of a closed hollow. The order it returns runs downstream
// first, which lets erosion and accumulation finish in one pass each.

const SEA = 62;
const NB = [[-1, 0, 1], [1, 0, 1], [0, -1, 1], [0, 1, 1], [-1, -1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [1, 1, Math.SQRT2]];

// A binary min-heap of cell indices keyed by a Float32 level.
function heap(capacity) {
  const id = new Int32Array(capacity), key = new Float64Array(capacity);
  let size = 0;
  return {
    get size() { return size; },
    push(i, k) {
      let p = size++;
      while (p > 0) { const q = (p - 1) >> 1; if (key[q] <= k) break; id[p] = id[q]; key[p] = key[q]; p = q; }
      id[p] = i; key[p] = k;
    },
    pop() {
      const top = id[0], lastI = id[--size], lastK = key[size];
      let p = 0;
      for (;;) {
        let c = 2 * p + 1; if (c >= size) break;
        if (c + 1 < size && key[c + 1] < key[c]) c++;
        if (key[c] >= lastK) break;
        id[p] = id[c]; key[p] = key[c]; p = c;
      }
      id[p] = lastI; key[p] = lastK;
      return top;
    },
  };
}

// recv[i]: the cell i drains to (-1 for outlets). order: cells from the
// outlets upstream. filled: the surface with every hollow filled to its spill.
export function flowRoute(z, n, {sea = SEA, edges = true} = {}) {
  const {w, h} = dims(n), N = w * h;
  const recv = new Int32Array(N).fill(-1), order = new Int32Array(N), filled = new Float32Array(N), dist = new Float32Array(N);
  const seen = new Uint8Array(N), q = heap(N);
  let count = 0;
  for (let i = 0; i < N; i++) {
    const x = i % w, y = (i / w) | 0;
    const edge = edges && (x === 0 || y === 0 || x === w - 1 || y === h - 1);
    // Edge cells are queued as if low, so land near the page edge drains
    // straight off the page instead of running along it.
    if (z[i] <= sea || edge) { seen[i] = 1; filled[i] = z[i]; q.push(i, z[i] <= sea ? z[i] : sea + (z[i] - sea) * .5); }
  }
  while (q.size) {
    const c = q.pop(), cx = c % w, cy = (c / w) | 0, level = filled[c];
    order[count++] = c;
    for (const [dx, dy, d] of NB) {
      const x = cx + dx, y = cy + dy;
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const j = y * w + x;
      if (seen[j]) continue;
      seen[j] = 1; recv[j] = c; dist[j] = d;
      filled[j] = Math.max(z[j], level + 1e-4);
      q.push(j, filled[j]);
    }
  }
  return {recv, order, filled, dist, count};
}

// Upstream area in cells (each cell counts `rain[i]`, default 1).
export function accumulate(route, rain = null) {
  const {recv, order, count} = route, A = new Float32Array(recv.length);
  for (let k = count - 1; k >= 0; k--) {
    const i = order[k];
    A[i] += rain ? rain[i] : 1;
    if (recv[i] >= 0) A[recv[i]] += A[i];
  }
  return A;
}

// Generation-time erosion. Rivers cut their beds by stream power
// (Braun & Willett's implicit scheme, unconditionally stable), slopes relax
// a little between rounds, and sea cells never change. `iterations` and `k`
// set how deep the valleys get; areas are measured on a 256-cell scale so a
// 512 world erodes like a 256 one.
export function erode(z, n, {iterations = 6, k = 0.0025, m = 0.5, diffuse = 0.12, sea = SEA, keep = null, rain = null} = {}) {
  const {w, h} = dims(n), N = w * h, scale = 256 / Math.max(w, h), area = scale * scale;
  const tmp = new Float32Array(N);
  for (let it = 0; it < iterations; it++) {
    const route = flowRoute(z, n, {sea}), A = accumulate(route, rain), {recv, order, count, dist} = route;
    for (let k2 = 0; k2 < count; k2++) {
      const i = order[k2], r = recv[i];
      if (r < 0 || z[i] <= sea || z[r] >= z[i]) continue;
      if (keep && keep[i]) continue;
      const F = k * Math.pow(A[i] * area, m) / (dist[i] / scale);
      z[i] = Math.max(sea + .3, (z[i] + F * z[r]) / (1 + F));
    }
    // Hillslope diffusion: soften knife-edges the incision leaves behind.
    if (diffuse > 0) {
      tmp.set(z);
      for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        if (tmp[i] <= sea || (keep && keep[i])) continue;
        const lap = tmp[i - 1] + tmp[i + 1] + tmp[i - w] + tmp[i + w] - 4 * tmp[i];
        z[i] = Math.max(sea + .3, tmp[i] + diffuse * .25 * lap);
      }
    }
  }
  return z;
}

// Erode on a coarser grid, then add the change back at full size. Valleys
// come out several cells wide (as real ones are at this scale) and it is
// fast; a short fine pass afterwards adds gullies.
export function erodeBroad(z, n, {target = 128, iterations = 10, k = .05, fine = 0, fineK = .0015, sea = SEA, keep = null, rain = null} = {}) {
  const {w, h} = dims(n), f = Math.max(1, Math.max(w, h) / target), cw = Math.max(8, Math.round(w / f)), ch = Math.max(8, Math.round(h / f));
  if (f > 1.2) {
    const c = new Float32Array(cw * ch), cnt = new Float32Array(cw * ch), cr = rain ? new Float32Array(cw * ch) : null;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const j = Math.min(ch - 1, (y / f) | 0) * cw + Math.min(cw - 1, (x / f) | 0); c[j] += z[y * w + x]; if (cr) cr[j] += rain[y * w + x]; cnt[j]++; }
    for (let j = 0; j < c.length; j++) { c[j] /= cnt[j] || 1; if (cr) cr[j] /= cnt[j] || 1; }
    const before = c.slice();
    erode(c, {w: cw, h: ch}, {iterations, k, sea, rain: cr, diffuse: .05});
    for (let j = 0; j < c.length; j++) c[j] = before[j] > sea ? c[j] - before[j] : 0;
    // Blur the change so the coarse grid's eight directions do not show.
    for (let pass = 0; pass < 2; pass++) {
      const t = c.slice();
      for (let y = 1; y < ch - 1; y++) for (let x = 1; x < cw - 1; x++) { const j = y * cw + x; c[j] = t[j] * .4 + (t[j - 1] + t[j + 1] + t[j - cw] + t[j + cw]) * .1 + (t[j - cw - 1] + t[j - cw + 1] + t[j + cw - 1] + t[j + cw + 1]) * .05; }
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x; if (z[i] <= sea || (keep && keep[i])) continue;
      const fx = Math.min(cw - 1.001, Math.max(0, (x + .5) / f - .5)), fy = Math.min(ch - 1.001, Math.max(0, (y + .5) / f - .5)), x0 = fx | 0, y0 = fy | 0, tx = fx - x0, ty = fy - y0;
      const d = (c[y0 * cw + x0] * (1 - tx) + c[y0 * cw + x0 + 1] * tx) * (1 - ty) + (c[(y0 + 1) * cw + x0] * (1 - tx) + c[(y0 + 1) * cw + x0 + 1] * tx) * ty;
      z[i] = Math.max(sea + .3, z[i] + d);
    }
  } else erode(z, n, {iterations, k, sea, keep});
  if (fine) erode(z, n, {iterations: fine, k: fineK, sea, keep, diffuse: .2});
  return z;
}
