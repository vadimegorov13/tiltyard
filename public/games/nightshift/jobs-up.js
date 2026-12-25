// Night Shift: the jobs you do looking up at the big screen. The phone is only the tool.
// Each job draws into a box 520 wide and 320 high.
import { clamp, lerp, read, push, rr, circle, line, label, TAU } from '../playground/lab.js';
import { offBeat } from './score.js';

export const BW = 520, BH = 320;
// The same "random" numbers on every screen: from the job's seed and a counter.
export const pseudo = (seed, k) => { const n = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453; return n - Math.floor(n); };
// True on the frame the music crosses a whole beat.
const crossed = (ck) => Math.floor(ck.beat) !== Math.floor(ck.beat - (ck.dt * ck.bpm) / 60) && ck.beat >= 0;

export const rivets = {
  id: 'rivets', name: 'Rivets', verb: 'FLICK', look: 'up', icon: '🔨', hold: 'any',
  how: 'Flick as each rivet reaches the hammer.', tip: 'The rivets land on beats two and four: flick with the snare.',
  init: () => ({ done: -1, swing: 0, word: '', wt: 0, n: 0 }),
  step(js, crew, ck, api) {
    const r = read(crew[0]), hit = push(js, r.a, 12, ck.dt, 0.2) || api.hit(0, 'hit');
    js.swing = Math.max(0, js.swing - ck.dt); js.wt = Math.max(0, js.wt - ck.dt);
    if (!hit || ck.beat < 0) return 0;
    js.swing = 0.18;
    const o = offBeat(ck.beat, ck.bpm, 2, 1, ck.late[0]), off = Math.abs(o.ms);
    if (o.index === js.done || o.index < 0 || off > 420) { api.sfx('swing'); return 0; }       // nothing under the hammer
    js.done = o.index; js.wt = 0.5;
    if (off < 110) { js.word = 'Perfect'; js.n++; api.good(0); api.sfx('hit'); return 2.2; }
    if (off < 230) { js.word = o.ms < 0 ? 'Early' : 'Late'; js.n++; api.sfx('hit'); return 1.2; }
    js.word = 'Miss'; api.miss(0); api.sfx('clink'); return 0.2;
  },
  draw(c, js, t, ck) {
    rr(c, 0, 0, BW, BH, 0, '#2c3340');
    rr(c, 0, 236, BW, 30, 0, '#1b1f29'); for (let x = -40 + ((ck.beat * 70) % 40); x < BW; x += 40) rr(c, x, 240, 22, 22, 4, '#3a4252');
    const ax = 380;
    for (let k = Math.max(0, Math.floor((ck.beat - 3) / 2)); k < (ck.beat + 7) / 2; k++) {
      const x = ax - (k * 2 + 1 - ck.beat) * 70, set = k <= js.done;
      if (x < -20 || x > BW + 20) continue;
      rr(c, x - 9, set ? 222 : 196, 18, set ? 14 : 40, 4, set ? '#ffd75e' : '#c0c6d0'); circle(c, x, set ? 220 : 194, 15, set ? '#ffd75e' : '#e9edf5');
    }
    rr(c, ax - 46, 228, 92, 18, 4, '#6b7280');
    const a = js.swing > 0 ? lerp(0.1, -1.1, js.swing / 0.18) : -1.1;
    c.save(); c.translate(ax + 110, 70); c.rotate(a);
    rr(c, -130, -9, 140, 18, 6, '#a9743a'); rr(c, -160, -44, 54, 96, 10, '#8b93a1');
    c.restore(); circle(c, ax + 110, 70, 16, '#3a4252');
    if (js.swing > 0.1) for (let i = 0; i < 6; i++) { const b = (i / 6) * Math.PI - Math.PI; line(c, ax + Math.cos(b) * 26, 190 + Math.sin(b) * 26, ax + Math.cos(b) * 54, 190 + Math.sin(b) * 54, '#ffd75e', 5); }
    if (js.wt > 0) label(c, js.word, 130, 90, 44, js.word === 'Perfect' ? '#3ddc97' : js.word === 'Miss' ? '#ff5d5d' : '#ffd75e');
    label(c, `${js.n} set`, 130, 140, 24, '#c0c6d0');
  },
  phone: () => ({ buttons: [{ id: 'hit', label: 'HIT', big: true }], raw: true }),
};

