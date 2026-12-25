// Playground stations that read how the phone is moved: good at noticing a movement
// and how hard it was, no good at measuring how far.
import { W, H } from '../../js/kit.js';
import { TAU, clamp, lerp, rnd, mag, f1, f0, read, push, sky, rr, circle, line, label, hills, cloud, meter } from './lab.js';

const DEG = Math.PI / 180;

export const shake = {
  id: 'shake', name: 'Shake', group: 'Moving', hold: 'any',
  how: 'Shake the bottle as hard as you can, then stop to let it go.',
  init: () => ({ p: 0, still: 0, fly: 0, vy: 0, h: 0, best: 0, peak: 0 }),
  step(st, inp, dt, api) {
    const e = inp.energy;
    st.peak = Math.max(st.peak * (1 - dt * 0.3), e);
    if (st.fly > 0) { st.h += st.vy * dt; st.vy -= 900 * dt; st.best = Math.max(st.best, st.h); if (st.h <= 0) { st.fly = 0; st.h = 0; st.p = 0; } }
    else {
      st.p = clamp(st.p + (e / 22) * dt * 0.45 - dt * 0.02, 0, 1);
      st.still = e < 2.5 ? st.still + dt : 0;
      if (st.p > 0.08 && st.still > 0.5) { st.fly = 1; st.vy = 500 + st.p * 1500; st.h = 1; api.buzz(120); }
    }
    return { nums: [['Shake', `${f1(e)} m/s²`], ['Peak', `${f1(st.peak)} m/s²`], ['Pressure', `${f0(st.p * 100)}%`], ['Cork height', `${f0(st.h / 10)} m`], ['Best', `${f0(st.best / 10)} m`]], graph: clamp(e / 30, 0, 1) };
  },
  draw(c, st, t) {
    sky(c, '#ffd9a0', '#ff9d7a'); hills(c, 780, '#e07a5a', 26);
    const cx = W / 2, by = 780, wob = st.fly ? 0 : Math.sin(t * 60) * st.p * 10;
    c.save(); c.translate(cx + wob, by);
    c.fillStyle = '#2f8f5a'; c.beginPath(); c.moveTo(-70, 0); c.lineTo(-70, -250); c.quadraticCurveTo(-70, -320, -26, -360); c.lineTo(-26, -420); c.lineTo(26, -420); c.lineTo(26, -360); c.quadraticCurveTo(70, -320, 70, -250); c.lineTo(70, 0); c.fill();
    rr(c, -70, -210, 140, 110, 6, '#fff3d0'); label(c, 'FIZZ', 0, -155, 44, '#e0463c');
    c.fillStyle = 'rgba(255,255,255,.25)'; c.fillRect(-56, -330, 14, 300);
    for (let i = 0; i < 14 * st.p + 2; i++) circle(c, -50 + ((i * 37) % 100), -20 - ((t * 120 + i * 53) % 230), 5 + (i % 3) * 2, 'rgba(255,255,255,.6)');
    c.restore();
    const corkY = by - 440 - st.h * 0.28;
    if (st.fly) { for (let i = 0; i < 24; i++) circle(c, cx + Math.sin(i * 9 + t * 8) * (20 + i * 2), by - 430 - i * Math.min(16, (st.h * 0.28) / 24), 9 - i * 0.25, 'rgba(255,255,255,.8)'); }
    rr(c, cx - 24 + wob, corkY, 48, 44, 8, '#c98f4f');
    meter(c, cx - 200, 840, 400, 22, st.p, '#ff5d5d');
    label(c, `${f0(st.best / 10)} m`, cx + 330, 300, 60, '#7a2a10'); label(c, 'best', cx + 330, 350, 26, '#7a2a10');
  },
};

