// The big screen. One screen is the host: it creates the lobby and runs the game.
// Other screens (in a "spread out" lobby) join it and draw what the host sends them,
// each from the point of view of the phone that scanned its code.

import { Socket, Direct } from './net.js';
import { GAMES, gameById } from '../games/index.js';
import { W, H, COLORS, text, ring, disc, glow, noGlow, audio, sound, music, clamp, hear, setBuddyArt, setLooks } from './kit.js';
import { portrait } from './hq/portrait.js';
import { poster } from '../games/posters.js';
import { setMuted } from './sound.js';
import { Timeline, leadTime } from './smooth.js';
import { createHub, stepHub, hubPhone, hubLook, hubLearned } from './hq/sim.js';
import { drawHub } from './hq/view.js';
import { drawLineup } from './hq/lineup.js';
import { endFrame } from './hq/gl.js';
import { defaultLook, sanitize } from './hq/looks.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

let info = { base: null, tunnel: false, iceServers: [] };
let socket = null;
let host = false;       // am I running the game?
let myId = null;
let snap = null;        // what is on screen right now (built by the host, received by other screens)
let hostGone = false;

// ---- host state ----
const players = new Map();   // pads
const screens = new Map();    // other screens: id -> { direct }
let code = null, mode = 'huddle';
let scene = 'lobby';         // lobby (the HQ) | intro (the minigame card) | game | results
let sel = 0;                 // the game chosen last
let game = null, state = null, results = null;
let frame = 0;
// The HQ: everyone walking about, and the table where the next game is chosen.
let hub = createHub();
let pickMode = localStorage.getItem('tiltyard-pick') || 'vote';   // vote | vip | screen
let screenPick = null, forceTable = false, intro = null, introGo = false;
// What the HQ and the phones need to know about each game.
const INFO = GAMES.map((g) => ({ id: g.id, name: g.name, tagline: g.tagline, how: g.how, hold: g.hold, tags: g.tags || [], min: g.players?.[0] || 1, max: g.players?.[1] || 99 }));

// ---------------------------------------------------------------- start-up

async function boot() {
  try { info = await (await fetch('/api/info')).json(); } catch { /* keep defaults */ }
  $('huddle').onclick = () => startHost('huddle');
  $('remote').onclick = () => startHost('remote');
  $('join-form').onsubmit = (e) => {
    e.preventDefault();
    const c = $('join-code').value.trim().toUpperCase();
    if (c.length === 4) location.search = `?room=${c}`;
  };
  $('start').onclick = () => { if (host) introGo = true; };
  $('intro-back').onclick = () => host && toLobby();
  $('again').onclick = () => host && startGame();
  $('back').onclick = () => host && toLobby();
  $('quit').onclick = () => { if (host) toLobby(); };
  $('force').onclick = () => { if (host) forceTable = true; };
  $('pick-mode').value = pickMode;
  $('pick-mode').onchange = (e) => { pickMode = e.target.value; localStorage.setItem('tiltyard-pick', pickMode); };
  $('bot').onclick = addBot;
  $('leave').onclick = () => { sessionStorage.removeItem('tiltyard-host'); location.href = '/'; };
  addEventListener('resize', fit);
  addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT') return;
    if (e.key === 'm') setMuted(!audio.muted);                            // all sound
    else if (e.key === 'n') { audio.music = !audio.music; if (!audio.music) music(null); }   // just the band
    else if (host && scene === 'lobby' && pickOpen() && e.key === 'ArrowRight') sel = (sel + 1) % GAMES.length;
    else if (host && scene === 'lobby' && pickOpen() && e.key === 'ArrowLeft') sel = (sel + GAMES.length - 1) % GAMES.length;
    else if (host && scene === 'lobby' && e.key === 'Enter') { if (pickOpen()) screenPick = GAMES[sel].id; else forceTable = true; }
    else if (host && scene === 'intro' && e.key === 'Enter') introGo = true;
  });
  document.fonts?.load('40px "Lilita One"'); document.fonts?.load('700 20px Fredoka');
  setBuddyArt(portrait);   // games drawn in 2D show each player's own character
  fit();

  const saved = JSON.parse(sessionStorage.getItem('tiltyard-host') || 'null');
  if (params.get('room')) joinAsScreen(params.get('room').toUpperCase());
  else if (saved) startHost(saved.mode, saved);
  else if (params.get('host')) startHost(params.get('host') === 'remote' ? 'remote' : 'huddle');
  requestAnimationFrame(tick);
}

function startHost(m, saved) {
  host = true; mode = m;
  socket = new Socket(onHostMessage);
  socket.open(() => {
    const s = JSON.parse(sessionStorage.getItem('tiltyard-host') || 'null') || saved;
    return { t: 'host', mode: m, room: s?.room, hostKey: s?.hostKey };
  });
}

