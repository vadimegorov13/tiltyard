// Spellroad's rules. A party of mages walks a road through four stops; each stop is a
// job to do together. Spells are made by queueing up to three elements and casting them:
// forward (a flick of the phone) or on yourself (lifting the phone upright).
// Runs on the host only. Everything is in the state, as plain data. Distances in metres.

import { WORLD, STOPS, ELEMENTS, COUNTER, moveBody, viaBridge } from './world.js';

const HERO_R = 0.5, HERO_SPEED = 6.2, BAG = 8;
const TAU = Math.PI * 2;
const rnd = (lo, hi) => lo + Math.random() * (hi - lo);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const up = (h) => h.down === 0 && !h.dead;

export const ENEMIES = {
  thornling: { name: 'Thornling', hp: 22, speed: 5.0, r: 0.45, dmg: 7, xp: 3, gold: 1 },
  brute: { name: 'Bogbrute', hp: 130, speed: 2.5, r: 1.0, dmg: 24, xp: 14, gold: 7 },
  wisp: { name: 'Frost Wisp', hp: 30, speed: 3.3, r: 0.5, dmg: 8, xp: 7, gold: 3 },
  cairn: { name: 'Old Cairn', hp: 1100, speed: 2.4, r: 1.9, dmg: 26, xp: 150, gold: 60 },
};

export const RARITY = [{ name: 'Common', mult: 1, prefix: '' }, { name: 'Rare', mult: 1.2, prefix: 'Fine ' }, { name: 'Epic', mult: 1.45, prefix: 'Starlit ' }];
const ROBES = { wool: { name: 'Wool Robe', icon: '🧥', hp: 20, speed: 1, feel: '' }, plate: { name: 'Warded Robe', icon: '🛡️', hp: 45, speed: 0.94, feel: 'a little slower' }, silk: { name: 'Windsilk Robe', icon: '🥻', hp: 10, speed: 1.12, feel: 'faster' } };
const CHARMS = { spring: { name: 'Spring Charm', icon: '💧', desc: 'Slowly mends you.' }, feather: { name: 'Feather Charm', icon: '🪶', desc: 'You walk faster.' }, coin: { name: 'Lucky Charm', icon: '🍀', desc: 'Coins are worth half again.' }, ember: { name: 'Kindling Charm', icon: '🕯️', desc: 'Your fires burn longer.' } };

let nextItem = 1;
export function makeItem(rand, tier, minRarity = 0, kind) {
  const roll = rand();
  const r = Math.max(minRarity, roll < 0.08 + tier * 0.05 ? 2 : roll < 0.36 + tier * 0.1 ? 1 : 0);
  const k = kind || (rand() < 0.45 ? 'staff' : rand() < 0.55 ? 'robe' : 'charm');
  const pick = (o) => Object.keys(o)[Math.floor(rand() * Object.keys(o).length)];
  if (k === 'staff') { const el = pick(ELEMENTS); return { id: nextItem++, kind: k, type: el, r, name: `${RARITY[r].prefix}${ELEMENTS[el].name} Staff` }; }
  const type = pick(k === 'robe' ? ROBES : CHARMS);
  return { id: nextItem++, kind: k, type, r, name: RARITY[r].prefix + (k === 'robe' ? ROBES : CHARMS)[type].name };
}

export function itemInfo(it) {
  if (!it) return null;
  const base = { id: it.id, kind: it.kind, name: it.name, r: it.r };
  if (it.kind === 'staff') return { ...base, icon: ELEMENTS[it.type].icon, stat: `${ELEMENTS[it.type].name} spells +${Math.round((1.3 * RARITY[it.r].mult - 1) * 100)}%`, desc: `other spells +${Math.round((RARITY[it.r].mult - 1) * 100)}%` };
  if (it.kind === 'robe') return { ...base, icon: ROBES[it.type].icon, stat: `+${Math.round(ROBES[it.type].hp * RARITY[it.r].mult)} health`, desc: ROBES[it.type].feel };
  return { ...base, icon: CHARMS[it.type].icon, stat: CHARMS[it.type].desc, desc: '' };
}

// ---------------------------------------------------------------- setting up

export function setup(players) {
  const s = {
    t: 0, seed: Math.floor(Math.random() * 1e9), stop: 0, phase: 'fight', phaseT: 0, wave: 0, spawnT: 0,
    level: 1, xp: 0, embers: 3, minX: WORLD.x0, maxX: STOPS[0].gate,
    heroes: [], enemies: [], shots: [], loot: [], chests: [], zones: [], fx: [], texts: [], sfx: [],
    cart: null, stones: null, banner: { text: '', sub: '', t: 0 }, shake: 0, nid: 1, won: 0, lost: 0, over: null,
  };
  players.forEach((p, i) => { const h = newHero(p.id); const a = (i / Math.max(1, players.length)) * TAU; h.x = 2 + Math.cos(a) * 1.6; h.y = Math.sin(a) * 1.6; s.heroes.push(h); });
  beginStop(s);
  return s;
}

function newHero(id) {
  return {
    id, x: 0, y: 0, face: 0, moving: false, walk: 0, hp: 100, maxHp: 100, q: [], cd: 0, cast: 0, castKind: '', want: '', wantT: 0,
    shield: 0, shieldT: 0, haste: 0, frozen: 0, chill: 0, chillT: 0, down: 0, upP: 0, dead: false, hurt: 0, inv: 0,
    gold: 0, kills: 0, eq: { staff: null, robe: null, charm: null }, bag: [], toast: { n: 0, text: '' },
  };
}

const sfx = (s, k) => { s.sfx.push({ id: s.nid++, k }); if (s.sfx.length > 14) s.sfx.shift(); };
const fx = (s, o) => { s.fx.push({ id: s.nid++, ...o }); if (s.fx.length > 28) s.fx.shift(); };
const float = (s, x, y, label, c) => { s.texts.push({ id: s.nid++, x: x + rnd(-0.3, 0.3), y, t: 0.9, label, c }); if (s.texts.length > 30) s.texts.shift(); };
const toast = (h, text) => { h.toast = { n: h.toast.n + 1, text }; };
const say = (s, text, sub = '') => { s.banner = { text, sub, t: 3.4 }; };
const maxHpOf = (s, h) => 100 + (s.level - 1) * 10 + (h.eq.robe ? Math.round(ROBES[h.eq.robe.type].hp * RARITY[h.eq.robe.r].mult) : 0);
const speedOf = (h) => HERO_SPEED * (h.eq.robe ? ROBES[h.eq.robe.type].speed : 1) * (h.eq.charm?.type === 'feather' ? 1.12 : 1) * (h.haste > 0 ? 1.4 : 1);
const scaleHp = (s, hp) => Math.round(hp * (1 + 0.3 * s.stop) * (0.6 + 0.4 * Math.max(1, s.heroes.length)));
const scaleDmg = (s, d) => Math.round(d * (1 + 0.22 * s.stop));

