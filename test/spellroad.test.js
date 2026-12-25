import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, update, phone, ENEMIES, makeItem } from '../public/games/spellroad/sim.js';
import { STOPS, SCENERY, RIVER, WORLD, moveBody } from '../public/games/spellroad/world.js';

const people = [{ id: 'a', name: 'Ana', color: '#f00' }, { id: 'b', name: 'Ben', color: '#0f0' }];
const input = (o = {}) => ({ x: 0.5, y: 0.5, roll: 0, tx: 0, ty: 0, energy: 0, spin: 0, held: {}, hits: {}, live: true, ...o });
const step = (s, players, drive = () => ({}), n = 1, buzzed = []) => { for (let i = 0; i < n; i++) update(s, 1 / 60, { players: players.map((p) => ({ ...p, input: input(drive(p.id, i)) })), buzz: (id) => buzzed.push(id), mode: 'huddle' }); };
const foe = (s, type, x, y, hp = 50) => { const e = { id: s.nid++, type, x, y, hp, maxHp: hp, st: 'chase', tm: 0, cd: 9, face: 0, hurt: 0, burn: 0, burnDps: 0, chill: 0, slow: 0, frozen: 0, stun: 0, kx: 0, ky: 0, ax: 0, ay: 0, born: 0, goal: 'hero' }; s.enemies.push(e); return e; };
const quiet = (players = people) => { const s = setup(players); s.enemies = []; s.wave = 1; return s; };
// Queue elements on one frame, cast on the next, as a phone would.
const cast = (s, players, id, els, how = 'cast') => { step(s, players, () => ({}), 30); step(s, players, (p) => (p === id ? { hits: Object.fromEntries(els.map((e) => [e, els.filter((k) => k === e).length])) } : {})); step(s, players, (p) => (p === id ? { hits: { [how]: 1 } } : {})); };

test('the land: scenery is the same every time, keeps off the road, and bodies stay out of the river', () => {
  assert.ok(SCENERY.length > 150);
  for (const o of SCENERY) assert.ok(Math.abs(o.y) >= 4.2, 'nothing grows on the road');
  const e = { x: RIVER.x0 - 2, y: 8 };
  for (let i = 0; i < 200; i++) moveBody(e, 0.2, 0, 0.5);
  assert.ok(e.x < RIVER.x0, 'the river stops you away from the bridge');
  const b = { x: RIVER.x0 - 2, y: 0 };
  for (let i = 0; i < 200; i++) moveBody(b, 0.2, 0, 0.5);
  assert.ok(b.x > RIVER.x1, 'the bridge lets you across');
  const g = { x: 40, y: 0 };
  for (let i = 0; i < 200; i++) moveBody(g, 0.2, 0, 0.5, WORLD.x0, STOPS[0].gate);
  assert.ok(g.x <= STOPS[0].gate - 0.5, 'the hedge holds');
});

test('a run starts at the meadow with thornlings coming, heroes penned in by the first hedge', () => {
  const s = setup(people);
  assert.equal(s.stop, 0); assert.equal(s.maxX, STOPS[0].gate);
  assert.equal(s.enemies.length, 5);
  step(s, people, () => ({}), 30);
  assert.doesNotThrow(() => JSON.parse(JSON.stringify(s)));
});

test('elements queue up to three, and a cast spends them', () => {
  const s = quiet();
  step(s, people, (id) => (id === 'a' ? { hits: { fire: 2 } } : {}));
  step(s, people, (id) => (id === 'a' ? { hits: { frost: 1, stone: 1 } } : {}));
  assert.equal(s.heroes[0].q.length, 3);
  assert.deepEqual(phone(s, people[0]).queue, s.heroes[0].q);
  step(s, people, (id) => (id === 'a' ? { hits: { flick: 1 } } : {}));    // a flick of the phone casts
  assert.equal(s.heroes[0].q.length, 0);
  assert.equal(s.shots.length, 1, 'stone in the mix makes a boulder');
});

