import {dims} from './grid.mjs?v=2.20.0';
import {flowRoute, accumulate} from './flow.mjs?v=2.20.0';
import {creekRoute} from './river-wand.mjs?v=2.20.0';
import {STARTS} from './starts.mjs?v=2.20.0';
// Rivers and lakes for a new start, read from the land itself.
//
// After the world is generated and fitted, water is routed over it. Wherever
// enough land drains through one place a river begins; its main stem follows
// the largest flow down to the sea (or off the page), and big tributaries
// join it. Each river is carved into a graded channel and saved as ordinary
// creek routes, so it flows, renders and edits exactly like one drawn with the
// River tool. Hollows left behind become lakes (basin fills, as the droplet
// makes). Everything is deterministic: the same world gives the same water.

const SEA = 62;

// Hollows big enough to hold a lake: their cells and spill level.
function findLakes(heights, n, filled) {
  const {w, h} = dims(n), N = w * h, seen = new Uint8Array(N), lakes = [];
  const minArea = Math.max(8, Math.round(N * .0009));
  for (let i = 0; i < N; i++) {
    if (seen[i] || filled[i] - heights[i] < .35 || heights[i] <= SEA - 40) continue;
    const stack = [i], cells = []; seen[i] = 1;
    let deep = i, spill = Infinity;
    while (stack.length) {
      const c = stack.pop(); cells.push(c);
      if (heights[c] < heights[deep]) deep = c;
      spill = Math.min(spill, filled[c]);
      const cx = c % w, cy = (c / w) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const x = cx + dx, y = cy + dy; if (x < 0 || y < 0 || x >= w || y >= h) continue;
        const j = y * w + x; if (seen[j] || filled[j] - heights[j] < .35) continue;
        seen[j] = 1; stack.push(j);
      }
    }
    if (cells.length >= minArea && spill > SEA + .2) lakes.push({cells, deep, spill});
  }
  return lakes.sort((a, b) => b.cells.length - a.cells.length).slice(0, 12);
}

function inlandSeas(heights, n) {
  const {w, h} = dims(n), N = w * h, seen = new Uint8Array(N), out = [];
  for (let i = 0; i < N; i++) {
    if (seen[i] || heights[i] >= SEA) continue;
    const stack = [i]; seen[i] = 1;
    let deep = i, size = 0, edge = false;
    while (stack.length) {
      const c = stack.pop(), cx = c % w, cy = (c / w) | 0; size++;
      if (heights[c] < heights[deep]) deep = c;
      if (cx === 0 || cy === 0 || cx === w - 1 || cy === h - 1) edge = true;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const x = cx + dx, y = cy + dy; if (x < 0 || y < 0 || x >= w || y >= h) continue;
        const j = y * w + x; if (!seen[j] && heights[j] < SEA) { seen[j] = 1; stack.push(j); }
      }
    }
    if (!edge && size >= 6) out.push({cell: deep, level: SEA, size});
  }
  return out.sort((a, b) => b.size - a.size).slice(0, 8).map(({cell, level}) => ({cell, level}));
}

