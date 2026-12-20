import {
  W, H, hash, blur, makeTerrain, burgStroke, settleGround, stampGround, STAMPS, snapPoint,
  wallRidge, layoutRoofs, roofBumps, polylineDistance,
} from './burg.mjs';

const S = 4, CW = W * S, CH = H * S;
const map = document.getElementById('map'), overlay = document.getElementById('overlay');
const ctx = map.getContext('2d'), octx = overlay.getContext('2d');
map.width = overlay.width = CW; map.height = overlay.height = CH;
const $ = id => document.getElementById(id);

// ---------- state ----------
let world, density, stamps, walls, draft = null, tool = 'burg', undo = [];
function reset() {
  world = makeTerrain();
  density = new Float32Array(W * H); stamps = []; walls = []; draft = null; undo = [];
  invalidate();
}
const snapshot = () => ({ base: world.base.slice(), density: density.slice(), stamps: structuredClone(stamps), walls: structuredClone(walls) });
function remember() { undo.push(snapshot()); if (undo.length > 40) undo.shift(); }
function restore() {
  const s = undo.pop(); if (!s) return say('Nothing to undo.');
  world.base = s.base; density = s.density; stamps = s.stamps; walls = s.walls; draft = null; invalidate(); say('Undone.');
}

const opt = () => ({
  size: +$('brush').value, strength: +$('strength').value, roof: +$('roof').value,
  settle: +$('settle').value, terraces: +$('terraces').value, relief: +$('relief').value,
  colour: $('colour').value, pack: $('pack').checked, contours: $('contours').checked,
});

// ---------- derived layers ----------
let derived;
function compute() {
  const o = opt();
  const settled = settleGround(world.base, density, { settle: o.settle, terraces: o.terraces });
  const ridge = wallRidge(walls);
  const ground = settled.map((h, i) => h + ridge[i]);
  const roofs = layoutRoofs({ density, ground, orient: blur(blur(world.base, 3), 3), riverD: world.riverD, walls, stamps, size: o.roof, pack: o.pack });
  const final = roofBumps(ground, roofs, o.relief * .012);
  derived = { ground, roofs, final };
}

