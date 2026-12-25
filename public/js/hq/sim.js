// The HQ, as plain data that changes over time: where everyone stands, what they are doing,
// the cat and the capybara, the training stations, and the table where the next game is
// chosen. Runs on the host; other screens draw a copy. No drawing and no clock in here.

import { WALLS, BLOCKS, ROUND, SEATS, STATIONS, TABLE, lockerSpot, roomAt, route, SPOTS, CAT_BED, SPRING, HALF_W, HALF_D, ROOMS } from './world.js';

export const SPEED = 4.6, RADIUS = 0.46, REACH = 1.5;
const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const wrapDeg = (d) => ((d + 540) % 360) - 180;
const angTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
const turnTo = (from, to, k) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;

export const LEARN = ['aim', 'tilt', 'shake', 'flick', 'twist', 'hold'];
export const LEARN_NAME = { aim: 'Aim', tilt: 'Tilt', shake: 'Shake', flick: 'Flick', twist: 'Twist', hold: 'Hold' };
export const LEARN_ICON = { aim: '🎯', tilt: '🫳', shake: '🫨', flick: '👋', twist: '🔄', hold: '👆' };

export function createHub(rand = Math.random) {
  return {
    t: 0, run: rand(), players: {}, taken: {}, sid: 0, sfx: [], fx: [], fxN: 0, party: 0, bloom: 0.15, seed: Math.floor(rand() * 1e6),
    animals: [
      { id: 'cat', kind: 'cat', x: -4.2, z: -2.4, ry: 0.6, anim: 'idle', path: [], wait: 2, pet: 0, follow: null, mood: 0, stuck: 0 },
      { id: 'capy', kind: 'capy', x: SPRING.x + 0.3, z: SPRING.z, ry: -1.2, anim: 'soak', path: [], wait: 8, pet: 0, follow: null, orange: 0, stuck: 0 },
    ],
    table: { phase: 'gather', t: 0, ready: 0, votes: {}, pick: null, spin: 0, tied: [], at: [], first: 0 },
    go: null,
  };
}

// Something happened that every screen should hear or see.
function sfx(hub, k) { hub.sid++; hub.sfx.push({ id: hub.sid, k }); if (hub.sfx.length > 12) hub.sfx.shift(); }
function fx(hub, kind, x, z, extra = {}) { hub.fx.push({ id: ++hub.fxN, kind, x, z, t: 0, ...extra }); if (hub.fx.length > 40) hub.fx.shift(); }

// ---------------------------------------------------------------- bumping into things

export function solve(x, z, r = RADIUS) {
  for (let pass = 0; pass < 2; pass++) {
    for (const b of [...WALLS, ...BLOCKS]) {
      const cx = clamp(x, b.x0, b.x1), cz = clamp(z, b.z0, b.z1), dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
      if (d >= r) continue;
      if (d > 1e-6) { x = cx + (dx / d) * r; z = cz + (dz / d) * r; }
      else {
        // Inside the box: out by the nearest side.
        const o = [[b.x0 - r - x, 0], [b.x1 + r - x, 0], [0, b.z0 - r - z], [0, b.z1 + r - z]].sort((p, q) => Math.abs(p[0] + p[1]) - Math.abs(q[0] + q[1]))[0];
        x += o[0]; z += o[1];
      }
    }
    for (const c of ROUND) {
      const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), m = c.r + r;
      if (d < m) { if (d < 1e-6) { x += m; } else { x = c.x + (dx / d) * m; z = c.z + (dz / d) * m; } }
    }
  }
  return { x: clamp(x, -HALF_W - 2, HALF_W + 2), z: clamp(z, -HALF_D + r, HALF_D + 3.2) };
}

// ---------------------------------------------------------------- people

function newPlayer(hub, p, i) {
  const at = lockerSpot(p.idx ?? i);
  return { id: p.id, x: at.x, z: at.z, ry: at.ry, vx: 0, vz: 0, sp: 0, act: { kind: 'locker', t: 0 }, emote: null, puff: 1.2, learned: {}, still: 0, near: null, holding: null, hold: 0, quiet: 0.4, bubble: null };
}

