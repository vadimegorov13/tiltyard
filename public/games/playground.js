// The Playground: one person, one phone, and a row of small toys, each built round a single
// thing a phone can sense. The numbers the phone reports are across the top, so you can
// see what each movement actually looks like to a game.
import { W, H } from '../js/kit.js';
import { clamp, rr, label, line } from './playground/lab.js';
import * as orient from './playground/orient.js';
import * as motion from './playground/motion.js';
import * as other from './playground/other.js';

export const STATIONS = [
  orient.pointer, orient.tilt, orient.wheel, orient.twist, orient.balance, orient.pose, orient.flip,
  motion.shake, motion.flick, motion.swing, motion.chop, motion.fishing, motion.still, motion.rhythm, motion.jump,
  other.touch, other.sling, other.mic, other.camera, other.compass, other.buzz, other.secret,
];

const tuneOf = (s, st) => (st.tune ? s.tunes[st.id] ?? st.tune.def : 0);

function enter(s, i) {
  s.i = (i + STATIONS.length) % STATIONS.length;
  s.st = STATIONS[s.i].init();
  s.hist = []; s.nums = []; s.mark = null; s.out = {};
}

export default {
  id: 'playground',
  name: 'Playground',
  tagline: 'Twenty-two small toys for trying what a phone can sense. For one.',
  hold: 'any', players: [1, 1], tags: ['for one', 'testing'], quiet: true,
  how: 'Step through the stations with ◀ and ▶ on your phone. The live readings are at the top of the screen.',

  setup(players) {
    const s = { t: 0, who: players[0]?.id || null, i: 0, st: null, tunes: {}, hist: [], nums: [], mark: null, out: {}, over: null };
    enter(s, 0);
    return s;
  },

  update(s, dt, ctx) {
    s.t += dt;
    // One tester: the first player. If they leave, the next one takes over.
    let p = ctx.players.find((k) => k.id === s.who);
    if (!p) { p = ctx.players[0]; s.who = p?.id || null; }
    if (!p) return;
    const hits = p.input.hits, station = STATIONS[s.i];
    if (hits.next) return enter(s, s.i + 1);
    if (hits.prev) return enter(s, s.i - 1);
    if (hits.quit) { s.over = [{ id: p.id, score: 0 }]; return; }
    if (station.tune) {
      const tn = station.tune, cur = tuneOf(s, station);
      if (hits.more) s.tunes[station.id] = clamp(Math.round((cur + tn.step) * 100) / 100, tn.min, tn.max);
      if (hits.less) s.tunes[station.id] = clamp(Math.round((cur - tn.step) * 100) / 100, tn.min, tn.max);
    }
    const api = { tune: tuneOf(s, station), hit: (id) => hits[id] || 0, buzz: (ms) => ctx.buzz(p.id, ms) };
    const out = station.step(s.st, p.input, dt, api) || {};
    s.nums = out.nums || []; s.mark = out.mark ?? null; s.out = { smooth: out.smooth, bg: out.bg || null, title: out.title || null, text: out.text || null };
    s.hist.push(Math.round(clamp(out.graph ?? 0, 0, 1) * 1000) / 1000);
    if (s.hist.length > 240) s.hist.shift();
    s.sensors = !!p.input.raw && !!p.input.raw.o;
  },

  render(c, s, view) {
    const station = STATIONS[s.i], tune = tuneOf(s, station);
    c.save(); station.draw(c, s.st, view.t, tune); c.restore();

    // Across the top: where we are, what to do, and what the phone is saying right now.
    rr(c, 20, 16, W - 40, 150, 22, 'rgba(12,10,26,.82)');
    label(c, `${s.i + 1} / ${STATIONS.length}  ·  ${station.group.toUpperCase()}`, 44, 40, 16, '#ffd75e', 'left');
    label(c, station.name, 44, 72, 34, '#fff', 'left');
    c.font = '600 15px ui-rounded, system-ui, sans-serif';
    wrap(c, station.how, 44, 106, 330, 19, 'rgba(255,255,255,.75)');
    let x = 400;
    for (const [name, value] of s.nums) {
      c.font = '800 30px ui-rounded, system-ui, sans-serif';
      const w = Math.max(96, c.measureText(value).width + 28, name.length * 8 + 24);
      if (x + w > W - 340) break;
      rr(c, x, 34, w, 84, 14, 'rgba(255,255,255,.08)');
      label(c, name.toUpperCase(), x + w / 2, 54, 12, 'rgba(255,255,255,.6)');
      label(c, value, x + w / 2, 90, 30, '#fff');
      x += w + 8;
    }
    if (station.tune) label(c, `${station.tune.name}: ${tune}${station.tune.unit}   (− and + on the phone)`, 400, 142, 16, '#9fd0ff', 'left', 700);
    else if (s.sensors === false && station.group !== 'Touch' && station.group !== 'Phone as output') label(c, 'No motion readings are arriving from this phone.', 400, 142, 16, '#ffb1a8', 'left', 700);

    // The last four seconds of the main reading, with the level that counts drawn across it.
    const gx = W - 320, gy = 34, gw = 276, gh = 112;
    rr(c, gx, gy, gw, gh, 12, 'rgba(255,255,255,.08)');
    if (s.mark != null) { const y = gy + gh - 6 - clamp(s.mark, 0, 1) * (gh - 12); line(c, gx + 6, y, gx + gw - 6, y, 'rgba(255,93,93,.9)', 2); }
    c.beginPath();
    s.hist.forEach((v, i) => { const px = gx + 6 + (i / 239) * (gw - 12), py = gy + gh - 6 - v * (gh - 12); if (i) c.lineTo(px, py); else c.moveTo(px, py); });
    c.strokeStyle = '#3ddc97'; c.lineWidth = 3; c.lineJoin = 'round'; c.stroke();
  },

  phone(s, p) {
    if (p.id !== s.who) return { title: 'Playground', text: 'One person tests at a time. Watch the screen.', bg: '#33384a' };
    const st = STATIONS[s.i], tune = tuneOf(s, st);
    const buttons = [...(st.buttons || [])];
    if (st.tune) buttons.push({ id: 'less', label: '−', small: true }, { id: 'more', label: '+', small: true });
    buttons.push({ id: 'prev', label: '◀', small: true }, { id: 'next', label: '▶', small: true });
    return {
      title: s.out.title || st.name, text: s.out.text || st.how, bg: s.out.bg || p.color, hold: st.hold, raw: true,
      surface: st.surface || false, ask: st.ask || [], smooth: st.id === 'pointer' ? tune : 5, buttons,
    };
  },
};

function wrap(c, str, x, y, width, lh, color) {
  c.fillStyle = color; c.textAlign = 'left'; c.textBaseline = 'middle';
  let row = '', n = 0;
  for (const word of str.split(' ')) {
    if (c.measureText(row + word).width > width && row) { if (n === 2) { c.fillText(row.trim() + '…', x, y + n * lh); return; } c.fillText(row.trim(), x, y + n * lh); row = ''; n++; }
    row += word + ' ';
  }
  c.fillText(row.trim(), x, y + n * lh);
}
