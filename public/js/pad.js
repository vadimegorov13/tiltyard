// The phone. It reads its motion sensors, sends them to the host 60 times a second,
// and shows whatever the game wants this player to see: a colour, a few words, buttons.

import { Socket, Direct } from './net.js';
import { pointing, Pointer, Tilt, Shake, clamp } from './sensors.js';
import { buddy, setBuddyArt, setLooks } from './kit.js';
import { portrait } from './hq/portrait.js';
import { poster } from '../games/posters.js';
import { startHub, showHub, myLook, myLearned } from './hubpad.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const bot = params.get('bot') === '1';
const pathCode = location.pathname.match(/^\/p\/([A-Za-z]{4})/)?.[1];
let room = (pathCode || params.get('room') || '').toUpperCase();

let socket = null, direct = null, ice = [];
let joined = false, joining = false, hostHere = true;
let view = {}, me = { name: '', color: '#888' };

// ---- what the sensors say ----
const pointer = new Pointer(), tilt = new Tilt(), shake = new Shake();
let aim = null;                 // latest pointing(): where the phone points
let angles = { beta: 0, gamma: 0 };
let sensors = false;            // has a real reading arrived?
let energy = 0, spin = 0;
let touch = { x: 0.5, y: 0.5, jx: 0, jy: 0 };   // stand-in when there are no sensors
const counts = {}, held = new Set();
let seq = 0, latency = null, pings = new Map(), pingN = 0, viewN = -1;
let calStep = null, calFirst = null;

// ---------------------------------------------------------------- joining

