// Night Shift: jobs for two. One of you knows, the other does. The only way through is to talk.
import { read, push, rr, circle, line, label, lerp } from '../playground/lab.js';
import { offBeat } from './score.js';
import { BW, BH, pseudo } from './jobs-up.js';

const LAMPS = [['r', '🟥', '#e0463c'], ['g', '🟩', '#3ddc97'], ['b', '🟦', '#4da3ff']];

export const levers = {
  id: 'levers', name: 'Lever Bank', verb: 'CALL · PULL', look: 'pair', icon: '🕹️', hold: 'any',
  how: 'One phone shows the order. The other has the levers. Shout it out.', tip: 'Caller: say the whole row at once. Puller: do not guess.',
  roles: ['Caller', 'Puller'],
  init: () => ({ seed: Math.random() * 99, n: 0, at: 0, jam: 0, pull: -1, pt: 0 }),
  want: (js, i) => Math.floor(pseudo(js.seed, js.n * 4 + i) * 3),
  step(js, crew, ck, api) {
    js.jam = Math.max(0, js.jam - ck.dt); js.pt = Math.max(0, js.pt - ck.dt);
    if (ck.beat < 0) return 0;
    let pts = 0;
    LAMPS.forEach(([id], k) => {
      if (!api.hit(1, id) || js.jam > 0) return;
      js.pull = k; js.pt = 0.25;
      if (k === levers.want(js, js.at)) { js.at++; api.good(1); api.good(0); api.sfx('clink'); pts += 2; if (js.at >= 4) { js.at = 0; js.n++; api.sfx('right'); pts += 1; } }
      else { js.jam = 0.6; api.miss(1); api.buzz(1, 120); api.sfx('wrong'); }
    });
    return pts;
  },
  draw(c, js, t) {
    rr(c, 0, 0, BW, BH, 0, '#2d2a26');
    rr(c, 60, 60, 400, 210, 16, '#51483a');
    LAMPS.forEach(([, , col], k) => {
      const x = 150 + k * 110, down = js.pull === k && js.pt > 0;
      rr(c, x - 12, 110, 24, 130, 8, '#1b1814'); line(c, x, 230, x + (down ? 26 : -4), down ? 200 : 120, '#c0c6d0', 12); circle(c, x + (down ? 26 : -4), down ? 196 : 116, 20, col);
    });
    for (let i = 0; i < 4; i++) circle(c, 200 + i * 40, 88, 11, i < js.at ? '#ffd75e' : '#3a342a');
    label(c, js.jam > 0 ? 'JAMMED' : `${js.n} rows done`, BW / 2, 295, 24, js.jam > 0 ? '#ff5d5d' : '#c9bfa8');
  },
  phone(js, role, ck, mate) {
    if (role === 0) return { title: [0, 1, 2, 3].map((i) => (i < js.at ? '✓' : LAMPS[levers.want(js, i)][1])).join(' '), text: `LOOK DOWN · call this order out to ${mate}` };
    return { title: js.jam > 0 ? 'JAMMED' : 'LEVERS', text: `Listen to ${mate}! Pull what they call.`, buttons: LAMPS.map(([id, label2]) => ({ id, label: label2, tall: true })) };
  },
};

export const conductor = {
  id: 'conductor', name: 'Steam Drum', verb: 'CALL · DRUM', look: 'pair', icon: '🥁', hold: 'any',
  how: 'One phone shows which beats to hit. The other drums them, blind.', tip: 'Conductor: count out loud, "one, THREE, four". Drummer: flick on the loud ones.',
  roles: ['Conductor', 'Drummer'],
  init: () => ({ seed: Math.random() * 99, done: -1, hit: 0, word: '', wt: 0, n: 0 }),
  // Which of the four beats to hit, for each pair of bars: always two or three of them.
  marks(js, block) { const m = [0, 1, 2, 3].map((i) => pseudo(js.seed, block * 4 + i) < 0.6); const n = m.filter(Boolean).length; if (n < 2) { m[0] = true; m[2] = true; } if (n > 3) m[1] = false; return m; },
  step(js, crew, ck, api) {
    js.hit = Math.max(0, js.hit - ck.dt); js.wt = Math.max(0, js.wt - ck.dt);
    const r = read(crew[1]), p = push(js, r.a, 12, ck.dt, 0.18) || api.hit(1, 'hit');
    if (!p || ck.beat < 0) return 0;
    js.hit = 0.15; api.sfx('drum');
    const o = offBeat(ck.beat, ck.bpm, 1, 0, ck.late[1]), off = Math.abs(o.ms);
    if (o.index === js.done || o.index < 0) return 0;
    js.done = o.index; js.wt = 0.5;
    if (!conductor.marks(js, Math.floor(o.index / 8))[o.index % 4]) { js.word = 'Not that beat'; api.miss(1); return 0; }
    if (off < 150) { js.word = 'Perfect'; js.n++; api.good(1); api.good(0); return 2.3; }
    if (off < 300) { js.word = o.ms < 0 ? 'Early' : 'Late'; js.n++; return 1.2; }
    js.word = 'Off beat'; api.miss(1); return 0.3;
  },
  draw(c, js, t) {
    rr(c, 0, 0, BW, BH, 0, '#3a2433');
    const cx = BW / 2, sq = js.hit > 0 ? 8 : 0;
    c.fillStyle = '#b0483a'; c.beginPath(); c.moveTo(cx - 110, 150 + sq); c.lineTo(cx - 90, 290); c.lineTo(cx + 90, 290); c.lineTo(cx + 110, 150 + sq); c.fill();
    c.fillStyle = '#fff3d0'; c.beginPath(); c.ellipse(cx, 150 + sq, 110, 44, 0, 0, Math.PI * 2); c.fill(); c.strokeStyle = '#ffd75e'; c.lineWidth = 8; c.stroke();
    for (const sgn of [-1, 1]) { c.save(); c.translate(cx + sgn * 190, 60); c.rotate(sgn * (js.hit > 0 ? -1.0 : -0.5)); rr(c, -6, 0, 12, 150, 6, '#e9c9a6'); circle(c, 0, 150, 13, '#fff'); c.restore(); }
    if (js.wt > 0) label(c, js.word, cx, 60, 36, js.word === 'Perfect' ? '#3ddc97' : js.word.includes('Not') ? '#ff5d5d' : '#ffd75e');
    label(c, `${js.n} beats`, 70, 290, 22, '#e0c9d6');
  },
  phone(js, role, ck, mate) {
    const m = conductor.marks(js, Math.max(0, Math.floor(ck.beat / 8))), at = ck.beat < 0 ? -1 : Math.floor(ck.beat) % 4;
    if (role === 0) return { title: m.map((on, i) => (i === at ? `[${on ? '●' : '○'}]` : on ? '●' : '○')).join(' '), text: `LOOK DOWN · count for ${mate}: say the filled beats LOUD` };
    return { title: 'DRUM', text: `Listen to ${mate}! Flick on the beats they shout.`, buttons: [{ id: 'hit', label: 'HIT', big: true }], raw: true };
  },
};