// ---------- drawing ----------
const LAND = [[0, [226, 216, 172]], [.05, [212, 207, 160]], [.14, [200, 192, 146]], [.26, [188, 170, 128]], [.4, [176, 156, 120]], [.55, [214, 204, 182]]];
function landColour(h) {
  for (let k = 1; k < LAND.length; k++) if (h <= LAND[k][0]) {
    const [a, ca] = LAND[k - 1], [b, cb] = LAND[k], t = (h - a) / (b - a);
    return ca.map((v, c) => v + (cb[c] - v) * t);
  }
  return LAND[LAND.length - 1][1];
}
function drawTerrain(final) {
  const shade = new Float32Array(W * H), L = [-.62, -.62, .48], len = Math.hypot(...L), l = L.map(v => v / len);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const at = (xx, yy) => final[Math.min(H - 1, Math.max(0, yy)) * W + Math.min(W - 1, Math.max(0, xx))];
    const gx = (at(x + 1, y) - at(x - 1, y)) * 11, gy = (at(x, y + 1) - at(x, y - 1)) * 11;
    const n = Math.hypot(gx, gy, 1);
    shade[y * W + x] = (-gx * l[0] - gy * l[1] + l[2]) / n;
  }
  const img = ctx.createImageData(CW, CH), d = img.data;
  for (let py = 0; py < CH; py++) {
    const fy = Math.min(H - 1.001, Math.max(0, (py + .5) / S - .5)), y0 = fy | 0, ty = fy - y0;
    for (let px = 0; px < CW; px++) {
      const fx = Math.min(W - 1.001, Math.max(0, (px + .5) / S - .5)), x0 = fx | 0, tx = fx - x0, i = y0 * W + x0;
      const bl = (f) => (f[i] * (1 - tx) + f[i + 1] * tx) * (1 - ty) + (f[i + W] * (1 - tx) + f[i + W + 1] * tx) * ty;
      const h = bl(final), s = bl(shade), grain = 1 + (hash(px, py, 3) - .5) * .05;
      let c;
      if (h < 0) {
        const depth = Math.min(1, -h / .12);
        c = [176 - 26 * depth, 197 - 22 * depth, 190 - 16 * depth];
        for (const band of [.01, .026, .048]) if (Math.abs(-h - band) < .0013) c = c.map(v => v * .86);
      } else {
        const f = 1 + (s - l[2]) * .8;
        c = landColour(h).map(v => v * f);
      }
      const o = (py * CW + px) * 4;
      d[o] = c[0] * grain; d[o + 1] = c[1] * grain; d[o + 2] = c[2] * grain; d[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

function drawContours(ground, show) {
  const levels = [{ h: 0, w: 1.3, c: 'rgba(52,44,32,.85)' }];
  if (show) for (let k = 1; k < 16; k++) levels.push({ h: k * .035, w: k % 4 ? .55 : 1, c: k % 4 ? 'rgba(96,72,44,.32)' : 'rgba(96,72,44,.5)' });
  for (const lv of levels) {
    ctx.beginPath();
    for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) {
      const v = [ground[y * W + x], ground[y * W + x + 1], ground[(y + 1) * W + x + 1], ground[(y + 1) * W + x]].map(v => v - lv.h);
      const corners = [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]], pts = [];
      for (let e = 0; e < 4; e++) {
        const a = v[e], b = v[(e + 1) % 4];
        if ((a < 0) !== (b < 0)) {
          const t = a / (a - b), p = corners[e], q = corners[(e + 1) % 4];
          pts.push([(p[0] + (q[0] - p[0]) * t + .5) * S, (p[1] + (q[1] - p[1]) * t + .5) * S]);
        }
      }
      for (let k = 0; k + 1 < pts.length; k += 2) { ctx.moveTo(...pts[k]); ctx.lineTo(...pts[k + 1]); }
    }
    ctx.strokeStyle = lv.c; ctx.lineWidth = lv.w; ctx.stroke();
  }
}

function drawRiver() {
  const pts = world.river;
  for (const [extra, colour] of [[1.6, 'rgba(52,44,32,.8)'], [0, '#a9c3bd']]) {
    for (let i = 0; i < pts.length - 1; i++) {
      const t = i / (pts.length - 1);
      ctx.beginPath(); ctx.moveTo((pts[i].x + .5) * S, (pts[i].y + .5) * S); ctx.lineTo((pts[i + 1].x + .5) * S, (pts[i + 1].y + .5) * S);
      ctx.lineWidth = (1.2 + 2.2 * t) * S * .55 + extra; ctx.lineCap = 'round'; ctx.strokeStyle = colour; ctx.stroke();
    }
  }
}

const INK = 'rgba(48,39,28,.92)';
const ROOF_COLOURS = {
  ink: [[241, 232, 208], [205, 191, 160]],
  thatch: [[214, 181, 117], [168, 135, 80]],
  tile: [[196, 124, 92], [150, 86, 64]],
  slate: [[146, 152, 160], [104, 110, 120]],
};
const rgb = c => `rgb(${c.map(Math.round).join(',')})`;
function roofPalette(r, scheme) {
  if (scheme === 'height') return r.height > .17 ? ROOF_COLOURS.slate : r.height > .08 ? ROOF_COLOURS.thatch : ROOF_COLOURS.tile;
  return ROOF_COLOURS[scheme];
}
function drawRoof(r, scheme) {
  const cx = (r.x + .5) * S, cy = (r.y + .5) * S, L = r.length * S / 2, Wd = r.width * S / 2;
  const ux = Math.cos(r.angle), uy = Math.sin(r.angle), vx = -uy, vy = ux;
  const j = k => (hash(r.seed, k, 9) - .5) * .7;
  const P = (a, b, k) => [cx + ux * a + vx * b + j(k), cy + uy * a + vy * b + j(k + 10)];
  const ridgeA = P(-L * .92, 0, 1), ridgeB = P(L * .92, 0, 2);
  const left = [P(-L, Wd, 3), P(L, Wd, 4)], right = [P(L, -Wd, 5), P(-L, -Wd, 6)];
  // cast shadow, down and to the right
  ctx.beginPath(); [left[0], left[1], right[0], right[1]].forEach((p, k) => k ? ctx.lineTo(p[0] + 1.4, p[1] + 1.7) : ctx.moveTo(p[0] + 1.4, p[1] + 1.7));
  ctx.closePath(); ctx.fillStyle = 'rgba(58,42,24,.3)'; ctx.fill();
  const [lit, dark] = roofPalette(r, scheme), plusLit = (vx * -.7 + vy * -.7) > 0;
  const half = (a, b, colour) => { ctx.beginPath(); ctx.moveTo(...ridgeA); ctx.lineTo(...ridgeB); ctx.lineTo(...a); ctx.lineTo(...b); ctx.closePath(); ctx.fillStyle = rgb(colour); ctx.fill(); };
  half(left[1], left[0], plusLit ? lit : dark);
  half(right[0], right[1], plusLit ? dark : lit);
  ctx.beginPath(); ctx.moveTo(...left[0]); ctx.lineTo(...left[1]); ctx.lineTo(...right[0]); ctx.lineTo(...right[1]); ctx.closePath();
  ctx.moveTo(...ridgeA); ctx.lineTo(...ridgeB);
  ctx.strokeStyle = INK; ctx.lineWidth = .8; ctx.lineJoin = 'round'; ctx.stroke();
}

function wallPath(points, closed) {
  ctx.beginPath(); points.forEach((p, k) => k ? ctx.lineTo((p.x + .5) * S, (p.y + .5) * S) : ctx.moveTo((p.x + .5) * S, (p.y + .5) * S));
  if (closed) ctx.closePath();
}
function tower(x, y, r) {
  ctx.beginPath(); ctx.arc(x + 1.3, y + 1.6, r, 0, Math.PI * 2); ctx.fillStyle = 'rgba(58,42,24,.3)'; ctx.fill();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = '#dcd0b2'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = .9; ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, r * .55, Math.PI * .1, Math.PI * 1.1); ctx.strokeStyle = 'rgba(48,39,28,.55)'; ctx.lineWidth = .6; ctx.stroke();
}
function drawWall(wall, preview = false) {
  const pts = wall.points; if (pts.length < 2) return;
  ctx.save(); if (preview) ctx.globalAlpha = .6;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.translate(1.3, 1.6); wallPath(pts, wall.closed); ctx.strokeStyle = 'rgba(58,42,24,.3)'; ctx.lineWidth = 4; ctx.stroke(); ctx.translate(-1.3, -1.6);
  wallPath(pts, wall.closed); ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.stroke();
  wallPath(pts, wall.closed); ctx.strokeStyle = '#dcd0b2'; ctx.lineWidth = 2.1; ctx.stroke();
  // crenels: little ink ticks along the wall
  ctx.beginPath();
  const n = wall.closed ? pts.length : pts.length - 1;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], len = Math.hypot(b.x - a.x, b.y - a.y) * S;
    const ux = (b.x - a.x) * S / len, uy = (b.y - a.y) * S / len;
    for (let t = 3; t < len - 2; t += 3.4) {
      const x = (a.x + .5) * S + ux * t, y = (a.y + .5) * S + uy * t;
      ctx.moveTo(x - uy * 1, y + ux * 1); ctx.lineTo(x + uy * 1, y - ux * 1);
    }
  }
  ctx.strokeStyle = 'rgba(48,39,28,.6)'; ctx.lineWidth = .6; ctx.stroke();
  pts.forEach((p, k) => { if (wall.closed || (k > 0 && k < pts.length - 1) || pts.length > 1) tower((p.x + .5) * S, (p.y + .5) * S, 2.7); });
  ctx.restore();
}