// No zooming: a double tap or a pinch in the middle of a game must not blow the page up.
// iOS ignores the viewport's "no scaling", so the gestures themselves are refused.
function lockZoom() {
  let lastEnd = 0;
  const no = (e) => e.preventDefault();
  document.addEventListener('touchend', (e) => { const now = Date.now(); if (now - lastEnd < 350 && !e.target.closest('input')) e.preventDefault(); lastEnd = now; }, { passive: false });
  document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
  for (const type of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick']) document.addEventListener(type, no, { passive: false });
}

function boot() {
  lockZoom();
  $('name').value = params.get('name') || localStorage.getItem('tiltyard-name') || '';
  $('room').value = room;
  $('room-row').hidden = !!room;
  $('join').onsubmit = async (e) => {
    e.preventDefault();
    if (joining) return;   // a second tap, or the keyboard's Go and the button together
    room = $('room').value.trim().toUpperCase();
    if (room.length !== 4) return fail('Type the four letters shown on the screen.');
    joining = true; $('error').hidden = true;
    const name = $('name').value.trim().slice(0, 16);
    if (name) localStorage.setItem('tiltyard-name', name);
    const ok = await askSensors();   // must happen inside the tap, or iOS refuses
    listen();
    connect(name);
    if (!ok) $('touch-note').textContent = 'Motion access was refused, so drag here instead.';
  };
  $('centre').onclick = centre;
  $('menu-btn').onclick = () => { $('menu').hidden = !$('menu').hidden; };
  $('tune').onclick = () => { $('menu').hidden = true; startTuning(); };
  $('leave').onclick = () => { socket?.send({ t: 'leave' }); socket?.close(); sessionStorage.removeItem(`tiltyard-pad-${room}`); location.href = location.pathname; };
  $('cal').onclick = tuneTap;
  bindTouch();
  bindStick();
  bindSurface();
  startHub({ onLook: () => drawFace(), press, hold: (id, on) => { if (on) held.add(id); else held.delete(id); send(); }, stick: hubStick, send, tell: (d) => toHost(d), bot });
  if (bot) { listen(); connect($('name').value || 'Bot'); }
}

// The little picture in the corner: this player's own character.
function drawFace() {
  if (!bot) { setBuddyArt(portrait); setLooks([{ color: me.color, look: myLook(me.idx || 0, me.color) }]); }
  const cv = document.createElement('canvas'); cv.width = 96; cv.height = 120; buddy(cv.getContext('2d'), 48, 114, 0.95, me.color, { kind: me.idx || 0 }); $('face').src = cv.toDataURL();
}

function fail(msg) { $('error').textContent = msg; $('error').hidden = false; }

async function askSensors() {
  try {
    for (const E of [window.DeviceOrientationEvent, window.DeviceMotionEvent]) {
      if (E?.requestPermission && (await E.requestPermission()) !== 'granted') return false;
    }
    return true;
  } catch { return false; }
}

function connect(name) {
  const key = `tiltyard-pad-${room}`;
  socket?.close();
  socket = new Socket(onMessage, (s) => { if (s === 'lost') { joined = false; status(); } });
  socket.open(() => ({
    t: 'join', role: 'pad', room, name,
    id: bot ? undefined : sessionStorage.getItem(key) || undefined,
    screen: params.get('s') || undefined,
  }));
}

function onMessage(m) {
  if (m.t === 'joined') {
    joined = true; hostHere = m.host;
    if (!bot) sessionStorage.setItem(`tiltyard-pad-${room}`, m.you);
    document.body.dataset.scene = 'play';
    keepAwake();
    status();
  } else if (m.t === 'replaced') {
    joined = false; joining = false;
    document.body.dataset.scene = 'join';
    fail('This controller was opened somewhere else. Tap Join to use it here.');
  } else if (m.t === 'error') {
    socket.close(); joining = false;
    document.body.dataset.scene = 'join';
    $('room-row').hidden = false;
    fail(m.code === 'full' ? 'That lobby is full.' : `There is no lobby called ${room}. Check the letters on the screen.`);
  } else if (m.t === 'closed') {
    socket.close(); joining = false;
    document.body.dataset.scene = 'join';
    fail('The lobby has closed.');
  } else if (m.t === 'host-') { hostHere = false; status(); }
  else if (m.t === 'host+') { hostHere = true; status(); }
  else if (m.t === 'pong') { /* server keep-alive */ }
  else if (m.t === 'from') onHost(m.d, false);
}

function onHost(d, viaDirect) {
  switch (d.k) {
    case 'you':
      me = d; ice = d.ice || []; viewN = -1;
      document.documentElement.style.setProperty('--me', d.color);
      $('who').textContent = d.name;
      // This phone's own character, and what it has learned, for the host to put in the HQ.
      toHost({ k: 'me', look: myLook(d.idx || 0, d.color), learned: myLearned() });
      drawFace();
      openDirect();
      break;
    case 'view':
      if (d.n != null) { if (d.n <= viewN) break; viewN = d.n; }   // an older one that took the slow road
      view = d.v || {}; showView(); break;
    case 'buzz': buzz(d.ms); break;
    case 'rtc': case 'ice': direct?.handle(d); break;
    case 'pn': {
      const sent = pings.get(d.n);
      if (sent) { const ms = (performance.now() - sent) / 2; latency = latency == null ? ms : latency * 0.7 + ms * 0.3; pings.delete(d.n); status(); }
      break;
    }
  }
}

// A straight line to the host, when the network allows one. Until then (and if it
// never opens) everything goes through the room server, which always works.
function openDirect() {
  direct?.close();
  if (typeof RTCPeerConnection === 'undefined') return;
  direct = new Direct({
    iceServers: ice, offerer: true,
    signal: (d) => socket.to('host', d),
    onData: (d) => onHost(d, true),
    onState: () => { latency = null; status(); },
    report: (d) => diag({ rtc: d }),
  });
}

// Reports for the server's local log, to find out why a link is slow.
const ua = /iPhone|iPad/.test(navigator.userAgent) ? 'ios' : /Android/.test(navigator.userAgent) ? 'android' : 'desktop';
function diag(d) { socket?.send({ t: 'log', d: { who: 'pad', name: me.name, ua, ...d } }); }
setInterval(() => { if (joined && !bot) diag({ path: direct?.open ? 'direct' : 'relayed', sure: direct?.sure?.readyState, latencyMs: latency == null ? null : Math.round(latency), sensors, hidden: document.hidden }); }, 4000);

function toHost(d, fast) {
  if (fast && direct?.send(d)) return;
  socket.to('host', d);
}

function status() {
  const s = !socket?.ready || !joined ? 'reconnecting…' : !hostHere ? 'waiting for the screen…'
    : `${direct?.open ? 'direct' : 'relayed'}${latency != null ? ` · ${Math.round(latency)} ms` : ''}`;
  $('link').textContent = s;
  $('link').dataset.good = direct?.open ? '1' : '0';
}

// ---------------------------------------------------------------- sensors

// Everything the phone can sense, as it reads it. Sent only to games that ask (view.raw).
// o: orientation angles. a: the hardest push since the last packet (m/s², gravity taken out).
// g: acceleration with gravity. r: turning speed (deg/s). h: compass heading. mic: loudness 0..1.
// cam: the colour the camera sees. t: fingers on the touch surface.
const rawS = { o: null, a: [0, 0, 0], pk: 0, g: [0, 0, 0], r: [0, 0, 0], h: null, hs: '', mic: null, cam: null, t: new Map() };
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
const r1 = (v) => Math.round(v * 10) / 10;

// The microphone and camera are only switched on by a tap on the phone, and off again when the game stops asking.
const feeds = {};
async function startFeed(kind) {
  if (feeds[kind]) return;
  try {
    if (kind === 'mic') {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      const ac = new (window.AudioContext || window.webkitAudioContext)(), an = ac.createAnalyser(), buf = new Float32Array(1024);
      an.fftSize = 1024; ac.createMediaStreamSource(stream).connect(an);
      const timer = setInterval(() => { an.getFloatTimeDomainData(buf); let sum = 0; for (const v of buf) sum += v * v; rawS.mic = Math.min(1, Math.sqrt(sum / buf.length) * 4); }, 40);
      feeds.mic = () => { clearInterval(timer); stream.getTracks().forEach((t) => t.stop()); ac.close(); rawS.mic = null; };
    } else {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: 160, height: 120 } });
      const video = document.createElement('video'); video.playsInline = true; video.muted = true; video.srcObject = stream; await video.play();
      const cv = document.createElement('canvas'); cv.width = cv.height = 8; const c = cv.getContext('2d', { willReadFrequently: true });
      const timer = setInterval(() => { c.drawImage(video, 0, 0, 8, 8); const d = c.getImageData(2, 2, 4, 4).data; let r = 0, g = 0, b = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; } const n = d.length / 4; rawS.cam = [Math.round(r / n), Math.round(g / n), Math.round(b / n)]; }, 100);
      feeds.cam = () => { clearInterval(timer); stream.getTracks().forEach((t) => t.stop()); rawS.cam = null; };
    }
  } catch { $('asks').dataset.sig = ''; toastAsk(kind === 'mic' ? 'The microphone was refused.' : 'The camera was refused.'); }
  showAsks();
}
function toastAsk(msg) { $('text').textContent = msg; }
function showAsks() {
  const want = view.ask || [];
  for (const k of Object.keys(feeds)) if (!want.includes(k)) { feeds[k](); delete feeds[k]; }
  const need = want.filter((k) => !feeds[k]), sig = need.join();
  if ($('asks').dataset.sig === sig) return;
  $('asks').dataset.sig = sig; $('asks').innerHTML = '';
  for (const k of need) {
    const b = document.createElement('button'); b.type = 'button';
    b.textContent = k === 'mic' ? '🎤 Turn on the microphone' : '📷 Turn on the camera';
    b.onclick = () => startFeed(k);
    $('asks').append(b);
  }
}

