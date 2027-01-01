// Guided tours: a spotlight on a real control and a small card that walks
// through it. Tours are non-modal, so the editor stays usable underneath and
// every step can be tried as it is read.

const parentOf = selector => doc => doc.querySelector(selector)?.parentElement ?? null;
const labelOf = selector => doc => doc.querySelector(selector)?.closest('label') ?? null;

export const TOURS = [
  {id:'welcome', title:'Welcome', summary:'A one-minute look around the studio.', steps:[
    {title:'Welcome to Landwright', body:'A quick look around: six stops, about a minute. Everything on screen stays live, so try things as you go. Skip whenever you like.'},
    {target:'#tools', title:'Your toolbox', body:'Raise, Lower, Smooth and Flatten shape the ground. River carves water, Land adds or cuts coastline, Path lays tracks and Paint colours the surface. The letter on each tool is its key.'},
    {target:'#map', title:'The map', body:'Drag to use the selected tool. Scroll to zoom, and hold Space and drag to move around. Ctrl+Z (⌘Z on a Mac) undoes a stroke.'},
    {target:parentOf('#mode3d'), title:'2D or 3D', body:'Work from above, or orbit your world in 3D. Every tool works in both.'},
    {target:'#right-panel', title:'World settings', body:'Sea level, the height range, erosion, water and layers live here. The live 3D preview at the top follows every stroke.'},
    {target:'#worlds', title:'Worlds', body:'Every map you make is kept here. New world starts a fresh one, all land or all water.'},
    {target:'#help', title:'More tours', body:'Four short tours live in Help: sculpting, water, paint and sharing. Open them any time.'},
  ]},
  {id:'sculpt', title:'Sculpt the land', summary:'Raise, Lower, Smooth, Flatten, brush size and strength.', steps:[
    {click:'[data-tool="raise"]', target:'[data-tool="raise"]', title:'Raise and Lower', body:'Raise (R) builds land up and Lower (L) digs it down, for as long as you hold the button. Press Shift to do the opposite.'},
    {target:'#size-label', title:'Brush size', body:'W makes the brush bigger and S makes it smaller; add Shift for big steps. Shift + scroll on the map resizes it too.'},
    {target:'#strength-label', title:'Strength', body:'D is weaker and E is stronger. The stronger the brush, the faster the land changes.'},
    {target:'#brush-settings', title:'Brush shape', body:'The pictures show what each brush does: Soft for gentle hills, Sharp for clean edges, Rough for ragged ones, Scattered for loose patches. Square and Straight line work with all four.'},
    {click:'[data-tool="smooth"]', target:'[data-tool="smooth"]', title:'Smooth', body:'Smooth (Q) softens bumps and spikes. Hold it over one spot to smooth it more.'},
    {click:'[data-tool="flatten"]', target:'#target-label', title:'Flatten to a height', body:'Flatten (F) pulls the ground toward the target height. D lowers the target and E raises it. Use [ and ] to adjust how quickly each pass gets there.'},
    {target:labelOf('#height-ceiling'), title:'How high it can go', body:'Highest peak and Seabed floor set how far Raise and Lower can reach. Raise the peak for taller mountains.'},
    {target:'#undo', title:'Undo and redo', body:'Ctrl+Z undoes a stroke and Ctrl+Shift+Z brings it back (⌘ on a Mac).'},
  ], finish:'[data-tool="raise"]'},
  {id:'water', title:'Water and rivers', summary:'Carve rivers, pour water, set the sea.', steps:[
    {click:'[data-tool="river"]', target:'[data-tool="river"]', title:'River', body:'River (V): draw a line in either direction. Blue runs by itself, amber has to dig, and the ripples show which way it will flow. Let go to carve it.'},
    {target:'#follow-terrain-label', title:'Follow terrain', body:'How far the river may leave your line to find lower ground. D keeps it closer, E lets it wander.'},
    {target:'#water-dropper', title:'The droplet', body:'Turn on the droplet, then click the map to pour water; hold to keep pouring. Shift-click drains the spot under the cursor.'},
    {target:'#drain-floodwater', title:'Too much water?', body:'Drain floodwater clears water that pooled where you did not want it. Shift + drag with River dries a stretch.'},
    {target:labelOf('#sea'), title:'Sea level', body:'Raise or lower the sea for the whole world. Coastlines move with it.'},
    {target:'#erosion-level', title:'Erosion', body:'How hard running water wears the ground while you edit: Off, Gentle, Lively or Wild.'},
  ], finish:'[data-tool="raise"]'},
  {id:'paint', title:'Paint and biomes', summary:'Ground materials, forest and biome brushes.', steps:[
    {click:'[data-tool="paint"]', target:'[data-tool="paint"]', title:'Paint', body:'Paint (P) colours the ground without changing its height.'},
    {target:'#palette', title:'Brushes by what you paint', body:'Earth & Sediment, Rock & Stone, Land Cover and Biomes. The one you pick is named above them. Point at a swatch, or Tab to it, to see its name first. Ground texture reacts to slope, shelter and nearby water on its own.'},
    {target:['[data-group="cover"]','#palette'], title:'Land cover and forest', body:'Grass, moss, snow and Forest. Forest paints trees as their own layer, with a density control; the ground colour stays underneath.'},
    {target:['[data-group="biomes"]','#palette'], title:'Biome brushes', body:'Jungle, Volcanic Field, Alpine Tundra and Appalachian Cove paint a mix of ground and trees in one stroke. Appalachian Cove fills sheltered hollows with woodland and leaves ridges rocky.'},
    {target:'#opacity-label', title:'Opacity', body:'Lower opacity builds colour up gradually over several strokes. D and E step it.'},
    {target:['#character-label','#forest-settings','#opacity-label'], title:'A dial for each ground', body:'The next dial belongs to the paint in hand: Growth for grass, Wetness for mud, Ripples for sand, Density for Forest. [ and ] step it.'},
    {target:['#toolkeys','#palette'], title:'Erasing', body:'Hold Shift while you paint to erase.'},
  ], finish:'[data-tool="raise"]'},
  {id:'share', title:'Views, sharing and downloads', summary:'Map styles, posting a picture, and files to keep.', steps:[
    {target:parentOf('[data-view="terrain"]'), title:'Map styles', body:'Terrain, Heightmap, Biomes and Parchment, an inked style with its own brushes.'},
    {target:'#preview3d-wrap', title:'Live 3D preview', body:'Drag it to turn the world. Open 3D switches the whole workspace.'},
    {target:'#share', title:'Share', body:'Makes a picture of what you see, the flat map or your 3D view. Pick a site and the picture is copied for you to paste into your post.'},
    {target:'#download', title:'Download', body:'Saves the map as a picture, a PDF page to print, or a heightmap for other programs.'},
    {target:'#worlds', title:'Artwork and backups', body:'In Worlds, each world’s menu downloads a map image (small to extra large), a heightmap, or a backup file.'},
    {target:['#save-badge','#save-status'], title:'Saving', body:'Your work saves in this browser as you go. Download a backup file from Worlds to keep a copy anywhere else.'},
  ]},
];

