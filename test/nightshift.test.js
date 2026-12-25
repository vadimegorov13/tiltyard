import test from 'node:test';
import assert from 'node:assert/strict';
import { deal, pairsFor } from '../public/games/nightshift/deal.js';
import { target, par, settle, grade, nextTier, offBeat, SHIFTS, FINALE } from '../public/games/nightshift/score.js';

const CATALOG = [{ id: 'u1', look: 'up' }, { id: 'u2', look: 'up' }, { id: 'u3', look: 'up' }, { id: 'd1', look: 'down' }, { id: 'd2', look: 'down' }, { id: 'd3', look: 'down' }, { id: 'p1', look: 'pair' }, { id: 'p2', look: 'pair' }];
const seeded = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

test('deal: nobody gets the same job twice running, and the looks even out over a run', () => {
  for (const n of [1, 2, 3, 5, 8, 10]) for (let seed = 1; seed <= 5; seed++) {
    const ids = Array.from({ length: n }, (_, i) => `p${i}`), hist = {}, rand = seeded(seed * 97 + n), last = {};
    for (let shift = 0; shift < 11; shift++) {
      const d = deal(ids, shift, hist, CATALOG, rand);
      assert.equal(Object.keys(d).length, n, 'everyone has a job');
      for (const id of ids) { assert.notEqual(d[id].job, last[id], `${id} repeats ${d[id].job} at shift ${shift} (n=${n})`); last[id] = d[id].job; }
    }
    for (const id of ids) {
      const h = hist[id];
      assert.ok(Math.abs(h.up - h.down) <= 2, `${id}: up ${h.up}, down ${h.down} (n=${n})`);
      if (n >= 4) assert.ok(h.pair >= 1, `${id} never paired (n=${n})`);
    }
    if (n >= 2) { const pairs = ids.map((id) => hist[id].pair); assert.ok(Math.max(...pairs) - Math.min(...pairs) <= 3, `pair turns ${pairs} (n=${n})`); }
  }
});

test('deal: pairs come in twos with both halves filled, scale with the crew, and wait for shift three', () => {
  assert.deepEqual([1, 2, 3, 4, 7, 8, 10].map((n) => pairsFor(n, 3)), [0, 1, 1, 1, 1, 2, 2]);
  assert.equal(pairsFor(8, 0), 0); assert.equal(pairsFor(8, 1), 0);
  const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'], d = deal(ids, 3, {}, CATALOG, seeded(5));
  const paired = ids.filter((id) => d[id].job.startsWith('p'));
  assert.equal(paired.length, 4);
  for (const job of new Set(paired.map((id) => d[id].job))) assert.deepEqual(paired.filter((id) => d[id].job === job).map((id) => d[id].role).sort(), [0, 1]);
  assert.equal(new Set(paired.map((id) => d[id].job)).size, 2, 'two different pair jobs, not the same one twice');
});

test('deal: someone who joins late is dealt in, and a retry opens with the jobs the crew did best', () => {
  const hist = {}; deal(['a', 'b'], 0, hist, CATALOG, seeded(1));
  const d = deal(['a', 'b', 'late'], 1, hist, CATALOG, seeded(2));
  assert.ok(d.late && d.late.role === 0);
  const again = deal(['a', 'b', 'c'], 0, {}, CATALOG, seeded(3), ['u2', 'd3']);
  const jobs = Object.values(again).map((o) => o.job);
  assert.ok(jobs.includes('u2') || jobs.includes('d3'));
});

test('score: targets grow with the crew and the night; par is every target met', () => {
  assert.ok(target(4, 0) < target(4, 4)); assert.equal(target(8, 4), target(4, 4) * 2);
  assert.ok(target(4, 4, 0.9) < target(4, 4));
  let sum = 0; for (let i = 0; i < SHIFTS.length + FINALE; i++) sum += target(5, i);
  assert.equal(par(5), sum);
});

test('score: a good shift banks its surplus and the bank pays for a bad one', () => {
  let r = settle(50, 40, 0); assert.deepEqual(r, { hit: true, saved: false, bank: 10 });
  r = settle(34, 40, r.bank); assert.deepEqual(r, { hit: true, saved: true, bank: 4 });
  r = settle(30, 40, r.bank); assert.deepEqual(r, { hit: false, saved: false, bank: 0 });
});