function joinAsScreen(room) {
  host = false;
  let id = sessionStorage.getItem('tiltyard-screen');
  socket = new Socket((m) => {
    if (m.t === 'joined') { myId = m.you; code = m.code; mode = m.mode; hostGone = !m.host; sessionStorage.setItem('tiltyard-screen', m.you); openViewerDirect(); }
    else if (m.t === 'from' && m.d.k === 's') takeSnap(m.d);
    else if (m.t === 'from') viewerDirect?.handle(m.d);
    else if (m.t === 'host-') hostGone = true;
    else if (m.t === 'host+') { hostGone = false; openViewerDirect(); }
    else if (m.t === 'error' || m.t === 'closed') { alert(m.t === 'closed' ? 'The lobby has closed.' : `There is no lobby with the code ${room}.`); location.href = '/'; }
  });
  socket.open(() => ({ t: 'join', role: 'screen', room, id: id || undefined }));
}

// A straight line from this screen to the host, for game state at full frame rate.
let viewerDirect = null, snapN = -1;
const timeline = new Timeline();
function openViewerDirect() {
  viewerDirect?.close(); snapN = -1; timeline.reset();
  if (typeof RTCPeerConnection === 'undefined') return;
  viewerDirect = new Direct({ iceServers: info.iceServers, offerer: true, signal: (d) => socket.to('host', d), onData: takeSnap });
}
function takeSnap(d) {
  if (d.k !== 's' || d.n <= snapN) return;   // late, or the same frame by the slower road
  snapN = d.n; hostGone = false;
  timeline.push(d.ht, d.s, performance.now());
}

// ---------------------------------------------------------------- host: the room

function onHostMessage(m) {
  if (m.t === 'room') {
    myId = m.you; code = m.code; mode = m.mode;
    sessionStorage.setItem('tiltyard-host', JSON.stringify({ room: code, hostKey: m.hostKey, mode }));
    for (const p of m.peers) addPeer(p);
  } else if (m.t === 'replaced') {
    code = null; snap = null;
    $('wait').firstElementChild.textContent = 'This lobby is now open in another tab or window.';
  } else if (m.t === 'peer+') addPeer(m);
  else if (m.t === 'peer-') {
    screens.get(m.id)?.direct?.close();
    screens.delete(m.id);
    const p = players.get(m.id);
    if (p) { p.direct?.close(); players.delete(m.id); }
  } else if (m.t === 'from') {
    const p = players.get(m.from);
    if (p) onPad(p, m.d, false);
    else if (screens.has(m.from)) onScreen(screens.get(m.from), m.from, m.d);
  }
}

function addPeer(peer) {
  if (peer.role === 'screen') { screens.get(peer.id)?.direct?.close(); screens.set(peer.id, { direct: null }); return; }
  let p = players.get(peer.id);
  if (!p) {
    const used = new Set([...players.values()].map((k) => k.idx));
    let idx = 0; while (used.has(idx)) idx++;
    p = { id: peer.id, idx, color: COLORS[idx % COLORS.length], wins: 0, joined: performance.now() };
    p.look = defaultLook(idx, p.color);
    players.set(p.id, p);
  }
  p.name = peer.name || `Player ${p.idx + 1}`;
  p.screen = peer.screen || null;
  p.input = { x: 0.5, y: 0.5, roll: 0, tx: 0, ty: 0, energy: 0, spin: 0, held: {}, hits: {}, live: false };
  p.seq = -1; p.counts = null; p.pending = {}; p.at = 0; p.via = 'relay'; p.lat = null; p.cal = null; p.view = null; p.viewN = 0;
  p.trail = []; p.raw = null;
  p.direct?.close(); p.direct = null;
  socket.to(p.id, { k: 'you', color: p.color, name: p.name, idx: p.idx, ice: info.iceServers });
}

function onScreen(sc2, id, d) {
  if (d.k === 'rtc' && d.sdp?.type === 'offer') {
    sc2.direct?.close();
    sc2.direct = new Direct({ iceServers: info.iceServers, signal: (s) => socket.to(id, s), onData: () => {} });
  }
  if (d.k === 'rtc' || d.k === 'ice') sc2.direct?.handle(d);
}

// To one phone, by the direct line when it is open, through the server when not.
function tell(p, d) { if (!p.direct?.sendSure(d)) socket.to(p.id, d); }

