// Night Shift: the jobs you do looking down. What you need is on your phone and nowhere else;
// the big screen only shows that the machine is being worked.
import { clamp, read, wrapDeg, rr, circle, line, label } from '../playground/lab.js';
import { offBeat } from './score.js';
import { BW, BH, pseudo } from './jobs-up.js';

const crossed = (ck) => Math.floor(ck.beat) !== Math.floor(ck.beat - (ck.dt * ck.bpm) / 60) && ck.beat >= 0;

export const punch = {
  id: 'punch', name: 'Punch Card', verb: 'TAP', look: 'down', icon: '🎫', hold: 'any',
  how: 'Your phone shows four arrows a bar. Tap each side on its beat.', tip: 'Read the whole bar first, then tap it: one arrow per beat.',
  init: () => ({ seed: Math.random() * 99, done: -1, holes: [], word: '', wt: 0 }),
  side: (js, i) => (pseudo(js.seed, i) < 0.5 ? 'L' : 'R'),
  step(js, crew, ck, api) {
    js.wt = Math.max(0, js.wt - ck.dt);
    if (ck.beat < -0.4) return 0;
    let pts = 0;
    for (const side of ['L', 'R']) {
      if (!api.hit(0, side)) continue;
      const o = offBeat(ck.beat, ck.bpm, 1, 0, ck.late[0]), off = Math.abs(o.ms);
      if (o.index === js.done || o.index < 0) continue;
      js.done = o.index; js.wt = 0.4;
      const right = punch.side(js, o.index) === side;
      const q = !right ? 0 : off < 130 ? 2 : off < 280 ? 1 : 0;
      js.holes.push(q); if (js.holes.length > 16) js.holes.shift();
      if (q === 2) { api.good(0); api.sfx('tick'); pts += 1.2; js.word = 'Perfect'; }
      else if (q === 1) { api.sfx('tick'); pts += 0.7; js.word = o.ms < 0 ? 'Early' : 'Late'; }
      else { api.miss(0); api.sfx('wrong'); js.word = right ? 'Off beat' : 'Wrong side'; }
    }
    return pts;
  },
  draw(c, js, t) {
    rr(c, 0, 0, BW, BH, 0, '#2f2a3d');
    rr(c, 60, 90, 400, 150, 14, '#51486a'); rr(c, 80, 120, 360, 90, 6, '#f1ead0');
    js.holes.forEach((q, i) => circle(c, 100 + i * 22, 165, 8, ['#ff5d5d', '#ffc145', '#3ddc97'][q]));
    rr(c, 220, 40, 80, 60, 8, '#6b7280'); rr(c, 250, 96 + (js.wt > 0.3 ? 14 : 0), 20, 30, 4, '#c0c6d0');
    label(c, js.wt > 0 ? js.word : 'eyes on the phone', BW / 2, 275, 26, js.word === 'Perfect' ? '#3ddc97' : '#c9c2e0');
  },
  phone(js, role, ck) {
    const bar = Math.max(0, Math.floor(ck.beat / 4)), at = ck.beat < 0 ? -1 : Math.floor(ck.beat) % 4;
    const row = [0, 1, 2, 3].map((i) => { const a = punch.side(js, bar * 4 + i) === 'L' ? '◀' : '▶'; return i === at ? `[${a}]` : a; }).join(' ');
    return { title: row, buttons: [{ id: 'L', label: '◀', tall: true }, { id: 'R', label: '▶', tall: true }] };
  },
};