test('score: the grade says how many stars and, in plain words, how close the next one was', () => {
  const p = par(4);
  assert.equal(grade(p * 0.5, 4).stars, 0); assert.equal(grade(p, 4).stars, 1); assert.equal(grade(p * 1.2, 4).stars, 2); assert.equal(grade(p * 1.4, 4).stars, 3);
  const near = grade(p - 5, 4);
  assert.equal(near.stars, 0); assert.equal(near.gap, 5); assert.match(near.line, /Only 5 short of a first star/);
  assert.match(grade(p - target(4, 4), 4).line, /about one more good shift/);
  assert.match(grade(p * 0.3, 4).line, /good shifts\. You know the jobs now/);
  assert.match(grade(p * 2, 4).line, /perfect/);
  assert.ok(!/fail|lost|bad/i.test(grade(0, 4).line), 'never a discouraging word');
});

test('score: the quiet difficulty eases after two runs with no star and tightens after three stars', () => {
  assert.equal(nextTier(1, [0]), 1); assert.equal(nextTier(1, [1, 0]), 1);
  assert.equal(nextTier(1, [0, 0]), 0.9); assert.equal(nextTier(1, [2, 3]), 1.1);
  assert.equal(nextTier(0.6, [0, 0]), 0.6); assert.equal(nextTier(1.5, [3]), 1.5);
});

test('score: timing is judged against the right beat, allowing for how late the action arrived', () => {
  assert.equal(Math.round(offBeat(4.1, 120).ms), 50);                        // a tenth of a beat late at 120 is 50 ms
  assert.equal(Math.round(offBeat(3.9, 120).ms), -50);
  assert.equal(offBeat(3.02, 120, 2, 1).index, 1);                            // beats 2 and 4 are 1, 3, 5… counted from zero
  assert.equal(Math.round(offBeat(3.4, 120, 2, 1).ms), 200);
  assert.equal(Math.round(offBeat(4.2, 120, 1, 0, 0.1).ms), 0);               // arrived 100 ms late: it was on the beat
});

// ---------------------------------------------------------------- the game itself
import game, { JOBS, BRIEF } from '../public/games/nightshift.js';
import { punch, dial, sorter } from '../public/games/nightshift/jobs-down.js';
import { levers, conductor } from '../public/games/nightshift/jobs-pair.js';

const crew = (n) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, color: '#abc' }));
const idle = () => ({ x: 0.5, y: 0.5, roll: 0, tx: 0, ty: 0, energy: 0, spin: 0, held: {}, hits: {}, live: true, raw: null, lat: 0 });
const DT = 1 / 60;

// Someone who knows every job and does it on the beat. `sloppy` is the chance of doing nothing.
function skilled(s, id, sloppy = 0) {
  const inp = idle(), a = s.assign[id], m = a && s.jobs[a.at];
  if (s.phase === 'brief') { if (s.sb >= 8 && Math.floor(s.sb) !== Math.floor(s.sb - (DT * s.bpm) / 60)) inp.hits.tap = 1; return inp; }
  if (!m || Math.random() < sloppy) return inp;
  const wb = s.sb - (s.shift >= 7 ? 2 : 4), prev = wb - (DT * s.bpm) / 60, on = (every, off) => wb >= 0 && Math.floor((wb - off) / every) !== Math.floor((prev - off) / every), js = m.js;
  if (m.job === 'rivets') { if (on(2, 1)) inp.hits.hit = 1; }
  else if (m.job === 'pump') inp.energy = wb % 4 < 2.9 ? 20 : 0;
  else if (m.job === 'catch') inp.x = JOBS.catch.px(js, Math.max(0, Math.floor((wb + 1) / 2)));
  else if (m.job === 'crank') inp.spin = 350;
  else if (m.job === 'forklift') inp.tx = Math.max(-1, Math.min(1, -js.wob * 0.43 - js.x * 1.5 - js.v * 0.8));
  else if (m.job === 'punch') { if (on(1, 0)) inp.hits[punch.side(js, Math.floor(wb))] = 1; }
  else if (m.job === 'dial') { const want = dial.want(js, { beat: wb }); if (Math.abs(js.val - want) > 2) inp.hits[js.val < want ? 'more' : 'less'] = 1; }
  else if (m.job === 'sorter') { if (wb >= 0 && Math.floor(wb) !== js.done && wb % 1 > 0.2) inp.hits[sorter.red(js, Math.floor(wb)) ? 'L' : 'R'] = 1; }
  else if (m.job === 'levers') { if (a.role === 1 && on(1, 0.5)) inp.hits[['r', 'g', 'b'][levers.want(js, js.at)]] = 1; }
  else if (m.job === 'conductor') { if (a.role === 1 && on(1, 0) && conductor.marks(js, Math.floor(Math.floor(wb) / 8))[Math.floor(wb) % 4]) inp.hits.hit = 1; }
  return inp;
}

