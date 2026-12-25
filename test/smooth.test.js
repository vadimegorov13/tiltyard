import test from 'node:test';
import assert from 'node:assert/strict';
import { blend, Timeline, leadTime } from '../public/js/smooth.js';

test('blend: positions slide, counts do not', () => {
  assert.equal(blend(1.5, 2.5, 0.5), 2);
  assert.equal(blend(3, 4, 0.5), 4);                    // a score never shows as 3.5
  assert.deepEqual(blend({ x: 0.5, score: 1, name: 'a' }, { x: 1.5, score: 2, name: 'b' }, 0.5), { x: 1, score: 2, name: 'b' });
});

test('blend: things are matched by id, not by place in the list', () => {
  const a = { comets: [{ id: 1, x: 0.5 }, { id: 2, x: 10.5 }] };
  const b = { comets: [{ id: 2, x: 20.5 }, { id: 3, x: 99.5 }] };   // 1 was cut, 3 is new
  assert.deepEqual(blend(a, b, 0.5).comets, [{ id: 2, x: 15.5 }, { id: 3, x: 99.5 }]);
});

test('blend: lists without ids come from the newer state untouched', () => {
  const b = { sparks: [{ x: 5.5 }], trail: [[1, 2]] };
  const out = blend({ sparks: [{ x: 1.5 }], trail: [[9, 9]] }, b, 0.5);
  assert.equal(out.sparks, b.sparks);
  assert.equal(out.trail, b.trail);
});

test('timeline: uneven arrivals play back evenly', () => {
  const tl = new Timeline();
  // The host sends x = its time, every 16 ms. It arrives 30 ms later, give or take 12 ms.
  const sends = [];
  for (let i = 0; i < 200; i++) sends.push({ t: i * 16, arrive: i * 16 + 30 + (i % 3) * 12 - 12 });
  const drawn = [];
  let next = 0;
  for (let now = 0; now < 3200; now += 16.7) {
    while (next < sends.length && sends[next].arrive <= now) { tl.push(sends[next].t + 5000, { x: sends[next].t + 0.5 }, sends[next].arrive); next++; }
    const v = tl.at(now);
    if (v && now > 1500 && now < 3000) drawn.push(v.x);
  }
  const steps = drawn.slice(1).map((x, i) => x - drawn[i]);
  assert.ok(Math.min(...steps) > 12 && Math.max(...steps) < 22, `steps between ${Math.min(...steps).toFixed(1)} and ${Math.max(...steps).toFixed(1)} per frame`);
  assert.ok(tl.delay < 80, `draws ${tl.delay.toFixed(0)} ms in the past`);
});

test('timeline: old and repeated states are ignored; with nothing newer it holds the last', () => {
  const tl = new Timeline();
  tl.push(100, { x: 1.5 }, 0); tl.push(100, { x: 7.5 }, 1); tl.push(50, { x: 9.5 }, 2);
  assert.equal(tl.buf.length, 1);
  assert.deepEqual(tl.at(10000), { x: 1.5 });
});

test('lead: grows with age and delay, and is capped', () => {
  assert.equal(leadTime(0, 0), 0.017);
  assert.ok(leadTime(16, 10) > leadTime(0, 10));
  assert.equal(leadTime(5000, 5000), 0.107);
});