const KEY = 'landwright-tours';

function readProgress(storage) {
  try { const v = JSON.parse(storage?.getItem(KEY) ?? '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; }
}

export function createTours(doc, {storage = null, tours = TOURS} = {}) {
  const win = doc.defaultView;
  let progress = readProgress(storage), tour = null, index = 0, onEnd = null;
  const save = () => { try { storage?.setItem(KEY, JSON.stringify(progress)); } catch {} };

  const layer = doc.createElement('div');
  layer.className = 'tour-layer';
  layer.hidden = true;
  layer.innerHTML = `<div class="tour-spot" aria-hidden="true"></div>
<section class="tour-card" role="dialog" aria-modal="false" aria-labelledby="tour-title" aria-describedby="tour-body" tabindex="-1">
<p class="tour-count" id="tour-count"></p><h2 id="tour-title"></h2><p id="tour-body"></p>
<div class="tour-dots" aria-hidden="true"></div>
<div class="tour-actions"><button type="button" data-tour="skip">Skip tour</button><span class="tour-gap"></span><button type="button" data-tour="back">Back</button><button type="button" class="primary" data-tour="next">Next</button></div>
</section>`;
  doc.body.append(layer);
  const spot = layer.querySelector('.tour-spot'), card = layer.querySelector('.tour-card');
  const q = sel => layer.querySelector(sel);

  const layoutAvailable = () => (doc.documentElement.getBoundingClientRect?.().width ?? 0) > 0;
  // Elements with display:contents have no box; measure their children instead.
  function rectOf(el) {
    if (win.getComputedStyle?.(el)?.display !== 'contents') return el.getBoundingClientRect();
    const rects = [...el.children].map(rectOf).filter(r => r.width && r.height);
    if (!rects.length) return {left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0};
    const left = Math.min(...rects.map(r => r.left)), top = Math.min(...rects.map(r => r.top));
    const right = Math.max(...rects.map(r => r.right)), bottom = Math.max(...rects.map(r => r.bottom));
    return {left, top, right, bottom, width: right - left, height: bottom - top};
  }
  function shown(el) {
    if (!el?.isConnected || el.closest('[hidden]')) return false;
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      const style = win.getComputedStyle?.(e);
      if (style && (style.display === 'none' || style.visibility === 'hidden')) return false;
    }
    if (!layoutAvailable()) return true;
    const r = rectOf(el);
    return r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0 && r.top < win.innerHeight && r.left < win.innerWidth;
  }
  // A target is a selector, a function of the document, or a list of either: the first one on screen wins.
  const resolveOne = target => !target ? null : typeof target === 'function' ? target(doc) : doc.querySelector(target);
  // With nothing in the list on screen, prefer one a drawer can reveal.
  const revealable = el => DRAWERS.some(d => el?.closest?.(d.within) && shown(doc.getElementById(d.toggle)));
  function resolve(target) {
    if (!Array.isArray(target)) return resolveOne(target);
    const found = target.map(resolveOne);
    return found.find(shown) ?? found.find(revealable) ?? found[0];
  }

  // Narrow layouts tuck tool settings into a flyout and the world panel behind a toggle.
  // When a step points inside one, open it for that step and close it again afterwards.
  const DRAWERS = [
    {within: '#tool-settings', toggle: 'rail-settings'},
    {within: '#right-panel', toggle: 'panel-toggle'},
  ];
  const opened = new Set();
  function syncDrawers(el) {
    for (const d of DRAWERS) {
      const button = doc.getElementById(d.toggle);
      const want = !!el?.closest?.(d.within) && button && shown(button);
      if (want && button.getAttribute('aria-expanded') === 'false') { button.click(); opened.add(d.toggle); }
      else if (!want && opened.has(d.toggle)) {
        opened.delete(d.toggle);
        if (button?.getAttribute('aria-expanded') === 'true') button.click();
      }
    }
  }

  function place() {
    if (!tour) return;
    const step = tour.steps[index], el = resolve(step.target), target = el && shown(el) ? el : null;
    layer.classList.toggle('centered', !target);
    if (!layoutAvailable()) return;
    const vw = win.innerWidth, vh = win.innerHeight, m = 12;
    if (target) {
      const r = rectOf(target), pad = 6;
      Object.assign(spot.style, {left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + pad * 2 + 'px', height: r.height + pad * 2 + 'px'});
      spot.hidden = false;
      const cw = card.offsetWidth, ch = card.offsetHeight;
      if (vw <= 600) { Object.assign(card.style, {left: '', top: ''}); card.classList.add('docked'); card.classList.toggle('docked-top', r.top + r.height / 2 > vh / 2); return; }
      card.classList.remove('docked', 'docked-top');
      const options = [
        [r.left, r.bottom + pad + m], [r.left, r.top - pad - m - ch],
        [r.right + pad + m, r.top], [r.left - pad - m - cw, r.top],
      ];
      const fits = ([x, y]) => y >= 8 && y + ch <= vh - 8 && x + cw >= 8 && x <= vw - 8 && (x >= 8 || x + cw <= vw - 8);
      // A target too big to sit beside (the map, a whole panel): dock the card inside its bottom-left corner.
      let [x, y] = options.find(([x, y]) => fits([Math.max(8, Math.min(x, vw - cw - 8)), y])) ?? [r.left + 16, r.bottom - ch - 16];
      x = Math.max(8, Math.min(x, vw - cw - 8)); y = Math.max(8, Math.min(y, vh - ch - 8));
      Object.assign(card.style, {left: x + 'px', top: y + 'px'});
    } else {
      spot.hidden = true;
      card.classList.remove('docked', 'docked-top');
      Object.assign(card.style, {left: '', top: ''});
    }
  }

  function show() {
    const step = tour.steps[index];
    if (step.click) doc.querySelector(step.click)?.click();
    let el = resolve(step.target);
    syncDrawers(el);
    if (el && shown(el) === false && layoutAvailable()) el.scrollIntoView?.({block: 'nearest', inline: 'nearest'});
    q('#tour-count').textContent = `${tour.title} · ${index + 1} of ${tour.steps.length}`;
    q('#tour-title').textContent = step.title;
    q('#tour-body').textContent = step.body;
    q('.tour-dots').innerHTML = tour.steps.map((_, i) => `<i class="${i === index ? 'on' : i < index ? 'past' : ''}"></i>`).join('');
    q('[data-tour="back"]').hidden = index === 0;
    const last = index === tour.steps.length - 1;
    q('[data-tour="next"]').textContent = last ? 'Done' : 'Next';
    q('[data-tour="skip"]').hidden = last;
    layer.hidden = false;
    layer.dataset.tour = tour.id;
    layer.dataset.step = String(index);
    place();
    // Layout can shift after a tool switch or flyout opens; place again once it settles.
    win.requestAnimationFrame?.(() => win.requestAnimationFrame?.(place));
    card.focus?.({preventScroll: true});
  }

  function end(completed) {
    if (!tour) return;
    const t = tour;
    progress[t.id] = completed ? 'done' : (progress[t.id] === 'done' ? 'done' : 'skipped');
    save();
    syncDrawers(null);
    if (t.finish) doc.querySelector(t.finish)?.click();
    tour = null;
    layer.hidden = true;
    delete layer.dataset.tour;
    delete layer.dataset.step;
    renderLists();
    onEnd?.(t.id, completed);
  }

  q('[data-tour="next"]').onclick = () => index < tour.steps.length - 1 ? (index++, show()) : end(true);
  q('[data-tour="back"]').onclick = () => { if (index > 0) { index--; show(); } };
  q('[data-tour="skip"]').onclick = () => end(false);
  card.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(false); }
    else if (e.key === 'ArrowRight' && e.target === card) { e.preventDefault(); q('[data-tour="next"]').click(); }
    else if (e.key === 'ArrowLeft' && e.target === card) { e.preventDefault(); q('[data-tour="back"]').click(); }
  });
  win.addEventListener('resize', place);
  doc.addEventListener('scroll', place, true);

  const lists = new Set();
  function renderLists() {
    for (const list of lists) list.innerHTML = tours.map(t => `<li><button type="button" data-start-tour="${t.id}"><b>${t.title}</b><span>${t.summary}</span>${progress[t.id] === 'done' ? '<em>Taken</em>' : ''}</button></li>`).join('');
  }

  return {
    start(id, {from = 0} = {}) {
      const next = tours.find(t => t.id === id);
      if (!next) return false;
      if (tour) end(false);
      tour = next; index = Math.max(0, Math.min(from, next.steps.length - 1));
      show();
      return true;
    },
    stop: () => end(false),
    next: () => tour && q('[data-tour="next"]').click(),
    back: () => tour && q('[data-tour="back"]').click(),
    active: () => tour ? {id: tour.id, step: index, title: tour.steps[index].title, target: resolve(tour.steps[index].target), centered: layer.classList.contains('centered')} : null,
    seen: id => !!progress[id],
    progress: () => ({...progress}),
    // Fill a list with one button per tour; a click calls `onPick(id)`.
    mountList(list, onPick) {
      lists.add(list);
      list.addEventListener('click', e => { const b = e.target.closest('[data-start-tour]'); if (b) onPick(b.dataset.startTour); });
      renderLists();
    },
    onEnd(fn) { onEnd = fn; },
    reposition: place,
  };
}