test('fire sprays and burns; frost three times freezes; a boulder shatters the frozen', () => {
  const s = quiet();
  const h = s.heroes[0]; h.face = 0;
  const e = foe(s, 'brute', h.x + 4, h.y, 500);
  cast(s, people, 'a', ['fire']);
  assert.ok(e.hp < 500); assert.ok(e.burn > 0);
  const hp = e.hp; step(s, people, () => ({}), 60);
  assert.ok(e.hp < hp - 2, 'it keeps burning');
  e.burn = 0;
  cast(s, people, 'a', ['frost', 'frost', 'frost']);
  assert.ok(e.frozen > 0, 'three frost freezes');
  const before = e.hp;
  cast(s, people, 'a', ['stone']);
  step(s, people, () => ({}), 20);
  assert.ok(before - e.hp >= 27, `a boulder shatters for more (${before - e.hp})`);
});

test('a cast asked for during the cool-down is thrown as soon as it can be', () => {
  const s = quiet();
  const h = s.heroes[0]; h.face = 0;
  foe(s, 'brute', h.x + 4, h.y, 5000);
  step(s, people, (id) => (id === 'a' ? { hits: { cast: 1 } } : {}));            // a bonk: starts the cool-down
  assert.ok(h.cd > 0);
  step(s, people, (id) => (id === 'a' ? { hits: { stone: 1 } } : {}));
  step(s, people, (id) => (id === 'a' ? { hits: { flick: 1 } } : {}));           // too early
  assert.equal(s.shots.length, 0);
  step(s, people, () => ({}), 30);
  assert.equal(h.q.length, 0, 'it went off by itself');
});

test('storm leaps between monsters', () => {
  const s = quiet();
  const h = s.heroes[0]; h.face = 0;
  const a = foe(s, 'thornling', h.x + 5, h.y, 99), b = foe(s, 'thornling', h.x + 8, h.y + 2, 99), far = foe(s, 'thornling', h.x + 30, h.y, 99);
  cast(s, people, 'a', ['storm', 'storm']);
  assert.ok(a.hp < 99 && b.hp < 99, 'both near ones are struck');
  assert.equal(far.hp, 99);
  assert.equal(s.fx.at(-1).k, 'bolt');
});

test('lifting the phone wards: life heals friends nearby, stone shields, storm hastens', () => {
  const s = quiet();
  const [a, b] = s.heroes;
  b.x = a.x + 2; b.y = a.y; b.hp = 40; a.hp = 50;
  cast(s, people, 'a', ['life', 'stone', 'storm'], 'raise');
  assert.ok(a.hp > 50 && b.hp > 40);
  assert.ok(a.shield > 0 && a.haste > 0);
  const hp = a.hp; a.inv = 0;
  const e = foe(s, 'thornling', a.x + 0.9, a.y, 99); e.cd = 0;
  step(s, people, () => ({}), 40);
  assert.ok(a.shield < 30 || a.hp === hp, 'the shield took the bite');
});

test('a spray singes a friend standing in it', () => {
  const s = quiet();
  const [a, b] = s.heroes;
  a.face = 0; b.x = a.x + 3; b.y = a.y; b.inv = 0;
  foe(s, 'brute', a.x + 6, a.y, 500);
  cast(s, people, 'a', ['fire', 'fire']);
  assert.ok(b.hp < 100);
});

test('two frost bolts freeze a hero; shaking the phone breaks the ice sooner', () => {
  const frozenFor = (energy) => {
    const s = quiet([people[0]]);
    const h = s.heroes[0]; h.inv = 0;
    foe(s, 'thornling', 99999, 0);
    for (let k = 0; k < 2; k++) { s.shots.push({ id: s.nid++, x: h.x + 1, y: h.y, vx: -11, vy: 0, r: 0.35, dmg: 1, from: 'e', life: 2, kind: 'frost', chill: true }); step(s, [people[0]], () => ({}), 40); h.inv = 0; }
    assert.ok(h.frozen > 0, 'frozen');
    assert.match(phone(s, people[0]).note, /Shake/);
    let n = 0; while (h.frozen > 0 && n < 600) { step(s, [people[0]], () => ({ energy })); n++; }
    return n;
  };
  const still = frozenFor(0), shaking = frozenFor(20);
  assert.ok(shaking < still / 3, `shaking ${shaking} frames, waiting ${still}`);
});

test('stop 1: clearing both waves opens the hedge and leaves a chest', () => {
  const s = setup(people);
  s.enemies = []; step(s, people);
  assert.equal(s.wave, 1); assert.ok(s.enemies.some((e) => e.type === 'brute'));
  s.enemies = []; step(s, people);
  assert.equal(s.phase, 'travel'); assert.equal(s.maxX, STOPS[1].gate); assert.equal(s.chests.length, 1);
});

