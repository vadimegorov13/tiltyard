// Night Shift: the whole room is one crew keeping a factory running to a beat. Every sixteen
// seconds everyone is dealt a new job: some look up at the screen, some down at their phone,
// some work in a pair and have to shout. All the jobs feed one meter. The run always finishes,
// and ends in stars, not a ranking.
import { W, H, clamp, text, disc, sfx, hear, buddy } from '../js/kit.js';
import { follow } from '../js/sound.js';
import { deal } from './nightshift/deal.js';
import { target, par, settle, grade, nextTier, offBeat, SHIFTS, FINALE, BASE } from './nightshift/score.js';
import * as up from './nightshift/jobs-up.js';
import * as down from './nightshift/jobs-down.js';
import * as pair from './nightshift/jobs-pair.js';
import { drawFloor } from './nightshift/floor.js';

export const JOBS = Object.fromEntries([up.rivets, up.pump, up.catcher, up.crank, up.forklift, down.punch, down.dial, down.sorter, pair.levers, pair.conductor].map((j) => [j.id, j]));
const CATALOG = Object.values(JOBS).map((j) => ({ id: j.id, look: j.look }));
const BW = up.BW, BH = up.BH, HEAD = 64, STRIP = 190;   // STRIP: room under each machine for its crew to stand

export const BRIEF = 24;                       // beats of briefing: eight to read, sixteen to tap along
const TOTAL = SHIFTS.length + FINALE;
const isFinale = (i) => i >= SHIFTS.length;
const lenOf = (i) => (isFinale(i) ? 16 : 32);   // beats in a shift
const dealOf = (i) => (isFinale(i) ? 2 : 4);    // of which, beats spent reading the new job card
const IDLE = { x: 0.5, y: 0.5, tx: 0, ty: 0, energy: 0, spin: 0, hits: {}, held: {}, raw: null, lat: 0 };
const LOOK = { up: 'LOOK UP', down: 'LOOK DOWN', pair: 'TEAM UP' };

// What the host browser remembers between runs: the quiet difficulty and what the crew does best.
const KEY = 'tiltyard-nightshift';
const recall = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const remember = (o) => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { /* not in a browser, or storage is off */ } };

const workBeat = (s) => s.sb - dealOf(s.shift);

function startShift(s, ids) {
  s.n = Math.max(1, ids.length);
  s.len = lenOf(s.shift); s.sb = 0; s.meter = 0; s.goal = target(s.n, s.shift, s.tier); s.swapped = false;
  s.twist = s.shift === 5 ? (Math.random() < 0.5 ? 'blackout' : 'swap') : s.shift === 6 ? 'overtime' : '';
  s.bpm = s.twist === 'overtime' ? 138 : 120;
  const d = deal(ids, s.shift, s.hist, CATALOG, Math.random, s.prefer);
  // One machine per job dealt; a pair shares one.
  s.jobs = []; s.assign = {};
  for (const id of ids) {
    const { job, role } = d[id];
    let m = JOBS[job].look === 'pair' ? s.jobs.find((k) => k.job === job && k.crew[role] == null) : null;
    if (!m) { m = { id: ++s.mid, job, crew: [], js: JOBS[job].init(), pts: 0 }; s.jobs.push(m); }
    m.crew[role] = id; s.assign[id] = { at: s.jobs.indexOf(m), role };
  }
  sfx(s, 'switch');
}

function endShift(s) {
  const r = settle(s.meter, s.goal, s.bank);
  s.bank = Math.round(r.bank); s.total += s.meter; if (r.hit) s.hits++;
  s.verdict = { hit: r.hit, saved: r.saved, short: Math.max(0, Math.ceil(s.goal - s.meter)), over: Math.max(0, Math.floor(s.meter - s.goal)), t: 0 };
  sfx(s, r.hit ? (r.saved ? 'right' : 'level') : 'wrong');
  // Remember how each job went, to name the one that cost most (a job, never a person).
  const share = (lenOf(s.shift) - dealOf(s.shift)) / 28 * (isFinale(s.shift) ? 2 : 1);
  for (const m of s.jobs) { const st = s.stats[m.job] || (s.stats[m.job] = { got: 0, due: 0 }); st.got += m.pts; st.due += BASE * m.crew.filter(Boolean).length * share; }
}

