// Tilt Derby: roll your marble by tilting the phone and knock the others off the island.
import { W, H, clamp, rank, glow, noGlow, text, disc, ring, stars, countdown, burst, stepSparks, drawSparks, sfx, hear } from '../js/kit.js';

const CX = W / 2, CY = H / 2 + 20;
const R = 30;            // marble radius
const START = 390, END = 160, SHRINK_OVER = 55;
const BOT_COLORS = ['#8d99ae', '#a3b18a', '#b08968'];

export default {
  id: 'tilt-derby',
  name: 'Tilt Derby',
  tagline: 'Roll, ram, and stay on the island.',
  hold: 'flat', players: [1, 12], tags: ['last one standing', '1 min'],
  how: 'Hold your phone flat like a tray and tilt it to roll.',

  setup(players) {
    const s = { run: Math.random(), t: -3, time: 0, radius: START, marbles: [], sparks: [], scores: {}, fallen: 0, over: null };
    const bots = Math.max(0, 3 - players.length);
    const total = players.length + bots;
    for (let i = 0; i < total; i++) {
      const a = (i / total) * Math.PI * 2 - Math.PI / 2;
      const p = players[i];
      s.marbles.push({
        id: p ? p.id : `bot${i}`, bot: !p, color: p ? p.color : BOT_COLORS[(i - players.length) % 3],
        name: p ? p.name : 'Drone',
        x: CX + Math.cos(a) * START * 0.6, y: CY + Math.sin(a) * START * 0.6, vx: 0, vy: 0, out: 0, dash: 0,
      });
      if (p) s.scores[p.id] = 0;
    }
    return s;
  },

  update(s, dt, ctx) {
    s.t += dt;
    stepSparks(s.sparks, dt);
    if (s.t < 0) return;
    s.time += dt;
    s.radius = START + (END - START) * clamp(s.time / SHRINK_OVER, 0, 1);
    const inputs = Object.fromEntries(ctx.players.map((p) => [p.id, p.input]));

    for (const m of s.marbles) {
      if (m.out) { m.out += dt; continue; }
      let ax = 0, ay = 0, dash = false;
      if (m.bot) {
        // Drones chase the nearest marble, and head home when close to the edge.
        const dc = Math.hypot(m.x - CX, m.y - CY);
        let target = null, best = 1e9;
        for (const o of s.marbles) {
          if (o === m || o.out) continue;
          const d = Math.hypot(o.x - m.x, o.y - m.y);
          if (d < best) { best = d; target = o; }
        }
        let tx = CX, ty = CY;
        if (target && dc < s.radius * 0.7) { tx = target.x; ty = target.y; }
        const d = Math.hypot(tx - m.x, ty - m.y) || 1;
        ax = ((tx - m.x) / d) * 0.6; ay = ((ty - m.y) / d) * 0.6;
      } else {
        const inp = inputs[m.id];
        if (inp) { ax = inp.tx; ay = inp.ty; dash = (inp.hits.dash || 0) > 0; }
      }
      m.dash = Math.max(0, m.dash - dt);
      if (dash && m.dash === 0) {
        const d = Math.hypot(ax, ay) > 0.15 ? Math.hypot(ax, ay) : 0;
        const vx = d ? ax / d : m.vx / (Math.hypot(m.vx, m.vy) || 1), vy = d ? ay / d : m.vy / (Math.hypot(m.vx, m.vy) || 1);
        m.vx += vx * 620; m.vy += vy * 620; m.dash = 1.5; sfx(s, 'swing');
        burst(s.sparks, m.x, m.y, m.color, 8, 260);
      }
      m.vx += ax * 1000 * dt; m.vy += ay * 1000 * dt;
      const damp = Math.exp(-1.3 * dt);
      m.vx *= damp; m.vy *= damp;
      m.x += m.vx * dt; m.y += m.vy * dt;
    }

    // Marbles bounce off each other, a little harder than they hit.
    const live = s.marbles.filter((m) => !m.out);
    for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
      const a = live[i], b = live[j];
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (d >= R * 2 || d === 0) continue;
      const nx = dx / d, ny = dy / d, push = (R * 2 - d) / 2;
      a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
      const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rel < 0) {
        const j2 = -1.15 * rel;
        a.vx -= nx * j2; a.vy -= ny * j2; b.vx += nx * j2; b.vy += ny * j2;
        burst(s.sparks, a.x + nx * R, a.y + ny * R, '#fff', 6, 200);
        if (-rel > 160) sfx(s, 'hit');
        if (-rel > 250) { if (!a.bot) ctx.buzz(a.id, 60); if (!b.bot) ctx.buzz(b.id, 60); }
      }
    }

    for (const m of live) {
      if (Math.hypot(m.x - CX, m.y - CY) > s.radius + R * 0.3) {
        m.out = 0.001; sfx(s, 'splash');
        if (!m.bot) { s.scores[m.id] = s.fallen; ctx.buzz(m.id, 300); }
        s.fallen++;
        burst(s.sparks, m.x, m.y, m.color, 20);
      }
    }

    const left = s.marbles.filter((m) => !m.out);
    const humans = left.filter((m) => !m.bot);
    if (left.length <= 1 || humans.length === 0) {
      for (const m of humans) s.scores[m.id] = s.marbles.length;
      if (!s.ending) { s.ending = 0.001; sfx(s, 'cheer'); }
    }
    if (s.ending) { s.ending += dt; if (s.ending > 1.6) s.over = rank(s.scores); }
  },

  render(c, s, view) {
    hear(s);
    c.fillStyle = '#0a1a2c'; c.fillRect(0, 0, W, H);
    stars(c, view.t, 60);
    c.save();
    const me = view.pov && s.marbles.find((m) => m.id === view.pov && !m.out);
    if (me) { c.translate(W / 2, H / 2); c.scale(1.35, 1.35); c.translate(-me.x, -me.y); }

    glow(c, '#3ddc97', 50); disc(c, CX, CY, s.radius, '#17324a'); noGlow(c);
    ring(c, CX, CY, s.radius, '#3ddc97', 6);
    ring(c, CX, CY, s.radius * 0.55, 'rgba(255,255,255,.07)', 3);
    ring(c, CX, CY, END, 'rgba(255,255,255,.07)', 3);

    for (const m of s.marbles) {
      const k = m.out ? clamp(1 - m.out * 1.6, 0, 1) : 1;
      if (k <= 0) continue;
      c.globalAlpha = k;
      glow(c, m.color, 24); disc(c, m.x, m.y, R * k, m.color); noGlow(c);
      disc(c, m.x - 9 * k, m.y - 9 * k, 8 * k, 'rgba(255,255,255,.6)');
      if (m.id === view.pov) ring(c, m.x, m.y, R + 8, '#fff', 3);
      if (m.dash > 0 && !m.bot) ring(c, m.x, m.y, R + 14, m.color, 2);
      text(c, m.name, m.x, m.y - R - 20, { size: 22, color: m.color, alpha: k });
      c.globalAlpha = 1;
    }
    drawSparks(c, s.sparks);
    c.restore();

    const left = s.marbles.filter((m) => !m.out).length;
    text(c, `${left} left`, W / 2, 56, { size: 48 });
    if (countdown(c, -s.t)) text(c, 'Tilt to roll. Tap DASH to ram.', W / 2, H - 110, { size: 44, alpha: 0.8 });
  },

  phone(s, p) {
    const m = s.marbles.find((k) => k.id === p.id);
    if (!m) return { title: 'Next round', text: 'You joined mid-round. Watch this one.', bg: p.color };
    if (m.out) return { title: 'Splash!', text: 'You fell off. Watch the screen.', bg: '#33384a' };
    return { title: 'Tilt to roll', text: 'Hold the phone flat like a tray.', bg: p.color, buttons: [{ id: 'dash', label: 'DASH' }] };
  },
};
