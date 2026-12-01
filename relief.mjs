// Relief in motion: terrain tools change a target height map, and the real bed
// eases toward it over a fraction of a second. Every brush algorithm still sees
// the heights it would have produced (the target), while the water, erosion and
// drawing see the ground actually rise and sink, so the sea sheds off land that
// heaves out of it and pours into ground that drops.
//
// The ease is exponential: each frame closes 1 - e^(-dt/TAU) of the gap, so
// about 95% of a change lands within 3 × TAU. Nothing here is saved; `flush`
// lands everything at once whenever the app needs the final ground (a new
// stroke, undo, saving).

export const TAU = 90;           // ms
const DONE = 1e-3;               // closer than this counts as arrived

export function createRelief(n) {
  const count = n * n;
  let target = null, active = false;
  let x0 = n, y0 = n, x1 = -1, y1 = -1;

  // The map terrain tools should write to. Starts as a copy of the bed when
  // nothing is moving.
  function begin(bed) {
    if (!active) {
      if (!target || target.length !== count) target = new Float32Array(count);
      target.set(bed);
      active = true;
      x0 = n; y0 = n; x1 = -1; y1 = -1;
    }
    return target;
  }

  // Mark the cells a stroke may have changed (inclusive bounds).
  function touch(ax, ay, bx, by) {
    if (!active) return;
    x0 = Math.max(0, Math.min(x0, Math.floor(ax))); y0 = Math.max(0, Math.min(y0, Math.floor(ay)));
    x1 = Math.min(n - 1, Math.max(x1, Math.ceil(bx))); y1 = Math.min(n - 1, Math.max(y1, Math.ceil(by)));
  }

  // Move the bed toward the target. `onRise(i)` is called for cells moving up.
  // Returns the region that moved, or null when nothing did.
  function step(bed, dt, onRise) {
    if (!active) return null;
    if (x1 < 0) { active = false; return null; }
    const k = 1 - Math.exp(-Math.max(0, dt) / TAU);
    let moving = false;
    for (let y = y0; y <= y1; y++) for (let x = x0, i = y * n + x0; x <= x1; x++, i++) {
      const gap = target[i] - bed[i];
      if (gap === 0) continue;
      if (Math.abs(gap) <= DONE) { bed[i] = target[i]; continue; }
      if (gap > 0 && onRise) onRise(i);
      bed[i] += gap * k;
      moving = true;
    }
    const box = {x0, y0, x1, y1};
    if (!moving) active = false;
    return box;
  }

  // Land everything now.
  function flush(bed) {
    if (!active) return false;
    if (x1 >= 0) for (let y = y0; y <= y1; y++) bed.set(target.subarray(y * n + x0, y * n + x1 + 1), y * n + x0);
    active = false;
    return true;
  }

  // Something other than a brush changed the bed in `box` (erosion): carry the
  // same change into the target so the easing does not undo it.
  function shift(box, before, bed) {
    if (!active) return;
    const w = box.x1 - box.x0 + 1;
    for (let y = box.y0; y <= box.y1; y++) for (let x = box.x0; x <= box.x1; x++) {
      const i = y * n + x, d = bed[i] - before[(y - box.y0) * w + (x - box.x0)];
      if (d) target[i] += d;
    }
  }

  return {
    begin, touch, step, flush, shift,
    get active() { return active; },
    get target() { return active ? target : null; }
  };
}