export const flick = {
  id: 'flick', name: 'Flick', group: 'Moving', hold: 'any',
  how: 'Punch the bag: one sharp push of the phone, straight forward.',
  tune: { name: 'Counts from', min: 6, max: 30, step: 2, def: 14, unit: ' m/s²' },
  init: () => ({ swing: 0, v: 0, last: 0, best: 0, n: 0, glove: 0 }),
  step(st, inp, dt, api) {
    const r = read(inp), p = push(st, r.a, api.tune, dt);
    if (p) { st.last = p; st.best = Math.max(st.best, p); st.n++; st.v += p * 0.09; st.glove = 0.22; api.buzz(30); }
    st.glove = Math.max(0, st.glove - dt);
    st.v += -st.swing * 26 * dt; st.v *= Math.exp(-1.1 * dt); st.swing += st.v * dt;
    return { nums: [['Push now', `${f1(mag(r.a))} m/s²`], ['Last punch', `${f1(st.last)} m/s²`], ['Hardest', `${f1(st.best)} m/s²`], ['Punches', `${st.n}`]], graph: clamp(mag(r.a) / 40, 0, 1), mark: api.tune / 40 };
  },
  draw(c, st, t) {
    sky(c, '#3a2740', '#1d1424');
    c.fillStyle = '#2a1c30'; c.fillRect(0, 760, W, 140); for (let i = 0; i < 3; i++) line(c, 0, 420 + i * 70, W, 420 + i * 70, i === 1 ? '#fff' : '#e0463c', 8);
    for (const x of [140, W - 140]) rr(c, x - 16, 380, 32, 400, 8, '#c0c6d0');
    const cx = 960, top = 200;
    c.save(); c.translate(cx, top); c.rotate(clamp(st.swing, -1.1, 1.1));
    line(c, 0, 0, 0, 140, '#c0c6d0', 8);
    rr(c, -80, 140, 160, 400, 70, '#b0483a'); rr(c, -80, 220, 160, 50, 0, '#8f352a'); rr(c, -80, 400, 160, 50, 0, '#8f352a');
    c.fillStyle = 'rgba(255,255,255,.18)'; c.fillRect(-58, 170, 22, 330);
    c.restore();
    rr(c, cx - 110, 170, 220, 30, 10, '#6b7280');
    // The glove shoots out with each punch.
    const reach = st.glove > 0 ? Math.sin((st.glove / 0.22) * Math.PI) : 0, gx = 520 + reach * 300, gy = 560;
    line(c, 330, 620, gx - 40, gy + 20, '#f0d2b0', 44);
    rr(c, gx - 70, gy - 60, 150, 120, 50, '#e0463c'); rr(c, gx - 96, gy - 30, 50, 70, 18, '#fff3d0'); circle(c, gx - 20, gy - 66, 30, '#e0463c');
    if (st.glove > 0.1) for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; line(c, gx + 120 + Math.cos(a) * 30, gy + Math.sin(a) * 30, gx + 120 + Math.cos(a) * 70, gy + Math.sin(a) * 70, '#ffd75e', 8); }
    label(c, `${f0(st.last)}`, 1320, 420, 150, '#ffd75e'); label(c, 'm/s² last punch', 1320, 510, 26, '#fff');
  },
};

const DIRS = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };

export const swing = {
  id: 'swing', name: 'Swing direction', group: 'Moving', hold: 'any',
  how: 'Hold the phone upright, screen facing you. Slash the way the arrow points.',
  tune: { name: 'Counts from', min: 6, max: 30, step: 2, def: 12, unit: ' m/s²' },
  init: () => ({ want: 'right', got: '', ok: 0, miss: 0, cut: 0, flipX: 1, flipY: 1, vec: [0, 0, 0] }),
  step(st, inp, dt, api) {
    const r = read(inp), p = push(st, r.a, api.tune, dt, 0.5);
    if (api.hit('flipx')) st.flipX *= -1;
    if (api.hit('flipy')) st.flipY *= -1;
    st.cut = Math.max(0, st.cut - dt);
    if (p) {
      // Which way was it? The stronger of side-to-side (the phone's x) and up-and-down (its y) at the hardest moment.
      const [x, y] = st.pVec; st.vec = st.pVec;
      st.got = Math.abs(x) > Math.abs(y) ? (x * st.flipX > 0 ? 'right' : 'left') : (y * st.flipY > 0 ? 'up' : 'down');
      if (st.got === st.want) { st.ok++; st.cut = 0.5; st.cutDir = st.got; api.buzz(40); st.want = Object.keys(DIRS)[Math.floor(Math.random() * 4)]; }
      else { st.miss++; api.buzz([20, 40, 20]); }
    }
    return { nums: [['Push x', f1(r.a[0])], ['Push y', f1(r.a[1])], ['Push z', f1(r.a[2])], ['Read as', st.got || '–'], ['Right', `${st.ok}`], ['Wrong', `${st.miss}`]], graph: clamp(mag(r.a) / 40, 0, 1), mark: api.tune / 40 };
  },
  draw(c, st, t) {
    sky(c, '#cfe9d9', '#8fc9a8');
    for (let i = 0; i < 9; i++) { const x = 60 + i * 190; rr(c, x, 180, 34, 720, 10, '#5a9a5f'); for (let k = 0; k < 5; k++) rr(c, x - 3, 260 + k * 130, 40, 8, 3, '#3f7a47'); }
    const cx = W / 2, cy = 540, d = DIRS[st.want], cutting = st.cut > 0, k = cutting ? 1 - st.cut / 0.5 : 0;
    // The stalk to cut, and its top half sliding away once it is.
    rr(c, cx - 50, cy + 10 + k * 20, 100, 360, 16, '#7fbf6a');
    c.save(); c.translate(cx + k * 180 * (DIRS[st.cutDir || 'right'][0] || 0.4), cy - 180 - k * 60 + k * k * 300); c.rotate(k * 1.4);
    rr(c, -50, -180, 100, 360, 16, '#8fd07a'); for (let i = 0; i < 2; i++) rr(c, -54, -60 + i * 120, 108, 10, 4, '#5a9a5f');
    c.restore();
    if (!cutting) {
      c.save(); c.translate(cx, cy - 100); c.rotate(Math.atan2(d[1], d[0]));
      c.fillStyle = '#e0463c'; c.beginPath(); c.moveTo(-120, -26); c.lineTo(40, -26); c.lineTo(40, -70); c.lineTo(140, 0); c.lineTo(40, 70); c.lineTo(40, 26); c.lineTo(-120, 26); c.fill();
      c.restore();
    } else line(c, cx - 220, cy + 10, cx + 220, cy - 10, '#fff', 10);
    // What the phone felt, drawn as an arrow.
    const v = st.vec, s = 6;
    rr(c, 90, 620, 260, 220, 20, 'rgba(0,0,0,.35)'); label(c, 'the push', 220, 650, 22, '#fff');
    line(c, 220, 750, 220 + clamp(v[0] * st.flipX * s, -110, 110), 750 - clamp(v[1] * st.flipY * s, -80, 80), '#ffd75e', 10); circle(c, 220, 750, 8, '#fff');
    label(c, st.got ? `read as: ${st.got}` : 'slash!', cx, 250, 40, '#14532d');
  },
  buttons: [{ id: 'flipx', label: 'Flip ↔', small: true }, { id: 'flipy', label: 'Flip ↕', small: true }],
};

