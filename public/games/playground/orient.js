// Playground stations that read which way the phone is turned: the most exact thing it knows.
import { W, H } from '../../js/kit.js';
import { TAU, clamp, lerp, rnd, wrapDeg, f1, f0, read, faceUp, sky, rr, circle, line, label, hills, cloud, meter } from './lab.js';

const DEG = Math.PI / 180;

export const pointer = {
  id: 'pointer', name: 'Pointer', group: 'Turning', hold: 'point',
  how: 'Aim the phone at the screen like a remote. Hold on a balloon, or tap POP.',
  tune: { name: 'Smoothing', min: 0, max: 10, step: 1, def: 5, unit: '' },
  init: () => ({ balloons: [], hits: 0, shots: 0, next: 0, trail: [], jit: 0, dwell: 0, pops: [] }),
  step(st, inp, dt, api) {
    const x = clamp(inp.x, 0, 1) * W, y = clamp(inp.y, 0, 1) * H;
    st.x = x; st.y = y;
    st.trail.push([x, y]); if (st.trail.length > 30) st.trail.shift();
    // How much the pointer wobbles when you try to hold it still: the spread of the last half second.
    const mx = st.trail.reduce((a, p) => a + p[0], 0) / st.trail.length, my = st.trail.reduce((a, p) => a + p[1], 0) / st.trail.length;
    st.jit = Math.sqrt(st.trail.reduce((a, p) => a + (p[0] - mx) ** 2 + (p[1] - my) ** 2, 0) / st.trail.length);
    st.next -= dt;
    if (st.next <= 0 && st.balloons.length < 6) { st.next = 0.9; st.balloons.push({ id: Math.random(), x: rnd(150, W - 150), y: H + 60, r: rnd(38, 70), vy: -rnd(50, 110), hue: Math.floor(rnd(0, 360)), sway: rnd(0, 6) }); }
    let on = null;
    for (const b of st.balloons) { b.y += b.vy * dt; b.x += Math.sin(b.y * 0.01 + b.sway) * 20 * dt; if (Math.hypot(b.x - x, b.y - y) < b.r) on = b; }
    st.balloons = st.balloons.filter((b) => b.y > 120);
    st.dwell = on ? st.dwell + dt : 0;
    if (api.hit('fire')) st.shots++;
    if (on && (api.hit('fire') || st.dwell > 0.45)) { if (!api.hit('fire')) st.shots++; st.hits++; st.dwell = 0; st.pops.push({ x: on.x, y: on.y, t: 0.35, hue: on.hue }); st.balloons.splice(st.balloons.indexOf(on), 1); api.buzz(25); }
    for (const p of st.pops) p.t -= dt; st.pops = st.pops.filter((p) => p.t > 0);
    return { nums: [['X', `${f0(inp.x * 100)}%`], ['Y', `${f0(inp.y * 100)}%`], ['Wobble', `${f1(st.jit)} px`], ['Popped', `${st.hits}`], ['Accuracy', st.shots ? `${f0((st.hits / st.shots) * 100)}%` : '–']], graph: clamp(st.jit / 30, 0, 1), smooth: api.tune };
  },
  draw(c, st, t) {
    sky(c, '#7ec8ff', '#d9f1ff'); cloud(c, 300, 260); cloud(c, 1200, 220, 1.3); cloud(c, 800, 420, 0.8);
    hills(c, 800, '#6fbf5a', 30);
    for (const b of st.balloons) {
      line(c, b.x, b.y + b.r, b.x + Math.sin(t * 2 + b.sway) * 8, b.y + b.r + 70, 'rgba(0,0,0,.35)', 2);
      c.fillStyle = `hsl(${b.hue} 85% 60%)`; c.beginPath(); c.ellipse(b.x, b.y, b.r * 0.88, b.r, 0, 0, TAU); c.fill();
      c.fillStyle = 'rgba(255,255,255,.45)'; c.beginPath(); c.ellipse(b.x - b.r * 0.3, b.y - b.r * 0.35, b.r * 0.18, b.r * 0.3, -0.5, 0, TAU); c.fill();
    }
    for (const p of st.pops) for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, d = (0.35 - p.t) * 260; line(c, p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, p.x + Math.cos(a) * (d + 18), p.y + Math.sin(a) * (d + 18), `hsl(${p.hue} 85% 60%)`, 6); }
    c.lineJoin = 'round';
    for (let i = 1; i < st.trail.length; i++) line(c, st.trail[i - 1][0], st.trail[i - 1][1], st.trail[i][0], st.trail[i][1], `rgba(255,255,255,${(i / st.trail.length) * 0.5})`, 4);
    circle(c, st.x, st.y, 26, null, '#14122b', 5); circle(c, st.x, st.y, 4, '#14122b');
    line(c, st.x - 40, st.y, st.x - 14, st.y, '#14122b', 5); line(c, st.x + 14, st.y, st.x + 40, st.y, '#14122b', 5); line(c, st.x, st.y - 40, st.x, st.y - 14, '#14122b', 5); line(c, st.x, st.y + 14, st.x, st.y + 40, '#14122b', 5);
    if (st.dwell > 0) { c.beginPath(); c.arc(st.x, st.y, 36, -Math.PI / 2, -Math.PI / 2 + TAU * (st.dwell / 0.45)); c.strokeStyle = '#ff5d5d'; c.lineWidth = 6; c.stroke(); }
  },
  buttons: [{ id: 'fire', label: 'POP', big: true }],
};

