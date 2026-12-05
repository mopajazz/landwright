import {dims} from './grid.mjs?v=2.18.3';
import {flowRoute, accumulate, erodeBroad} from './flow.mjs?v=2.18.3';
// Starting worlds, planned like real regions.
//
// Each start is a written plan: a coastline, named mountain ranges, peaks,
// plateaus, river corridors, lakes and a climate. buildStart() turns the plan
// into raw terrain (sea at 62), erosion cuts real drainage into it, and the
// lakes are dug last so erosion cannot drain them. startClimate() reads the
// finished heights and the plan to lay down biomes the way weather would:
// cold north or south, a rain shadow behind ranges, wet ground by rivers,
// plus the plan's own landmarks (a desert, a volcano, a famous forest).
//
// Positions are page coordinates: u from -1 (left) to 1 (right), v from -1
// (top) to 1 (bottom). Sizes are fractions of half the page's long side, so a
// round feature stays round on a landscape page.

const SEA = 62;
export const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// Piecewise-linear profile through [t, value] keypoints (t ascending).
const line = pts => t => {
  if (t <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (t <= pts[i][0]) { const [a, va] = pts[i - 1], [b, vb] = pts[i]; return va + (vb - va) * (t - a) / (b - a); }
  return pts.at(-1)[1];
};

// ---------------------------------------------------------------------------
// The plans. Every name in a comment is the landmark the description winks at.

export const STARTS = {
  // Breath of the Mild: a ruined kingdom in a bowl of highlands.
  heartland: {
    coast: c => {
      // Sea only to the east and south-east; the land runs off every other edge.
      const east = line([[-1, .92], [-.55, .86], [-.25, .78], [.05, .66], [.3, .55], [.55, .4], [.8, .22], [1, .1]])(c.v);
      let m = (east - c.u) * .6;
      m = Math.min(m, (Math.hypot((c.u - .63) * 1.1, c.v + .1) - .1) * .9); // Lanayru-ish bay
      m = Math.max(m, .07 - Math.hypot(c.u - .74, (c.v - .66) * 1.1)); // Eventide-ish island
      return m + c.cn * .3;
    },
    rise: .7, hills: 1,
    ranges: [
      {name: 'Hebra Peaks', path: [[-1, -.7], [-.72, -.6], [-.45, -.78], [-.22, -.98]], h: 150, w: .16},
      {name: 'Gerudo Highlands', path: [[-1, .18], [-.75, .14], [-.56, .3], [-.5, .58], [-.58, .85]], h: 165, w: .1},
      {name: 'Eldin Range', path: [[.12, -1], [.3, -.78], [.58, -.52], [.72, -.3]], h: 85, w: .1},
      {name: 'Lanayru Range', path: [[.3, -.18], [.42, .02], [.48, .2]], h: 95, w: .08},
      {name: 'Faron Hills', path: [[-.35, .9], [-.05, .82], [.25, .9]], h: 55, w: .1},
    ],
    peaks: [
      {name: 'Mildly Concerning Mountain', at: [.42, -.62], h: 175, r: .3, kind: 'volcano'},
      {name: 'Hebra Peak', at: [-.62, -.74], h: 70, r: .14, kind: 'horn'},
      {name: 'Castle Hill', at: [.04, -.3], h: 22, r: .06, kind: 'dome'},
      {name: 'Mount Lanayru', at: [.6, .28], h: 95, r: .12, kind: 'horn'},
    ],
    mesas: [{name: 'The Great Plateau-ish', at: [-.22, .2], r: [.2, .14], h: 48, edge: .018, rot: .25}],
    basins: [{name: 'Gerudon\'t Desert', at: [-.82, .62], r: .4, depth: 14, dunes: 7}],
    valleys: [
      {path: [[-.4, -.55], [-.15, -.38], [.15, -.2], [.42, -.12], [.58, -.1]], depth: 9, w: .05},
      {path: [[-.05, .36], [.0, .5]], depth: 6, w: .04},
      {path: [[.16, .64], [.32, .72], [.48, .78]], depth: 8, w: .045},
    ],
    lakes: [{name: 'Lake Hi-lia', at: [.03, .6], r: [.17, .09], alt: 7, depth: 7, islands: [[.07, .61, .03]]}],
        climate: {wind: [-1, -.2], cold: [-1, -1], tLat: .5, t0: .58, wet: .5,
      zones: [
        {kind: 'desert', at: [-.82, .62], r: .45, power: 1.4},
        {kind: 'volcanic', at: [.42, -.62], r: .36, power: 1.5},
        {kind: 'jungle', at: [.05, .9], r: .35, power: .8},
      ]},
  },

  // Sky Brim: a cold province walled in by mountains, open to an icy sea.
  province: {
    coast: c => {
      const north = line([[-1, -.62], [-.75, -.66], [-.62, -.86], [-.5, -.66], [-.2, -.58], [0, -.7], [.15, -.6], [.45, -.56], [.62, -.7], [.8, -.6], [1, -.64]])(c.u);
      let m = (c.v - north) * .6;
      const crease = 1 - Math.abs(c.fbm(c.qx * 3.4 + 19, c.qy * 3.4 + 7, 3) * 2 - 1);
      m -= Math.pow(crease, 7) * .25 * smooth(-.05, .2, m + .06) * (1 - smooth(.14, .26, m));
      const floes = c.fbm(c.qx * 11 + 2, c.qy * 11 + 12, 3) - .62;
      if (m < 0 && m > -.16) m = Math.max(m, floes * .8 + m * .5);
      return m + c.cn * .25;
    },
    rise: .9, hills: 1.1,
    ranges: [
      {name: 'Jerall-ish Mountains', path: [[-1, .82], [-.45, .9], [.15, .8], [.65, .9], [1, .78]], h: 150, w: .13, ends: [1, 1]},
      {name: 'Druadach-ish Mountains', path: [[-.95, -.45], [-.88, .05], [-.95, .65]], h: 135, w: .12, ends: [.4, 1]},
      {name: 'Velothi-ish Mountains', path: [[.96, -.42], [.88, .1], [.95, .68]], h: 135, w: .12, ends: [.4, 1]},
      {name: 'The Reach crags', path: [[-.72, -.25], [-.62, .1], [-.7, .45]], h: 60, w: .1},
    ],
    peaks: [
      {name: 'Gullet of the World', at: [.08, .25], h: 200, r: .24, kind: 'horn'},
      {name: 'Eastmarch vents', at: [.55, -.12], h: 26, r: .06, kind: 'volcano'},
      {name: 'Eastmarch vents', at: [.64, -.02], h: 18, r: .045, kind: 'volcano'},
    ],
    mesas: [{name: 'Wide-Run Plains', at: [-.2, -.08], r: [.26, .14], h: 14, edge: .08, rot: 0}],
    basins: [{name: 'Hjaal-ish Marsh', at: [-.42, -.46], r: .17, depth: 8}],
    valleys: [
      {path: [[-.1, .02], [.15, -.15], [.32, -.33], [.38, -.56]], depth: 8, w: .045},
      {path: [[-.66, .32], [-.64, 0], [-.6, -.45]], depth: 8, w: .04},
      {path: [[.55, .42], [.62, .18], [.6, -.08], [.66, -.35], [.7, -.58]], depth: 8, w: .045},
    ],
    lakes: [{name: 'Lake Honest-Rich', at: [.52, .56], r: [.12, .065], alt: 22, depth: 5}],
        climate: {wind: [.6, .8], cold: [0, -1], tLat: .35, t0: .28, wet: .45,
      zones: [{kind: 'volcanic', at: [.58, -.08], r: .16, power: 1.3}, {kind: 'forest', at: [.52, .55], r: .28, power: .6}, {kind: 'forest', at: [-.55, .6], r: .3, power: .55}]},
  },

  // Olden Ring: a broken realm of cliffs and plateaus around a drowned basin.
  tiers: {
    coast: c => {
      const body = .9 - Math.pow(Math.pow(Math.abs(c.u * 1.02), 2.4) + Math.pow(Math.abs((c.v - .02) * 1.12), 2.4), 1 / 2.4);
      const weeping = .1 - Math.hypot((c.u + .12) * 2.6, (c.v - .78) * 1.1);
      return Math.max(body, weeping) + c.cn * .5 + c.wy * .15;
    },
    rise: .5, hills: .8,
    ranges: [
      {name: 'Mountaintops of the Mediums', path: [[.35, -.92], [.62, -.74], [.92, -.55]], h: 160, w: .14, ends: [1, .6]},
      {name: 'Liurnia cliffs', path: [[-.9, -.45], [-.6, -.42], [-.25, -.35], [-.15, -.05], [-.25, .15]], h: 30, w: .04, crest: .3},
    ],
    peaks: [
      {name: 'Mount Gel-Mild', at: [-.45, -.68], h: 140, r: .22, kind: 'volcano'},
      {name: 'The Academy-ish', at: [-.55, -.04], h: 34, r: .045, kind: 'horn'},
      {name: 'The Capital-ish', at: [.12, -.58], h: 20, r: .08, kind: 'dome'},
      {name: 'Castle Stormvale', at: [-.32, .2], h: 28, r: .05, kind: 'horn'},
    ],
    mesas: [
      {name: 'Altus-ish Plateau', at: [.05, -.55], r: [.42, .26], h: 58, edge: .014, rot: -.1},
      {name: 'Dragonbarrow-ish', at: [.72, -.18], r: [.18, .14], h: 36, edge: .016, rot: .3},
    ],
    basins: [{name: 'Caelid-ish badlands', at: [.6, .28], r: .32, depth: 6}],
    valleys: [
      {path: [[.32, .14], [.55, .26], [.78, .2], [.95, .3]], depth: 34, w: .025, sharp: true},
      {path: [[-.12, .46], [-.22, .62]], depth: 5, w: .04},
    ],
    lakes: [{name: 'Liurnia of the Puddles', at: [-.55, -.06], r: [.3, .2], alt: 4, depth: 3, islands: [[-.55, -.04, .05], [-.38, .02, .025], [-.68, -.18, .03]]}],
        climate: {wind: [1, .3], cold: [.6, -1], tLat: .3, t0: .52, wet: .5,
      zones: [
        {kind: 'steppe', at: [.05, -.55], r: .48, power: 1.1},
        {kind: 'volcanic', at: [.6, .28], r: .38, power: 1.3},
        {kind: 'volcanic', at: [-.45, -.68], r: .22, power: 1.2},
        {kind: 'swamp', at: [-.55, -.06], r: .34, power: .7},
      ]},
  },

  // Medium Earth: a western realm of long ranges, a great river and a dark land.
  realm: {
    coast: c => {
      const west = line([[-1, -.84], [-.6, -.8], [-.2, -.76], [.15, -.84], [.4, -.7], [.7, -.55], [1, -.45]])(c.v);
      let m = (c.u - west) * .6;
      m = Math.min(m, (Math.abs(c.v + .34 + c.wy * .1) - .05 * smooth(-.45, -.75, c.u)) * 1.5 + smooth(-.55, -.45, c.u) * .5); // Gulf of Lune-ish
      m = Math.min(m, (Math.hypot((c.u - .05) * .7, c.v - 1.05) - .26) * .9); // Bay of Belfalas-ish
      return m + c.cn * .35;
    },
    rise: .6, hills: .9,
    ranges: [
      {name: 'The Mostly Misty Mountains', path: [[-.28, -1], [-.24, -.62], [-.3, -.22], [-.33, .12], [-.27, .33]], h: 150, w: .075, ends: [1, .3]},
      {name: 'The Off-White Mountains', path: [[-.22, .48], [-.02, .42], [.18, .45], [.32, .52]], h: 140, w: .07},
      {name: 'Grey-ish Mountains', path: [[-.18, -.96], [.15, -.9], [.48, -.97]], h: 80, w: .07, ends: [1, 1]},
      {name: 'Mountains of Mild Shadow', path: [[.4, .02], [.42, .28], [.45, .56], [.72, .62], [1, .56]], h: 120, w: .045, ends: [.2, 1]},
      {name: 'Ash-ish Mountains', path: [[.4, 0], [.7, -.06], [1, 0]], h: 115, w: .045, ends: [.2, 1]},
      {name: 'Blue-ish Mountains', path: [[-.78, -1], [-.72, -.6], [-.76, -.2]], h: 70, w: .06},
    ],
    peaks: [
      {name: 'Mount Mildly Doomed', at: [.58, .24], h: 125, r: .12, kind: 'volcano'},
      {name: 'A Lonely-ish Mountain', at: [.62, -.72], h: 140, r: .085, kind: 'horn'},
      {name: 'Caradh-ass', at: [-.3, -.12], h: 50, r: .06, kind: 'horn'},
    ],
    mesas: [{name: 'Gorgor-oh-no', at: [.6, .22], r: [.17, .14], h: 14, edge: .06, rot: 0}],
    basins: [{name: 'The Dead-ish Marshes', at: [.3, -.04], r: .11, depth: 6}],
    hillsAt: [{at: [-.6, -.42], r: .22, h: 22}],
    valleys: [
      {path: [[0, -.98], [.05, -.6], [.08, -.2], [.14, .08], [.27, .3], [.36, .55], [.24, .78], [.08, .95]], depth: 10, w: .04},
      {path: [[-.55, -.7], [-.52, -.4], [-.58, -.05], [-.7, .2], [-.82, .38]], depth: 7, w: .035},
      {path: [[-.32, .4], [-.52, .45], [-.76, .52]], depth: 6, w: .035},
    ],
    lakes: [
      {name: 'Sea of Nur-nope', at: [.8, .38], r: [.12, .065], alt: 6, depth: 5},
      {name: 'Long-ish Lake', at: [.65, -.58], r: [.035, .06], alt: 10, depth: 4},
    ],
        climate: {wind: [1, 0], cold: [0, -1], tLat: .35, t0: .5, wet: .55,
      zones: [
        {kind: 'volcanic', at: [.66, .3], r: .3, power: 1.6, box: [.4, .02, 1, .58]},
        {kind: 'forest', at: [.35, -.45], r: .26, power: 1},
        {kind: 'forest', at: [-.2, .25], r: .1, power: 1},
        {kind: 'steppe', at: [-.02, .28], r: .2, power: 1},
        {kind: 'swamp', at: [.3, -.04], r: .1, power: 1.2},
      ]},
  },

  // North-ish Kingdoms: a war-torn coast, a river delta and a scatter of rough isles.
  northlands: {
    coast: c => {
      const west = line([[-1, -.42], [-.6, -.48], [-.3, -.42], [-.05, -.4], [.2, -.32], [.5, -.4], [1, -.36]])(c.v);
      let m = (c.u - west) * .6;
      // The Pontar-ish delta: channels braided through low islands.
      const delta = smooth(-.12, .04, c.v) * smooth(.06, -.1, c.v) * smooth(-.25, -.42, c.u);
      m -= delta * smooth(.48, .58, c.fbm(c.qx * 14 + 3, c.qy * 14 + 1, 2)) * .2;
      // Skellige-ish isles: a cluster of rough islands offshore.
      for (const [x, y, r] of [[-.8, -.5, .14], [-.68, -.2, .09], [-.86, -.12, .07], [-.62, -.72, .06], [-.92, -.68, .05]]) m = Math.max(m, (r - Math.hypot(c.u - x, (c.v - y) * 1.1)) * 1.1 + c.cn * .12);
      return m + c.cn * .3;
    },
    rise: .65, hills: 1,
    ranges: [
      {name: 'Blue-ish Mountains', path: [[.32, -1], [.5, -.62], [.68, -.3], [1, -.2]], h: 150, w: .12, ends: [1, 1]},
      {name: 'Maha-come-on Massif', path: [[.55, .45], [.78, .55], [1, .5]], h: 135, w: .12, ends: [.5, 1]},
      {name: 'Skellige-ish crags', path: [[-.86, -.58], [-.76, -.44]], h: 110, w: .06},
    ],
    peaks: [
      {name: 'Kaer Moron', at: [.6, -.55], h: 50, r: .06, kind: 'horn'},
      {name: 'Ard Skellig-ish', at: [-.8, -.5], h: 90, r: .1, kind: 'horn'},
      {name: 'Bald-ish Mountain', at: [-.05, .45], h: 50, r: .07, kind: 'horn'},
    ],
    basins: [{name: 'Crookback-ish Bog', at: [-.12, .25], r: .2, depth: 7}],
    valleys: [
      {path: [[.98, -.05], [.62, -.06], [.3, 0], [0, -.04], [-.38, -.03]], depth: 11, w: .05},
      {path: [[.15, -.8], [.1, -.45], [.05, -.08]], depth: 6, w: .035},
      {path: [[.4, .62], [.25, .4], [.12, .1]], depth: 6, w: .035},
    ],
    lakes: [{name: 'Lake Vizi-meh', at: [.25, .58], r: [.1, .06], alt: 9, depth: 5}],
        climate: {wind: [1, .1], cold: [0, -1], tLat: .3, t0: .42, wet: .6,
      zones: [{kind: 'swamp', at: [-.12, .22], r: .3, power: 1.2}, {kind: 'steppe', at: [-.1, -.65], r: .25, power: .5}]},
  },

  // Wester-O's: a long continent, best on a portrait page.
  wester: {
    coast: c => {
      const cx = .05 * Math.sin(c.v * 3 + c.s * .4) + .06 * c.v;
      let hw = line([[-1, .9], [-.62, .82], [-.4, .76], [-.24, .4], [-.18, .34], [-.1, .7], [.2, .8], [.5, .72], [.66, .62], [.8, .5], [.95, .3], [1, .25]])(c.v);
      const du = c.u - cx - .18 * smooth(.62, .9, c.v);
      let m = (hw - Math.abs(du) - (du < 0 ? .08 : 0)) * .6;
      m = Math.min(m, (Math.hypot((c.u - .55) * .8, c.v + .3) - .14) * .9); // the Bite-ish
      m = Math.min(m, (Math.hypot((c.u - .62) * .8, c.v - .36) - .13) * .9); // Blackwater-ish Bay
      m = Math.min(m, (Math.hypot((c.u + .66) * .8, c.v - .04) - .16) * .9); // Ironman-ish Bay
      for (const [x, y, r] of [[-.72, -.02, .05], [-.62, .08, .035], [-.8, .1, .03]]) m = Math.max(m, (r - Math.hypot(c.u - x, c.v - y)) * 1.2); // Iron-ish Islands
      return m + c.cn * .3;
    },
    rise: .7, hills: 1,
    ranges: [
      {name: 'Frost-ish Fangs', path: [[-.55, -.98], [-.4, -.8], [-.2, -.72]], h: 150, w: .12},
      {name: 'Mountains of the Moon-ish', path: [[.38, -.14], [.44, .04], [.4, .22]], h: 165, w: .12},
      {name: 'The Red-ish Mountains', path: [[-.35, .64], [0, .6], [.32, .64]], h: 145, w: .08},
      {name: 'Westerlands hills', path: [[-.5, .05], [-.45, .28]], h: 55, w: .1},
    ],
    peaks: [{name: 'The Giant\'s Lunch', at: [.42, .02], h: 60, r: .07, kind: 'horn'}, {name: 'Casterly Rocky', at: [-.6, .27], h: 36, r: .04, kind: 'horn'}],
    walls: [{name: 'The Wall (it\'s a wall)', v: -.62, h: 38, w: .012}],
    basins: [{name: 'The Neck-ish', at: [0, -.22], r: .16, depth: 8}, {name: 'Dorne-ish sands', at: [0, .86], r: .38, depth: 6, dunes: 6}],
    valleys: [
      {path: [[-.05, -.16], [0, 0], [.08, .12]], depth: 6, w: .03},
      {path: [[-.35, .05], [-.12, .12], [.08, .12]], depth: 6, w: .03},
      {path: [[.22, -.08], [.12, .04], [.08, .12]], depth: 6, w: .03},
      {path: [[.08, .12], [.25, .18], [.42, .2]], depth: 8, w: .04},
      {path: [[.02, .44], [-.3, .48], [-.62, .5]], depth: 7, w: .035},
      {path: [[-.22, .33], [.05, .34], [.36, .35]], depth: 7, w: .035},
      {path: [[-.1, .74], [.12, .8], [.38, .84]], depth: 6, w: .03},
      {path: [[.0, -.55], [.12, -.42], [.3, -.36]], depth: 6, w: .03},
    ],
    lakes: [
      {name: 'The Gods\' Eye-roll', at: [-.05, .22], r: [.08, .045], alt: 8, depth: 5, islands: [[-.05, .22, .018]]},
      {name: 'Long-ish Lake', at: [.0, -.36], r: [.025, .07], alt: 18, depth: 4},
    ],
        climate: {wind: [1, 0], cold: [0, -1], tLat: .75, t0: .5, wet: .5,
      zones: [
        {kind: 'tundra', at: [0, -.85], r: .3, power: 1.2},
        {kind: 'swamp', at: [0, -.22], r: .14, power: 1.4},
        {kind: 'desert', at: [0, .88], r: .35, power: 1.5},
        {kind: 'forest', at: [.25, .5], r: .14, power: .8},
      ]},
  },

  // Nearly Narnia: a small kingdom on an eastern ocean, walled by mountains.
  kingdom: {
    coast: c => {
      const east = line([[-1, .8], [-.5, .74], [-.1, .7], [0, .76], [.3, .72], [.7, .8], [1, .76]])(c.v);
      let m = (east - c.u) * .6;
      m = Math.min(m, (Math.hypot((c.u - .76) * 1.1, c.v + .02) - .06) * 1.2); // Cair Paravel's estuary
      return m + c.cn * .3;
    },
    rise: .6, hills: 1,
    ranges: [
      {name: 'Western Wild', path: [[-.98, -.85], [-.84, -.3], [-.9, .2], [-.84, .62]], h: 150, w: .14, ends: [1, .6]},
      {name: 'Archen-ish Mountains', path: [[-.85, .55], [-.42, .5], [0, .56], [.4, .52], [.68, .62]], h: 135, w: .09},
    ],
    peaks: [
      {name: 'Mount Pyre-ish (left)', at: [.08, .53], h: 55, r: .05, kind: 'horn'},
      {name: 'Mount Pyre-ish (right)', at: [.17, .5], h: 50, r: .05, kind: 'horn'},
      {name: 'Aslan\'s How-ish', at: [.25, .22], h: 14, r: .05, kind: 'dome'},
      {name: 'Cair Para-ish', at: [.7, -.08], h: 10, r: .03, kind: 'dome'},
    ],
    mesas: [{name: 'Ettins-moor-or-less', at: [.0, -.72], r: [.55, .2], h: 26, edge: .06, rot: 0}],
    basins: [{name: 'The Great-ish Desert', at: [.1, 1.02], r: .38, depth: 8, dunes: 6}],
    valleys: [
      {path: [[-.62, -.06], [-.3, 0], [0, -.04], [.3, .02], [.55, -.02], [.74, -.02]], depth: 9, w: .05},
      {path: [[-.45, -.45], [-.05, -.42], [.35, -.45], [.72, -.4]], depth: 7, w: .04},
      {path: [[-.2, .3], [.1, .18], [.35, .06]], depth: 5, w: .03},
    ],
    lakes: [{name: 'Beavers-damn', at: [.02, -.03], r: [.06, .035], alt: 12, depth: 3}],
        climate: {wind: [-1, 0], cold: [0, -1], tLat: .45, t0: .48, wet: .55,
      zones: [
        {kind: 'forest', at: [-.48, -.08], r: .28, power: 1.1},
        {kind: 'desert', at: [.1, .98], r: .4, power: 1.6, box: [-1, .74, 1, 1]},
        {kind: 'steppe', at: [0, -.72], r: .45, power: .8},
      ]},
  },

  // Semi-Final Fantasy: a classic overworld around an inland sea.
  gulf: {
    coast: c => {
      let m = .9 - Math.pow(Math.pow(Math.abs(c.u * 1.03), 2.2) + Math.pow(Math.abs(c.v * 1.12), 2.2), 1 / 2.2);
      m = Math.min(m, (Math.hypot((c.u + .02) * .85, c.v - .02) - .26) * .8); // the inland sea
      const strait = Math.abs((c.v - .32) - (c.u + .22) * -.7) - .07; // its strait to the south-west
      m = Math.min(m, strait * 2.2 - .08 + smooth(-.12, .1, c.u) * .6 - c.cn * .32);
      m = Math.max(m, (.09 - Math.hypot(c.u + .82, (c.v - .72) * 1.1)) * 1.2); // Mirage-ish Isle
      return m + c.cn * .32;
    },
    rise: .5, hills: .9,
    ranges: [
      {name: 'Northern Wall', path: [[-.4, -.48], [-.05, -.52], [.3, -.38]], h: 120, w: .07},
      {name: 'Desert Ridge', path: [[.42, .08], [.48, .32], [.38, .6]], h: 105, w: .07},
      {name: 'Western Spine', path: [[-.62, -.3], [-.7, .05], [-.6, .3]], h: 90, w: .06},
    ],
    peaks: [
      {name: 'Mount Gulp', at: [.62, -.52], h: 150, r: .17, kind: 'volcano'},
      {name: 'Castle Cornflakes', at: [.22, .3], h: 14, r: .035, kind: 'dome'},
      {name: 'Mirage-ish Isle', at: [-.82, .72], h: 40, r: .06, kind: 'horn'},
    ],
    mesas: [{name: 'Ice Cave Plateau', at: [-.55, -.62], r: [.22, .14], h: 46, edge: .02, rot: .2}],
    basins: [{name: 'Dune Sea of Random Encounters', at: [.7, .45], r: .25, depth: 6, dunes: 6}, {name: 'Marsh Cave Fen', at: [-.42, .12], r: .12, depth: 5}],
    valleys: [{path: [[.0, -.48], [.0, -.26]], depth: 6, w: .03}, {path: [[.3, -.3], [.18, -.16]], depth: 6, w: .03}],
    lakes: [{name: 'Oasis of Full Heals', at: [.7, .42], r: [.035, .025], alt: 4, depth: 2}],
        climate: {wind: [-1, -.3], cold: [0, -1], tLat: .4, t0: .55, wet: .5,
      zones: [
        {kind: 'desert', at: [.7, .45], r: .3, power: 1.5},
        {kind: 'alpine', at: [-.55, -.62], r: .26, power: 1.2},
        {kind: 'tundra', at: [-.55, -.62], r: .4, power: .7},
        {kind: 'forest', at: [.58, -.05], r: .18, power: 1.1},
        {kind: 'swamp', at: [-.42, .12], r: .14, power: 1.2},
        {kind: 'volcanic', at: [.62, -.52], r: .2, power: 1.3},
      ]},
  },
};

export const START_IDS = new Set(Object.keys(STARTS));

// ---------------------------------------------------------------------------
// Building terrain from a plan.

function polyline(path, ax, ay) {
  const P = path.map(([u, v]) => [u * ax, v * ay]), seg = [];
  let total = 0;
  for (let i = 1; i < P.length; i++) { const len = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); seg.push({a: P[i - 1], b: P[i], len, start: total}); total += len; }
  return {seg, total};
}
// Distance from (X, Y) to the polyline, and how far along it (0..1) the nearest point is.
function along(pl, X, Y) {
  let best = Infinity, t = 0;
  for (const s of pl.seg) {
    const dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1], l2 = dx * dx + dy * dy || 1;
    const k = clamp(((X - s.a[0]) * dx + (Y - s.a[1]) * dy) / l2, 0, 1), d = Math.hypot(X - s.a[0] - dx * k, Y - s.a[1] - dy * k);
    if (d < best) { best = d; t = (s.start + k * s.len) / (pl.total || 1); }
  }
  return [best, t];
}
const taper = (t, [a, b] = [0, 0]) => Math.max(a, smooth(0, .14, t)) * Math.max(b, smooth(1, .86, t));