// How strong one of a hero's elements is: level, staff and how many of it are queued.
function power(s, h, el) {
  const st = h.eq.staff, base = 1 + 0.08 * (s.level - 1);
  return base * (st ? RARITY[st.r].mult * (st.type === el ? 1.3 : 1) : 1);
}

function spawn(s, type, x, y, awake = true) {
  const d = ENEMIES[type], hp = scaleHp(s, d.hp);
  const e = { id: s.nid++, type, x: clamp(x, s.minX + 1, s.maxX - 1), y: clamp(y, WORLD.y0 + 1, WORLD.y1 - 1), hp, maxHp: hp, st: awake ? 'chase' : 'idle', tm: 0, cd: rnd(0.4, 1.4), face: Math.PI, hurt: 0, burn: 0, burnDps: 0, chill: 0, slow: 0, frozen: 0, stun: 0, kx: 0, ky: 0, ax: 0, ay: 0, born: 0.6, goal: 'hero' };
  moveBody(e, 0, 0, d.r, s.minX, s.maxX);
  s.enemies.push(e);
  fx(s, { k: 'sprout', x: e.x, y: e.y });
  return e;
}

// Monsters come out of the ground near the edges of the field, never on top of anyone.
function spawnGroup(s, list, nearX) {
  const side = Math.random() < 0.5 ? -1 : 1;
  list.forEach((type, i) => {
    const x = nearX + rnd(-7, 7), y = side * rnd(6.5, 11.5) * (i % 3 === 2 ? -1 : 1);
    spawn(s, type, x, y);
  });
}

function beginStop(s) {
  const st = STOPS[s.stop], n = Math.max(1, s.heroes.length);
  s.phase = 'fight'; s.phaseT = 0; s.wave = 0; s.spawnT = 0;
  s.maxX = st.gate; s.cart = null; s.stones = null;
  say(s, st.name, st.goal);
  sfx(s, s.stop === 3 ? 'roar' : 'portal');
  if (st.id === 'ambush') {
    spawnGroup(s, Array(3 + n).fill('thornling'), 26);
  } else if (st.id === 'escort') {
    const hp = 160 + 40 * n;
    s.cart = { x: st.cart.from, y: 0, hp, maxHp: hp, hurt: 0, moving: false, roll: 0 };
    s.spawnT = 3;
  } else if (st.id === 'stones') {
    s.stones = st.stones.map((o, i) => ({ id: i + 1, x: o.x, y: o.y, el: o.el, p: 0, lit: false }));
    s.spawnT = 4;
  } else {
    const b = spawn(s, 'cairn', st.centre.x, st.centre.y);
    b.ward = 1; b.wardEl = 'fire'; b.wardCd = 0; b.stagger = 0; b.pat = 0; b.cd = 2.5; b.born = 1.2;
  }
}

// Close the land behind the party up to `want`, but never in front of someone still walking up.
function pen(s, want) {
  let back = want;
  for (const h of s.heroes) if (!h.dead) back = Math.min(back, h.x - 1.5);
  s.minX = Math.max(s.minX, back);
}

// The job is done: open the hedge, pick everyone up, and leave a chest.
function clearStop(s) {
  const st = STOPS[s.stop];
  s.phase = 'travel'; s.phaseT = 0;
  for (const e of s.enemies) fx(s, { k: 'puff', x: e.x, y: e.y, type: e.type });
  s.enemies.length = 0; s.shots.length = 0; s.zones.length = 0;
  pen(s, (st.cart ? st.cart.to : st.gate) - 30);
  s.maxX = STOPS[s.stop + 1].gate;
  for (const h of s.heroes) {
    if (h.dead || h.down) { h.dead = false; h.down = 0; h.upP = 0; h.hp = Math.round(maxHpOf(s, h) * 0.5); toast(h, 'Back with the party!'); }
    else h.hp = Math.min(h.maxHp, h.hp + Math.round(h.maxHp * 0.3));
    h.frozen = 0;
  }
  s.chests.push({ id: s.nid++, x: st.gate - 5, y: 0, open: false });
  say(s, 'The way is open', `On to ${STOPS[s.stop + 1].name}`);
  sfx(s, 'chest');
}

// ---------------------------------------------------------------- one step

export function update(s, dt, ctx) {
  s.t += dt; s.phaseT += dt;
  s.banner.t = Math.max(0, s.banner.t - dt);
  s.shake = Math.max(0, s.shake - dt * 3);
  for (let i = s.texts.length - 1; i >= 0; i--) { s.texts[i].t -= dt; if (s.texts[i].t <= 0) s.texts.splice(i, 1); }

  const here = new Set(ctx.players.map((p) => p.id));
  for (const p of ctx.players) {
    if (s.heroes.some((h) => h.id === p.id)) continue;
    const h = newHero(p.id), near = s.heroes.find(up) || { x: s.minX + 4, y: 0 };
    h.x = near.x - 1; h.y = near.y; h.maxHp = h.hp = maxHpOf(s, h); h.inv = 1.5;
    s.heroes.push(h);
  }
  s.heroes = s.heroes.filter((h) => here.has(h.id));

  if (s.over) return;
  if (s.lost) { s.lost += dt; if (s.lost > 3.5) finish(s); return; }

  const inputs = Object.fromEntries(ctx.players.map((p) => [p.id, p.input]));
  for (const h of s.heroes) stepHero(s, h, inputs[h.id], dt, ctx);
  if (s.won) { s.won += dt; if (s.won > 6) finish(s); return stepLoot(s, dt); }

  const standing = s.heroes.filter(up);
  for (let i = s.enemies.length - 1; i >= 0; i--) stepEnemy(s, s.enemies[i], dt, ctx, standing);
  separate(s);
  stepShots(s, dt, ctx);
  stepZones(s, dt, ctx);
  stepLoot(s, dt);
  stepStop(s, dt, standing);

  if (s.heroes.length && !standing.length && (s.embers === 0 || s.heroes.every((h) => h.dead))) {
    for (const h of s.heroes) { h.dead = true; h.down = 0; }
    s.lost = 0.001; sfx(s, 'lose'); say(s, 'The road ends here', `You reached ${STOPS[s.stop].name}`);
  }
}