export const tilt = {
  id: 'tilt', name: 'Tilt', group: 'Turning', hold: 'flat',
  how: 'Hold the phone flat like a tray and tilt it to roll the marble to the stars.',
  tune: { name: 'Sensitivity', min: 0.4, max: 2.4, step: 0.2, def: 1, unit: '×' },
  init: () => ({ x: W / 2, y: 560, vx: 0, vy: 0, stars: [], got: 0, t: 0 }),
  step(st, inp, dt, api) {
    const k = api.tune;
    st.vx += inp.tx * 1500 * k * dt; st.vy += inp.ty * 1500 * k * dt;
    const d = Math.exp(-1.6 * dt); st.vx *= d; st.vy *= d;
    st.x += st.vx * dt; st.y += st.vy * dt;
    const L = 260, R = W - 260, T = 250, B = 820;
    if (st.x < L + 26) { st.x = L + 26; st.vx *= -0.4; } if (st.x > R - 26) { st.x = R - 26; st.vx *= -0.4; }
    if (st.y < T + 26) { st.y = T + 26; st.vy *= -0.4; } if (st.y > B - 26) { st.y = B - 26; st.vy *= -0.4; }
    while (st.stars.length < 4) st.stars.push({ x: rnd(L + 60, R - 60), y: rnd(T + 60, B - 60) });
    for (const s of [...st.stars]) if (Math.hypot(s.x - st.x, s.y - st.y) < 46) { st.stars.splice(st.stars.indexOf(s), 1); st.got++; api.buzz(20); }
    const r = read(inp);
    return { nums: [['Tilt left/right', f1(inp.tx)], ['Tilt forward/back', f1(inp.ty)], ['Beta', `${f0(r.o[1])}°`], ['Gamma', `${f0(r.o[2])}°`], ['Stars', `${st.got}`]], graph: clamp(Math.hypot(inp.tx, inp.ty), 0, 1) };
  },
  draw(c, st, t) {
    sky(c, '#2b2540', '#191428');
    rr(c, 230, 220, W - 460, 630, 40, '#7a4a22'); rr(c, 260, 250, W - 520, 570, 22, '#c98f4f');
    c.strokeStyle = 'rgba(0,0,0,.08)'; c.lineWidth = 3; for (let x = 300; x < W - 280; x += 70) { c.beginPath(); c.moveTo(x, 252); c.lineTo(x + 20, 818); c.stroke(); }
    for (const s of st.stars) { c.save(); c.translate(s.x, s.y); c.rotate(t); c.fillStyle = '#ffd75e'; c.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU, rad = i % 2 ? 12 : 28; c.lineTo(Math.cos(a) * rad, Math.sin(a) * rad); } c.fill(); c.restore(); }
    c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(st.x + 8, st.y + 10, 26, 22, 0, 0, TAU); c.fill();
    const g = c.createRadialGradient(st.x - 9, st.y - 9, 3, st.x, st.y, 28); g.addColorStop(0, '#fff'); g.addColorStop(0.3, '#8fd3ff'); g.addColorStop(1, '#2a6fb5');
    circle(c, st.x, st.y, 26, g);
  },
};

