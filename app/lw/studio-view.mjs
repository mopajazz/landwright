// How much of Studio's map is in view, and what that means for the brush. As in
// Pocket, a brush stays as big on screen: from afar one drag draws a continent,
// from close by a cove.
//
// `frame` is the part of the map that fills the view at zoom 1, `home` the part
// a map had when it was made.
import {dims} from 'lw/grid.mjs';
import {terrainScale} from 'lw/terrain3d.mjs';
import {WORLD} from 'lw/studio-world.mjs';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fitScale = ({w, h}, W, H) => Math.max(.05, Math.min((W - 70) / w, (H - 96) / h));

// Where the first cell lies on screen, and how many pixels a cell takes.
export function mapView(frame, zoom, pan, W, H) {
  const scale = fitScale(frame, W, H) * zoom;
  return {scale, x: W / 2 - (frame.x + frame.w / 2) * scale + pan.x, y: H / 2 - (frame.y + frame.h / 2) * scale + pan.y - 4};
}
export function holdPan(frame, zoom, pan, W, H) {
  const scale = fitScale(frame, W, H) * zoom, hold = (v, middle) => clamp(v, (middle - WORLD) * scale, middle * scale);
  return {x: hold(pan.x, frame.x + frame.w / 2), y: hold(pan.y, frame.y + frame.h / 2)};
}
export function zoomLimits(frame, W, H) {
  const whole = fitScale({w: WORLD, h: WORLD}, W, H) / fitScale(frame, W, H);
  return {least: Math.min(.4, whole), most: 16 * Math.max(1, Math.max(frame.w, frame.h) / 256)};
}

// How many times more cells a brush covers than when its map opened.
export const timesWider = (scale, home, W, H) => fitScale(home, W, H) / scale;
// Cells from the middle of a brush to its edge. Less would fall between cells.
export const brushReach = (size, times) => clamp(size / 2 * times, 1.2, 170);

// The same for the 3D view, where zoom 1 shows a map as it was made.
export const cameraLimits = size => ({least: Math.min(.5, .95 * (size.hills ?? WORLD) / WORLD), most: 12});
export function cameraOver(rect, size, W, H, {yaw, pitch}) {
  const {w, h} = dims(size), zoom = clamp((size.hills ?? Math.max(w, h)) / Math.max(rect.w, rect.h), cameraLimits(size).least, 1);
  const camera = {yaw, pitch, zoom, panX: 0, panY: 0, size};
  aim(camera, rect.x + rect.w / 2, rect.y + rect.h / 2, W, H);
  return camera;
}
// Puts a place on the map in the middle of the view.
function aim(camera, x, y, W, H) {
  const {w, h} = dims(camera.size), c = Math.cos(camera.yaw), s = Math.sin(camera.yaw), scale = terrainScale(W, H, camera), dx = x - w / 2, dy = y - h / 2;
  camera.panX = -(dx * c - dy * s) * scale; camera.panY = -(dx * s + dy * c) * Math.sin(camera.pitch) * scale;
}
export function holdCamera(camera, W, H) {
  const {w, h} = dims(camera.size), c = Math.cos(camera.yaw), s = Math.sin(camera.yaw), scale = terrainScale(W, H, camera);
  const rx = -(camera.panX || 0) / scale, ry = -(camera.panY || 0) / (Math.sin(camera.pitch) * scale), x = w / 2 + rx * c + ry * s, y = h / 2 - rx * s + ry * c;
  if (x < 0 || y < 0 || x > w || y > h) aim(camera, clamp(x, 0, w), clamp(y, 0, h), W, H);
}
