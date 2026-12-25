// Playground stations for touch, and for the other things a phone can sense or do:
// hear, see colour, know north, buzz, and show something only its owner can see.
import { W, H } from '../../js/kit.js';
import { TAU, clamp, lerp, rnd, wrapDeg, f1, f0, read, sky, rr, circle, line, label, hills, cloud, meter } from './lab.js';

const DEG = Math.PI / 180;

export const touch = {
  id: 'touch', name: 'Touch', group: 'Touch', hold: 'any', surface: 'Draw, swipe, pinch and twist here',
  how: 'Draw with one finger, swipe, or use two fingers to pinch and twist the star.',
  init: () => ({ strokes: [], cur: null, fingers: 0, swipe: '', speed: 0, scale: 1, rot: 0, pinch: null, prev: null }),
  step(st, inp, dt, api) {
    const r = read(inp), t = r.t;
    st.fingers = t.length;
    if (api.hit('clear')) st.strokes = [];
    if (t.length === 1) {
      const p = [t[0][0], t[0][1]];
      if (!st.cur) { st.cur = { pts: [p], from: p }; st.strokes.push(st.cur.pts); if (st.strokes.length > 14) st.strokes.shift(); }
      else { const last = st.cur.pts[st.cur.pts.length - 1], d = Math.hypot(p[0] - last[0], p[1] - last[1]); st.speed = lerp(st.speed, d / Math.max(dt, 0.001), 0.3); if (d > 0.004 && st.cur.pts.length < 200) st.cur.pts.push(p); }
    } else {
      if (st.cur && t.length === 0) {
        // A stroke just ended: was it a swipe, and which way?
        const a = st.cur.from, b = st.cur.pts[st.cur.pts.length - 1], dx = b[0] - a[0], dy = b[1] - a[1];
        if (Math.hypot(dx, dy) > 0.18 && st.cur.pts.length < 40) st.swipe = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
      }
      st.cur = null; st.speed = lerp(st.speed, 0, 0.2);
    }
    if (t.length >= 2) {
      const d = Math.hypot(t[1][0] - t[0][0], t[1][1] - t[0][1]), a = Math.atan2(t[1][1] - t[0][1], t[1][0] - t[0][0]);
      if (st.pinch) { st.scale = clamp(st.scale * (d / Math.max(0.01, st.pinch.d)), 0.3, 4); st.rot += wrapDeg((a - st.pinch.a) / DEG) * DEG; }
      st.pinch = { d, a };
    } else st.pinch = null;
    return { nums: [['Fingers', `${st.fingers}`], ['X', t[0] ? `${f0(t[0][0] * 100)}%` : '–'], ['Y', t[0] ? `${f0(t[0][1] * 100)}%` : '–'], ['Speed', f1(st.speed)], ['Last swipe', st.swipe || '–'], ['Pinch', `${f1(st.scale)}×`], ['Twist', `${f0(st.rot / DEG)}°`]], graph: clamp(st.speed / 3, 0, 1) };
  },
  draw(c, st, t) {
    sky(c, '#20362c', '#16261f');
    rr(c, 140, 200, W - 280, 650, 20, '#7a4f22'); rr(c, 164, 224, W - 328, 602, 8, '#234a3a');
    const X = (v) => 164 + v * (W - 328), Y = (v) => 224 + v * 602;
    c.lineJoin = 'round';
    for (const s of st.strokes) { c.beginPath(); s.forEach((p, i) => (i ? c.lineTo(X(p[0]), Y(p[1])) : c.moveTo(X(p[0]), Y(p[1])))); c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 9; c.lineCap = 'round'; c.stroke(); }
    c.save(); c.translate(W / 2, 525); c.rotate(st.rot); c.scale(st.scale, st.scale);
    c.fillStyle = 'rgba(255,215,94,.9)'; c.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU - Math.PI / 2, rad = i % 2 ? 34 : 80; c.lineTo(Math.cos(a) * rad, Math.sin(a) * rad); } c.fill();
    c.restore();
    for (const p of (st.pinch ? [] : [])) circle(c, X(p[0]), Y(p[1]), 20, '#fff');
    if (st.swipe) { const d = { left: Math.PI, right: 0, up: -Math.PI / 2, down: Math.PI / 2 }[st.swipe]; c.save(); c.translate(1300, 720); c.rotate(d); c.fillStyle = '#ff8fc7'; c.beginPath(); c.moveTo(-50, -14); c.lineTo(14, -14); c.lineTo(14, -36); c.lineTo(60, 0); c.lineTo(14, 36); c.lineTo(14, 14); c.lineTo(-50, 14); c.fill(); c.restore(); }
    rr(c, 164, 826, W - 328, 16, 4, '#5c3a1c'); rr(c, 300, 814, 90, 22, 4, '#fff'); rr(c, 420, 814, 60, 22, 4, '#ffd75e');
  },
  touches(st, inp) { return read(inp).t; },
  buttons: [{ id: 'clear', label: 'Wipe', small: true }],
};

