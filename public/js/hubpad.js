// The phone in the HQ: a stick to walk, one button for whatever is near, emotes; the wardrobe
// (your character in 3D, every slot, every colour) at your locker; a card that teaches each
// training station; and the games to vote for at the table.
//
// The look is the phone's own: kept in localStorage and a cookie, and sent on every join.

import { SLOTS, defaultLook, randomLook, sanitize, encode, decode, combinations } from './hq/looks.js';
import { LEARN, LEARN_NAME, LEARN_ICON } from './hq/sim.js';
import { poster } from '../games/posters.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };

// ---------------------------------------------------------------- what this phone remembers

const LOOK_KEY = 'tiltyard-look', LEARN_KEY = 'tiltyard-learned';
export function savedLook() {
  try { const j = JSON.parse(localStorage.getItem(LOOK_KEY) || 'null'); if (j) return sanitize(j); } catch { /* storage off */ }
  const m = document.cookie.match(/(?:^|; )tiltyard_look=([^;]+)/);
  return m ? decode(decodeURIComponent(m[1])) : null;
}
function keepLook(look) {
  try { localStorage.setItem(LOOK_KEY, JSON.stringify(look)); } catch { /* storage off */ }
  document.cookie = `tiltyard_look=${encodeURIComponent(encode(look))}; max-age=${60 * 60 * 24 * 400}; path=/; samesite=lax`;
}
export function savedLearned() { try { return JSON.parse(localStorage.getItem(LEARN_KEY) || '[]').filter((k) => LEARN.includes(k)); } catch { return []; } }
function keepLearned(list) { try { localStorage.setItem(LEARN_KEY, JSON.stringify(list)); } catch { /* storage off */ } }

// ---------------------------------------------------------------- set-up

let api = null, look = null, learned = [], mode = '', slot = 'upper', lastNewly = null, toastT = 0;
// api: { press(id), hold(id, on), stick: { x, y }, send(), tell(d), me: () => ({ idx, color }), bot }
export function startHub(a) {
  api = a;
  learned = savedLearned();
  bindStick();
  $('hub-use').addEventListener('pointerdown', (e) => { e.preventDefault(); const id = $('hub-use').dataset.id; if (id) { api.press(id); pop($('hub-use')); } });
  for (const b of document.querySelectorAll('#hub-emotes button')) b.addEventListener('pointerdown', (e) => { e.preventDefault(); api.press(b.dataset.id); pop(b); });
  $('wd-random').onclick = () => setLook(randomLook());
  $('wd-done').onclick = () => { api.press('wdone'); };
  $('st-leave').onclick = () => api.press('leave');
}
const pop = (b) => { b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); navigator.vibrate?.(12); };

// The look this phone will wear: its saved one, or the seat's default the first time.
export function myLook(idx, color) {
  // Test players get a new look each time and keep nothing (they share one browser in the checks).
  if (!look) { if (api?.bot) look = randomLook(); else { look = savedLook() || defaultLook(idx, color); keepLook(look); } }
  return look;
}
export const myLearned = () => learned;

function setLook(next) {
  look = sanitize(next); if (!api.bot) keepLook(look);
  preview.dirty = true;
  drawWardrobe();
  clearTimeout(setLook.t);
  setLook.t = setTimeout(() => { api.tell({ k: 'me', look, learned, changed: true }); api.onLook?.(); }, 120);
}

// ---------------------------------------------------------------- the view

export function showHub(v) {
  // Skills learned on this phone are kept for next time.
  for (const k of v.learned || []) if (!learned.includes(k)) { learned.push(k); keepLearned(learned); }
  if (v.newly && v.newly !== lastNewly) { toast(`${LEARN_ICON[v.newly]} ${LEARN_NAME[v.newly]} learned!`); navigator.vibrate?.([30, 40, 60]); }
  lastNewly = v.newly;
  if (v.mode !== mode) { mode = v.mode; document.body.dataset.hub = mode; if (mode === 'wardrobe') { preview.dirty = true; drawWardrobe(); startPreview(); } else stopPreview(); }
  document.body.dataset.station = mode === 'station' ? v.station.id : '';
  if (mode === 'move') showMove(v);
  else if (mode === 'station') showStation(v);
  else if (mode === 'vote') showVote(v);
  drawBadges();
}

function drawBadges() {
  const box = $('hub-badges'), sig = learned.join();
  if (box.dataset.sig === sig) return; box.dataset.sig = sig; box.innerHTML = '';
  for (const k of LEARN) { const b = el('span', learned.includes(k) ? 'on' : '', LEARN_ICON[k]); b.title = LEARN_NAME[k]; box.append(b); }
  box.append(el('small', '', `${learned.length}/${LEARN.length} skills`));
}

function toast(text) {
  const t = $('hub-toast'); t.textContent = text; t.classList.remove('on'); void t.offsetWidth; t.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600);
}