function playRun(n, driver, seen = () => {}) {
  const people = crew(n), s = game.setup(people);
  s.tier = 1; s.prefer = [];
  let frames = 0;
  while (!s.over && frames < 60 * 400) {
    game.update(s, DT, { players: people.map((p) => ({ ...p, input: driver(s, p.id) })), buzz() {}, mode: 'huddle' });
    if (frames % 20 === 0) { for (const p of people) game.phone(s, p); seen(s); }
    frames++;
  }
  return { s, seconds: frames / 60, people };
}

test('night shift: a run always finishes, in about three minutes, with a result for the whole crew', () => {
  for (const n of [1, 4]) {
    const { s, seconds } = playRun(n, () => idle());
    assert.ok(s.over, 'it ends even if nobody does anything');
    assert.ok(seconds > 140 && seconds < 185, `${seconds.toFixed(0)} s`);
    assert.equal(s.summary.team, true); assert.equal(s.summary.stars, 0); assert.equal(s.summary.shifts, 11);
    assert.ok(!/fail|lost|bad/i.test(s.summary.line));
    assert.equal(Object.keys(s.summary.personal).length, n);
    assert.doesNotThrow(() => JSON.parse(JSON.stringify(s)));
  }
});

test('night shift: a crew that knows the jobs earns three stars; a decent one lands in between', () => {
  const sharp = playRun(4, (s, id) => skilled(s, id)).s.summary;
  assert.equal(sharp.stars, 3, `a sharp crew of 4 made ${sharp.total} against par ${sharp.par}`);
  assert.ok(sharp.hits >= 10);
  const scores = [];
  for (let i = 0; i < 4; i++) scores.push(playRun(4, (s, id) => skilled(s, id, 0.45)).s.summary);
  assert.ok(scores.some((m) => m.stars >= 1 && m.stars <= 2), `half-attentive crews got ${scores.map((m) => `${m.stars}★ ${m.total}/${m.par}`)}`);
  const solo = playRun(1, (s, id) => skilled(s, id)).s.summary;
  assert.ok(solo.stars >= 2, `alone: ${solo.total} against ${solo.par}`);
  const big = playRun(8, (s, id) => skilled(s, id)).s.summary;
  assert.ok(big.stars >= 2, `eight: ${big.total} against ${big.par}`);
});

test('night shift: jobs change every shift, everyone always has one, and pairs really are two people', () => {
  const lastJob = {}, shiftsSeen = new Set(); let pairs = 0;
  playRun(5, (s, id) => skilled(s, id), (s) => {
    if (s.phase !== 'shift' || shiftsSeen.has(s.shift)) return;
    shiftsSeen.add(s.shift);
    for (const id of Object.keys(s.names)) { const a = s.assign[id]; assert.ok(a, `${id} has a job in shift ${s.shift}`); const job = s.jobs[a.at].job; if (s.twist !== 'swap') assert.notEqual(job, lastJob[id]); lastJob[id] = job; }
    for (const m of s.jobs) if (JOBS[m.job].look === 'pair') { pairs++; assert.equal(m.crew.filter(Boolean).length, 2); assert.notEqual(m.crew[0], m.crew[1]); }
    if (s.shift < 2) assert.ok(s.jobs.every((m) => JOBS[m.job].look !== 'pair'), 'the first two shifts are solo');
  });
  assert.equal(shiftsSeen.size, 11); assert.ok(pairs >= 5);
});