export const wheel = {
  id: 'wheel', name: 'Steering wheel', group: 'Turning', hold: 'any',
  how: 'Hold the phone sideways with both hands and turn it like a wheel. Tap Centre when it is level.',
  tune: { name: 'Lock to lock', min: 40, max: 140, step: 10, def: 80, unit: '°' },
  init: () => ({ zero: null, flip: 1, x: 0, road: 0, dist: 0, off: 0, ang: 0 }),
  step(st, inp, dt, api) {
    const r = read(inp), now = Math.atan2(r.g[0], r.g[1]) / DEG;      // how far the phone is rolled about its screen
    if (st.zero == null || api.hit('zero')) st.zero = now;
    if (api.hit('flip')) st.flip *= -1;
    st.ang = wrapDeg(now - st.zero) * st.flip;
    const steer = clamp(st.ang / (api.tune / 2), -1, 1);
    st.dist += dt * 420; st.x = clamp(st.x + steer * 520 * dt, -520, 520);
    st.road = Math.sin(st.dist * 0.0021) * 230 + Math.sin(st.dist * 0.0007) * 120;
    const offRoad = Math.abs(st.x - st.road) > 150;
    st.off = offRoad ? st.off + dt : 0;
    if (offRoad && Math.random() < 0.2) api.buzz(15);
    return { nums: [['Wheel', `${f0(st.ang)}°`], ['Steer', f1(steer)], ['Gravity x', f1(r.g[0])], ['Gravity y', f1(r.g[1])], ['On the road', offRoad ? 'no' : 'yes']], graph: (steer + 1) / 2 };
  },
  draw(c, st, t) {
    sky(c, '#5aa64a', '#4a923c');
    // The road ahead, drawn in strips from far (top) to near (bottom).
    for (let i = 0; i < 40; i++) {
      const y = 200 + i * 18, d = st.dist + (40 - i) * 26, cx = W / 2 + Math.sin(d * 0.0021) * 230 + Math.sin(d * 0.0007) * 120;
      c.fillStyle = '#3d4350'; c.fillRect(cx - 170, y, 340, 19);
      c.fillStyle = Math.floor(d / 60) % 2 ? '#fff' : '#e0463c'; c.fillRect(cx - 182, y, 12, 19); c.fillRect(cx + 170, y, 12, 19);
      if (Math.floor(d / 90) % 2) { c.fillStyle = '#f5f0e6'; c.fillRect(cx - 5, y, 10, 19); }
    }
    const x = W / 2 + st.x, y = 770;
    c.save(); c.translate(x, y); c.rotate(clamp(st.ang / 90, -0.5, 0.5));
    rr(c, -38, -70, 76, 140, 22, st.off > 0 ? '#ff9d4a' : '#e0463c'); rr(c, -28, -40, 56, 44, 10, '#2a3550'); rr(c, -28, 20, 56, 30, 8, '#2a3550');
    c.fillStyle = '#14122b'; for (const [wx, wy] of [[-46, -52], [34, -52], [-46, 30], [34, 30]]) c.fillRect(wx, wy, 12, 30);
    c.restore();
    // The wheel itself, as you are holding it.
    c.save(); c.translate(W - 190, 720); c.rotate(st.ang * DEG);
    circle(c, 0, 0, 100, null, '#14122b', 22); line(c, -100, 0, 100, 0, '#14122b', 16); line(c, 0, 0, 0, 100, '#14122b', 16); circle(c, 0, 0, 22, '#e0463c');
    c.restore();
  },
  buttons: [{ id: 'zero', label: 'Centre', small: true }, { id: 'flip', label: 'Flip', small: true }],
};

