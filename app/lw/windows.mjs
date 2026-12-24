import {dims, origin} from 'lw/grid.mjs';
// Drawing only a part of the map. A box is in cells; x1 and y1 lie just outside
// it. A window is a box cut out with a margin, so that shadows, shores and
// stones near its middle come out just as they do on the whole map.
export const whole = n => { const {w, h} = dims(n); return {x0: 0, y0: 0, x1: w, y1: h}; };
export const join = (a, b) => !a ? b : !b ? a : {x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1)};
export function grow({x0, y0, x1, y1}, by, n) {
  const {w, h} = dims(n);
  return {x0: Math.max(0, Math.floor(x0 - by)), y0: Math.max(0, Math.floor(y0 - by)), x1: Math.min(w, Math.ceil(x1 + by)), y1: Math.min(h, Math.ceil(y1 + by))};
}
export const empty = box => !box || box.x0 >= box.x1 || box.y0 >= box.y1;
// The same box as seen from inside a window.
export const within = (box, win) => ({x0: box.x0 - win.x0, y0: box.y0 - win.y0, x1: box.x1 - win.x0, y1: box.y1 - win.y0});
// The window as a grid of its own that knows where it lies.
export function gridOf(n, win) {
  const {x, y} = origin(n);
  return {...(typeof n === 'object' ? n : {}), w: win.x1 - win.x0, h: win.y1 - win.y0, x: x + win.x0, y: y + win.y0};
}
export function cutOut(a, n, win, per = 1) {
  const {w} = dims(n), width = (win.x1 - win.x0) * per, piece = new a.constructor(width * (win.y1 - win.y0));
  for (let y = win.y0, to = 0; y < win.y1; y++, to += width) { const from = (y * w + win.x0) * per; piece.set(a.subarray(from, from + width), to); }
  return piece;
}
// Puts the part of a window's piece that lies in `box` back into the map.
export function putBack(into, n, win, piece, box = win, per = 1) {
  const {w} = dims(n), row = win.x1 - win.x0;
  for (let y = box.y0; y < box.y1; y++) {
    const from = ((y - win.y0) * row + box.x0 - win.x0) * per;
    into.set(piece.subarray(from, from + (box.x1 - box.x0) * per), (y * w + box.x0) * per);
  }
}
// A box in tiles of at most `size` cells.
export function tiles(box, size) {
  const out = [];
  for (let y = box.y0; y < box.y1; y = Math.min(box.y1, (Math.floor(y / size) + 1) * size))
    for (let x = box.x0; x < box.x1; x = Math.min(box.x1, (Math.floor(x / size) + 1) * size))
      out.push({x0: x, y0: y, x1: Math.min(box.x1, (Math.floor(x / size) + 1) * size), y1: Math.min(box.y1, (Math.floor(y / size) + 1) * size)});
  return out;
}