export const sling = {
  id: 'sling', name: 'Slingshot', group: 'Touch', hold: 'any', surface: 'Drag back here, then let go',
  how: 'Drag back on the phone to pull the sling, and let go to knock the tins off the wall.',
  init: () => ({ pull: null, start: null, shot: null, tins: [], hits: 0, shots: 0, ang: 0, pow: 0 }),
  step(st, inp, dt, api) {
    const t = read(inp).t;
    if (!st.tins.length) st.tins = Array.from({ length: 5 }, (_, i) => ({ x: 980 + i * 100, y: 560, vx: 0, vy: 0, a: 0, hit: false }));
    if (t.length) {
      if (!st.start) st.start = [t[0][0], t[0][1]];
      // Pulling down and back on the phone aims up and forward on the screen.
      const dx = (t[0][0] - st.start[0]), dy = (t[0][1] - st.start[1]);
      st.pull = [clamp(-dx * 520 + dy * 60, -40, 300), clamp(dy * 420, -40, 300)];
      st.pow = clamp(Math.hypot(st.pull[0], st.pull[1]) / 300, 0, 1); st.ang = Math.atan2(st.pull[1], st.pull[0]) / DEG;
    } else if (st.pull) {
      if (st.pow > 0.12 && !st.shot) { st.shot = { x: 300 - st.pull[0], y: 600 + st.pull[1], vx: st.pull[0] * 6.2, vy: -st.pull[1] * 6.2 }; st.shots++; api.buzz(30); }
      st.pull = null; st.start = null;
    }
    const s = st.shot;
    if (s) {
      s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 1300 * dt;
      for (const k of st.tins) if (!k.hit && Math.abs(s.x - k.x) < 44 && Math.abs(s.y - (k.y - 50)) < 60) { k.hit = true; k.vx = s.vx * 0.5 + rnd(-80, 80); k.vy = -300 + s.vy * 0.3; st.hits++; api.buzz(50); s.vx *= 0.6; }
      if (s.y > 900 || s.x > W + 100) st.shot = null;
    }
    for (const k of st.tins) if (k.hit) { k.x += k.vx * dt; k.y += k.vy * dt; k.vy += 1500 * dt; k.a += dt * 9; }
    if (st.tins.every((k) => k.hit && k.y > 1000)) st.tins = [];
    return { nums: [['Pull', `${f0(st.pow * 100)}%`], ['Angle', `${f0(st.ang)}°`], ['Finger x', t[0] ? `${f0(t[0][0] * 100)}%` : '–'], ['Finger y', t[0] ? `${f0(t[0][1] * 100)}%` : '–'], ['Tins down', `${st.hits}`], ['Shots', `${st.shots}`]], graph: st.pow };
  },
  draw(c, st, t) {
    sky(c, '#9fd8ff', '#ffe9c0'); cloud(c, 500, 270); cloud(c, 1200, 240, 1.1); hills(c, 720, '#8fc97a', 30); rr(c, 0, 760, W, 140, 0, '#6fae5a');
    rr(c, 900, 560, 560, 200, 6, '#b5683c'); for (let r = 0; r < 4; r++) for (let i = 0; i < 8; i++) { c.strokeStyle = 'rgba(0,0,0,.2)'; c.lineWidth = 3; c.strokeRect(900 + i * 70 + (r % 2) * 35 - 35, 560 + r * 50, 70, 50); }
    for (const k of st.tins) { c.save(); c.translate(k.x, k.y - 50); c.rotate(k.a); rr(c, -30, -50, 60, 100, 6, '#c0c6d0'); rr(c, -30, -20, 60, 40, 0, '#e0463c'); label(c, '★', 0, 2, 26, '#fff'); c.restore(); }
    const bx = 300, by = 600;
    line(c, bx, 760, bx, by + 60, '#7a4f22', 22); line(c, bx, by + 60, bx - 50, by - 30, '#7a4f22', 16); line(c, bx, by + 60, bx + 50, by - 30, '#7a4f22', 16);
    const px = st.pull ? bx - st.pull[0] : bx, py = st.pull ? by + st.pull[1] : by;
    line(c, bx - 50, by - 30, px, py, '#14122b', 6); line(c, bx + 50, by - 30, px, py, '#14122b', 6);
    if (st.pull) {
      circle(c, px, py, 18, '#6b7280');
      let x = px, y = py, vx = st.pull[0] * 6.2, vy = -st.pull[1] * 6.2;
      for (let i = 0; i < 22; i++) { x += vx * 0.05; y += vy * 0.05; vy += 1300 * 0.05; if (i % 2) circle(c, x, y, 6, 'rgba(255,255,255,.75)'); }
    }
    if (st.shot) circle(c, st.shot.x, st.shot.y, 18, '#6b7280');
  },
};