export function hubLook(hub, id) { const p = hub.players[id]; if (p) { p.puff = 0.9; sfx(hub, 'pop'); fx(hub, 'puff', p.x, p.z); } }
export function hubLearned(hub, id, list) { const p = hub.players[id]; if (p && Array.isArray(list)) for (const k of list) if (LEARN.includes(k)) p.learned[k] = true; }

function leave(hub, p) {
  if (p.act?.kind === 'sit') { delete hub.taken[p.act.seat]; const s = SEATS.find((q) => q.id === p.act.seat); if (s) { const o = solve(s.x + Math.sin(s.ry) * 0.7, s.z + Math.cos(s.ry) * 0.7); p.x = o.x; p.z = o.z; } }
  if (p.act?.kind === 'pet') { const a = hub.animals.find((k) => k.id === p.act.who); if (a) a.pet = Math.min(a.pet, 0.4); }
  p.act = null; p.quiet = 0.3;
}

// What a player standing here could use, nearest first.
function nearby(hub, p, idx) {
  const opts = [];
  const mine = lockerSpot(idx);
  if (dist(p, mine) < REACH) opts.push({ kind: 'locker', id: 'locker', label: 'Change clothes', icon: '👕', d: dist(p, mine) });
  for (const s of SEATS) if (!hub.taken[s.id] && dist(p, s) < REACH * 0.95) opts.push({ kind: 'sit', id: s.id, label: s.label, icon: s.anim === 'soak' ? '♨️' : '🪑', d: dist(p, s) });
  for (const s of STATIONS) if (dist(p, s) < REACH) opts.push({ kind: 'station', id: s.id, label: s.label, icon: s.icon, d: dist(p, s) - 0.2 });
  for (const a of hub.animals) if (dist(p, a) < REACH + 0.2) opts.push({ kind: 'pet', id: a.id, label: a.kind === 'cat' ? 'Pet the cat' : 'Pet the capybara', icon: a.kind === 'cat' ? '🐈' : '🦫', d: dist(p, a) - 0.4 });
  return opts.sort((a, b) => a.d - b.d)[0] || null;
}

function use(hub, p, n, list) {
  if (!n) return;
  if (n.kind === 'locker') { const at = lockerSpot(list.idx); p.x = at.x; p.z = at.z; p.act = { kind: 'locker', t: 0 }; sfx(hub, 'select'); return; }
  if (n.kind === 'sit') { hub.taken[n.id] = p.id; p.act = { kind: 'sit', seat: n.id, t: 0 }; sfx(hub, 'pop'); return; }
  if (n.kind === 'pet') {
    const a = hub.animals.find((k) => k.id === n.id); if (!a) return;
    p.act = { kind: 'pet', who: a.id, t: 0 }; p.ry = angTo(p, a);
    a.pet = 3; a.path = []; a.follow = null; a.ry = angTo(a, p);
    if (a.kind === 'capy') a.orange = 25;
    fx(hub, 'hearts', a.x, a.z); sfx(hub, a.kind === 'cat' ? 'meow' : 'pop');
    return;
  }
  if (n.kind === 'station') {
    const s = STATIONS.find((k) => k.id === n.id);
    if (s.id === 'jukebox') { hub.party = 14; fx(hub, 'notes', s.x, s.z); sfx(hub, 'cheer'); return; }
    if (s.id === 'mirror') { p.emote = { k: 'dance', t: 3 }; p.ry = s.ry + Math.PI; fx(hub, 'sparkle', p.x, p.z); return; }
    p.x = s.x; p.z = s.z; p.ry = s.ry; p.act = { kind: 'station', id: s.id, t: 0, n: 0, ...stationInit(s.id, hub, p) };
    sfx(hub, 'select');
  }
}

// ---------------------------------------------------------------- the stations