export function buildStart(gw, gh, seed, shape, relief, noise) {
  const plan = STARTS[shape], L = Math.max(gw, gh), ax = gw / L, ay = gh / L, data = new Float32Array(gw * gh), s = seed % 1000;
  const fbm = (x, y, o = 5) => { let t = 0, a = .5, f = 1, n = 0; for (let i = 0; i < o; i++) { t += noise(x * f + i * 31.7, y * f + i * 17.3) * a; n += a; a *= .5; f *= 2.03; } return t / n; };
  const ridged = (x, y, o = 5) => { let t = 0, a = .5, f = 1, w = 1, n = 0; for (let i = 0; i < o; i++) { let r = 1 - Math.abs(noise(x * f + i * 13.1, y * f + i * 7.7) * 2 - 1); r *= r; r *= w; w = Math.min(1, r * 1.6); t += r * a; n += a; a *= .5; f *= 2.1; } return t / n; };
  const P = ([u, v]) => [u * ax, v * ay];
  const ranges = (plan.ranges ?? []).map(r => ({...r, pl: polyline(r.path, ax, ay)}));
  const valleys = (plan.valleys ?? []).map(r => ({...r, pl: polyline(r.path, ax, ay)}));
  const peaks = (plan.peaks ?? []).map(p => ({...p, P: P(p.at)}));
  const mesas = (plan.mesas ?? []).map(p => ({...p, P: P(p.at)}));
  const basins = (plan.basins ?? []).map(p => ({...p, P: P(p.at)}));
  const hillsAt = (plan.hillsAt ?? []).map(p => ({...p, P: P(p.at)}));
  const keep = plan.walls ? new Uint8Array(gw * gh) : null, rain = new Float32Array(gw * gh).fill(1);
  const c = {fbm, s};
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    const u = x / gw * 2 - 1, v = y / gh * 2 - 1, px = x / L, py = y / L;
    const wx = fbm(px * 2.2 + 5.2 + s * .013, py * 2.2 + 1.3, 4) - .5, wy = fbm(px * 2.2 + 9.7, py * 2.2 + 4.1 + s * .011, 4) - .5;
    const qx = px + wx * .16, qy = py + wy * .16;
    const detail = fbm(qx * 7, qy * 7) - .5;
    Object.assign(c, {u, v, wx, wy, qx, qy, cn: fbm(qx * 4.5 + 3, qy * 4.5 + 8) - .5 + (fbm(qx * 16 + 1, qy * 16 + 3, 3) - .5) * .35});
    const mask = plan.coast(c);
    // Features are placed in warped page space so no edge looks ruled.
    const X = (u + wx * .12) * ax, Y = (v + wy * .12) * ay;
    const crest = ridged(qx * 6 + 2 + s * .007, qy * 6 + 6), crestFine = ridged(qx * 13 + 7, qy * 13 + 1, 4);
    let up = 0;
    for (const r of ranges) {
      const [d, t] = along(r.pl, X, Y); if (d > r.w * 2.6) continue;
      const prof = Math.exp(-Math.pow(d / r.w, 2)), k = r.crest ?? 1;
      up += r.h * prof * taper(t, r.ends) * ((1 - k) * .9 + k * (.3 + .55 * crest + .25 * crestFine));
    }
    for (const p of peaks) {
      const d = Math.hypot(X - p.P[0], Y - p.P[1]); if (d > p.r * 1.6) continue;
      if (p.kind === 'volcano') {
        const q = Math.max(0, 1 - d / p.r), crater = d < p.r * .12 ? Math.pow(1 - d / (p.r * .12), 1.5) * p.h * .16 : 0;
        up += p.h * Math.pow(q, 1.7) * (.88 + .24 * crestFine) - crater;
      } else if (p.kind === 'horn') up += p.h * Math.exp(-Math.pow(d / p.r, 2) * 2.2) * (.55 + .45 * crest + .2 * crestFine);
      else up += p.h * Math.exp(-Math.pow(d / p.r, 2));
    }
    let plateau = 0;
    for (const m of mesas) {
      const cr = Math.cos(m.rot ?? 0), sr = Math.sin(m.rot ?? 0), dx = X - m.P[0], dy = Y - m.P[1];
      const rx = (dx * cr + dy * sr) / m.r[0], ry = (-dx * sr + dy * cr) / m.r[1];
      const pd = Math.pow(Math.pow(Math.abs(rx), 2.6) + Math.pow(Math.abs(ry), 2.6), 1 / 2.6) + c.cn * .3;
      const top = smooth(1 + m.edge * 4, 1 - m.edge * 3, pd);
      // Tops tilt a little, so rain leaves by a few canyons rather than every edge.
      const tilt = 1 + .14 * (rx * Math.cos(m.tilt ?? 2.3) + ry * Math.sin(m.tilt ?? 2.3));
      // A talus apron at the foot, so streams do not hug the cliff.
      plateau = Math.max(plateau, m.h * tilt * (top * .75 + smooth(1 + m.edge * 12 + .12, 1, pd) * .25) * (1 + detail * .25));
      if (top > .5) rain[y * gw + x] = Math.min(rain[y * gw + x], .3);
    }
    let low = 0, dunes = 0;
    for (const b of basins) {
      const d = Math.hypot(X - b.P[0], Y - b.P[1]) / b.r + c.cn * .4, k = smooth(1, .45, d);
      low += b.depth * k;
      if (b.dunes) { dunes += k * b.dunes * (Math.sin(qx * 75 + fbm(qx * 4, qy * 4) * 9) * .5 + .5); rain[y * gw + x] = Math.min(rain[y * gw + x], 1 - .8 * k); }
    }
    // Some country rolls, some is plain: hilliness varies across the map.
    const hilly = .15 + .85 * smooth(.38, .66, fbm(qx * 1.7 + 23 + s * .01, qy * 1.7 + 5, 3));
    let hills = (Math.pow(fbm(qx * 5 + 12, qy * 5 + 40), 2) * 30 + ridged(qx * 8 + 3, qy * 8 + 9, 4) * 16) * hilly * (plan.hills ?? 1);
    for (const hh of hillsAt) hills += hh.h * smooth(1, .4, Math.hypot(X - hh.P[0], Y - hh.P[1]) / hh.r) * (fbm(qx * 9 + 5, qy * 9 + 2) + .2);
    let cut = 0;
    for (const r of valleys) {
      const [d, t] = along(r.pl, X, Y); if (d > r.w * 3) continue;
      const prof = r.sharp ? Math.max(0, 1 - Math.pow(d / r.w, 1.2)) : Math.exp(-Math.pow(d / r.w, 2));
      cut += r.depth * prof * Math.max(r.sharp ? smooth(0, .1, t) * smooth(1, .9, t) : 0, smooth(0, .08, t));
    }
    let wall = 0;
    for (const wl of plan.walls ?? []) {
      const d = Math.abs(v - wl.v) * ay;
      if (d < wl.w) { wall = Math.max(wall, wl.h * smooth(wl.w, wl.w * .4, d)); if (keep && mask > 0) keep[y * gw + x] = 1; }
      // Beyond the wall the land falls away north, so its rivers run north too.
      if (v < wl.v) wall += 22 * smooth(-1, wl.v, v);
      // South of it a gentle apron sheds water away from its foot.
      else wall += 7 * smooth(wl.v + .14, wl.v, v);
    }
    let z;
    if (mask <= 0) {
      // A shelf near the coast, then deep water.
      z = SEA - 2 - smooth(0, .16, -mask) * 46 + detail * 10;
      z += up * smooth(-.05, 0, mask) * .6;
    } else {
      const base = 2 + (plan.rise ?? .7) * 26 * Math.pow(smooth(0, .6, mask), .9) + hills + detail * (4 + 10 * hilly);
      const land = Math.max(1, base + up * smooth(-.02, .08, mask) + plateau + dunes - low - cut) + wall;
      z = SEA + Math.max(.6, 1 + land * smooth(0, .035, mask) + mask * 6);
      if (low > 0 || cut > 0) z = Math.max(SEA + .4, z);
    }
    if (z > SEA) z = SEA + (z - SEA) * relief;
    if (z > 175) z = 245 - 70 * Math.exp(-(z - 175) / 70);
    data[y * gw + x] = clamp(z, 10, 250);
  }
  const er = plan.erosion ?? {};
  erodeBroad(data, {w: gw, h: gh}, {iterations: er.iterations ?? 10, k: er.k ?? .05, keep, rain});
  digLakes(data, gw, gh, plan, ax, ay, relief, noise);
  return data;
}

