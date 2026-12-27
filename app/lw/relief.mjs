import {dims} from 'lw/grid.mjs';
// Relief in motion: terrain tools change a target height map, and the real bed
// heaves toward it in well under a second. Every brush algorithm still sees
// the heights it would have produced (the target), while the water, erosion and
// drawing see the ground actually rise and sink, so the sea sheds off land that
// heaves out of it and pours into ground that drops.
//
// Each cell moves like a damped spring toward its target: it starts gently,
// gathers speed, heaves past the target by about OVERSHOOT and settles back,
// so rising land surges up out of the sea and sinking land dips and rebounds.
// With DAMPING ζ and frequency OMEGA the first peak comes at
// π / (OMEGA·√(1−ζ²)) ≈ 0.37 s and the motion has settled by about 0.7 s.
// Nothing here is saved; `flush` lands everything at once whenever the app
// needs the final ground (a new stroke, undo, saving).

export const DAMPING = .7, OMEGA = 12;       // ζ, rad/s
export const OVERSHOOT = Math.exp(-Math.PI * DAMPING / Math.sqrt(1 - DAMPING * DAMPING)); // ≈ 0.046
const DONE = 1e-3, STILL = 2e-3;           // close enough, slow enough to count as arrived
const MAX_STEP = 16;                       // ms per integration substep

export function createRelief(size) {
  const {w: gw, h: gh} = dims(size), count = gw * gh;
  let target = null, velocity = null, active = false;
  let x0 = gw, y0 = gh, x1 = -1, y1 = -1;

  // The map terrain tools should write to. Starts as a copy of the bed when
  // nothing is moving.
  function begin(bed) {
    if (!active) {
      if (!target || target.length !== count) { target = new Float32Array(count); velocity = new Float32Array(count); }
      target.set(bed);
      velocity.fill(0);
      active = true;
      x0 = gw; y0 = gh; x1 = -1; y1 = -1;
    }
    return target;
  }

  // Mark the cells a stroke may have changed (inclusive bounds).
  function touch(ax, ay, bx, by) {
    if (!active) return;
    x0 = Math.max(0, Math.min(x0, Math.floor(ax))); y0 = Math.max(0, Math.min(y0, Math.floor(ay)));
    x1 = Math.min(gw - 1, Math.max(x1, Math.ceil(bx))); y1 = Math.min(gh - 1, Math.max(y1, Math.ceil(by)));
  }

  // Move the bed toward the target (semi-implicit Euler, in substeps of at
  // most MAX_STEP ms). `onRise(i)` is called for cells moving up. Returns the
  // region that moved, or null when nothing did. Cells at rest drop out of it.
  function step(bed, dt, onRise) {
    if (!active) return null;
    if (x1 < 0) { active = false; return null; }
    const steps = Math.max(1, Math.ceil(Math.max(0, dt) / MAX_STEP)), h = Math.max(0, dt) / steps / 1000;
    const stiffness = OMEGA * OMEGA, friction = 2 * DAMPING * OMEGA;
    let nx0 = gw, ny0 = gh, nx1 = -1, ny1 = -1;
    for (let y = y0; y <= y1; y++) for (let x = x0, i = y * gw + x0; x <= x1; x++, i++) {
      let gap = target[i] - bed[i], v = velocity[i];
      if (gap === 0 && v === 0) continue;
      if (Math.abs(gap) <= DONE && Math.abs(v) <= STILL) { bed[i] = target[i]; velocity[i] = 0; continue; }
      let z = bed[i];
      for (let s = 0; s < steps; s++) { v += (stiffness * (target[i] - z) - friction * v) * h; z += v * h; }
      if (v > 0 && onRise) onRise(i);
      bed[i] = Math.max(0, Math.min(255, z));
      velocity[i] = v;
      if (x < nx0) nx0 = x; if (x > nx1) nx1 = x;
      if (y < ny0) ny0 = y; if (y > ny1) ny1 = y;
    }
    const box = {x0, y0, x1, y1};
    x0 = nx0; y0 = ny0; x1 = nx1; y1 = ny1;
    if (x1 < 0) active = false;
    return box;
  }

  // Land everything now. Returns the region that was still moving, or null.
  function flush(bed) {
    if (!active) return null;
    const box = x1 < 0 ? null : {x0, y0, x1, y1};
    if (x1 >= 0) for (let y = y0; y <= y1; y++) { bed.set(target.subarray(y * gw + x0, y * gw + x1 + 1), y * gw + x0); velocity.fill(0, y * gw + x0, y * gw + x1 + 1); }
    active = false;
    return box;
  }

  // Something other than a brush changed the bed in `box` (erosion): carry the
  // same change into the target so the easing does not undo it.
  function shift(box, before, bed) {
    if (!active) return;
    const w = box.x1 - box.x0 + 1;
    for (let y = box.y0; y <= box.y1; y++) for (let x = box.x0; x <= box.x1; x++) {
      const i = y * gw + x, d = bed[i] - before[(y - box.y0) * w + (x - box.x0)];
      if (d) target[i] += d;
    }
  }

  return {
    begin, touch, step, flush, shift,
    get active() { return active; },
    get target() { return active ? target : null; }
  };
}