const GOAL = { aim: 5, tilt: 3, shake: 10, flick: 3, twist: 3, coffee: 1, soda: 1, water: 4 };
let seedN = 0;
const prand = (hub) => { seedN = (seedN * 9301 + 49297 + hub.seed) % 233280; return seedN / 233280; };

function stationInit(id, hub) {
  if (id === 'aim') return { targets: [], next: 0.3, shot: 0, tid: 0 };
  if (id === 'tilt') return { ball: { x: 0, z: 0, vx: 0, vz: 0 }, hole: { x: 0.6, z: -0.5 }, sink: 0 };
  if (id === 'shake') return { swing: 0, hot: false, cool: 0 };
  if (id === 'flick') return { darts: [], fly: 0 };
  if (id === 'twist') return { turn: 0, last: null, want: 20 + Math.floor(prand(hub) * 60), lock: 0, val: 50 };
  if (id === 'coffee') return { fill: 0, spill: 0, done: 0 };
  if (id === 'soda') return { fizz: 0, spray: 0 };
  if (id === 'water') return { pour: 0, poured: 0 };
  return {};
}

function stepStation(hub, p, a, inp, dt, opts) {
  const h = inp.hits || {}, held = inp.held || {};
  const learn = (k) => { if (k && !p.learned[k]) { p.learned[k] = true; fx(hub, 'learned', p.x, p.z, { k }); sfx(hub, 'win'); p.newly = k; } };
  const s = STATIONS.find((k) => k.id === a.id);
  if (a.id === 'aim') {
    a.next -= dt; a.shot = Math.max(0, a.shot - dt);
    a.targets = a.targets.filter((tg) => (tg.t += dt) < 3.2);
    if (a.next <= 0 && a.targets.length < 2) { a.targets.push({ id: ++a.tid, x: 0.15 + prand(hub) * 0.7, y: 0.18 + prand(hub) * 0.6, r: 0.06, t: 0 }); a.next = 0.9; }
    if (h.fire) {
      a.shot = 0.15; sfx(hub, 'swing');
      const hit = a.targets.find((tg) => Math.hypot((inp.x - tg.x) * 1.78, inp.y - tg.y) < tg.r * 1.4);
      if (hit) { a.targets = a.targets.filter((tg) => tg !== hit); a.n++; sfx(hub, 'pop'); fx(hub, 'pop2d', 0, 0, { sx: hit.x, sy: hit.y }); }
    }
  } else if (a.id === 'tilt') {
    const b = a.ball;
    if (a.sink > 0) { a.sink -= dt; if (a.sink <= 0) { b.x = b.z = b.vx = b.vz = 0; a.hole = { x: (prand(hub) - 0.5) * 1.4, z: (prand(hub) - 0.5) * 1.2 }; } }
    else {
      b.vx += clamp(inp.tx, -1, 1) * 4.5 * dt; b.vz += clamp(inp.ty, -1, 1) * 4.5 * dt;
      b.vx *= Math.exp(-1.6 * dt); b.vz *= Math.exp(-1.6 * dt);
      b.x += b.vx * dt; b.z += b.vz * dt;
      if (Math.abs(b.x) > 0.9) { b.x = Math.sign(b.x) * 0.9; b.vx *= -0.5; }
      if (Math.abs(b.z) > 0.8) { b.z = Math.sign(b.z) * 0.8; b.vz *= -0.5; }
      if (Math.hypot(b.x - a.hole.x, b.z - a.hole.z) < 0.14 && Math.hypot(b.vx, b.vz) < 1.6) { a.n++; a.sink = 0.7; sfx(hub, 'coin'); }
    }
  } else if (a.id === 'shake' || a.id === 'soda') {
    const e = inp.energy || 0, tap = h.punch || h.shake || 0;
    if (a.id === 'shake') {
      a.cool = Math.max(0, a.cool - dt); a.swing *= Math.exp(-2.5 * dt);
      const strike = (e > 13 && !a.hot && a.cool <= 0) || tap;
      a.hot = e > 9;
      if (strike) { a.n++; a.swing = Math.min(1.2, a.swing + 0.5); a.cool = 0.16; sfx(hub, 'hit'); }
    } else {
      a.fizz = clamp(a.fizz + (clamp(e / 18, 0, 1) * 0.55 + tap * 0.12) * dt * (tap ? 8 : 1) - dt * 0.05, 0, 1);
      if (h.open) { a.spray = 0.4 + a.fizz * 2; if (a.fizz > 0.55) { a.n++; fx(hub, 'fizz', p.x, p.z, { k: a.fizz }); sfx(hub, 'level'); } else sfx(hub, 'tick'); a.fizz = 0; }
      a.spray = Math.max(0, a.spray - dt);
    }
  } else if (a.id === 'flick') {
    a.fly = Math.max(0, a.fly - dt);
    if ((h.flick || h.throw) && a.fly <= 0) {
      const spread = 0.35 * prand(hub), ang = prand(hub) * TAU;
      a.darts.push({ x: Math.cos(ang) * spread, y: Math.sin(ang) * spread }); if (a.darts.length > 3) a.darts.shift();
      a.n++; a.fly = 0.35; sfx(hub, spread < 0.08 ? 'right' : 'clink');
    }
  } else if (a.id === 'twist') {
    const o = inp.raw?.o;
    if (o && o[0] != null) { if (a.last != null) a.turn -= wrapDeg(o[0] - a.last); a.last = o[0]; }
    a.turn += ((h.more || 0) - (h.less || 0)) * 10.8;
    a.val = ((Math.round(a.turn / 3.6) % 100) + 100) % 100;
    if (Math.abs(a.val - a.want) <= 2) { a.lock += dt; if (a.lock > 0.6) { a.n++; a.lock = 0; a.want = (a.want + 25 + Math.floor(prand(hub) * 50)) % 100; sfx(hub, 'clink'); } }
    else a.lock = 0;
  } else if (a.id === 'coffee') {
    a.done = Math.max(0, a.done - dt); a.spill = Math.max(0, a.spill - dt);
    if (held.brew) { a.fill += dt / 2.2; if (a.fill > 1.18) { a.fill = 0; a.spill = 1; sfx(hub, 'wrong'); } }
    else if (a.fill > 0) {
      if (a.fill >= 0.85) { a.n++; a.done = 1.2; p.holding = 'coffee'; p.hold = 40; sfx(hub, 'right'); }
      else { a.spill = 0.6; sfx(hub, 'tick'); }
      a.fill = 0;
    }
  } else if (a.id === 'water') {
    const pour = clamp((inp.ty - 0.25) / 0.5, 0, 1) + (held.pour ? 1 : 0);
    a.pour = Math.min(1, pour);
    if (a.pour > 0.2) { a.poured += dt; hub.bloom = Math.min(1, hub.bloom + dt * 0.05); if (a.poured > 1) { a.poured = 0; a.n++; fx(hub, 'bloom', 9.5, -8.4); } }
  }
  if (a.n >= (GOAL[a.id] || 99) && !a.won) { a.won = true; learn(s?.teach); if (a.id === 'soda') { p.holding = 'soda'; p.hold = 30; } }
}

