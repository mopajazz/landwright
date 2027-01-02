// Grid dimensions. A world is w cells wide and h cells tall; cell (x, y) is
// index y * w + x. Modules take a size as either a number (a square grid,
// as older worlds and many tests use) or {w, h}.
export function dims(size) {
  if (typeof size === 'number') return {w: size, h: size};
  if (size && Number.isInteger(size.w) && Number.isInteger(size.h)) return {w: size.w, h: size.h};
  throw new RangeError('Invalid grid size');
}
// A grid can be a part of a larger one, or lie somewhere in a world: x and y are
// where its first cell lies, as patterns (grass, rock, tree crowns) count it.
export const origin = size => ({x: size.x || 0, y: size.y || 0});
// The three maps a new world can be. Wide and Tall are the square with more map beside
// it, so brushes, woods and hills measure the same on all three. The terrain picture
// (landscape.mjs) is laid in tiles of 17 cells, so a side is a multiple of 17, plus 1.
export const CANVASES={square:{w:256,h:256},wide:{w:375,h:256},tall:{w:256,h:375}};
export function canvasShape(size) {
  const {w, h} = dims(size);
  return Object.keys(CANVASES).find(name => CANVASES[name].w === w && CANVASES[name].h === h) ?? null;
}
// Earlier worlds were up to 512 cells wide, and 769 for a few days when the map could
// grow; those still open.
export const WIDEST=769;