export const dial = {
  id: 'dial', name: 'Pressure Dial', verb: 'TWIST', look: 'down', icon: '🎚️', hold: 'flat',
  how: 'Your phone shows a number. Lay it flat and twist it there. Hold.', tip: 'Half a turn of the phone crosses the whole dial: small twists.',
  init: () => ({ seed: Math.random() * 99, last: null, turn: 90, on: false, val: 50 }),
  want: (js, ck) => 10 + Math.floor(pseudo(js.seed, Math.max(0, Math.floor(ck.beat / 8))) * 16) * 5,
  step(js, crew, ck, api) {
    const r = read(crew[0]);
    if (r.has) { if (js.last != null) js.turn -= wrapDeg(r.o[0] - js.last); js.last = r.o[0]; }
    js.turn = clamp(js.turn + (api.hit(0, 'more') - api.hit(0, 'less')) * 9, 0, 178);        // buttons, for a phone that cannot feel a twist
    js.val = js.turn / 1.8;
    js.on = Math.abs(js.val - dial.want(js, ck)) <= 4;
    if (ck.beat < 0) return 0;
    if (crossed(ck)) { if (js.on) api.good(0); else if (ck.beat % 8 > 3) api.miss(0); }
    return js.on ? 1.6 * ck.dt : 0;
  },
  draw(c, js, t) {
    rr(c, 0, 0, BW, BH, 0, '#28343a');
    circle(c, BW / 2, 150, 110, '#f1ead0', '#14202a', 10);
    for (let i = 0; i <= 10; i++) { const a = Math.PI * (1 + i / 10); line(c, BW / 2 + Math.cos(a) * 84, 150 + Math.sin(a) * 84, BW / 2 + Math.cos(a) * 100, 150 + Math.sin(a) * 100, '#14202a', 4); }
    const a = Math.PI * (1 + js.val / 100); line(c, BW / 2, 150, BW / 2 + Math.cos(a) * 80, 150 + Math.sin(a) * 80, '#e0263c', 7); circle(c, BW / 2, 150, 12, '#14202a');
    circle(c, 440, 60, 28, js.on ? '#3ddc97' : '#3a5a48', '#14202a', 6);
    label(c, js.on ? 'ON THE MARK' : 'the number is on the phone', BW / 2, 292, 22, js.on ? '#3ddc97' : '#8fa6b0');
  },
  phone(js, role, ck) {
    const want = dial.want(js, ck);
    return { title: `${Math.round(js.val / 2) * 2} → ${want}`, bg: js.on ? '#1f8f5a' : null, raw: true, buttons: [{ id: 'less', label: '−', small: true }, { id: 'more', label: '+', small: true }] };
  },
};

export const sorter = {
  id: 'sorter', name: 'Sorting Line', verb: 'SWIPE', look: 'down', icon: '🧲', hold: 'any',
  how: 'A part shows on your phone each beat. Swipe red left, blue right.', tip: 'One part a beat: swipe as it appears, not after.',
  init: () => ({ seed: Math.random() * 99, done: -1, from: null, at: null, l: 0, r: 0, bad: 0 }),
  red: (js, i) => pseudo(js.seed, i) < 0.5,
  step(js, crew, ck, api) {
    const t = read(crew[0]).t;
    js.bad = Math.max(0, js.bad - ck.dt);
    let dir = api.hit(0, 'L') ? 'L' : api.hit(0, 'R') ? 'R' : null;
    if (t.length) { if (!js.from) js.from = [t[0][0], t[0][1]]; js.at = [t[0][0], t[0][1]]; }
    else if (js.from) { const dx = js.at[0] - js.from[0]; if (Math.abs(dx) > 0.14) dir = dx < 0 ? 'L' : 'R'; js.from = null; }
    const cur = Math.floor(ck.beat);
    if (!dir || cur < 0 || cur === js.done) return 0;
    js.done = cur;
    if ((dir === 'L') === sorter.red(js, cur)) { if (dir === 'L') js.l++; else js.r++; api.good(0); api.sfx('pop'); return 1.05; }
    js.bad = 0.4; api.miss(0); api.buzz(0, 80); api.sfx('wrong'); return 0;
  },
  draw(c, js, t) {
    rr(c, 0, 0, BW, BH, 0, '#33303a');
    rr(c, 200, 30, 120, 90, 10, '#6b7280'); rr(c, 240, 110, 40, 40, 4, '#51586a');
    for (const [x, col, n] of [[40, '#e0463c', js.l], [330, '#4da3ff', js.r]]) {
      rr(c, x, 170, 150, 120, 10, '#1b1f29'); rr(c, x, 170, 150, 16, 6, col);
      for (let i = 0; i < Math.min(n, 18); i++) circle(c, x + 22 + (i % 6) * 21, 272 - Math.floor(i / 6) * 22, 9, col);
      label(c, `${n}`, x + 75, 150, 26, col);
    }
    if (js.bad > 0) label(c, 'Wrong bin!', BW / 2, 215, 30, '#ff5d5d');
  },
  phone(js, role, ck) {
    const cur = Math.floor(ck.beat), waiting = cur < 0 || cur === js.done, red = sorter.red(js, Math.max(0, cur));
    return { title: waiting ? '✓' : red ? '◀ 🔴' : '🔵 ▶', bg: waiting ? '#2a2f3d' : red ? '#c0392b' : '#2f6fc4', raw: true, surface: 'Swipe red left, blue right', buttons: [{ id: 'L', label: '◀', small: true }, { id: 'R', label: '▶', small: true }] };
  },
};
