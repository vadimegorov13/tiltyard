// Freeze Rocket: shake to climb while the light is green; hold dead still when it is red.
import { W, H, clamp, rnd, rank, glow, noGlow, text, disc, stars, countdown, burst, stepSparks, drawSparks, sfx, hear } from '../js/kit.js';

const LIMIT = 75;        // seconds before the highest rocket wins
const FULL = 22;         // m/s² of shaking that counts as flat out
const MOVED = 4.5;       // m/s² that counts as moving on red
const LIGHT = { go: '#3ddc97', warn: '#ffc145', stop: '#ff4d4d' };

export default {
  id: 'freeze-rocket',
  name: 'Freeze Rocket',
  tagline: 'Shake on green. Freeze on red.',
  hold: 'shake', players: [1, 12], tags: ['hold still', '1 min'],
  how: 'Shake your phone to climb. When the light turns red, hold it dead still.',

  setup(players) {
    const s = { run: Math.random(), t: -3, time: 0, phase: 'go', left: rnd(3, 5), since: 0, rockets: {}, sparks: [], over: null };
    for (const p of players) s.rockets[p.id] = { h: 0, burn: 0, caught: 0 };
    return s;
  },

  update(s, dt, ctx) {
    s.t += dt;
    stepSparks(s.sparks, dt);
    if (s.t < 0) return;
    s.time += dt; s.left -= dt; s.since += dt;
    if (s.left <= 0) {
      s.phase = s.phase === 'go' ? 'warn' : s.phase === 'warn' ? 'stop' : 'go';
      s.left = s.phase === 'go' ? rnd(2.5, 5) : s.phase === 'warn' ? 0.7 : rnd(1.6, 3.2);
      s.since = 0;
      sfx(s, s.phase === 'go' ? 'go' : s.phase === 'warn' ? 'tick' : 'whistle');
    }

    let winner = null;
    for (const p of ctx.players) {
      const r = s.rockets[p.id] || (s.rockets[p.id] = { h: 0, burn: 0, caught: 0 });
      // Phones without motion sensors pump with a button instead.
      const pumps = p.input.hits.pump || 0;
      const effort = clamp(p.input.energy / FULL, 0, 1);
      r.caught = Math.max(0, r.caught - dt);
      if (s.phase === 'stop') {
        r.burn = 0;
        if (s.since > 0.4 && r.caught === 0 && (p.input.energy > MOVED || pumps > 0)) {
          r.h = Math.max(0, r.h - 0.12); r.caught = 1; sfx(s, 'wrong');
          ctx.buzz(p.id, 250);
        }
      } else {
        r.burn = Math.max(effort, pumps ? 0.8 : r.burn * Math.exp(-6 * dt));
        r.h += effort * 0.075 * dt + pumps * 0.014;
      }
      if (r.h >= 1) { r.h = 1; winner = p.id; }
    }

    if (winner || s.time >= LIMIT) {
      const scores = {};
      for (const [id, r] of Object.entries(s.rockets)) scores[id] = Math.round(r.h * 100);
      sfx(s, 'cheer');
      s.over = rank(scores);
    }
  },

  render(c, s, view) {
    hear(s);
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#05060f'); g.addColorStop(1, '#1b2a58');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    stars(c, view.t);
    const light = LIGHT[s.phase];
    c.globalAlpha = 0.14; c.fillStyle = light; c.fillRect(0, 0, W, H); c.globalAlpha = 1;

    const top = 150, bottom = H - 150;
    c.setLineDash([18, 14]); c.strokeStyle = '#fff'; c.lineWidth = 4;
    c.beginPath(); c.moveTo(60, top); c.lineTo(W - 60, top); c.stroke(); c.setLineDash([]);

    const n = Math.max(1, view.players.length), lane = (W - 200) / n;
    view.players.forEach((p, i) => {
      const r = s.rockets[p.id];
      if (!r) return;
      const x = 100 + lane * (i + 0.5), y = bottom - r.h * (bottom - top);
      const mine = view.pov === p.id, k = mine ? 1.35 : 1;
      c.globalAlpha = view.pov && !mine ? 0.45 : 1;
      c.fillStyle = 'rgba(255,255,255,.06)'; c.fillRect(x - 4, top, 8, bottom - top);
      const shakeX = r.caught > 0.5 ? Math.sin(view.t * 60) * 8 : 0;
      c.save(); c.translate(x + shakeX, y); c.scale(k, k);
      if (r.burn > 0.05) {
        glow(c, '#ffc145', 30);
        c.beginPath(); c.moveTo(-14, 34); c.lineTo(0, 44 + r.burn * 70 + Math.sin(view.t * 50) * 8); c.lineTo(14, 34);
        c.fillStyle = '#ffc145'; c.fill(); noGlow(c);
      }
      glow(c, p.color, 22);
      c.beginPath(); c.moveTo(0, -52); c.quadraticCurveTo(26, -18, 22, 36); c.lineTo(-22, 36); c.quadraticCurveTo(-26, -18, 0, -52);
      c.fillStyle = p.color; c.fill(); noGlow(c);
      disc(c, 0, -8, 10, '#eaf6ff');
      c.fillStyle = r.caught > 0 ? '#ff4d4d' : 'rgba(0,0,0,.35)';
      c.beginPath(); c.moveTo(-22, 36); c.lineTo(-38, 50); c.lineTo(-22, 12); c.fill();
      c.beginPath(); c.moveTo(22, 36); c.lineTo(38, 50); c.lineTo(22, 12); c.fill();
      c.restore();
      text(c, p.name, x, bottom + 96, { size: 26, color: p.color });
      text(c, `${Math.round(r.h * 100)}%`, x, y - 80 * k, { size: 24 });
      c.globalAlpha = 1;
    });
    drawSparks(c, s.sparks);

    // The light.
    c.fillStyle = '#10131f'; c.beginPath(); c.roundRect(W / 2 - 190, 24, 380, 92, 46); c.fill();
    ['stop', 'warn', 'go'].forEach((ph, i) => {
      const on = s.phase === ph;
      if (on) glow(c, LIGHT[ph], 40);
      disc(c, W / 2 - 110 + i * 110, 70, 32, on ? LIGHT[ph] : '#2a2f42'); noGlow(c);
    });
    if (!countdown(c, -s.t)) {
      const word = s.phase === 'stop' ? 'FREEZE!' : s.phase === 'warn' ? 'Careful…' : 'SHAKE!';
      text(c, word, W / 2, H / 2 - 40, { size: 120, color: light, alpha: 0.22 });
    }
  },

  phone(s, p) {
    const r = s.rockets[p.id];
    if (s.t < 0) return { title: 'Get ready', text: 'Shake to climb. Freeze on red.', bg: '#33384a', buttons: [{ id: 'pump', label: 'PUMP' }] };
    const title = s.phase === 'stop' ? (r?.caught > 0 ? 'Caught!' : 'FREEZE!') : s.phase === 'warn' ? 'Careful…' : 'SHAKE!';
    return { title, text: `${Math.round((r?.h || 0) * 100)}% of the way up`, bg: LIGHT[s.phase], buttons: [{ id: 'pump', label: 'PUMP' }] };
  },
};