export const mic = {
  id: 'mic', name: 'Blow', group: 'Other senses', hold: 'any', ask: ['mic'],
  how: 'Turn on the microphone, then blow at the bottom of your phone to put the candles out. A shout works too.',
  tune: { name: 'Counts from', min: 10, max: 80, step: 10, def: 30, unit: '%' },
  init: () => ({ lit: [1, 1, 1, 1, 1, 1, 1], peak: 0, cakes: 0, wait: 0 }),
  step(st, inp, dt, api) {
    const r = read(inp), lv = r.mic ?? 0;
    st.lv = lv; st.on = r.mic != null; st.peak = Math.max(st.peak * (1 - dt * 0.4), lv);
    if (st.wait > 0) { st.wait -= dt; if (st.wait <= 0) st.lit = st.lit.map(() => 1); }
    else if (lv * 100 > api.tune) {
      // Harder blowing puts flames out faster, from the middle outwards.
      const order = [3, 2, 4, 1, 5, 0, 6], i = order.find((k) => st.lit[k] > 0);
      if (i != null) { st.lit[i] = Math.max(0, st.lit[i] - dt * (2 + lv * 8)); if (st.lit[i] === 0) api.buzz(15); }
      if (st.lit.every((v) => v === 0)) { st.cakes++; st.wait = 2; api.buzz([40, 40, 120]); }
    }
    return { nums: [['Loudness', st.on ? `${f0(lv * 100)}%` : 'off'], ['Peak', `${f0(st.peak * 100)}%`], ['Candles lit', `${st.lit.filter((v) => v > 0).length}`], ['Cakes', `${st.cakes}`]], graph: lv, mark: api.tune / 100 };
  },
  draw(c, st, t, tune) {
    sky(c, '#4a2a5c', '#24132e');
    for (let i = 0; i < 30; i++) circle(c, (i * 331) % W, 200 + ((i * 197) % 500), 5, ['#ffd75e', '#ff8fc7', '#4da3ff', '#3ddc97'][i % 4] + '88');
    const cx = W / 2, by = 800;
    c.fillStyle = '#e9edf5'; c.beginPath(); c.ellipse(cx, by, 420, 46, 0, 0, TAU); c.fill();
    rr(c, cx - 330, by - 200, 660, 200, 30, '#f7c6d9'); rr(c, cx - 330, by - 200, 660, 60, 30, '#fff3f8');
    for (let i = 0; i < 9; i++) { c.fillStyle = '#fff3f8'; c.beginPath(); c.arc(cx - 300 + i * 75, by - 140, 34, 0, Math.PI); c.fill(); circle(c, cx - 300 + i * 75, by - 60, 12, '#e0463c'); }
    const blow = (st.lv || 0);
    st.lit.forEach((v, i) => {
      const x = cx - 270 + i * 90, y = by - 200;
      rr(c, x - 9, y - 90, 18, 90, 5, ['#4da3ff', '#ffd75e', '#3ddc97'][i % 3]); line(c, x, y - 90, x, y - 104, '#14122b', 3);
      if (v > 0) {
        const lean = blow * 40, h = 46 * v + Math.sin(t * 20 + i) * 4;
        const g = c.createRadialGradient(x + lean * 0.5, y - 118, 2, x + lean * 0.5, y - 118, 70); g.addColorStop(0, 'rgba(255,220,120,.5)'); g.addColorStop(1, 'rgba(255,220,120,0)'); c.fillStyle = g; c.fillRect(x - 80, y - 200, 160, 160);
        c.fillStyle = '#ffb03a'; c.beginPath(); c.moveTo(x - 12, y - 104); c.quadraticCurveTo(x - 14 + lean, y - 104 - h * 0.6, x + lean, y - 104 - h); c.quadraticCurveTo(x + 14 + lean, y - 104 - h * 0.6, x + 12, y - 104); c.fill();
        c.fillStyle = '#fff3c0'; c.beginPath(); c.ellipse(x + lean * 0.3, y - 112, 5, 10 * v, 0, 0, TAU); c.fill();
      } else for (let k = 0; k < 3; k++) circle(c, x + Math.sin(t * 3 + k) * 8, y - 120 - ((t * 40 + k * 30) % 90), 7 + k * 2, 'rgba(220,220,230,.25)');
    });
    rr(c, 150, 300, 60, 440, 30, 'rgba(0,0,0,.4)'); rr(c, 158, 732 - 424 * clamp(blow, 0, 1), 44, 424 * clamp(blow, 0, 1) + 0.1, 22, blow * 100 > tune ? '#3ddc97' : '#4da3ff'); c.fillStyle = '#fff'; c.fillRect(140, 732 - 424 * (tune / 100), 80, 4);
    if (!st.on) label(c, 'Tap "Turn on the microphone" on your phone', cx, 300, 40, '#fff');
    else if (st.wait > 0) label(c, 'Happy birthday!', cx, 300, 70, '#ffd75e');
  },
};