function bindSurface() {
  const el = $('surface');
  const at = (e) => { const r = el.getBoundingClientRect(); return [Math.round(((e.clientX - r.left) / r.width) * 1000) / 1000, Math.round(((e.clientY - r.top) / r.height) * 1000) / 1000]; };
  el.addEventListener('pointerdown', (e) => { el.setPointerCapture(e.pointerId); rawS.t.set(e.pointerId, at(e)); send(); });
  el.addEventListener('pointermove', (e) => { if (rawS.t.has(e.pointerId)) rawS.t.set(e.pointerId, at(e)); });
  const end = (e) => { rawS.t.delete(e.pointerId); send(); };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
}

let listening = false;
function listen() {
  if (listening) return;
  listening = true;
  let lastMotion = 0;
  addEventListener('deviceorientation', (e) => {
    if (e.alpha == null || e.beta == null) return;
    aim = pointing(e.alpha, e.beta, e.gamma);
    angles = { beta: e.beta, gamma: e.gamma || 0 };
    if (!sensors) { sensors = true; pointer.centre(aim); document.body.dataset.sensors = '1'; }
    rawS.o = [r1(e.alpha), r1(e.beta), r1(e.gamma || 0)];
    if (e.webkitCompassHeading != null) { rawS.h = r1(e.webkitCompassHeading); rawS.hs = 'compass'; }
    else if (e.absolute) { rawS.h = r1((360 - e.alpha) % 360); rawS.hs = 'compass'; }
    send();   // straight away: waiting for a timer would add up to a frame of delay
  });
  addEventListener('deviceorientationabsolute', (e) => { if (e.alpha != null) { rawS.h = r1((360 - e.alpha) % 360); rawS.hs = 'compass'; } });
  addEventListener('devicemotion', (e) => {
    const now = performance.now(), dt = lastMotion ? (now - lastMotion) / 1000 : 0.016; lastMotion = now;
    energy = shake.feed(e.acceleration, e.accelerationIncludingGravity, dt);
    gesture(e, dt);
    // iPhones report acceleration with the opposite sign to everything else: turn it round so games see one convention.
    const k = IOS ? -1 : 1, ag = e.accelerationIncludingGravity, al = e.acceleration;
    if (ag && ag.x != null) rawS.g = [ag.x * k, ag.y * k, ag.z * k];
    const lin = al && al.x != null ? [al.x * k, al.y * k, al.z * k] : shake.g && ag ? [(ag.x - shake.g.x) * k, (ag.y - shake.g.y) * k, (ag.z - shake.g.z) * k] : null;
    if (lin) { const m = Math.hypot(lin[0], lin[1], lin[2]); if (m >= rawS.pk) { rawS.pk = m; rawS.a = lin; } }
    const rr = e.rotationRate;
    if (rr && rr.alpha != null) rawS.r = [rr.alpha, rr.beta, rr.gamma];
    const r = e.rotationRate;
    if (r && r.alpha != null) spin = Math.hypot(r.alpha, r.beta, r.gamma);
  });
  setInterval(() => { if (performance.now() - lastSend >= 15) send(); }, 16);   // touch pads, bots, quiet sensors
  setInterval(() => {
    if (!joined) return;
    const n = ++pingN; pings.set(n, performance.now());
    if (pings.size > 5) pings.delete(pings.keys().next().value);
    toHost({ k: 'pg', n }, true);
  }, 1000);
  setTimeout(() => { if (!sensors) document.body.dataset.sensors = '0'; }, 1200);
}

