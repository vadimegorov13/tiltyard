// The HQ: where everything is. Plain numbers, shared by the simulation (which walks people
// around and decides what they can use) and the 3D view (which builds it).
//
// x runs left to right across the screen, z from the back wall (top of the screen) to the
// street (bottom), y is up. A character is about 1.4 tall.
//
//   x: -15 ............ -7 ............................ 7 ............. 15
//   z -9  +------------+---------------------------+-----------------+
//         |  LOCKERS   |   sofas      TV           |  GARDEN          |
//         |            |                           |  hot spring      |
//   z  0  +---  ---  --+        GAME TABLE         +---  ----  ------+
//         |  TRAINING  |                           |  SNACK BAR       |
//   z  9  +------------+-----------  door  --------+-----------------+
//                              the street

export const HALF_W = 15, HALF_D = 9;
export const WALL_H = 2.3, FRONT_H = 0.55, PART_H = 1.7, T = 0.3;

// Rooms: a box each, a name, and what the floor is.
export const ROOMS = [
  { id: 'lockers', name: 'Locker room', x0: -15, x1: -7, z0: -9, z1: 0, floor: 'tiles' },
  { id: 'training', name: 'Training', x0: -15, x1: -7, z0: 0, z1: 9, floor: 'mats' },
  { id: 'lounge', name: 'Lounge', x0: -7, x1: 7, z0: -9, z1: 9, floor: 'wood' },
  { id: 'garden', name: 'Garden', x0: 7, x1: 15, z0: -9, z1: 0, floor: 'grass' },
  { id: 'snack', name: 'Snack bar', x0: 7, x1: 15, z0: 0, z1: 9, floor: 'checker' },
];
export const roomAt = (x, z) => ROOMS.find((r) => x >= r.x0 && x < r.x1 && z >= r.z0 && z < r.z1)?.id || 'outside';

// Doorways: gaps in the walls, and the points the animals walk through.
export const DOORS = [
  { a: 'lockers', b: 'lounge', x: -7, z: -4.5, w: 2.4, axis: 'x' },
  { a: 'training', b: 'lounge', x: -7, z: 4.5, w: 2.4, axis: 'x' },
  { a: 'garden', b: 'lounge', x: 7, z: -4.5, w: 2.4, axis: 'x' },
  { a: 'snack', b: 'lounge', x: 7, z: 4.5, w: 2.4, axis: 'x' },
  { a: 'lockers', b: 'training', x: -11, z: 0, w: 2.4, axis: 'z' },
  { a: 'garden', b: 'snack', x: 11, z: 0, w: 2.4, axis: 'z' },
  { a: 'lounge', b: 'outside', x: 0, z: 9, w: 3, axis: 'z' },
];

// Walls as boxes { x0, x1, z0, z1, h }, with the doorways cut out.
function wallRuns() {
  const out = [];
  const run = (axis, at, from, to, h, gaps) => {
    // A straight wall along `axis` at `at`, from `from` to `to`, minus the gaps [centre, width].
    let cur = from;
    for (const [c, w] of [...gaps].sort((a, b) => a[0] - b[0])) {
      if (c - w / 2 > cur) out.push(axis === 'x' ? { x0: at - T / 2, x1: at + T / 2, z0: cur, z1: c - w / 2, h } : { x0: cur, x1: c - w / 2, z0: at - T / 2, z1: at + T / 2, h });
      cur = c + w / 2;
    }
    if (to > cur) out.push(axis === 'x' ? { x0: at - T / 2, x1: at + T / 2, z0: cur, z1: to, h } : { x0: cur, x1: to, z0: at - T / 2, z1: at + T / 2, h });
  };
  const gapsOn = (axis, at) => DOORS.filter((d) => d.axis === axis && (axis === 'x' ? d.x === at : d.z === at)).map((d) => [axis === 'x' ? d.z : d.x, d.w]);
  run('z', -HALF_D, -HALF_W - T / 2, HALF_W + T / 2, WALL_H, []);                    // back
  run('x', -HALF_W, -HALF_D, HALF_D, WALL_H, []);                                      // left
  run('x', HALF_W, -HALF_D, HALF_D, WALL_H, []);                                       // right
  run('z', HALF_D, -HALF_W - T / 2, HALF_W + T / 2, FRONT_H, gapsOn('z', HALF_D));    // front, low, with the front door
  run('x', -7, -HALF_D, HALF_D, PART_H, gapsOn('x', -7));
  run('x', 7, -HALF_D, HALF_D, PART_H, gapsOn('x', 7));
  run('z', 0, -HALF_W, -7, PART_H, DOORS.filter((d) => d.axis === 'z' && d.z === 0 && d.x < 0).map((d) => [d.x, d.w]));
  run('z', 0, 7, HALF_W, PART_H, DOORS.filter((d) => d.axis === 'z' && d.z === 0 && d.x > 0).map((d) => [d.x, d.w]));
  return out;
}
export const WALLS = wallRuns();