function finish(s) {
  s.over = s.heroes.map((h) => ({ id: h.id, score: h.gold + h.kills * 2 + (s.won ? 50 : 0) })).sort((a, b) => b.score - a.score);
}

// What each stop asks of the party.
function stepStop(s, dt, standing) {
  const st = STOPS[s.stop], n = Math.max(1, s.heroes.length);
  if (s.phase === 'travel') {
    if (standing.some((h) => h.x > STOPS[s.stop + 1].trigger)) { s.stop++; pen(s, STOPS[s.stop].trigger - 14); beginStop(s); }
    return;
  }
  const alive = s.enemies.length;
  if (st.id === 'ambush') {
    if (alive === 0 && s.wave === 0) { s.wave = 1; spawnGroup(s, [...Array(2 + n).fill('thornling'), 'brute', ...(n > 2 ? ['wisp'] : [])], 30); say(s, 'More of them!', 'A bogbrute lumbers out of the trees'); }
    else if (alive === 0) clearStop(s);
  } else if (st.id === 'escort') {
    const c = s.cart;
    c.hurt = Math.max(0, c.hurt - dt);
    const pushed = standing.some((h) => dist(h, c) < 5.5), jammed = s.enemies.some((e) => dist(e, c) < 2.4);
    c.moving = pushed && !jammed;
    if (c.moving) { c.x += 2.3 * dt; c.roll += 2.3 * dt; }
    s.spawnT -= dt;
    if (s.spawnT <= 0 && alive < 5 + 2 * n) {
      s.spawnT = 8.5;
      const list = Array(2 + Math.ceil(n * 0.8)).fill('thornling');
      if (s.wave % 3 === 1) list.push('wisp');
      if (s.wave % 4 === 3) list.push('brute');
      s.wave++;
      const before = s.enemies.length;
      spawnGroup(s, list, c.x + (s.wave % 2 ? 9 : -6));
      for (let i = before; i < s.enemies.length; i++) if (i % 2 === 0) s.enemies[i].goal = 'cart';
    }
    if (c.hp <= 0) {
      // The cart is smashed: an ember rebuilds it, and without one the journey is over.
      if (s.embers > 0) { s.embers--; c.hp = Math.round(c.maxHp * 0.6); fx(s, { k: 'nova', x: c.x, y: c.y, r: 4, els: ['life'] }); say(s, 'The cart breaks!', 'An ember mends it'); sfx(s, 'down'); }
      else { for (const h of s.heroes) { h.dead = true; h.down = 0; } s.lost = 0.001; sfx(s, 'lose'); say(s, 'The lantern goes out', 'The cart is lost'); }
    }
    if (c.x >= st.cart.to) clearStop(s);
  } else if (st.id === 'stones') {
    for (const o of s.stones) if (!o.lit) o.p = Math.max(0, o.p - dt * 0.015);
    s.spawnT -= dt;
    if (s.spawnT <= 0 && alive < 4 + 2 * n) {
      s.spawnT = 9;
      const list = Array(1 + n).fill('thornling');
      if (s.wave % 2 === 1) list.push('wisp');
      if (s.wave % 3 === 2) list.push('brute');
      s.wave++;
      spawnGroup(s, list, 153);
    }
    if (s.stones.every((o) => o.lit)) clearStop(s);
  }
}

// ---------------------------------------------------------------- heroes

function stepHero(s, h, inp, dt, ctx) {
  for (const k of ['cd', 'cast', 'hurt', 'inv', 'haste', 'shieldT', 'chillT', 'wantT']) h[k] = Math.max(0, h[k] - dt);
  if (h.shieldT === 0) h.shield = 0;
  if (h.chillT === 0) h.chill = 0;
  if (!inp || h.dead) { h.moving = false; return; }
  const hits = inp.hits;
  for (const key in hits) {
    if (key.startsWith('eq:')) equip(s, h, +key.slice(3));
    else if (key.startsWith('drop:')) drop(s, h, +key.slice(5));
  }

  if (h.down > 0) {
    h.moving = false; h.q = [];
    h.down -= dt;
    const friend = s.heroes.find((o) => o !== h && up(o) && dist(o, h) < 2.2);
    if (friend) h.upP += dt / 2.2;
    else if (s.embers > 0) h.upP = Math.max(0, h.upP + (clamp(inp.energy / 22, 0, 1) * dt) / 3.2 + (hits.up || 0) * 0.04 - dt * 0.03);
    if (h.upP >= 1) {
      if (!friend) s.embers--;
      h.down = 0; h.upP = 0; h.hp = Math.round(h.maxHp * (friend ? 0.4 : 0.3)); h.inv = 1.5;
      fx(s, { k: 'nova', x: h.x, y: h.y, r: 3, els: ['life'] }); sfx(s, 'up');
      toast(h, friend ? 'Back on your feet!' : 'You burned an ember to get up');
      ctx.buzz(h.id, 120);
    } else if (h.down <= 0) { h.down = 0; h.dead = true; toast(h, 'You fell. You return at the next stop.'); }
    return;
  }

  // Frozen solid by a wisp: shaking the phone (or hammering the button) cracks the ice sooner.
  if (h.frozen > 0) {
    h.moving = false;
    h.frozen = Math.max(0, h.frozen - dt * (1 + clamp(inp.energy / 12, 0, 1) * 5) - (hits.up || 0) * 0.25);
    if (h.frozen === 0) { fx(s, { k: 'shatter', x: h.x, y: h.y }); sfx(s, 'hit'); h.inv = 0.6; }
    return;
  }

  if (h.eq.charm?.type === 'spring' && h.hp < h.maxHp) { h.regen = (h.regen || 0) + dt * 1.5; if (h.regen >= 1) { h.regen -= 1; h.hp++; } }

  let mx = inp.tx, my = inp.ty;
  const mag = Math.hypot(mx, my);
  if (mag > 1) { mx /= mag; my /= mag; }
  h.moving = mag > 0.18;
  if (h.moving) {
    const slow = h.cast > 0 ? 0.5 : 1;
    moveBody(h, mx * speedOf(h) * slow * dt, my * speedOf(h) * slow * dt, HERO_R, s.minX, s.maxX);
    h.walk += dt * mag * (h.haste > 0 ? 1.4 : 1);
    h.face += turn(h.face, Math.atan2(my, mx)) * Math.min(1, dt * 14);
  }

  // Queue elements, up to three. A fourth pushes the oldest out.
  for (const el in ELEMENTS) for (let i = 0; i < (hits[el] || 0); i++) { h.q.push(el); if (h.q.length > 3) h.q.shift(); sfx(s, 'coin'); }

  // A cast asked for a moment too early is held and thrown as soon as it can be, not lost.
  if (hits.cast || hits.flick) { h.want = 'fwd'; h.wantT = 0.6; }
  else if (hits.ward || hits.raise) { h.want = 'self'; h.wantT = 0.6; }
  if (h.want && h.cd === 0) {
    if (h.want === 'fwd') castForward(s, h, ctx); else if (h.q.length) castSelf(s, h, ctx);
    h.want = '';
  } else if (h.wantT === 0) h.want = '';

  for (const c of s.chests) if (!c.open && dist(h, c) < 1.6) openChest(s, c);
}