function finish(s, ids) {
  const g = grade(s.total, s.n, s.tier);
  const ranked = Object.entries(s.stats).filter(([, v]) => v.due > 0).map(([id, v]) => [id, v.got / v.due]).sort((a, b) => a[1] - b[1]);
  const worst = ranked[0] && ranked[0][1] < 0.95 ? { name: JOBS[ranked[0][0]].name, icon: JOBS[ranked[0][0]].icon, tip: JOBS[ranked[0][0]].tip } : null;
  const personal = {};
  for (const id of ids) { const p = s.mine[id]; personal[id] = p && p.best >= 3 ? `Your best: ${p.best} in a row on ${JOBS[p.job].name}.` : `You made ${Math.round(p?.pts || 0)} for the crew.`; }
  s.summary = { team: true, ...g, hits: s.hits, shifts: TOTAL, worst, personal, combo: s.bestCombo };
  const mem = recall(), runs = [...(mem.runs || []), g.stars].slice(-6);
  remember({ tier: nextTier(s.tier, runs), runs, best: ranked.slice(-3).reverse().map(([id]) => id) });
  s.over = ids.map((id) => ({ id, score: Math.round(s.mine[id]?.pts || 0) }));
}

export default {
  id: 'nightshift', name: 'Night Shift', tagline: 'One crew, one factory, a new job every sixteen seconds. Hit the target together.',
  hold: 'any', how: 'Your phone deals you a job. Some you do looking up, some looking down, some by shouting to a partner. Do it on the beat.',
  players: [1, 10], tags: ['one team', 'rhythm', '3 min'], quiet: true,

  setup(players) {
    const mem = recall();
    return {
      run: Math.random(), t: 0, phase: 'brief', bpm: 120, abs: 0, sb: 0, shift: -1, len: BRIEF, twist: '', swapped: false,
      n: Math.max(1, players.length), tier: mem.tier || 1, prefer: mem.best || [], hist: {}, jobs: [], assign: {}, names: {},
      meter: 0, goal: 1, bank: 0, total: 0, hits: 0, verdict: null, combo: 0, bestCombo: 0, layers: 0,
      taps: [], off: 0, stats: {}, mine: {}, mid: 0, summary: null, over: null,
    };
  },

  update(s, dt, ctx) {
    s.t += dt;
    const step = (dt * s.bpm) / 60;
    s.abs += step; s.sb += step;
    const ids = ctx.players.map((p) => p.id), inputs = Object.fromEntries(ctx.players.map((p) => [p.id, p.input]));
    for (const p of ctx.players) { s.names[p.id] = p.name; if (!s.mine[p.id]) s.mine[p.id] = { pts: 0, streak: 0, best: 0, job: 'rivets' }; }
    if (s.verdict) { s.verdict.t += dt; }

    if (s.phase === 'brief') {
      // Tap along: how far off the beat the crew taps is how late this room hears and sees it.
      if (s.sb >= 8) for (const p of ctx.players) if (p.input.hits.tap) { const o = offBeat(s.sb, s.bpm, 1, 0, (p.input.lat || 0) / 1000); if (Math.abs(o.ms) < 240) s.taps.push(Math.round(o.ms)); sfx(s, 'tick'); }
      if (s.sb >= BRIEF) {
        if (s.taps.length >= 4) { const sorted = [...s.taps].sort((a, b) => a - b); s.off = clamp(sorted[Math.floor(sorted.length / 2)] / 1000, -0.2, 0.25); }
        s.phase = 'shift'; s.shift = 0; startShift(s, ids);
      }
      return;
    }
    if (s.phase === 'end') { if (s.sb >= 6 && !s.over) finish(s, ids); return; }

    // ---- a shift
    const wb = workBeat(s), mult = isFinale(s.shift) ? 2 : 1;
    // Hot Swap: halfway through, everyone working alone moves one machine along.
    if (s.twist === 'swap' && !s.swapped && s.sb >= s.len / 2 + 2) {
      s.swapped = true;
      const solo = s.jobs.filter((m) => JOBS[m.job].look !== 'pair'), who = solo.map((m) => m.crew[0]);
      if (solo.length > 1) { solo.forEach((m, i) => { m.crew[0] = who[(i + 1) % who.length]; s.assign[m.crew[0]] = { at: s.jobs.indexOf(m), role: 0 }; }); sfx(s, 'switch'); }
    }
    s.jobs.forEach((m) => {
      const job = JOBS[m.job], crew = [0, 1].slice(0, job.look === 'pair' ? 2 : 1).map((r) => inputs[m.crew[r]] || IDLE);
      const ck = { beat: wb, bpm: s.bpm, dt, late: crew.map((inp) => (inp.lat || 0) / 1000 + s.off) };
      const api = {
        hit: (i, id) => crew[i].hits[id] || 0,
        good: (i) => { s.combo++; s.bestCombo = Math.max(s.bestCombo, s.combo); const me = s.mine[m.crew[i]]; if (me) { me.streak++; if (me.streak > me.best) { me.best = me.streak; me.job = m.job; } } },
        miss: (i) => { s.combo = 0; const me = s.mine[m.crew[i]]; if (me) me.streak = 0; },
        sfx: (k) => sfx(s, k), buzz: (i, ms) => { if (m.crew[i]) ctx.buzz(m.crew[i], ms); },
      };
      const got = job.step(m.js, crew, ck, api) || 0;
      if (wb >= 0 && got) {
        m.pts = Math.max(0, m.pts + got * mult); s.meter = Math.max(0, s.meter + got * mult);
        const share = got * mult / crew.length; for (const id of m.crew) if (s.mine[id]) s.mine[id].pts = Math.max(0, s.mine[id].pts + share);
      }
    });
    s.layers = s.combo >= 40 ? 3 : s.combo >= 18 ? 2 : s.combo >= 6 ? 1 : 0;
    if (s.sb >= s.len - 4 && s.sb - step < s.len - 4 && s.meter < s.goal) sfx(s, 'whistle');      // the crunch: one bar left and still short

    if (s.sb >= s.len) {
      endShift(s);
      s.shift++;
      if (s.shift >= TOTAL) { s.phase = 'end'; s.sb = 0; s.jobs = []; s.assign = {}; s.bpm = 120; sfx(s, 'cheer'); }
      else startShift(s, ids);
    }
  },

  render(c, s, view) {
    hear(s);
    follow(s.phase === 'end' ? null : 'shift', s.abs, s.bpm, s.layers);
    const t = view.t, by = Object.fromEntries(view.players.map((p, i) => [p.id, { ...p, i }])), beat = s.sb % 4, pulse = 1 - (s.sb % 1);

    // ---- where the machines go: one cell each, the readout on top and the crew under it
    const tiles = s.jobs.length, area = { x: 24, y: 176, w: W - 48, h: H - 196 };
    let cols = 1, k = 0;
    for (let cc = 1; cc <= 5; cc++) { const rows = Math.ceil(tiles / cc), kk = Math.min((area.w / cc - 16) / BW, (area.h / rows - 16) / (BH + HEAD + STRIP)); if (kk > k + 0.001) { k = kk; cols = cc; } }
    const rows = Math.ceil(tiles / cols) || 1, tw = area.w / cols, th = area.h / rows, wb = workBeat(s);
    const cell = (i) => ({ x: area.x + (i % cols) * tw + (tw - BW * k) / 2, y: area.y + Math.floor(i / cols) * th + (th - (BH + HEAD + STRIP) * k) / 2 });

    // The factory floor in 3D, with everyone's own character at their machine.
    const slots = s.phase === 'shift' ? s.jobs.map((m, i) => { const p = cell(i); return { id: m.id, job: m.job, pts: m.pts, x: p.x + (BW * k) / 2, y: p.y + (BH + HEAD + STRIP * 0.9) * k, w: BW * k, h: STRIP * k, crew: m.crew.map((id, role) => by[id] && { id, role, look: by[id].look, color: by[id].color }).filter(Boolean) }; }) : [];
    const busy = new Set(slots.flatMap((sl) => sl.crew.map((m) => m.id)));
    const loose = view.players.filter((p) => !busy.has(p.id)).map((p) => ({ id: p.id, look: p.look, color: p.color }));
    const tilt = {}; for (const m of s.jobs) if (m.job === 'forklift') tilt[m.crew[0]] = m.js.x;
    const floor = drawFloor(c.canvas, c, slots, loose, { beat: s.sb, phase: s.phase, t, combo: s.combo, tx: tilt, lineup: s.phase !== 'shift' });
    if (!floor) {
      const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#1d2733'); g.addColorStop(1, '#10161f'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    }

    if (s.phase === 'brief') return brief(c, s, view, t, pulse, floor);
    const dark = s.twist === 'blackout' && wb >= 0 && Math.floor(wb / 4) % 3 === 1;       // lights out for one bar in every three
    s.jobs.forEach((m, i) => {
      const job = JOBS[m.job], { x, y } = cell(i);
      const crew = m.crew.map((id) => by[id]).filter(Boolean), mine = view.pov && m.crew.includes(view.pov);
      c.save(); c.translate(x, y); c.scale(k, k);
      c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.roundRect(4, 8, BW, BH + HEAD, 22); c.fill();
      c.beginPath(); c.roundRect(0, 0, BW, BH + HEAD, 22); c.save(); c.clip();
      c.translate(0, HEAD); job.draw(c, m.js, t, { beat: wb, bpm: s.bpm }); c.translate(0, -HEAD);
      if (dark) { c.fillStyle = 'rgba(6,8,14,.93)'; c.fillRect(0, HEAD, BW, BH); text(c, 'LIGHTS OUT', BW / 2, HEAD + BH / 2, { size: 40, color: '#51586a' }); }
      // Who is on it, and where they should be looking.
      c.fillStyle = job.look === 'up' ? '#ffd75e' : job.look === 'down' ? '#7fd6ff' : '#ff8fc7'; c.fillRect(0, 0, BW, HEAD);
      text(c, `${job.icon} ${job.name}`, 16, HEAD / 2 + 1, { size: 28, color: '#14122b', align: 'left' });
      let nx = BW - 14;
      [...crew].reverse().forEach((p) => { c.font = '700 22px Fredoka, ui-rounded, system-ui, sans-serif'; const w = c.measureText(p.name).width + 46; c.fillStyle = p.color; c.beginPath(); c.roundRect(nx - w, 12, w, 40, 20); c.fill(); buddy(c, nx - w + 20, 48, 0.42, '#14122b', { kind: p.i }); text(c, p.name, nx - 10, 33, { size: 22, color: '#14122b', align: 'right' }); nx -= w + 8; });
      // The first bar of a shift is for finding your machine: a big card over it.
      if (wb < 0) {
        c.fillStyle = 'rgba(16,22,31,.9)'; c.fillRect(0, HEAD, BW, BH);
        text(c, job.icon, BW / 2, HEAD + 86, { size: 96 });
        text(c, job.verb, BW / 2, HEAD + 176, { size: 58, color: '#fff' });
        text(c, job.look === 'pair' ? crew.map((p, r) => `${p.name}: ${job.roles[m.crew.indexOf(p.id)] || job.roles[r]}`).join('  ·  ') : `${crew[0]?.name || ''} · ${LOOK[job.look]}`, BW / 2, HEAD + 236, { size: 26, color: job.look === 'up' ? '#ffd75e' : job.look === 'down' ? '#7fd6ff' : '#ff8fc7' });
      }
      c.restore();
      c.lineWidth = mine ? 9 : 5; c.strokeStyle = mine ? '#fff' : 'rgba(255,255,255,.16)'; c.beginPath(); c.roundRect(0, 0, BW, BH + HEAD, 22); c.stroke();
      c.restore();
    });

    // ---- across the top: which shift, the meter and its target, the beat, the run so far
    const fin = isFinale(s.shift);
    c.fillStyle = 'rgba(8,10,18,.82)'; c.beginPath(); c.roundRect(20, 16, W - 40, 144, 26); c.fill();
    text(c, s.phase === 'end' ? 'CLOCKING OFF' : fin ? `FINALE ${s.shift - SHIFTS.length + 1} / ${FINALE}` : `SHIFT ${s.shift + 1} / ${SHIFTS.length}`, 48, 50, { size: 22, color: fin ? '#ff8fc7' : '#ffd75e', align: 'left' });
    text(c, s.twist === 'blackout' ? 'Blackout!' : s.twist === 'overtime' ? 'Overtime!' : s.twist === 'swap' ? 'Hot Swap!' : fin ? 'Double pay' : 'Night Shift', 48, 92, { size: 44, align: 'left', color: s.twist || fin ? '#ff8fc7' : '#fff' });
    text(c, s.twist === 'blackout' ? 'the lights will go: keep the beat' : s.twist === 'overtime' ? 'the line speeds up' : s.twist === 'swap' ? 'everyone moves along at half time' : `${s.hits} of ${Math.max(0, s.shift)} shifts made`, 48, 132, { size: 18, align: 'left', alpha: 0.7 });

    const mx = 440, mw = 720, my = 62, span = s.goal * 1.3, left = s.len - s.sb;
    const done = clamp(s.meter / span, 0, 1), need = s.goal / span, pace = clamp(wb / (s.len - dealOf(s.shift)), 0, 1) * need;
    const short = s.meter < s.goal, crunch = left < 4 && short && s.phase === 'shift';
    c.fillStyle = 'rgba(255,255,255,.1)'; c.beginPath(); c.roundRect(mx, my, mw, 44, 22); c.fill();
    c.fillStyle = !short ? '#3ddc97' : crunch && Math.floor(s.sb * 2) % 2 ? '#ff5d5d' : '#ffc145'; c.beginPath(); c.roundRect(mx, my, Math.max(44, mw * done), 44, 22); c.fill();
    c.fillStyle = 'rgba(255,255,255,.45)'; c.fillRect(mx + mw * pace - 2, my - 4, 4, 52);                              // the pace you need
    c.fillStyle = '#fff'; c.fillRect(mx + mw * need - 3, my - 12, 6, 68); text(c, 'TARGET', mx + mw * need, my - 24, { size: 15 });
    c.font = '700 24px Fredoka, ui-rounded, system-ui, sans-serif'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.lineWidth = 5; c.strokeStyle = 'rgba(8,10,18,.75)'; c.strokeText(`${Math.floor(s.meter)} / ${s.goal}`, mx + 20, my + 23);
    text(c, `${Math.floor(s.meter)} / ${s.goal}`, mx + 20, my + 23, { size: 24, color: '#fff', align: 'left' });
    text(c, s.bank > 0 ? `+${s.bank} in the bank` : 'nothing banked yet', mx, my + 74, { size: 18, align: 'left', color: s.bank > 0 ? '#3ddc97' : 'rgba(255,255,255,.5)' });
    text(c, wb < 0 ? 'find your machine…' : `${Math.max(0, Math.ceil((left * 60) / s.bpm))} s`, mx + mw, my + 74, { size: 18, align: 'right', color: crunch ? '#ff5d5d' : '#fff' });

    for (let i = 0; i < 4; i++) disc(c, 1250 + i * 44, 62, Math.floor(beat) === i ? 17 + pulse * 5 : 13, Math.floor(beat) === i ? (i === 0 ? '#ffd75e' : '#fff') : 'rgba(255,255,255,.18)');
    text(c, s.combo >= 3 ? `${s.combo} in a row` : 'find the beat', 1316, 106, { size: 22, color: s.combo >= 18 ? '#3ddc97' : s.combo >= 3 ? '#ffd75e' : 'rgba(255,255,255,.5)' });
    // The night so far, against the stars.
    const p0 = par(s.n, s.tier), run = s.total + s.meter;
    for (let i = 0; i < 3; i++) star(c, 1460 + i * 44, 60, 17, run >= p0 * [1, 1.17, 1.35][i] ? '#ffd75e' : 'rgba(255,255,255,.16)');
    c.fillStyle = 'rgba(255,255,255,.12)'; c.beginPath(); c.roundRect(1440, 92, 128, 10, 5); c.fill();
    c.fillStyle = '#ffd75e'; c.beginPath(); c.roundRect(1440, 92, Math.max(10, 128 * clamp(run / (p0 * 1.35), 0, 1)), 10, 5); c.fill();
    text(c, 'the night so far', 1504, 124, { size: 15, alpha: 0.6 });

    // ---- the calls
    if (s.phase === 'shift' && s.sb < 1.6) { const a = clamp(1.6 - s.sb, 0, 1), z = 1 + s.sb * 0.25; c.save(); c.translate(W / 2, H / 2 + 60); c.rotate(-0.06); c.scale(z, z); c.fillStyle = `rgba(255,215,94,${a})`; c.font = '400 190px "Lilita One", ui-rounded, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 18; c.strokeStyle = `rgba(20,18,43,${a})`; c.strokeText('SWITCH!', 0, 0); c.fillText('SWITCH!', 0, 0); c.restore(); }
    if (s.twist === 'swap' && s.swapped && s.sb < s.len / 2 + 4) text(c, 'SWAP!', W / 2, H / 2 + 60, { size: 200, color: '#ff8fc7', alpha: clamp(s.len / 2 + 4 - s.sb, 0, 1) });
    if (s.verdict && s.verdict.t < 2.2) {
      const v = s.verdict, a = clamp(2.2 - v.t, 0, 1) * clamp(v.t * 6, 0, 1), col = v.hit ? (v.saved ? '#ffc145' : '#3ddc97') : '#ff8a5d';
      c.globalAlpha = a; c.fillStyle = col; c.beginPath(); c.roundRect(W / 2 - 330, 170, 660, 66, 33); c.fill(); c.globalAlpha = 1;
      text(c, v.hit ? (v.saved ? 'Short, but the bank covered it' : `Shift made! +${v.over} banked`) : `${v.short} short. Shake it off: next one.`, W / 2, 204, { size: 30, color: '#14122b', alpha: a });
    }
    if (s.phase === 'end') { text(c, "That's the whistle!", W / 2, H / 2, { size: 130, color: '#ffd75e' }); text(c, 'Counting it up…', W / 2, H / 2 + 110, { size: 40 }); }
  },

  phone(s, p) {
    if (s.phase === 'brief') {
      if (s.sb < 8) return { title: 'NIGHT SHIFT', text: 'A new job every 16 seconds. Do it on the beat. One meter for everyone.', bg: p.color };
      return { title: 'TAP!', text: 'Tap along with the beat, so the game learns your room.', bg: p.color, buttons: [{ id: 'tap', label: 'TAP', big: true }] };
    }
    if (s.phase === 'end') return { title: 'Whistle!', text: 'Counting it up…', bg: p.color };
    const a = s.assign[p.id], m = a && s.jobs[a.at];
    if (!m) return { title: 'Next shift', text: 'You are dealt in at the switch. Cheer them on.', bg: p.color };
    const job = JOBS[m.job], wb = workBeat(s), mate = s.names[m.crew[1 - a.role]] || 'your partner';
    const base = { title: job.verb, text: `${LOOK[job.look]} · ${job.how}`, bg: p.color, hold: job.hold };
    const own = job.phone(m.js, a.role, { beat: wb, bpm: s.bpm }, mate) || {};
    // While the card is being read the title is the job itself; once work starts the job takes the title over.
    if (wb < 0) return { ...base, ...own, title: `${job.icon} ${job.look === 'pair' ? job.roles[a.role] : job.name}`, text: own.text || base.text, bg: own.bg || p.color };
    return { ...base, ...own, text: own.text || base.text, bg: own.bg || p.color };
  },
};

function star(c, x, y, r, color) {
  c.fillStyle = color; c.beginPath();
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 - Math.PI / 2, rad = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); }
  c.fill();
}

