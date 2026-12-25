// The five group games: each one's own rules.
import test from 'node:test';
import assert from 'node:assert/strict';
import tug from '../public/games/tug.js';
import spud from '../public/games/spud.js';
import splat from '../public/games/splat.js';
import derby from '../public/games/derby.js';
import scribble from '../public/games/scribble.js';

const P = ['a', 'b', 'c', 'd'].map((id, i) => ({ id, name: id.toUpperCase(), color: ['#f00', '#0f0', '#00f', '#ff0'][i] }));
const input = (o = {}) => ({ x: 0.5, y: 0.5, roll: 0, tx: 0, ty: 0, energy: 0, spin: 0, held: {}, hits: {}, live: true, raw: null, ...o });
const run = (g, s, players, drive, n = 1, buzzed = []) => { for (let i = 0; i < n && !s.over; i++) g.update(s, 1 / 60, { players: players.map((p) => ({ ...p, input: input(drive(p.id, s, i)) })), buzz: (id, ms) => buzzed.push(id), mode: 'huddle' }); return buzzed; };

test('heave ho: teams are split evenly, and the side that shakes on the shout wins', () => {
  const s = tug.setup(P);
  assert.deepEqual(Object.values(s.team).sort(), [0, 0, 1, 1]);
  const onShout = (st) => (st.t % 1.2) / 1.2 < 0.36;
  // Team 0 shakes only on the shout; team 1 shakes only between shouts: same effort, wrong moment.
  run(tug, s, P, (id, st) => ({ energy: st.t > 0 && (st.team[id] === 0) === onShout(st) ? 20 : 0 }), 60 * 120);
  assert.ok(s.over, 'the match ends');
  assert.equal(s.wins[0], 2); assert.equal(s.wins[1], 0);
  assert.equal(s.team[s.over[0].id], 0);
  assert.equal(tug.phone(s, P[0]).bg !== tug.phone(s, P[1]).bg, true, 'each phone wears its team colour');
});

test('heave ho: one player gets a computer team to pull against, and a late joiner goes to the smaller side', () => {
  const s = tug.setup([P[0]]);
  assert.equal(s.cpu, true);
  run(tug, s, [P[0], P[1], P[2]], () => ({}), 2);
  assert.equal(Object.values(s.team).filter((k) => k === 1).length >= 1, true);
});

test('hot spud: only the holder can throw; a flick passes it on; the fuse costs the holder a life', () => {
  const s = spud.setup(P);
  run(spud, s, P, () => ({}), 60 * 3 + 5);
  const first = s.holder; assert.ok(first);
  const view = spud.phone(s, P.find((p) => p.id === first));
  assert.match(view.title, /YOU HAVE IT/); assert.deepEqual(view.gestures, ['flick']);
  assert.match(spud.phone(s, P.find((p) => p.id !== first)).text, /Safe/);
  s.fuse = 99;
  run(spud, s, P, (id) => (id !== first ? { hits: { flick: 1 } } : {}), 30);
  assert.equal(s.holder, first, 'someone else flicking does nothing');
  run(spud, s, P, (id) => (id === first ? { hits: { flick: 1 } } : {}), 2);
  assert.notEqual(s.holder, first);
  const second = s.holder;
  run(spud, s, P, () => ({}), 40);
  s.fuse = 0.01; const buzzed = run(spud, s, P, () => ({}), 3);
  assert.equal(s.lives[second], 2); assert.ok(buzzed.includes(second));
});

test('hot spud: tilting left as you flick sends it the other way round', () => {
  const s = spud.setup(P); run(spud, s, P, () => ({}), 60 * 3 + 5); s.fuse = 99;
  const h = s.holder, i = s.order.indexOf(h);
  run(spud, s, P, () => ({}), 40);
  run(spud, s, P, (id) => (id === h ? { hits: { toss: 1 }, tx: -0.9 } : {}), 2);
  assert.equal(s.holder, s.order[(i + 3) % 4]);
});

test('hot spud: it runs to a last one standing and ranks everyone; alone you face two robots', () => {
  const s = spud.setup(P);
  run(spud, s, P, (id, st) => (st.holder === id && Math.random() < 0.05 ? { hits: { flick: 1 } } : {}), 60 * 600);
  assert.equal(s.over.length, 4);
  assert.equal(s.lives[s.over[0].id] > 0, true);
  assert.equal(spud.setup([P[0]]).order.length, 3);
});

