import test from 'node:test';
import assert from 'node:assert/strict';
import { GAMES, gameById } from '../public/games/index.js';

const people = [{ id: 'a', name: 'Ana', color: '#f00' }, { id: 'b', name: 'Ben', color: '#0f0' }];
const input = (o = {}) => ({ x: 0.5, y: 0.5, roll: 0, tx: 0, ty: 0, energy: 0, spin: 0, held: {}, hits: {}, live: true, ...o });

// Runs a game with inputs chosen each step by drive(t, id). Returns the final state.
function play(game, players, drive, seconds) {
  const s = game.setup(players);
  const buzzed = [];
  for (let t = 0; t < seconds && !s.over; t += 1 / 60) {
    game.update(s, 1 / 60, { players: players.map((p) => ({ ...p, input: input(drive(t, p.id, s)) })), buzz: (id) => buzzed.push(id), mode: 'huddle' });
  }
  return { s, buzzed };
}

test('every game follows the contract', () => {
  for (const g of GAMES) {
    for (const k of ['id', 'name', 'tagline', 'how']) assert.equal(typeof g[k], 'string', `${g.id}.${k}`);
    assert.ok(['point', 'flat', 'shake', 'pad', 'any'].includes(g.hold));
    const s = g.setup(people);
    g.update(s, 1 / 60, { players: people.map((p) => ({ ...p, input: input() })), buzz() {}, mode: 'huddle' });
    assert.doesNotThrow(() => JSON.parse(JSON.stringify(s)), 'state is plain data');
    const v = g.phone(s, people[0]);
    assert.ok(typeof v.title === 'string' || v.layout === 'gamepad');
  }
});

test('every short game ends with a ranking of its players', () => {
  for (const g of GAMES.filter((k) => !['spellroad', 'playground', 'nightshift'].includes(k.id))) {
    const { s } = play(g, people, (t, id) => ({ x: 0.5 + 0.4 * Math.sin(t * 9), y: 0.5 + 0.3 * Math.sin(t * 7), tx: 1, ty: 0, energy: id === 'a' && Math.sin(t * 5) > 0 ? 18 : 0, hits: Math.floor(t * 60) % 50 === 0 ? { flick: 1, pick0: 1, pick1: 1 } : {}, raw: { o: [0, 30, 0], a: [Math.floor(t * 60) % 80 < 3 ? 25 : 0, 0, 0], g: [0, 0, 9.8], r: [0, 0, 0], t: [[0.5 + 0.2 * Math.sin(t), 0.5]] } }), 400);
    assert.ok(Array.isArray(s.over), `${g.id} ends`);
    assert.deepEqual(s.over.map((r) => r.id).sort(), ['a', 'b']);
    assert.ok(s.over[0].score >= s.over[1].score);
  }
});

test('comet cutter: a fast swing through a comet scores, a slow pass does not', () => {
  const g = gameById('comet-cutter');
  const one = [people[0]];
  const run = (speed) => {
    const s = g.setup(one);
    s.t = 0; s.next = 999;
    s.comets.push({ id: 1, kind: 'plain', x: 800, y: 450, r: 48, vx: 0, vy: 0, owner: null });
    let x = 0.3;
    for (let i = 0; i < 40 && s.comets.length; i++) {
      x += speed / 60;
      g.update(s, 1 / 60, { players: [{ ...one[0], input: input({ x, y: 0.5 }) }], buzz() {} });
      if (s.comets[0]) { s.comets[0].x = 800; s.comets[0].y = 450; s.comets[0].vy = 0; }
    }
    return s.scores.a;
  };
  assert.equal(run(1.5), 1);    // 1.5 screens a second
  assert.equal(run(0.2), 0);
});

test('comet cutter: a mine costs three and buzzes the phone', () => {
  const g = gameById('comet-cutter');
  const s = g.setup([people[0]]);
  s.t = 0; s.next = 999;
  s.comets.push({ id: 1, kind: 'mine', x: 800, y: 450, r: 44, vx: 0, vy: 0, owner: null });
  const buzzed = [];
  for (const x of [0.3, 0.45, 0.6]) g.update(s, 1 / 60, { players: [{ ...people[0], input: input({ x, y: 0.5 }) }], buzz: (id) => buzzed.push(id) });
  assert.equal(s.scores.a, -3);
  assert.deepEqual(buzzed, ['a']);
});

test('tilt derby: tilting one way rolls you off; staying level outlasts that', () => {
  const g = gameById('tilt-derby');
  const { s } = play(g, people, (t, id) => (id === 'a' ? { tx: 1 } : {}), 30);
  const a = s.marbles.find((m) => m.id === 'a');
  assert.ok(a.out > 0, 'a fell');
  assert.ok(s.scores.b >= s.scores.a);
});

test('tilt derby: one player gets drones to play against', () => {
  const s = gameById('tilt-derby').setup([people[0]]);
  assert.equal(s.marbles.filter((m) => m.bot).length, 2);
});

test('freeze rocket: shaking on green climbs, shaking on red is caught', () => {
  const g = gameById('freeze-rocket');
  const good = play(g, people, (t, id, s) => ({ energy: id === 'a' && s.phase === 'go' ? 22 : 0 }), 20).s;
  assert.ok(good.rockets.a.h > 0.3);
  assert.equal(good.rockets.b.h, 0);

  const s = g.setup([people[0]]);
  s.t = 0; s.phase = 'stop'; s.left = 3; s.since = 1; s.rockets.a.h = 0.5;
  const buzzed = [];
  g.update(s, 1 / 60, { players: [{ ...people[0], input: input({ energy: 20 }) }], buzz: (id) => buzzed.push(id) });
  assert.ok(Math.abs(s.rockets.a.h - 0.38) < 1e-9);
  assert.deepEqual(buzzed, ['a']);
});