export const twist = {
  id: 'twist', name: 'Twist', group: 'Turning', hold: 'flat',
  how: 'Lay the phone flat on your palm and turn it like a dial. Stop on each number to crack the safe.',
  tune: { name: 'How exact', min: 2, max: 14, step: 2, def: 6, unit: '°' },
  init: () => ({ last: null, turn: 0, code: [30, 75, 12].map((n) => (n + Math.floor(rnd(0, 20))) % 100), at: 0, hold: 0, open: 0, opened: 0 }),
  step(st, inp, dt, api) {
    const r = read(inp), a = r.o[0];
    if (st.last != null) st.turn -= wrapDeg(a - st.last);         // turning right winds the dial up
    st.last = a;
    if (api.hit('zero')) st.turn = 0;
    const dial = (((st.turn / 3.6) % 100) + 100) % 100;            // one full turn of the phone is the whole dial
    st.dial = dial;
    if (st.open > 0) { st.open -= dt; if (st.open <= 0) { st.at = 0; st.code = st.code.map(() => Math.floor(rnd(0, 100))); } }
    else {
      const want = st.code[st.at], err = Math.abs(wrapDeg((dial - want) * 3.6));
      st.err = err;
      st.hold = err < api.tune ? st.hold + dt : 0;
      if (st.hold > 0.7) { st.hold = 0; st.at++; api.buzz(40); if (st.at >= 3) { st.open = 3; st.opened++; api.buzz([60, 60, 200]); } }
    }
    return { nums: [['Dial', f0(dial)], ['Target', st.open > 0 ? 'open!' : `${st.code[st.at]}`], ['Off by', st.open > 0 ? '–' : `${f1(st.err)}°`], ['Alpha', `${f0(a)}°`], ['Safes cracked', `${st.opened}`]], graph: clamp(1 - (st.err || 0) / 60, 0, 1) };
  },
  draw(c, st, t) {
    sky(c, '#3a3f4d', '#23262f');
    rr(c, 430, 210, 740, 640, 36, '#6b7280'); rr(c, 470, 250, 660, 560, 24, '#8b93a1');
    const open = st.open > 0;
    if (open) { rr(c, 470, 250, 660, 560, 24, '#1a1c22'); for (let i = 0; i < 9; i++) rr(c, 560 + (i % 3) * 160, 620 - Math.floor(i / 3) * 62 + 60, 130, 50, 8, '#ffd75e'); label(c, 'Cracked!', W / 2, 380, 70, '#ffd75e'); }
    const cx = open ? 300 : W / 2, cy = 530;
    circle(c, cx, cy, 190, '#2a2d36', '#14161b', 10);
    c.save(); c.translate(cx, cy); c.rotate(-(st.dial || 0) * 3.6 * DEG);
    for (let i = 0; i < 100; i += 5) { const a = i * 3.6 * DEG - Math.PI / 2; line(c, Math.cos(a) * 150, Math.sin(a) * 150, Math.cos(a) * (i % 10 ? 165 : 175), Math.sin(a) * (i % 10 ? 165 : 175), '#e9edf5', i % 10 ? 3 : 5); if (i % 10 === 0) { c.save(); c.translate(Math.cos(a) * 124, Math.sin(a) * 124); c.rotate(a + Math.PI / 2); label(c, String(i), 0, 0, 26, '#e9edf5'); c.restore(); } }
    circle(c, 0, 0, 70, '#555b68'); circle(c, 0, 0, 40, '#737a88');
    c.restore();
    c.fillStyle = '#ff5d5d'; c.beginPath(); c.moveTo(cx, cy - 196); c.lineTo(cx - 16, cy - 232); c.lineTo(cx + 16, cy - 232); c.fill();
    if (!open) { for (let i = 0; i < 3; i++) { rr(c, 1230 + i * 0, 330 + i * 100, 120, 80, 14, i < st.at ? '#3ddc97' : i === st.at ? '#ffd75e' : 'rgba(255,255,255,.15)'); label(c, String(st.code[i]), 1290, 370 + i * 100, 44, i <= st.at ? '#14122b' : '#fff'); } if (st.hold > 0) meter(c, 1230, 640, 120, 14, st.hold / 0.7, '#3ddc97'); }
  },
  buttons: [{ id: 'zero', label: 'Zero', small: true }],
};