test('night shift: every job pays for doing it well and nothing for standing there', () => {
  for (const job of Object.values(JOBS)) {
    const run = (good) => {
      const people = crew(2), s = game.setup(people);
      s.tier = 1; s.phase = 'shift'; s.shift = 3; s.len = 32; s.sb = 0; s.goal = 999; s.bpm = 120; s.twist = '';
      s.jobs = [{ id: 1, job: job.id, crew: job.look === 'pair' ? ['p0', 'p1'] : ['p0'], js: job.init(), pts: 0 }];
      s.assign = { p0: { at: 0, role: 0 }, ...(job.look === 'pair' ? { p1: { at: 0, role: 1 } } : {}) };
      for (let i = 0; i < 60 * 15.5; i++) game.update(s, DT, { players: people.map((p) => ({ ...p, input: good ? skilled(s, p.id) : idle() })), buzz() {}, mode: 'huddle' });
      const view = game.phone(s, people[0]);
      assert.equal(typeof view.title, 'string'); assert.ok(view.text.length > 5, `${job.id} tells the phone what to do`);
      return s.jobs[0].pts;
    };
    const well = run(true), nothing = run(false), per = job.look === 'pair' ? 2 : 1;
    assert.ok(well > 14 * per, `${job.id} pays ${well.toFixed(1)} for good work`);
    assert.ok(well < 40 * per, `${job.id} does not pay silly money (${well.toFixed(1)})`);
    assert.ok(nothing <= well * 0.2, `${job.id} pays ${nothing.toFixed(1)} for nothing (and ${well.toFixed(1)} for good work)`);
    for (const k of ['name', 'verb', 'icon', 'how', 'tip']) assert.equal(typeof job[k], 'string', `${job.id}.${k}`);
  }
});

test('night shift: paired jobs put the knowledge on one phone and the doing on the other', () => {
  const s = game.setup(crew(2)); s.phase = 'shift'; s.shift = 3; s.len = 32; s.sb = 6; s.names = { p0: 'Ana', p1: 'Ben' };
  s.jobs = [{ id: 1, job: 'levers', crew: ['p0', 'p1'], js: levers.init(), pts: 0 }]; s.assign = { p0: { at: 0, role: 0 }, p1: { at: 0, role: 1 } };
  const caller = game.phone(s, { id: 'p0', color: '#abc' }), puller = game.phone(s, { id: 'p1', color: '#abc' });
  assert.match(caller.title, /[🟥🟩🟦]/u); assert.ok(!caller.buttons, 'the caller has nothing to pull');
  assert.equal(puller.buttons.length, 3); assert.ok(!/[🟥🟩🟦]/u.test(puller.title), 'the puller is not shown the order');
  assert.match(caller.text, /Ben/); assert.match(puller.text, /Ana/);
});

test('night shift: a strong shift banks points that carry a weak one', () => {
  const s = game.setup(crew(2)); s.phase = 'shift'; s.shift = 0; s.len = 32; s.sb = 31.99; s.jobs = []; s.assign = {};
  s.goal = 20; s.meter = 31; s.bank = 0;
  game.update(s, DT, { players: crew(2).map((p) => ({ ...p, input: idle() })), buzz() {}, mode: 'huddle' });
  assert.equal(s.shift, 1); assert.equal(s.bank, 11); assert.equal(s.hits, 1); assert.equal(s.verdict.hit, true);
  s.sb = 31.99; s.meter = s.goal - 6;
  game.update(s, DT, { players: crew(2).map((p) => ({ ...p, input: idle() })), buzz() {}, mode: 'huddle' });
  assert.equal(s.verdict.saved, true); assert.equal(s.bank, 5); assert.equal(s.hits, 2);
});

test('night shift: tapping along in the briefing teaches the game how late the room is', () => {
  const people = crew(3), s = game.setup(people);
  // Everyone taps 80 ms behind the beat.
  let pending = [];
  while (s.phase === 'brief') {
    const before = Math.floor(s.sb);
    game.update(s, DT, { players: people.map((p) => ({ ...p, input: { ...idle(), hits: pending.length && pending[0] <= 0 ? { tap: 1 } : {} } })), buzz() {}, mode: 'huddle' });
    if (pending.length && pending[0] <= 0) pending.shift();
    pending = pending.map((f) => f - 1);
    if (Math.floor(s.sb) !== before && s.sb >= 8 && s.sb < BRIEF - 1) pending.push(5);      // five frames is about 80 ms
  }
  assert.ok(s.taps.length >= 8);
  assert.ok(s.off > 0.05 && s.off < 0.12, `learned ${Math.round(s.off * 1000)} ms`);
});
