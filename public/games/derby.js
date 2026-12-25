// Big Catch: everyone fishes the same lake for ninety seconds. Flick to cast, strike when it bites, wind it in.
import { W, H, rank, text, sfx, hear } from '../js/kit.js';
import { fishing } from './playground/motion.js';

const TIME = 90;

export default {
  id: 'derby', name: 'Big Catch', tagline: 'Ninety seconds, one lake. Land the most fish, measured in centimetres.',
  hold: 'any', how: 'Flick your phone to cast. When it buzzes, jerk it to hook the fish, then wind the phone in circles to reel. Ease off when the line turns red.',
  players: [1, 10], tags: ['flick', 'wind', '2 min'],

  setup(players) {
    const s = { run: Math.random(), t: -3, left: TIME, rods: {}, total: {}, best: {}, last: -1, over: null };
    for (const p of players) { s.rods[p.id] = fishing.init(); s.total[p.id] = 0; s.best[p.id] = 0; }
    return s;
  },

  update(s, dt, ctx) {
    s.t += dt;
    if (s.t < 0) { const n = Math.ceil(-s.t); if (n !== s.last) { s.last = n; sfx(s, 'tick'); } return; }
    if (s.last !== 0) { s.last = 0; sfx(s, 'go'); }
    const before = s.left; s.left -= dt;
    if (before > 10 && s.left <= 10) sfx(s, 'whistle');
    if (s.left <= 0) { s.left = 0; if (!s.done) { s.done = 0.001; sfx(s, 'buzzer'); sfx(s, 'cheer'); } s.done += dt; if (s.done > 3) s.over = rank(s.total); return; }
    for (const p of ctx.players) {
      const st = s.rods[p.id] || (s.rods[p.id] = fishing.init());
      if (!(p.id in s.total)) { s.total[p.id] = 0; s.best[p.id] = 0; }
      const was = st.caught, ph = st.ph;
      const out = fishing.step(st, p.input, dt, { tune: 12, hit: (id) => p.input.hits[id] || 0, buzz: (ms) => ctx.buzz(p.id, ms) });
      st.view = { title: out.title, bg: out.bg, now: out.nums.find((n) => n[0] === 'Now')[1] };
      if (st.ph !== ph) { if (st.ph === 'cast') sfx(s, 'swing'); else if (st.ph === 'wait' && ph === 'cast') sfx(s, 'splash'); else if (st.ph === 'bite') sfx(s, 'bite'); else if (st.ph === 'ready' && st.last.includes('snapped')) sfx(s, 'wrong'); }
      if (st.caught > was && st.fish) { s.total[p.id] += st.fish.size; s.best[p.id] = Math.max(s.best[p.id], st.fish.size); sfx(s, 'pick'); }
    }
  },

  render(c, s, view) {
    hear(s);
    // Each angler has their own stretch of water: the whole fishing scene, shrunk into a tile.
    const ps = view.players.filter((p) => s.rods[p.id]), n = Math.max(1, ps.length);
    // Lay the tiles out however shows each lake largest.
    let cols = 1, k = 0;
    for (let cc = 1; cc <= 5; cc++) { const kk = Math.min(W / cc / W, (H - 90) / Math.ceil(n / cc) / (H - 170)); if (kk > k + 0.001) { k = kk; cols = cc; } }
    const rows = Math.ceil(n / cols), tw = W / cols, th = (H - 90) / rows;
    c.fillStyle = '#12233a'; c.fillRect(0, 0, W, H);
    ps.forEach((p, i) => {
      const x = (i % cols) * tw, y = 90 + Math.floor(i / cols) * th, st = s.rods[p.id];
      c.save(); c.beginPath(); c.roundRect(x + 6, y + 6, tw - 12, th - 12, 18); c.clip();
      // Sky above and water below, so a tile taller or wider than the scene still looks whole.
      c.fillStyle = '#8fd0ff'; c.fillRect(x, y, tw, th / 2); c.fillStyle = '#1f5f96'; c.fillRect(x, y + th / 2, tw, th / 2);
      c.translate(x + (tw - W * k) / 2, y - 170 * k + (th - (H - 170) * k) / 2); c.scale(k, k);
      fishing.draw(c, st, view.t + i * 0.7);
      c.restore();
      c.strokeStyle = view.pov === p.id ? '#fff' : p.color; c.lineWidth = view.pov === p.id ? 8 : 5; c.beginPath(); c.roundRect(x + 6, y + 6, tw - 12, th - 12, 18); c.stroke();
      c.fillStyle = p.color; c.beginPath(); c.roundRect(x + 16, y + 16, Math.min(tw - 32, 330), 46, 14); c.fill();
      text(c, `${p.name}  ·  ${s.total[p.id]} cm`, x + 30, y + 40, { size: 24, color: '#14122b', align: 'left' });
    });
    c.fillStyle = 'rgba(12,10,26,.9)'; c.fillRect(0, 0, W, 90);
    text(c, 'BIG CATCH', 40, 46, { size: 40, align: 'left', color: '#ffd75e' });
    const lead = [...ps].sort((a, b) => s.total[b.id] - s.total[a.id])[0];
    if (lead && s.total[lead.id]) text(c, `${lead.name} leads with ${s.total[lead.id]} cm`, W / 2, 46, { size: 30 });
    text(c, `${Math.floor(s.left / 60)}:${String(Math.ceil(s.left % 60) % 60).padStart(2, '0')}`, W - 40, 46, { size: 48, align: 'right', color: s.left < 11 ? '#ff5d5d' : '#fff' });
    if (s.t < 0) { c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(0, 0, W, H); text(c, String(Math.ceil(-s.t)), W / 2, H / 2, { size: 220 }); text(c, 'Flick to cast  ·  jerk when it bites  ·  wind in circles to reel', W / 2, H - 100, { size: 38 }); }
    if (s.done) { c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(0, 0, W, H); text(c, 'Lines in!', W / 2, H / 2, { size: 160 }); }
  },

  phone(s, p) {
    const st = s.rods[p.id];
    if (!st || s.t < 0) return { title: 'Big Catch', text: 'Flick your phone to cast when it starts.', bg: p.color, raw: true };
    const v = st.view || {};
    return { title: v.title || `${s.total[p.id]} cm`, text: st.ph === 'reel' ? (st.running ? 'It is running: ease off!' : 'Wind the phone in circles') : st.ph === 'ready' ? (st.show > 0 ? st.last : 'Flick to cast') : st.ph === 'wait' ? 'Wait for it…' : st.ph === 'bite' ? 'Jerk the phone NOW' : '…', bg: v.bg || p.color, raw: true };
  },
};