export const balance = {
  id: 'balance', name: 'Balance', group: 'Turning', hold: 'flat',
  how: 'Carry the tray. Keep the phone level so the glass does not slide off.',
  tune: { name: 'Slippery', min: 0.4, max: 3, step: 0.2, def: 1.2, unit: '×' },
  init: () => ({ x: 0, y: 0, vx: 0, vy: 0, time: 0, best: 0, spill: 0, drops: 0 }),
  step(st, inp, dt, api) {
    const r = read(inp), k = api.tune;
    if (st.spill > 0) { st.spill -= dt; if (st.spill <= 0) { st.x = st.y = st.vx = st.vy = 0; st.time = 0; } }
    else {
      st.vx += inp.tx * 900 * k * dt; st.vy += inp.ty * 900 * k * dt;
      const d = Math.exp(-0.9 * dt); st.vx *= d; st.vy *= d;
      st.x += st.vx * dt; st.y += st.vy * dt; st.time += dt; st.best = Math.max(st.best, st.time);
      if (Math.hypot(st.x, st.y * 1.9) > 300) { st.spill = 1.4; st.drops++; api.buzz(200); }
    }
    const lean = Math.hypot(r.o[1], r.o[2]);
    return { nums: [['Off level', `${f1(lean)}°`], ['Beta', `${f1(r.o[1])}°`], ['Gamma', `${f1(r.o[2])}°`], ['Carried', `${f1(st.time)} s`], ['Best', `${f1(st.best)} s`]], graph: clamp(lean / 30, 0, 1) };
  },
  draw(c, st, t) {
    sky(c, '#f1c9a0', '#e39a6b');
    c.fillStyle = '#b5683c'; c.fillRect(0, 720, W, 180); for (let x = 0; x < W; x += 110) { c.fillStyle = 'rgba(0,0,0,.08)'; c.fillRect(x, 720, 6, 180); }
    const cx = W / 2, cy = 560;
    c.fillStyle = 'rgba(0,0,0,.2)'; c.beginPath(); c.ellipse(cx, cy + 60, 330, 60, 0, 0, TAU); c.fill();
    c.fillStyle = '#c0c6d0'; c.beginPath(); c.ellipse(cx, cy, 320, 168, 0, 0, TAU); c.fill();
    c.fillStyle = '#e9edf5'; c.beginPath(); c.ellipse(cx, cy - 8, 300, 154, 0, 0, TAU); c.fill();
    // A spirit level in the middle of the tray: the bubble shows how far off level the phone is.
    circle(c, cx, cy - 8, 46, 'rgba(120,220,160,.35)', '#7ad0a0', 4); circle(c, cx + clamp(st.vx * 0.05, -30, 30), cy - 8 + clamp(st.vy * 0.03, -20, 20), 12, '#eafff2');
    const gx = cx + st.x, gy = cy - 8 + st.y, fall = st.spill > 0 ? (1.4 - st.spill) * 500 : 0;
    c.save(); c.translate(gx, gy + fall); c.rotate(st.spill > 0 ? (1.4 - st.spill) * 3 : clamp(st.vx * 0.0008, -0.3, 0.3));
    c.fillStyle = 'rgba(0,0,0,.15)'; c.beginPath(); c.ellipse(4, 6, 34, 14, 0, 0, TAU); c.fill();
    c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.moveTo(-34, -120); c.lineTo(34, -120); c.lineTo(24, 0); c.lineTo(-24, 0); c.fill();
    c.fillStyle = '#ff9d4a'; c.beginPath(); c.moveTo(-31, -84); c.lineTo(31, -84); c.lineTo(24, -4); c.lineTo(-24, -4); c.fill();
    circle(c, 14, -92, 12, '#ffd75e'); line(c, 6, -150, 20, -70, '#e0463c', 5);
    c.restore();
    if (st.spill > 0) label(c, 'Spilled!', cx, 300, 70, '#7a2a10');
  },
};