// ---------------------------------------------------------------- the animals

function stepAnimal(hub, a, dt, list) {
  a.pet = Math.max(0, a.pet - dt); if (a.orange) a.orange = Math.max(0, a.orange - dt);
  if (a.pet > 0) { a.anim = a.kind === 'cat' ? 'sit' : 'happy'; return; }
  const speed = a.kind === 'cat' ? (a.follow ? 2.6 : 1.5) : 0.9;
  if (a.follow) {
    const who = hub.players[a.follow];
    a.followT -= dt;
    if (!who || a.followT <= 0) a.follow = null;
    else if (dist(a, who) > 1.6) a.path = [{ x: who.x, z: who.z }];
    else { a.path = []; a.anim = 'idle'; a.ry = turnTo(a.ry, angTo(a, who), dt * 4); return; }
  }
  if (a.path.length) {
    const w = a.path[0], d = dist(a, w);
    if (d < 0.25) { a.path.shift(); if (!a.path.length) { a.wait = a.restFor || 2 + ((hub.seed + hub.t * 7) % 5); a.anim = a.restAnim || 'idle'; a.restAnim = null; } return; }
    const k = Math.min(1, (speed * dt) / d);
    const before = { x: a.x, z: a.z };
    const nx = a.x + (w.x - a.x) * k, nz = a.z + (w.z - a.z) * k;
    const o = a.anim === 'soak' ? { x: nx, z: nz } : solve(nx, nz, 0.22);
    a.x = o.x; a.z = o.z; a.ry = turnTo(a.ry, angTo(before, w), Math.min(1, dt * 6)); a.anim = 'walk';
    a.stuck = dist(before, a) < speed * dt * 0.25 ? a.stuck + dt : 0;
    if (a.stuck > 1.5) { a.path = []; a.stuck = 0; a.wait = 0.5; }
    return;
  }
  a.wait -= dt;
  if (a.wait > 0) return;
  // Decide where to go next.
  const r = (hub.seed * 13 + Math.floor(hub.t * 97)) % 100 / 100, room = roomAt(a.x, a.z);
  const to = (rm, x, z, anim, rest) => { a.path = [...route(room, rm), { x, z }]; a.restAnim = anim; a.restFor = rest; };
  if (a.kind === 'cat') {
    const people = Object.values(hub.players);
    if (r < 0.2 && people.length) { const who = people[Math.floor(r * 97) % people.length]; a.follow = who.id; a.followT = 6; return; }
    if (r < 0.35) return to('lounge', CAT_BED.x, CAT_BED.z, 'sleep', 9);
    const rooms = ['lounge', 'lounge', 'lounge', 'training', 'snack', 'lockers', 'garden'], rm = rooms[Math.floor(r * 71) % rooms.length], spots = SPOTS[rm], sp = spots[Math.floor(r * 53) % spots.length];
    return to(rm, sp[0], sp[1], r > 0.7 ? 'sit' : 'idle', 3 + r * 5);
  }
  // The capybara mostly soaks.
  if (r < 0.55) { const ang = r * 40; return to('garden', SPRING.x + Math.cos(ang) * 0.4, SPRING.z + Math.sin(ang) * 0.3, 'soak', 12 + r * 10); }
  if (r < 0.88) { const sp = SPOTS.garden[Math.floor(r * 37) % SPOTS.garden.length]; return to('garden', sp[0], sp[1], 'idle', 4); }
  const sp = SPOTS.lounge[Math.floor(r * 31) % SPOTS.lounge.length]; return to('lounge', sp[0], sp[1], 'idle', 5);
}

