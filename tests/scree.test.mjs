import test from 'node:test';
import assert from 'node:assert/strict';
import './support/app-modules.mjs';
const {renderEarthen, screeDeposit}=await import('../app/lw/earthen.mjs');
const {MATERIAL_IDS}=await import('../app/lw/material-paint.mjs');

const C = MATERIAL_IDS.length, SCREE = MATERIAL_IDS.indexOf(8);
// A world painted entirely with Scree, rendered at four pixels per cell as the map does.
function render(w, h, heightAt = () => 120) {
  const n = {w, h}, cells = w * h, weights = new Uint8Array(cells * C), heights = new Float32Array(cells);
  for (let i = 0; i < cells; i++) { weights[i * C + SCREE] = 255; heights[i] = heightAt(i % w, Math.floor(i / w)); }
  const baseColors = new Uint8ClampedArray(cells * 4);
  for (let i = 0; i < cells; i++) baseColors.set([145, 137, 121, 255], i * 4);
  return renderEarthen({n: w === h ? w : n, scale: 4, sea: 20, heights, baseColors, paintAlpha: new Float32Array(cells).fill(1), weights});
}
const px = (r, x, y) => { const o = (y * r.width + x) * 4; return [r.data[o], r.data[o + 1], r.data[o + 2]]; };
function windowDiff(r, ax, ay, bx, by, size) {
  let sum = 0;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const a = px(r, ax + x, ay + y), b = px(r, bx + x, by + y);
    sum += Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
  }
  return sum / (size * size * 3);
}

test('scree does not repeat at the old 32-cell atlas period or anywhere else nearby', () => {
  const r = render(96, 96), size = 64; // 16 cells of pixels
  const shifted = windowDiff(r, 0, 0, 128, 0, size), down = windowDiff(r, 0, 0, 0, 128, size), diagonal = windowDiff(r, 0, 0, 128, 128, size);
  for (const d of [shifted, down, diagonal]) assert.ok(d > 12, `windows 32 cells apart differ (mean ${d.toFixed(1)})`);
  for (const step of [4, 8, 16, 24, 40, 48, 64]) assert.ok(windowDiff(r, 0, 0, step * 4, 0, size) > 12, `no repeat ${step} cells across`);
});

test('scree is anchored to world cells: the same place looks the same in a larger world', () => {
  const small = render(40, 40), large = render(72, 56);
  let differing = 0;
  for (let y = 0; y < 34 * 4; y++) for (let x = 0; x < 34 * 4; x++) {
    const a = px(small, x, y), b = px(large, x, y);
    if (a.some((v, k) => Math.abs(v - b[k]) > 1)) differing++;
  }
  assert.equal(differing, 0);
  const again = render(40, 40);
  assert.deepEqual([...again.data], [...small.data], 'and redraws identically');
});

test('scree has stones of many tones, dark grit between them, and pockets of bare ground', () => {
  const r = render(64, 64), tones = new Set();
  let grit = 0, green = 0, total = 0;
  for (let i = 0; i < r.data.length; i += 4) {
    const [red, g, b] = [r.data[i], r.data[i + 1], r.data[i + 2]];
    tones.add(Math.round((red + g + b) / 12));
    if (red + g + b < 300) grit++;
    if (g > red + 12 && g > b + 25) green++;
    total++;
  }
  assert.ok(tones.size > 25, 'varied stone tones');
  assert.ok(grit / total > .1 && grit / total < .6, `grit between stones ${(100 * grit / total).toFixed(0)}%`);
  assert.ok(green / total > .02 && green / total < .35, `pockets of ground ${(100 * green / total).toFixed(0)}%`);
});

// Correlation of the deposit with itself `lag` cells along (dx, dy).
function correlation(heights, w, h, lag, dx, dy) {
  const values = [], pairs = [];
  for (let y = 30; y < h - 30; y++) for (let x = 30; x < w - 30; x++) pairs.push([screeDeposit(x, y, heights, w, h), screeDeposit(x + dx * lag, y + dy * lag, heights, w, h)]);
  const mean = pairs.reduce((s, [a]) => s + a, 0) / pairs.length;
  let num = 0, den = 0;
  for (const [a, b] of pairs) { num += (a - mean) * (b - mean); den += (a - mean) ** 2; }
  return num / den;
}

test('on a slope the rubble deposit streaks downhill; on flat ground it has no direction', () => {
  const w = 160, h = 160;
  const slope = Float32Array.from({length: w * h}, (_, i) => 40 + (i % w) * 3);   // falls toward the west
  const flat = new Float32Array(w * h).fill(100);
  const along = correlation(slope, w, h, 6, 1, 0), across = correlation(slope, w, h, 6, 0, 1);
  assert.ok(along > across + .12, `downhill ${along.toFixed(2)} vs across ${across.toFixed(2)}`);
  const fx = correlation(flat, w, h, 6, 1, 0), fy = correlation(flat, w, h, 6, 0, 1);
  assert.ok(Math.abs(fx - fy) < .08, `flat ground: ${fx.toFixed(2)} vs ${fy.toFixed(2)}`);
});