let lastSend = performance.now();
const vel = { x: 0, y: 0, x0: null, y0: null };
function send() {
  if (!joined || document.hidden) return;
  const now = performance.now(), dt = (now - lastSend) / 1000;
  if (dt < 0.006) return;   // sensors firing faster than any screen can show
  lastSend = now;
  let x, y, roll = 0, tx, ty, e = energy, sp = spin;
  if (bot) {
    const t = now / 1000;
    x = 0.5 + 0.42 * Math.sin(t * 2.3 + botPhase); y = 0.5 + 0.36 * Math.sin(t * 3.1 + botPhase * 2);
    tx = Math.sin(t * 0.9 + botPhase); ty = Math.cos(t * 0.7 + botPhase);
    e = Math.sin(t * 1.3 + botPhase) > 0 ? 18 : 0; sp = 0;
    if (!window.tiltyardPad.quiet) for (const e of view.elements || []) if (Math.random() < 0.025) counts[e.id] = (counts[e.id] || 0) + 1;
    // Bots play, but leave choosing and starting games to people.
    if (Math.random() < 0.01 && !window.tiltyardPad.quiet) for (const b of view.buttons || []) if (!MENU.has(b.id)) counts[b.id] = (counts[b.id] || 0) + 1;
    // In the HQ they get dressed, wander, sometimes use things, and vote for something.
    if (view.layout === 'hub' && !window.tiltyardPad.quiet) {
      if (view.mode === 'wardrobe' && Math.random() < 0.02) counts.wdone = (counts.wdone || 0) + 1;
      if (view.mode === 'station' && Math.random() < 0.004) counts.leave = (counts.leave || 0) + 1;
      if (view.mode === 'move' && view.use && view.use.icon !== '👕' && Math.random() < 0.003) counts[view.use.id] = (counts[view.use.id] || 0) + 1;
      if (view.mode === 'vote' && view.vote?.can && !view.vote.mine && view.vote.games.length && Math.random() < 0.01) { const g = view.vote.games.filter((k) => !k.off); if (g.length) { const id = `vote:${g[Math.floor(Math.random() * g.length)].id}`; counts[id] = (counts[id] || 0) + 1; } }
    }
  } else if (sensors && aim) {
    ({ x, y } = pointer.map(aim, dt));
    roll = aim.roll;
    ({ x: tx, y: ty } = tilt.map(angles.beta, angles.gamma));
  } else {
    x = touch.x; y = touch.y; tx = touch.jx; ty = touch.jy;
  }
  if (view.stick && !bot) { const k = view.layout === 'hub' ? hubStick : stick; tx = k.x; ty = k.y; }
  // How fast the pointer is moving (screens a second): the host draws it ahead by this.
  if (vel.x0 != null && dt > 0) { vel.x += ((x - vel.x0) / dt - vel.x) * 0.5; vel.y += ((y - vel.y0) / dt - vel.y) * 0.5; }
  vel.x0 = x; vel.y0 = y;
  let extra;
  if (view.raw) {
    if (bot) {
      const t = now / 1000, ph = botPhase, spike = Math.sin(t * 2.1 + ph) > 0.93 ? 24 : 1.2;
      extra = { o: [r1((t * 40 + ph * 50) % 360), r1(40 * Math.sin(t * 0.9 + ph)), r1(35 * Math.sin(t * 1.3))], a: [r1(spike * Math.sin(t * 5)), r1(spike * Math.cos(t * 3)), r1(spike * 0.3)], g: [r1(9.8 * Math.sin(t * 0.8)), r1(-9.8 * Math.cos(t * 0.8)), r1(4 * Math.sin(t * 0.5) + (spike > 2 ? 12 : 0))], r: [r1(200 * Math.sin(t * 2)), r1(90 * Math.sin(t)), 0], h: r1((t * 25) % 360), hs: 'compass', mic: r1(Math.max(0, Math.sin(t * 1.7 + ph))), cam: [Math.round(128 + 127 * Math.sin(t)), Math.round(128 + 127 * Math.sin(t * 1.3 + 2)), Math.round(128 + 127 * Math.sin(t * 0.7 + 4))], t: Math.sin(t * 0.8) > -0.3 ? [[r1(0.5 + 0.3 * Math.sin(t * 2)), r1(0.5 + 0.3 * Math.cos(t * 1.4))]] : [], vib: false };
    } else {
      extra = { o: rawS.o, a: rawS.a.map(r1), g: rawS.g.map(r1), r: rawS.r.map(Math.round), h: rawS.h, hs: rawS.hs, mic: rawS.mic == null ? null : Math.round(rawS.mic * 100) / 100, cam: rawS.cam, t: [...rawS.t.values()], vib: !!navigator.vibrate };
      rawS.pk = 0;
    }
  }
  const r3 = (v) => Math.round(v * 1000) / 1000;
  toHost({ k: 'i', p: [++seq, r3(x), r3(y), r3(roll), r3(tx), r3(ty), Math.round(e * 10) / 10, Math.round(sp), counts, [...held], latency == null ? null : Math.round(latency), r3(vel.x), r3(vel.y), extra] }, true);
}
const botPhase = Math.random() * 6.28;
const MENU = new Set(['prev', 'next', 'start', 'again', 'lobby', 'leave']);
const hubStick = { x: 0, y: 0 };