// ---------------------------------------------------------------- the table

export const atTable = (p) => { const d = Math.hypot(p.x - TABLE.x, p.z - TABLE.z); return d >= TABLE.ring[0] && d <= TABLE.ring[1] && (!p.act || p.act.kind === 'sit'); };

function stepTable(hub, dt, live, opts) {
  const T = hub.table, games = opts.games || [], n = live.length;
  T.t += dt;
  T.at = live.filter((p) => atTable(hub.players[p.id])).map((p) => p.id);
  const ok = (id) => { const g = games.find((k) => k.id === id); return g && (!g.min || n >= g.min); };
  if (T.phase === 'gather') {
    const all = n > 0 && T.at.length === n;
    T.ready = all ? T.ready + dt : 0;
    if (T.ready > 1.4 || (opts.force && n > 0)) { T.phase = 'pick'; T.t = 0; T.votes = {}; T.first = 0; T.forced = !!opts.force; sfx(hub, 'switch'); fx(hub, 'table', TABLE.x, TABLE.z); }
    return;
  }
  if (T.phase === 'pick') {
    // Nobody left round the table (and not choosing from the screen): put it away.
    if (!T.at.length && opts.mode !== 'screen' && !T.forced) { T.phase = 'gather'; T.t = 0; T.votes = {}; return; }
    if (opts.mode === 'screen') { if (opts.screenPick && ok(opts.screenPick)) choose(hub, opts.screenPick); return; }
    for (const p of live) {
      for (const k in p.input.hits || {}) {
        if (!k.startsWith('vote:')) continue;
        const id = k.slice(5);
        if (!ok(id)) continue;
        if (opts.mode === 'vip' && p.id !== opts.vip) continue;
        T.votes[p.id] = id; if (!T.first) T.first = T.t; sfx(hub, 'nav');
      }
    }
    if (opts.mode === 'vip') { const v = T.votes[opts.vip]; if (v) choose(hub, v); return; }
    const voters = live.filter((p) => T.votes[p.id]);
    if (voters.length && (voters.length === n || T.t - T.first > 20)) {
      const count = {}; for (const id of Object.values(T.votes)) count[id] = (count[id] || 0) + 1;
      const top = Math.max(...Object.values(count)), tied = Object.keys(count).filter((id) => count[id] === top);
      if (tied.length === 1) choose(hub, tied[0]);
      else { T.phase = 'spin'; T.t = 0; T.tied = tied; T.pick = tied[Math.floor(prand(hub) * tied.length)]; sfx(hub, 'drum'); }
    }
    return;
  }
  if (T.phase === 'spin') { if (T.t > 2.4) choose(hub, T.pick); return; }
  if (T.phase === 'chosen' && T.t > 2.8) { hub.go = T.pick; T.phase = 'gather'; T.t = 0; T.votes = {}; T.ready = 0; T.pick = null; }
}
function choose(hub, id) { const T = hub.table; T.phase = 'chosen'; T.pick = id; T.t = 0; sfx(hub, 'cheer'); fx(hub, 'confetti', TABLE.x, TABLE.z); }