export const chop = {
  id: 'chop', name: 'Chop', group: 'Moving', hold: 'any',
  how: 'Bring the phone down like a hammer. Ring the bell.',
  tune: { name: 'Bell rings at', min: 15, max: 60, step: 5, def: 35, unit: ' m/s²' },
  init: () => ({ h: 0, v: 0, last: 0, best: 0, rings: 0, ring: 0, hammer: 0 }),
  step(st, inp, dt, api) {
    const r = read(inp), p = push(st, r.a, 8, dt, 0.5);
    if (p) { st.last = p; st.best = Math.max(st.best, p); st.v = clamp(p / api.tune, 0, 1.15) * 2.6; st.hammer = 0.3; api.buzz(40); }
    st.hammer = Math.max(0, st.hammer - dt); st.ring = Math.max(0, st.ring - dt);
    st.h += st.v * dt; st.v -= 3.4 * dt;
    if (st.h >= 1) { st.h = 1; if (st.v > 0) { st.rings++; st.ring = 0.8; api.buzz([80, 40, 80]); } st.v = Math.min(0, st.v); }
    if (st.h <= 0) { st.h = 0; st.v = 0; }
    return { nums: [['Push now', `${f1(mag(r.a))} m/s²`], ['Last blow', `${f1(st.last)} m/s²`], ['Hardest', `${f1(st.best)} m/s²`], ['Bell rung', `${st.rings}`]], graph: clamp(mag(r.a) / 60, 0, 1), mark: api.tune / 60 };
  },
  draw(c, st, t) {
    sky(c, '#2a2c5c', '#5a3f7a');
    for (let i = 0; i < 26; i++) circle(c, 80 + i * 60, 200 + Math.sin(i) * 14, 9, ['#ffd75e', '#ff5d5d', '#3ddc97', '#4da3ff'][i % 4]);
    c.fillStyle = '#3a2a55'; c.fillRect(0, 800, W, 100);
    const cx = W / 2, top = 250, bottom = 770;
    rr(c, cx - 60, top - 20, 120, bottom - top + 50, 16, '#e0463c'); rr(c, cx - 26, top, 52, bottom - top, 10, '#fff3d0');
    for (let i = 0; i <= 10; i++) { line(c, cx - 26, bottom - (i / 10) * (bottom - top), cx - 6, bottom - (i / 10) * (bottom - top), '#b0483a', 3); }
    const by = top - 54 + Math.sin(t * 60) * (st.ring > 0 ? 6 : 0);
    circle(c, cx, by, 46, st.ring > 0 ? '#fff3a0' : '#ffd75e', '#a8842a', 6); circle(c, cx, by + 40, 10, '#a8842a');
    if (st.ring > 0) for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(cx, by, 70 + i * 26 + (0.8 - st.ring) * 60, -0.9, 0.9); c.strokeStyle = `rgba(255,243,160,${st.ring})`; c.lineWidth = 6; c.stroke(); c.beginPath(); c.arc(cx, by, 70 + i * 26 + (0.8 - st.ring) * 60, Math.PI - 0.9, Math.PI + 0.9); c.stroke(); }
    rr(c, cx - 22, bottom - st.h * (bottom - top) - 22, 44, 30, 8, '#14122b');
    rr(c, cx - 150, bottom + 14, 300, 36, 10, '#8a5a2c'); rr(c, cx + 90, bottom - 6, 130, 26, 8, '#c0c6d0');
    // The hammer.
    const a = st.hammer > 0 ? lerp(1.5, 0.02, st.hammer / 0.3) : 1.5;      // raised at rest, flat on the pad as it lands
    c.save(); c.translate(cx + 420, bottom + 10); c.rotate(a);
    rr(c, -280, -12, 280, 24, 8, '#a9743a'); rr(c, -330, -60, 90, 120, 14, '#6b7280');
    c.restore();
    label(c, `${f0(st.last)}`, 320, 470, 150, '#ffd75e'); label(c, 'm/s² last blow', 320, 560, 26, '#fff');
  },
};