function drawStamp(st) {
  const x = (st.x + .5) * S, y = (st.y + .5) * S, sd = st.seed;
  ctx.save(); ctx.lineJoin = 'round';
  if (st.type === 'castle') {
    const n = 7, R = STAMPS.castle.radius * S * .62, pts = [];
    for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2 + hash(sd, 1) * 6, r = R * (.82 + .3 * hash(sd, k + 2)); pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); }
    const poly = () => { ctx.beginPath(); pts.forEach((p, k) => k ? ctx.lineTo(...p) : ctx.moveTo(...p)); ctx.closePath(); };
    ctx.translate(1.6, 2); poly(); ctx.fillStyle = 'rgba(58,42,24,.28)'; ctx.fill(); ctx.translate(-1.6, -2);
    poly(); ctx.fillStyle = '#e8dfc6'; ctx.fill();
    poly(); ctx.strokeStyle = INK; ctx.lineWidth = 4.4; ctx.stroke();
    poly(); ctx.strokeStyle = '#d8cbab'; ctx.lineWidth = 2.4; ctx.stroke();
    // keep: a pyramid roof, shaded like the houses
    const k = R * .34, a = hash(sd, 20) * 1.2, c = [[-k, -k], [k, -k], [k, k], [-k, k]].map(([u, v]) => [x + u * Math.cos(a) - v * Math.sin(a), y + u * Math.sin(a) + v * Math.cos(a)]);
    ctx.beginPath(); c.forEach((p, i) => i ? ctx.lineTo(p[0] + 2, p[1] + 2.4) : ctx.moveTo(p[0] + 2, p[1] + 2.4)); ctx.fillStyle = 'rgba(58,42,24,.3)'; ctx.fill();
    const tones = ['#cfc3a4', '#efe7d1', '#b4a585', '#9d8f71'];
    c.forEach((p, i) => { const q = c[(i + 1) % 4], mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; const bright = (mid[0] - x) * -.7 + (mid[1] - y) * -.7; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(...p); ctx.lineTo(...q); ctx.closePath(); ctx.fillStyle = bright > 0 ? tones[1] : bright > -k * .5 ? tones[0] : tones[3]; ctx.fill(); });
    ctx.beginPath(); c.forEach((p, i) => i ? ctx.lineTo(...p) : ctx.moveTo(...p)); ctx.closePath(); c.forEach(p => { ctx.moveTo(x, y); ctx.lineTo(...p); });
    ctx.strokeStyle = INK; ctx.lineWidth = .9; ctx.stroke();
    pts.forEach((p, i) => { if (i % 2 === 0 || i === n - 1) tower(p[0], p[1], 3.6); });
  } else {
    const r = st.type === 'tower' ? 4.4 : 4;
    tower(x, y, r);
    ctx.beginPath();
    for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); ctx.lineTo(x + Math.cos(a) * (r + 1.3), y + Math.sin(a) * (r + 1.3)); }
    ctx.strokeStyle = INK; ctx.lineWidth = .7; ctx.stroke();
    if (st.type === 'lighthouse') {
      ctx.beginPath(); ctx.arc(x, y, 1.6, 0, Math.PI * 2); ctx.fillStyle = '#b8772f'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = .6; ctx.stroke();
      ctx.beginPath();
      for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2 + .13; ctx.moveTo(x + Math.cos(a) * (r + 3), y + Math.sin(a) * (r + 3)); ctx.lineTo(x + Math.cos(a) * (r + 6.5 + (k % 2) * 2), y + Math.sin(a) * (r + 6.5 + (k % 2) * 2)); }
      ctx.strokeStyle = 'rgba(176,112,40,.75)'; ctx.lineWidth = .8; ctx.stroke();
    } else {
      ctx.beginPath(); ctx.arc(x, y, r * .45, 0, Math.PI * 2); ctx.fillStyle = '#9d8f71'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = .6; ctx.stroke();
    }
  }
  ctx.restore();
}