// Lakes are dug after erosion: a bowl below a fixed water level, with a low
// rim so the water has somewhere to sit. Islands stand clear of the water.
function digLakes(z, gw, gh, plan, ax, ay, relief) {
  for (const lk of plan.lakes ?? []) {
    const cx = lk.at[0] * ax, cy = lk.at[1] * ay;
    const isl = (lk.islands ?? []).map(([u, v, r]) => [u * ax, v * ay, r]);
    const span = f => [Math.max(0, Math.floor(f(-1))), f(1)];
    const x0 = Math.max(0, Math.floor(((lk.at[0] - lk.r[0] * 1.6 / ax) + 1) / 2 * gw)), x1 = Math.min(gw - 1, Math.ceil(((lk.at[0] + lk.r[0] * 1.6 / ax) + 1) / 2 * gw));
    const y0 = Math.max(0, Math.floor(((lk.at[1] - lk.r[1] * 1.6 / ay) + 1) / 2 * gh)), y1 = Math.min(gh - 1, Math.ceil(((lk.at[1] + lk.r[1] * 1.6 / ay) + 1) / 2 * gh));
    const ld = (x, y) => Math.hypot(((x / gw * 2 - 1) * ax - cx) / lk.r[0], ((y / gh * 2 - 1) * ay - cy) / lk.r[1]);
    // The water sits at the lowest point of the shore ring, so it fills the
    // bowl without a dam; never below the plan's minimum height.
    let W = Infinity;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const d = ld(x, y); if (d >= 1.02 && d < 1.25) W = Math.min(W, z[y * gw + x]); }
    // Keep the surface well above the sea (cells at sea level count as ocean)
    // and the floor too; a low shore is built up into a rim that holds it.
    W = Math.max(SEA + 1.5 + Math.min(lk.depth, 3), Math.min(W - .4, SEA + lk.alt * relief * 2.5));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const X = (x / gw * 2 - 1) * ax, Y = (y / gh * 2 - 1) * ay, i = y * gw + x, d = ld(x, y);
      if (d < 1) z[i] = Math.min(z[i], Math.max(SEA + .6, W - .5 - lk.depth * (1 - d * d)));
      else if (d < 1.25) z[i] = Math.max(z[i], W + .3 + (d - 1) * 2);
      else if (d < 1.6) z[i] = Math.max(z[i], W + .8 - (d - 1.25) * 6);
      for (const [ix, iy, r] of isl) { const q = Math.hypot(X - ix, Y - iy) / r; if (q < 1.3) z[i] = Math.max(z[i], W + .8 + 9 * smooth(1.2, .1, q)); }
    }
  }
}