const FISH = [['Minnow', 12, '#9fd0ff'], ['Perch', 24, '#8fc04a'], ['Trout', 38, '#ff9d7a'], ['Pike', 62, '#6b8f5a'], ['Golden carp', 80, '#ffd75e']];

export const fishing = {
  id: 'fishing', name: 'Cast and reel', group: 'Moving', hold: 'any',
  how: 'Flick the phone to cast. When the float dips, jerk it to hook the fish, then wind the phone in circles to reel. Ease off when the line turns red.',
  tune: { name: 'A cast counts from', min: 6, max: 26, step: 2, def: 12, unit: ' m/s²' },
  init: () => ({ ph: 'ready', dist: 0, want: 0, wait: 0, bite: 0, tension: 0, run: 0, fish: null, caught: 0, last: '', power: 0, rod: 0, fly: 0, show: 0 }),
  step(st, inp, dt, api) {
    const r = read(inp), p = push(st, r.a, api.tune, dt, 0.4), spin = inp.spin;
    st.rod = lerp(st.rod, clamp(r.o[1], 0, 85), Math.min(1, dt * 10));        // the rod leans as the phone does
    st.show = Math.max(0, st.show - dt);
    if (st.ph === 'ready') { if (p) { st.power = p; st.want = clamp(p / 40, 0.15, 1); st.dist = 0; st.fly = 0; st.ph = 'cast'; api.buzz(30); } }
    else if (st.ph === 'cast') { st.fly += dt * 1.4; st.dist = st.want * Math.min(1, st.fly); if (st.fly >= 1) { st.ph = 'wait'; st.wait = rnd(1.8, 4.5); } }
    else if (st.ph === 'wait') { st.wait -= dt; if (p && st.wait > 0.2) st.wait = Math.max(st.wait, 1.2); if (st.wait <= 0) { st.ph = 'bite'; st.bite = 1.3; api.buzz([70, 50, 70]); } }
    else if (st.ph === 'bite') {
      st.bite -= dt;
      if (p) { const f = FISH[Math.min(4, Math.floor(Math.random() * Math.random() * 5 + st.want * 1.5))]; st.fish = { name: f[0], size: Math.round(f[1] * rnd(0.8, 1.3)), color: f[2] }; st.ph = 'reel'; st.tension = 0.3; st.run = rnd(1.5, 3); api.buzz(60); }
      else if (st.bite <= 0) { st.ph = 'wait'; st.wait = rnd(1.5, 3.5); st.last = 'It got away'; st.show = 2; }
    } else if (st.ph === 'reel') {
      st.run -= dt;
      const running = st.run < 0;                                   // the fish makes a dash: winding now strains the line
      if (st.run < -1.2) st.run = rnd(1.6, 3.2);
      const wind = clamp(spin / 420, 0, 1);
      st.dist -= wind * dt * (running ? 0.05 : 0.2);
      if (running) st.dist = Math.min(1, st.dist + dt * 0.07);
      st.tension = clamp(st.tension + (wind * (running ? 1.5 : 0.25) - 0.3) * dt, 0, 1.05);
      if (running && Math.random() < 0.2) api.buzz(15);
      if (st.tension >= 1) { st.ph = 'ready'; st.last = 'The line snapped!'; st.show = 2.5; st.fish = null; api.buzz(300); }
      else if (st.dist <= 0.03) { st.ph = 'ready'; st.caught++; st.last = `${st.fish.name}, ${st.fish.size} cm`; st.show = 3.5; api.buzz([50, 50, 50, 50, 150]); }
      st.running = running;
    }
    const names = { ready: 'ready to cast', cast: 'casting', wait: 'waiting…', bite: 'BITE!', reel: st.running ? 'fish is running' : 'reeling' };
    return { nums: [['Push now', `${f1(mag(r.a))} m/s²`], ['Cast power', `${f1(st.power)} m/s²`], ['Line out', `${f0(st.dist * 30)} m`], ['Winding', `${f0(spin)} °/s`], ['Tension', `${f0(st.tension * 100)}%`], ['Now', names[st.ph]], ['Caught', `${st.caught}`]], graph: st.ph === 'reel' ? st.tension : clamp(mag(r.a) / 40, 0, 1), mark: st.ph === 'reel' ? 1 : api.tune / 40,
      bg: st.ph === 'bite' ? '#e0463c' : st.ph === 'reel' && st.running ? '#b0483a' : null, title: st.ph === 'bite' ? 'JERK!' : null };
  },
  draw(c, st, t) {
    sky(c, '#8fd0ff', '#ffe2b0'); circle(c, 1340, 300, 70, '#fff3c0'); cloud(c, 420, 260, 1.2); cloud(c, 1000, 230, 0.9);
    hills(c, 500, '#7fb08a', 40, 0.003, 1); hills(c, 540, '#5a9a6f', 30, 0.005, 3);
    const water = 580;
    const g = c.createLinearGradient(0, water, 0, H); g.addColorStop(0, '#4aa3d8'); g.addColorStop(1, '#1f5f96'); c.fillStyle = g; c.fillRect(0, water, W, H - water);
    for (let i = 0; i < 16; i++) line(c, ((i * 211 + t * 30) % (W + 200)) - 100, water + 30 + ((i * 53) % 280), ((i * 211 + t * 30) % (W + 200)) - 40, water + 30 + ((i * 53) % 280), 'rgba(255,255,255,.35)', 3);
    // The jetty and the angler.
    rr(c, 0, water - 20, 330, 26, 4, '#a9743a'); for (const x of [60, 180, 300]) rr(c, x, water - 20, 20, 190, 4, '#7a4f22');
    const ax = 230, ay = water - 20;
    rr(c, ax - 26, ay - 110, 52, 80, 16, '#e0463c'); circle(c, ax, ay - 132, 26, '#f0d2b0'); rr(c, ax - 34, ay - 162, 68, 16, 6, '#8f6b3a'); rr(c, ax - 22, ay - 178, 44, 22, 8, '#8f6b3a');
    line(c, ax - 12, ay - 34, ax - 16, ay, '#2a3550', 18); line(c, ax + 12, ay - 34, ax + 30, ay - 4, '#2a3550', 18);
    // The rod follows the phone; it bends towards the fish under tension.
    const lean = (st.ph === 'cast' ? lerp(20, 78, Math.min(1, st.fly * 2)) : st.rod) * DEG, bend = st.ph === 'reel' ? st.tension * 0.7 : st.ph === 'bite' ? 0.25 : 0;
    const hx = ax + 30, hy = ay - 80, len = 330, a0 = -Math.PI / 2 + 0.35 + lean * 0.7;
    let px = hx, py = hy, a = a0; c.beginPath(); c.moveTo(px, py);
    for (let i = 1; i <= 10; i++) { a += (bend * i) / 22; px += Math.cos(a) * (len / 10); py += Math.sin(a) * (len / 10); c.lineTo(px, py); }
    c.strokeStyle = '#5c3a1c'; c.lineWidth = 8; c.lineCap = 'round'; c.stroke();
    line(c, ax + 16, ay - 86, hx, hy, '#f0d2b0', 14); circle(c, hx + 16, hy - 6, 12, '#14122b');
    // The line and the float.
    const fx = 380 + st.dist * 1080, arc = st.ph === 'cast' ? Math.sin(Math.min(1, st.fly) * Math.PI) * 260 : 0;
    const dip = st.ph === 'bite' ? 22 + Math.sin(t * 30) * 6 : st.ph === 'reel' ? 16 : Math.sin(t * 2.4) * 4, fy = st.ph === 'ready' ? py + 80 : water + 6 + dip - arc, ffx = st.ph === 'ready' ? px : fx;
    c.beginPath(); c.moveTo(px, py); c.quadraticCurveTo((px + ffx) / 2, Math.min(py, fy) + (st.ph === 'reel' ? 0 : 120) - arc * 0.4, ffx, fy);
    c.strokeStyle = st.ph === 'reel' && st.tension > 0.7 ? '#ff3d3d' : 'rgba(255,255,255,.85)'; c.lineWidth = st.ph === 'reel' ? 3.5 : 2; c.stroke();
    if (st.ph !== 'ready') { circle(c, ffx, fy, 14, '#fff'); c.fillStyle = '#e0463c'; c.beginPath(); c.arc(ffx, fy, 14, Math.PI, 0); c.fill(); line(c, ffx, fy - 14, ffx, fy - 34, '#14122b', 3);
      if (st.ph === 'wait' || st.ph === 'bite') for (let i = 0; i < 2; i++) { c.beginPath(); c.ellipse(ffx, water + 12, 30 + i * 26 + ((t * 40) % 26), 6 + i * 3, 0, 0, TAU); c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 2; c.stroke(); } }
    else { circle(c, ffx, fy, 9, '#fff'); }
    if (st.ph === 'bite') label(c, '!', ffx, water - 70 - Math.abs(Math.sin(t * 12)) * 20, 100, '#e0463c');
    // The fish on the line, fighting.
    if (st.ph === 'reel' && st.fish) drawFish(c, fx + Math.sin(t * 9) * 26, water + 90 + Math.sin(t * 5) * 20, st.fish.size * 1.6, st.fish.color, t, st.running ? -1 : 1);
    if (st.ph === 'reel') { rr(c, W / 2 - 260, 800, 520, 60, 16, 'rgba(0,0,0,.4)'); meter(c, W / 2 - 240, 822, 480, 18, st.tension, st.tension > 0.7 ? '#ff3d3d' : '#3ddc97', 1); label(c, st.running ? 'It is running: ease off!' : 'Wind it in', W / 2, 772, 30, '#fff'); }
    if (st.show > 0) { rr(c, W / 2 - 330, 300, 660, 130, 26, 'rgba(0,0,0,.55)'); label(c, st.last, W / 2, 365, 50, '#fff'); if (st.fish && st.last.includes('cm')) drawFish(c, W / 2, 500, st.fish.size * 2, st.fish.color, t, 1); }
  },
};