let dirty = true, frame = 0;
function invalidate() { dirty = true; schedule(); }
function schedule() { if (!frame) frame = requestAnimationFrame(render); }
function render() {
  frame = 0;
  if (dirty) {
    dirty = false; compute();
    const o = opt();
    drawTerrain(derived.final);
    drawContours(derived.ground, o.contours);
    drawRiver();
    [...derived.roofs].sort((a, b) => a.y - b.y).forEach(r => drawRoof(r, o.colour));
    walls.forEach(w => drawWall(w));
    stamps.forEach(drawStamp);
    const n = (k, w) => `${k} ${w}${k === 1 ? '' : 's'}`;
    $('count').textContent = `${n(derived.roofs.length, 'roof')} · ${n(stamps.length, 'place')} · ${n(walls.length, 'wall')}`;
  }
  drawOverlay();
}

// ---------- interaction ----------
let pointer = null, painting = null, shift = false;
function gridPoint(e) {
  const r = overlay.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * W - .5, y: (e.clientY - r.top) / r.height * H - .5 };
}
function wallTarget() {
  if (!draft || !pointer) return pointer;
  const last = draft.points[draft.points.length - 1];
  return shift ? snapPoint(last, pointer) : pointer;
}
function drawOverlay() {
  octx.clearRect(0, 0, CW, CH);
  if (!pointer) return;
  const o = opt(), x = (pointer.x + .5) * S, y = (pointer.y + .5) * S;
  octx.lineWidth = 1.2;
  if (tool === 'burg' || tool === 'clear') {
    octx.beginPath(); octx.arc(x, y, o.size * S, 0, Math.PI * 2);
    octx.strokeStyle = tool === 'clear' ? 'rgba(150,40,30,.8)' : 'rgba(40,30,20,.75)'; octx.setLineDash([4, 3]); octx.stroke(); octx.setLineDash([]);
  } else if (STAMPS[tool]) {
    octx.beginPath(); octx.arc(x, y, STAMPS[tool].radius * S, 0, Math.PI * 2); octx.strokeStyle = 'rgba(40,30,20,.6)'; octx.setLineDash([2, 3]); octx.stroke(); octx.setLineDash([]);
  } else if (tool === 'wall') {
    if (draft) {
      const t = wallTarget(), pts = [...draft.points, t];
      octx.beginPath(); pts.forEach((p, k) => k ? octx.lineTo((p.x + .5) * S, (p.y + .5) * S) : octx.moveTo((p.x + .5) * S, (p.y + .5) * S));
      octx.strokeStyle = 'rgba(40,30,20,.75)'; octx.lineWidth = 3; octx.stroke();
      const f = draft.points[0];
      if (draft.points.length > 2 && Math.hypot(t.x - f.x, t.y - f.y) < 2.5) { octx.beginPath(); octx.arc((f.x + .5) * S, (f.y + .5) * S, 7, 0, Math.PI * 2); octx.strokeStyle = '#a06c2c'; octx.lineWidth = 2; octx.stroke(); }
    }
    octx.beginPath(); octx.arc(x, y, 3, 0, Math.PI * 2); octx.fillStyle = 'rgba(40,30,20,.7)'; octx.fill();
  }
}