// A phone drawn as a slab seen in perspective, turned by beta (front/back) and gamma (side to side).
function slab(c, cx, cy, beta, gamma, color, alpha, s = 1) {
  const b = beta * DEG, g = gamma * DEG, pts = [[-90, -170], [90, -170], [90, 170], [-90, 170]].map(([x, y]) => {
    let X = x * Math.cos(g), Z = x * Math.sin(g), Y = y * Math.cos(b) - Z * Math.sin(b); Z = y * Math.sin(b) + Z * Math.cos(b);
    const k = 600 / (600 + Z); return [cx + X * k * s, cy + Y * k * s];
  });
  c.globalAlpha = alpha; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath();
  c.fillStyle = color; c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 6; c.lineJoin = 'round'; c.stroke();
  circle(c, (pts[2][0] + pts[3][0]) / 2, (pts[2][1] + pts[3][1]) / 2 - 16 * s, 8 * s, '#fff'); c.globalAlpha = 1;
}

export const pose = {
  id: 'pose', name: 'Hold a pose', group: 'Turning', hold: 'any',
  how: 'Turn your phone to match the ghost phone and hold it there.',
  tune: { name: 'How exact', min: 4, max: 24, step: 2, def: 10, unit: '°' },
  init: () => ({ want: [30, 0], hold: 0, done: 0, err: 0 }),
  step(st, inp, dt, api) {
    const r = read(inp), b = clamp(r.o[1], -90, 90), g = r.o[2];
    st.b = b; st.g = g;
    st.err = Math.hypot(b - st.want[0], g - st.want[1]);
    st.hold = st.err < api.tune ? st.hold + dt : Math.max(0, st.hold - dt * 2);
    if (st.hold > 1.5) { st.hold = 0; st.done++; api.buzz(60); st.want = [Math.round(rnd(-10, 75) / 5) * 5, Math.round(rnd(-55, 55) / 5) * 5]; }
    return { nums: [['Beta', `${f0(b)}°`], ['Gamma', `${f0(g)}°`], ['Target', `${st.want[0]}°, ${st.want[1]}°`], ['Off by', `${f1(st.err)}°`], ['Matched', `${st.done}`]], graph: clamp(1 - st.err / 60, 0, 1), mark: 1 - api.tune / 60 };
  },
  draw(c, st, t, tune) {
    sky(c, '#1f2a44', '#111827');
    for (let i = 0; i < 40; i++) circle(c, (i * 397) % W, 190 + ((i * 211) % 600), 2, 'rgba(255,255,255,.4)');
    const ok = st.err < tune;
    slab(c, W / 2, 540, st.want[0], st.want[1], '#5b6b8c', 0.5, 1.25);
    slab(c, W / 2, 540, st.b || 0, st.g || 0, ok ? '#3ddc97' : '#ff8fc7', 0.9, 1.25);
    c.beginPath(); c.arc(W / 2, 540, 300, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(st.hold / 1.5, 0, 1)); c.strokeStyle = '#3ddc97'; c.lineWidth = 12; c.stroke();
    label(c, ok ? 'Hold it…' : 'Match the ghost', W / 2, 850, 36, ok ? '#3ddc97' : '#fff');
  },
};