function onPad(p, d, direct) {
  switch (d.k) {
    case 'i': return onInput(p, d.p, direct);
    case 'pg': return direct ? p.direct?.send({ k: 'pn', n: d.n }) : socket.to(p.id, { k: 'pn', n: d.n });
    case 'rtc':
      if (d.sdp?.type === 'offer') {
        p.direct?.close();
        p.direct = new Direct({
          iceServers: info.iceServers,
          signal: (s) => socket.to(p.id, s),
          onData: (data) => onPad(p, data, true),
          report: (r) => socket.send({ t: 'log', d: { who: 'host', about: p.name, browser: browserName, rtc: r } }),
        });
      }
      return p.direct?.handle(d);
    case 'ice': return p.direct?.handle(d);
    case 'cal': p.cal = d.step || null; return;
    case 'name': p.name = String(d.name || '').slice(0, 16) || p.name; return;
    // The phone's own character (kept on the phone) and the controls it has learned.
    case 'me':
      p.look = sanitize(d.look, p.look);
      hubLearned(hub, p.id, d.learned);
      if (d.changed) hubLook(hub, p.id);
      return;
  }
}

// An input packet: [seq, x, y, roll, tiltX, tiltY, shake, spin, pressCounts, held, latency, speedX, speedY]
function onInput(p, a, direct) {
  if (!Array.isArray(a) || a[0] <= p.seq) return;   // out of order: a newer one is already in
  p.seq = a[0];
  const i = p.input;
  p.raw = { x: +a[1] || 0, y: +a[2] || 0, vx: +a[11] || 0, vy: +a[12] || 0 };
  i.roll = +a[3] || 0; i.tx = +a[4] || 0; i.ty = +a[5] || 0;
  i.energy = +a[6] || 0; i.spin = +a[7] || 0;
  const counts = a[8] || {};
  if (p.counts) for (const k in counts) { const n = counts[k] - (p.counts[k] || 0); if (n > 0) p.pending[k] = (p.pending[k] || 0) + n; }
  p.counts = counts;
  i.held = Object.fromEntries((a[9] || []).map((k) => [k, true]));
  p.lat = a[10] ?? null;
  i.lat = p.lat || 0;             // how long this phone's messages take to arrive, in ms: games that judge timing allow for it
  i.raw = a[13] || null;          // every sensor as the phone reads it, when the game asked for that
  p.via = direct ? 'direct' : 'relay';
  p.at = performance.now();
}

const list = () => [...players.values()].sort((a, b) => a.joined - b.joined);
const leader = () => list()[0] || null;

// The chosen game's card: everyone lines up and says they are ready, as before a minigame.
function toIntro(id) {
  const g = gameById(id); if (!g) return;
  sel = GAMES.indexOf(g); intro = { id, ready: {}, t: 0 }; introGo = false; scene = 'intro';
}
function startGame() {
  if (!players.size) return;
  if (GAMES[sel].players && players.size < GAMES[sel].players[0]) return;
  game = GAMES[sel];
  state = game.setup(list().map(pub));
  results = null; intro = null; scene = 'game';
}
function toLobby() { scene = 'lobby'; game = null; state = null; results = null; summary = null; intro = null; hub.table.phase = 'gather'; hub.table.votes = {}; hub.table.ready = 0; }
const pickOpen = () => pickMode === 'screen' && hub.table.phase === 'pick';
let resultsT = 0, summary = null;

function addBot() {
  const f = document.createElement('iframe');
  f.className = 'bot';
  f.src = `/p/${code}?bot=1&name=${encodeURIComponent('Bot ' + (document.querySelectorAll('iframe.bot').length + 1))}&s=${myId}`;
  document.body.appendChild(f);
}

const pub = (p) => ({ id: p.id, name: p.name, color: p.color });
const browserName = /Edg\//.test(navigator.userAgent) ? 'edge' : /Chrome\//.test(navigator.userAgent) ? 'chrome' : /Firefox\//.test(navigator.userAgent) ? 'firefox' : /Safari\//.test(navigator.userAgent) ? 'safari' : 'other';

// How long the host's own frames take, for the local log: a slow screen looks like a slow network.
let slowFrames = 0, frameCount = 0;
setInterval(() => {
  if (host && code && players.size) socket.send({ t: 'log', d: { who: 'host', browser: browserName, fps: Math.round(frameCount / 4), slowFrames, players: [...players.values()].map((p) => `${p.name}:${p.via}:${p.lat}`) } });
  slowFrames = 0; frameCount = 0;
}, 4000);