function removeAt(p) {
  const si = stamps.findIndex(s => Math.hypot(s.x - p.x, s.y - p.y) < STAMPS[s.type].radius * .7);
  if (si >= 0) { remember(); const [s] = stamps.splice(si, 1); invalidate(); return say(`${STAMPS[s.type].label} removed. Its earthwork stays.`); }
  const wi = walls.findIndex(w => polylineDistance(p.x, p.y, w.points, w.closed) < 2);
  if (wi >= 0) { remember(); walls.splice(wi, 1); invalidate(); return say('Wall removed.'); }
  say('Nothing to remove there.');
}
function finishWall(closed) {
  if (!draft) return;
  if (draft.points.length >= 2) { remember(); walls.push({ points: draft.points, closed: closed && draft.points.length > 2 }); say(closed ? 'Wall closed.' : 'Wall finished.'); }
  draft = null; invalidate();
}

let lastPaint;
overlay.addEventListener('pointerdown', e => {
  const p = gridPoint(e); pointer = p;
  if (e.altKey || e.button === 2) { e.preventDefault(); return removeAt(p); }
  if (tool === 'burg' || tool === 'clear') {
    overlay.setPointerCapture(e.pointerId); remember();
    painting = { initial: density.slice(), coverage: new Float32Array(W * H) }; lastPaint = p; dab(p); return;
  }
  if (STAMPS[tool]) {
    remember(); const st = { type: tool, x: p.x, y: p.y, seed: Math.floor(Math.random() * 1e6) };
    stampGround(world.base, st); stamps.push(st); invalidate(); return say(`${STAMPS[tool].label} placed. The ground is levelled for good.`);
  }
  if (tool === 'wall') {
    const t = wallTarget();
    if (!draft) { draft = { points: [p] }; schedule(); return; }
    const f = draft.points[0];
    if (draft.points.length > 2 && Math.hypot(t.x - f.x, t.y - f.y) < 2.5) return finishWall(true);
    draft.points.push(t); schedule();
  }
});
function dab(p) {
  const o = opt();
  const steps = Math.max(1, Math.ceil(Math.hypot(p.x - lastPaint.x, p.y - lastPaint.y) / (o.size / 3)));
  for (let k = 1; k <= steps; k++) {
    const t = k / steps;
    burgStroke(density, lastPaint.x + (p.x - lastPaint.x) * t, lastPaint.y + (p.y - lastPaint.y) * t, o.size, { strength: o.strength, erase: tool === 'clear', ...painting });
  }
  if (steps === 1 && lastPaint === p) burgStroke(density, p.x, p.y, o.size, { strength: o.strength, erase: tool === 'clear', ...painting });
  lastPaint = p; invalidate();
}
overlay.addEventListener('pointermove', e => { pointer = gridPoint(e); shift = e.shiftKey; if (painting) dab(pointer); else schedule(); });
const endPaint = () => { painting = null; };
overlay.addEventListener('pointerup', endPaint); overlay.addEventListener('pointercancel', endPaint);
overlay.addEventListener('pointerleave', () => { pointer = null; schedule(); });
overlay.addEventListener('dblclick', () => { if (draft) { draft.points.pop(); finishWall(false); } });
overlay.addEventListener('contextmenu', e => e.preventDefault());