test('splat wall: pointing paints, the can runs dry, shaking refills it, and the score is your share of the wall', () => {
  const s = splat.setup(P.slice(0, 2));
  run(splat, s, P.slice(0, 2), () => ({}), 60 * 3 + 2);
  run(splat, s, P.slice(0, 2), (id, st, i) => (id === 'a' ? { x: 0.1 + (i % 200) / 250, y: 0.3 + 0.4 * ((Math.floor(i / 200) % 4) / 4) } : { x: 0.9, y: 0.9 }), 60 * 12);
  assert.ok(s.score.a > s.score.b * 3, `a ${s.score.a}, b ${s.score.b}`);
  assert.ok(s.cans.a.tank < 0.05, 'the can is dry');
  assert.match(splat.phone(s, P[0]).title, /SHAKE/);
  run(splat, s, P.slice(0, 2), (id) => (id === 'a' ? { energy: 20, x: 0.5, y: 0.5 } : { x: 0.9, y: 0.9 }), 80);
  assert.ok(s.cans.a.tank > 0.9, 'shaking fills it');
  run(splat, s, P.slice(0, 2), () => ({ x: 0.5, y: 0.5 }), 60 * 60);
  assert.equal(s.over[0].id, 'a'); assert.ok(s.over[0].score > 5 && s.over[0].score <= 100);
});

test('splat wall: painting over someone takes their wall', () => {
  const s = splat.setup(P.slice(0, 2)); s.t = 1;
  run(splat, s, P.slice(0, 2), (id) => (id === 'a' ? { x: 0.5, y: 0.5 } : { x: 0.05, y: 0.05 }), 5);
  const mine = s.score.a; assert.ok(mine > 5);
  run(splat, s, P.slice(0, 2), (id) => (id === 'b' ? { x: 0.5, y: 0.5 } : { x: 0.95, y: 0.95 }), 5);
  assert.ok(s.score.a < mine + 20 && s.score.b > mine - 2);
});

test('big catch: a landed fish adds its length to your total, and the clock ends it', () => {
  const s = derby.setup(P.slice(0, 2));
  run(derby, s, P.slice(0, 2), () => ({}), 60 * 3 + 2);
  const rod = s.rods.a; rod.ph = 'reel'; rod.fish = { name: 'Pike', size: 60, color: '#fff' }; rod.dist = 0.02; rod.tension = 0.2; rod.run = 9;
  run(derby, s, P.slice(0, 2), () => ({ raw: { o: [0, 30, 0], a: [0, 0, 0], g: [0, 0, 9.8], r: [0, 0, 0], t: [] } }), 3);
  assert.equal(s.total.a, 60); assert.equal(s.best.a, 60);
  assert.equal(derby.phone(s, P[0]).raw, true);
  s.left = 0.05; run(derby, s, P.slice(0, 2), () => ({}), 60 * 5);
  assert.equal(s.over[0].id, 'a'); assert.equal(s.over[0].score, 60);
});

test('scribble guess: the artist alone sees the word, their finger draws, guessers pick once, speed pays', () => {
  const s = scribble.setup(P);
  const artist = s.artist, others = P.filter((p) => p.id !== artist);
  const av = scribble.phone(s, P.find((p) => p.id === artist));
  assert.equal(av.title, s.word.toUpperCase()); assert.ok(av.surface);
  const gv = scribble.phone(s, others[0]);
  assert.equal(gv.buttons.length, 4); assert.ok(gv.buttons.some((b) => b.label === s.word));
  assert.ok(!JSON.stringify(gv).toUpperCase().includes(`"TITLE":"${s.word.toUpperCase()}"`));
  run(scribble, s, P, (id, st, i) => (id === artist ? { raw: { t: [[0.2 + i * 0.01, 0.5]] } } : {}), 30);
  assert.ok(s.strokes[0].length > 10, 'the drawing appears');
  const right = s.choices.indexOf(s.word), wrong = (right + 1) % 4;
  run(scribble, s, P, (id) => (id === others[0].id ? { hits: { [`pick${right}`]: 1 } } : id === others[1].id ? { hits: { [`pick${wrong}`]: 1 } } : {}), 1);
  assert.ok(s.score[others[0].id] > 90); assert.equal(s.score[others[1].id], 0); assert.equal(s.score[artist], 25);
  run(scribble, s, P, (id) => (id === others[1].id ? { hits: { [`pick${right}`]: 1 } } : {}), 1);
  assert.equal(s.score[others[1].id], 0, 'one guess only');
  run(scribble, s, P, () => ({}), 60 * 10);
  run(scribble, s, P, (id) => (id === others[2].id ? { hits: { [`pick${right}`]: 1 } } : {}), 1);
  assert.ok(s.score[others[2].id] < s.score[others[0].id], 'slower is worth less');
  assert.equal(s.phase, 'show');
});

test('scribble guess: everyone draws in turn and it ends with a ranking; one player alone is sent home', () => {
  const s = scribble.setup(P), drew = new Set();
  run(scribble, s, P, (id, st) => { drew.add(st.artist); return st.phase === 'draw' && id !== st.artist ? { hits: { [`pick${st.choices.indexOf(st.word)}`]: 1 } } : {}; }, 60 * 600);
  assert.equal(s.over.length, 4); assert.equal(drew.size, 4);
  const lone = scribble.setup([P[0]]);
  run(scribble, lone, [P[0]], () => ({}), 60 * 8);
  assert.ok(lone.over);
});