const count = (q) => { const c = { fire: 0, frost: 0, storm: 0, stone: 0, life: 0 }; for (const el of q) c[el]++; return c; };

// Who the hero most likely means: something in front of them first, then simply the nearest.
function aimAt(s, h, reach, c) {
  let best = null, score = 1e9;
  const consider = (o, bias = 1) => {
    const d = dist(h, o);
    if (d > reach) return;
    const off = Math.abs(turn(h.face, Math.atan2(o.y - h.y, o.x - h.x)));
    if (h.moving && off > 1.3) return;
    const k = d * (1 + off * 1.4) * bias;
    if (k < score) { score = k; best = o; }
  };
  for (const e of s.enemies) consider(e);
  if (s.stones && c) for (const o of s.stones) if (!o.lit && c[o.el]) consider(o, 0.8);
  if (c && c.life && !c.fire && !c.frost && !c.storm && !c.stone) {
    best = null; score = 1e9;
    for (const o of s.heroes) if (o !== h && !o.dead && o.hp < o.maxHp) consider(o);
    if (s.cart && s.cart.hp < s.cart.maxHp) consider(s.cart);
  }
  return best;
}

function castForward(s, h, ctx) {
  const q = h.q, c = count(q);
  h.q = []; h.cd = 0.42; h.cast = 0.32; h.castKind = 'fwd';
  ctx.buzz(h.id, 20);
  const target = aimAt(s, h, c.stone || c.storm ? 15 : 9, q.length ? c : null);
  if (target) h.face = Math.atan2(target.y - h.y, target.x - h.x);
  const fx0 = h.x + Math.cos(h.face) * 0.8, fy0 = h.y + Math.sin(h.face) * 0.8;
  const pw = (el) => power(s, h, el) * c[el];

  if (!q.length) {                       // nothing queued: a knock with the staff
    sfx(s, 'swing'); fx(s, { k: 'bonk', x: fx0, y: fy0, a: h.face });
    for (const e of [...s.enemies]) if (dist(h, e) < 1.7 + ENEMIES[e.type].r && Math.abs(turn(h.face, Math.atan2(e.y - h.y, e.x - h.x))) < 1) hitEnemy(s, e, 6, h, null, 7);
    return;
  }

  touchStones(s, h, c);
  const harm = 9 * pw('fire') + 8 * pw('frost') + 11 * pw('storm');
  if (c.stone) {
    // A boulder, carrying whatever else was mixed in.
    s.shots.push({ id: s.nid++, x: fx0, y: fy0, vx: Math.cos(h.face) * 21, vy: Math.sin(h.face) * 21, r: 0.4 + 0.12 * c.stone, dmg: Math.round(17 * pw('stone') + harm * 0.7), from: 'h', owner: h.id, els: q, heal: Math.round(18 * pw('life')), life: 1.5, kind: 'boulder' });
    sfx(s, 'shot');
  } else if (c.storm) {
    // Lightning leaps from one monster to the next.
    const pts = [[fx0, fy0]], struck = new Set();
    let from = { x: fx0, y: fy0 }, jumps = 1 + c.storm + (q.length - c.storm), reach = 13;
    while (jumps-- > 0) {
      let next = null, nd = reach;
      for (const e of s.enemies) { if (struck.has(e)) continue; const d = dist(from, e); if (d < nd && (struck.size || Math.abs(turn(h.face, Math.atan2(e.y - h.y, e.x - h.x))) < 0.7)) { nd = d; next = e; } }
      if (!next) break;
      struck.add(next); pts.push([next.x, next.y]); from = next; reach = 6.5;
    }
    if (pts.length === 1) pts.push([fx0 + Math.cos(h.face) * 9, fy0 + Math.sin(h.face) * 9]);
    fx(s, { k: 'bolt', pts, els: q });
    sfx(s, 'zap');
    for (const e of struck) hitEnemy(s, e, Math.round(harm + 4), h, c, 3);
  } else if (c.life === q.length) {
    // Pure life: a wave of mending for friends (and the cart) in front.
    fx(s, { k: 'cone', x: fx0, y: fy0, a: h.face, els: q, len: 9 });
    sfx(s, 'heal');
    const amt = Math.round(18 * pw('life'));
    for (const o of s.heroes) if (o !== h && up(o) && dist(h, o) < 9.5 && Math.abs(turn(h.face, Math.atan2(o.y - h.y, o.x - h.x))) < 0.6) heal(s, o, amt);
    if (s.cart && dist(h, s.cart) < 9.5) mendCart(s, amt);
  } else {
    // Fire and frost come out as a spray.
    const len = 7.5;
    fx(s, { k: 'cone', x: fx0, y: fy0, a: h.face, els: q, len });
    sfx(s, c.fire ? 'flame' : 'frost');
    for (const e of [...s.enemies]) if (dist(h, e) < len + ENEMIES[e.type].r && Math.abs(turn(h.face, Math.atan2(e.y - h.y, e.x - h.x))) < 0.55) hitEnemy(s, e, Math.round(harm + 3), h, c, 4);
    // Friends in the way get singed too. That is mages for you.
    for (const o of s.heroes) if (o !== h && up(o) && dist(h, o) < len && Math.abs(turn(h.face, Math.atan2(o.y - h.y, o.x - h.x))) < 0.45) hurtHero(s, o, Math.max(1, Math.round(harm * 0.25)), ctx);
    if (c.life) heal(s, h, Math.round(8 * pw('life')));
  }
}