// ---------------------------------------------------------------- things to use

// The table in the middle, where the next game is chosen.
export const TABLE = { x: 0, z: 0.6, r: 2.0, ring: [2.55, 4.6] };
export const seatAt = (i, n) => { const a = -Math.PI / 2 + Math.PI + (i / Math.max(1, n)) * Math.PI * 2; return { x: TABLE.x + Math.cos(a) * 3.1, z: TABLE.z + Math.sin(a) * 3.1, ry: Math.atan2(TABLE.x - (TABLE.x + Math.cos(a)), TABLE.z - (TABLE.z + Math.sin(a))) }; };

// Lockers: one per player, along the locker room's back wall and the left wall.
export const LOCKERS = [];
for (let i = 0; i < 8; i++) LOCKERS.push({ i, x: -14.35 + i * 0.86, z: -8.45, ry: 0 });
for (let i = 0; i < 4; i++) LOCKERS.push({ i: 8 + i, x: -14.45, z: -6.6 + i * 0.86, ry: Math.PI / 2 });
export const lockerSpot = (i) => { const L = LOCKERS[i % LOCKERS.length]; return { x: L.x + Math.sin(L.ry) * 1.05, z: L.z + Math.cos(L.ry) * 1.05, ry: L.ry + Math.PI }; };

// Somewhere to sit: { x, z, ry (the way the sitter faces), y (seat height), anim }.
const seatRow = (cx, cz, ry, n, gap, y, anim = 'sit') => Array.from({ length: n }, (_, i) => { const o = (i - (n - 1) / 2) * gap; return { x: cx + Math.cos(ry) * o, z: cz - Math.sin(ry) * o, ry, y, anim }; });
export const SEATS = [
  ...seatRow(-3.2, -6.55, 0, 3, 0.68, 0.3).map((s, i) => ({ ...s, id: `sofaL${i}`, label: 'Sit on the sofa' })),
  ...seatRow(3.2, -6.55, 0, 3, 0.68, 0.3).map((s, i) => ({ ...s, id: `sofaR${i}`, label: 'Sit on the sofa' })),
  { id: 'armL', x: -5.4, z: 6.4, ry: Math.PI * 0.8, y: 0.3, anim: 'sit', label: 'Sit in the armchair' },
  { id: 'armR', x: 5.4, z: 6.4, ry: -Math.PI * 0.8, y: 0.3, anim: 'sit', label: 'Sit in the armchair' },
  ...seatRow(-11, -4.6, 0, 3, 0.8, 0.28).map((s, i) => ({ ...s, id: `bench${i}`, label: 'Sit on the bench' })),
  ...[0, 1, 2].map((i) => ({ id: `stool${i}`, x: 8.8 + i * 1.2, z: 2.4, ry: Math.PI, y: 0.42, anim: 'sit', label: 'Sit at the bar' })),
  ...[[0, -0.8], [1, 0.8]].map(([i, dx]) => ({ id: `cafe${i}`, x: 11.6 + dx * 1.3, z: 7, ry: dx < 0 ? Math.PI / 2 : -Math.PI / 2, y: 0.3, anim: 'sit', label: 'Sit at the café table' })),
  ...[0, 1, 2, 3].map((i) => { const a = (i / 4) * Math.PI * 2 + 0.4; return { id: `spring${i}`, x: 11.4 + Math.cos(a) * 1.15, z: -5.2 + Math.sin(a) * 0.85, ry: Math.atan2(-Math.cos(a), -Math.sin(a)), y: 0, anim: 'soak', label: 'Soak in the hot spring' }; }),
  { id: 'gbench0', x: 8.3, z: -2, ry: Math.PI / 2, y: 0.28, anim: 'sit', label: 'Sit on the garden bench' },
  { id: 'gbench1', x: 8.3, z: -2.8, ry: Math.PI / 2, y: 0.28, anim: 'sit', label: 'Sit on the garden bench' },
];

