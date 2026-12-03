// Grid dimensions. A world is w cells wide and h cells tall; cell (x, y) is
// index y * w + x. Modules take a size as either a number (a square grid,
// as older worlds and many tests use) or {w, h}.
export function dims(size) {
  if (typeof size === 'number') return {w: size, h: size};
  if (size && Number.isInteger(size.w) && Number.isInteger(size.h)) return {w: size.w, h: size.h};
  throw new RangeError('Invalid grid size');
}