// A spell turned on yourself: every element queued does its own thing around you.
function castSelf(s, h, ctx) {
  const q = h.q, c = count(q);
  h.q = []; h.cd = 0.5; h.cast = 0.45; h.castKind = 'self';
  ctx.buzz(h.id, 40);
  const pw = (el) => power(s, h, el) * c[el];
  fx(s, { k: 'nova', x: h.x, y: h.y, r: c.fire || c.frost || c.storm ? 4.6 : 3, els: q });
  sfx(s, 'cast');
  if (c.life) {
    const amt = Math.round(22 * pw('life'));
    for (const o of s.heroes) if (up(o) && dist(h, o) < 5) heal(s, o, amt);
    if (s.cart && dist(h, s.cart) < 6) mendCart(s, amt);
  }
  if (c.stone) { h.shield = Math.round(30 * pw('stone')); h.shieldT = 8; }
  if (c.storm) h.haste = 3 + 2 * c.storm;
  if (c.fire || c.frost || c.storm) {
    const harm = Math.round(13 * pw('fire') + 6 * pw('frost') + 7 * pw('storm'));
    for (const e of [...s.enemies]) if (dist(h, e) < 4.6 + ENEMIES[e.type].r) hitEnemy(s, e, harm, h, { ...c, frost: c.frost * 2 }, 6);
    s.shake = Math.max(s.shake, 0.4);
  }
}

// The standing stones wake to their own element, cast at them from nearby.
function touchStones(s, h, c) {
  if (!s.stones) return;
  for (const o of s.stones) {
    if (o.lit || !c[o.el] || dist(h, o) > 11 || Math.abs(turn(h.face, Math.atan2(o.y - h.y, o.x - h.x))) > 0.5) continue;
    o.p = Math.min(1, o.p + 0.34 * c[o.el]);
    fx(s, { k: 'bolt', pts: [[h.x, h.y], [o.x, o.y]], els: [o.el] });
    if (o.p >= 1) { o.lit = true; sfx(s, 'chest'); fx(s, { k: 'nova', x: o.x, y: o.y, r: 5, els: [o.el] }); float(s, o.x, o.y, 'Awake!', ELEMENTS[o.el].color); }
  }
}

function heal(s, h, n) {
  const got = Math.min(n, h.maxHp - h.hp);
  if (got <= 0) return;
  h.hp += got;
  float(s, h.x, h.y, `+${got}`, '#6dff9c');
  fx(s, { k: 'mend', x: h.x, y: h.y });
}
function mendCart(s, n) {
  const c = s.cart, got = Math.min(n, c.maxHp - c.hp);
  if (got <= 0) return;
  c.hp += got; float(s, c.x, c.y, `+${got}`, '#6dff9c'); fx(s, { k: 'mend', x: c.x, y: c.y });
}

function equip(s, h, id) {
  const i = h.bag.findIndex((it) => it.id === id);
  if (i < 0) return;
  const it = h.bag[i], old = h.eq[it.kind];
  h.bag.splice(i, 1);
  if (old) h.bag.push(old);
  h.eq[it.kind] = it;
  const before = h.maxHp;
  h.maxHp = maxHpOf(s, h);
  h.hp = clamp(h.hp + Math.max(0, h.maxHp - before), 1, h.maxHp);
}
function drop(s, h, id) {
  const i = h.bag.findIndex((it) => it.id === id);
  if (i < 0) return;
  const [it] = h.bag.splice(i, 1);
  s.loot.push({ id: s.nid++, kind: 'item', item: it, x: h.x + Math.cos(h.face) * 1.5, y: h.y + Math.sin(h.face) * 1.5, vx: 0, vy: 0, age: 0, by: h.id });
}

function hurtHero(s, h, dmg, ctx, chill = false) {
  if (!up(h) || h.inv > 0) return false;
  if (h.shield > 0) {
    const soak = Math.min(h.shield, dmg);
    h.shield -= soak; dmg -= soak;
    fx(s, { k: 'clink', x: h.x, y: h.y });
    if (dmg <= 0) { h.inv = 0.2; return true; }
  }
  h.hp -= dmg; h.hurt = 0.25; h.inv = 0.4;
  s.shake = Math.max(s.shake, 0.3);
  float(s, h.x, h.y, `-${dmg}`, '#ff6b6b');
  ctx.buzz(h.id, 90); sfx(s, 'hurt');
  if (chill && h.hp > 0) {
    h.chill++; h.chillT = 5;
    if (h.chill >= 2) { h.chill = 0; h.frozen = 4; h.q = []; toast(h, 'Frozen! Shake your phone to break free.'); ctx.buzz(h.id, 250); sfx(s, 'frost'); }
  }
  if (h.hp <= 0) {
    h.hp = 0; h.down = 14; h.upP = 0; h.frozen = 0; h.q = [];
    ctx.buzz(h.id, 400); sfx(s, 'down');
    toast(h, s.heroes.length > 1 ? 'You are down! A friend can lift you.' : 'You are down!');
  }
  return true;
}

// ---------------------------------------------------------------- monsters

// c: the elements in the spell (or null), kb: how hard it shoves.
function hitEnemy(s, e, dmg, h, c, kb = 4) {
  if (!s.enemies.includes(e)) return;
  if (e.type === 'cairn' && e.ward > 0) {
    // Old Cairn's ward shrugs off everything except the element that undoes it.
    const need = COUNTER[e.wardEl], n = c ? c[need] : 0;
    if (!n) { if (!(e.said > s.t - 1.2)) { e.said = s.t; float(s, e.x, e.y, 'Warded!', ELEMENTS[e.wardEl].color); sfx(s, 'clink'); } return; }
    e.ward -= (0.34 * n) / (0.6 + 0.4 * Math.max(1, s.heroes.length));
    e.hurt = 0.14;
    fx(s, { k: 'clink', x: e.x, y: e.y });
    if (e.ward <= 0) { e.ward = 0; e.stagger = 6; e.wardCd = 13; e.st = 'rec'; e.tm = 2.5; s.shake = 1; sfx(s, 'slam'); fx(s, { k: 'nova', x: e.x, y: e.y, r: 7, els: [e.wardEl] }); say(s, 'The ward breaks!', 'Hit it with everything'); }
    return;
  }
  if (c && c.stone && e.frozen > 0) { dmg = Math.round(dmg * 1.6); float(s, e.x, e.y - 0.4, 'Shatter!', '#bfe9ff'); }
  if (e.type === 'cairn' && e.stagger > 0) dmg = Math.round(dmg * 1.25);
  e.hp -= dmg; e.hurt = 0.14;
  if (e.st === 'idle') e.st = 'chase';
  if (c) {
    if (c.fire) { e.burn = h.eq.charm?.type === 'ember' ? 5 : 3; e.burnDps = Math.max(e.burnDps, 4 * power(s, h, 'fire') * c.fire); e.frozen = 0; e.chill = 0; }
    if (c.frost && e.type !== 'cairn') { e.chill += c.frost; e.slow = 3; if (e.chill >= 3) { e.chill = 0; e.frozen = 3; e.burn = 0; } }
    if (c.storm) e.stun = Math.max(e.stun, (e.type === 'cairn' ? 0.1 : 0.35) * c.storm);
  }
  const a = Math.atan2(e.y - h.y, e.x - h.x), heavy = e.type === 'cairn' ? 0 : e.type === 'brute' ? 0.35 : 1;
  e.kx += Math.cos(a) * kb * heavy; e.ky += Math.sin(a) * kb * heavy;
  float(s, e.x, e.y, String(dmg), '#fff3b0');
  if (e.hp <= 0) killEnemy(s, e, h);
}