// "This is the middle": pointing at the screen's centre, or holding the phone level.
function centre() {
  if (!sensors || !aim) { touch.x = 0.5; touch.y = 0.5; return; }
  if (view.hold === 'flat') tilt.centre(angles.beta, angles.gamma);
  else pointer.centre(aim);
  flash();
}

// Fine-tuning: aim at two marks the screen shows, so the pointer fits this seat.
function startTuning() {
  if (!sensors) return;
  calStep = 'tl'; calFirst = null;
  toHost({ k: 'cal', step: 'tl' });
  $('cal').hidden = false;
  $('cal-text').textContent = 'Aim at the mark in the top-left corner of the screen, then tap.';
}
function tuneTap() {
  if (!aim) return;
  if (calStep === 'tl') {
    calFirst = aim; calStep = 'br';
    toHost({ k: 'cal', step: 'br' });
    $('cal-text').textContent = 'Now the mark in the bottom-right corner. Tap.';
  } else {
    const ok = pointer.corners(calFirst, aim);
    calStep = null;
    toHost({ k: 'cal', step: null });
    if (ok) { $('cal').hidden = true; flash(); }
    else { $('cal-text').textContent = 'Those two were too close together. Tap to try again.'; calStep = 'retry'; $('cal').onclick = () => { $('cal').onclick = tuneTap; startTuning(); }; }
  }
}

// ---------------------------------------------------------------- what the phone shows

