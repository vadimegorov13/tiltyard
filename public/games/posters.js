// A poster for each game: a small moving picture for the game browser. Each is drawn into a
// box w by h, and animates gently with t so the chosen game feels alive.
import { buddy } from '../js/kit.js';

const TAU = Math.PI * 2;
const grad = (c, h, a, b) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, a); g.addColorStop(1, b); return g; };
const disc = (c, x, y, r, col) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, Math.max(0, r), 0, TAU); c.fill(); };
const stars = (c, w, h, t, n = 40) => { for (let i = 0; i < n; i++) disc(c, (i * 397) % w, (i * 211) % (h * 0.7), (1 + (i % 3)) * (w / 900), `rgba(255,255,255,${0.3 + 0.3 * Math.sin(t * 1.5 + i)})`); };
const hill = (c, w, h, y, col, k = 0.006, amp = 0.06, ph = 0) => { c.fillStyle = col; c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w; x += w / 40) c.lineTo(x, y + Math.sin(x * k * (900 / w) + ph) * h * amp); c.lineTo(w, h); c.fill(); };

export const POSTERS = {
  nightshift(c, w, h, t) {
    c.fillStyle = grad(c, h, '#16303a', '#0d1620'); c.fillRect(0, 0, w, h);
    const s = h / 300, beat = (t * 2) % 4, pulse = 1 - ((t * 2) % 1);
    // Big cogs turning in time.
    for (const [x, y, r, dir, col] of [[0.86, 0.3, 0.3, 1, '#24505c'], [0.66, 0.16, 0.16, -1, '#2c6270'], [0.12, 0.24, 0.2, -1, '#24505c']]) {
      c.save(); c.translate(w * x, h * y); c.rotate(dir * t * 0.7); c.fillStyle = col;
      for (let k = 0; k < 10; k++) { c.rotate(Math.PI / 5); c.fillRect(-h * r * 0.14, -h * r * 1.16, h * r * 0.28, h * r * 0.3); }
      c.beginPath(); c.arc(0, 0, h * r, 0, TAU); c.fill(); c.fillStyle = '#16303a'; c.beginPath(); c.arc(0, 0, h * r * 0.3, 0, TAU); c.fill(); c.restore();
    }
    // The line, with crates riding it.
    c.fillStyle = '#0a1118'; c.fillRect(0, h * 0.8, w, h * 0.2); c.fillStyle = '#3a4a55'; c.fillRect(0, h * 0.76, w, h * 0.06);
    for (let i = 0; i < 6; i++) { const x = ((i * 0.22 + t * 0.12) % 1.3) * w - w * 0.15; c.fillStyle = ['#ffc145', '#4da3ff', '#ff8fc7'][i % 3]; c.beginPath(); c.roundRect(x, h * 0.6, h * 0.16, h * 0.16, h * 0.02); c.fill(); }
    // The crew, each at something different, bouncing on the beat.
    [['#ff5d5d', 0.3, 0, -0.3], ['#3ddc97', 0.48, 3, 0], ['#4da3ff', 0.66, 2, 0.3]].forEach(([col, x, k, lean], i) => buddy(c, w * x, h * 0.97 - (Math.floor(beat) % 3 === i ? pulse * h * 0.05 : 0), s * 1.15, col, { kind: k, mood: i === 1 ? 'strain' : 'happy', lean: lean * pulse * 0.5 }));
    for (let i = 0; i < 4; i++) disc(c, w * 0.4 + i * h * 0.13, h * 0.12, h * (Math.floor(beat) === i ? 0.045 + pulse * 0.015 : 0.034), Math.floor(beat) === i ? '#ffd75e' : 'rgba(255,255,255,.2)');
  },
  spellroad(c, w, h, t) {
    c.fillStyle = grad(c, h, '#3a2a6b', '#f08a5d'); c.fillRect(0, 0, w, h);
    disc(c, w * 0.72, h * 0.42, h * 0.16, '#ffe2a6'); stars(c, w, h, t, 26);
    hill(c, w, h, h * 0.66, '#5a3f7a', 0.005, 0.07, 1); hill(c, w, h, h * 0.78, '#2f6b3a', 0.008, 0.04, 2);
    c.fillStyle = '#c9a56b'; c.beginPath(); c.moveTo(w * 0.36, h); c.quadraticCurveTo(w * 0.5, h * 0.8, w * 0.62, h * 0.72); c.lineTo(w * 0.7, h * 0.72); c.quadraticCurveTo(w * 0.62, h * 0.82, w * 0.66, h); c.fill();
    // Three mages on the road, staffs alight.
    [['#ff5d5d', 0.28, '#ff7a2d'], ['#3ddc97', 0.44, '#7fd6ff'], ['#4da3ff', 0.58, '#c79bff']].forEach(([col, x, glow], i) => {
      const X = w * x, Y = h * (0.86 - i * 0.03), s = h / 520 * (1.25 - i * 0.12), bob = Math.sin(t * 2 + i) * 4 * s;
      c.save(); c.translate(X, Y + bob); c.scale(s, s);
      c.fillStyle = col; c.beginPath(); c.moveTo(-46, 0); c.quadraticCurveTo(-30, -90, -22, -120); c.lineTo(22, -120); c.quadraticCurveTo(30, -90, 46, 0); c.fill();
      disc(c, 0, -134, 22, '#17131f'); disc(c, -8, -134, 4, '#fff6c8'); disc(c, 8, -134, 4, '#fff6c8');
      c.fillStyle = col; c.beginPath(); c.ellipse(0, -152, 46, 9, -0.08, 0, TAU); c.fill(); c.beginPath(); c.moveTo(-26, -154); c.lineTo(-4, -236); c.lineTo(26, -154); c.fill();
      c.strokeStyle = '#6b4a2a'; c.lineWidth = 8; c.lineCap = 'round'; c.beginPath(); c.moveTo(52, 4); c.lineTo(62, -170); c.stroke();
      const g = c.createRadialGradient(62, -178, 2, 62, -178, 60 + Math.sin(t * 5 + i) * 10); g.addColorStop(0, glow); g.addColorStop(1, 'transparent'); c.fillStyle = g; c.fillRect(-10, -250, 150, 150); disc(c, 62, -178, 12, '#fff');
      c.restore();
    });
  },
  tug(c, w, h, t) {
    c.fillStyle = '#ff8a3d'; c.fillRect(0, 0, w, h); c.fillStyle = '#2fc4c4'; c.beginPath(); c.moveTo(w * 0.56, 0); c.lineTo(w, 0); c.lineTo(w, h); c.lineTo(w * 0.44, h); c.fill();
    const sh = Math.sin(t * 2.6) * w * 0.03, y = h * 0.62, s = h / 300;
    c.strokeStyle = '#fff3d0'; c.lineWidth = h * 0.035; c.lineCap = 'round'; c.beginPath(); c.moveTo(w * 0.04 + sh, y); c.lineTo(w * 0.96 + sh, y); c.stroke();
    c.fillStyle = '#e0263c'; c.beginPath(); c.moveTo(w / 2 + sh, y); c.lineTo(w / 2 + sh - h * 0.05, y + h * 0.16); c.lineTo(w / 2 + sh + h * 0.05, y + h * 0.16); c.fill();
    [[0.14, '#ffd75e', 1], [0.28, '#ff5d5d', 3]].forEach(([x, col, k], i) => buddy(c, w * x + sh, h * 0.9, s, col, { kind: k, mood: 'strain', lean: -0.45, look: 1 }));
    [[0.72, '#c77dff', 4], [0.86, '#b6e04a', 5]].forEach(([x, col, k]) => buddy(c, w * x + sh, h * 0.9, s, col, { kind: k, mood: 'strain', lean: 0.45, look: -1 }));
  },
  spud(c, w, h, t) {
    const g = c.createRadialGradient(w / 2, h * 0.5, 10, w / 2, h * 0.5, w * 0.7); g.addColorStop(0, '#b0352c'); g.addColorStop(1, '#1b0f1f'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    const s = h / 300, sh = Math.sin(t * 40) * 3 * s, bx = w / 2 + sh, by = h * 0.5, r = h * 0.24;
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU + t * 0.4; c.strokeStyle = 'rgba(255,215,94,.25)'; c.lineWidth = h * 0.03; c.beginPath(); c.moveTo(bx + Math.cos(a) * r * 1.4, by + Math.sin(a) * r * 1.4); c.lineTo(bx + Math.cos(a) * r * 2.4, by + Math.sin(a) * r * 2.4); c.stroke(); }
    disc(c, bx, by, r, '#1b1b25'); disc(c, bx - r * 0.35, by - r * 0.35, r * 0.2, 'rgba(255,255,255,.25)');
    c.fillStyle = '#3a3a48'; c.fillRect(bx - r * 0.25, by - r * 1.3, r * 0.5, r * 0.4);
    c.strokeStyle = '#c9a56b'; c.lineWidth = h * 0.025; c.beginPath(); c.moveTo(bx, by - r * 1.3); c.quadraticCurveTo(bx + r * 0.7, by - r * 2, bx + r * 1.1, by - r * 1.6); c.stroke();
    for (let i = 0; i < 8; i++) { const a = t * 18 + i; c.strokeStyle = i % 2 ? '#ffd75e' : '#fff'; c.lineWidth = h * 0.015; c.beginPath(); c.moveTo(bx + r * 1.1, by - r * 1.6); c.lineTo(bx + r * 1.1 + Math.cos(a) * r * 0.5, by - r * 1.6 + Math.sin(a) * r * 0.5); c.stroke(); }
    buddy(c, w * 0.16, h * 0.95, s * 1.1, '#3ddc97', { kind: 1, mood: 'shock', look: 1 }); buddy(c, w * 0.84, h * 0.95, s * 1.1, '#4da3ff', { kind: 2, mood: 'shock', look: -1 });
  },
  splat(c, w, h, t) {
    c.fillStyle = '#efe7d3'; c.fillRect(0, 0, w, h);
    [['#ff5d5d', 0.2, 0.3, 0.3], ['#3ddc97', 0.7, 0.28, 0.34], ['#4da3ff', 0.45, 0.66, 0.4], ['#ffc145', 0.86, 0.72, 0.26], ['#c77dff', 0.12, 0.78, 0.24]].forEach(([col, x, y, r], i) => {
      const R = h * r * (0.9 + 0.1 * Math.sin(t * 1.5 + i)); c.fillStyle = col;
      c.beginPath(); for (let k = 0; k <= 24; k++) { const a = (k / 24) * TAU, rr = R * (0.72 + 0.28 * Math.sin(a * 5 + i * 2)); c.lineTo(w * x + Math.cos(a) * rr, h * y + Math.sin(a) * rr); } c.fill();
      for (let k = 0; k < 5; k++) disc(c, w * x + Math.cos(k * 2.3 + i) * R * 1.25, h * y + Math.sin(k * 2.3 + i) * R * 1.25, R * 0.12, col);
    });
    c.save(); c.translate(w * 0.56, h * 0.5); c.rotate(-0.5 + Math.sin(t * 2) * 0.08); const s = h / 300;
    c.fillStyle = '#14122b'; c.fillRect(-10 * s, -70 * s, 20 * s, 16 * s); c.fillStyle = '#d5dbe2'; c.beginPath(); c.roundRect(-30 * s, -54 * s, 60 * s, 130 * s, 12 * s); c.fill();
    c.fillStyle = '#ff8fc7'; c.beginPath(); c.roundRect(-30 * s, -10 * s, 60 * s, 86 * s, [0, 0, 12 * s, 12 * s]); c.fill(); c.strokeStyle = '#14122b'; c.lineWidth = 5 * s; c.beginPath(); c.roundRect(-30 * s, -54 * s, 60 * s, 130 * s, 12 * s); c.stroke();
    c.restore();
  },
  derby(c, w, h, t) {
    c.fillStyle = grad(c, h, '#ffb86b', '#ffe9c0'); c.fillRect(0, 0, w, h); disc(c, w * 0.75, h * 0.4, h * 0.17, '#fff3c0');
    hill(c, w, h, h * 0.5, '#7fb08a', 0.004, 0.05, 1);
    c.fillStyle = grad(c, h, '#4aa3d8', '#1f5f96'); c.fillRect(0, h * 0.58, w, h);
    for (let i = 0; i < 8; i++) { c.strokeStyle = 'rgba(255,255,255,.4)'; c.lineWidth = h * 0.008; const x = ((i * 190 + t * 30) % (w + 100)) - 50; c.beginPath(); c.moveTo(x, h * (0.66 + (i % 4) * 0.08)); c.lineTo(x + w * 0.05, h * (0.66 + (i % 4) * 0.08)); c.stroke(); }
    // A fish leaping on the line.
    const jump = Math.abs(Math.sin(t * 1.3)), fx = w * 0.55, fy = h * (0.6 - jump * 0.28), s = h * 0.16;
    c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = h * 0.006; c.beginPath(); c.moveTo(w * 0.06, h * 0.06); c.quadraticCurveTo(w * 0.3, h * 0.2, fx + s * 0.7, fy); c.stroke();
    c.strokeStyle = '#5c3a1c'; c.lineWidth = h * 0.022; c.beginPath(); c.moveTo(-w * 0.02, h * 0.5); c.quadraticCurveTo(w * 0.03, h * 0.2, w * 0.06, h * 0.06); c.stroke();
    c.save(); c.translate(fx, fy); c.rotate(-0.5 + jump * 0.6);
    c.fillStyle = '#ffd75e'; c.beginPath(); c.ellipse(0, 0, s, s * 0.44, 0, 0, TAU); c.fill(); c.beginPath(); c.moveTo(-s * 0.85, 0); c.lineTo(-s * 1.5, -s * 0.42); c.lineTo(-s * 1.5, s * 0.42); c.fill();
    c.fillStyle = 'rgba(255,255,255,.4)'; c.beginPath(); c.ellipse(s * 0.1, s * 0.12, s * 0.6, s * 0.16, 0, 0, TAU); c.fill(); disc(c, s * 0.62, -s * 0.1, s * 0.1, '#fff'); disc(c, s * 0.65, -s * 0.1, s * 0.05, '#14122b');
    c.restore();
    for (let i = 0; i < 6; i++) disc(c, fx + Math.cos(i * 1.1) * s * (1 + jump), h * 0.6 - Math.abs(Math.sin(i * 1.1)) * s * jump * 0.8, s * 0.07, 'rgba(255,255,255,.8)');
  },
  scribble(c, w, h, t) {
    c.fillStyle = '#ffcf5c'; c.fillRect(0, 0, w, h);
    c.save(); c.translate(w * 0.46, h * 0.52); c.rotate(-0.06);
    c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(-w * 0.3 + 8, -h * 0.36 + 10, w * 0.6, h * 0.72); c.fillStyle = '#fffdf6'; c.fillRect(-w * 0.3, -h * 0.36, w * 0.6, h * 0.72);
    // A cat, being drawn.
    const k = h / 300, n = (t * 0.6) % 1.4;
    c.strokeStyle = '#e0263c'; c.lineWidth = 9 * k; c.lineCap = 'round'; c.lineJoin = 'round';
    const path = [[-60, 40], [-70, -20], [-52, -72], [-34, -34], [20, -34], [38, -72], [56, -20], [46, 40], [-60, 40]];
    c.beginPath(); path.slice(0, Math.max(2, Math.ceil(Math.min(1, n) * path.length))).forEach(([x, y], i) => (i ? c.lineTo(x * k, y * k) : c.moveTo(x * k, y * k))); c.stroke();
    if (n > 1) { disc(c, -22 * k, -6 * k, 6 * k, '#e0263c'); disc(c, 14 * k, -6 * k, 6 * k, '#e0263c'); c.beginPath(); c.arc(-4 * k, 12 * k, 12 * k, 0.2, Math.PI - 0.2); c.stroke(); }
    c.restore();
    c.save(); c.translate(w * 0.8, h * 0.5 + Math.sin(t * 3) * h * 0.02); c.rotate(0.6); const s = h / 300;
    c.fillStyle = '#4da3ff'; c.fillRect(-12 * s, -90 * s, 24 * s, 130 * s); c.fillStyle = '#f1d3b3'; c.beginPath(); c.moveTo(-12 * s, 40 * s); c.lineTo(0, 74 * s); c.lineTo(12 * s, 40 * s); c.fill(); c.fillStyle = '#14122b'; c.beginPath(); c.moveTo(-4 * s, 62 * s); c.lineTo(0, 74 * s); c.lineTo(4 * s, 62 * s); c.fill(); c.fillStyle = '#ff8fc7'; c.fillRect(-12 * s, -104 * s, 24 * s, 16 * s);
    c.restore();
  },
  'comet-cutter'(c, w, h, t) {
    c.fillStyle = grad(c, h, '#0b1030', '#3a1466'); c.fillRect(0, 0, w, h); stars(c, w, h, t, 50);
    [['#e9f1ff', 0.3, 0.4], ['#ff5d5d', 0.72, 0.3], ['#3ddc97', 0.55, 0.7]].forEach(([col, x, y], i) => {
      const X = w * x + Math.sin(t + i) * w * 0.03, Y = h * y + Math.cos(t * 0.8 + i) * h * 0.04, r = h * 0.11;
      const g = c.createLinearGradient(X - r * 4, Y - r * 2, X, Y); g.addColorStop(0, 'transparent'); g.addColorStop(1, col + 'aa'); c.fillStyle = g; c.beginPath(); c.moveTo(X - r * 4, Y - r * 2.2); c.lineTo(X + r * 0.3, Y - r); c.lineTo(X - r, Y + r * 0.3); c.fill();
      c.shadowColor = col; c.shadowBlur = h * 0.1; disc(c, X, Y, r, col); c.shadowBlur = 0; disc(c, X - r * 0.3, Y - r * 0.3, r * 0.28, 'rgba(255,255,255,.55)');
    });
    const k = (t * 0.8) % 1; c.strokeStyle = '#fff'; c.shadowColor = '#4da3ff'; c.shadowBlur = h * 0.08; c.lineWidth = h * 0.03 * (1 - k); c.lineCap = 'round'; c.beginPath(); c.moveTo(w * 0.1, h * 0.85); c.lineTo(w * (0.1 + 0.8 * Math.min(1, k * 1.6)), h * (0.85 - 0.7 * Math.min(1, k * 1.6))); c.stroke(); c.shadowBlur = 0;
  },
  'tilt-derby'(c, w, h, t) {
    c.fillStyle = '#0a1a2c'; c.fillRect(0, 0, w, h); stars(c, w, h, t, 30);
    c.save(); c.translate(w / 2, h * 0.56); c.scale(1, 0.62);
    c.shadowColor = '#3ddc97'; c.shadowBlur = h * 0.14; disc(c, 0, 0, h * 0.58, '#17324a'); c.shadowBlur = 0;
    c.strokeStyle = '#3ddc97'; c.lineWidth = h * 0.02; c.beginPath(); c.arc(0, 0, h * 0.58, 0, TAU); c.stroke();
    c.restore();
    [['#ff5d5d', 0], ['#ffc145', 2.1], ['#4da3ff', 4.2], ['#c77dff', 5.4]].forEach(([col, ph], i) => {
      const a = t * (0.7 + i * 0.15) + ph, x = w / 2 + Math.cos(a) * h * 0.36, y = h * 0.56 + Math.sin(a) * h * 0.2, r = h * 0.085;
      disc(c, x + r * 0.2, y + r * 0.9, r * 0.9, 'rgba(0,0,0,.3)'); c.shadowColor = col; c.shadowBlur = h * 0.06; disc(c, x, y, r, col); c.shadowBlur = 0; disc(c, x - r * 0.3, y - r * 0.3, r * 0.28, 'rgba(255,255,255,.6)');
    });
  },
  'freeze-rocket'(c, w, h, t) {
    const go = Math.sin(t * 1.2) > -0.2;
    c.fillStyle = grad(c, h, '#05060f', '#1b2a58'); c.fillRect(0, 0, w, h); stars(c, w, h, t, 40);
    c.fillStyle = go ? 'rgba(61,220,151,.14)' : 'rgba(255,77,77,.16)'; c.fillRect(0, 0, w, h);
    [['#ff5d5d', 0.22, 0.3], ['#ffc145', 0.42, 0.55], ['#4da3ff', 0.6, 0.2]].forEach(([col, x, lift], i) => {
      const X = w * x, Y = h * (0.86 - lift) - (go ? Math.sin(t * 20 + i) * 2 : 0), s = h / 260;
      c.save(); c.translate(X, Y); c.scale(s, s);
      if (go) { c.fillStyle = '#ffc145'; c.beginPath(); c.moveTo(-14, 34); c.lineTo(0, 80 + Math.sin(t * 40 + i) * 12); c.lineTo(14, 34); c.fill(); }
      c.fillStyle = col; c.beginPath(); c.moveTo(0, -52); c.quadraticCurveTo(26, -18, 22, 36); c.lineTo(-22, 36); c.quadraticCurveTo(-26, -18, 0, -52); c.fill(); disc(c, 0, -8, 10, '#eaf6ff');
      c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.moveTo(-22, 36); c.lineTo(-38, 50); c.lineTo(-22, 12); c.fill(); c.beginPath(); c.moveTo(22, 36); c.lineTo(38, 50); c.lineTo(22, 12); c.fill();
      c.restore();
    });
    const lx = w * 0.84, ly = h * 0.5, r = h * 0.09;
    c.fillStyle = '#10131f'; c.beginPath(); c.roundRect(lx - r * 1.5, ly - r * 3.6, r * 3, r * 7.2, r); c.fill();
    disc(c, lx, ly - r * 2.2, r, go ? '#2a2f42' : '#ff4d4d'); disc(c, lx, ly, r, '#2a2f42'); disc(c, lx, ly + r * 2.2, r, go ? '#3ddc97' : '#2a2f42');
  },
  playground(c, w, h, t) {
    c.fillStyle = grad(c, h, '#22304f', '#141b30'); c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(255,255,255,.06)'; c.lineWidth = 2; for (let x = 0; x < w; x += w / 16) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); } for (let y = 0; y < h; y += h / 9) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
    c.strokeStyle = '#3ddc97'; c.lineWidth = h * 0.02; c.lineJoin = 'round'; c.beginPath(); for (let i = 0; i <= 60; i++) { const x = (i / 60) * w, y = h * 0.74 - (Math.sin(i * 0.5 + t * 3) * 0.06 + (Math.sin(i * 0.19 + t) > 0.86 ? 0.3 : 0)) * h; if (i) c.lineTo(x, y); else c.moveTo(x, y); } c.stroke();
    // A phone, tipping about.
    c.save(); c.translate(w * 0.5, h * 0.42); c.rotate(Math.sin(t * 1.4) * 0.5); const s = h / 300;
    c.fillStyle = '#0c0a1f'; c.beginPath(); c.roundRect(-46 * s, -86 * s, 92 * s, 172 * s, 16 * s); c.fill(); c.fillStyle = '#4da3ff'; c.beginPath(); c.roundRect(-38 * s, -74 * s, 76 * s, 148 * s, 8 * s); c.fill();
    disc(c, Math.sin(t * 1.4) * 22 * s, 0, 14 * s, '#fff');
    c.restore();
    for (const [x, a] of [[0.16, 0], [0.84, 2]]) { const X = w * x, Y = h * 0.34, r = h * 0.15; disc(c, X, Y, r, 'rgba(255,255,255,.08)'); c.strokeStyle = '#ffd75e'; c.lineWidth = h * 0.018; c.lineCap = 'round'; c.beginPath(); c.arc(X, Y, r * 0.8, Math.PI * 0.8, Math.PI * (0.8 + 1.4 * (0.5 + 0.5 * Math.sin(t * 2 + a)))); c.stroke(); }
  },
};

// A game with no poster of its own gets its name on a plain card.
export function poster(id, c, w, h, t) {
  c.save(); c.beginPath(); c.rect(0, 0, w, h); c.clip();
  if (POSTERS[id]) POSTERS[id](c, w, h, t);
  else { c.fillStyle = '#2b2540'; c.fillRect(0, 0, w, h); }
  c.restore();
}
