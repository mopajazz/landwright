// Studio's trees. They come from the same seeds and the same pictures as
// Pocket's (pocket-forest.mjs, pocket-crowns.mjs). This decides where they may
// stand on a Studio map, and draws them seen from above: the flat map, pictures
// to share, and the small preview. In 3D gpu-woods.mjs stands them up.
import {dims} from 'lw/grid.mjs';
import {grow, join, whole} from 'lw/windows.mjs';
import {createCrowns, CROWN, FIR_FOOT} from 'lw/pocket-crowns.mjs';
import {createForest, mapBeds, noise, PLANT, DETAIL, SUN, TREE, FIR, SHRUB} from 'lw/pocket-forest.mjs';

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const FAINT = .04; // the rim a soft brush leaves grows nothing, or a wood sheds specks
const REACH = 6; // how far away the shape of the ground still matters to a tree
const TALL = 6; // the furthest from its own cell that any part of a tree is drawn
// Leaves from the cool to the sunny end of each kind.
export const LEAVES = {[TREE]: [[.20, .31, .17], [.39, .42, .20]], [FIR]: [[.17, .27, .18], [.25, .34, .19]], [SHRUB]: [[.26, .36, .18], [.36, .41, .20]]};
// The floor of a wood, and the shade a tree throws beside it.
const FLOOR = [33, 44, 27, .72], SHADOW = [16, 27, 25, .56];

// Crowns lit from the upper left, kept in a few sizes so that small trees stay
// clean and near ones sharp. Each is made the first time it is needed.
const SIZES = [8, 16, 32, 64, 128], TINTS = 5, DAYS = 5;
export const dayStep = light => clamp(Math.round((light - .58) / .67 * (DAYS - 1)), 0, DAYS - 1);
export function litCrown(shape, side, kind, tint, day) {
  const out = new Uint8ClampedArray(side * side * 4), long = Math.hypot(...SUN), [sx, sy, sz] = [SUN[0] / long, -SUN[1] / long, SUN[2] / long];
  const [cool, warm] = LEAVES[kind], leaf = cool.map((c, i) => c + (warm[i] - c) * tint), glow = .24 + .86 * day;
  for (let y = 0, o = 0; y < side; y++) for (let x = 0; x < side; x++, o += 4) {
    const a = shape[o + 3] / 255, alpha = ease(.18, .72, a);
    if (!alpha) continue;
    const fx = shape[o] / 127.5 / a - 1, fy = shape[o + 1] / 127.5 / a - 1, bright = shape[o + 2] / 255 / a;
    const lit = Math.max(0, (fx * sx + fy * sy + Math.sqrt(Math.max(0, 1 - fx * fx - fy * fy)) * sz + .32) / 1.32);
    const strength = (.30 + .85 * bright) * (.50 + 1.25 * lit) * (1 - .30 * ease(.30, .95, (y + .5) / side)) * glow, sky = 1 - lit;
    out[o] = 255 * (leaf[0] * strength + .018 * sky);
    out[o + 1] = 255 * (leaf[1] * strength + .034 * sky);
    out[o + 2] = 255 * (leaf[2] * strength + .036 * sky);
    out[o + 3] = 255 * alpha;
  }
  return out;
}
export function createCrownPictures(canvas) {
  const crowns = createCrowns(), count = crowns.count, shapes = new Map(), rows = new Map();
  let drawn = 0;
  // Half the size again, until it fits. The colours are already multiplied by
  // how much of a dot is covered, so averages come out right.
  function shape(size, picture) {
    const key = size * 100 + picture;
    if (shapes.has(key)) return shapes.get(key);
    const from = size * 2;
    let made;
    if (size === CROWN.side) { ready(picture + 1); made = crowns.pixels.subarray(picture * size * size * 4, (picture + 1) * size * size * 4); }
    else {
      const big = shape(from, picture); made = new Uint8Array(size * size * 4);
      for (let y = 0, o = 0; y < size; y++) for (let x = 0; x < size; x++) for (let c = 0; c < 4; c++, o++) {
        const i = (2 * y * from + 2 * x) * 4 + c;
        made[o] = (big[i] + big[i + 4] + big[i + from * 4] + big[i + from * 4 + 4] + 2) >> 2;
      }
    }
    shapes.set(key, made);
    return made;
  }
  function ready(until = count) { while (drawn < until) crowns.draw(drawn++); }
  return {
    count, side: CROWN.side,
    get pixels() { ready(); return crowns.pixels; },
    // The crown as a square in a wider picture, big enough to be drawn `wide` dots across.
    lit(picture, kind, tint, day, wide) {
      const size = SIZES.find(s => s >= wide * .8) ?? SIZES.at(-1), t = Math.min(TINTS - 1, Math.floor(tint * TINTS)), key = [size, kind, t, day].join();
      let row = rows.get(key);
      if (!row) {
        const sheet = canvas(); sheet.width = size * count; sheet.height = size;
        rows.set(key, row = {sheet, context: sheet.getContext('2d'), has: new Uint8Array(count), size});
      }
      if (!row.has[picture]) {
        row.has[picture] = 1;
        const image = row.context.createImageData(size, size);
        image.data.set(litCrown(shape(size, picture), size, kind, (t + .5) / TINTS, .53 + day * .155));
        row.context.putImageData(image, picture * size, 0);
      }
      return row;
    }
  };
}