function drawFish(c, x, y, s, color, t, dir) {
  c.save(); c.translate(x, y); c.scale(dir, 1);
  c.fillStyle = color; c.beginPath(); c.ellipse(0, 0, s, s * 0.42, 0, 0, TAU); c.fill();
  c.beginPath(); c.moveTo(-s * 0.85, 0); c.lineTo(-s * 1.45, -s * 0.4 + Math.sin(t * 14) * s * 0.12); c.lineTo(-s * 1.45, s * 0.4 + Math.sin(t * 14) * s * 0.12); c.fill();
  c.beginPath(); c.moveTo(-s * 0.1, -s * 0.38); c.lineTo(s * 0.2, -s * 0.7); c.lineTo(s * 0.4, -s * 0.3); c.fill();
  c.fillStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.ellipse(s * 0.1, s * 0.12, s * 0.6, s * 0.16, 0, 0, TAU); c.fill();
  circle(c, s * 0.62, -s * 0.1, s * 0.09, '#fff'); circle(c, s * 0.65, -s * 0.1, s * 0.045, '#14122b');
  c.restore();
}

export const still = {
  id: 'still', name: 'Stillness', group: 'Moving', hold: 'any',
  how: 'Hold the phone perfectly still to build the house of cards. Any wobble brings it down.',
  tune: { name: 'Falls above', min: 0.4, max: 4, step: 0.4, def: 1.6, unit: '' },
  init: () => ({ n: 0, grow: 0, fall: 0, best: 0, m: 0, streak: 0, cards: [] }),
  step(st, inp, dt, api) {
    const r = read(inp), now = mag(r.a) + inp.spin / 40;
    st.m = lerp(st.m, now, Math.min(1, dt * 8));
    if (st.fall > 0) { st.fall -= dt; for (const k of st.cards) { k.x += k.vx * dt; k.y += k.vy * dt; k.vy += 900 * dt; k.a += k.va * dt; } if (st.fall <= 0) { st.n = 0; st.cards = []; } }
    else if (st.m > api.tune && st.n > 0) {
      st.fall = 1.4; st.streak = 0; st.grow = 0; api.buzz(200);
      st.cards = Array.from({ length: st.n * 2 }, (_, i) => ({ x: W / 2 + rnd(-140, 140), y: 760 - Math.floor(i / 4) * 80, vx: rnd(-300, 300), vy: rnd(-400, 0), a: rnd(0, 3), va: rnd(-6, 6) }));
    } else if (st.m <= api.tune) {
      st.streak += dt; st.grow += dt;
      if (st.grow > 1.1 && st.n < 15) { st.grow = 0; st.n++; st.best = Math.max(st.best, st.n); api.buzz(12); }
    }
    return { nums: [['Movement', f1(st.m)], ['Push', `${f1(mag(r.a))} m/s²`], ['Turning', `${f0(inp.spin)} °/s`], ['Steady for', `${f1(st.streak)} s`], ['Cards up', `${st.n * 2}`], ['Best', `${st.best * 2}`]], graph: clamp(st.m / 6, 0, 1), mark: api.tune / 6 };
  },
  draw(c, st, t, tune) {
    sky(c, '#2f4a3a', '#1c2c24');
    rr(c, 200, 780, W - 400, 60, 18, '#1f6b46'); rr(c, 200, 830, W - 400, 30, 10, '#7a4f22');
    const card = (x, y, a, i) => { c.save(); c.translate(x, y); c.rotate(a); rr(c, -6, -46, 12, 92, 3, '#fff'); c.fillStyle = i % 2 ? '#e0463c' : '#14122b'; c.fillRect(-3, -36, 6, 72); c.restore(); };
    if (st.fall > 0) st.cards.forEach((k, i) => card(k.x, k.y, k.a, i));
    else {
      // A pyramid: rows of leaning pairs, each row one pair shorter.
      let left = st.n, row = 0;
      while (left > 0) {
        const width = Math.min(left, 5 - row); if (width <= 0) break;
        for (let i = 0; i < width; i++) { const x = W / 2 + (i - (width - 1) / 2) * 100, y = 732 - row * 86; card(x - 22, y, 0.36, i); card(x + 22, y, -0.36, i + 1); if (i < width - 1) { c.fillStyle = '#fff'; c.fillRect(x + 6, y - 50, 88, 5); } }
        left -= width; row++;
      }
    }
    // A hand hovering, shaking as much as the phone does.
    const sh = st.m * 6;
    c.save(); c.translate(1240 + Math.sin(t * 50) * sh, 420 + Math.cos(t * 43) * sh);
    rr(c, -50, -20, 110, 70, 26, '#f0d2b0'); for (let i = 0; i < 4; i++) rr(c, -70 - i * 3, -18 + i * 17, 60, 15, 7, '#f0d2b0'); rr(c, 40, -10, 120, 56, 14, '#4da3ff');
    c.restore();
    meter(c, W / 2 - 240, 220, 480, 20, st.m / 6, st.m > tune ? '#ff5d5d' : '#3ddc97', tune / 6);
  },
};