// ---------------------------------------------------------------- one step

// list: the players now [{ id, idx, input, live }]. opts: { games: [{ id, min }], mode: 'vote' | 'vip' | 'screen', vip, screenPick, force }.
export function stepHub(hub, dt, list, opts = {}) {
  hub.t += dt; hub.go = null;
  hub.party = Math.max(0, hub.party - dt);
  for (const f of hub.fx) f.t += dt;
  hub.fx = hub.fx.filter((f) => f.t < (f.kind === 'puff' ? 0.8 : 3));
  const ids = new Set(list.map((p) => p.id));
  for (const id of Object.keys(hub.players)) if (!ids.has(id)) { for (const s in hub.taken) if (hub.taken[s] === id) delete hub.taken[s]; delete hub.players[id]; }
  list.forEach((q, i) => { if (!hub.players[q.id]) { hub.players[q.id] = newPlayer(hub, q, i); fx(hub, 'puff', hub.players[q.id].x, hub.players[q.id].z); } });

  for (const q of list) {
    const p = hub.players[q.id], inp = q.input || {}, h = inp.hits || {};
    p.puff = Math.max(0, p.puff - dt); p.quiet = Math.max(0, p.quiet - dt); p.newly = null;
    if (p.emote) { p.emote.t -= dt; if (p.emote.t <= 0) p.emote = null; }
    if (p.holding) { p.hold -= dt; if (p.hold <= 0) p.holding = null; }
    for (const k of ['wave', 'dance', 'cheer']) if (h[k]) { p.emote = { k, t: k === 'dance' ? 4 : 2.6 }; if (p.act?.kind === 'station' || p.act?.kind === 'locker') { /* keep at it */ } }
    if (p.act) p.act.t += dt;

    // Leaving whatever you are doing.
    if (h.leave || h.wdone) { if (p.act?.kind === 'locker') { p.emote = { k: 'wave', t: 1.6 }; fx(hub, 'sparkle', p.x, p.z); } leave(hub, p); }
    if (p.act?.kind === 'pet' && p.act.t > 2.6) leave(hub, p);

    // Walking: the stick works whenever you are not at a station or the locker.
    const busy = p.act && (p.act.kind === 'station' || p.act.kind === 'locker');
    let tx = busy || p.quiet > 0 ? 0 : clamp(inp.tx || 0, -1, 1), tz = busy || p.quiet > 0 ? 0 : clamp(inp.ty || 0, -1, 1);
    const m = Math.hypot(tx, tz);
    if (m < 0.18) { tx = tz = 0; } else if (m > 1) { tx /= m; tz /= m; }
    if ((tx || tz) && p.act && (p.act.kind === 'sit' || p.act.kind === 'pet')) leave(hub, p);
    const ax = tx * SPEED, az = tz * SPEED, k = Math.min(1, dt * 12);
    p.vx += (ax - p.vx) * k; p.vz += (az - p.vz) * k;
    if (!p.act) {
      const o = solve(p.x + p.vx * dt, p.z + p.vz * dt);
      p.sp = Math.hypot(o.x - p.x, o.z - p.z) / Math.max(dt, 1e-4);
      p.x = o.x; p.z = o.z;
      if (Math.hypot(p.vx, p.vz) > 0.4) p.ry = turnTo(p.ry, Math.atan2(p.vx, p.vz), Math.min(1, dt * 14));
    } else { p.sp = 0; p.vx = p.vz = 0; }
    if (p.act?.kind === 'sit') { const s = SEATS.find((x) => x.id === p.act.seat); if (s) { p.x = s.x; p.z = s.z; p.ry = s.ry; } }
    if (p.act?.kind === 'locker') { const at = lockerSpot(q.idx ?? 0); p.x = at.x; p.z = at.z; p.ry = at.ry; }
    if (p.act?.kind === 'station') stepStation(hub, p, p.act, inp, dt, opts);

    // USE: whatever is nearest.
    p.near = p.act ? null : nearby(hub, p, q.idx ?? 0);
    if (h.use && !p.act) use(hub, p, p.near, q);
    p.still = p.sp < 0.2 ? p.still + dt : 0;
    p.room = roomAt(p.x, p.z);
  }
  for (const a of hub.animals) stepAnimal(hub, a, dt, list);
  stepTable(hub, dt, list.filter((q) => q.live !== false), opts);
}