function killEnemy(s, e, h) {
  const d = ENEMIES[e.type], i = s.enemies.indexOf(e);
  if (i < 0) return;
  s.enemies.splice(i, 1);
  if (h) h.kills++;
  fx(s, { k: 'puff', x: e.x, y: e.y, type: e.type }); sfx(s, 'pop');
  addXp(s, d.xp);
  const coins = e.type === 'cairn' ? 14 : Math.random() < 0.7 ? (d.gold > 4 ? 3 : 1) : 0;
  for (let k = 0; k < coins; k++) tossLoot(s, { kind: 'gold', n: Math.max(1, Math.round(d.gold / Math.max(1, coins) + rnd(0, 2))) }, e.x, e.y);
  if (Math.random() < (e.type === 'brute' ? 0.45 : 0.1)) tossLoot(s, { kind: 'item', item: makeItem(Math.random, s.stop) }, e.x, e.y);
  if (e.type === 'cairn') {
    for (let k = 0; k < 3; k++) tossLoot(s, { kind: 'item', item: makeItem(Math.random, 3, 1) }, e.x, e.y);
    for (const o of s.enemies) fx(s, { k: 'puff', x: o.x, y: o.y, type: o.type });
    s.enemies.length = 0; s.shots.length = 0; s.zones.length = 0;
    s.won = 0.001; s.shake = 1.4; sfx(s, 'win');
    say(s, 'Old Cairn crumbles', 'The road is safe again');
  }
}

function addXp(s, n) {
  s.xp += n;
  const need = () => Math.round(30 * s.level ** 1.4);
  while (s.xp >= need()) {
    s.xp -= need(); s.level++; sfx(s, 'level');
    for (const h of s.heroes) {
      h.maxHp = maxHpOf(s, h);
      if (up(h)) { h.hp = Math.min(h.maxHp, h.hp + 25); fx(s, { k: 'nova', x: h.x, y: h.y, r: 3, els: ['life'] }); }
      toast(h, `Level ${s.level}! Your spells grow stronger.`);
    }
  }
}

function tossLoot(s, what, x, y) {
  const a = rnd(0, TAU), v = rnd(1.5, 5);
  s.loot.push({ id: s.nid++, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, ...what });
}
function openChest(s, c) {
  c.open = true; sfx(s, 'chest');
  fx(s, { k: 'nova', x: c.x, y: c.y, r: 2.5, els: ['life'] });
  const n = Math.max(1, s.heroes.length);
  for (let i = 0; i < n; i++) tossLoot(s, { kind: 'item', item: makeItem(Math.random, s.stop + 1, i === 0 ? 1 : 0) }, c.x, c.y);
  for (let i = 0; i < 3 + n; i++) tossLoot(s, { kind: 'gold', n: 4 + s.stop * 2 }, c.x, c.y);
}

function stepEnemy(s, e, dt, ctx, standing) {
  const d = ENEMIES[e.type];
  e.hurt = Math.max(0, e.hurt - dt); e.born = Math.max(0, e.born - dt);
  if (e.burn > 0) {
    e.burn = Math.max(0, e.burn - dt);
    e.hp -= e.burnDps * dt;
    if (e.hp <= 0) return killEnemy(s, e, s.heroes[0]);
  }
  if (e.kx || e.ky) {
    moveBody(e, e.kx * dt, e.ky * dt, d.r, s.minX, s.maxX);
    const k = Math.exp(-8 * dt); e.kx *= k; e.ky *= k;
    if (Math.abs(e.kx) + Math.abs(e.ky) < 0.2) e.kx = e.ky = 0;
  }
  if (e.born > 0) return;
  if (e.frozen > 0) { e.frozen = Math.max(0, e.frozen - dt); return; }
  if (e.stun > 0) { e.stun = Math.max(0, e.stun - dt); return; }
  e.slow = Math.max(0, e.slow - dt);
  e.cd = Math.max(0, e.cd - dt);
  const speed = d.speed * (e.slow > 0 ? 0.55 : 1);

  // Who to go for: the cart if that is this one's job, otherwise the nearest mage.
  let target = null, td = 1e9;
  for (const h of standing) { const k = dist(e, h); if (k < td) { td = k; target = h; } }
  const cart = s.cart && e.goal === 'cart' && (!target || td > 3) ? s.cart : null;
  if (cart) { target = cart; td = dist(e, cart); }
  if (!target) return;
  const reach = cart ? 1.6 : HERO_R;

  const ang = Math.atan2(target.y - e.y, target.x - e.x);
  const walk = (v, away = false) => {
    const via = away ? null : viaBridge(e, target.x, target.y);
    let a = via ? Math.atan2(via.y - e.y, via.x - e.x) : ang;
    if (away) a += Math.PI;
    e.face += turn(e.face, away ? ang : a) * Math.min(1, dt * 10);
    moveBody(e, Math.cos(a) * v * dt, Math.sin(a) * v * dt, d.r, s.minX, s.maxX);
  };
  const strike = (dmg) => {
    if (cart) { if (dist(e, cart) < d.r + 2.2) { cart.hp = Math.max(0, cart.hp - dmg); cart.hurt = 0.2; float(s, cart.x, cart.y, `-${dmg}`, '#ffb37a'); sfx(s, 'hit'); } }
    else for (const h of standing) if (dist(e, h) < d.r + HERO_R + 0.5) hurtHero(s, h, dmg, ctx);
  };

  if (e.type === 'cairn') return stepCairn(s, e, dt, ctx, target, td, ang, walk, standing);

  if (e.st === 'wind') {
    e.tm -= dt;
    if (e.tm > 0) return;
    if (e.type === 'wisp') {
      s.shots.push({ id: s.nid++, x: e.x, y: e.y, vx: Math.cos(e.face) * 11, vy: Math.sin(e.face) * 11, r: 0.35, dmg: scaleDmg(s, d.dmg), from: 'e', life: 2.2, kind: 'frost', chill: true });
      sfx(s, 'shot');
    } else if (e.type === 'thornling') {
      moveBody(e, Math.cos(e.face) * 0.9, Math.sin(e.face) * 0.9, d.r, s.minX, s.maxX);
      strike(scaleDmg(s, d.dmg));
    }
    e.st = 'rec'; e.tm = e.type === 'wisp' ? 0.5 : e.type === 'brute' ? 0.9 : 0.45;
    return;
  }
  if (e.st === 'rec') { e.tm -= dt; if (e.tm <= 0) e.st = 'chase'; if (e.type !== 'wisp') return; }

  if (e.type === 'wisp') {
    if (td < 5.5) walk(speed, true); else if (td > 9.5) walk(speed); else e.face += turn(e.face, ang) * Math.min(1, dt * 8);
    if (e.st === 'chase' && td < 12 && e.cd === 0 && !cart) { e.st = 'wind'; e.tm = 0.5; e.cd = 2.1; e.face = ang; }
  } else if (e.type === 'brute') {
    if (td < 2.6 + reach && e.cd === 0) {
      e.st = 'wind'; e.tm = 0.9; e.cd = 2.4;
      s.zones.push({ id: s.nid++, x: e.x + Math.cos(ang) * 1.2, y: e.y + Math.sin(ang) * 1.2, r: 3.2, t: 0, dur: 0.9, dmg: scaleDmg(s, d.dmg), cart: !!cart });
    } else if (td > 1.6 + reach) walk(speed);
  } else {
    if (td < d.r + reach + 0.9 && e.cd === 0) { e.st = 'wind'; e.tm = 0.28; e.cd = 0.9; e.face = ang; }
    else if (td > d.r + reach + 0.3) walk(speed);
  }
}