const goTo = (s, n) => { while (s.stop < n) { if (s.phase === 'fight') { if (STOPS[s.stop].id === 'ambush') { s.enemies = []; s.wave = 1; step(s, people); } else if (s.cart) { s.cart.x = 999; step(s, people); } else if (s.stones) { for (const o of s.stones) o.lit = true; step(s, people); } } for (const h of s.heroes) { h.x = STOPS[s.stop + 1].trigger + 1; h.y = 0; } step(s, people); } };

test('stop 2: the cart rolls only with a mage beside it, monsters go for it, life mends it', () => {
  const s = setup(people);
  goTo(s, 1);
  assert.equal(STOPS[s.stop].id, 'escort');
  s.enemies = []; s.spawnT = 999;
  const c = s.cart, x0 = c.x;
  for (const h of s.heroes) { h.x = c.x - 20; }
  step(s, people, () => ({}), 60);
  assert.equal(c.x, x0, 'alone, it stays');
  s.heroes[0].x = c.x - 2; s.heroes[0].y = 1.5;
  step(s, people, () => ({}), 60);
  assert.ok(c.x > x0 + 1.5, 'beside it, it rolls');
  const e = foe(s, 'thornling', c.x + 3, 0, 999); e.goal = 'cart'; e.cd = 0;
  s.heroes[0].x = c.x - 5; s.heroes[0].y = 0;
  step(s, people, () => ({}), 200);
  assert.ok(c.hp < c.maxHp, 'the thornling chews on the cart');
  s.enemies = [];
  const hurt = c.hp; s.heroes[0].x = c.x - 2; s.heroes[0].face = 0;
  cast(s, people, 'a', ['life', 'life'], 'raise');
  assert.ok(c.hp > hurt, 'life mends it');
  c.x = STOPS[1].cart.to; step(s, people);
  assert.equal(s.phase, 'travel');
});

test('stop 3: each stone wakes only to its own element', () => {
  const s = setup(people);
  goTo(s, 2);
  s.enemies = []; s.spawnT = 999;
  const stone = s.stones[0], h = s.heroes[0];
  h.x = stone.x - 5; h.y = stone.y; h.face = 0;
  cast(s, people, 'a', ['frost', 'frost', 'frost']);
  assert.equal(stone.p, 0, 'the wrong element does nothing');
  cast(s, people, 'a', [stone.el, stone.el, stone.el]);
  assert.equal(stone.lit, true);
  for (const o of s.stones) o.lit = true;
  step(s, people);
  assert.equal(s.phase, 'travel');
});

test('stop 4: Old Cairn is warded until the right element breaks it; then it can be killed and the run is won', () => {
  const s = setup(people);
  goTo(s, 3);
  const boss = s.enemies.find((e) => e.type === 'cairn');
  assert.ok(boss && boss.ward === 1 && boss.wardEl === 'fire');
  boss.born = 0; boss.cd = 999;
  const h = s.heroes[0]; h.x = boss.x - 5; h.y = boss.y; h.face = 0; for (const k of s.heroes) k.inv = 999;
  const hp = boss.hp;
  cast(s, people, 'a', ['fire', 'fire', 'fire']);
  assert.equal(boss.hp, hp, 'fire does nothing to a ward of fire');
  assert.equal(boss.ward, 1);
  let tries = 0;
  while (boss.ward > 0 && tries++ < 10) { cast(s, people, 'a', ['frost', 'frost', 'frost']); step(s, people, () => ({}), 30); }
  assert.equal(boss.ward, 0, 'frost breaks it');
  assert.ok(boss.stagger > 0);
  cast(s, people, 'a', ['fire', 'fire', 'fire']); step(s, people, () => ({}), 30);
  assert.ok(boss.hp < hp, 'now it bleeds');
  boss.hp = 1; cast(s, people, 'a', ['fire']); step(s, people, () => ({}), 30);
  assert.ok(s.won > 0);
  step(s, people, () => ({}), 420);
  assert.equal(s.over.length, 2); assert.ok(s.over[0].score >= 50);
});

