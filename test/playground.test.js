import test from 'node:test';
import assert from 'node:assert/strict';
import game, { STATIONS } from '../public/games/playground.js';
import { push, faceUp, wrapDeg } from '../public/games/playground/lab.js';

const me = [{ id: 'a', name: 'Ana', color: '#f00' }];
const raw = (o = {}) => ({ o: [0, 0, 0], a: [0, 0, 0], g: [0, 0, 9.8], r: [0, 0, 0], h: null, hs: '', mic: null, cam: null, t: [], vib: true, ...o });
const input = (o = {}) => ({ x: 0.5, y: 0.5, roll: 0, tx: 0, ty: 0, energy: 0, spin: 0, held: {}, hits: {}, live: true, raw: raw(), ...o });
const step = (s, inp = {}, n = 1, buzzed = []) => { for (let i = 0; i < n; i++) game.update(s, 1 / 60, { players: [{ ...me[0], input: input(typeof inp === 'function' ? inp(i) : inp) }], buzz: (id, ms) => buzzed.push(ms), mode: 'huddle' }); return buzzed; };
const go = (id) => { const s = game.setup(me); while (STATIONS[s.i].id !== id) step(s, { hits: { next: 1 } }); return s; };
const num = (s, name) => s.nums.find((n) => n[0] === name)?.[1];
// One sharp push: a few frames rising to `peak`, then nothing.
const shove = (peak, axis = 0) => (i) => ({ raw: raw({ a: [0, 1, 2].map((k) => (k === axis ? [0, peak * 0.6, peak, peak * 0.4, 0, 0][Math.min(i, 5)] : 0)) }) });

test('there are twenty-two stations, each with a name, instructions and a toy', () => {
  assert.equal(STATIONS.length, 22);
  assert.equal(new Set(STATIONS.map((s) => s.id)).size, 22);
  for (const st of STATIONS) { assert.ok(st.name && st.how && st.group, st.id); assert.equal(typeof st.draw, 'function'); assert.equal(typeof st.init, 'function'); }
});

test('every station runs with readings, without readings and with wild readings, and reports numbers', () => {
  const s = game.setup(me);
  for (let k = 0; k < STATIONS.length; k++) {
    assert.equal(STATIONS[s.i], STATIONS[k]);
    step(s, (i) => ({ x: Math.sin(i / 9) * 0.6 + 0.5, y: 0.4, tx: Math.sin(i / 20), ty: Math.cos(i / 17), energy: i % 90 < 30 ? 22 : 0, spin: i % 50 < 25 ? 500 : 0, hits: i % 40 === 3 ? Object.fromEntries((STATIONS[k].buttons || []).map((b) => [b.id, 1])) : i % 70 === 5 ? { more: 1 } : {},
      raw: raw({ o: [(i * 3) % 360, 60 * Math.sin(i / 30), 50 * Math.sin(i / 23)], a: [i % 45 < 3 ? 30 : 0.5, i % 61 < 3 ? -25 : 0, 1], g: [9.8 * Math.sin(i / 40), -9.8 * Math.cos(i / 40), i % 80 < 4 ? 30 : 3], r: [300, 20, 0], h: (i * 2) % 360, mic: Math.abs(Math.sin(i / 15)), cam: [255 * Math.abs(Math.sin(i / 50)), 80, 40], t: i % 100 < 60 ? [[0.5 + 0.3 * Math.sin(i / 8), 0.5 + 0.3 * Math.cos(i / 11)], ...(i % 100 < 30 ? [[0.2, 0.8]] : [])] : [] }) }), 420);
    assert.ok(s.nums.length >= 3, `${STATIONS[k].id} shows numbers`);
    for (const [name, value] of s.nums) { assert.equal(typeof name, 'string'); assert.equal(typeof value, 'string', `${STATIONS[k].id}: ${name}`); assert.ok(!/NaN|undefined/.test(value), `${STATIONS[k].id}: ${name} = ${value}`); }
    assert.ok(s.hist.every((v) => v >= 0 && v <= 1));
    step(s, { raw: null }, 30);                                 // a phone with no sensors
    step(s, { raw: { o: null, a: null, g: null } }, 10);
    assert.doesNotThrow(() => JSON.parse(JSON.stringify(s)), `${STATIONS[k].id} is plain data`);
    const v = game.phone(s, me[0]);
    assert.equal(v.raw, true); assert.ok(v.buttons.some((b) => b.id === 'next'));
    step(s, { hits: { next: 1 } });
  }
  assert.equal(s.i, 0, 'and round again to the first');
});

test('the phone view: − and + tune a station, a second player only watches', () => {
  const s = go('flick');
  assert.match(game.phone(s, me[0]).buttons.map((b) => b.id).join(), /less,more,prev,next/);
  step(s, { hits: { more: 1 } }); step(s, { hits: { more: 1 } });
  assert.equal(s.tunes.flick, 18);
  assert.match(game.phone(s, { id: 'zz', color: '#000' }).text, /One person/);
  assert.deepEqual(game.phone(go('mic'), me[0]).ask, ['mic']);
  assert.ok(game.phone(go('touch'), me[0]).surface);
});

test('push: one hard shove is reported once, with its strength; gentle movement is not', () => {
  const st = {}; const seen = [];
  for (const m of [0, 2, 9, 20, 26, 18, 6, 1, 0, 0]) { const p = push(st, [m, 0, 0], 12, 1 / 60); if (p) seen.push(p); }
  assert.deepEqual(seen, [26]);
  const quiet = {}; let any = 0;
  for (let i = 0; i < 100; i++) any += push(quiet, [5 * Math.sin(i), 3, 1], 12, 1 / 60);
  assert.equal(any, 0);
});