export const camera = {
  id: 'camera', name: 'Camera colour', group: 'Other senses', hold: 'any', ask: ['cam'],
  how: 'Turn on the camera and point the back of the phone at coloured things. Cover the lens to bring the night.',
  init: () => ({ rgb: [120, 200, 120], lum: 0.5, on: false, found: 0, want: 0 }),
  step(st, inp, dt, api) {
    const r = read(inp);
    st.on = !!r.cam;
    if (r.cam) { for (let i = 0; i < 3; i++) st.rgb[i] = lerp(st.rgb[i], r.cam[i], Math.min(1, dt * 6)); }
    const [R, G, B] = st.rgb; st.lum = (0.3 * R + 0.59 * G + 0.11 * B) / 255;
    const mx = Math.max(R, G, B), mn = Math.min(R, G, B), sat = mx ? (mx - mn) / mx : 0;
    let hue = 0; if (mx !== mn) { hue = mx === R ? ((G - B) / (mx - mn)) % 6 : mx === G ? (B - R) / (mx - mn) + 2 : (R - G) / (mx - mn) + 4; hue = (hue * 60 + 360) % 360; }
    st.hue = hue; st.sat = sat;
    const names = ['red', 'yellow', 'green', 'blue'], targets = [0, 55, 120, 225];
    st.name = st.lum < 0.12 ? 'dark' : sat < 0.25 ? (st.lum > 0.7 ? 'white' : 'grey') : names[targets.map((h) => Math.abs(wrapDeg(hue - h))).reduce((b, v, i, a) => (v < a[b] ? i : b), 0)];
    if (st.name === names[st.want]) { st.hold = (st.hold || 0) + dt; if (st.hold > 0.8) { st.found++; st.hold = 0; st.want = (st.want + 1 + Math.floor(Math.random() * 3)) % 4; api.buzz(40); } } else st.hold = 0;
    st.wantName = names[st.want];
    return { nums: [['Red', f0(R)], ['Green', f0(G)], ['Blue', f0(B)], ['Brightness', `${f0(st.lum * 100)}%`], ['Looks', st.on ? st.name : 'off'], ['Find', st.wantName], ['Found', `${st.found}`]], graph: st.lum };
  },
  draw(c, st, t) {
    const night = clamp(1 - st.lum * 2.2, 0, 1), col = `rgb(${st.rgb.map(Math.round).join(',')})`;
    sky(c, '#8fd8ff', '#d9f6c0');
    c.fillStyle = `rgba(8,10,40,${night * 0.88})`; c.fillRect(0, 0, W, H);
    if (night > 0.3) { for (let i = 0; i < 50; i++) circle(c, (i * 373) % W, 180 + ((i * 151) % 400), 2 + (i % 3), `rgba(255,255,255,${night * (0.5 + 0.5 * Math.sin(t * 2 + i))})`); circle(c, 1320, 300, 60, `rgba(243,240,216,${night})`); }
    else circle(c, 1320, 300, 70, `rgba(255,236,150,${1 - night})`);
    // A branch, some leaves, and a chameleon that takes the colour the camera sees.
    c.strokeStyle = '#6b4a2a'; c.lineWidth = 34; c.lineCap = 'round'; c.beginPath(); c.moveTo(-20, 760); c.quadraticCurveTo(700, 640, W + 20, 720); c.stroke();
    for (let i = 0; i < 9; i++) { c.save(); c.translate(120 + i * 180, 700 - Math.sin(i * 1.7) * 30); c.rotate(-0.8 + (i % 3) * 0.5); c.fillStyle = i % 2 ? '#3f8f4a' : '#57a85a'; c.beginPath(); c.ellipse(0, -50, 22, 56, 0, 0, TAU); c.fill(); c.restore(); }
    const x = 760, y = 590;
    c.fillStyle = col; c.strokeStyle = 'rgba(0,0,0,.3)'; c.lineWidth = 5;
    c.beginPath(); c.ellipse(x, y, 210, 96, -0.06, 0, TAU); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(x + 150, y - 60); c.quadraticCurveTo(x + 330, y - 150, x + 340, y - 10); c.quadraticCurveTo(x + 330, y + 70, x + 170, y + 50); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(x + 230, y - 96); c.lineTo(x + 280, y - 180); c.lineTo(x + 320, y - 84); c.fill();
    c.beginPath(); c.lineWidth = 44; c.strokeStyle = col; c.arc(x - 250, y + 20, 70, -0.3, Math.PI * 1.5); c.stroke(); c.lineWidth = 5;
    for (const lx of [-90, 60]) { line(c, x + lx, y + 70, x + lx - 10, y + 130, col, 26); }
    c.fillStyle = 'rgba(255,255,255,.2)'; for (let i = 0; i < 9; i++) circle(c, x - 120 + i * 34, y - 20 + Math.sin(i) * 26, 12, 'rgba(255,255,255,.2)');
    circle(c, x + 270, y - 40, 34, '#fff', 'rgba(0,0,0,.3)'); circle(c, x + 270 + Math.cos(t) * 12, y - 40 + Math.sin(t * 1.3) * 10, 13, '#14122b');
    line(c, x + 320, y + 20, x + 350, y + 26, 'rgba(0,0,0,.4)', 4);
    rr(c, 1240, 470, 250, 250, 24, 'rgba(0,0,0,.4)'); rr(c, 1265, 495, 200, 130, 14, col); label(c, st.on ? st.name || '' : 'camera off', 1365, 670, 30, '#fff');
    const sw = { red: '#e0463c', yellow: '#ffd75e', green: '#3ddc97', blue: '#4da3ff' }[st.wantName];
    rr(c, 110, 470, 250, 250, 24, 'rgba(0,0,0,.4)'); label(c, 'find something', 235, 505, 24, '#fff'); circle(c, 235, 600, 60, sw); label(c, st.wantName || '', 235, 690, 30, '#fff');
    if (st.hold > 0) meter(c, 135, 730, 200, 14, st.hold / 0.8, '#3ddc97');
    if (!st.on) label(c, 'Tap "Turn on the camera" on your phone', W / 2, 300, 40, '#fff');
  },
};