// Stations: you step up, press USE, and the phone teaches one way of playing.
// teach: what it teaches; hold: how the phone is held there.
export const STATIONS = [
  { id: 'aim', room: 'training', x: -13.2, z: 2.6, ry: -Math.PI / 2, label: 'Aim range', teach: 'aim', hold: 'point', icon: '🎯', verb: 'Point and fire',
    how: 'Point your phone at the big screen. Targets pop up: hit them with FIRE.' },
  { id: 'tilt', room: 'training', x: -9.4, z: 3.4, ry: Math.PI, label: 'Marble table', teach: 'tilt', hold: 'flat', icon: '🟢', verb: 'Hold flat and tilt',
    how: 'Lay the phone flat in your hand and tilt it to roll the marble into the hole.' },
  { id: 'shake', room: 'training', x: -12.6, z: 7.2, ry: Math.PI, label: 'Punch bag', teach: 'shake', hold: 'shake', icon: '🥊', verb: 'Shake it',
    how: 'Grip the phone and shake it hard to punch the bag.' },
  { id: 'flick', room: 'training', x: -9.2, z: 7.4, ry: Math.PI, label: 'Darts', teach: 'flick', hold: 'any', icon: '🎯', verb: 'Flick to throw',
    how: 'Hold the phone like a dart and flick it forward, sharply.' },
  { id: 'twist', room: 'lockers', x: -8.3, z: -5.3, ry: Math.PI, label: 'Combination safe', teach: 'twist', hold: 'flat', icon: '🔐', verb: 'Twist to dial',
    how: 'Lay the phone flat and turn it like a dial until the number on your phone lights up.' },
  { id: 'coffee', room: 'snack', x: 13.6, z: 1.3, ry: Math.PI, label: 'Coffee machine', teach: 'hold', hold: 'any', icon: '☕', verb: 'Hold to brew',
    how: 'Press and hold BREW until the cup is full. Let go early and it spills.' },
  { id: 'soda', room: 'snack', x: 13.7, z: 5.4, ry: Math.PI / 2, label: 'Fridge', teach: 'shake', hold: 'shake', icon: '🥤', verb: 'Shake, then open',
    how: 'Shake the can up, then tap OPEN. The harder the shake, the bigger the fizz.' },
  { id: 'water', room: 'garden', x: 9.4, z: -7.6, ry: 0, label: 'Watering can', teach: 'tilt', hold: 'flat', icon: '🪴', verb: 'Tip to pour',
    how: 'Hold the phone flat and tip it forward to pour. Keep pouring until the flowers bloom.' },
  { id: 'jukebox', room: 'lounge', x: 6.2, z: 1.6, ry: -Math.PI / 2, label: 'Jukebox', teach: null, hold: 'any', icon: '🎵', verb: 'Dance party',
    how: 'Everyone in the lounge dances for a bit.' },
  { id: 'mirror', room: 'lockers', x: -13.9, z: -1.6, ry: -Math.PI / 2, label: 'Mirror', teach: null, hold: 'any', icon: '🪞', verb: 'Strike a pose',
    how: 'Have a look at yourself.' },
];

