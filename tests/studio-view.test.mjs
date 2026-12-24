// What Studio shows of its large map, and how far a brush reaches in it.
import './support/app-modules.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
const {mapView, holdPan, zoomLimits, brushReach, timesWider, cameraOver, cameraLimits, holdCamera} = await import('../app/lw/studio-view.mjs');
const {WORLD, extentOf, gridFor} = await import('../app/lw/studio-world.mjs');
const {projectTerrain} = await import('../app/lw/terrain3d.mjs');
const W = 1200, H = 800, home = {x: 256, y: 256, w: 256, h: 256}, near = (a, b, by = 1e-6) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);

test('a map opens as large as it always did', () => {
  const t = mapView(home, 1, {x: 0, y: 0}, W, H), scale = Math.min((W - 70) / 256, (H - 96) / 256);
  near(t.scale, scale); near(t.x + 256 * scale, (W - 256 * scale) / 2); near(t.y + 256 * scale, (H - 256 * scale) / 2 - 4);
});

test('zooming goes from the whole world to a few cells', () => {
  for (const frame of [home, {x: 128, y: 200, w: 512, h: 300}, {x: 0, y: 0, w: WORLD, h: WORLD}]) {
    const {least, most} = zoomLimits(frame, W, H), far = mapView(frame, least, {x: 0, y: 0}, W, H).scale, close = mapView(frame, most, {x: 0, y: 0}, W, H).scale;
    assert.ok(far * WORLD <= H, 'the whole world fits'); assert.ok(close > 40, 'close enough to place a cell');
  }
});

test('the middle of the view never leaves the world', () => {
  for (const zoom of [.4, 1, 9]) for (const pan of [{x: 1e5, y: 40}, {x: -1e5, y: -1e5}, {x: 12, y: -9}]) {
    const held = holdPan(home, zoom, pan, W, H), t = mapView(home, zoom, held, W, H);
    const x = (W / 2 - t.x) / t.scale, y = (H / 2 - 4 - t.y) / t.scale;
    assert.ok(x >= -1e-6 && x <= WORLD + 1e-6 && y >= -1e-6 && y <= WORLD + 1e-6, JSON.stringify({x, y}));
    if (Math.abs(pan.x) < 100) assert.deepEqual(held, pan);
  }
});

test('a brush keeps its size on screen', () => {
  const scaleAt = zoom => mapView(home, zoom, {x: 0, y: 0}, W, H).scale, cells = zoom => brushReach(24, timesWider(scaleAt(zoom), home, W, H));
  near(cells(1), 12); near(cells(.5), 24); near(cells(4), 3);
  assert.ok(cells(200) >= 1, 'never too small to touch a cell'); assert.ok(brushReach(120, 3) <= 170);
  // An earlier, larger map opens with the brush it always had.
  const large = {x: 128, y: 128, w: 512, h: 512};
  near(brushReach(24, timesWider(mapView(large, 1, {x: 0, y: 0}, W, H).scale, large, W, H)), 12);
});

test('in 3D the camera shows the part of the map in use', () => {
  const size = gridFor(home), angles = {yaw: -.65, pitch: .65}, at = (camera, x, y) => projectTerrain(x, y, 62, W, H, camera);
  const usual = cameraOver(home, size, W, H, angles);
  near(usual.zoom, 1); near(at(usual, 384, 384).x, W / 2, 3); near(at(usual, 384, 384).y, H * .57, 3);
  const wide = {x: 40, y: 300, w: 600, h: 300}, camera = cameraOver(wide, size, W, H, angles);
  for (const [x, y] of [[40, 300], [640, 300], [40, 600], [640, 600]]) { const p = at(camera, x, y); assert.ok(p.x > 0 && p.x < W && p.y > 0 && p.y < H, JSON.stringify(p)); }
  const {least, most} = cameraLimits(size); assert.ok(least <= 256 / WORLD && most === 12);
});

test('in 3D the middle of the view stays within the world too', () => {
  const size = gridFor(home), camera = {...cameraOver(home, size, W, H, {yaw: .4, pitch: .7}), panX: 9e4, panY: -7e4};
  holdCamera(camera, W, H);
  const seen = [0, WORLD].flatMap(x => [0, WORLD].map(y => projectTerrain(x, y, 62, W, H, camera)));
  assert.ok(Math.min(...seen.map(p => p.x)) <= W / 2 + 1 && Math.max(...seen.map(p => p.x)) >= W / 2 - 1);
  assert.ok(Math.min(...seen.map(p => p.y)) <= H * .57 + 1 && Math.max(...seen.map(p => p.y)) >= H * .57 - 1);
  const still = {...cameraOver(home, size, W, H, {yaw: .4, pitch: .7}), panX: 30, panY: -20}, was = {...still};
  holdCamera(still, W, H); near(still.panX, was.panX); near(still.panY, was.panY);
});

test('what there is to see is the home, and land beyond it with some sea around', () => {
  const heights = new Float32Array(WORLD * WORLD).fill(44); heights[300 * WORLD + 100] = 70;
  assert.deepEqual(extentOf({home, heights, sea: 62, beyond: false}), home);
  assert.deepEqual(extentOf({home, heights, sea: 62, beyond: true}), {x: 88, y: 256, w: 424, h: 256});
  heights[5 * WORLD + 760] = 70;
  assert.deepEqual(extentOf({home, heights, sea: 62, beyond: true}), {x: 88, y: 0, w: 681, h: 512});
});