export const compass = {
  id: 'compass', name: 'Compass', group: 'Other senses', hold: 'flat',
  how: 'Hold the phone flat and turn yourself round. Sweep the lighthouse beam onto each ship to guide it in.',
  init: () => ({ ships: [], saved: 0, hd: 0, last: null, rel: 0, src: '' }),
  step(st, inp, dt, api) {
    const r = read(inp);
    // True north from the compass when the phone has one; otherwise turning measured from where you started.
    if (r.h != null) { st.hd = r.h; st.src = 'compass'; }
    else { if (st.last != null) st.rel = (st.rel - wrapDeg(r.o[0] - st.last) + 360) % 360; st.last = r.o[0]; st.hd = st.rel; st.src = 'gyro only'; }
    while (st.ships.length < 3) st.ships.push({ id: Math.random(), b: rnd(0, 360), d: rnd(0.75, 1), lit: 0 });
    for (const s of [...st.ships]) {
      const on = Math.abs(wrapDeg(st.hd - s.b)) < 12;
      s.lit = on ? s.lit + dt : Math.max(0, s.lit - dt);
      if (on) s.d -= dt * 0.22;
      if (s.d < 0.2) { st.ships.splice(st.ships.indexOf(s), 1); st.saved++; api.buzz(60); }
    }
    const pts = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    return { nums: [['Heading', `${f0(st.hd)}°`], ['Facing', pts[Math.round(st.hd / 45) % 8]], ['From', st.src], ['Alpha', `${f0(r.o[0])}°`], ['Ships home', `${st.saved}`]], graph: st.hd / 360 };
  },
  draw(c, st, t) {
    sky(c, '#0f2a4a', '#0a1c33');
    const cx = W / 2, cy = 545, R = 330;
    for (let i = 0; i < 26; i++) { const a = i * 2.4, d = 120 + ((i * 97) % 480); c.beginPath(); c.arc(cx + Math.cos(a) * d * 1.9, cy + Math.sin(a) * d * 0.9, 26, 0.2, Math.PI - 0.2); c.strokeStyle = 'rgba(255,255,255,.12)'; c.lineWidth = 3; c.stroke(); }
    circle(c, cx, cy, R, null, 'rgba(255,255,255,.15)', 3); circle(c, cx, cy, R * 0.55, null, 'rgba(255,255,255,.1)', 2);
    ['N', 'E', 'S', 'W'].forEach((n, i) => { const a = i * 90 * DEG - Math.PI / 2; label(c, n, cx + Math.cos(a) * (R + 34), cy + Math.sin(a) * (R + 34), 34, n === 'N' ? '#ff5d5d' : '#fff'); });
    const a = st.hd * DEG - Math.PI / 2;
    const g = c.createRadialGradient(cx, cy, 20, cx, cy, R + 60); g.addColorStop(0, 'rgba(255,240,170,.8)'); g.addColorStop(1, 'rgba(255,240,170,0)');
    c.fillStyle = g; c.beginPath(); c.moveTo(cx, cy); c.arc(cx, cy, R + 60, a - 0.21, a + 0.21); c.fill();
    for (const s of st.ships) {
      const sa = s.b * DEG - Math.PI / 2, x = cx + Math.cos(sa) * R * s.d, y = cy + Math.sin(sa) * R * s.d;
      c.save(); c.translate(x, y + Math.sin(t * 2 + s.b) * 4); c.rotate(sa + Math.PI);
      c.fillStyle = s.lit > 0 ? '#fff3c0' : '#8fa6c0'; c.beginPath(); c.moveTo(30, 0); c.lineTo(-20, -16); c.lineTo(-26, 0); c.lineTo(-20, 16); c.fill(); rr(c, -12, -7, 20, 14, 3, s.lit > 0 ? '#e0463c' : '#5a6f8a');
      c.restore();
    }
    circle(c, cx, cy, 60, '#5a6f5a'); circle(c, cx, cy, 40, '#e9edf5'); circle(c, cx, cy, 26, '#e0463c'); circle(c, cx, cy, 12, '#fff3c0');
    label(c, `${f0(st.hd)}°`, 220, 480, 110, '#fff3c0'); label(c, st.src, 220, 560, 26, '#fff');
  },
};

