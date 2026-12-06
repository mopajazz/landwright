import {dims} from './grid.mjs?v=2.18.6';
// Each ground material has one "character" dial: how its texture is drawn, not
// where it goes. The dial is painted per cell (one shared byte), so one hillside
// can be smooth bedrock and the next shattered. 128 is the material's ordinary
// look, which is what every world drew before the dial existed.
export const NEUTRAL_CHARACTER = 128;
export const MATERIAL_CHARACTER = Object.freeze({
  1: {name: 'Growth', low: 'Trimmed', high: 'Wild'},
  6: {name: 'Clods', low: 'Fine tilth', high: 'Clodded'},
  7: {name: 'Drying', low: 'Wet & smooth', high: 'Cracked'},
  3: {name: 'Fractures', low: 'Smooth', high: 'Shattered'},
  8: {name: 'Busyness', low: 'Sparse', high: 'Busy'},
  9: {name: 'Wetness', low: 'Firm', high: 'Puddled'},
  2: {name: 'Ripples', low: 'Flat', high: 'Rippled'},
  5: {name: 'Depth', low: 'Thin dusting', high: 'Deep drift'},
  10: {name: 'Cover', low: 'Patchy', high: 'Lush'},
  11: {name: 'Heat', low: 'Cooling crust', high: 'Molten'},
  12: {name: 'Foliation', low: 'Massive', high: 'Veined'}
});

export const characterByte = percent => Math.round(Math.max(0, Math.min(100, percent)) / 100 * 255);

// One brush sample. `weight` is the brush weight already scaled by Opacity.
// The dial reaches its full value at half coverage, so a soft brush edge feathers
// the character instead of leaving a hard ring. Erasing eases back to neutral.
export function applyCharacter(field, i, {target, weight, initial = null, erase = false}) {
  const start = initial ? initial[i] : field[i];
  const goal = erase ? NEUTRAL_CHARACTER : target;
  const t = Math.min(1, Math.max(0, weight) * 2);
  field[i] = Math.round(start + (goal - start) * t);
}

const invalid = () => { throw new Error('Invalid project'); };
export function encodeCharacter(field) {
  if (field.every(v => v === NEUTRAL_CHARACTER)) return '';
  const parts = [];
  for (let offset = 0; offset < field.length; offset += 8192) parts.push(String.fromCharCode(...field.subarray(offset, offset + 8192)));
  return btoa(parts.join(''));
}
export function decodeCharacter(encoded, n) {
  const {w, h} = dims(n), cells = w * h;
  if (encoded === undefined || encoded === '') return new Uint8Array(cells).fill(NEUTRAL_CHARACTER);
  if (typeof encoded !== 'string' || encoded.length !== 4 * Math.ceil(cells / 3) || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) invalid();
  let binary;
  try { binary = atob(encoded); } catch { invalid(); }
  if (binary.length !== cells || btoa(binary) !== encoded) invalid();
  return Uint8Array.from(binary, c => c.charCodeAt(0));
}