// What a character is doing, for drawing: the animation and how fast.
export function animOf(hub, p) {
  if (p.puff > 0.25) return { anim: 'change' };
  const a = p.act;
  if (a?.kind === 'sit') { const s = SEATS.find((x) => x.id === a.seat); return { anim: s?.anim || 'sit', y: s?.y || 0 }; }
  if (a?.kind === 'pet') return { anim: 'pet' };
  if (a?.kind === 'locker') return { anim: p.emote ? p.emote.k : 'idle' };
  if (a?.kind === 'station') {
    const m = { aim: 'aim', tilt: 'tilt', shake: 'shake', flick: 'hammer', twist: 'twist', coffee: 'tap', soda: 'shake', water: 'tilt' }[a.id] || 'idle';
    return { anim: m, tx: a.id === 'tilt' ? a.ball?.vx : a.id === 'water' ? a.pour : 0 };
  }
  if (p.sp > 0.3) return { anim: 'walk', speed: Math.min(1.4, p.sp / SPEED + 0.25) };
  if (p.emote) return { anim: p.emote.k };
  if (hub.party > 0 && p.room === 'lounge') return { anim: 'dance' };
  if (p.holding && p.still > 0.5) return { anim: 'sip' };
  if (hub.table.phase === 'chosen' && atTable(p)) return { anim: 'cheer' };
  if (hub.table.phase === 'pick' && atTable(p)) return { anim: 'think' };
  return { anim: 'idle' };
}

// ---------------------------------------------------------------- the phone