const PATTERNS = { tick: 15, buzz: 250, beat: [60, 90, 60, 500, 60, 90, 60], sos: [70, 70, 70, 70, 70, 200, 200, 70, 200, 70, 200, 200, 70, 70, 70, 70, 70] };

export const buzz = {
  id: 'buzz', name: 'Vibration', group: 'Phone as output', hold: 'any',
  how: 'Tap a button to feel that pattern in your hand. iPhones do not let a web page vibrate; the screen flashes instead.',
  init: () => ({ wave: [], left: 0, name: '', n: 0, can: false }),
  step(st, inp, dt, api) {
    st.can = read(inp).vib;
    for (const k in PATTERNS) if (api.hit(k)) { const p = PATTERNS[k]; api.buzz(p); st.wave = Array.isArray(p) ? [...p] : [p]; st.t = 0; st.name = k; st.n++; }
    st.t = (st.t || 0) + dt * 1000;
    let acc = 0, on = false; st.wave.forEach((d, i) => { if (st.t >= acc && st.t < acc + d && i % 2 === 0) on = true; acc += d; });
    st.on = on; st.total = acc;
    return { nums: [['This phone can buzz', st.can ? 'yes' : 'no'], ['Pattern', st.name || '–'], ['Length', st.total ? `${st.total} ms` : '–'], ['Now', on ? 'buzzing' : 'quiet'], ['Sent', `${st.n}`]], graph: on ? 1 : 0 };
  },
  draw(c, st, t) {
    sky(c, '#1f2340', '#11142a');
    const cx = W / 2, cy = 540, sh = st.on ? 8 : 0;
    for (let i = 1; i <= 3; i++) if (st.on) for (const sgn of [-1, 1]) { c.beginPath(); c.arc(cx + sgn * 150, cy, 60 + i * 40 + ((t * 200) % 40), sgn > 0 ? -0.7 : Math.PI - 0.7, sgn > 0 ? 0.7 : Math.PI + 0.7); c.strokeStyle = `rgba(255,215,94,${0.8 - i * 0.2})`; c.lineWidth = 8; c.stroke(); }
    c.save(); c.translate(cx + Math.sin(t * 90) * sh, cy + Math.cos(t * 70) * sh * 0.4); c.rotate(Math.sin(t * 80) * sh * 0.004);
    rr(c, -130, -240, 260, 480, 40, '#2a2f4a'); rr(c, -114, -214, 228, 428, 26, st.on ? '#ffd75e' : '#3a4066'); rr(c, -40, -232, 80, 12, 6, '#11142a');
    label(c, st.on ? 'bzzz' : '', 0, 0, 60, '#14122b');
    c.restore();
    if (st.wave.length) { let x = 300; const k = 1000 / Math.max(600, st.total); rr(c, 280, 790, 1040, 70, 16, 'rgba(0,0,0,.4)'); st.wave.forEach((d, i) => { if (i % 2 === 0) rr(c, x, 805, Math.max(6, d * k), 40, 6, '#ffd75e'); x += d * k; }); c.fillStyle = '#fff'; c.fillRect(300 + Math.min(st.t, st.total) * k, 796, 4, 58); }
  },
  buttons: [{ id: 'tick', label: 'Tick' }, { id: 'buzz', label: 'Buzz' }, { id: 'beat', label: 'Heartbeat' }, { id: 'sos', label: 'SOS' }],
};

