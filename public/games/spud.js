// Hot Spud: a lit bomb goes round the circle. Flick your phone to throw it on. Do not be holding it when it goes off.
import { W, H, clamp, rank, text, disc, burst, stepSparks, drawSparks, sfx, hear, buddy, rnd } from '../js/kit.js';

const LIVES = 3, FLY = 0.55;
const alive = (s) => s.order.filter((id) => s.lives[id] > 0);

function newFuse(s) { s.fuse = rnd(7, 16); s.fuseMax = s.fuse; }

// Who gets it next: tilt the phone left or right as you flick to choose, otherwise the next one round.
function nextFrom(s, id, lean) {
  const ring = alive(s), i = ring.indexOf(id);
  if (ring.length < 2) return id;
  return ring[(i + (lean < -0.35 ? ring.length - 1 : 1)) % ring.length];
}

export default {
  id: 'spud', name: 'Hot Spud', tagline: 'A lit bomb goes round the circle. Do not be holding it when it goes off.',
  hold: 'any', how: 'When your phone turns red you have the bomb: flick your phone to throw it on. Tilt as you flick to pick left or right.',
  players: [1, 12], tags: ['flick', 'last one standing', '3 min'],

  setup(players) {
    const s = { run: Math.random(), t: -3, order: players.map((p) => p.id), lives: {}, bots: [], holder: null, from: null, fly: 0, held: 0, fuse: 0, fuseMax: 1, boom: 0, sparks: [], out: [], last: -1, tick: 0, think: 0, over: null };
    // Alone, you play two robots.
    if (players.length < 2) { s.bots = ['bot1', 'bot2']; s.order.push(...s.bots); }
    for (const id of s.order) s.lives[id] = LIVES;
    return s;
  },

  update(s, dt, ctx) {
    s.t += dt; stepSparks(s.sparks, dt);
    for (const p of ctx.players) if (!(p.id in s.lives)) { s.lives[p.id] = LIVES; s.order.push(p.id); }
    const here = new Set([...ctx.players.map((p) => p.id), ...s.bots]);
    for (const id of s.order) if (!here.has(id) && s.lives[id] > 0) { s.lives[id] = 0; s.out.push(id); if (s.holder === id) s.holder = null; }
    if (s.t < 0) { const n = Math.ceil(-s.t); if (n !== s.last) { s.last = n; sfx(s, 'tick'); } return; }
    const ring = alive(s);
    if (ring.length <= 1) {
      if (!s.end) { s.end = 0.001; sfx(s, 'win'); }
      s.end += dt;
      if (s.end > 2.5) { const scores = {}; s.out.forEach((id, i) => { scores[id] = i * 10; }); for (const id of ring) scores[id] = (s.order.length + 1) * 10; for (const b of s.bots) delete scores[b]; s.over = rank(scores); }
      return;
    }
    if (s.boom > 0) { s.boom -= dt; if (s.boom <= 0) { s.holder = null; } return; }
    if (!s.holder || s.lives[s.holder] <= 0) { s.holder = ring[Math.floor(Math.random() * ring.length)]; s.from = null; s.fly = 0; s.held = 0; newFuse(s); sfx(s, 'toss'); if (!s.bots.includes(s.holder)) ctx.buzz(s.holder, [80, 60, 80]); }

    s.fuse -= dt; s.held += dt; s.fly = Math.max(0, s.fly - dt);
    // The fuse hisses faster as it runs down.
    s.tick -= dt; if (s.tick <= 0) { s.tick = 0.08 + 0.5 * clamp(s.fuse / s.fuseMax, 0, 1); sfx(s, 'fuse'); }
    if (s.fuse <= 0) {
      const id = s.holder;
      s.lives[id]--; s.boom = 1.8; sfx(s, 'boom');
      if (!s.bots.includes(id)) ctx.buzz(id, 500);
      if (s.lives[id] <= 0) s.out.push(id);
      s.blast = id;
      return;
    }
    if (s.fly > 0) return;                       // still in the air: nobody can throw it yet
    const inp = ctx.players.find((p) => p.id === s.holder)?.input;
    let thrown = false, lean = 0;
    if (inp) { thrown = s.held > 0.35 && !!(inp.hits.flick || inp.hits.toss); lean = inp.tx; }
    else { s.think -= dt; if (s.think <= 0) { s.think = rnd(0.5, 1.8); thrown = s.held > 0.5; lean = Math.random() < 0.3 ? -1 : 0; } }
    if (thrown) {
      const to = nextFrom(s, s.holder, lean);
      s.from = s.holder; s.holder = to; s.fly = FLY; s.held = 0; sfx(s, 'toss');
      if (!s.bots.includes(to)) ctx.buzz(to, [80, 60, 80]);
    }
  },

  render(c, s, view) {
    hear(s);
    const g = c.createRadialGradient(W / 2, 560, 60, W / 2, 560, 900); g.addColorStop(0, '#5a3a2a'); g.addColorStop(0.5, '#2a1c30'); g.addColorStop(1, '#120c1c'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    for (let i = 0; i < 60; i++) disc(c, (i * 409) % W, (i * 233) % 420, 1.5 + (i % 3), `rgba(255,255,255,${0.25 + 0.25 * Math.sin(view.t + i)})`);
    const by = Object.fromEntries(view.players.map((p, i) => [p.id, { ...p, i }]));
    const n = s.order.length, cx = W / 2, cy = 540, rx = Math.min(600, 240 + n * 46), ry = 250;
    const at = (id) => { const i = s.order.indexOf(id), a = (i / n) * Math.PI * 2 - Math.PI / 2; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry + 60]; };
    // The fire in the middle.
    disc(c, cx, cy + 70, 70, 'rgba(0,0,0,.3)');
    for (let i = 0; i < 5; i++) { c.save(); c.translate(cx, cy + 60); c.rotate(i * 1.26); c.fillStyle = '#5c3a1c'; c.beginPath(); c.roundRect(-58, -8, 116, 16, 8); c.fill(); c.restore(); }
    for (let i = 0; i < 3; i++) { const h = 70 + Math.sin(view.t * 9 + i * 2) * 14 - i * 16; c.fillStyle = ['#ff7a2d', '#ffb03a', '#fff3a0'][i]; c.beginPath(); c.moveTo(cx - 34 + i * 10, cy + 56); c.quadraticCurveTo(cx - 20, cy + 56 - h * 0.6, cx + Math.sin(view.t * 6 + i) * 8, cy + 56 - h); c.quadraticCurveTo(cx + 20, cy + 56 - h * 0.6, cx + 34 - i * 10, cy + 56); c.fill(); }
    const order = [...s.order].sort((a, b) => at(a)[1] - at(b)[1]);
    for (const id of order) {
      const [x, y] = at(id), p = by[id], dead = s.lives[id] <= 0, has = s.holder === id && s.fly <= 0, bot = s.bots.includes(id);
      c.globalAlpha = dead ? 0.3 : 1;
      buddy(c, x, y, 1.5, p ? p.color : '#9aa3ad', { kind: p ? p.i : 2, mood: dead ? 'sad' : has ? 'shock' : 'happy', squash: has ? Math.sin(view.t * 30) * 0.3 : 0, look: Math.sign(cx - x) });
      text(c, p ? p.name : bot ? 'Robot' : '', x, y + 34, { size: 22, color: '#fff' });
      for (let i = 0; i < LIVES; i++) text(c, i < s.lives[id] ? '♥' : '♡', x - 22 + i * 22, y + 62, { size: 22, color: '#ff5d5d' });
      c.globalAlpha = 1;
    }
    // The bomb: in someone's hands, or in the air between two.
    if (s.holder && !(s.boom > 0)) {
      let [bx, by2] = at(s.holder); by2 -= 150;
      if (s.fly > 0 && s.from) { const [fx, fy] = at(s.from), k = 1 - s.fly / FLY; bx = fx + (bx - fx) * k; by2 = fy - 150 + (by2 - (fy - 150)) * k - Math.sin(k * Math.PI) * 170; }
      const left = clamp(s.fuse / s.fuseMax, 0, 1), sh = (1 - left) * 5;
      c.save(); c.translate(bx + Math.sin(view.t * 70) * sh, by2);
      disc(c, 0, 0, 44, '#1b1b25'); disc(c, -14, -14, 10, 'rgba(255,255,255,.25)');
      c.fillStyle = '#3a3a48'; c.beginPath(); c.roundRect(-12, -58, 24, 18, 4); c.fill();
      c.strokeStyle = '#c9a56b'; c.lineWidth = 5; c.beginPath(); c.moveTo(0, -58); c.quadraticCurveTo(22, -86, 12 + 26 * left, -80 - 20 * left); c.stroke();
      const sx = 12 + 26 * left, sy = -80 - 20 * left;
      for (let i = 0; i < 6; i++) { const a = view.t * 20 + i; c.strokeStyle = i % 2 ? '#ffd75e' : '#ff7a2d'; c.lineWidth = 3; c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx + Math.cos(a) * 16, sy + Math.sin(a) * 16); c.stroke(); }
      c.restore();
    }
    if (s.boom > 0 && s.blast) {
      const [x, y] = at(s.blast), k = 1 - s.boom / 1.8;
      for (let i = 0; i < 3; i++) disc(c, x, y - 80, (120 + i * 70) * Math.min(1, k * 3) * (1 - k * 0.3), ['rgba(255,243,160,', 'rgba(255,122,45,', 'rgba(80,60,70,'][i] + `${(1 - k) * 0.9})`);
      text(c, 'BOOM!', x, y - 190 - k * 60, { size: 90, color: '#fff3a0', alpha: 1 - k });
    }
    drawSparks(c, s.sparks);
    const ring = alive(s);
    text(c, ring.length > 1 ? `${ring.length} still in` : 'Last one standing!', W / 2, 70, { size: 44 });
    if (s.t < 0) { text(c, String(Math.ceil(-s.t)), W / 2, H / 2, { size: 220 }); text(c, 'When your phone turns red, flick it to throw the bomb on', W / 2, H - 80, { size: 34, alpha: 0.85 }); }
  },

  phone(s, p) {
    if (s.lives[p.id] <= 0) return { title: 'Out!', text: 'Watch the others sweat.', bg: '#33384a' };
    const has = s.holder === p.id && !(s.boom > 0) && s.t >= 0;
    if (s.boom > 0 && s.blast === p.id) return { title: 'BOOM!', text: `${s.lives[p.id]} ${s.lives[p.id] === 1 ? 'life' : 'lives'} left`, bg: '#14122b' };
    if (has) return { title: 'YOU HAVE IT!', text: 'Flick your phone to throw it on!', bg: '#e0263c', gestures: ['flick'], buttons: [{ id: 'toss', label: 'THROW', big: true }] };
    return { title: '♥'.repeat(s.lives[p.id]), text: 'Safe… for now.', bg: p.color, gestures: [] };
  },
};