export const flip = {
  id: 'flip', name: 'Face up, face down', group: 'Turning', hold: 'any',
  how: 'Screen up: the burglar creeps forward. Flip the phone face down: he hides. Do not get caught in the light.',
  init: () => ({ x: 120, hidden: false, light: 0, caught: 0, loot: 0, up: 1 }),
  step(st, inp, dt, api) {
    const r = read(inp);
    st.up = faceUp(r.o);
    const was = st.hidden; st.hidden = st.up < -0.3;
    if (was !== st.hidden) api.buzz(20);
    st.light += dt;
    const beam = W / 2 + Math.sin(st.light * 0.9) * 620;
    st.beam = beam;
    if (st.caught > 0) { st.caught -= dt; if (st.caught <= 0) st.x = 120; }
    else {
      if (!st.hidden && st.up > 0.3) st.x += 150 * dt;
      if (!st.hidden && Math.abs(beam - st.x) < 110) { st.caught = 1.5; api.buzz(300); }
      if (st.x > W - 220) { st.loot++; st.x = 120; api.buzz([40, 40, 40]); }
    }
    return { nums: [['Facing', st.up > 0.3 ? 'up' : st.up < -0.3 ? 'down' : 'sideways'], ['Up-ness', f1(st.up)], ['Beta', `${f0(r.o[1])}°`], ['Gamma', `${f0(r.o[2])}°`], ['Loot', `${st.loot}`]], graph: (st.up + 1) / 2 };
  },
  draw(c, st, t) {
    sky(c, '#0d1330', '#1b2350');
    circle(c, 1380, 280, 50, '#f3f0d8'); circle(c, 1362, 268, 46, '#0d1330');
    c.fillStyle = '#2a3158'; c.fillRect(0, 690, W, 210); for (let x = 0; x < W; x += 130) { rr(c, x + 14, 520 - ((x * 7) % 90), 100, 180 + ((x * 7) % 90), 6, '#161c3d'); for (let k = 0; k < 4; k++) rr(c, x + 30 + (k % 2) * 42, 550 + Math.floor(k / 2) * 50 - ((x * 7) % 90) + 30, 24, 30, 3, (x + k) % 3 ? '#ffd98a' : '#0d1330'); }
    rr(c, W - 200, 520, 150, 170, 12, '#6b7280'); circle(c, W - 125, 605, 34, '#3a3f4d', '#ffd75e', 6); label(c, '$', W - 125, 607, 36, '#ffd75e');
    const g = c.createLinearGradient(0, 180, 0, 700); g.addColorStop(0, 'rgba(255,240,170,.75)'); g.addColorStop(1, 'rgba(255,240,170,.12)');
    c.fillStyle = g; c.beginPath(); c.moveTo(st.beam - 16, 180); c.lineTo(st.beam + 16, 180); c.lineTo(st.beam + 130, 700); c.lineTo(st.beam - 130, 700); c.fill();
    rr(c, st.beam - 30, 150, 60, 36, 8, '#3a3f4d');
    const x = st.x, y = 690;
    if (st.hidden) { rr(c, x - 44, y - 78, 88, 78, 6, '#a9743a'); line(c, x - 44, y - 40, x + 44, y - 40, '#7a4f22', 4); circle(c, x - 12, y - 56, 5, '#fff'); circle(c, x + 12, y - 56, 5, '#fff'); }
    else {
      const bob = Math.sin(t * 10) * 4 * (st.up > 0.3 ? 1 : 0);
      rr(c, x - 22, y - 86 + bob, 44, 60, 14, '#14122b'); for (let i = 0; i < 3; i++) c.fillStyle = '#f5f0e6', c.fillRect(x - 22, y - 76 + bob + i * 16, 44, 7);
      circle(c, x, y - 104 + bob, 22, '#f0d2b0'); rr(c, x - 22, y - 112 + bob, 44, 12, 4, '#14122b'); circle(c, x - 8, y - 106 + bob, 3, '#fff'); circle(c, x + 8, y - 106 + bob, 3, '#fff');
      rr(c, x - 44, y - 70 + bob, 26, 34, 8, '#8f6b3a'); line(c, x - 12, y - 26, x - 16 - bob, y, '#14122b', 10); line(c, x + 12, y - 26, x + 16 + bob, y, '#14122b', 10);
    }
    if (st.caught > 0) label(c, 'Caught!', W / 2, 420, 90, '#ff5d5d');
  },
};