// One step of the host: read the phones, move the game on, tell everyone.
function hostStep(dt) {
  const now = performance.now();
  const all = list();
  for (const p of all) {
    p.input.live = now - p.at < 1000;
    // Draw the pointer where the phone points now, not where it pointed when the reading left it.
    // This also keeps it moving evenly when readings arrive in clumps.
    if (p.raw) {
      const lead = leadTime(now - p.at, p.lat);
      p.input.x = p.raw.x + p.raw.vx * lead; p.input.y = p.raw.y + p.raw.vy * lead;
    }
    p.input.hits = p.pending; p.pending = {};
  }
  const boss = leader();

  if (scene === 'lobby') {
    stepHub(hub, dt, all.map((p) => ({ id: p.id, idx: p.idx, input: p.input, live: p.input.live })), { games: INFO, mode: pickMode, vip: boss?.id, screenPick, force: forceTable });
    screenPick = null; forceTable = false;
    if (hub.go) toIntro(hub.go);
  } else if (scene === 'intro') {
    intro.t += dt;
    for (const p of all) if (p.input.hits.ready) intro.ready[p.id] = true;
    const waiting = all.filter((p) => p.input.live && !intro.ready[p.id]).length;
    if (boss?.input.hits.lobby) toLobby();
    else if (introGo || (all.length && !waiting && intro.t > 1.2) || intro.t > 30) startGame();
  } else if (scene === 'game') {
    const ctx = {
      players: all.map((p) => ({ id: p.id, name: p.name, color: p.color, input: p.input })),
      buzz: (id, ms) => { const q = players.get(id); if (q) tell(q, { k: 'buzz', ms }); },
      mode,
    };
    game.update(state, dt, ctx);
    if (state.over) {
      results = state.over.filter((r) => players.has(r.id)); resultsT = 0;
      summary = state.summary || null;       // a team game hands over one result for everybody, in place of a ranking
      if (results[0] && !state.summary) players.get(results[0].id).wins++;
      scene = 'results';
    }
  } else if (scene === 'results') {
    resultsT += dt;
  }
  if (scene === 'results' && boss) {
    if (boss.input.hits.again) startGame();
    else if (boss.input.hits.lobby) toLobby();
  }

  // What each phone shows. Sent only when it changes.
  for (const p of all) {
    let v;
    if (scene === 'game') v = game.phone(state, pub(p)) || {};
    else if (scene === 'results') {
      const place = results.findIndex((r) => r.id === p.id);
      v = summary ? { title: '★'.repeat(summary.stars) + '☆'.repeat(3 - summary.stars), text: summary.personal?.[p.id] || summary.line, bg: p.color }
        : { title: place === 0 ? 'You win!' : place > 0 ? `#${place + 1}` : 'Done', text: place >= 0 ? `Score ${results[place].score}` : '', bg: p.color };
      if (p === boss) v.buttons = [{ id: 'again', label: 'Play again' }, { id: 'lobby', label: 'Back to the HQ' }];
    } else if (scene === 'intro') {
      const g = GAMES[sel], ready = intro.ready[p.id];
      v = { title: g.name, text: ready ? 'Ready! Waiting for the others…' : `${HOLD[g.hold]?.[1] || ''}. ${g.how}`, bg: p.color, poster: g.id, hold: g.hold,
        buttons: ready ? [] : [{ id: 'ready', label: 'READY', big: true }] };
      if (p === boss) v.buttons = [...v.buttons, { id: 'lobby', label: 'Back to the HQ', small: true }];
    } else {
      v = hubPhone(hub, p, { games: INFO, mode: pickMode, vip: boss?.id, vipName: boss?.name });
    }
    v.hold = scene === 'game' ? v.hold || game.hold : v.hold || 'any';
    const j = JSON.stringify(v);
    if (j !== p.view) { p.view = j; tell(p, { k: 'view', n: ++p.viewN, v }); }
  }

  snap = {
    scene, code, mode, sel, game: game?.id || null, state, results, summary: scene === 'results' ? summary : null, rt: Math.round(resultsT * 100) / 100, host: myId,
    hub: scene === 'lobby' ? hub : null, intro: scene === 'intro' ? intro : null, pick: pickMode,
    players: all.map((p) => ({
      id: p.id, name: p.name, color: p.color, screen: p.screen, wins: p.wins, idx: p.idx, look: p.look,
      via: p.via, lat: p.lat, live: p.input.live, cal: p.cal, x: p.input.x, y: p.input.y,
    })),
  };
  // Other screens get every frame over their direct line; through the server, every second one.
  if (screens.size) {
    const msg = { k: 's', n: frame, ht: now, s: snap }, textMsg = JSON.stringify(msg);
    for (const [id, s2] of screens) {
      if (!s2.direct?.sendText(textMsg) && frame % 2 === 0) socket.to(id, msg);
    }
  }
}

// ---------------------------------------------------------------- drawing

const stage = $('stage'), over = $('overlay');
const sc = stage.getContext('2d'), oc = over.getContext('2d');
let scale = 1;

function fit() {
  const dpr = Math.min(2, devicePixelRatio || 1);
  const k = Math.min(innerWidth / W, innerHeight / H);
  for (const cv of [stage, over]) {
    cv.style.width = `${W * k}px`; cv.style.height = `${H * k}px`;
    cv.width = Math.round(W * k * dpr); cv.height = Math.round(H * k * dpr);
  }
  scale = k * dpr;
}

let last = performance.now(), shown = '', shownGame = null;
const trails = new Map();