export const pump = {
  id: 'pump', name: 'Boiler', verb: 'SHAKE', look: 'up', icon: '♨️', hold: 'shake',
  how: 'Shake while the lamp is green. Stop dead on red.', tip: 'The lamp turns red on the fourth beat of every bar: freeze on four.',
  init: () => ({ p: 0, clean: true, worked: false, red: false, puff: 0 }),
  step(js, crew, ck, api) {
    if (ck.beat < 0) return 0;
    const e = crew[0].energy, taps = api.hit(0, 'pump'), b = ck.beat % 4, red = b >= 3;
    let pts = 0;
    if (red && !js.red) { js.clean = true; api.sfx('whistle'); }
    if (!red && js.red) { if (js.clean && js.worked) api.good(0); js.worked = false; }
    js.red = red;
    if (!red) { const w = clamp(e / 20, 0, 1) + taps * 0.5; if (w > 0.2) js.worked = true; pts = clamp(e / 20, 0, 1) * 1.7 * ck.dt + taps * 0.25; js.p = clamp(js.p + w * ck.dt * 1.2, 0, 1); js.puff = w; }
    else {
      js.puff = 0; js.p = Math.max(0, js.p - ck.dt * 0.6);
      if ((e > 6 || taps) && b > 3.2 && js.clean) { js.clean = false; api.miss(0); api.buzz(0, 120); api.sfx('wrong'); pts = -1.5; }
    }
    return pts;
  },
  draw(c, js, t, ck) {
    const red = ck.beat >= 0 && ck.beat % 4 >= 3;
    rr(c, 0, 0, BW, BH, 0, '#33292c');
    rr(c, 150, 70, 220, 220, 40, '#8a4f3a'); rr(c, 150, 150, 220, 30, 0, '#6b3a2a'); for (let i = 0; i < 6; i++) circle(c, 168 + i * 37, 165, 5, '#c98f4f');
    rr(c, 240, 30, 40, 50, 6, '#6b7280');
    if (js.puff > 0.2) for (let i = 0; i < 5; i++) circle(c, 260 + Math.sin(t * 9 + i * 2) * 18, 20 - ((t * 90 + i * 30) % 60) * 0.6, 12 + i * 2, 'rgba(255,255,255,.35)');
    circle(c, 260, 232, 46, '#f1ead0', '#3a2a1c', 6);
    const a = Math.PI * (1.1 + js.p * 0.8); line(c, 260, 232, 260 + Math.cos(a) * 34, 232 + Math.sin(a) * 34, '#e0263c', 5); circle(c, 260, 232, 6, '#3a2a1c');
    circle(c, 440, 110, 44, red ? '#ff3d3d' : '#3ddc97', '#1b1418', 8);
    label(c, red ? 'STOP' : 'SHAKE', 440, 190, 30, red ? '#ff8a8a' : '#9ff0c8');
    const b = clamp(ck.beat % 4, 0, 4); for (let i = 0; i < 4; i++) circle(c, 50 + i * 26, 60, 9, i === 3 ? (Math.floor(b) === 3 ? '#ff3d3d' : '#7a3a3a') : Math.floor(b) === i ? '#3ddc97' : '#3a5a48');
  },
  phone: () => ({ buttons: [{ id: 'pump', label: 'PUMP', big: true }] }),
};