// Before the first shift: what the game is, and a few bars of tapping along so it can learn the room.
function brief(c, s, view, t, pulse, floor) {
  c.fillStyle = floor ? 'rgba(8,10,18,.45)' : 'rgba(8,10,18,.6)'; c.fillRect(0, 0, W, H);
  c.font = '400 170px "Lilita One", ui-rounded, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillStyle = '#ffd75e'; c.fillText('NIGHT SHIFT', W / 2, 190);
  const lines = ['Every 16 seconds, everyone is dealt a new job.', 'Yellow machines: look up.   Blue: look at your phone.   Pink: find your partner and shout.', 'Everything you do fills one meter. Reach the target together.'];
  lines.forEach((l, i) => text(c, l, W / 2, 330 + i * 52, { size: 32, alpha: 0.92, weight: 600 }));
  if (s.sb >= 8) {
    const r = 90 + pulse * 46;
    c.strokeStyle = `rgba(255,215,94,${0.3 + pulse * 0.7})`; c.lineWidth = 14; c.beginPath(); c.arc(W / 2, 650, r, 0, 7); c.stroke();
    disc(c, W / 2, 650, 70, '#ffd75e'); text(c, 'TAP', W / 2, 652, { size: 44, color: '#14122b' });
    text(c, 'Tap your phone along with the beat', W / 2, 800, { size: 34 });
    text(c, `${s.taps.length} taps in`, W / 2, 846, { size: 22, alpha: 0.6 });
  } else text(c, 'Get ready…', W / 2, 650, { size: 60, alpha: 0.8 });
  if (!floor) view.players.forEach((p, i) => buddy(c, W / 2 + (i - (view.players.length - 1) / 2) * 110, 560 - (s.sb >= 8 ? pulse * 14 : 0), 1, p.color, { kind: i }));
}
