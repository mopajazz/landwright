// Nobody has to know what a pixel or a grid is to make a map.
import './support/app-modules.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
const {TOURS} = await import('../app/lw/tours.mjs');
const {renderWorldMenu} = await import('../app/lw/library-view.mjs');
const SIZES = /\b\d+K\b|\d+ [×x] \d+|\bpixels?\b|\bgrid size\b/i;

test('neither the tours nor the page speak of map sizes', async () => {
  for (const tour of TOURS) for (const step of tour.steps) assert.doesNotMatch(`${step.title} ${step.body}`, SIZES, `${tour.id}: ${step.title}`);
  const page = new JSDOM(await readFile(new URL('../app/studio.html', import.meta.url), 'utf8')).window.document;
  page.querySelectorAll('script,style').forEach(e => e.remove());
  assert.doesNotMatch(page.body.textContent, SIZES);
});

test('downloads are offered by what they are good for', () => {
  const {document} = new JSDOM('<div id="menu"></div>').window, menu = document.getElementById('menu');
  renderWorldMenu(menu, {id: 'a', name: 'A', size: 256, width: 256, height: 181}, {current: false}, {});
  assert.doesNotMatch(menu.textContent, SIZES); assert.match(menu.textContent, /Large map imageto print on a page/);
});