const roomName = (id) => ROOMS.find((r) => r.id === id)?.name || 'Outside';
// info: { games: [{ id, name, tagline, how, hold, min, max }], mode, vip, vipName }
export function hubPhone(hub, q, info) {
  const p = hub.players[q.id];
  if (!p) return { layout: 'hub', mode: 'move', stick: true };
  const learned = Object.keys(p.learned);
  const base = { layout: 'hub', learned, newly: p.newly || null, room: roomName(p.room) };
  const a = p.act, T = hub.table;
  // Once the table is open, the vote comes first, wherever you are and whatever you were doing.
  if ((T.phase === 'pick' || T.phase === 'spin' || T.phase === 'chosen') && (T.at.includes(q.id) || info.mode === 'screen' || T.forced)) {
    const n = Object.keys(hub.players).length;
    const tally = {}; for (const id of Object.values(T.votes)) tally[id] = (tally[id] || 0) + 1;
    const can = T.phase === 'pick' && (info.mode === 'vote' || (info.mode === 'vip' && q.id === info.vip));
    return {
      ...base, mode: 'vote', stick: false, hold: 'any',
      vote: { mode: info.mode, can, mine: T.votes[q.id] || null, tally, phase: T.phase, pick: T.pick, vipName: info.vipName,
        games: can ? info.games.map((g) => ({ id: g.id, name: g.name, tagline: g.tagline, tags: g.tags || [], off: !!(g.min && n < g.min), need: g.min || 0 })) : [] },
    };
  }
  if (a?.kind === 'locker') return { ...base, mode: 'wardrobe', stick: false, hold: 'any' };
  if (a?.kind === 'station') {
    const s = STATIONS.find((k) => k.id === a.id), goal = GOAL[a.id] || 1;
    const v = { ...base, mode: 'station', stick: false, hold: s.hold, station: { id: s.id, icon: s.icon, label: s.label, verb: s.verb, how: s.how, n: Math.min(a.n, goal), goal, won: !!a.won, teach: s.teach } };
    const st = v.station;
    if (a.id === 'aim') { v.buttons = [{ id: 'fire', label: 'FIRE', big: true }]; v.smooth = 3; }
    if (a.id === 'shake') v.buttons = [{ id: 'punch', label: '🥊 PUNCH' }];
    if (a.id === 'flick') { v.buttons = [{ id: 'throw', label: 'THROW' }]; v.gestures = ['flick']; }
    if (a.id === 'twist') { v.raw = true; st.want = a.want; st.val = a.val; st.lock = a.lock > 0; v.buttons = [{ id: 'less', label: '⟲' }, { id: 'more', label: '⟳' }]; }
    if (a.id === 'coffee') { st.fill = Math.round(a.fill * 20) / 20; v.buttons = [{ id: 'brew', label: '☕ BREW (hold)', big: true }]; }
    if (a.id === 'soda') { st.fizz = Math.round(a.fizz * 10) / 10; v.buttons = [{ id: 'shake', label: 'SHAKE' }, { id: 'open', label: 'OPEN', big: true }]; }
    if (a.id === 'water') v.buttons = [{ id: 'pour', label: '🚿 POUR (hold)' }];
    if (a.id === 'tilt') v.buttons = [];
    return v;
  }
  const v = { ...base, mode: 'move', stick: true, hold: 'any' };
  if (p.act?.kind === 'sit' || p.act?.kind === 'pet') v.use = { id: 'leave', label: p.act.kind === 'sit' ? 'Stand up' : 'Stop', icon: '⬆️' };
  else if (p.near) v.use = { id: 'use', label: p.near.label, icon: p.near.icon };
  const atT = T.at.length, n = Object.keys(hub.players).length;
  v.hint = T.phase === 'gather' ? (atTable(p) ? `At the table · ${atT}/${n} here. Waiting for everyone.` : `Walk to the table in the lounge to pick a game · ${atT}/${n} there`) : '';
  if (p.holding) v.hint = (p.holding === 'coffee' ? '☕ Coffee in hand. ' : '🥤 Soda in hand. ') + v.hint;
  return v;
}
