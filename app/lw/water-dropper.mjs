import {dims} from 'lw/grid.mjs';
export const MAX_WATER_DROPS = 32;

// Reuse the same flood-fill buffers for each drop. Commit to the water
// field only after confirming that no below-level path reaches the edge.
export function createBasinFill(grid) {
  const {w: size, h: rows} = dims(grid);
  const seen = new Uint8Array(size * rows);
  const queue = new Int32Array(size * rows);

  let tail = 0;
  // `opens` says of a cell that the basin runs out into the sea there.
  function fillBasin(bed, seed, level, field, at = seed, opens = null) {
    tail = 0;
    if (!(bed[seed] < level)) return false;
    seen.fill(0);
    queue[0] = seed;
    seen[seed] = 1;
    tail = 1;

    function visit(i) {
      if (seen[i] || !(bed[i] < level)) return;
      seen[i] = 1;
      queue[tail++] = i;
    }

    for (let head = 0; head < tail; head++) {
      const i = queue[head];
      const x = i % size;
      if (x === 0 || x === size - 1 || i < size || i >= bed.length - size || opens?.(i)) return false;
      visit(i - 1);
      visit(i + 1);
      visit(i - size);
      visit(i + size);
    }

    if (field) for (let i = 0; i < tail; i++) {
      const cell = queue[i];
      field[cell] = Math.max(field[cell], level);
    }
    return !!seen[at];
  }
  // The cells the last fill reached.
  fillBasin.reached = () => queue.slice(0, tail);
  return fillBasin;
}