// Old Cairn. Its ward turns away everything but one element; break it and the party
// has a few seconds to pour damage in before it knits a new one of another kind.
function stepCairn(s, e, dt, ctx, target, td, ang, walk, standing) {
  const d = ENEMIES.cairn, rage = e.hp < e.maxHp / 2, dmg = scaleDmg(s, d.dmg);
  e.stagger = Math.max(0, e.stagger - dt);
  if (e.ward <= 0) {
    e.wardCd -= dt;
    if (e.wardCd <= 0) {
      const order = ['fire', 'frost', 'storm', 'stone'];
      e.wardEl = order[(order.indexOf(e.wardEl) + 1) % 4]; e.ward = 1;
      say(s, `A ward of ${ELEMENTS[e.wardEl].name.toLowerCase()}`, `Break it with ${ELEMENTS[COUNTER[e.wardEl]].name.toLowerCase()}`);
      sfx(s, 'cast'); fx(s, { k: 'nova', x: e.x, y: e.y, r: 5, els: [e.wardEl] });
    }
  }
  if (e.st === 'rec') { e.tm -= dt; if (e.tm <= 0) { e.st = 'chase'; e.cd = rage ? 1.0 : 1.8; } return; }
  if (e.st === 'chase') {
    if (td > 4) walk(d.speed * (rage ? 1.3 : 1));
    else e.face += turn(e.face, ang) * Math.min(1, dt * 6);
    if (e.cd > 0) return;
    const what = ['slam', 'volley', 'summon', 'charge'][e.pat++ % 4];
    e.act = what; e.st = 'wind'; e.face = ang; sfx(s, 'roar');
    if (what === 'slam') { e.tm = 1.0; s.zones.push({ id: s.nid++, x: e.x, y: e.y, r: 6, t: 0, dur: 1.0, dmg }); }
    else if (what === 'volley') { e.tm = 0.7; for (const h of standing) s.zones.push({ id: s.nid++, x: h.x, y: h.y, r: 2.4, t: 0, dur: 1.2 + Math.random() * 0.3, dmg: Math.round(dmg * 0.8), rock: true }); }
    else if (what === 'charge') { e.tm = 0.8; e.ax = Math.cos(ang); e.ay = Math.sin(ang); }
    else e.tm = 0.7;
    return;
  }
  if (e.st === 'wind') {
    e.tm -= dt;
    if (e.tm > 0) return;
    if (e.act === 'charge') { e.st = 'dash'; e.tm = 0.6; return; }
    if (e.act === 'summon') {
      const have = s.enemies.length - 1;
      for (let i = 0; i < (rage ? 4 : 3) && have + i < 8; i++) { const a = rnd(0, TAU); spawn(s, i === 3 ? 'wisp' : 'thornling', e.x + Math.cos(a) * 4, e.y + Math.sin(a) * 4); }
    }
    e.st = 'rec'; e.tm = rage ? 0.5 : 0.9;
    return;
  }
  if (e.st === 'dash') {
    e.tm -= dt;
    const x0 = e.x, y0 = e.y;
    moveBody(e, e.ax * 20 * dt, e.ay * 20 * dt, d.r, s.minX, s.maxX);
    const stopped = Math.hypot(e.x - x0, e.y - y0) < 20 * dt * 0.5;
    for (const h of standing) if (dist(e, h) < d.r + HERO_R) hurtHero(s, h, dmg, ctx);
    if (stopped) { s.shake = 0.8; sfx(s, 'slam'); }
    if (stopped || e.tm <= 0) { e.st = 'rec'; e.tm = stopped ? 1.2 : 0.6; }
  }
}

function separate(s) {
  const list = s.enemies;
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j], min = (ENEMIES[a.type].r + ENEMIES[b.type].r) * 0.9;
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
    if (d >= min || d === 0) continue;
    const p = (min - d) / 2, nx = dx / d, ny = dy / d;
    if (a.type !== 'cairn') moveBody(a, -nx * p, -ny * p, ENEMIES[a.type].r, s.minX, s.maxX);
    if (b.type !== 'cairn') moveBody(b, nx * p, ny * p, ENEMIES[b.type].r, s.minX, s.maxX);
  }
}

// ---------------------------------------------------------------- shots, zones, loot