// ---- walking about
function showMove(v) {
  $('hub-room').textContent = v.room || 'HQ';
  $('hub-hint').textContent = v.hint || 'Walk about with the stick. USE whatever you are next to.';
  const u = $('hub-use');
  u.dataset.id = v.use?.id || '';
  u.classList.toggle('off', !v.use);
  u.firstElementChild.textContent = v.use?.icon || '✋';
  u.lastElementChild.textContent = v.use ? v.use.label : 'Nothing here';
}

// ---- a training station
function showStation(v) {
  const s = v.station, sig = JSON.stringify([s.id, s.n, s.goal, s.won, s.want, s.val, s.lock, s.fill, s.fizz, v.buttons?.map((b) => b.id)]);
  if ($('hub-station').dataset.sig === sig) return; $('hub-station').dataset.sig = sig;
  $('st-icon').textContent = s.icon; $('st-label').textContent = s.label; $('st-verb').textContent = s.verb; $('st-how').textContent = s.how;
  const dots = $('st-dots'); dots.innerHTML = '';
  for (let i = 0; i < s.goal; i++) dots.append(el('i', i < s.n ? 'on' : ''));
  $('st-won').hidden = !s.won;
  $('st-won').textContent = s.teach ? `${LEARN_ICON[s.teach]} ${LEARN_NAME[s.teach]} learned! Keep going, or leave.` : 'Done!';
  const x = $('st-extra'); x.innerHTML = '';
  if (s.want != null) { const big = el('div', 'st-dial' + (s.lock ? ' on' : '')); big.append(el('b', '', String(s.val).padStart(2, '0')), el('span', '', `→ ${String(s.want).padStart(2, '0')}`)); x.append(big); }
  if (s.fill != null) { const b = el('div', 'st-bar'); const i = el('i'); i.style.width = `${Math.min(100, s.fill * 100 / 1.18)}%`; i.style.background = s.fill > 1 ? '#ff5d5d' : s.fill > 0.85 ? '#3ddc97' : '#ffc145'; b.append(i, el('em')); x.append(b, el('small', '', 'Let go in the green')); }
  if (s.fizz != null) { const b = el('div', 'st-bar'); const i = el('i'); i.style.width = `${s.fizz * 100}%`; i.style.background = '#7fd6ff'; b.append(i); x.append(b, el('small', '', 'Fizz')); }
  const box = $('st-btns'); box.innerHTML = '';
  for (const b of v.buttons || []) {
    const e = el('button', b.big ? 'big' : '', b.label); e.type = 'button';
    e.addEventListener('pointerdown', (ev) => { ev.preventDefault(); api.press(b.id); api.hold(b.id, true); e.classList.add('down'); navigator.vibrate?.(10); });
    const up = () => { api.hold(b.id, false); e.classList.remove('down'); };
    e.addEventListener('pointerup', up); e.addEventListener('pointercancel', up); e.addEventListener('pointerleave', up);
    box.append(e);
  }
}

// ---- voting at the table
const thumbs = new Map();
function thumb(id) {
  if (!thumbs.has(id)) { const c = document.createElement('canvas'); c.width = 320; c.height = 180; try { poster(id, c.getContext('2d'), 320, 180, 1.3); } catch { /* none */ } thumbs.set(id, c.toDataURL('image/jpeg', 0.8)); }
  return thumbs.get(id);
}
function showVote(v) {
  const o = v.vote, sig = JSON.stringify(o);
  if ($('hub-vote').dataset.sig === sig) return; $('hub-vote').dataset.sig = sig;
  const head = $('vote-head');
  head.textContent = o.phase === 'chosen' ? `Next up: ${o.games.find((g) => g.id === o.pick)?.name || 'a game'}!` : o.phase === 'spin' ? 'A tie! Spinning…' : !o.can ? (o.mode === 'vip' ? `${o.vipName || 'The VIP'} is picking…` : 'The screen is picking…') : o.mine ? 'Voted! Change your mind any time.' : 'Vote for the next game';
  const list = $('vote-list'); list.innerHTML = '';
  for (const g of o.games) {
    const b = el('button', 'vg' + (o.mine === g.id ? ' mine' : '') + (g.off ? ' off' : '')); b.type = 'button';
    const img = el('img'); img.src = thumb(g.id); img.alt = '';
    const words = el('div'); words.append(el('b', '', g.name), el('small', '', g.off ? `Needs ${g.need} players` : g.tagline));
    b.append(img, words);
    if (o.tally[g.id]) b.append(el('em', '', '●'.repeat(o.tally[g.id])));
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (g.off) return; api.press(`vote:${g.id}`); for (const x of list.children) x.classList.remove('mine'); b.classList.add('mine'); navigator.vibrate?.(15); });
    list.append(b);
  }
}

// ---------------------------------------------------------------- the wardrobe