test('face up and face down come from the angles', () => {
  assert.ok(faceUp([0, 0, 0]) > 0.9);
  assert.ok(faceUp([0, 180, 0]) < -0.9);
  assert.ok(Math.abs(faceUp([0, 90, 0])) < 0.1);
  assert.equal(wrapDeg(350 - 10), -20);
});

test('flick: a shove over the line counts as a punch and reports how hard', () => {
  const s = go('flick');
  step(s, shove(22), 12);
  assert.equal(num(s, 'Punches'), '1'); assert.equal(num(s, 'Last punch'), '22.0 m/s²');
  step(s, shove(8), 12);
  assert.equal(num(s, 'Punches'), '1', 'too soft to count');
});

test('swing: the direction of the shove is read, and Flip turns it round', () => {
  const s = go('swing');
  s.st.want = 'right';
  step(s, shove(20, 0), 12);
  assert.equal(num(s, 'Read as'), 'right'); assert.equal(num(s, 'Right'), '1');
  step(s, {}, 40); s.st.want = 'up';
  step(s, shove(20, 1), 12);
  assert.equal(num(s, 'Read as'), 'up');
  step(s, {}, 40); step(s, { hits: { flipx: 1 } });
  step(s, shove(20, 0), 12);
  assert.equal(num(s, 'Read as'), 'left');
});

test('fishing: a flick casts, a bite must be struck in time, winding reels it in, straining snaps the line', () => {
  const s = go('fishing');
  step(s, shove(30), 12);
  assert.ok(['casting', 'waiting…'].includes(num(s, 'Now')));
  step(s, {}, 60);
  assert.equal(num(s, 'Now'), 'waiting…'); assert.ok(parseFloat(num(s, 'Line out')) > 10);
  s.st.wait = 0.01; const buzzed = step(s, {}, 2);
  assert.equal(num(s, 'Now'), 'BITE!'); assert.ok(buzzed.length, 'the phone buzzes on a bite');
  assert.equal(game.phone(s, me[0]).title, 'JERK!');
  step(s, shove(20), 12);
  assert.ok(s.st.fish, 'hooked');
  s.st.run = 99;                                             // a calm fish: wind steadily
  let n = 0; while (s.st.ph === 'reel' && n++ < 3000) { s.st.run = 99; step(s, { spin: 400 }); }
  assert.equal(num(s, 'Caught'), '1');
  // Again, but this time wind hard while it runs.
  step(s, {}, 30); step(s, shove(30), 12); step(s, {}, 60); s.st.wait = 0.01; step(s, {}, 2); step(s, shove(20), 12);
  n = 0; while (s.st.ph === 'reel' && n++ < 3000) { s.st.run = -0.5; step(s, { spin: 900 }); }
  assert.match(s.st.last, /snapped/);
});

test('stillness: cards go up while the phone is still and come down at a wobble', () => {
  const s = go('still');
  step(s, {}, 300);
  assert.ok(parseInt(num(s, 'Cards up')) >= 6);
  step(s, { raw: raw({ a: [9, 0, 0] }) }, 10);
  step(s, {}, 120);
  assert.equal(num(s, 'Cards up'), '0');
});

test('jump: a spike well over resting gravity is a jump', () => {
  const s = go('jump');
  step(s, {}, 20);
  assert.equal(num(s, 'Jumps felt'), '0');
  step(s, { raw: raw({ g: [0, 0, 28] }) }, 2); step(s, {}, 5);
  assert.equal(num(s, 'Jumps felt'), '1');
});

test('twist: turning the phone turns the dial, and stopping on the number sets it', () => {
  const s = go('twist');
  s.st.code = [25, 50, 75];
  let alpha = 0; step(s, { raw: raw({ o: [alpha, 0, 0] }) });
  for (const target of [25, 50, 75]) {
    while (Math.abs(s.st.dial - target) > 0.6) { alpha -= 1; step(s, { raw: raw({ o: [((alpha % 360) + 360) % 360, 0, 0] }) }); }
    step(s, { raw: raw({ o: [((alpha % 360) + 360) % 360, 0, 0] }) }, 50);
  }
  assert.equal(num(s, 'Safes cracked'), '1');
});

test('face down hides the burglar; compass, microphone and camera readings drive their toys', () => {
  let s = go('flip');
  step(s, { raw: raw({ o: [0, 180, 0] }) }, 5);
  assert.equal(num(s, 'Facing'), 'down'); assert.equal(s.st.hidden, true);
  s = go('compass'); step(s, { raw: raw({ h: 90 }) }, 3);
  assert.equal(num(s, 'Heading'), '90°'); assert.equal(num(s, 'Facing'), 'E'); assert.equal(num(s, 'From'), 'compass');
  s = go('mic'); step(s, { raw: raw({ mic: 0.9 }) }, 400);
  assert.ok(parseInt(num(s, 'Cakes')) >= 1);
  s = go('camera'); step(s, { raw: raw({ cam: [230, 30, 30] }) }, 60);
  assert.equal(num(s, 'Looks'), 'red');
  step(s, { raw: raw({ cam: [3, 3, 3] }) }, 90);
  assert.equal(num(s, 'Looks'), 'dark');
});

test('second screen: only the phone is told where the gem is', () => {
  const s = go('secret');
  step(s);
  const v = game.phone(s, me[0]), where = ['left', 'middle', 'right'][s.st.gem];
  assert.ok(v.title.includes(where));
  assert.ok(!s.nums.some((n) => n[1].includes(where)), 'the numbers on the big screen do not give it away');
  step(s, { hits: { [['left', 'mid', 'right'][s.st.gem]]: 1 } });
  assert.equal(num(s, 'Right'), '1');
});
