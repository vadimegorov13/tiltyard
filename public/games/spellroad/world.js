// Spellroad's land: one road running east through four stops. The same on every
// screen (it is built from fixed numbers), so none of it travels over the network.
// Distances are in metres. x runs east along the road; y runs south across it.

export const WORLD = { x0: -8, x1: 222, y0: -13, y1: 13 };
export const RIVER = { x0: 84, x1: 92, bridge: 3 };          // crossable only on the bridge, |y| < 3

// Each stop is a job for the whole party. `trigger` is where it begins, `gate` the hedge that opens when it is done.
export const STOPS = [
  { id: 'ambush', name: 'Bramble Meadow', goal: 'Drive off the thornlings', trigger: -99, gate: 46 },
  { id: 'escort', name: 'Mill Bridge', goal: 'Walk the lantern cart across the river', trigger: 54, gate: 128, cart: { from: 56, to: 122 } },
  { id: 'stones', name: 'The Standing Stones', goal: 'Wake each stone with its own element', trigger: 137, gate: 172,
    stones: [{ x: 144, y: -6, el: 'fire' }, { x: 153, y: 6.5, el: 'frost' }, { x: 162, y: -4.5, el: 'storm' }] },
  { id: 'boss', name: 'Cairn Hollow', goal: 'Bring down Old Cairn', trigger: 181, gate: 9999, centre: { x: 198, y: 0 } },
];

export const ELEMENTS = {
  fire: { name: 'Fire', icon: '🔥', color: '#ff7a2d' },
  frost: { name: 'Frost', icon: '❄️', color: '#7fd6ff' },
  storm: { name: 'Storm', icon: '⚡', color: '#c79bff' },
  stone: { name: 'Stone', icon: '🪨', color: '#c9a56b' },
  life: { name: 'Life', icon: '🌿', color: '#6dff9c' },
};
export const COUNTER = { fire: 'frost', frost: 'fire', storm: 'stone', stone: 'storm' };   // what breaks a ward of each kind

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Trees, rocks and bushes. Things with a radius are solid.
function scatter() {
  const r = rng(20261128), list = [];
  const clearOf = (x, y, px, py, d) => Math.hypot(x - px, y - py) < d;
  for (let i = 0; i < 900 && list.length < 330; i++) {
    const x = -16 + r() * 250, y = -24 + r() * 48, edge = Math.abs(y) > 13.5;
    if (Math.abs(y) < 4.2) continue;                                   // the road
    if (x > RIVER.x0 - 2.5 && x < RIVER.x1 + 2.5) continue;            // the river and its banks
    if (!edge) {
      if (r() < 0.62) continue;                                        // keep the playing field open
      if (clearOf(x, y, 2, 0, 7)) continue;
      if (STOPS[2].stones.some((s) => clearOf(x, y, s.x, s.y, 4))) continue;
      if (clearOf(x, y, 198, 0, 13.5)) continue;                       // Old Cairn's ring stays clear
      if (STOPS.some((s) => Math.abs(x - s.gate) < 2.2)) continue;
    }
    if (list.some((o) => clearOf(x, y, o.x, o.y, 2.1))) continue;
    const zone = x < 46 ? 0 : x < 128 ? 1 : x < 172 ? 2 : 3, k = r();
    let kind = zone === 3 ? (k < 0.55 ? 'rock' : k < 0.8 ? 'dead' : 'pine') : zone === 2 ? (k < 0.5 ? 'birch' : k < 0.75 ? 'rock' : 'bush') : k < 0.42 ? 'pine' : k < 0.72 ? 'oak' : k < 0.86 ? 'rock' : 'bush';
    if (edge && kind === 'bush') kind = 'pine';
    const s = 0.8 + r() * 0.7;
    list.push({ kind, x, y, s, rot: r() * 6.28, r: kind === 'bush' ? 0 : kind === 'rock' ? 0.8 * s : 0.55 });
  }
  return list;
}
export const SCENERY = scatter();
const SOLID = SCENERY.filter((o) => o.r > 0 && Math.abs(o.y) < 14.5);

const inRiver = (x, y, r) => x > RIVER.x0 - r * 0.4 && x < RIVER.x1 + r * 0.4 && Math.abs(y) > RIVER.bridge - r;

// Move a round body, keeping it on the land: inside the field, out of the river, round trees and rocks.
// minX and maxX are the hedges that pen the party into the part of the road it has reached.
export function moveBody(e, dx, dy, r, minX = WORLD.x0, maxX = WORLD.x1) {
  let nx = Math.min(maxX - r, Math.max(minX + r, e.x + dx));
  let ny = Math.min(WORLD.y1 - r, Math.max(WORLD.y0 + r, e.y + dy));
  let blocked = false;
  if (inRiver(nx, ny, r)) {
    blocked = true;
    if (!inRiver(nx, e.y, r)) ny = e.y; else if (!inRiver(e.x, ny, r)) nx = e.x; else { nx = e.x; ny = e.y; }
  }
  for (const o of SOLID) {
    const ox = nx - o.x, oy = ny - o.y, min = r + o.r;
    if (Math.abs(ox) > min || Math.abs(oy) > min) continue;
    const d = Math.hypot(ox, oy);
    if (d < min && d > 0.0001) { nx = o.x + (ox / d) * min; ny = o.y + (oy / d) * min; }
  }
  e.x = nx; e.y = ny;
  return blocked;
}

// The river lies between two points and neither is on the bridge: head for the bridge first.
export function viaBridge(e, tx, ty) {
  const crosses = (e.x < RIVER.x0 && tx > RIVER.x0) || (e.x > RIVER.x1 && tx < RIVER.x1) || (e.x >= RIVER.x0 && e.x <= RIVER.x1);
  if (!crosses) return null;
  if (e.x >= RIVER.x0 - 1 && e.x <= RIVER.x1 + 1) return { x: tx > e.x ? RIVER.x1 + 2 : RIVER.x0 - 2, y: 0 };
  return Math.abs(e.y) > 1.8 ? { x: e.x < RIVER.x0 ? RIVER.x0 - 1.2 : RIVER.x1 + 1.2, y: 0 } : { x: tx > e.x ? RIVER.x1 + 2 : RIVER.x0 - 2, y: 0 };
}