// ---------------------------------------------------------------------------
// Climate: biomes from temperature, moisture and the plan's landmarks.

export const BIOME_ZONES = ['', 'forest', 'desert', 'alpine', 'volcanic', 'jungle', 'tundra', 'swamp', 'steppe'];
const Z = Object.fromEntries(BIOME_ZONES.map((k, i) => [k, i]));

export function startClimate(n, seed, shape, heights, noise) {
  const {w: gw, h: gh} = dims(n), N = gw * gh, L = Math.max(gw, gh), ax = gw / L, ay = gh / L;
  const zone = new Uint8Array(N), weight = new Float32Array(N), plan = STARTS[shape];
  if (!plan) return {zone, weight};
  const cl = plan.climate, fbm = (x, y, o = 4) => { let t = 0, a = .5, f = 1, k = 0; for (let i = 0; i < o; i++) { t += noise(x * f + i * 31.7, y * f + i * 17.3) * a; k += a; a *= .5; f *= 2.03; } return t / k; };
  // Distance to the sea (cells), by a two-pass chamfer transform.
  const sd = new Float32Array(N).fill(1e9);
  for (let i = 0; i < N; i++) if (heights[i] <= SEA) sd[i] = 0;
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const i = y * gw + x; if (x) sd[i] = Math.min(sd[i], sd[i - 1] + 1); if (y) sd[i] = Math.min(sd[i], sd[i - gw] + 1); if (x && y) sd[i] = Math.min(sd[i], sd[i - gw - 1] + 1.4); if (y && x < gw - 1) sd[i] = Math.min(sd[i], sd[i - gw + 1] + 1.4); }
  for (let y = gh - 1; y >= 0; y--) for (let x = gw - 1; x >= 0; x--) { const i = y * gw + x; if (x < gw - 1) sd[i] = Math.min(sd[i], sd[i + 1] + 1); if (y < gh - 1) sd[i] = Math.min(sd[i], sd[i + gw] + 1); if (x < gw - 1 && y < gh - 1) sd[i] = Math.min(sd[i], sd[i + gw + 1] + 1.4); if (y < gh - 1 && x) sd[i] = Math.min(sd[i], sd[i + gw - 1] + 1.4); }
  const A = accumulate(flowRoute(heights, n)), big = .01 * N;
  const [wdx, wdy] = cl.wind, wl = Math.hypot(wdx, wdy) || 1, step = L * .03;
  const zones = (cl.zones ?? []).map(zn => ({...zn, P: [zn.at[0] * ax, zn.at[1] * ay]}));
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    const i = y * gw + x, z = heights[i];
    if (z <= SEA + .3) continue;
    const u = x / gw * 2 - 1, v = y / gh * 2 - 1, px = x / L, py = y / L;
    const wob = fbm(px * 3 + 40, py * 3 + 9) - .5, patch = fbm(px * 6 + 60, py * 6 + 11), fine = fbm(px * 14 + 7, py * 14 + 3, 3);
    // Temperature: warmer away from the plan's cold side, colder with height.
    const lat = (u * cl.cold[0] + v * cl.cold[1]) / (Math.hypot(...cl.cold) || 1);
    const T = cl.t0 - lat * cl.tLat * .5 + wob * .12 - Math.max(0, z - 80) / 200;
    // Moisture: sea air, rivers, minus the rain shadow of high ground upwind.
    let shadow = 0;
    for (let k = 1; k <= 8; k++) { const sx = Math.round(x - wdx / wl * step * k), sy = Math.round(y - wdy / wl * step * k); if (sx < 0 || sy < 0 || sx >= gw || sy >= gh) break; shadow = Math.max(shadow, (heights[sy * gw + sx] - z - 25) / 110 * (1 - k / 11)); }
    const coastWet = Math.exp(-sd[i] / (L * .12)), river = clamp(Math.log(1 + A[i] / big) * .6, 0, 1);
    const M = clamp(cl.wet + coastWet * .25 + river * .4 - clamp(shadow, 0, .7) + wob * .25, 0, 1);
    const flat = (() => { const gx = heights[i + (x < gw - 1 ? 1 : 0)] - heights[i - (x ? 1 : 0)], gy = heights[i + (y < gh - 1 ? gw : 0)] - heights[i - (y ? gw : 0)]; return smooth(3, .6, Math.hypot(gx, gy)); })();
    const treeline = 150 + T * 40;
    const c = {
      alpine: smooth(treeline - 10, treeline + 6, z + wob * 14),
      tundra: smooth(.3, .12, T) * (1 - smooth(treeline - 10, treeline + 6, z)),
      desert: smooth(.56, .72, T) * smooth(.32, .14, M),
      steppe: smooth(.46, .3, M) * smooth(.2, .32, T) * .85,
      forest: smooth(.44, .6, M) * smooth(.22, .36, T) * smooth(.7, .55, T + M * .1) * smooth(.36, .5, patch + M * .2),
      jungle: smooth(.62, .74, T) * smooth(.55, .68, M),
      swamp: smooth(SEA + 9, SEA + 2, z) * flat * smooth(.55, .75, M + river * .3),
      volcanic: 0,
    };
    for (const zn of zones) {
      if (zn.box && (u < zn.box[0] || v < zn.box[1] || u > zn.box[2] || v > zn.box[3])) continue;
      const d = Math.hypot(u * ax - zn.P[0], v * ay - zn.P[1]) / zn.r + wob * .55 + (fine - .5) * .5, k = smooth(1, .5, d) * zn.power;
      if (k <= 0) continue;
      c[zn.kind] = Math.max(c[zn.kind], k);
      if (zn.kind !== 'alpine') for (const other of Object.keys(c)) if (other !== zn.kind && other !== 'alpine') c[other] *= 1 - Math.min(1, k) * .85;
    }
    let best = '', bw = 0;
    for (const [key, w] of Object.entries(c)) if (w > bw) { bw = w; best = key; }
    if (bw > .05) { zone[i] = Z[best]; weight[i] = Math.min(1, bw); }
  }
  return {zone, weight};
}

// The named places of a start, for the New world dialog: one entry per name,
// biggest features first, each with a kind for its chip colour.
export function startLandmarks(shape) {
  const plan = STARTS[shape]; if (!plan) return [];
  const out = [], seen = new Set();
  const add = (name, kind) => { name = name.replace(/ \((left|right)\)$/, ''); if (!seen.has(name)) { seen.add(name); out.push({name, kind}); } };
  for (const wl of plan.walls ?? []) add(wl.name, 'wall');
  for (const p of plan.peaks ?? []) if (p.kind === 'volcano') add(p.name, 'volcano');
  for (const r of plan.ranges ?? []) add(r.name, 'range');
  for (const m of plan.mesas ?? []) add(m.name, 'plateau');
  for (const p of plan.peaks ?? []) if (p.kind !== 'volcano') add(p.name, p.kind === 'dome' ? 'site' : 'peak');
  for (const b of plan.basins ?? []) add(b.name, b.dunes ? 'desert' : 'lowland');
  for (const l of plan.lakes ?? []) add(l.name, 'lake');
  return out;
}