export const rhythm = {
  id: 'rhythm', name: 'Rhythm', group: 'Moving', hold: 'any',
  how: 'Beat the drum in time: flick the phone (or tap HIT) as each ring reaches the drum.',
  tune: { name: 'Speed', min: 60, max: 150, step: 10, def: 90, unit: ' bpm' },
  init: () => ({ t: 0, beat: 0, err: null, streak: 0, best: 0, hit: 0, word: '', done: -1 }),
  step(st, inp, dt, api) {
    const r = read(inp), gap = 60 / api.tune;
    st.t += dt; st.hit = Math.max(0, st.hit - dt);
    const p = push(st, r.a, 11, dt, 0.18) || api.hit('hit');
    const nearest = Math.round(st.t / gap);
    if (p) {
      const err = (st.t - nearest * gap) * 1000;
      st.err = err; st.hit = 0.15;
      const good = Math.abs(err) < 140 && nearest !== st.done;
      st.word = Math.abs(err) < 60 ? 'Perfect' : good ? (err < 0 ? 'Early' : 'Late') : 'Miss';
      if (good) { st.streak++; st.done = nearest; st.best = Math.max(st.best, st.streak); api.buzz(25); } else st.streak = 0;
    }
    if (Math.floor(st.t / gap) !== st.beat) { st.beat = Math.floor(st.t / gap); if (st.done < st.beat - 1 && st.streak) st.streak = 0; }
    return { nums: [['Last hit', st.err == null ? '–' : `${st.err > 0 ? '+' : ''}${f0(st.err)} ms`], ['Verdict', st.word || '–'], ['In a row', `${st.streak}`], ['Best run', `${st.best}`], ['Push now', `${f1(mag(r.a))} m/s²`]], graph: clamp(mag(r.a) / 40, 0, 1), mark: 11 / 40 };
  },
  draw(c, st, t, tune) {
    sky(c, '#3a1f5c', '#1a0f2e');
    for (let i = 0; i < 5; i++) { const g = c.createLinearGradient(300 + i * 250, 180, 300 + i * 250 + (i - 2) * 120, 800); g.addColorStop(0, `hsla(${i * 60 + 200},90%,65%,.35)`); g.addColorStop(1, 'transparent'); c.fillStyle = g; c.beginPath(); c.moveTo(300 + i * 250, 180); c.lineTo(180 + i * 250 + (i - 2) * 120, 800); c.lineTo(420 + i * 250 + (i - 2) * 120, 800); c.fill(); }
    const cx = W / 2, cy = 600, gap = 60 / tune, ph = (st.t / gap) % 1;
    for (let k = 0; k < 3; k++) { const p = 1 - ((ph + k) / 3 + 0) ; const rad = 150 + ((k + 1 - ph) * 130); c.beginPath(); c.ellipse(cx, cy, rad, rad * 0.42, 0, 0, TAU); c.strokeStyle = `rgba(255,215,94,${clamp(1.1 - (k + 1 - ph) / 3, 0, 1)})`; c.lineWidth = 8; c.stroke(); }
    const sq = st.hit > 0 ? 10 : 0;
    c.fillStyle = '#b0483a'; c.beginPath(); c.moveTo(cx - 150, cy + sq); c.lineTo(cx - 120, cy + 200); c.lineTo(cx + 120, cy + 200); c.lineTo(cx + 150, cy + sq); c.fill();
    for (let i = -2; i <= 2; i++) line(c, cx + i * 60, cy + 30, cx + i * 50 + 25, cy + 190, '#ffd75e', 5);
    c.fillStyle = '#fff3d0'; c.beginPath(); c.ellipse(cx, cy + sq, 150, 63, 0, 0, TAU); c.fill(); c.strokeStyle = '#ffd75e'; c.lineWidth = 10; c.stroke();
    const a = st.hit > 0 ? 0.5 : -0.5 + Math.sin(ph * TAU) * 0.08;
    for (const sgn of [-1, 1]) { c.save(); c.translate(cx + sgn * 300, cy - 120); c.rotate(sgn * -a - sgn * 0.6); rr(c, -8, 0, 16, 240, 8, '#e9c9a6'); circle(c, 0, 240, 18, '#fff'); c.restore(); }
    const colr = st.word === 'Perfect' ? '#3ddc97' : st.word === 'Miss' ? '#ff5d5d' : '#ffd75e';
    if (st.word) label(c, st.word, cx, 300, 80, colr);
    if (st.err != null) { rr(c, cx - 300, 380, 600, 16, 8, 'rgba(255,255,255,.2)'); c.fillStyle = '#3ddc97'; c.fillRect(cx - 60, 376, 120, 24); circle(c, cx + clamp(st.err, -300, 300), 388, 14, colr); label(c, 'early', cx - 340, 388, 20, '#fff', 'right'); label(c, 'late', cx + 340, 388, 20, '#fff', 'left'); }
    label(c, `${st.streak}`, 1320, 620, 130, '#ffd75e'); label(c, 'in a row', 1320, 700, 26, '#fff');
  },
  buttons: [{ id: 'hit', label: 'HIT', big: true }],
};