function drawWardrobe() {
  if (!look) return;
  $('wd-count').textContent = `${Math.round(combinations() / 1e12).toLocaleString('en')} trillion looks`;
  const tabs = $('wd-tabs');
  if (!tabs.children.length) for (const s of SLOTS) { const b = el('button', '', s.icon); b.type = 'button'; b.dataset.id = s.id; b.append(el('small', '', s.name)); b.onclick = () => { slot = s.id; drawWardrobe(); }; tabs.append(b); }
  for (const b of tabs.children) b.classList.toggle('on', b.dataset.id === slot);
  const s = SLOTS.find((k) => k.id === slot);
  const opts = $('wd-options'); opts.innerHTML = '';
  if (!s.colorOnly) for (const o of s.options) { const b = el('button', look[s.id] === o.id ? 'on' : '', o.name); b.type = 'button'; b.onclick = () => setLook({ ...look, [s.id]: o.id }); opts.append(b); }
  const cols = $('wd-colors'); cols.innerHTML = '';
  const key = s.colorOnly ? s.id : s.color;
  if (key && !(s.options && s.options.find((o) => o.id === look[s.id])?.none)) for (const c of s.palette) { const b = el('button', look[key] === c ? 'on' : ''); b.type = 'button'; b.style.background = c; b.onclick = () => setLook({ ...look, [key]: c }); cols.append(b); }
  cols.hidden = !cols.children.length;
}

// Your character, turning slowly; drag to spin it.
const preview = { on: false, dirty: true, av: null, r: null, scene: null, cam: null, spin: 0.4, vel: 0, drag: null, mod: null };
async function startPreview() {
  preview.on = true;
  if (!preview.mod) {
    try { preview.mod = { THREE: await import('three'), A: await import('./hq/avatar.js') }; } catch (e) { console.warn('no 3D preview', e); return; }
  }
  const { THREE, A } = preview.mod;
  const cv = $('wd-canvas');
  if (!preview.r) {
    preview.r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
    preview.r.setPixelRatio(Math.min(2, devicePixelRatio || 1)); preview.r.outputColorSpace = THREE.SRGBColorSpace;
    preview.scene = new THREE.Scene();
    preview.cam = new THREE.PerspectiveCamera(26, 1, 0.1, 50);
    preview.scene.add(new THREE.HemisphereLight('#ffffff', '#8a7fa8', 1.8));
    const d = new THREE.DirectionalLight('#fff4e6', 2.2); d.position.set(2, 4, 4); preview.scene.add(d);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(0.9, 40), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.18 })); floor.rotation.x = -Math.PI / 2; preview.scene.add(floor);
    cv.addEventListener('pointerdown', (e) => { preview.drag = e.clientX; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', (e) => { if (preview.drag == null) return; const dx = e.clientX - preview.drag; preview.drag = e.clientX; preview.spin += dx * 0.012; preview.vel = dx * 0.012 * 30; });
    const up = () => { preview.drag = null; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  }
  let last = performance.now();
  const loop = (now) => {
    if (!preview.on) return;
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * preview.r.getPixelRatio())) { preview.r.setSize(w, h, false); preview.cam.aspect = w / h; preview.cam.updateProjectionMatrix(); }
    preview.cam.position.set(0, 1.1, 3.5 * Math.max(1, 0.75 / preview.cam.aspect)); preview.cam.lookAt(0, 0.74, 0);
    if (!preview.av) { preview.av = A.makeAvatar(look); preview.scene.add(preview.av.root); }
    if (preview.dirty) { if (preview.av.setLook(look)) preview.changed = 0.5; preview.dirty = false; }
    if (preview.drag == null) { preview.vel *= Math.exp(-3 * dt); preview.spin += (0.35 + preview.vel) * dt; }
    preview.av.root.rotation.y = preview.spin;
    preview.changed = Math.max(0, (preview.changed || 0) - dt);
    preview.av.update(dt, { anim: preview.changed > 0 ? 'cheer' : 'idle' });
    preview.r.render(preview.scene, preview.cam);
  };
  requestAnimationFrame(loop);
}
function stopPreview() { preview.on = false; }

// ---------------------------------------------------------------- the stick

function bindStick() {
  const zone = $('hub-stick'), base = $('hub-knob-base'), knob = base.firstElementChild;
  let id = null, cx = 0, cy = 0;
  const R = 58;
  const set = (x, y) => {
    let dx = x - cx, dy = y - cy; const m = Math.hypot(dx, dy);
    if (m > R) { dx *= R / m; dy *= R / m; }
    api.stick.x = dx / R; api.stick.y = dy / R;
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    api.send();
  };
  zone.addEventListener('pointerdown', (e) => {
    if (id !== null) return;
    id = e.pointerId; zone.setPointerCapture(id);
    const z = zone.getBoundingClientRect();
    cx = Math.min(z.right - 70, Math.max(z.left + 70, e.clientX)); cy = Math.min(z.bottom - 70, Math.max(z.top + 70, e.clientY));
    base.style.left = `${cx - z.left}px`; base.style.top = `${cy - z.top}px`; base.classList.add('on');
    set(e.clientX, e.clientY);
  });
  zone.addEventListener('pointermove', (e) => { if (e.pointerId === id) set(e.clientX, e.clientY); });
  const end = (e) => { if (e.pointerId !== id) return; id = null; api.stick.x = api.stick.y = 0; knob.style.transform = ''; base.classList.remove('on'); base.style.left = base.style.top = ''; api.send(); };
  zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
}