export const secret = {
  id: 'secret', name: 'Second screen', group: 'Phone as output', hold: 'any',
  how: 'Your phone shows what the big screen hides. Only you know which cup the gem is under: pick it.',
  init: () => ({ gem: Math.floor(Math.random() * 3), pick: -1, show: 0, right: 0, wrong: 0, shuffle: 0 }),
  step(st, inp, dt, api) {
    if (st.show > 0) { st.show -= dt; if (st.show <= 0) { st.pick = -1; st.gem = Math.floor(Math.random() * 3); st.shuffle = 0.8; } }
    else {
      st.shuffle = Math.max(0, st.shuffle - dt);
      ['left', 'mid', 'right'].forEach((id, i) => { if (api.hit(id)) { st.pick = i; st.show = 1.6; if (i === st.gem) { st.right++; api.buzz(60); } else { st.wrong++; api.buzz([30, 40, 30]); } } });
    }
    const where = ['left', 'middle', 'right'][st.gem];
    return { nums: [['The screen shows', 'three cups'], ['The phone shows', 'where the gem is'], ['Right', `${st.right}`], ['Wrong', `${st.wrong}`]], graph: st.right / Math.max(1, st.right + st.wrong),
      title: st.show > 0 ? (st.pick === st.gem ? 'Got it!' : 'Wrong cup') : `💎 ${where}`, text: 'Only your phone shows this.', bg: st.show > 0 ? (st.pick === st.gem ? '#1f8f5a' : '#b0483a') : '#5b3fa8' };
  },
  draw(c, st, t) {
    sky(c, '#5a2a2a', '#2a1414');
    rr(c, 150, 660, W - 300, 60, 16, '#8a5a2c'); rr(c, 190, 720, 40, 180, 6, '#6b4424'); rr(c, W - 230, 720, 40, 180, 6, '#6b4424');
    for (let i = 0; i < 3; i++) {
      const x = W / 2 + (i - 1) * 330 + (st.shuffle > 0 ? Math.sin(t * 30 + i * 2) * 60 * st.shuffle : 0), lift = st.show > 0 && (i === st.pick || i === st.gem) ? 150 : 0;
      if (st.show > 0 && i === st.gem) { c.fillStyle = '#7df0ff'; c.beginPath(); c.moveTo(x, 600); c.lineTo(x - 40, 640); c.lineTo(x, 664); c.lineTo(x + 40, 640); c.fill(); c.fillStyle = '#c9f6ff'; c.beginPath(); c.moveTo(x, 600); c.lineTo(x - 14, 640); c.lineTo(x + 14, 640); c.fill(); }
      c.fillStyle = '#e0463c'; c.beginPath(); c.moveTo(x - 110, 664 - lift); c.lineTo(x - 76, 430 - lift); c.lineTo(x + 76, 430 - lift); c.lineTo(x + 110, 664 - lift); c.fill();
      rr(c, x - 116, 644 - lift, 232, 22, 8, '#b0352c'); c.fillStyle = 'rgba(255,255,255,.2)'; c.fillRect(x - 60, 446 - lift, 22, 190);
      label(c, ['left', 'middle', 'right'][i], x, 780, 30, '#fff');
    }
    label(c, st.show > 0 ? (st.pick === st.gem ? 'Got it!' : 'Wrong cup') : 'Nobody watching this screen can tell. Look at your phone.', W / 2, 300, 40, '#fff');
  },
  buttons: [{ id: 'left', label: 'Left' }, { id: 'mid', label: 'Middle' }, { id: 'right', label: 'Right' }],
};