function tick(now) {
  requestAnimationFrame(tick);
  if (now - last > 25) slowFrames++;
  frameCount++;
  const dt = Math.min(0.05, (now - last) / 1000); last = now; frame++;
  if (host && code) hostStep(dt);
  else if (!host) snap = timeline.at(performance.now()) || snap;
  if (!snap) { document.body.dataset.scene = code ? 'wait' : 'home'; return; }
  document.body.dataset.scene = snap.scene;
  document.body.dataset.role = host ? 'host' : 'screen';
  $('lost').hidden = !hostGone;

  // Whose eyes this screen looks through: the player whose phone scanned this screen's code.
  const pov = snap.mode === 'remote' ? snap.players.find((p) => p.screen === myId)?.id || null : null;
  const t = now / 1000;

  // A game that draws in its own layer (3D) is told when it leaves the screen.
  const showing = snap.scene === 'game' && snap.state ? gameById(snap.game) : null;
  if (shownGame && shownGame !== showing) shownGame.unmount?.();
  shownGame = showing;
  setLooks(snap.players);
  sc.setTransform(scale, 0, 0, scale, 0, 0);
  if (snap.scene === 'game' && snap.state) gameById(snap.game).render(sc, snap.state, { players: snap.players, pov, t });
  else if (snap.scene === 'results') (snap.summary ? drawTeam : drawResults)(sc, snap, t);
  else if (snap.scene === 'intro' && snap.intro) drawIntro(sc, snap, t);
  else if (snap.hub) {
    hear(snap.hub);
    const boss = snap.players[0];
    drawHub(stage, sc, snap.hub, snap, t, { games: INFO, mode: snap.pick, vipName: boss?.name, pov });
  }
  endFrame();

  oc.setTransform(scale, 0, 0, scale, 0, 0);
  oc.clearRect(0, 0, W, H);
  drawCalibration(oc, snap.players, t);

  listen(snap);
  updateDom(pov);
}

// What the lobby sounds like: a band, a blip as each person arrives, a tick as the game changes.
const heard = { scene: '', ids: '', sel: -1 };
function listen(sn) {
  const ids = sn.players.map((p) => p.id);
  if (heard.scene !== sn.scene) {
    if (sn.scene === 'game') { sound('start'); music(gameById(sn.game)?.quiet ? null : 'play'); }
    else if (sn.scene === 'results') { music(null); sound(sn.summary && sn.summary.stars === 0 ? 'up' : 'win'); music('results'); }
    else { music('lobby'); if (heard.scene) sound('select'); }
    heard.scene = sn.scene;
  } else if (sn.scene === 'lobby') {
    const before = heard.ids ? heard.ids.split(',') : [];
    if (ids.some((id) => !before.includes(id))) sound('join'); else if (before.some((id) => id && !ids.includes(id))) sound('leave');
    if (heard.sel !== sn.sel && heard.sel !== -1) sound('nav');
  }
  heard.ids = ids.join(); heard.sel = sn.sel;
}

// Before a game: its card, how to hold the phone, and everyone lined up waiting to say READY.
function drawIntro(c, sn, t) {
  const g = gameById(sn.game) || GAMES[sn.sel] || GAMES[0], it = sn.intro;
  const heads = drawLineup(stage, c, sn.players, { mode: 'intro', ready: it.ready, t });
  // The card: the game's poster, its name, the way to hold the phone and what to do.
  const k = clamp(it.t / 0.45, 0, 1), e = 1 - (1 - k) ** 3;
  c.save(); c.translate(0, (1 - e) * -60); c.globalAlpha = k;
  c.fillStyle = 'rgba(12,10,31,.82)'; c.beginPath(); c.roundRect(W / 2 - 560, 34, 1120, 300, 32); c.fill();
  c.save(); c.beginPath(); c.roundRect(W / 2 - 540, 54, 440, 260, 22); c.clip(); try { poster(g.id, c, 440, 260, t); } catch { /* no poster */ } c.restore();
  c.save(); c.translate(W / 2 - 540, 54); c.restore();
  c.font = '400 26px "Lilita One", ui-rounded, system-ui, sans-serif'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = '#ff8fc7'; c.fillText('NEXT MINIGAME', W / 2 - 70, 80);
  c.font = '400 72px "Lilita One", ui-rounded, system-ui, sans-serif'; c.fillStyle = '#ffd75e'; c.fillText(g.name, W / 2 - 72, 134);
  const hold = HOLD[g.hold] || HOLD.any;
  text(c, `${hold[0]} ${hold[1]}`, W / 2 - 70, 190, { size: 30, align: 'left', color: '#7fe8ff' });
  wrap(c, g.how, W / 2 - 70, 232, 600, 26, '#fff');
  c.restore();
  // Who is ready.
  const n = sn.players.length, done = sn.players.filter((p) => it.ready[p.id]).length;
  for (const p of sn.players) {
    const h = heads[p.id]; if (!h) continue;
    const r = it.ready[p.id];
    c.font = '700 22px Fredoka, ui-rounded, system-ui, sans-serif';
    const w = c.measureText(p.name).width + 30;
    c.fillStyle = p.color; c.beginPath(); c.roundRect(h.x - w / 2, h.y - 18, w, 34, 17); c.fill();
    text(c, p.name, h.x, h.y, { size: 22, color: '#14122b' });
    c.fillStyle = r ? '#3ddc97' : 'rgba(255,255,255,.18)'; c.beginPath(); c.roundRect(h.x - 50, h.fy + 26, 100, 34, 17); c.fill();
    text(c, r ? 'READY' : '…', h.x, h.fy + 43, { size: 20, color: r ? '#06281a' : '#fff' });
  }
  const left = Math.max(0, Math.ceil(30 - it.t));
  text(c, done === n ? 'Here we go!' : `Press READY on your phone · ${done}/${n}${left <= 10 ? ` · starting in ${left}` : ''}`, W / 2, H - 34, { size: 28, color: done === n ? '#3ddc97' : '#fff' });
}
function wrap(c, str, x, y, maxW, size, color) {
  c.font = `600 ${size}px Fredoka, ui-rounded, system-ui, sans-serif`; c.fillStyle = color; c.textAlign = 'left';
  let line = '', yy = y;
  for (const word of String(str).split(' ')) { const test = line ? `${line} ${word}` : word; if (c.measureText(test).width > maxW && line) { c.fillText(line, x, yy); line = word; yy += size * 1.3; } else line = test; }
  if (line) c.fillText(line, x, yy);
}