function showView() {
  document.documentElement.style.setProperty('--bg', view.bg || me.color);
  document.body.dataset.layout = view.layout || '';
  $('surface').hidden = !view.surface; if (!view.surface) rawS.t.clear();
  // The game being picked, as a picture.
  const pc = $('poster');
  if (view.poster && pc.dataset.id !== view.poster) { pc.dataset.id = view.poster; poster(view.poster, pc.getContext('2d'), 640, 360, 1.3); }
  pc.hidden = !view.poster;
  if (view.surface) $('surface').firstElementChild.textContent = view.surface === true ? 'Touch here' : view.surface;
  showAsks();
  // A game can ask for a steadier or a quicker pointer (0 quick and jumpy .. 10 smooth and slow).
  if (view.smooth != null) { const cut = 8 - 0.74 * view.smooth; for (const f of [pointer.fx, pointer.fy]) { f.minCutoff = cut; f.beta = 22 - 2 * view.smooth; } }
  if (view.layout === 'gamepad') { showGamepad(view); $('centre').hidden = true; return; }
  if (view.layout === 'hub') {
    document.body.dataset.hold = view.hold || 'any';
    $('centre').textContent = view.hold === 'flat' ? 'Level' : 'Centre';
    $('centre').hidden = !(view.mode === 'station' && (view.hold === 'point' || view.hold === 'flat'));
    $('touch-note').textContent = view.hold === 'flat' ? 'Drag to tilt' : 'Drag here to aim';
    showHub(view); return;
  }
  document.body.dataset.hub = '';
  $('title').textContent = view.title || '';
  $('text').textContent = view.text || '';
  document.body.dataset.hold = view.hold || 'point';
  $('centre').textContent = view.hold === 'flat' ? 'Level' : 'Centre';
  $('centre').hidden = view.hold === 'shake' || view.hold === 'any';
  $('touch-note').textContent = view.hold === 'flat' ? 'Drag to steer' : view.hold === 'shake' ? '' : 'Drag here to aim';
  const sig = JSON.stringify(view.buttons || []);
  if ($('buttons').dataset.sig === sig) return;
  $('buttons').dataset.sig = sig;
  $('buttons').innerHTML = '';
  held.clear();
  for (const b of view.buttons || []) {
    const el = document.createElement('button');
    el.textContent = b.label; if (b.big) el.className = 'big'; else if (b.small) el.className = 'small'; else if (b.tall) el.className = 'tall';
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault(); counts[b.id] = (counts[b.id] || 0) + 1; held.add(b.id); el.classList.add('down');
      navigator.vibrate?.(10);
    });
    const up = () => { held.delete(b.id); el.classList.remove('down'); };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('pointerleave', up);
    $('buttons').appendChild(el);
  }
}

// ---------------------------------------------------------------- the gamepad

const stick = { x: 0, y: 0 };
const RARE = ['#c9d1d9', '#4da3ff', '#c77dff'], RARE_NAME = ['Common', 'Rare', 'Epic'];
const SLOT_NAME = { weapon: 'Weapon', armor: 'Armour', artifact: 'Artifact' };
const slotName = (k) => view.slots?.[k] || SLOT_NAME[k] || k;
let localQ = [], hostQ = '';     // the spell being built: shown at once here, corrected by the host if it disagrees
let picked = null, lastToast = 0, toastTimer = 0;
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };

// A press goes out at once: waiting for the next tick would add up to a frame of delay.
function press(id) { counts[id] = (counts[id] || 0) + 1; navigator.vibrate?.(10); send(); }