export function createWoods(n, crowns, canvas = () => document.createElement('canvas')) {
  const {w, h} = dims(n), cells = w * h, beds = mapBeds(n), forest = createForest(beds, n);
  const PER = Math.max(w, h) <= 256 ? 6 : 4; // dots per cell of the picture kept of all crowns
  let stamp = 0, ground = null, cover = null, daylight = null, picture = null, stale = null, relit = null;

  // What the trees need to know of a cell: its height, how much grows there, how
  // steep it is and how sheltered. Trees thin out toward bare slopes.
  function survey({heights, density, allowed, light}, box) {
    for (let y = box.y0; y < box.y1; y++) for (let x = box.x0; x < box.x1; x++) {
      const i = y * w + x, z = heights[i], r = Math.min(REACH, x, w - 1 - x, y, h - 1 - y);
      const dx = (heights[x < w - 1 ? i + 1 : i] - heights[x ? i - 1 : i]) * .1625, dy = (heights[y < h - 1 ? i + w : i] - heights[y ? i - w : i]) * .1625, slope = Math.hypot(dx, dy);
      const hollow = clamp(.5 + ((heights[i - r] + heights[i + r] + heights[i - r * w] + heights[i + r * w]) * .25 - z) * .049);
      const grove = density[i] ? .7 * noise(x / 13 + 20, y / 13 + 25) + .3 * noise(x / 4 + 90, y / 4 + 120) : 0;
      ground[4 * i] = z; ground[4 * i + 3] = slope;
      // Trees are wider than a cell, so few of them already fill a wood: the
      // curve keeps the low end of the Density dial open.
      ground[4 * i + 2] = allowed[i] && density[i] > FAINT ? density[i] ** 1.8 * clamp(.55 + .7 * grove + .2 * hollow) * clamp(1.21 - .5 * slope) : 0;
      cover[4 * i + 3] = 255 * clamp(.4 + .55 * hollow + .34 * grove - .32 * slope);
      if (dayStep(light[i]) !== dayStep(daylight[i])) relit = join(relit, {x0: x, y0: y, x1: x + 1, y1: y + 1});
      daylight[i] = light[i];
    }
  }
  // Deep in a wood the crowns close up into one canopy.
  let looks = null;
  const sizeOf = p => { const at = p * PLANT * 4 + 13; return forest.data[p * PLANT + 2] * (looks[at] === SHRUB ? 1 : 1 + .24 * looks[at + 2] / 255); };
  const lightAt = p => daylight[clamp(Math.round(forest.data[p * PLANT + 1]), 0, h - 1) * w + clamp(Math.round(forest.data[p * PLANT]), 0, w - 1)];

  // Draws every tree that reaches into `box` on a canvas where a cell is `per`
  // dots wide and the map's corner lies at x, y. The tallest come last.
  function paint(context, box, per, x = 0, y = 0) {
    const {data} = forest, bytes = looks, found = [];
    beds.forEach((bed, b) => {
      if (bed.x0 > box.x1 + TALL || bed.x1 < box.x0 - TALL || bed.y0 > box.y1 + TALL || bed.y1 < box.y0 - TALL) return;
      for (let p = forest.start[b]; p < forest.end[b]; p++) {
        const px = data[p * PLANT] + .5, py = data[p * PLANT + 1] + .5, s = sizeOf(p);
        if (px + s > box.x0 && px - s < box.x1 && py + s > box.y0 && py - s < box.y1) found.push(p);
      }
    });
    const top = new Float32Array(found.length), order = found.map((p, i) => { const kind = bytes[p * PLANT * 4 + 13]; top[i] = sizeOf(p) * (kind === TREE ? .47 : kind === FIR ? .52 : .1); return i; });
    order.sort((a, b) => top[a] - top[b] || found[a] - found[b]);
    for (const i of order) {
      const p = found[i], at = p * PLANT * 4 + 12, kind = bytes[at + 1], s = sizeOf(p) * per;
      const look = bytes[at] & 127, row = crowns.lit(look, kind, bytes[at + 2] / 255, dayStep(lightAt(p)), s);
      // Seen from above a fir is short, and a bush spreads.
      const wide = kind === SHRUB ? s * 1.2 : s, tall = kind === FIR ? s * .64 : kind === SHRUB ? s * .95 : s;
      const cx = x + (data[p * PLANT] + .5) * per, cy = y + (data[p * PLANT + 1] + .5) * per - (kind === FIR ? (FIR_FOOT - .5) * tall : 0);
      context.drawImage(row.sheet, look * row.size, 0, row.size, row.size, cx - wide / 2, cy - tall / 2, wide, tall);
    }
  }

  return {
    n, per: PER, paint,
    get count() { return forest.count; },
    // Another number whenever the crowns look different.
    get stamp() { return stamp; },
    // Brings the trees up to date where the map changed in `box`. Returns where
    // their shade differs now, or null. A map without trees costs nothing.
    update(scene, box) {
      if (!ground) {
        let any = false;
        for (let y = box.y0; y < box.y1 && !any; y++) for (let i = y * w + box.x0, end = y * w + box.x1; i < end; i++) if (scene.density[i] > FAINT && scene.allowed[i]) { any = true; break; }
        if (!any) return null;
        ground = new Float32Array(4 * cells); cover = new Uint8Array(4 * cells); daylight = new Float32Array(cells);
        box = whole(n);
      }
      const area = grow(box, REACH, n);
      relit = null;
      survey(scene, area);
      const c = forest.grow(ground, cover, scene.sea, {x0: area.x0, y0: area.y0, x1: area.x1 - 1, y1: area.y1 - 1});
      looks = forest.bytes;
      const changed = c && {x0: c.x0, y0: c.y0, x1: c.x1 + 1, y1: c.y1 + 1};
      // Trees that stay may still stand in another light.
      const redraw = join(changed, forest.count ? relit : null);
      if (redraw) { stale = join(stale, grow(redraw, TALL, n)); stamp++; }
      return changed;
    },
    // Shade and forest floor of an area, to lay over the ground: DETAIL dots a cell.
    shade(area) {
      const width = (area.x1 - area.x0) * DETAIL, height = (area.y1 - area.y0) * DETAIL, data = new Uint8ClampedArray(width * height * 4);
      for (let y = 0, o = 0; y < height; y++) for (let x = 0, k = ((area.y0 * DETAIL + y) * forest.wide + area.x0 * DETAIL) * 2; x < width; x++, k += 2, o += 4) {
        const floor = forest.shade[k + 1] / 255 * FLOOR[3], dark = forest.shade[k] / 255 * SHADOW[3], alpha = dark + floor * (1 - dark);
        if (!alpha) continue;
        for (let c = 0; c < 3; c++) data[o + c] = (SHADOW[c] * dark + FLOOR[c] * floor * (1 - dark)) / alpha;
        data[o + 3] = 255 * alpha;
      }
      return {width, height, data};
    },
    // All crowns in one picture, PER dots a cell, for views where trees are small.
    picture() {
      if (!picture) { picture = canvas(); picture.width = w * PER; picture.height = h * PER; stale = whole(n); }
      if (stale) {
        const box = stale, context = picture.getContext('2d'), at = [box.x0 * PER, box.y0 * PER, (box.x1 - box.x0) * PER, (box.y1 - box.y0) * PER];
        stale = null;
        context.save(); context.beginPath(); context.rect(...at); context.clip(); context.clearRect(...at);
        paint(context, box, PER);
        context.restore();
      }
      return picture;
    },
    // Every tree for the graphics card: x, y, size, height of its root, how it
    // looks (four bytes), and the light on it.
    standing(rootHeight) {
      const {data, count} = forest, out = new Float32Array(count * 6), four = new Uint32Array(out.buffer), words = data && new Uint32Array(data.buffer);
      for (let p = 0; p < count; p++) {
        const from = p * PLANT, to = p * 6;
        out[to] = data[from]; out[to + 1] = data[from + 1]; out[to + 2] = sizeOf(p); out[to + 3] = rootHeight(data[from], data[from + 1]);
        four[to + 4] = words[from + 3]; out[to + 5] = lightAt(p);
      }
      return {data: out, count};
    }
  };
}
