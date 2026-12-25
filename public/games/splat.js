// Splat Wall: everyone sprays one wall. Aim your phone to paint, shake to refill. Most wall at the bell wins.
import { W, H, clamp, rank, text, disc, countdown, sfx, hear } from '../js/kit.js';

const GW = 64, GH = 36, CELL = W / GW, TIME = 50, TOP = 0;
const code = (i) => String.fromCharCode(97 + i);      // each painter's cells are a letter in the wall string

export default {
  id: 'splat', name: 'Splat Wall', tagline: 'One wall, everybody spraying. Cover the most of it before the bell.',
  hold: 'point', how: 'Aim your phone at the screen to spray. When the can runs dry, shake it to refill.',
  players: [1, 12], tags: ['aim', 'shake', '1 min'],

  setup(players) {
    const s = { run: Math.random(), t: -3, left: TIME, wall: '.'.repeat(GW * GH), who: {}, cans: {}, score: {}, last: -1, spray: 0, over: null };
    players.forEach((p, i) => { s.who[p.id] = i; s.cans[p.id] = { x: W / 2, y: H / 2, tank: 1, on: false }; s.score[p.id] = 0; });
    return s;
  },

  update(s, dt, ctx) {
    s.t += dt;
    for (const p of ctx.players) if (!(p.id in s.who)) { s.who[p.id] = Object.keys(s.who).length; s.cans[p.id] = { x: W / 2, y: H / 2, tank: 1, on: false }; s.score[p.id] = 0; }
    const wall = s.wall.split('');
    for (const p of ctx.players) {
      const can = s.cans[p.id], x = clamp(p.input.x, 0, 1) * W, y = clamp(p.input.y, 0, 1) * H;
      const moved = Math.hypot(x - can.x, y - can.y);
      can.x = x; can.y = y;
      // Shaking pumps the can back up; so does tapping, for phones that cannot feel a shake.
      can.tank = clamp(can.tank + clamp(p.input.energy / 20, 0, 1) * dt * 1.1 + (p.input.hits.pump || 0) * 0.12, 0, 1);
      can.on = s.t >= 0 && s.left > 0 && can.tank > 0.02 && p.input.energy < 9;
      if (!can.on) continue;
      can.tank = Math.max(0, can.tank - dt * (0.1 + Math.min(0.25, moved / 2400)));
      // Paint a blob where the can points, and along the way it came, so fast sweeps leave no gaps.
      const r = 2.3, me = code(s.who[p.id]);
      const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
      for (let gy = Math.max(0, Math.floor(cy - r)); gy <= Math.min(GH - 1, Math.ceil(cy + r)); gy++) for (let gx = Math.max(0, Math.floor(cx - r)); gx <= Math.min(GW - 1, Math.ceil(cx + r)); gx++) if ((gx - cx) ** 2 + (gy - cy) ** 2 <= r * r) wall[gy * GW + gx] = me;
    }
    s.wall = wall.join('');
    if (s.t < 0) { const n = Math.ceil(-s.t); if (n !== s.last) { s.last = n; sfx(s, 'tick'); } return; }
    if (s.last !== 0) { s.last = 0; sfx(s, 'go'); }
    s.spray -= dt; if (s.spray <= 0 && Object.values(s.cans).some((k) => k.on)) { s.spray = 0.22; sfx(s, 'swing'); }
    for (const id in s.score) s.score[id] = 0;
    const ids = Object.keys(s.who);
    for (const ch of s.wall) if (ch !== '.') { const id = ids[ch.charCodeAt(0) - 97]; if (id) s.score[id]++; }
    const before = s.left; s.left -= dt;
    if (before > 5 && s.left <= 5) sfx(s, 'whistle');
    if (s.left <= 0) { s.left = 0; if (!s.done) { s.done = 0.001; sfx(s, 'buzzer'); sfx(s, 'cheer'); } s.done += dt; if (s.done > 2.5) s.over = rank(Object.fromEntries(Object.entries(s.score).map(([id, v]) => [id, Math.round((v / (GW * GH)) * 1000) / 10]))); }
  },

  render(c, s, view) {
    hear(s);
    c.fillStyle = '#e9e2d0'; c.fillRect(0, 0, W, H);
    c.strokeStyle = 'rgba(0,0,0,.06)'; c.lineWidth = 2;
    for (let y = 0; y < H; y += 50) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); for (let x = (y / 50) % 2 ? 0 : 60; x < W; x += 120) { c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + 50); c.stroke(); } }
    const ids = Object.keys(s.who), colors = ids.map((id) => view.players.find((p) => p.id === id)?.color || '#888');
    // The paint: each cell a soft round blob, so edges look sprayed, not tiled.
    for (let i = 0; i < s.wall.length; i++) {
      const ch = s.wall[i]; if (ch === '.') continue;
      const gx = i % GW, gy = (i - gx) / GW;
      c.fillStyle = colors[ch.charCodeAt(0) - 97]; c.beginPath(); c.arc(gx * CELL + CELL / 2, gy * CELL + CELL / 2, CELL * 0.74, 0, 7); c.fill();
    }
    for (const p of view.players) {
      const can = s.cans[p.id]; if (!can) continue;
      c.save(); c.translate(can.x, can.y); c.globalAlpha = view.pov && view.pov !== p.id ? 0.4 : 1;
      if (can.on) for (let i = 0; i < 8; i++) disc(c, (Math.sin(view.t * 40 + i * 3) * 34), Math.cos(view.t * 31 + i * 2) * 34, 5, p.color);
      c.rotate(-0.5);
      c.fillStyle = '#14122b'; c.beginPath(); c.roundRect(-8, 36, 16, 12, 3); c.fill();
      c.fillStyle = '#d5dbe2'; c.beginPath(); c.roundRect(-24, 48, 48, 96, 10); c.fill();
      c.fillStyle = p.color; c.beginPath(); c.roundRect(-24, 144 - 96 * can.tank, 48, 96 * can.tank, [can.tank > 0.9 ? 10 : 0, can.tank > 0.9 ? 10 : 0, 10, 10]); c.fill();
      c.strokeStyle = '#14122b'; c.lineWidth = 4; c.beginPath(); c.roundRect(-24, 48, 48, 96, 10); c.stroke();
      c.restore();
      c.strokeStyle = '#14122b'; c.lineWidth = 4; c.beginPath(); c.arc(can.x, can.y, 18, 0, 7); c.stroke(); disc(c, can.x, can.y, 5, '#14122b');
      text(c, can.tank < 0.05 ? `${p.name}: shake!` : p.name, can.x, can.y - 34, { size: 22, color: '#14122b' });
      c.globalAlpha = 1;
    }
    // Who has how much of the wall, as one bar across the top.
    const total = GW * GH; let x = 300;
    c.fillStyle = 'rgba(20,18,43,.85)'; c.beginPath(); c.roundRect(280, 20, W - 560, 64, 20); c.fill();
    for (const p of [...view.players].sort((a, b) => (s.score[b.id] || 0) - (s.score[a.id] || 0))) {
      const w = ((s.score[p.id] || 0) / total) * (W - 600);
      if (w < 2) continue;
      c.fillStyle = p.color; c.beginPath(); c.roundRect(x, 34, w, 36, 8); c.fill();
      if (w > 70) text(c, `${Math.round(((s.score[p.id] || 0) / total) * 100)}%`, x + w / 2, 53, { size: 22, color: '#14122b' });
      x += w;
    }
    c.fillStyle = 'rgba(20,18,43,.85)'; c.beginPath(); c.arc(W - 150, 80, 60, 0, 7); c.fill();
    text(c, String(Math.ceil(s.left)), W - 150, 82, { size: 56, color: s.left < 6 ? '#ff5d5d' : '#fff' });
    if (s.done) text(c, 'Time!', W / 2, H / 2, { size: 200, color: '#14122b' });
    if (countdown(c, -s.t)) text(c, 'Aim to spray. Shake to refill.', W / 2, H - 110, { size: 44, color: '#14122b' });
  },

  phone(s, p) {
    const can = s.cans[p.id], pct = Math.round(((s.score[p.id] || 0) / (GW * GH)) * 100);
    if (!can) return { title: 'Splat Wall', text: 'Joining…', bg: p.color };
    const dry = can.tank < 0.05;
    return { title: dry ? 'SHAKE!' : `${pct}%`, text: dry ? 'The can is empty. Shake it to refill.' : `of the wall is yours. Paint left: ${Math.round(can.tank * 10) * 10}%`, bg: dry ? '#14122b' : p.color, buttons: [{ id: 'pump', label: 'PUMP', big: true }] };
  },
};