function showGamepad(v) {
  // Health and experience: move the bars that are there, so they glide.
  const bars = $('gp-bars');
  if (bars.children.length !== (v.bars || []).length) { bars.innerHTML = ''; for (const b of v.bars || []) { const row = el('div', 'bar' + (b.thin ? ' thin' : '')); row.append(el('i'), el('span')); bars.append(row); } }
  (v.bars || []).forEach((b, i) => {
    const row = bars.children[i];
    row.firstChild.style.width = `${Math.max(0, Math.min(1, b.v / b.max)) * 100}%`;
    row.firstChild.style.background = b.color;
    row.lastChild.textContent = b.thin ? b.label : `${b.v} / ${b.max}`;
  });
  $('gp-gold').lastChild.textContent = v.gold ?? 0;
  $('gp-note').textContent = v.note || ''; $('gp-note').hidden = !v.note;
  $('gp-stick').classList.toggle('off', !v.stick);
  if (!v.stick) { stick.x = stick.y = 0; }

  // What you wear and what you carry. Only this phone sees it.
  const sig = JSON.stringify([v.equip, v.bag, v.bagSize]);
  if ($('gp-bag').dataset.sig !== sig) {
    $('gp-bag').dataset.sig = sig;
    const slot = (it, label) => {
      const b = el('button', 'slot' + (it ? '' : ' empty'));
      b.type = 'button';
      if (it) { b.style.setProperty('--r', RARE[it.r]); b.append(el('span', 'ic', it.icon)); b.onpointerup = () => { picked = picked === it.id ? null : it.id; showDetail(); }; }
      if (label) b.append(el('small', '', label));
      return b;
    };
    $('gp-equip').innerHTML = ''; $('gp-bag').innerHTML = '';
    for (const k of Object.keys(v.equip || {})) $('gp-equip').append(slot(v.equip[k], slotName(k)));
    for (let i = 0; i < (v.bagSize || 0); i++) $('gp-bag').append(slot(v.bag?.[i]));
    showDetail();
  }

  if (v.toast && v.toast.n !== lastToast) {
    if (lastToast !== 0 || v.toast.n > 0) {
      const t = $('gp-toast'); t.textContent = v.toast.text; t.classList.remove('on'); void t.offsetWidth; t.classList.add('on');
      clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 2400);
    }
    lastToast = v.toast.n;
  }

  // Elements to mix into a spell, and the spell so far.
  const els = v.elements || [], esig = JSON.stringify(els.map((e) => e.id));
  $('gp-spell').hidden = !els.length;
  if ($('gp-els').dataset.sig !== esig) {
    $('gp-els').dataset.sig = esig; $('gp-els').innerHTML = '';
    for (const e of els) {
      const b = el('button', 'elb'); b.type = 'button'; b.style.setProperty('--c', e.color);
      b.append(el('span', 'ic', e.label), el('small', '', e.name));
      b.addEventListener('pointerdown', (ev) => {
        ev.preventDefault();
        localQ.push(e.id); if (localQ.length > (view.queueSize || 3)) localQ.shift();
        showQueue(); press(e.id);
        b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
      });
      $('gp-els').append(b);
    }
  }
  if (els.length) {
    const q = JSON.stringify(v.queue || []);
    if (q !== hostQ) { hostQ = q; localQ = [...(v.queue || [])]; }
    showQueue();
  } else { localQ = []; hostQ = ''; }
  $('gp-hint').textContent = sensors ? v.hint || '' : '';

  // The action buttons. A button with a cool-down runs its own clock, so it answers at once.
  const bs = v.buttons || [], bsig = JSON.stringify(bs.map((b) => [b.id, b.label, b.cool, b.big, b.name]));
  const box = $('gp-btns');
  if (box.dataset.sig !== bsig) {
    box.dataset.sig = bsig; box.innerHTML = ''; held.clear();
    box.dataset.n = bs.length;
    bs.forEach((b, i) => {
      const e = el('button', `pb b${i}` + (b.big ? ' big' : ''));
      e.type = 'button'; e.dataset.id = b.id;
      e.append(el('span', 'ic', b.label), el('em'), el('u'));
      if (b.name) e.append(el('small', '', b.name));
      e.addEventListener('pointerdown', (ev) => {
        ev.preventDefault();
        if (e.classList.contains('off') || e.classList.contains('cooling')) return;
        press(b.id); e.classList.add('down');
        if (b.id === 'cast' || b.id === 'ward') { localQ = []; showQueue(); }
        if (b.hold) { held.add(b.id); send(); }
        if (b.cool) {
          e.style.setProperty('--cool', `${b.cool}s`); e.classList.add('cooling');
          setTimeout(() => e.classList.remove('cooling'), b.cool * 1000);
        }
      });
      const up = () => { held.delete(b.id); e.classList.remove('down'); };
      e.addEventListener('pointerup', up); e.addEventListener('pointercancel', up); e.addEventListener('pointerleave', up);
      box.append(e);
    });
  }
  bs.forEach((b, i) => {
    const e = box.children[i];
    e.classList.toggle('off', !!b.off);
    e.children[1].textContent = b.badge ?? ''; e.children[1].hidden = b.badge == null;
  });
}

function showQueue() {
  const box = $('gp-queue'), size = view.queueSize || 3, els = Object.fromEntries((view.elements || []).map((e) => [e.id, e]));
  if (box.children.length !== size) { box.innerHTML = ''; for (let i = 0; i < size; i++) box.append(el('i')); }
  for (let i = 0; i < size; i++) {
    const e = els[localQ[i]], o = box.children[i];
    o.textContent = e ? e.label : ''; o.style.setProperty('--c', e ? e.color : 'transparent'); o.classList.toggle('on', !!e);
  }
}

// Moving the phone is an action too. A sharp push forward is a flick; bringing the phone
// upright (screen facing you) is a raise. Each is sent as a press, like a button.
let lastFlick = 0, lastRaise = 0, wasFlat = true, gz = 9;
function gesture(e, dt) {
  const want = view.gestures;
  if (!want || !joined) return;
  const now = performance.now(), g = e.accelerationIncludingGravity;
  if (g && g.z != null) {
    gz += (Math.abs(g.z) - gz) * Math.min(1, dt * 10);
    if (gz > 5.6) wasFlat = true;
    else if (gz < 3 && wasFlat && now - lastRaise > 700 && want.includes('raise')) { wasFlat = false; lastRaise = now; lastFlick = now; did('raise', 'ward'); }
  }
  if (want.includes('flick') && shake.raw > 15 && now - lastFlick > 420 && now - lastRaise > 350) { lastFlick = now; did('flick', 'cast'); }
}
function did(id, button) {
  press(id); localQ = []; showQueue();
  const b = [...$('gp-btns').children].find((x) => x.dataset.id === button);
  if (b) { b.classList.remove('fired'); void b.offsetWidth; b.classList.add('fired'); }
}

