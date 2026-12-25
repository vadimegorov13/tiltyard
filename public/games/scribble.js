// Scribble Guess: one draws on their phone, everyone else picks what it is. Quick guesses score more.
import { W, H, clamp, rank, text, disc, sfx, hear, buddy } from '../js/kit.js';

const WORDS = ['cat', 'house', 'tree', 'car', 'sun', 'fish', 'boat', 'apple', 'cake', 'ghost', 'robot', 'pizza', 'snake', 'rocket', 'guitar', 'bicycle', 'umbrella', 'snowman', 'spider', 'banana', 'crown', 'elephant', 'ladder', 'moon', 'flower', 'hat', 'shoe', 'key', 'clock', 'bridge', 'castle', 'dragon', 'rainbow', 'cactus', 'penguin', 'ice cream', 'balloon', 'anchor', 'candle', 'kite', 'mushroom', 'glasses', 'whale', 'volcano', 'tent', 'butterfly', 'lightbulb', 'skateboard', 'octopus', 'windmill', 'mountain', 'trumpet', 'carrot', 'bee', 'egg', 'cloud', 'heart', 'star', 'door', 'chair'];
const DRAW = 32, SHOW = 4;
const pick = (list, n, not) => { const out = []; while (out.length < n) { const w = list[Math.floor(Math.random() * list.length)]; if (w !== not && !out.includes(w)) out.push(w); } return out; };

function begin(s, ids) {
  const artist = ids[s.round % ids.length];
  const word = pick(WORDS.filter((w) => !s.used.includes(w)), 1)[0];
  s.used.push(word);
  s.artist = artist; s.word = word; s.left = DRAW; s.phase = 'draw'; s.strokes = []; s.cur = null; s.guess = {}; s.ink = 0;
  s.choices = [word, ...pick(WORDS, 3, word)].sort(() => Math.random() - 0.5);
}

