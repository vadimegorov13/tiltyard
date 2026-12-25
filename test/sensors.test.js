import test from 'node:test';
import assert from 'node:assert/strict';
import { pointing, Pointer, Tilt, Shake, OneEuro, wrap } from '../public/js/sensors.js';

const DEG = Math.PI / 180;
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} is not near ${b}`);

test('pointing: yaw follows alpha and pitch follows beta', () => {
  const p = pointing(30, 10, 0);
  near(p.yaw, 30 * DEG); near(p.pitch, 10 * DEG);
  near(wrap(pointing(350, 0, 0).yaw - pointing(10, 0, 0).yaw), -20 * DEG);
});

test('pointer: the centred direction is the middle of the screen', () => {
  const ptr = new Pointer();
  ptr.centre(pointing(200, 5, 0));
  const r = ptr.raw(pointing(200, 5, 0));
  near(r.x, 0.5); near(r.y, 0.5);
});

test('pointer: turning right moves right, tipping up moves up, across the 0/360 seam too', () => {
  const ptr = new Pointer();
  ptr.centre(pointing(5, 0, 0));
  const right = ptr.raw(pointing(355, 0, 0));   // alpha falls as the phone turns right
  assert.ok(right.x > 0.5);
  near(right.x, 0.5 + 10 / 40);
  assert.ok(ptr.raw(pointing(5, 6, 0)).y < 0.5);
});

test('pointer: after two-corner tuning, aiming at a corner mark lands on it', () => {
  const ptr = new Pointer();
  const tl = pointing(20, 12, 0), br = pointing(340, -8, 0);
  assert.equal(ptr.corners(tl, br), true);
  let r = ptr.raw(tl); near(r.x, 0.1); near(r.y, 0.1);
  r = ptr.raw(br); near(r.x, 0.9); near(r.y, 0.9);
  r = ptr.raw(pointing(0, 2, 0)); near(r.x, 0.5); near(r.y, 0.5);
});

test('pointer: tuning refuses corners given the wrong way round', () => {
  const ptr = new Pointer();
  assert.equal(ptr.corners(pointing(340, -8, 0), pointing(20, 12, 0)), false);
  assert.equal(ptr.spanX, 40 * DEG);
});

test('tilt: level is zero, and it stops at full', () => {
  const t = new Tilt();
  assert.deepEqual(t.map(0, 0), { x: 0, y: 0 });
  assert.equal(t.map(0, 90).x, 1);
  t.centre(10, -5);
  assert.deepEqual(t.map(10, -5), { x: 0, y: 0 });
  assert.ok(t.map(24, -5).y > 0.4);
});

test('shake: still is zero, shaking rises at once and dies away', () => {
  const s = new Shake();
  assert.equal(s.feed({ x: 0, y: 0, z: 0 }, null, 0.016), 0);
  assert.equal(s.feed({ x: 12, y: 0, z: 0 }, null, 0.016), 12);
  let v = 12;
  for (let i = 0; i < 60; i++) v = s.feed({ x: 0, y: 0, z: 0 }, null, 0.016);
  assert.ok(v < 0.5);
});

test('shake: works from readings that include gravity', () => {
  const s = new Shake();
  for (let i = 0; i < 120; i++) s.feed(null, { x: 0, y: 0, z: 9.8 }, 0.016);
  assert.ok(s.level < 0.2);
  assert.ok(s.feed(null, { x: 10, y: 0, z: 9.8 }, 0.016) > 8);
});

test('one euro: smooths jitter when still, keeps up when moving', () => {
  const f = new OneEuro();
  let out = 0;
  for (let i = 0; i < 200; i++) out = f.filter(0.5 + (i % 2 ? 0.004 : -0.004), 1 / 60);
  assert.ok(Math.abs(out - 0.5) < 0.003, 'jitter is damped');
  const g = new OneEuro();
  let x = 0;
  for (let i = 0; i < 60; i++) { x = i / 60 * 2; out = g.filter(x, 1 / 60); }
  assert.ok(x - out < 0.05, `lag ${x - out} is small at speed`);
});