export const catcher = {
  id: 'catch', name: 'Parts Bin', verb: 'AIM', look: 'up', icon: '📦', hold: 'point',
  how: 'Aim the bin under each part as it drops.', tip: 'A part lands every second beat: get the bin there early and wait.',
  init: () => ({ seed: Math.random() * 99, x: 0.5, done: -1, n: 0, pop: 0, ok: true }),
  // Where part k lands: to one side or the other, never the middle, so the bin has to be moved.
  px: (js, k) => { const v = pseudo(js.seed, k); return v < 0.5 ? 0.1 + v * 0.56 : 0.34 + v * 0.56; },
  step(js, crew, ck, api) {
    js.x = clamp(crew[0].x, 0.06, 0.94); js.pop = Math.max(0, js.pop - ck.dt);
    if (ck.beat < 0) return 0;
    const k = Math.floor((ck.beat - 1) / 2);                 // the part that has just landed
    if (k <= js.done || k < 0) return 0;
    js.done = k; js.pop = 0.3;
    js.ok = Math.abs(js.x - catcher.px(js, k)) < 0.11;
    if (js.ok) { js.n++; api.good(0); api.sfx('pop'); return 2.1; }
    api.miss(0); api.sfx('clink'); return 0;
  },
  draw(c, js, t, ck) {
    rr(c, 0, 0, BW, BH, 0, '#26323a');
    rr(c, 0, 0, BW, 26, 0, '#3a4a55'); for (let i = 0; i < 7; i++) rr(c, 20 + i * 74, 26, 40, 16, 4, '#51656f');
    for (let k = Math.max(0, js.done + 1); k < js.done + 3; k++) {
      const land = k * 2 + 1, left = land - ck.beat; if (left > 2.4 || left < 0) continue;
      const px = catcher.px(js, k) * BW, y = 40 + (1 - left / 2.4) ** 1.6 * 206;
      c.save(); c.translate(px, y); c.rotate(left * 3); rr(c, -16, -16, 32, 32, 6, ['#ffc145', '#4da3ff', '#ff8fc7'][k % 3]); circle(c, 0, 0, 7, 'rgba(0,0,0,.25)'); c.restore();
      line(c, px, 262, px, 290, 'rgba(255,255,255,.18)', 3);
    }
    const bx = js.x * BW;
    rr(c, bx - 54, 252, 108, 52, 8, js.pop > 0 ? (js.ok ? '#3ddc97' : '#ff5d5d') : '#c98f4f'); rr(c, bx - 60, 246, 120, 12, 4, '#8a5a2c');
    label(c, `${js.n}`, bx, 280, 26, '#14122b');
  },
  phone: () => ({}),
};

export const crank = {
  id: 'crank', name: 'Flywheel', verb: 'WIND', look: 'up', icon: '⚙️', hold: 'any',
  how: 'Wind the phone in circles. Keep the needle in the green.', tip: 'Steady circles beat fast ones: find the speed and hold it.',
  init: () => ({ v: 0, imp: 0, ang: 0, in: false }),
  step(js, crew, ck, api) {
    js.imp = Math.max(0, js.imp * Math.exp(-2.2 * ck.dt) + api.hit(0, 'wind') * 130);       // tapping winds it too
    js.v = lerp(js.v, Math.min(700, crew[0].spin + js.imp), Math.min(1, ck.dt * 5));
    js.ang += js.v * ck.dt * 0.02;
    js.in = js.v > 240 && js.v < 460;
    if (ck.beat < 0) return 0;
    if (crossed(ck)) { if (js.in) api.good(0); else if (ck.beat > 2) api.miss(0); }
    return js.in ? 1.55 * ck.dt : js.v > 80 ? 0.25 * ck.dt : 0;
  },
  draw(c, js, t) {
    rr(c, 0, 0, BW, BH, 0, '#2a2f3d');
    c.save(); c.translate(190, 170); c.rotate(js.ang);
    circle(c, 0, 0, 120, '#51586a', '#1b1f29', 10); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; line(c, 0, 0, Math.cos(a) * 110, Math.sin(a) * 110, '#2a2f3d', 14); }
    circle(c, 0, 0, 30, '#8b93a1'); circle(c, 84, 0, 16, '#ffd75e');
    c.restore();
    const gx = 420, gy = 190, a0 = Math.PI * 0.85, sweep = Math.PI * 1.3, f = (v) => a0 + clamp(v / 700, 0, 1) * sweep;
    c.beginPath(); c.arc(gx, gy, 70, a0, a0 + sweep); c.strokeStyle = '#1b1f29'; c.lineWidth = 20; c.stroke();
    c.beginPath(); c.arc(gx, gy, 70, f(240), f(460)); c.strokeStyle = '#3ddc97'; c.lineWidth = 20; c.stroke();
    const a = f(js.v); line(c, gx, gy, gx + Math.cos(a) * 62, gy + Math.sin(a) * 62, '#fff', 6); circle(c, gx, gy, 9, '#fff');
    label(c, js.in ? 'HOLD IT' : js.v < 240 ? 'FASTER' : 'EASY!', gx, 70, 28, js.in ? '#3ddc97' : '#ffd75e');
  },
  phone: () => ({ buttons: [{ id: 'wind', label: 'WIND', big: true }] }),
};