export default {
  id: 'scribble', name: 'Scribble Guess', tagline: 'One draws on their phone. Everyone else races to pick what it is.',
  hold: 'any', how: 'When it is your turn, draw the word with your finger. Otherwise tap what you think it is: quicker is worth more.',
  players: [2, 12], tags: ['draw', 'guess', '5 min'],

  setup(players) {
    const s = { run: Math.random(), t: 0, round: 0, rounds: Math.max(3, Math.min(8, players.length * (players.length < 4 ? 2 : 1))), used: [], score: {}, phase: 'wait', strokes: [], guess: {}, choices: [], over: null };
    for (const p of players) s.score[p.id] = 0;
    if (players.length >= 2) begin(s, players.map((p) => p.id));
    return s;
  },

  update(s, dt, ctx) {
    s.t += dt;
    const ids = ctx.players.map((p) => p.id);
    for (const id of ids) if (!(id in s.score)) s.score[id] = 0;
    if (ids.length < 2) { s.phase = 'wait'; s.lonely = (s.lonely || 0) + dt; if (s.lonely > 6) s.over = rank(s.score); return; }
    s.lonely = 0;
    if (s.phase === 'wait' || !ids.includes(s.artist)) return begin(s, ids);

    if (s.phase === 'show') { s.left -= dt; if (s.left <= 0) { s.round++; if (s.round >= s.rounds) s.over = rank(s.score); else begin(s, ids); } return; }

    // The drawing: the artist's finger, as the phone reports it.
    const artist = ctx.players.find((p) => p.id === s.artist), t = artist.input.raw?.t || [];
    if (artist.input.hits.wipe) { s.strokes = []; s.cur = null; s.ink = 0; }
    if (t.length && s.ink < 900) {
      const p = [Math.round(t[0][0] * 1000) / 1000, Math.round(t[0][1] * 1000) / 1000];
      if (!s.cur) { s.cur = [p]; s.strokes.push(s.cur); s.ink++; }
      else { const last = s.cur[s.cur.length - 1]; if (Math.hypot(p[0] - last[0], p[1] - last[1]) > 0.006) { s.cur.push(p); s.ink++; } }
    } else s.cur = null;
    // After a snapshot round-trip the current stroke is a copy: always write to the last one in the list.
    if (s.cur && s.strokes[s.strokes.length - 1] !== s.cur) s.cur = s.strokes[s.strokes.length - 1];

    s.left -= dt;
    for (const p of ctx.players) {
      if (p.id === s.artist || s.guess[p.id]) continue;
      s.choices.forEach((w, i) => {
        if (!p.input.hits[`pick${i}`] || s.guess[p.id]) return;
        const right = w === s.word, pts = right ? Math.round(40 + 60 * clamp(s.left / DRAW, 0, 1)) : 0;
        s.guess[p.id] = { right, pts, w };
        if (right) { s.score[p.id] += pts; s.score[s.artist] += 25; sfx(s, 'right'); ctx.buzz(p.id, 60); } else { sfx(s, 'wrong'); ctx.buzz(p.id, [30, 40, 30]); }
      });
    }
    const guessers = ids.filter((id) => id !== s.artist);
    if (s.left <= 0 || guessers.every((id) => s.guess[id])) { s.phase = 'show'; s.left = SHOW; sfx(s, guessers.some((id) => s.guess[id]?.right) ? 'cheer' : 'lose'); }
    else if (s.left < 5 && Math.floor(s.left) !== Math.floor(s.left + dt)) sfx(s, 'tick');
  },

  render(c, s, view) {
    hear(s);
    c.fillStyle = '#ffcf5c'; c.fillRect(0, 0, W, H);
    for (let i = 0; i < 14; i++) { c.save(); c.translate((i * 263) % W, (i * 197) % H); c.rotate(i); c.fillStyle = 'rgba(255,255,255,.18)'; c.beginPath(); c.roundRect(-60, -10, 120, 20, 10); c.fill(); c.restore(); }
    const by = Object.fromEntries(view.players.map((p, i) => [p.id, { ...p, i }])), artist = by[s.artist];
    // The paper.
    const px = 330, py = 130, pw = 940, ph = 640;
    c.save(); c.translate(px + pw / 2, py + ph / 2); c.rotate(-0.012); c.translate(-pw / 2, -ph / 2);
    c.fillStyle = 'rgba(0,0,0,.18)'; c.beginPath(); c.roundRect(10, 14, pw, ph, 10); c.fill();
    c.fillStyle = '#fffdf6'; c.beginPath(); c.roundRect(0, 0, pw, ph, 10); c.fill();
    c.strokeStyle = artist?.color || '#14122b'; c.lineWidth = 12; c.lineCap = 'round'; c.lineJoin = 'round';
    for (const st of s.strokes) { c.beginPath(); st.forEach((p, i) => (i ? c.lineTo(p[0] * pw, p[1] * ph) : c.moveTo(p[0] * pw, p[1] * ph))); if (st.length === 1) c.lineTo(st[0][0] * pw + 0.1, st[0][1] * ph); c.stroke(); }
    c.restore();
    if (s.phase === 'wait') { text(c, 'Scribble Guess needs at least two players', W / 2, H / 2, { size: 50, color: '#14122b' }); return; }
    // Who is drawing, and the clock.
    if (artist) { buddy(c, 170, 330, 2, artist.color, { kind: artist.i, mood: 'happy' }); text(c, artist.name, 170, 372, { size: 34, color: '#14122b' }); text(c, 'is drawing', 170, 408, { size: 22, color: '#14122b', alpha: 0.7 }); }
    text(c, `Round ${Math.min(s.round + 1, s.rounds)} of ${s.rounds}`, 170, 80, { size: 28, color: '#14122b' });
    if (s.phase === 'draw') {
      c.fillStyle = 'rgba(20,18,43,.2)'; c.beginPath(); c.roundRect(px, 80, pw, 22, 11); c.fill();
      c.fillStyle = s.left < 6 ? '#e0263c' : '#14122b'; c.beginPath(); c.roundRect(px, 80, Math.max(22, pw * clamp(s.left / DRAW, 0, 1)), 22, 11); c.fill();
      text(c, 'What is it? Tap your answer on your phone.', px + pw / 2, 820, { size: 34, color: '#14122b' });
    } else {
      c.fillStyle = '#14122b'; c.beginPath(); c.roundRect(px + 120, 776, pw - 240, 96, 30); c.fill();
      text(c, `It was: ${s.word}`, px + pw / 2, 824, { size: 56, color: '#ffcf5c' });
    }
    // Everyone else down the right: who has answered, and after the reveal, who was right.
    const others = view.players.filter((p) => p.id !== s.artist);
    others.forEach((p, i) => {
      const g = s.guess[p.id], y = 170 + i * Math.min(110, 660 / Math.max(1, others.length)), x = 1330;
      c.fillStyle = 'rgba(255,255,255,.7)'; c.beginPath(); c.roundRect(x, y - 38, 250, 76, 22); c.fill();
      buddy(c, x + 44, y + 28, 0.85, p.color, { kind: by[p.id].i, mood: s.phase === 'show' ? (g?.right ? 'happy' : 'sad') : g ? 'happy' : 'strain' });
      text(c, p.name.slice(0, 9), x + 84, y - 12, { size: 22, color: '#14122b', align: 'left' });
      text(c, s.phase === 'show' ? (g ? (g.right ? `+${g.pts}` : `"${g.w}"`) : 'no answer') : g ? 'answered' : 'thinking…', x + 84, y + 14, { size: 18, color: s.phase === 'show' && g?.right ? '#1f8f5a' : 'rgba(20,18,43,.7)', align: 'left' });
      if (s.phase !== 'show' && g) { disc(c, x + 222, y, 16, '#1f8f5a'); text(c, '✓', x + 222, y + 1, { size: 20 }); }
    });
  },

  phone(s, p) {
    if (s.phase === 'wait') return { title: 'Scribble Guess', text: 'Waiting for a second player…', bg: p.color };
    if (p.id === s.artist) {
      if (s.phase === 'show') return { title: 'Nice drawing', text: `${Object.values(s.guess).filter((g) => g.right).length} got it.`, bg: p.color };
      return { title: s.word.toUpperCase(), text: 'Draw it below. No letters!', bg: p.color, raw: true, surface: 'Draw here', buttons: [{ id: 'wipe', label: 'Start again', small: true }] };
    }
    const g = s.guess[p.id];
    if (s.phase === 'show') return { title: g?.right ? `+${g.pts}` : s.word, text: g?.right ? 'You got it!' : `It was "${s.word}".`, bg: g?.right ? '#1f8f5a' : '#b0483a' };
    if (g) return { title: g.right ? 'Yes!' : 'Nope', text: g.right ? `+${g.pts} points` : 'Wait for the others.', bg: g.right ? '#1f8f5a' : '#b0483a' };
    return { title: 'What is it?', text: 'Quicker is worth more. One guess only.', bg: p.color, buttons: s.choices.map((w, i) => ({ id: `pick${i}`, label: w })) };
  },
};