export function startWaters(n, seed, shape, heights, {maxRivers, threshold} = {}) {
  const plan = STARTS[shape], none = {routes: [], waterDrops: [], rivers: 0};
  if (!plan) return none;
  const {w, h} = dims(n), N = w * h, L = Math.max(w, h), k = L / 256;
  const opts = plan.rivers ?? {};
  const minRiver = (threshold ?? opts.threshold ?? .007) * N, most = maxRivers ?? opts.max ?? 11, minLen = Math.max(6, Math.round(L * .045));
  const route = flowRoute(heights, n), {recv, filled} = route, A = accumulate(route), lakes = findLakes(heights, n, filled);
  // Children of each cell, as a compact list.
  const head = new Int32Array(N + 1), kids = new Int32Array(N);
  for (let i = 0; i < N; i++) if (recv[i] >= 0) head[recv[i] + 1]++;
  for (let i = 0; i < N; i++) head[i + 1] += head[i];
  const fill = head.slice(0, N);
  for (let i = 0; i < N; i++) if (recv[i] >= 0) kids[fill[recv[i]]++] = i;
  const upstream = c => { let best = -1, ba = 0; for (let p = head[c]; p < head[c + 1]; p++) { const j = kids[p]; if (A[j] > ba) { ba = A[j]; best = j; } } return best; };

  // Mouths: land cells that drain straight into the sea or off the page.
  const mouths = [];
  for (let i = 0; i < N; i++) if (heights[i] > SEA && A[i] >= minRiver && (recv[i] < 0 || heights[recv[i]] <= SEA)) mouths.push(i);
  mouths.sort((a, b) => A[b] - A[a]);
  const cones = (plan.peaks ?? []).filter(p => p.kind === 'volcano').map(p => ({u: p.at[0], v: p.at[1], r: p.r * .85}));
  const onCone = c => cones.some(k => Math.hypot((((c % w) + .5) / w * 2 - 1 - k.u) * w / L, ((((c / w) | 0) + .5) / h * 2 - 1 - k.v) * h / L) < k.r);
  const rivers = [], queue = mouths.map(c => ({start: c, join: -1}));
  while (queue.length && rivers.length < most) {
    const {start, join} = queue.shift();
    const path = [start];
    for (let c = start, up = upstream(c); up >= 0 && A[up] >= minRiver; up = upstream(c)) { path.push(up); c = up; }
    if (path.length < minLen) continue;
    // Skip a "river" that mostly runs along the page edge: real ones leave it.
    const margin = Math.max(2, L * .035);
    if (path.filter(c => { const x = c % w, y = (c / w) | 0; return x < margin || y < margin || x > w - 1 - margin || y > h - 1 - margin; }).length > path.length * .35) continue;
    path.reverse(); // source to mouth
    // Volcano cones stay dry: a river starts below their flanks.
    while (path.length > minLen && onCone(path[0])) path.shift();
    if (onCone(path[0])) continue;
    if (join >= 0) path.push(join);
    rivers.push(path);
    // Big side streams become tributaries joining at their confluence.
    const side = [];
    for (let p = 1; p < path.length - (join >= 0 ? 1 : 0); p++) {
      const c = path[p], main = path[p - 1];
      for (let q = head[c]; q < head[c + 1]; q++) { const j = kids[q]; if (j !== main && A[j] >= minRiver * 1.4) side.push({start: j, join: c, a: A[j]}); }
    }
    side.sort((a, b) => b.a - a.a);
    queue.push(...side);
    queue.sort((a, b) => A[b.start] - A[a.start]);
  }

  // Carve each river into a graded channel, widest and deepest downstream.
  const lakeCell = new Uint8Array(N);
  for (const lk of lakes) for (const c of lk.cells) lakeCell[c] = 1;
  const Amax = Math.max(1, ...rivers.map(p => A[p.at(-2) ?? p[0]]));
  const widthAt = a => Math.max(2, Math.min(9, Math.round((1.6 + 6 * Math.sqrt(a / Amax)) * Math.max(.6, k))));
  const depthAt = a => 1 + 1.5 * Math.sqrt(a / Amax);
  for (const path of rivers) {
    const m = path.length, prof = new Float32Array(m);
    for (let p = 0; p < m; p++) { let s = 0, c = 0; for (let q = Math.max(0, p - 2); q <= Math.min(m - 1, p + 2); q++) { s += filled[path[q]]; c++; } prof[p] = s / c; }
    for (let p = 1; p < m; p++) prof[p] = Math.min(prof[p], prof[p - 1] - .015);
    for (let p = 0; p < m; p++) {
      const c = path[p], a = A[c], D = depthAt(a), R = widthAt(a) / 2 + 1.5, bed = Math.max(SEA - .4, prof[p] - D);
      const cx = c % w, cy = (c / w) | 0, r = Math.ceil(R);
      for (let y = Math.max(0, cy - r); y <= Math.min(h - 1, cy + r); y++) for (let x = Math.max(0, cx - r); x <= Math.min(w - 1, cx + r); x++) {
        const d = Math.hypot(x - cx, y - cy); if (d > R) continue;
        const i = y * w + x, want = bed + Math.pow(d / R, 2) * (D + 2);
        if (lakeCell[i]) continue;
        if (heights[i] > want) heights[i] = want;
      }
    }
  }
  // Split each river where its width steps up, and save the pieces as creeks.
  const routes = [];
  for (const path of rivers) {
    let from = 0;
    for (let p = 1; p <= path.length; p++) {
      if (p < path.length && widthAt(A[path[p]]) === widthAt(A[path[from]])) continue;
      const piece = path.slice(from, Math.min(path.length, p + 1));
      if (piece.length >= 3) {
        const a = A[path[from]], route = creekRoute(piece, heights, n, {diameter: widthAt(a) / .6, depth: Math.max(1, Math.round(depthAt(a)))});
        if (route) routes.push(route);
      }
      from = p;
    }
  }

  // Lakes keep their sill: a carved outlet must not drain them.
  const {w: W2} = dims(n), inLake = new Uint8Array(N);
  for (const lk of lakes) for (const c of lk.cells) inLake[c] = 1;
  for (const lk of lakes) for (const c of lk.cells) {
    const cx = c % W2, cy = (c / W2) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = cx + dx, y = cy + dy; if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const j = y * w + x; if (!inLake[j] && heights[j] < lk.spill + .05) heights[j] = lk.spill + .05;
    }
  }
  const waterDrops = lakes.map(lk => ({cell: lk.deep, level: Math.round((lk.spill - .08) * 100) / 100}));
  // Below-sea hollows cut off from the ocean (a strait pinched shut) would
  // show as dry pans: fill them to sea level as inland seas.
  waterDrops.push(...inlandSeas(heights, n));
  return {routes, waterDrops, rivers: rivers.length};
}

// Which cells show water in a small preview: lakes filled to their level and
// river channels along their points.
export function waterCells(heights, n, {routes, waterDrops}) {
  const {w, h} = dims(n), out = new Uint8Array(w * h);
  for (const d of waterDrops) {
    const stack = [d.cell]; out[d.cell] = 1;
    while (stack.length) {
      const c = stack.pop(), cx = c % w, cy = (c / w) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const x = cx + dx, y = cy + dy; if (x < 0 || y < 0 || x >= w || y >= h) continue;
        const j = y * w + x; if (!out[j] && heights[j] < d.level) { out[j] = 1; stack.push(j); }
      }
    }
  }
  for (const r of routes) {
    const rr = Math.max(.7, r.width / 2 - .3);
    for (let k = 0; k < r.points.length; k++) {
      const p = r.points[k], q = r.points[k + 1] ?? p, steps = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) * 2));
      for (let t = 0; t < steps; t++) {
        const cx = p.x + (q.x - p.x) * t / steps, cy = p.y + (q.y - p.y) * t / steps;
        for (let y = Math.floor(cy - rr); y <= cy + rr; y++) for (let x = Math.floor(cx - rr); x <= cx + rr; x++) if (x >= 0 && y >= 0 && x < w && y < h && Math.hypot(x - cx, y - cy) <= rr) out[y * w + x] = 2;
      }
    }
  }
  return out;
}