// The end of a team game: one result for the whole crew. Stars, how close the next one was,
// and the job to watch next time. Nobody is ranked.
function drawTeam(c, sn, t) {
  const m = sn.summary, rt = sn.rt || 0;
  const heads = drawLineup(stage, c, sn.players, { mode: 'team', stars: m.stars, t, rt });
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(20,14,50,.78)'); g.addColorStop(0.62, 'rgba(20,14,50,.55)'); g.addColorStop(0.75, 'rgba(20,14,50,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = '400 76px "Lilita One", ui-rounded, system-ui, sans-serif'; c.fillStyle = '#fff';
  c.fillText(['So close!', 'Shift survived!', 'Great night!', 'A perfect night!'][m.stars], W / 2, 84);
  // The stars land one at a time.
  for (let i = 0; i < 3; i++) {
    const on = i < m.stars, k = on ? clamp((rt - 0.5 - i * 0.45) / 0.3, 0, 1) : 1, z = on ? 1 + (1 - k) * 1.4 : 1, x = W / 2 + (i - 1) * 210, y = 250 + (i === 1 ? -22 : 0);
    c.save(); c.translate(x, y); c.rotate((i - 1) * 0.16); c.scale(z, z);
    c.fillStyle = on && k > 0 ? '#ffd75e' : 'rgba(255,255,255,.12)'; if (on && k > 0) { c.shadowColor = '#ffd75e'; c.shadowBlur = 40; }
    c.beginPath(); for (let j = 0; j < 10; j++) { const a = (j / 10) * Math.PI * 2 - Math.PI / 2, r = j % 2 ? 42 : 96; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.fill(); c.shadowBlur = 0;
    c.restore();
  }
  // How far it was to the next star, as a bar with the stars marked on it.
  const bx = W / 2 - 430, bw = 860, by2 = 404, top = m.par * 1.45, shown = m.total * clamp((rt - 0.4) / 1.4, 0, 1);
  c.fillStyle = 'rgba(255,255,255,.12)'; c.beginPath(); c.roundRect(bx, by2, bw, 34, 17); c.fill();
  c.fillStyle = '#3ddc97'; c.beginPath(); c.roundRect(bx, by2, Math.max(34, bw * clamp(shown / top, 0, 1)), 34, 17); c.fill();
  [1, 1.17, 1.35].forEach((k, i) => { const x = bx + bw * (m.par * k) / top; c.fillStyle = '#fff'; c.fillRect(x - 2, by2 - 10, 4, 54); text(c, '★'.repeat(i + 1), x, by2 - 26, { size: 20, color: '#ffd75e' }); });
  text(c, `${Math.round(shown)} made`, bx + 16, by2 + 18, { size: 20, color: '#14122b', align: 'left' });
  text(c, m.line, W / 2, 492, { size: 36, color: '#ffe9a8' });
  text(c, `${m.hits} of ${m.shifts} shifts made  ·  best run of ${m.combo} on the beat`, W / 2, 540, { size: 22, alpha: 0.7 });
  if (m.worst) {
    c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.roundRect(W / 2 - 480, 574, 960, 84, 24); c.fill();
    text(c, `Next time, watch the ${m.worst.icon} ${m.worst.name}`, W / 2, 602, { size: 26, color: '#7fd6ff' });
    text(c, m.worst.tip, W / 2, 636, { size: 22, alpha: 0.9, weight: 600 });
  }
  // The whole crew, together: their names under their feet.
  for (const p of sn.players) { const h = heads[p.id]; if (h) text(c, p.name.slice(0, 10), h.x, Math.min(H - 16, h.fy + 26), { size: 20 }); }
  if (m.stars && rt > 1.2) for (let i = 0; i < 60; i++) { const fall = ((rt - 1.2) * (120 + (i % 7) * 30) + i * 97) % (H + 80), x = (i * 211 + Math.sin(t * 2 + i) * 40) % W; c.save(); c.translate(x, fall - 40); c.rotate(t * 3 + i); c.fillStyle = COLORS[i % COLORS.length]; c.fillRect(-7, -12, 14, 24); c.restore(); }
}

// The end of a game: everyone on a podium, the scores counting up, paper falling for the winner.
function drawResults(c, sn, t) {
  const rt = sn.rt || 0, by = Object.fromEntries(sn.players.map((p, i) => [p.id, { ...p, i }]));
  const list = (sn.results || []).filter((r) => by[r.id]);
  const heads = drawLineup(stage, c, sn.players, { mode: 'podium', order: list.map((r) => r.id), t, rt });
  c.font = '400 86px "Lilita One", ui-rounded, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ffd75e';
  c.fillText(list[0] ? `${by[list[0].id].name} wins!` : 'Done!', W / 2, 62 + Math.sin(t * 3) * 4);
  // Names and scores over the heads of the top three; the rest in a row below.
  list.forEach((r, rank) => {
    const p = by[r.id], h = heads[r.id]; if (!h) return;
    const show = clamp((rt - 1.6) / 1, 0, 1);
    c.font = '700 26px Fredoka, ui-rounded, system-ui, sans-serif'; const w = c.measureText(p.name).width + 34;
    c.fillStyle = p.color; c.beginPath(); c.roundRect(h.x - w / 2, h.y - 20, w, 38, 19); c.fill();
    text(c, p.name, h.x, h.y, { size: rank < 3 ? 26 : 20, color: '#14122b' });
    text(c, String(Math.round(r.score * show * 10) / 10), h.x, h.y - 44, { size: rank < 3 ? 40 : 24, color: '#ffd75e' });
    if (rank < 3) text(c, ['1st', '2nd', '3rd'][rank], h.x, h.fy + 40, { size: 30, color: 'rgba(20,18,43,.55)' });
  });
  if (rt > 1.6) for (let i = 0; i < 70; i++) {
    const fall = ((rt - 1.6) * (120 + (i % 7) * 30) + i * 97) % (H + 80), x = (i * 211 + Math.sin(t * 2 + i) * 40) % W;
    c.save(); c.translate(x, fall - 40); c.rotate(t * 3 + i); c.fillStyle = COLORS[i % COLORS.length]; c.fillRect(-7, -12, 14, 24); c.restore();
  }
}

// A phone that is fine-tuning its aim gets a mark to point at, in its own colour.
function drawCalibration(c, ps, t) {
  for (const p of ps) {
    if (!p.cal) continue;
    const [x, y] = p.cal === 'tl' ? [W * 0.1, H * 0.1] : p.cal === 'br' ? [W * 0.9, H * 0.9] : [W / 2, H / 2];
    c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(0, 0, W, H);
    const r = 46 + 8 * Math.sin(t * 6);
    glow(c, p.color, 30); ring(c, x, y, r, p.color, 8); noGlow(c);
    disc(c, x, y, 9, '#fff');
    c.fillStyle = '#fff'; c.fillRect(x - 70, y - 2, 140, 4); c.fillRect(x - 2, y - 70, 4, 140);
    text(c, `${p.name}: aim here, then tap`, W / 2, H / 2, { size: 54, color: p.color });
  }
}

// The address other devices should use. A tunnel's address wins wherever this page
// was opened from; otherwise this page's own, unless it was opened as "localhost",
// which only means something on this computer.
function publicBase() {
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  return (info.tunnel || local) && info.base ? info.base : location.origin;
}
function padUrl() { return `${publicBase()}/p/${snap.code}?s=${myId}`; }

// Small pictures made once: each game's poster for its card, each player's face for their chip.
const thumbs = new Map(), faces = new Map();
function thumb(id) {
  if (!thumbs.has(id)) { const cv = document.createElement('canvas'); cv.width = 480; cv.height = 270; poster(id, cv.getContext('2d'), 480, 270, 1.3); thumbs.set(id, cv.toDataURL('image/jpeg', 0.85)); }
  return thumbs.get(id);
}
function face(color, name) {
  const key = `${color}${name}`;
  if (!faces.has(key)) { const cv = document.createElement('canvas'); cv.width = cv.height = 96; const x = cv.getContext('2d'); x.fillStyle = color; x.beginPath(); x.arc(48, 48, 46, 0, 7); x.fill(); x.fillStyle = '#14122b'; x.font = '52px "Lilita One", system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText((name || '?')[0].toUpperCase(), 48, 52); faces.set(key, cv.toDataURL()); }
  return faces.get(key);
}
const HOLD = { point: ['👉', 'Aim it'], flat: ['🫳', 'Tilt it'], shake: ['🫨', 'Shake it'], pad: ['🎮', 'Thumbs and motion'], any: ['📱', 'Move it'] };

function updateDom(pov) {
  const url = padUrl();
  const T = snap.hub?.table;
  const picking = snap.scene === 'lobby' && snap.pick === 'screen' && T?.phase === 'pick';
  const sig = JSON.stringify([snap.scene, snap.code, snap.mode, snap.sel, url, pov, snap.pick, picking, snap.intro && Object.keys(snap.intro.ready).length,
    snap.players.map((p) => [p.id, p.name, p.via, p.live, p.wins, p.screen, Math.round((p.lat ?? -1) / 5)])]);
  if (sig === shown) return;
  shown = sig;
  document.body.dataset.picking = picking ? '1' : '0';
  document.body.dataset.crowd = snap.players.length ? '1' : '0';

  const qr = `/api/qr?d=${encodeURIComponent(url)}`;
  if ($('qr').dataset.src !== qr) { $('qr').dataset.src = qr; $('qr').src = qr; $('qr-small').src = qr; }
  $('code').textContent = snap.code; $('code-small').textContent = snap.code;
  $('url').textContent = url.replace(/^https?:\/\//, '').replace(/\?.*/, '');
  $('insecure').hidden = url.startsWith('https');
  $('mode-note').innerHTML = snap.mode === 'remote'
    ? `<b>Spread out.</b> Others open <u>${esc(publicBase().replace(/^https?:\/\//, ''))}/?room=${esc(snap.code)}</u> on their own computer and scan the code there.`
    : '';
  if ($('pick-mode').value !== snap.pick) $('pick-mode').value = snap.pick;

  // The screen picks: the games as cards over the HQ, chosen with the arrows and Enter, or a click.
  const shelf = $('games');
  if (shelf.children.length !== GAMES.length) {
    shelf.innerHTML = GAMES.map((k, i) => `<button class="card" data-i="${i}"><img alt="" src="${thumb(k.id)}"><b>${esc(k.name)}</b><small>${esc(k.tagline)}</small></button>`).join('');
    for (const b of shelf.children) b.onclick = () => { if (host) { sel = +b.dataset.i; screenPick = GAMES[sel].id; } };
  }
  [...shelf.children].forEach((b, i) => { b.classList.toggle('on', i === snap.sel); const g = GAMES[i]; b.disabled = !!(g.players && snap.players.length < g.players[0]); });

  // The intro's buttons.
  if (snap.scene === 'intro') { const n = snap.players.length, r = Object.keys(snap.intro.ready).length; $('start').textContent = r >= n ? 'Starting…' : `Start now (${r}/${n} ready)`; }

  // Everyone who is in: a tag each along the bottom.
  const boss = snap.players[0];
  const ul = $('players'), have = new Map([...ul.children].map((li) => [li.dataset.id, li]));
  snap.players.forEach((p) => {
    let li = have.get(p.id);
    if (!li) { li = document.createElement('li'); li.dataset.id = p.id; li.className = 'pop'; li.innerHTML = '<img alt=""><div><b></b><span></span></div>'; ul.appendChild(li); }
    have.delete(p.id);
    li.style.setProperty('--c', p.color); li.classList.toggle('idle', !p.live);
    const f = face(p.color, p.name); if (li.firstChild.src !== f) li.firstChild.src = f;
    li.querySelector('b').textContent = p.name + (p === boss ? ' ★' : '');
    li.querySelector('span').textContent = (p.wins ? `${p.wins} win${p.wins > 1 ? 's' : ''} · ` : '') + (p.live ? `${p.via === 'direct' ? 'direct' : 'relayed'}${p.lat != null ? ` ${Math.round(p.lat)} ms` : ''}` : 'asleep') + (p.id === pov ? ' · this screen' : '');
  });
  for (const li of have.values()) li.remove();
  $('nobody').hidden = snap.players.length > 0;
}

boot();

// For checks run from a script: what the screen believes right now.
window.tiltyard = { play(i) { if (host) { sel = i; startGame(); } }, get snap() { return snap; }, get host() { return host; }, get id() { return myId; }, get direct() { return !!viewerDirect?.open; }, get lag() { return { gap: Math.round(timeline.gap), jitter: Math.round(timeline.jitter), delay: Math.round(timeline.delay) }; } };
