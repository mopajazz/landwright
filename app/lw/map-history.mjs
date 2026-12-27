// Undo for a large map. Each step holds the whole map in blocks, and a block
// that did not change is the same one as in the step before.
import {dims} from 'lw/grid.mjs';
import {join} from 'lw/windows.mjs';
export const BLOCK = 64;

// `layers` names the arrays of the map and how many values a cell has in each.
export function createKeeper(n, layers) {
  const {w, h} = dims(n), across = Math.ceil(w / BLOCK), count = across * Math.ceil(h / BLOCK);
  let last = null;
  const boxOf = b => { const x0 = b % across * BLOCK, y0 = Math.floor(b / across) * BLOCK; return {x0, y0, x1: Math.min(w, x0 + BLOCK), y1: Math.min(h, y0 + BLOCK)}; };
  const boxes = Array.from({length: count}, (_, b) => boxOf(b));
  // This runs over the whole map at every press of a brush. It is many times as
  // fast on plain numbers of one kind, hence the two views and two functions.
  const wide = a => new Uint32Array(a.buffer, a.byteOffset, a.length), narrow = a => new Uint8Array(a.buffer, a.byteOffset, a.length);
  function sameWide(a, block, {x0, y0, x1, y1}, per) {
    for (let y = y0, i = 0; y < y1; y++) for (let j = (y * w + x0) * per, end = (y * w + x1) * per; j < end; j++, i++) if (a[j] !== block[i]) return false;
    return true;
  }
  function sameNarrow(a, block, {x0, y0, x1, y1}, per) {
    for (let y = y0, i = 0; y < y1; y++) for (let j = (y * w + x0) * per, end = (y * w + x1) * per; j < end; j++, i++) if (a[j] !== block[i]) return false;
    return true;
  }
  function comparer(a, per) {
    if (a.BYTES_PER_ELEMENT === 4) { const all = wide(a); return (block, box) => sameWide(all, wide(block), box, per); }
    const all = narrow(a); return (block, box) => sameNarrow(all, narrow(block), box, per);
  }
  function lift(a, {x0, y0, x1, y1}, per) {
    const row = (x1 - x0) * per, out = new a.constructor(row * (y1 - y0));
    for (let y = y0; y < y1; y++) out.set(a.subarray((y * w + x0) * per, (y * w + x1) * per), (y - y0) * row);
    return out;
  }
  function lay(a, block, {x0, y0, x1, y1}, per) {
    const row = (x1 - x0) * per;
    for (let y = y0; y < y1; y++) a.set(block.subarray((y - y0) * row, (y - y0) * row + row), (y * w + x0) * per);
  }
  return {
    // The map as it is now.
    keep(map) {
      const step = {};
      for (const [name, per] of Object.entries(layers)) {
        const was = last?.[name], same = comparer(map[name], per), now = boxes.map((box, b) => was && same(was[b], box) ? was[b] : lift(map[name], box, per));
        step[name] = was && now.every((block, b) => block === was[b]) ? was : now;
      }
      return last = step;
    },
    // Puts a step back into the map. Returns the box that changed, or null.
    restore(step, map) {
      let changed = null;
      for (const [name, per] of Object.entries(layers)) {
        const same = comparer(map[name], per);
        step[name].forEach((block, b) => {
          if (same(block, boxes[b])) return;
          lay(map[name], block, boxes[b], per);
          changed = join(changed, boxes[b]);
        });
      }
      last = step;
      return changed;
    }
  };
}
