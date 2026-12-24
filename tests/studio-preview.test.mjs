// The small picture in the side panel: the sea has no edge there either.
import './support/app-modules.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
const {createTerrainPreview} = await import('../app/lw/preview3d.mjs');

function drawn(scene) {
  const calls = [], state = {}, timers = [];
  const context = new Proxy(state, {
    get: (o, k) => k in o ? o[k] : k === 'getImageData' ? (x, y, a, b) => ({data: new Uint8ClampedArray(a * b * 4)}) : k === 'createRadialGradient' ? () => ({addColorStop() {}})
      : (...args) => { calls.push({call: k, args, fill: o.fillStyle, over: o.globalCompositeOperation}); },
    set: (o, k, v) => { o[k] = v; return true; }
  });
  const document = {defaultView: {devicePixelRatio: 1}, createElement: () => ({width: 0, height: 0, getContext: () => context})};
  const canvas = {ownerDocument: document, isConnected: true, clientWidth: 220, clientHeight: 150, width: 0, height: 0, getContext: () => context, classList: {add() {}, remove() {}}, addEventListener() {}};
  createTerrainPreview(canvas, {scene: () => ({n: 32, heights: new Float32Array(32 * 32).fill(80), sea: 62, layers: [], ...scene}), later: fn => timers.push(fn)}).schedule();
  timers.shift()();
  return {calls, state};
}
const whole = c => c.call === 'fillRect' && c.args.join() === '0,0,220,150';

test('in 3D the sea fills the picture behind the land', () => {
  const {calls, state} = drawn({around: [40, 74, 82]}), fill = calls.filter(whole);
  assert.equal(fill.length, 1);
  assert.equal(fill[0].fill, 'rgb(40,74,82)'); assert.equal(fill[0].over, 'destination-over');
  assert.equal(state.globalCompositeOperation, 'source-over', 'the next picture is drawn as usual');
});

test('from above the sea fills the picture, without a frame around the map', () => {
  const {calls} = drawn({around: [40, 74, 82], top: true});
  assert.equal(calls.filter(whole)[0]?.fill, 'rgb(40,74,82)');
  assert.ok(!calls.some(c => c.call === 'strokeRect'));
});