const HINTS = {
  burg: 'Paint where the village goes. Go over it again to pack it tighter. The ground settles beneath it.',
  clear: 'Paint to thin out or clear roofs. The ground eases back to its old slope.',
  castle: 'Click a hilltop. The castle levels its site for good. Alt-click removes the castle, not the earthwork.',
  tower: 'Click to place a watchtower. It levels a small knoll.',
  lighthouse: 'Click a headland to place a lighthouse.',
  wall: 'Click to place points. Hold Shift for straight lines at 45°. Click the first point to close the loop. Enter or double-click leaves it open. Esc cancels.',
};
function setTool(t) {
  if (draft && t !== 'wall') draft = null;
  tool = t;
  document.querySelectorAll('[data-tool]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tool === t));
  $('hint').textContent = HINTS[t]; schedule();
}
document.querySelectorAll('[data-tool]').forEach(b => b.addEventListener('click', () => setTool(b.dataset.tool)));
const KEYS = { b: 'burg', e: 'clear', c: 'castle', t: 'tower', l: 'lighthouse', w: 'wall' };
addEventListener('keydown', e => {
  shift = e.shiftKey;
  if (e.target.matches('input,select')) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); return restore(); }
  if (e.key === 'Escape' && draft) { draft = null; schedule(); return say('Wall cancelled.'); }
  if (e.key === 'Enter' && draft) return finishWall(false);
  if (KEYS[e.key.toLowerCase()] && !e.ctrlKey && !e.metaKey) setTool(KEYS[e.key.toLowerCase()]);
  schedule();
});
addEventListener('keyup', e => { shift = e.shiftKey; schedule(); });

for (const id of ['brush', 'strength', 'roof', 'settle', 'terraces', 'relief']) {
  const out = document.querySelector(`output[for=${id}]`);
  const show = () => { out.textContent = (+$(id).value).toFixed(id === 'brush' ? 0 : 2); };
  $(id).addEventListener('input', () => { show(); if (id !== 'brush' && id !== 'strength') invalidate(); }); show();
}
for (const id of ['colour', 'pack', 'contours']) $(id).addEventListener('change', invalidate);
$('undo').addEventListener('click', restore);
$('reset').addEventListener('click', () => { reset(); say('Fresh land.'); });
$('village').addEventListener('click', () => { sampleVillage(); say('Sample village placed. Undo removes it.'); });
$('download').addEventListener('click', () => { const a = document.createElement('a'); a.download = 'burg-study.png'; a.href = map.toDataURL(); a.click(); });
function say(t) { $('status').textContent = t; }

// A starting scene so there's something to react to before you paint.
function sampleVillage() {
  remember();
  const paint = (x, y, r, strength) => burgStroke(density, x, y, r, { strength, initial: density.slice() });
  // a walled town on the slope under the castle, a hamlet over the river, farms
  [[139, 53, 11, 1], [150, 57, 7, .85], [128, 58, 6, .7], [108, 94, 8, .75], [118, 100, 5, .45], [94, 88, 4, .4], [192, 104, 4, .5], [178, 120, 3, .45]].forEach(v => paint(...v));
  const castle = { type: 'castle', x: 148, y: 34, seed: 4242 }; stampGround(world.base, castle); stamps.push(castle);
  // the lighthouse goes on the first land west to east along row 44
  let lx = 0; while (lx < W - 1 && world.base[44 * W + lx] < .002) lx++;
  const light = { type: 'lighthouse', x: lx + 1, y: 44, seed: 9 }; stampGround(world.base, light); stamps.push(light);
  const tower = { type: 'tower', x: 206, y: 82, seed: 31 }; stampGround(world.base, tower); stamps.push(tower);
  walls.push({ closed: true, points: [{ x: 124, y: 47 }, { x: 140, y: 42 }, { x: 156, y: 47 }, { x: 158, y: 60 }, { x: 142, y: 65 }, { x: 125, y: 61 }] });
  invalidate();
}

reset(); sampleVillage(); undo = []; setTool('burg');