function showDetail() {
  const d = $('gp-detail'), v = view;
  const worn = Object.values(v.equip || {}).filter(Boolean);
  const it = [...worn, ...(v.bag || [])].find((k) => k.id === picked);
  for (const b of document.querySelectorAll('#gp-inv .slot')) b.classList.remove('picked');
  if (!it) { picked = null; d.hidden = true; return; }
  const isWorn = worn.includes(it), now = v.equip?.[it.kind];
  d.hidden = false; d.innerHTML = '';
  d.style.setProperty('--r', RARE[it.r]);
  const head = el('div', 'head'); head.append(el('span', 'ic', it.icon));
  const names = el('div'); names.append(el('b', '', it.name), el('small', '', `${RARE_NAME[it.r]} ${slotName(it.kind).toLowerCase()}`)); head.append(names);
  const close = el('button', 'x', '✕'); close.type = 'button'; close.onpointerup = () => { picked = null; showDetail(); }; head.append(close);
  d.append(head, el('p', 'stat', it.stat + (it.desc ? ` · ${it.desc}` : '')));
  if (isWorn) d.append(el('p', 'cmp', 'You are using this.'));
  else {
    if (now) d.append(el('p', 'cmp', `Using now: ${now.name} (${now.stat})`));
    const row = el('div', 'acts');
    const eq = el('button', 'go', now ? 'Swap in' : 'Equip'); eq.type = 'button';
    eq.onpointerup = () => { press(`eq:${it.id}`); picked = null; showDetail(); };
    const dr = el('button', '', 'Drop for a friend'); dr.type = 'button';
    dr.onpointerup = () => { press(`drop:${it.id}`); picked = null; showDetail(); };
    row.append(eq, dr); d.append(row);
  }
}

function bindStick() {
  const zone = $('gp-stick'), base = $('stick'), knob = base.firstElementChild;
  let id = null, cx = 0, cy = 0;
  const R = 52;
  const set = (x, y) => {
    let dx = x - cx, dy = y - cy; const m = Math.hypot(dx, dy);
    if (m > R) { dx *= R / m; dy *= R / m; }
    stick.x = dx / R; stick.y = dy / R;
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    send();
  };
  zone.addEventListener('pointerdown', (e) => {
    if (id !== null) return;
    id = e.pointerId; zone.setPointerCapture(id);
    // The stick sits wherever the thumb lands, so there is no need to look down.
    const z = zone.getBoundingClientRect();
    cx = Math.min(z.right - 70, Math.max(z.left + 70, e.clientX)); cy = Math.min(z.bottom - 70, Math.max(z.top + 70, e.clientY));
    base.style.left = `${cx - z.left}px`; base.style.top = `${cy - z.top}px`; base.classList.add('on');
    set(e.clientX, e.clientY);
  });
  zone.addEventListener('pointermove', (e) => { if (e.pointerId === id) set(e.clientX, e.clientY); });
  const end = (e) => { if (e.pointerId !== id) return; id = null; stick.x = stick.y = 0; knob.style.transform = ''; base.classList.remove('on'); base.style.left = base.style.top = ''; };
  zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
}

function bindTouch() {
  const pad = $('touch');
  let start = null, lastPt = null;
  pad.addEventListener('pointerdown', (e) => { pad.setPointerCapture(e.pointerId); start = lastPt = { x: e.clientX, y: e.clientY }; });
  pad.addEventListener('pointermove', (e) => {
    if (!start) return;
    const r = pad.getBoundingClientRect();
    touch.x = clamp(touch.x + ((e.clientX - lastPt.x) / r.width) * 1.3, 0, 1);
    touch.y = clamp(touch.y + ((e.clientY - lastPt.y) / r.height) * 1.3, 0, 1);
    touch.jx = clamp((e.clientX - start.x) / 70, -1, 1);
    touch.jy = clamp((e.clientY - start.y) / 70, -1, 1);
    lastPt = { x: e.clientX, y: e.clientY };
  });
  const end = () => { start = null; touch.jx = 0; touch.jy = 0; };
  pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end);
}

function buzz(ms) { navigator.vibrate?.(ms); flash(); }   // ms may be a pattern: [on, off, on, …]
function flash() {
  const f = $('flash'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on');
}

let lock = null;
async function keepAwake() {
  try { lock = await navigator.wakeLock?.request('screen'); } catch { /* not allowed: the phone may dim */ }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && joined) keepAwake(); });

boot();

// For checks run from a script.
window.tiltyardPad = { get state() { return { joined, sensors, direct: !!direct?.open, latency, view, me }; } };
