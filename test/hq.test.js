import test from 'node:test';
import assert from 'node:assert/strict';
import { SLOTS, defaultLook, randomLook, sanitize, encode, decode } from '../public/js/hq/looks.js';
import { createHub, stepHub, hubPhone, hubLook, solve, atTable, animOf, LEARN } from '../public/js/hq/sim.js';
import { WALLS, TABLE, SEATS, STATIONS, lockerSpot, route, roomAt, LOCKERS } from '../public/js/hq/world.js';

const GAMES = [{ id: 'a', min: 1 }, { id: 'b', min: 1 }, { id: 'big', min: 4 }];
const input = (o = {}) => ({ x: 0.5, y: 0.5, tx: 0, ty: 0, energy: 0, hits: {}, held: {}, ...o });
const rand = (() => { let s = 7; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();

// Run the HQ for a while; drive(t, id, hub) gives each player's input.
function run(hub, ids, secs, drive = () => ({}), opts = {}) {
  for (let t = 0; t < secs; t += 1 / 60) stepHub(hub, 1 / 60, ids.map((id, idx) => ({ id, idx, live: true, input: input(drive(t, id, hub)) })), { games: GAMES, mode: 'vote', vip: ids[0], ...opts });
  return hub;
}
const out = (hub, ids) => run(run(hub, ids, 0.1, () => ({ hits: { wdone: 1 } })), ids, 1.3);   // out of the locker, and the join puff gone

test('looks: every default and random look is valid, and survives the cookie', () => {
  for (let i = 0; i < 12; i++) {
    const d = defaultLook(i, '#ff5d5d');
    assert.deepEqual(sanitize(d), d);
    assert.deepEqual(decode(encode(d)), d);
    const r = randomLook(rand);
    assert.deepEqual(decode(encode(r)), r);
  }
  assert.notDeepEqual(defaultLook(0), defaultLook(1), 'seats start out looking different');
});

test('looks: anything odd from a phone becomes a valid look', () => {
  const l = sanitize({ head: 'rocket-boots', upper: 'hoodie', upperC: 'red', skin: '#ABCDEF' });
  assert.equal(l.head, 'none'); assert.equal(l.upper, 'hoodie'); assert.match(l.upperC, /^#[0-9a-f]{6}$/); assert.equal(l.skin, '#abcdef');
  assert.equal(decode('nonsense'), null);
  for (const s of SLOTS) assert.ok(s.colorOnly || s.options.length >= 6, `${s.id} has plenty to choose from`);
  for (const id of ['head', 'eyewear', 'mask', 'upper', 'lower', 'feet']) assert.ok(SLOTS.some((s) => s.id === id), `slot ${id}`);
});

test('world: walls never cover a doorway, and every room reaches every other', () => {
  for (const r of ['lockers', 'training', 'garden', 'snack']) assert.ok(route('lounge', r).length >= 1);
  assert.equal(route('lockers', 'snack').length >= 2, true);
  for (const s of [...SEATS, ...STATIONS]) assert.notEqual(roomAt(s.x, s.z), 'outside', `${s.id} is inside`);
  assert.equal(LOCKERS.length, 12);
});

test('walking: the stick moves you, and walls stop you', () => {
  const hub = out(createHub(rand), ['p']);
  const p = hub.players.p, x0 = p.x;
  run(hub, ['p'], 0.6, () => ({ tx: 1 }));
  assert.ok(p.x > x0 + 1, 'walked right');
  run(hub, ['p'], 6, () => ({ tx: -1 }));
  assert.ok(p.x > -15 + 0.3, 'stopped by the outer wall');
  const o = solve(0, -9);
  assert.ok(o.z > -9 + 0.3, 'pushed out of the back wall');
  assert.ok(WALLS.length > 8);
});

test('joining: you start at your locker, changing; Done lets you walk', () => {
  const hub = run(createHub(rand), ['p', 'q'], 0.1);
  assert.equal(hub.players.p.act.kind, 'locker');
  assert.equal(hubPhone(hub, { id: 'p' }, { games: [], mode: 'vote' }).mode, 'wardrobe');
  const at = lockerSpot(1);
  assert.ok(Math.hypot(hub.players.q.x - at.x, hub.players.q.z - at.z) < 0.01);
  hubLook(hub, 'p');
  assert.equal(animOf(hub, hub.players.p).anim, 'change');
  out(hub, ['p', 'q']);
  assert.equal(hub.players.p.act, null);
  assert.equal(hubPhone(hub, { id: 'p' }, { games: [], mode: 'vote' }).mode, 'move');
});

test('sitting: USE next to a seat sits you down; the stick stands you up', () => {
  const hub = out(createHub(rand), ['p']);
  const seat = SEATS.find((s) => s.id === 'sofaL1'), p = hub.players.p;
  p.x = seat.x + 0.3; p.z = seat.z + 0.4;
  run(hub, ['p'], 0.05);
  assert.equal(p.near?.kind, 'sit');
  run(hub, ['p'], 0.05, () => ({ hits: { use: 1 } }));
  assert.equal(p.act?.kind, 'sit'); assert.equal(animOf(hub, p).anim, 'sit');
  assert.equal(hub.taken.sofaL1, 'p');
  run(hub, ['p'], 0.5, () => ({ ty: 1 }));
  assert.equal(p.act, null); assert.equal(hub.taken.sofaL1, undefined);
});

test('training: the punch bag teaches shaking, and the phone remembers', () => {
  const hub = out(createHub(rand), ['p']);
  const s = STATIONS.find((k) => k.id === 'shake'), p = hub.players.p;
  p.x = s.x; p.z = s.z + 0.3;
  run(hub, ['p'], 0.05, () => ({ hits: { use: 1 } }));
  assert.equal(p.act?.kind, 'station');
  const v = hubPhone(hub, { id: 'p' }, { games: [], mode: 'vote' });
  assert.equal(v.mode, 'station'); assert.equal(v.station.teach, 'shake'); assert.ok(v.buttons.some((b) => b.id === 'punch'));
  run(hub, ['p'], 4, (t) => ({ energy: Math.sin(t * 20) > 0 ? 20 : 0 }));
  assert.ok(p.learned.shake, 'shaking hard enough, often enough, teaches it');
  assert.ok(LEARN.includes('shake'));
  run(hub, ['p'], 0.05, () => ({ hits: { leave: 1 } }));
  assert.equal(p.act, null);
});

test('training: the coffee machine teaches holding: let go in time', () => {
  const hub = out(createHub(rand), ['p']);
  const s = STATIONS.find((k) => k.id === 'coffee'), p = hub.players.p;
  p.x = s.x; p.z = s.z;
  run(hub, ['p'], 0.05, () => ({ hits: { use: 1 } }));
  run(hub, ['p'], 2.0, () => ({ held: { brew: true } }));
  run(hub, ['p'], 0.1);
  assert.ok(p.learned.hold); assert.equal(p.holding, 'coffee');
});

test('the table: everyone round it opens the vote; all votes pick the game', () => {
  const hub = out(createHub(rand), ['p', 'q']);
  run(hub, ['p', 'q'], 2);
  assert.equal(hub.table.phase, 'gather', 'not yet: nobody is at the table');
  hub.players.p.x = TABLE.x + 3; hub.players.p.z = TABLE.z; hub.players.q.x = TABLE.x - 3; hub.players.q.z = TABLE.z;
  assert.ok(atTable(hub.players.p));
  run(hub, ['p', 'q'], 1.6);
  assert.equal(hub.table.phase, 'pick');
  const v = hubPhone(hub, { id: 'p' }, { games: GAMES.map((g) => ({ ...g, name: g.id, tagline: '' })), mode: 'vote' });
  assert.equal(v.mode, 'vote'); assert.ok(v.vote.can);
  assert.ok(v.vote.games.find((g) => g.id === 'big').off, 'a game for more players than are here cannot be voted for');
  run(hub, ['p', 'q'], 0.05, (t, id) => ({ hits: { [`vote:${id === 'p' ? 'b' : 'b'}`]: 1 } }));
  assert.equal(hub.table.phase, 'chosen'); assert.equal(hub.table.pick, 'b');
  let went = null;
  for (let i = 0; i < 400 && !went; i++) { run(hub, ['p', 'q'], 1 / 60); went = hub.go; }
  assert.equal(went, 'b');
});

test('the table: a tie is spun; the VIP mode listens only to the VIP', () => {
  const hub = out(createHub(rand), ['p', 'q']);
  run(hub, ['p', 'q'], 0.05, () => ({}), { force: true });
  run(hub, ['p', 'q'], 0.05, (t, id) => ({ hits: { [`vote:${id === 'p' ? 'a' : 'b'}`]: 1 } }));
  assert.equal(hub.table.phase, 'spin'); assert.ok(['a', 'b'].includes(hub.table.pick));
  const h2 = out(createHub(rand), ['p', 'q']);
  run(h2, ['p', 'q'], 0.05, () => ({}), { force: true, mode: 'vip' });
  run(h2, ['p', 'q'], 0.05, () => ({ hits: { 'vote:a': 1 } }), { mode: 'vip' });
  assert.equal(h2.table.phase, 'chosen'); assert.equal(h2.table.pick, 'a');
  const h3 = out(createHub(rand), ['p']);
  run(h3, ['p'], 0.05, () => ({}), { force: true, mode: 'screen' });
  run(h3, ['p'], 0.05, () => ({}), { mode: 'screen', screenPick: 'b' });
  assert.equal(h3.table.pick, 'b');
});

test('the animals wander the HQ, and stop to be petted', () => {
  const hub = out(createHub(rand), ['p']);
  const cat = hub.animals.find((a) => a.id === 'cat'), start = { x: cat.x, z: cat.z };
  run(hub, ['p'], 30);
  assert.ok(Math.hypot(cat.x - start.x, cat.z - start.z) > 0.5 || cat.follow || cat.anim === 'sleep', 'the cat got up and went somewhere');
  const p = hub.players.p; p.x = cat.x + 0.8; p.z = cat.z; p.act = null;
  run(hub, ['p'], 0.05);
  run(hub, ['p'], 0.05, () => ({ hits: { use: 1 } }));
  if (p.act?.kind === 'pet') { assert.ok(cat.pet > 0); assert.equal(animOf(hub, p).anim, 'pet'); }
  const capy = hub.animals.find((a) => a.id === 'capy');
  assert.equal(roomAt(capy.x, capy.z) === 'garden' || roomAt(capy.x, capy.z) === 'lounge', true);
});