export const jump = {
  id: 'jump', name: 'Jump', group: 'Moving', hold: 'any',
  how: 'Hold the phone (or pocket it) and really jump as the rope comes round.',
  tune: { name: 'A jump counts from', min: 12, max: 30, step: 2, def: 18, unit: ' m/s²' },
  init: () => ({ a: 0, y: 0, vy: 0, n: 0, best: 0, trip: 0, total: 9.8, cool: 0, jumps: 0 }),
  step(st, inp, dt, api) {
    const r = read(inp), total = mag(r.g);                 // gravity and all: 9.8 at rest, far more as you push off
    st.total = total; st.cool = Math.max(0, st.cool - dt); st.trip = Math.max(0, st.trip - dt);
    if (total > api.tune && st.cool === 0 && st.y === 0) { st.vy = 620; st.cool = 0.5; st.jumps++; api.buzz(20); }
    st.y += st.vy * dt; st.vy -= 1900 * dt; if (st.y < 0) { st.y = 0; st.vy = 0; }
    const before = st.a; st.a = (st.a + dt * 3.6) % TAU;
    // The rope sweeps under the feet as it passes the bottom of its circle.
    if (before < Math.PI / 2 && st.a >= Math.PI / 2) { if (st.y > 30) { st.n++; st.best = Math.max(st.best, st.n); } else if (st.jumps > 0) { st.n = 0; st.trip = 0.6; api.buzz(150); } }
    return { nums: [['Force now', `${f1(total)} m/s²`], ['At rest', '9.8 m/s²'], ['Jumps felt', `${st.jumps}`], ['Clean in a row', `${st.n}`], ['Best', `${st.best}`]], graph: clamp(total / 40, 0, 1), mark: api.tune / 40 };
  },
  draw(c, st, t) {
    sky(c, '#9fd8ff', '#e8f6ff'); cloud(c, 300, 280); cloud(c, 1250, 250, 1.2); hills(c, 760, '#7fbf6a', 24);
    rr(c, 0, 790, W, 110, 0, '#c9a56b');
    const cx = W / 2, ground = 790, ry = ground - 190 + Math.sin(st.a) * 200, front = Math.cos(st.a) > 0;
    const rope = () => { c.beginPath(); c.moveTo(cx - 330, ground - 200); c.quadraticCurveTo(cx, ry + (ry - (ground - 200)), cx + 330, ground - 200); c.strokeStyle = '#e0463c'; c.lineWidth = 8; c.stroke(); };
    for (const sx of [-360, 360]) { rr(c, cx + sx - 24, ground - 170, 48, 110, 16, '#4da3ff'); circle(c, cx + sx, ground - 196, 28, '#f0d2b0'); line(c, cx + sx - 12, ground - 62, cx + sx - 14, ground, '#2a3550', 16); line(c, cx + sx + 12, ground - 62, cx + sx + 14, ground, '#2a3550', 16); line(c, cx + sx - Math.sign(sx) * 20, ground - 150, cx + sx - Math.sign(sx) * 34, ground - 200, '#f0d2b0', 12); }
    if (!front) rope();
    c.fillStyle = 'rgba(0,0,0,.2)'; c.beginPath(); c.ellipse(cx, ground + 6, 50 - st.y * 0.05, 12, 0, 0, TAU); c.fill();
    const y = ground - st.y, tilt = st.trip > 0 ? 0.5 : 0;
    c.save(); c.translate(cx, y); c.rotate(tilt);
    rr(c, -30, -150, 60, 96, 20, '#ffd75e'); circle(c, 0, -178, 32, '#f0d2b0'); circle(c, -11, -182, 4, '#14122b'); circle(c, 11, -182, 4, '#14122b');
    c.beginPath(); c.arc(0, -172, 12, 0.2, Math.PI - 0.2); c.strokeStyle = '#14122b'; c.lineWidth = 3; c.stroke();
    const tuck = clamp(st.y / 80, 0, 1) * 26;
    line(c, -14, -56, -18, -tuck, '#2a3550', 18); line(c, 14, -56, 18, -tuck, '#2a3550', 18);
    line(c, -30, -130, -58, -150 - tuck, '#f0d2b0', 12); line(c, 30, -130, 58, -150 - tuck, '#f0d2b0', 12);
    c.restore();
    if (front) rope();
    label(c, `${st.n}`, 1340, 480, 150, '#14532d'); label(c, 'clean jumps', 1340, 570, 26, '#14532d');
    if (st.trip > 0) label(c, 'Tripped!', cx, 330, 70, '#e0463c');
  },
};
