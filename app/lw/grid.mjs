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
// New worlds are all the same square. Earlier ones were up to 512 cells wide, and
// 769 for a few days when the map could grow; those still open.
export const WIDEST=769;