test('going down: a friend lifts you; alone, shaking burns an ember; all down with none left ends it', () => {
  let s = quiet();
  let [a, b] = s.heroes; foe(s, 'thornling', 99999, 0);
  a.hp = 0; a.down = 14; b.x = a.x + 1; b.y = a.y;
  step(s, people, () => ({}), 150);
  assert.equal(a.down, 0); assert.equal(s.embers, 3);
  s = quiet([people[0]]); foe(s, 'thornling', 99999, 0);
  a = s.heroes[0]; a.hp = 0; a.down = 14;
  step(s, [people[0]], () => ({ energy: 22 }), 260);
  assert.equal(a.down, 0); assert.equal(s.embers, 2);
  s = quiet(); foe(s, 'thornling', 99999, 0); s.embers = 0;
  for (const h of s.heroes) { h.hp = 0; h.down = 14; }
  step(s, people, () => ({}), 400);
  assert.deepEqual(s.over.map((r) => r.id).sort(), ['a', 'b']);
});

test('the phone: gamepad with elements, gestures and a private bag; equip and drop work', () => {
  const s = quiet(); foe(s, 'thornling', 99999, 0);
  const [a] = s.heroes;
  const staff = { id: 7001, kind: 'staff', type: 'fire', r: 2, name: 'Starlit Fire Staff' }, robe = { id: 7002, kind: 'robe', type: 'plate', r: 0, name: 'Warded Robe' }, staff2 = { id: 7003, kind: 'staff', type: 'frost', r: 0, name: 'Frost Staff' };
  for (const [i, item] of [staff2, robe, staff].entries()) s.loot.push({ id: 100 + i, kind: 'item', item, x: a.x, y: a.y, vx: 0, vy: 0, age: 1 });
  s.heroes[1].x = a.x + 9;
  step(s, people, () => ({}), 5);
  assert.equal(a.eq.staff.id, 7001); assert.equal(a.eq.robe.id, 7002); assert.equal(a.maxHp, 145);
  assert.deepEqual(a.bag.map((i) => i.id), [7003]);
  const v = phone(s, people[0]), other = phone(s, people[1]);
  assert.equal(v.layout, 'gamepad'); assert.equal(v.elements.length, 5); assert.deepEqual(v.gestures, ['flick', 'raise']);
  assert.equal(v.bag[0].name, 'Frost Staff'); assert.equal(other.bag.length, 0);
  assert.match(v.equip.staff.stat, /Fire spells \+/);
  step(s, people, (id) => (id === 'a' ? { hits: { 'eq:7003': 1 } } : {}));
  assert.equal(a.eq.staff.id, 7003);
  step(s, people, (id) => (id === 'a' ? { hits: { 'drop:7001': 1 } } : {}));
  assert.equal(s.loot.filter((l) => l.kind === 'item').length, 1);
});

test('a long careless fight never throws and nobody leaves the land', () => {
  for (let run = 0; run < 3; run++) {
    const s = setup(people);
    for (let i = 0; i < 60 * 80 && !s.over; i++) {
      const t = i / 60, els = ['fire', 'frost', 'storm', 'stone', 'life'];
      update(s, 1 / 60, { players: people.map((p, k) => ({ ...p, input: input({ tx: Math.cos(t * 0.4 + k * 2), ty: Math.sin(t * 0.3 + k), energy: i % 200 < 30 ? 20 : 0, hits: i % 14 === 0 ? { [els[(i / 14 + k) % 5 | 0]]: 1 } : i % 45 === 7 ? { [k ? 'cast' : 'flick']: 1 } : i % 130 === 9 ? { raise: 1, up: 1 } : {} }) })), buzz() {}, mode: 'huddle' });
      if (i % 30 === 0) { phone(s, people[0]); for (const h of s.heroes) { assert.ok(h.x >= WORLD.x0 && h.x <= WORLD.x1 && Math.abs(h.y) <= 13, 'hero on the land'); assert.ok(Number.isFinite(h.x + h.y + h.hp)); } for (const e of s.enemies) assert.ok(Number.isFinite(e.x + e.y + e.hp), `${e.type} is somewhere real`); }
    }
    JSON.stringify(s);
  }
});

test('items: every kind drops and the boss table is never common', () => {
  const kinds = new Set();
  for (let i = 0; i < 300; i++) kinds.add(makeItem(Math.random, 1).kind);
  assert.deepEqual([...kinds].sort(), ['charm', 'robe', 'staff']);
  for (let i = 0; i < 40; i++) assert.ok(makeItem(Math.random, 3, 1).r >= 1);
  assert.ok(ENEMIES.cairn.hp > 500);
});
