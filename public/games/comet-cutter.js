// Comet Cutter: point at the screen and swing through comets.
import { W, H, clamp, rnd, pick, rank, glow, noGlow, text, disc, ring, stars, countdown, burst, stepSparks, drawSparks, sfx, hear } from '../js/kit.js';

const ROUND = 60;
const CUT_SPEED = 900;   // stage pixels a second: slower than this is pointing, not swinging
const GRAVITY = 520;

export default {
  id: 'comet-cutter',
  name: 'Comet Cutter',
  tagline: 'Swing through comets. Leave the mines alone.',
  hold: 'point', players: [1, 12], tags: ['swing', '1 min'],
  how: 'Aim your phone at the screen like a remote and swing.',

  setup(players) {
    const s = { run: Math.random(), t: -3, left: ROUND, comets: [], sparks: [], blades: {}, scores: {}, next: 0, nid: 0, over: null };
    for (const p of players) { s.scores[p.id] = 0; }
    return s;
  },

  update(s, dt, ctx) {
    s.t += dt;
    stepSparks(s.sparks, dt);

    for (const p of ctx.players) {
      const x = clamp(p.input.x, -0.05, 1.05) * W, y = clamp(p.input.y, -0.05, 1.05) * H;
      // A new blade starts where the phone points, so appearing is not a swing.
      const b = s.blades[p.id] || (s.blades[p.id] = { x, y, px: x, py: y, speed: 0, trail: [] });
      if (!(p.id in s.scores)) s.scores[p.id] = 0;
      b.px = b.x; b.py = b.y;
      b.x = x; b.y = y;
      b.speed = Math.hypot(b.x - b.px, b.y - b.py) / Math.max(dt, 0.001);
      b.trail.push([Math.round(b.x), Math.round(b.y)]);
      if (b.trail.length > 9) b.trail.shift();
    }
    if (s.t < 0) return;

    s.left -= dt;
    if (s.left <= 0) { s.left = 0; sfx(s, 'buzzer'); s.over = rank(s.scores); return; }

    // Toss new comets up from below; faster as the round goes on and with more players.
    s.next -= dt;
    if (s.next <= 0) {
      const n = Math.max(1, ctx.players.length);
      s.next = rnd(0.5, 1.0) * (0.55 + 0.45 * (s.left / ROUND)) / Math.sqrt(n);
      const roll = Math.random();
      const kind = roll < 0.14 ? 'mine' : roll < 0.42 && n > 1 ? 'own' : 'plain';
      const x = rnd(140, W - 140);
      s.comets.push({
        id: ++s.nid, kind, x, y: H + 60, r: kind === 'mine' ? 44 : 48,
        vx: rnd(-170, 170) + (W / 2 - x) * 0.25, vy: -rnd(760, 980),
        owner: kind === 'own' ? pick(ctx.players).id : null,
      });
    }

    for (let i = s.comets.length - 1; i >= 0; i--) {
      const c = s.comets[i];
      c.vy += GRAVITY * dt; c.x += c.vx * dt; c.y += c.vy * dt;
      if (c.y > H + 120 && c.vy > 0) { s.comets.splice(i, 1); continue; }
      for (const p of ctx.players) {
        const b = s.blades[p.id];
        if (b.speed < CUT_SPEED || !hits(b, c)) continue;
        let points = 1, color = p.color;
        sfx(s, c.kind === 'mine' ? 'boom' : 'pop');
        if (c.kind === 'mine') { points = -3; color = '#ff3b3b'; ctx.buzz(p.id, 250); }
        else if (c.kind === 'own') { points = c.owner === p.id ? 3 : -1; if (points < 0) ctx.buzz(p.id, 120); }
        s.scores[p.id] += points;
        burst(s.sparks, c.x, c.y, color, c.kind === 'mine' ? 26 : 16);
        s.sparks.push({ x: c.x, y: c.y - 30, vx: 0, vy: -90, life: 0.8, c: color, label: (points > 0 ? '+' : '') + points });
        s.comets.splice(i, 1);
        break;
      }
    }
  },

  render(c, s, view) {
    hear(s);
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0b1030'); g.addColorStop(1, '#241046');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    stars(c, view.t);
    const by = Object.fromEntries(view.players.map((p) => [p.id, p]));

    for (const m of s.comets) {
      if (m.kind === 'mine') {
        glow(c, '#ff3b3b', 30); disc(c, m.x, m.y, m.r, '#1a0a12'); noGlow(c);
        ring(c, m.x, m.y, m.r, '#ff3b3b', 6);
        text(c, '✕', m.x, m.y + 2, { size: 46, color: '#ff3b3b' });
      } else {
        const color = m.kind === 'own' ? by[m.owner]?.color || '#fff' : '#e9f1ff';
        glow(c, color, 36); disc(c, m.x, m.y, m.r, color); noGlow(c);
        disc(c, m.x - m.r * 0.3, m.y - m.r * 0.3, m.r * 0.28, 'rgba(255,255,255,.55)');
        if (m.kind === 'own') {
          ring(c, m.x, m.y, m.r + 12, color, 4);
          if (view.pov === m.owner) ring(c, m.x, m.y, m.r + 26 + 6 * Math.sin(view.t * 8), '#fff', 3);
          text(c, by[m.owner]?.name || '', m.x, m.y - m.r - 30, { size: 26, color });
        }
      }
    }

    drawSparks(c, s.sparks.filter((k) => !k.label));
    for (const k of s.sparks) if (k.label) text(c, k.label, k.x, k.y, { size: 44, color: k.c, alpha: clamp(k.life * 2, 0, 1) });

    for (const p of view.players) {
      const b = s.blades[p.id];
      if (!b) continue;
      c.save();
      c.globalAlpha = view.pov && view.pov !== p.id ? 0.3 : 1;
      const hot = b.speed >= CUT_SPEED;
      c.lineCap = 'round'; c.lineJoin = 'round';
      glow(c, p.color, hot ? 30 : 12);
      for (let i = 1; i < b.trail.length; i++) {
        c.beginPath();
        c.moveTo(b.trail[i - 1][0], b.trail[i - 1][1]); c.lineTo(b.trail[i][0], b.trail[i][1]);
        c.strokeStyle = p.color; c.lineWidth = (hot ? 16 : 6) * (i / b.trail.length);
        c.stroke();
      }
      disc(c, b.x, b.y, hot ? 14 : 10, '#fff');
      noGlow(c);
      ring(c, b.x, b.y, 20, p.color, 4);
      text(c, p.name, b.x, b.y + 42, { size: 22, color: p.color });
      c.restore();
    }

    text(c, String(Math.ceil(s.left)), W / 2, 60, { size: 64, color: s.left < 10 ? '#ff5d5d' : '#fff' });
    if (countdown(c, -s.t)) text(c, 'Swing fast to cut', W / 2, H - 120, { size: 44, alpha: 0.8 });
  },

  phone(s, p) {
    return { title: String(s.scores[p.id] ?? 0), text: 'Swing through comets. Yours are worth 3. Mines cost 3.', bg: p.color };
  },
};

// Did the blade's last move pass through the comet?
function hits(b, c) {
  const dx = b.x - b.px, dy = b.y - b.py, len2 = dx * dx + dy * dy || 1;
  const t = clamp(((c.x - b.px) * dx + (c.y - b.py) * dy) / len2, 0, 1);
  return Math.hypot(b.px + dx * t - c.x, b.py + dy * t - c.y) <= c.r + 12;
}