// Where the animals like to be, and how they get from room to room.
export const SPOTS = {
  lounge: [[-3, -4], [3, -4], [-4.5, 3], [4.5, 3.5], [0, 6], [-5.8, -1], [5.6, -2], [0, -4.6]],
  lockers: [[-11, -6.5], [-9, -3], [-13, -2]],
  training: [[-11, 2], [-9, 5.6], [-13, 4.8]],
  garden: [[10, -2], [13.4, -2.4], [9, -6.2], [13.6, -7.8], [11.4, -5.2]],
  snack: [[10, 4.5], [12.6, 3.6], [9.2, 7.4]],
};
export const CAT_BED = { x: -5.6, z: -7.6 };
export const SPRING = { x: 11.4, z: -5.2, rx: 1.9, rz: 1.45 };

// A route from one room to another through the doorways (rooms are few: a search is enough).
export function route(from, to) {
  if (from === to) return [];
  const prev = { [from]: null }, q = [from];
  while (q.length) {
    const r = q.shift();
    if (r === to) break;
    for (const d of DOORS) {
      const n = d.a === r ? d.b : d.b === r ? d.a : null;
      if (n && !(n in prev) && n !== 'outside') { prev[n] = { r, d }; q.push(n); }
    }
  }
  if (!(to in prev)) return [];
  const path = [];
  for (let r = to; prev[r]; r = prev[r].r) path.unshift({ x: prev[r].d.x, z: prev[r].d.z });
  return path;
}

// Solid things a character bumps into: { x0, x1, z0, z1 } boxes and { x, z, r } circles.
export const BLOCKS = [
  // sofas and their coffee tables
  { x0: -4.3, x1: -2.1, z0: -7.4, z1: -6.2 }, { x0: 2.1, x1: 4.3, z0: -7.4, z1: -6.2 },
  { x0: -3.9, x1: -2.5, z0: -5.4, z1: -4.8 }, { x0: 2.5, x1: 3.9, z0: -5.4, z1: -4.8 },
  // the locker banks
  { x0: -14.8, x1: -7.6, z0: -9, z1: -8.0 }, { x0: -15, x1: -14.0, z0: -7.1, z1: -3.2 },
  // the bench in the locker room
  { x0: -12.2, x1: -9.8, z0: -4.95, z1: -4.45 },
  // the snack bar counter and the back counter
  { x0: 8.2, x1: 11.8, z0: 1.35, z1: 2.0 }, { x0: 12.4, x1: 15, z0: 0.15, z1: 0.8 }, { x0: 14.3, x1: 15, z0: 4.6, z1: 6.2 },
  // garden bench, flower bed
  { x0: 7.4, x1: 7.9, z0: -3.2, z1: -1.6 }, { x0: 8.4, x1: 10.6, z0: -8.9, z1: -8.2 },
  // training kit: the marble table, the aim board, the dartboard; the safe in the locker room
  { x0: -9.7, x1: -8.7, z0: 6.0, z1: 6.45 }, { x0: -8.85, x1: -7.75, z0: -6.75, z1: -5.95 },
  { x0: -10.2, x1: -8.6, z0: 2.2, z1: 2.95 }, { x0: -15, x1: -14.3, z0: 1.4, z1: 3.8 },
  // the jukebox
  { x0: 6.3, x1: 6.85, z0: 1.0, z1: 2.2 },
];
export const ROUND = [
  { x: TABLE.x, z: TABLE.z, r: TABLE.r + 0.1 },
  { x: -12.6, z: 6.3, r: 0.45 },                               // the punch bag
  { x: 11.6, z: 7, r: 0.55 },                                  // café table
  { x: -6.3, z: -8.3, r: 0.5 }, { x: 6.3, z: -8.3, r: 0.5 },   // big plants
  { x: -6.3, z: 8.3, r: 0.5 }, { x: 6.3, z: 8.3, r: 0.5 },
];
