// The Paint palette, grouped by what a person wants to paint. Each brush is a
// ground material (`material`, a saved material ID) or a biome (`biome`, a key
// in BIOME_BRUSHES). To add a brush, add it to a group: rendering, selection
// and tooltips all come from this table.
export const PAINT_GROUPS = Object.freeze([
  {key:'earth', title:'Earth & Sediment', brushes:[{material:6},{material:7},{material:9},{material:2}]},
  {key:'rock', title:'Rock & Stone', brushes:[{material:3},{material:12},{material:8},{material:11}]},
  {key:'cover', title:'Land Cover', brushes:[{material:1},{material:10},{material:5},{material:4}]},
  {key:'biomes', title:'Biomes', brushes:[{biome:'jungle'},{biome:'volcanic'},{biome:'alpine'},{biome:'cove'}]}
]);

// One line for each material's tooltip, under its name.
export const MATERIAL_NOTES = Object.freeze({
  1:'Living turf that greens in shelter and dries on slopes.',
  2:'Pale, dry ground for beaches and dunes.',
  3:'Solid exposed rock, banded by height.',
  5:'Lies deepest in sheltered hollows.',
  6:'Dark, rich soil for woodland floors and fields.',
  7:'Ruddy soil that cracks where it dries.',
  8:'Loose broken rock, heaped in clusters.',
  9:'Wet, dark ground for banks and bogs.',
  10:'Low green cushions on damp, shaded ground.',
  11:'Cooling flows with glowing fissures.',
  12:'Folded, veined rock.',
  4:'Trees, not ground colour. They keep clear of water, cliffs and paths.'
});

const FOREST = {id:4, name:'Forest', hex:'#355e43'};
const escape = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

export function paletteMarkup({materials, biomes}) {
  const material = id => id === FOREST.id ? FOREST : materials.find(m => m.id === id);
  const button = brush => {
    if (brush.biome) {
      const b = biomes.find(entry => entry.key === brush.biome);
      return `<button type="button" data-biome-brush="${b.key}" aria-label="${escape(b.name)}" aria-pressed="false" data-tip="${escape(b.description)}"><span class="swatch biome-swatch ${b.key}"></span></button>`;
    }
    const m = material(brush.material);
    return `<button type="button" data-material="${m.id}" aria-label="${escape(m.name)}" aria-pressed="false" data-tip="${escape(MATERIAL_NOTES[m.id] ?? '')}"><span class="swatch" style="--c:${m.hex}"></span></button>`;
  };
  return PAINT_GROUPS.map(group =>
    `<div class="paint-group" data-group="${group.key}" role="group" aria-labelledby="paint-group-${group.key}">` +
    `<span class="paint-group-title" id="paint-group-${group.key}">${escape(group.title)}</span>` +
    `<span class="paint-swatches">${group.brushes.map(button).join('')}</span></div>`
  ).join('');
}

// One shared tooltip for every swatch: the brush name, then its note. It shows
// on hover and on keyboard focus, and Escape or leaving hides it.
export function attachSwatchTips(root, doc = root.ownerDocument) {
  const tip = doc.createElement('div');
  tip.id = 'swatch-tip';
  tip.className = 'swatch-tip';
  tip.setAttribute('role', 'tooltip');
  tip.hidden = true;
  tip.innerHTML = '<strong></strong><span></span>';
  doc.body.append(tip);
  let owner = null;
  const show = button => {
    owner = button;
    tip.querySelector('strong').textContent = button.getAttribute('aria-label');
    tip.querySelector('span').textContent = button.dataset.tip || '';
    tip.hidden = false;
    button.setAttribute('aria-describedby', tip.id);
    const r = button.getBoundingClientRect(), view = doc.defaultView;
    const width = tip.offsetWidth || 200, height = tip.offsetHeight || 40;
    const left = Math.max(8, Math.min(r.left + r.width / 2 - width / 2, (view.innerWidth || 1024) - width - 8));
    const below = r.bottom + 8 + height < (view.innerHeight || 768);
    tip.style.left = left + 'px';
    tip.style.top = (below ? r.bottom + 8 : r.top - 8 - height) + 'px';
  };
  const hide = () => {
    if (owner) owner.removeAttribute('aria-describedby');
    owner = null;
    tip.hidden = true;
  };
  const swatch = target => target?.closest?.('[data-tip]');
  root.addEventListener('mouseover', e => { const b = swatch(e.target); if (b && b !== owner) show(b); });
  root.addEventListener('mouseout', e => { if (owner && !owner.contains(e.relatedTarget)) hide(); });
  root.addEventListener('focusin', e => { const b = swatch(e.target); if (b) show(b); });
  root.addEventListener('focusout', hide);
  root.addEventListener('keydown', e => { if (e.key === 'Escape' && owner) { hide(); e.stopPropagation(); } });
  root.addEventListener('click', hide);
  return {tip, show, hide};
}
