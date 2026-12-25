// Heave Ho: two teams, one rope. Shake your phone to pull, and pull together on the shout.
import { W, H, clamp, rank, text, disc, countdown, burst, stepSparks, drawSparks, sfx, hear, buddy, rnd } from '../js/kit.js';

const TEAMS = [{ name: 'Sunset', color: '#ff8a3d', dark: '#b3521a' }, { name: 'Lagoon', color: '#2fc4c4', dark: '#157f85' }];
const BEAT = 1.2;      // seconds between shouts

function side(s, id) { return s.team[id] ?? 0; }

export default {
  id: 'tug', name: 'Heave Ho', tagline: 'Two teams, one rope. Shake to pull, and pull together on the shout.',
  hold: 'shake', how: 'Shake your phone to pull. Shaking on "HEAVE!" counts for much more.',
  players: [1, 12], tags: ['teams', 'shake', '1 min'],

  setup(players) {
    const s = { run: Math.random(), t: -3, pos: 0, vel: 0, wins: [0, 0], round: 1, team: {}, pull: {}, effort: {}, beat: 0, sparks: [], rest: 0, last: -1, cpu: players.length < 2, over: null };
    players.forEach((p, i) => { s.team[p.id] = i % 2; s.pull[p.id] = 0; s.effort[p.id] = 0; });
    return s;
  },

  update(s, dt, ctx) {
    s.t += dt; stepSparks(s.sparks, dt);
    ctx.players.forEach((p) => { if (!(p.id in s.team)) { const n = [0, 1].map((k) => Object.values(s.team).filter((v) => v === k).length); s.team[p.id] = n[0] <= n[1] ? 0 : 1; s.pull[p.id] = 0; s.effort[p.id] = 0; } });
    if (s.rest > 0) { s.rest -= dt; if (s.rest <= 0) { if (Math.max(...s.wins) >= 2) { const scores = {}; for (const p of ctx.players) scores[p.id] = s.wins[side(s, p.id)] * 100 + Math.round(s.effort[p.id]); s.over = rank(scores); } else { s.round++; s.pos = 0; s.vel = 0; s.t = -3; } } return; }
    if (s.t < 0) { const n = Math.ceil(-s.t); if (n !== s.last) { s.last = n; sfx(s, 'tick'); } return; }
    if (s.last !== 0) { s.last = 0; sfx(s, 'go'); }

    // The shout: for the first third of each beat everyone should heave.
    const ph = (s.t % BEAT) / BEAT, heave = ph < 0.36;
    if (heave && !s.heaving) sfx(s, 'heave');
    s.heaving = heave;
    const force = [0, 0], count = [0, 0];
    for (const p of ctx.players) {
      const k = side(s, p.id), raw = clamp(p.input.energy / 20, 0, 1) + (p.input.hits.pull || 0) * 0.5;
      s.pull[p.id] += (clamp(raw, 0, 1.3) - s.pull[p.id]) * Math.min(1, dt * 8);
      const worth = s.pull[p.id] * (heave ? 1.7 : 0.45);
      force[k] += worth; count[k]++; s.effort[p.id] += worth * dt * 10;
    }
    if (s.cpu) { force[1] = (0.55 + 0.25 * Math.sin(s.t * 0.7)) * (heave ? 1.7 : 0.45); count[1] = 1; }
    // A bigger team pulls harder, but not in proportion: three against two is a fight, not a walkover.
    const f = [0, 1].map((k) => (count[k] ? (force[k] / count[k]) * (0.75 + 0.25 * Math.sqrt(count[k])) : 0));
    s.vel += (f[1] - f[0]) * 1.1 * dt; s.vel *= Math.exp(-2.4 * dt); s.pos += s.vel * dt;
    if (heave && Math.random() < 0.3) burst(s.sparks, W / 2 + s.pos * 520 + rnd(-300, 300), 720, '#c9a56b', 1, 120);
    if (Math.abs(s.pos) >= 1 || s.t > 40) {
      const w = s.pos > 0 ? 1 : 0;
      s.wins[w]++; s.rest = 3; s.winner = w; sfx(s, 'splash'); sfx(s, 'cheer');
      for (const p of ctx.players) ctx.buzz(p.id, side(s, p.id) === w ? [60, 60, 60] : 300);
      burst(s.sparks, W / 2, 740, '#6b4a2a', 40, 500);
    }
  },

  render(c, s, view) {
    hear(s);
    const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#8fd8ff'); g.addColorStop(0.6, '#d9f6c0'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    for (const [x, y, k] of [[260, 200, 1.2], [1180, 170, 1], [760, 260, 0.8]]) { c.fillStyle = 'rgba(255,255,255,.9)'; for (const [dx, dy, r] of [[0, 0, 34], [38, 8, 28], [-36, 10, 26], [14, -18, 26]]) { c.beginPath(); c.arc(x + dx * k, y + dy * k, r * k, 0, 7); c.fill(); } }
    c.fillStyle = '#6fbf5a'; c.fillRect(0, 640, W, 260); c.fillStyle = '#5faf4c'; for (let x = 0; x < W; x += 80) c.fillRect(x, 640, 40, 260);
    // The mud in the middle.
    c.fillStyle = '#6b4a2a'; c.beginPath(); c.ellipse(W / 2, 760, 190, 54, 0, 0, 7); c.fill(); c.fillStyle = '#7d5a36'; c.beginPath(); c.ellipse(W / 2 - 30, 752, 110, 26, 0, 0, 7); c.fill();
    const by = Object.fromEntries(view.players.map((p, i) => [p.id, { ...p, i }]));
    const shift = s.pos * 520, ph = s.t > 0 ? (s.t % BEAT) / BEAT : 1, heave = s.t > 0 && ph < 0.36 && !s.rest;
    const ry = 690;
    c.strokeStyle = '#c9a56b'; c.lineWidth = 14; c.lineCap = 'round'; c.beginPath(); c.moveTo(60 + shift, ry); c.lineTo(W - 60 + shift, ry); c.stroke();
    c.strokeStyle = '#a8843f'; c.lineWidth = 3; for (let x = 70; x < W - 60; x += 22) { c.beginPath(); c.moveTo(x + shift, ry - 6); c.lineTo(x + 8 + shift, ry + 6); c.stroke(); }
    c.fillStyle = '#e0463c'; c.beginPath(); c.moveTo(W / 2 + shift, ry - 8); c.lineTo(W / 2 + shift - 26, ry + 60); c.lineTo(W / 2 + shift + 26, ry + 60); c.fill();
    for (const k of [0, 1]) {
      const ids = Object.keys(s.team).filter((id) => s.team[id] === k && by[id]), sgn = k ? 1 : -1;
      const n = Math.max(1, ids.length + (k === 1 && s.cpu ? 1 : 0));
      const lost = s.rest > 0 && s.winner !== k;
      for (let i = 0; i < n; i++) {
        const id = ids[i], p = by[id], pull = id ? s.pull[id] : 0.6;
        const x = W / 2 + sgn * (300 + i * Math.min(110, 560 / n)) + shift, lean = -sgn * (0.15 + pull * 0.4 * (heave ? 1.3 : 0.8)) + (lost ? sgn * 0.9 : 0);
        buddy(c, x, 760 + (lost ? 20 : 0), 1.25, p ? p.color : '#9aa3ad', { kind: p ? p.i : 2, mood: lost ? 'shock' : heave ? 'strain' : 'happy', lean, look: -sgn });
        c.fillStyle = TEAMS[k].color; c.beginPath(); c.roundRect(x - 30, 772, 60, 10, 5); c.fill();
        text(c, p ? p.name : 'CPU', x, 806, { size: 20, color: '#14532d' });
      }
    }
    drawSparks(c, s.sparks);
    // The score, and the shout.
    for (const k of [0, 1]) { const x = k ? W - 260 : 260; c.fillStyle = TEAMS[k].color; c.beginPath(); c.roundRect(x - 200, 40, 400, 96, 26); c.fill(); text(c, `Team ${TEAMS[k].name}`, x, 72, { size: 30, color: '#fff' }); for (let i = 0; i < 2; i++) disc(c, x - 20 + i * 40, 110, 12, i < s.wins[k] ? '#fff' : 'rgba(0,0,0,.25)'); }
    text(c, `Round ${s.round}`, W / 2, 70, { size: 34, color: '#14532d' });
    if (s.t > 0 && !s.rest) { const k = heave ? 1 + (0.36 - ph) * 1.2 : 1; text(c, heave ? 'HEAVE!' : 'ready…', W / 2, 330, { size: (heave ? 150 : 60) * k, color: heave ? '#e0463c' : 'rgba(20,83,45,.5)' }); c.fillStyle = 'rgba(0,0,0,.15)'; c.beginPath(); c.roundRect(W / 2 - 200, 430, 400, 14, 7); c.fill(); c.fillStyle = heave ? '#e0463c' : '#14532d'; c.beginPath(); c.roundRect(W / 2 - 200, 430, 400 * ph, 14, 7); c.fill(); }
    if (s.rest > 0) text(c, `Team ${TEAMS[s.winner].name} wins the pull!`, W / 2, 340, { size: 80, color: TEAMS[s.winner].dark });
    countdown(c, -s.t);
  },

  phone(s, p) {
    const k = side(s, p.id), t = TEAMS[k];
    if (s.rest > 0) return { title: s.winner === k ? 'You won the pull!' : 'In the mud…', text: `Team ${t.name}`, bg: t.color };
    if (s.t < 0) return { title: `Team ${t.name}`, text: 'Shake to pull. Shake hardest on HEAVE!', bg: t.color, buttons: [{ id: 'pull', label: 'PULL', big: true }] };
    const heave = (s.t % BEAT) / BEAT < 0.36;
    return { title: heave ? 'HEAVE!' : 'ready…', text: `Team ${t.name}. Shake on the shout.`, bg: heave ? t.color : t.dark, buttons: [{ id: 'pull', label: 'PULL', big: true }] };
  },
};
