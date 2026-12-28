import test from 'node:test';
import assert from 'node:assert/strict';
import './support/app-modules.mjs';
import {inflateSync} from 'node:zlib';
const {encodeHeightmap16, decodeHeightmap16, heightmapSize}=await import('../app/lw/heightmap.mjs');

test('heightmap is a grayscale 16-bit PNG with big-endian samples and a rectangular round trip', async () => {
  const heights = Float32Array.from({length: 256 * 256}, (_, i) => i / 257);
  const png = await encodeHeightmap16({size: 256, heights});
  const data = Buffer.from(await png.arrayBuffer());
  assert.equal(data.toString('hex', 0, 8), '89504e470d0a1a0a');
  assert.deepEqual([...data.subarray(24, 29)], [16, 0, 0, 0, 0]);
  const scanlines = inflateSync(data.subarray(41, 41 + data.readUInt32BE(33)));
  for (let i = 0; i < heights.length; i++) {
    assert.equal(scanlines.readUInt16BE(i * 2 + Math.floor(i / 256) + 1), i);
  }
  const rect = heights.slice(0, 128 * 192);
  const decoded = await decodeHeightmap16(await encodeHeightmap16({width: 128, height: 192, heights: rect}));
  assert.equal(decoded.width, 128);
  assert.equal(decoded.height, 192);
  assert.deepEqual(decoded.heights, rect);
  data[50] ^= 1;
  await assert.rejects(decodeHeightmap16(new Blob([data])), /PNG/);
});

test('heightmaps keep supported dimensions and scale oversized sources proportionally', () => {
  assert.deepEqual(heightmapSize(192,128), {width:192,height:128});
  assert.deepEqual(heightmapSize(160,160), {width:160,height:160});
  assert.deepEqual(heightmapSize(2048,1024), {width:512,height:256});
  assert.deepEqual(heightmapSize(512,1024), {width:256,height:512});
});

test('16-bit imports reverse all five PNG predictors across multiple IDAT chunks', async () => {
  // Independent 16×16 grayscale fixture. Sample i is i*251, filter = row % 5.
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAABAAAAAQEAAAAABqCHz+AAAAEUlEQVR4nGNgYGD4zfiN6SPzG5bnrOTLmy0AAADPSURBVI/Y7rLf4LjMeY7rJPcRnv28u/i2MvJvYPyNDzIJbMAPmRUecF4DQY5rHGHYIAvcChxWMfgV+GcHpAUmBsUEh4cEhfqGeYQ7R9hFWkaZROvHaMWqMsYpoKjHdCT/BmSIxZHuEhBH4oIsAlgch2wRw5wHc2/Puzb/4oIzC48vOrR475IdSzcvW7d85YolK+evmrV6KuOaCWSHJMTZzLkXsIcgRxgeR6I4+HXAG++3bu8c39t8MP9o9En3s8YX5a9y3yS/i/zg/8n1ixUAlmLeECls+z4AAAAASUVORK5CYII=', 'base64');
  const decoded = await decodeHeightmap16(new Blob([png]));
  assert.deepEqual(decoded.heights, Float32Array.from({length:256}, (_,i) => i*251/257));
  await assert.rejects(decodeHeightmap16(new Blob([png.subarray(0,-12)])), /Incomplete/);
});

test('reducing a large 16-bit grid averages its source heights without quantization', async () => {
  const heights = Float32Array.from({length: 1024*32}, (_,i) => (i%2 + Math.floor(i/1024)%2*2)/257);
  const png = await encodeHeightmap16({width:1024, height:32, heights});
  const reduced = await decodeHeightmap16(png);
  assert.equal(reduced.width, 512);
  assert.equal(reduced.height, 16);
  assert.ok(reduced.heights.every(h => h === Math.fround(1.5/257)));
});