export const forklift = {
  id: 'forklift', name: 'Forklift', verb: 'TILT', look: 'up', icon: '🚜', hold: 'flat',
  how: 'Hold the phone flat and tilt to keep the crate on the forks.', tip: 'Small tilts, early: lean against the truck before the crate slides.',
  init: () => ({ x: 0, v: 0, drop: 0, wob: 0, live: false }),
  step(js, crew, ck, api) {
    if (js.drop > 0) { js.drop -= ck.dt; if (js.drop <= 0) { js.x = 0; js.v = 0; js.live = false; } return 0; }
    if (Math.abs(crew[0].tx) > 0.12) js.live = true;        // a crate nobody is steering earns nothing, even while it happens to be in the middle
    if (ck.beat < 0) return 0;
    js.wob = Math.sin((ck.beat * Math.PI) / 4) * 1.3 + Math.sin(ck.beat * 1.9) * 0.5;
    js.v += (js.wob * 1.9 + crew[0].tx * 4.4) * ck.dt; js.v *= Math.exp(-1.4 * ck.dt); js.x += js.v * ck.dt;
    const mid = Math.abs(js.x) < 0.32;
    if (Math.abs(js.x) > 1) { js.drop = 1.5; api.miss(0); api.buzz(0, 150); api.sfx('slam'); return 0; }
    if (crossed(ck) && mid && js.live) api.good(0);
    return mid && js.live ? 1.5 * ck.dt : 0;
  },
  draw(c, js, t) {
    rr(c, 0, 0, BW, BH, 0, '#3a3526');
    for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#ffd75e' : '#1b1f29'; c.fillRect(i * 65, 286, 65, 34); }
    c.save(); c.translate(BW / 2, 250); c.rotate(js.wob * 0.05);
    rr(c, -200, -16, 400, 16, 4, '#6b7280'); rr(c, -66, -18, 132, 6, 3, 'rgba(61,220,151,.6)');
    rr(c, 150, -150, 26, 150, 4, '#51586a'); rr(c, 176, -100, 90, 100, 12, '#ffb03a'); circle(c, 200, 10, 22, '#1b1f29'); circle(c, 250, 10, 22, '#1b1f29');
    const fall = js.drop > 0 ? Math.min(0.9, 1.5 - js.drop) * 260 : 0, x = clamp(js.x, -1.25, 1.25) * 150;
    c.save(); c.translate(x, -16 - 48 + fall); c.rotate(js.drop > 0 ? Math.min(0.9, 1.5 - js.drop) * 3 * Math.sign(js.x) : 0);
    rr(c, -48, -48, 96, 96, 6, '#c98f4f'); line(c, -48, -48, 48, 48, '#8a5a2c', 5); line(c, 48, -48, -48, 48, '#8a5a2c', 5); c.strokeStyle = '#8a5a2c'; c.lineWidth = 5; c.strokeRect(-48, -48, 96, 96);
    c.restore(); c.restore();
    if (js.drop > 0) label(c, 'Dropped!', BW / 2, 60, 40, '#ff5d5d');
  },
  phone: () => ({}),
};