function stepShots(s, dt, ctx) {
  for (let i = s.shots.length - 1; i >= 0; i--) {
    const b = s.shots[i];
    if (!b) continue;
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    let gone = b.life <= 0 || b.x < s.minX - 2 || b.x > s.maxX + 2 || Math.abs(b.y) > 15;
    if (!gone && b.from === 'h') {
      const owner = s.heroes.find((h) => h.id === b.owner) || s.heroes[0];
      const c = count(b.els);
      let struck = null;
      for (const e of s.enemies) if (dist(b, e) < b.r + ENEMIES[e.type].r) { struck = e; break; }
      if (!struck && s.stones) for (const o of s.stones) if (dist(b, o) < 1.2) { gone = true; break; }
      if (struck && owner) {
        gone = true;
        // The boulder bursts: whatever was mixed in spreads to everything close by.
        const area = c.fire || c.frost || c.storm ? 3.2 : 0;
        fx(s, { k: 'burst', x: b.x, y: b.y, r: Math.max(1.4, area), els: b.els });
        sfx(s, 'slam'); s.shake = Math.max(s.shake, 0.35);
        hitEnemy(s, struck, b.dmg, owner, c, 9);
        if (area) for (const e of [...s.enemies]) if (e !== struck && dist(b, e) < area + ENEMIES[e.type].r) hitEnemy(s, e, Math.round(b.dmg * 0.5), owner, { ...c, stone: 0 }, 5);
        if (b.heal) for (const o of s.heroes) if (up(o) && dist(b, o) < 4) heal(s, o, b.heal);
      }
    } else if (!gone) {
      for (const h of s.heroes) if (dist(b, h) < b.r + HERO_R && hurtHero(s, h, b.dmg, ctx, b.chill)) { gone = true; break; }
      if (!gone && s.cart && dist(b, s.cart) < 1.6) { s.cart.hp = Math.max(0, s.cart.hp - b.dmg); s.cart.hurt = 0.2; gone = true; }
    }
    if (gone) { if (!(b.from === 'h')) fx(s, { k: 'clink', x: b.x, y: b.y }); if (s.shots[i] === b) s.shots.splice(i, 1); }
  }
}

function stepZones(s, dt, ctx) {
  for (let i = s.zones.length - 1; i >= 0; i--) {
    const z = s.zones[i];
    z.t += dt;
    if (z.t < z.dur) continue;
    for (const h of s.heroes) if (dist(z, h) < z.r + HERO_R * 0.5) hurtHero(s, h, z.dmg, ctx);
    if (s.cart && dist(z, s.cart) < z.r + 1) { s.cart.hp = Math.max(0, s.cart.hp - Math.round(z.dmg * 0.6)); s.cart.hurt = 0.2; }
    fx(s, { k: 'slam', x: z.x, y: z.y, r: z.r });
    sfx(s, 'slam'); s.shake = Math.max(s.shake, 0.7);
    s.zones.splice(i, 1);
  }
}

function stepLoot(s, dt) {
  for (let i = s.loot.length - 1; i >= 0; i--) {
    const l = s.loot[i];
    l.age += dt;
    if (l.vx || l.vy) {
      moveBody(l, l.vx * dt, l.vy * dt, 0.3, s.minX, s.maxX);
      const k = Math.exp(-5 * dt); l.vx *= k; l.vy *= k;
      if (Math.abs(l.vx) + Math.abs(l.vy) < 0.1) l.vx = l.vy = 0;
    }
    if (l.age < 0.45) continue;
    for (const h of s.heroes) {
      if (!up(h)) continue;
      const d = dist(h, l);
      if (l.kind === 'gold' && d < 4) { const a = Math.atan2(h.y - l.y, h.x - l.x); l.x += Math.cos(a) * 13 * dt; l.y += Math.sin(a) * 13 * dt; }
      if (d > 0.95) continue;
      if (l.kind === 'gold') { const n = Math.round(l.n * (h.eq.charm?.type === 'coin' ? 1.5 : 1)); h.gold += n; float(s, l.x, l.y, `+${n}`, '#ffd75e'); sfx(s, 'coin'); }
      else {
        if (l.by === h.id && l.age < 2.5) continue;
        if (!h.eq[l.item.kind]) { h.eq[l.item.kind] = l.item; h.maxHp = maxHpOf(s, h); toast(h, `Equipped ${l.item.name}`); }
        else if (h.bag.length < BAG) { h.bag.push(l.item); toast(h, `Found ${l.item.name}`); }
        else { if (!(h.fullAt > s.t - 3)) { h.fullAt = s.t; toast(h, 'Your bag is full. Drop something.'); } continue; }
        float(s, l.x, l.y, l.item.name, '#ffffff'); sfx(s, 'pick');
      }
      s.loot.splice(i, 1);
      break;
    }
  }
}

// ---------------------------------------------------------------- the phone

const EL_BUTTONS = Object.entries(ELEMENTS).map(([id, e]) => ({ id, label: e.icon, color: e.color, name: e.name }));

export function phone(s, p) {
  const h = s.heroes.find((k) => k.id === p.id);
  if (!h) return { title: 'Spellroad', text: 'Joining…', bg: '#1a1626' };
  const lv = s.level;
  const v = {
    layout: 'gamepad', stick: true, bg: '#161320',
    bars: [
      { label: 'Health', v: Math.ceil(h.hp), max: h.maxHp, color: h.hp < h.maxHp * 0.3 ? '#ff4d4d' : '#ff6b6b' },
      { label: `Level ${lv}`, v: s.xp, max: Math.round(30 * lv ** 1.4), color: '#ffd75e', thin: true },
    ],
    gold: h.gold,
    slots: { staff: 'Staff', robe: 'Robe', charm: 'Charm' },
    equip: { staff: itemInfo(h.eq.staff), robe: itemInfo(h.eq.robe), charm: itemInfo(h.eq.charm) },
    bag: h.bag.map(itemInfo), bagSize: BAG, toast: h.toast,
  };
  if (h.dead) {
    v.note = s.lost ? 'The journey is over.' : 'You fell. You return at the next stop.';
    v.buttons = []; v.stick = false;
  } else if (h.down > 0) {
    v.note = s.embers > 0 ? `Down! Shake your phone to get up. ${Math.ceil(h.down)}` : `Down! Only a friend can lift you. ${Math.ceil(h.down)}`;
    v.buttons = s.embers > 0 ? [{ id: 'up', label: 'GET UP', big: true }] : [];
    v.stick = false;
  } else if (h.frozen > 0) {
    v.note = 'Frozen! Shake your phone to break free.';
    v.buttons = [{ id: 'up', label: 'BREAK FREE', big: true }];
    v.stick = false;
  } else {
    v.elements = EL_BUTTONS; v.queue = h.q; v.queueSize = 3;
    v.gestures = ['flick', 'raise'];
    v.hint = 'Flick the phone to cast · lift it upright to ward';
    v.buttons = [{ id: 'cast', label: '✨', big: true, name: 'Cast' }, { id: 'ward', label: '🛡️', name: 'Ward' }];
  }
  return v;
}
