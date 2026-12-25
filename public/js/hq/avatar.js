// A Tiltyard character in three dimensions: a soft bean with stubby legs, noodle arms and a
// drawn-on face (after PEAK, Pummel Party and PlateUp). Every slot in looks.js is built here
// from simple shapes, so anything can be swapped at once, and every move is animated in code.
//
//   const av = makeAvatar(look);  scene.add(av.root);
//   av.setLook(other);            // swaps the clothes in place
//   av.update(dt, { anim: 'walk', speed: 1 });
//
// Units: about one metre. The feet stand at y = 0 and the top of the head is at 1.36.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { sanitize } from './looks.js';

const TAU = Math.PI * 2;
const B = 0.26;                 // where the body starts above the ground
const HEAD = B + 0.75;          // centre of the round top
const R = 0.35;                 // radius of the head
// The body's outline from its bottom (h = 0) to the top of its head (h = 1.1).
export function radiusAt(h) {
  if (h <= 0) return 0.001;
  if (h < 0.18) { const k = (0.18 - h) / 0.18; return 0.38 * Math.sqrt(Math.max(0, 1 - k * k)); }
  if (h < 0.75) return 0.38 - 0.03 * ((h - 0.18) / 0.57);
  const k = Math.min(1, (h - 0.75) / 0.35); return Math.max(0.001, R * Math.sqrt(1 - k * k));
}
const profile = (h0, h1, off = 0, steps = 24, flare = 0) => {
  const pts = [];
  for (let i = 0; i <= steps; i++) { const h = h0 + ((h1 - h0) * i) / steps; pts.push(new THREE.Vector2(radiusAt(h) + off + flare * Math.max(0, 1 - (h - h0) / (h1 - h0)) ** 2, B + h)); }
  return pts;
};
// A point on the body's surface: h up the body, phi round it (0 is straight ahead), pushed out by off.
export function surface(h, phi, off = 0) { const r = radiusAt(h) + off; return new THREE.Vector3(Math.sin(phi) * r, B + h, Math.cos(phi) * r); }

// ---------------------------------------------------------------- materials

let gradient = null;
function toonGradient() {
  if (gradient) return gradient;
  const d = new Uint8Array([90, 160, 225, 255]);
  gradient = new THREE.DataTexture(d, 4, 1, THREE.RedFormat); gradient.minFilter = gradient.magFilter = THREE.NearestFilter; gradient.needsUpdate = true;
  return gradient;
}
const mats = new Map();
export function toon(color, extra = {}) {
  const key = `${color}|${JSON.stringify(extra)}`;
  if (!mats.has(key)) mats.set(key, new THREE.MeshToonMaterial({ color, gradientMap: toonGradient(), ...extra }));
  return mats.get(key);
}
const shade = (hex, k) => { const c = new THREE.Color(hex); c.offsetHSL(0, 0, k); return `#${c.getHexString()}`; };

// ---------------------------------------------------------------- small builders

function mesh(geo, mat, parent, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, typeof mat === 'string' ? toon(mat) : mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = false;
  parent.add(m); return m;
}
const sph = (r, ws = 16, hs = 12) => new THREE.SphereGeometry(r, ws, hs);
const cyl = (rt, rb, h, s = 16, open = false) => new THREE.CylinderGeometry(rt, rb, h, s, 1, open);
const rbox = (w, h, d, r = 0.03) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001));
// A solid of revolution round the body's axis, centred on angle phi0 (0 is straight ahead, +x is to the right).
const lathe = (pts, phi0 = 0, len = TAU, seg = 32) => new THREE.LatheGeometry(pts, seg, phi0 - len / 2, len);
// A dome over the top of the head, down to height h (above the eyes by default).
const dome = (r, toY = HEAD + 0.16) => { const t = Math.acos(Math.max(-1, Math.min(1, (toY - HEAD) / r))); return new THREE.SphereGeometry(r, 28, 12, 0, TAU, 0, t); };

// ---------------------------------------------------------------- the face, drawn

const FACE = { w: 384, h: 256, phi: 1.8, h0: 0.56, h1: 1.0 };
const fx = (phi) => FACE.w / 2 + (phi / FACE.phi) * FACE.w;
const fy = (h) => ((FACE.h1 - h) / (FACE.h1 - FACE.h0)) * FACE.h;

export function drawFace(c, look, { blink = false, mood = 'happy', look: gaze = 0 } = {}) {
  c.clearRect(0, 0, FACE.w, FACE.h);
  const ink = '#1b1524', ex = 72, ey = fy(0.835), cx = FACE.w / 2;
  c.lineCap = 'round'; c.lineJoin = 'round';
  // Features are drawn at one size and enlarged round the middle of the face.
  c.save(); c.translate(cx, fy(0.8)); c.scale(1.32, 1.32); c.translate(-cx, -fy(0.8));
  // Cheeks.
  if (look.mask === 'blush' || mood === 'happy') { c.fillStyle = look.mask === 'blush' ? 'rgba(255,90,120,.55)' : 'rgba(255,120,140,.22)'; for (const s of [-1, 1]) { c.beginPath(); c.ellipse(cx + s * 108, fy(0.745), 26, 14, 0, 0, TAU); c.fill(); } }
  // Eyes.
  for (const s of [-1, 1]) {
    const x = cx + s * ex, y = ey, kind = look.eyes;
    c.fillStyle = ink; c.strokeStyle = ink;
    if (blink || (kind === 'wink' && s === 1)) { c.lineWidth = 8; c.beginPath(); c.arc(x, y + 4, 18, Math.PI * 1.15, Math.PI * 1.85); c.stroke(); continue; }
    if (mood === 'shock') { c.fillStyle = '#fff'; c.beginPath(); c.ellipse(x, y, 25, 30, 0, 0, TAU); c.fill(); c.fillStyle = ink; c.beginPath(); c.arc(x, y, 9, 0, TAU); c.fill(); continue; }
    if (kind === 'happy') { c.lineWidth = 9; c.beginPath(); c.arc(x, y + 10, 20, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); continue; }
    if (kind === 'sleepy') { c.beginPath(); c.ellipse(x, y + 4, 22, 14, 0, 0, Math.PI); c.fill(); c.lineWidth = 6; c.beginPath(); c.moveTo(x - 24, y + 2); c.lineTo(x + 24, y + 2); c.stroke(); continue; }
    if (kind === 'googly') { c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, 30, 0, TAU); c.fill(); c.lineWidth = 4; c.stroke(); c.fillStyle = ink; c.beginPath(); c.arc(x + gaze * 8 + s * 4, y + 8, 13, 0, TAU); c.fill(); continue; }
    if (kind === 'beady') { c.beginPath(); c.arc(x, y, 9, 0, TAU); c.fill(); continue; }
    if (kind === 'dots') { c.beginPath(); c.ellipse(x, y, 11, 17, 0, 0, TAU); c.fill(); continue; }
    if (kind === 'star') { c.fillStyle = ink; c.beginPath(); c.ellipse(x, y, 22, 27, 0, 0, TAU); c.fill(); c.fillStyle = '#ffd75e'; star(c, x, y, 12, 5); continue; }
    if (kind === 'angry') { c.beginPath(); c.ellipse(x, y + 4, 20, 20, 0, 0, TAU); c.fill(); c.fillStyle = 'rgba(0,0,0,0)'; c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.moveTo(x - 30, y - 30); c.lineTo(x + 30, y - 30); c.lineTo(x + 30 * -s, y - 2); c.closePath(); c.fill(); c.globalCompositeOperation = 'source-over'; continue; }
    // round, lashes, wink (other eye): a tall oval with a shine.
    c.beginPath(); c.ellipse(x + gaze * 4, y, 18, 24, 0, 0, TAU); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(x + gaze * 4 - 6, y - 9, 6, 0, TAU); c.fill();
    if (kind === 'lashes') { c.lineWidth = 5; for (let k = 0; k < 3; k++) { const a = -Math.PI / 2 + s * (0.5 + k * 0.38); c.beginPath(); c.moveTo(x + Math.cos(a) * 20, y + Math.sin(a) * 25); c.lineTo(x + Math.cos(a) * 32, y + Math.sin(a) * 36); c.stroke(); } }
  }
  // Brows.
  c.strokeStyle = look.hair !== 'none' ? shade(look.hairC, -0.12) : ink; c.lineWidth = look.brows === 'thick' ? 13 : 8;
  for (const s of [-1, 1]) {
    const x = cx + s * ex, y = ey - 46, b = mood === 'shock' ? 'raised' : look.brows;
    if (b === 'none') break;
    c.beginPath();
    if (b === 'angry') { c.moveTo(x - s * 22, y - 2); c.lineTo(x + s * 22, y + 12); }
    else if (b === 'worried') { c.moveTo(x - s * 22, y + 10); c.lineTo(x + s * 20, y - 2); }
    else if (b === 'raised') { c.arc(x, y + 14, 26, Math.PI * 1.2, Math.PI * 1.8); }
    else { c.arc(x, y + 22, 26, Math.PI * 1.3, Math.PI * 1.7); }
    c.stroke();
  }
  // Mouth.
  const my = fy(0.695), m = mood === 'shock' ? 'o' : mood === 'sad' ? 'sad' : look.mouth;
  c.strokeStyle = ink; c.fillStyle = ink; c.lineWidth = 8;
  c.beginPath();
  if (m === 'smile') { c.arc(cx, my - 14, 22, Math.PI * 0.2, Math.PI * 0.8); c.stroke(); }
  else if (m === 'sad') { c.arc(cx, my + 20, 20, Math.PI * 1.2, Math.PI * 1.8); c.stroke(); }
  else if (m === 'grin') { c.moveTo(cx - 30, my - 8); c.quadraticCurveTo(cx, my + 34, cx + 30, my - 8); c.closePath(); c.fill(); c.fillStyle = '#fff'; c.fillRect(cx - 22, my - 6, 44, 8); }
  else if (m === 'open') { c.ellipse(cx, my, 18, 22, 0, 0, TAU); c.fill(); c.fillStyle = '#ff7a8a'; c.beginPath(); c.ellipse(cx, my + 10, 11, 8, 0, 0, TAU); c.fill(); }
  else if (m === 'flat') { c.moveTo(cx - 18, my); c.lineTo(cx + 18, my); c.stroke(); }
  else if (m === 'cat') { c.arc(cx - 11, my - 4, 11, 0.1, Math.PI - 0.1); c.stroke(); c.beginPath(); c.arc(cx + 11, my - 4, 11, 0.1, Math.PI - 0.1); c.stroke(); }
  else if (m === 'tongue') { c.arc(cx, my - 14, 22, Math.PI * 0.15, Math.PI * 0.85); c.stroke(); c.fillStyle = '#ff6f86'; c.beginPath(); c.ellipse(cx + 6, my + 10, 10, 13, 0.2, 0, TAU); c.fill(); }
  else if (m === 'teeth') { c.arc(cx, my - 14, 22, Math.PI * 0.2, Math.PI * 0.8); c.stroke(); c.fillStyle = '#fff'; c.strokeStyle = ink; c.lineWidth = 3; c.beginPath(); c.rect(cx - 10, my + 5, 20, 15); c.fill(); c.stroke(); c.beginPath(); c.moveTo(cx, my + 5); c.lineTo(cx, my + 20); c.stroke(); }
  else if (m === 'o') { c.ellipse(cx, my, 11, 14, 0, 0, TAU); c.fill(); }
  else if (m === 'smirk') { c.moveTo(cx - 18, my + 2); c.quadraticCurveTo(cx + 6, my + 10, cx + 22, my - 10); c.stroke(); }
  c.restore();
  // Masks drawn on the face.
  if (look.mask === 'bandana' || look.mask === 'surgical') {
    c.fillStyle = look.maskC; c.strokeStyle = shade(look.maskC, -0.15); c.lineWidth = 4;
    c.beginPath();
    if (look.mask === 'bandana') { c.moveTo(0, fy(0.77)); c.lineTo(FACE.w, fy(0.77)); c.lineTo(cx + 40, FACE.h); c.lineTo(cx, FACE.h + 30); c.lineTo(cx - 40, FACE.h); c.closePath(); }
    else { c.roundRect(cx - 110, fy(0.775), 220, fy(0.6) - fy(0.775), 30); }
    c.fill(); c.stroke();
    if (look.mask === 'surgical') { c.beginPath(); for (const k of [0.3, 0.5, 0.7]) { c.moveTo(cx - 100, fy(0.775) + (fy(0.6) - fy(0.775)) * k); c.lineTo(cx + 100, fy(0.775) + (fy(0.6) - fy(0.775)) * k); } c.stroke(); }
    else { c.fillStyle = 'rgba(255,255,255,.75)'; for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(cx - 120 + (i % 5) * 60 + (i > 4 ? 30 : 0), fy(0.73) + (i > 4 ? 36 : 0), 6, 0, TAU); c.fill(); } }
  }
}
function star(c, x, y, r, n) { c.beginPath(); for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * TAU - Math.PI / 2, rr = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.closePath(); c.fill(); }

// ---------------------------------------------------------------- one character

// Headwear that covers the top of the head: hair underneath it only shows at the sides and back.
const COVERS = new Set(['beanie', 'cap', 'backcap', 'hardhat', 'chef', 'cowboy', 'bucket', 'propeller', 'frog', 'viking', 'tophat', 'beret', 'wizard']);

export function makeAvatar(look, opts = {}) {
  const root = new THREE.Group();          // stands on the ground; moved and turned by the world
  const body = new THREE.Group();          // bobs, squashes and leans
  root.add(body);
  const av = {
    root, body, look: null, parts: null, spin: [], t: Math.random() * 10, blinkAt: 2 + Math.random() * 3, blinking: 0,
    mood: 'happy', faceKey: '', anim: 'idle', walk: 0, puff: 0, shadow: opts.shadow !== false,
  };
  // The face: its own drawing, on a patch that follows the body's surface.
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  if (canvas) { canvas.width = FACE.w; canvas.height = FACE.h; }
  av.faceCanvas = canvas;
  av.faceTex = canvas ? new THREE.CanvasTexture(canvas) : null;
  if (av.faceTex) { av.faceTex.colorSpace = THREE.SRGBColorSpace; av.faceTex.anisotropy = 4; }
  av.setLook = (l) => setLook(av, l);
  av.update = (dt, st) => animate(av, dt, st || {});
  av.setLook(look);
  return av;
}

function clearParts(av) {
  if (!av.parts) return;
  for (const g of [av.parts.body, av.parts.legL, av.parts.legR, av.parts.armL, av.parts.armR]) {
    g.parent?.remove(g);
    g.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
  }
  av.spin = [];
}

function setLook(av, raw) {
  const look = sanitize(raw);
  if (av.look && JSON.stringify(av.look) === JSON.stringify(look)) return false;
  clearParts(av);
  av.look = look;
  const g = new THREE.Group(), skin = look.skin;
  // Legs, from the hip down: each its own group so it can swing.
  const legs = [-1, 1].map((s) => { const L = new THREE.Group(); L.position.set(s * 0.14, B, 0); av.body.add(L); return L; });
  const arms = [-1, 1].map((s) => { const A = new THREE.Group(); A.position.set(s * 0.34, B + 0.56, 0); av.body.add(A); return A; });
  av.parts = { body: g, legL: legs[0], legR: legs[1], armL: arms[0], armR: arms[1] };
  av.body.add(g);

  // The bean itself.
  mesh(lathe(profile(0, 1.1, 0, 40)), skin, g);
  // The face patch.
  if (av.faceTex) {
    const fm = new THREE.MeshBasicMaterial({ map: av.faceTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const face = new THREE.Mesh(lathe(profile(FACE.h0, FACE.h1, 0.004, 24), 0, FACE.phi, 24), fm);
    face.renderOrder = 2; g.add(face);
    av.faceKey = ''; paintFace(av);
  }
  for (const [i, L] of legs.entries()) {
    mesh(cyl(0.085, 0.08, 0.26), skin, L, 0, -0.07, 0);
    buildFoot(look, L, i ? 1 : -1);
  }
  for (const [i, A] of arms.entries()) {
    const s = i ? 1 : -1;
    const arm = mesh(cyl(0.07, 0.064, 0.34, 10), skin, A, s * 0.035, -0.16, 0); arm.rotation.z = s * 0.12;
    mesh(sph(0.095), skin, A, s * 0.06, -0.35, 0.01);
  }
  buildLower(look, g, legs);
  buildUpper(look, g, arms);
  buildHair(look, g);
  buildHead(look, g, av);
  buildEyewear(look, g);
  buildMask(look, g);
  return true;
}

function paintFace(av) {
  if (!av.faceCanvas) return;
  const key = `${av.blinking > 0}|${av.mood}|${JSON.stringify(av.look)}`;
  if (key === av.faceKey) return;
  av.faceKey = key;
  drawFace(av.faceCanvas.getContext('2d'), av.look, { blink: av.blinking > 0, mood: av.mood });
  av.faceTex.needsUpdate = true;
}

// ---- feet
function buildFoot(look, L, s) {
  const c = look.feetC, skin = look.skin, f = look.feet;
  const at = (geo, col, x, y, z) => mesh(geo, col, L, x, y, z);
  if (f === 'none') { at(rbox(0.15, 0.08, 0.22, 0.04), skin, 0, -0.2, 0.04); return; }
  if (f === 'flippers') { at(rbox(0.16, 0.08, 0.2, 0.04), c, 0, -0.2, 0.02); const fl = at(rbox(0.22, 0.025, 0.32, 0.012), shade(c, -0.08), 0, -0.235, 0.24); fl.rotation.x = 0.05; return; }
  if (f === 'sandals') { at(rbox(0.15, 0.07, 0.22, 0.035), skin, 0, -0.19, 0.04); at(rbox(0.17, 0.03, 0.25, 0.012), c, 0, -0.235, 0.04); at(rbox(0.16, 0.025, 0.05, 0.01), shade(c, -0.1), 0, -0.17, 0.07); return; }
  const shoe = at(rbox(0.18, 0.1, 0.27, 0.05), c, 0, -0.2, 0.045);
  if (f === 'sneakers' || f === 'hightops' || f === 'skates') at(rbox(0.19, 0.035, 0.28, 0.015), '#f5f0e6', 0, -0.245, 0.045);
  if (f === 'sneakers') at(rbox(0.12, 0.02, 0.08, 0.01), '#f5f0e6', 0, -0.15, 0.1);
  if (f === 'hightops') { at(cyl(0.11, 0.11, 0.12), c, 0, -0.12, 0); at(cyl(0.112, 0.112, 0.025), '#f5f0e6', 0, -0.06, 0); }
  if (f === 'boots') { at(cyl(0.11, 0.105, 0.17), c, 0, -0.1, 0); at(cyl(0.12, 0.12, 0.03), shade(c, -0.15), 0, -0.02, 0); }
  if (f === 'workboots') { shoe.scale.set(1.1, 1.15, 1.05); at(cyl(0.115, 0.11, 0.14), c, 0, -0.11, 0); at(sph(0.08, 12, 8), '#c9a050', 0, -0.2, 0.15).scale.set(1.1, 0.8, 0.8); at(rbox(0.2, 0.04, 0.29, 0.015), '#3a2a1c', 0, -0.25, 0.045); }
  if (f === 'slippers') { shoe.scale.set(1.15, 1.2, 1.05); at(sph(0.05, 10, 8), '#ffffff', 0, -0.13, 0.16); }
  if (f === 'skates') for (const z of [-0.06, 0.15]) for (const x of [-0.05, 0.05]) { const w = at(cyl(0.035, 0.035, 0.03, 10), '#ff5d8f', x, -0.29, z + 0.0); w.rotation.z = Math.PI / 2; }
}

// ---- lower body
function buildLower(look, g, legs) {
  const k = look.lower, c = look.lowerC;
  if (k === 'none') return;
  if (k === 'skirt' || k === 'kilt') {
    mesh(lathe(profile(0.06, 0.34, 0.02, 10, 0.1)), k === 'kilt' ? plaid(c) : toon(c), g);
    return;
  }
  mesh(lathe(profile(0, 0.32, 0.012, 14)), c, g);
  const long = k !== 'shorts', h = long ? 0.24 : 0.12;
  for (const L of legs) {
    mesh(cyl(0.1, long ? 0.095 : 0.1, h), c, L, 0, -h / 2 + 0.06, 0);
    if (k === 'joggers') mesh(cyl(0.098, 0.098, 0.04), shade(c, -0.1), L, 0, -0.17, 0);
    if (k === 'jeans') mesh(cyl(0.101, 0.101, 0.025), shade(c, 0.12), L, 0, -0.16, 0);
  }
  if (k === 'cargo') for (const s of [-1, 1]) { const p = surface(0.17, s * 1.45, 0.03); mesh(rbox(0.05, 0.1, 0.11, 0.02), shade(c, -0.08), g, p.x, p.y, p.z).rotation.y = s * 1.45 - s * Math.PI / 2; }
  if (k === 'jeans' || k === 'trousers') mesh(cyl(radiusAt(0.31) + 0.014, radiusAt(0.29) + 0.014, 0.04, 28), k === 'jeans' ? '#6a4a2a' : shade(c, -0.15), g, 0, B + 0.3, 0);
}
let plaidTex = new Map();
function plaid(c) {
  if (typeof document === 'undefined') return toon(c);
  if (!plaidTex.has(c)) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d');
    x.fillStyle = c; x.fillRect(0, 0, 64, 64); x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(0, 20, 64, 10); x.fillRect(20, 0, 10, 64); x.fillStyle = 'rgba(255,255,255,.3)'; x.fillRect(0, 44, 64, 3); x.fillRect(44, 0, 3, 64);
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(8, 1); t.colorSpace = THREE.SRGBColorSpace;
    plaidTex.set(c, new THREE.MeshToonMaterial({ map: t, gradientMap: toonGradient() }));
  }
  return plaidTex.get(c);
}
function stripes(c) {
  const key = `stripe${c}`;
  if (typeof document === 'undefined') return toon(c);
  if (!plaidTex.has(key)) {
    const cv = document.createElement('canvas'); cv.width = 8; cv.height = 64; const x = cv.getContext('2d');
    x.fillStyle = c; x.fillRect(0, 0, 8, 64); x.fillStyle = '#f5f0e6'; x.fillRect(0, 0, 8, 14); x.fillRect(0, 32, 8, 14);
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 2.5); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter;
    plaidTex.set(key, new THREE.MeshToonMaterial({ map: t, gradientMap: toonGradient() }));
  }
  return plaidTex.get(key);
}

// ---- upper body
function buildUpper(look, g, arms) {
  const k = look.upper, c = look.upperC;
  if (k === 'none') return;
  const sleeve = (col, long) => { for (const [i, A] of arms.entries()) { const s = i ? 1 : -1; const m = mesh(cyl(0.078, 0.072, long ? 0.26 : 0.12, 12), col, A, s * 0.025, long ? -0.12 : -0.05, 0); m.rotation.z = s * 0.12; if (long) mesh(cyl(0.075, 0.075, 0.03, 12), shade(col, -0.1), A, s * 0.045, -0.245, 0); } };
  const torso = (col, h0 = 0.27, h1 = 0.64, off = 0.016, flare = 0) => mesh(lathe(profile(h0, h1, off, 18, flare)), col, g);
  const front = (col, h0, h1, w, off = 0.024) => mesh(lathe(profile(h0, h1, off, 10), 0, w, 12), col, g);
  const collar = (col) => { const m = mesh(new THREE.TorusGeometry(radiusAt(0.63) - 0.03, 0.03, 8, 28), col, g, 0, B + 0.63, 0); m.rotation.x = Math.PI / 2; };
  if (k === 'tee' || k === 'scarf') { torso(c); sleeve(c, false); collar(shade(c, -0.1)); }
  if (k === 'scarf') { const s = look.headC === c ? '#f5f0e6' : look.headC; const m = mesh(new THREE.TorusGeometry(radiusAt(0.64) - 0.01, 0.07, 10, 28), s, g, 0, B + 0.66, 0); m.rotation.x = Math.PI / 2; mesh(rbox(0.12, 0.3, 0.05, 0.02), s, g, 0.14, B + 0.5, radiusAt(0.5) + 0.06).rotation.z = 0.1; }
  if (k === 'tank') { torso(c, 0.27, 0.6); for (const s of [-1, 1]) for (const ph of [s * 0.45, Math.PI - s * 0.45]) { const p = surface(0.63, ph, 0.01); mesh(rbox(0.06, 0.08, 0.02, 0.008), c, g, p.x, p.y, p.z).rotation.y = ph; } }
  if (k === 'hoodie') {
    torso(c, 0.24, 0.65); sleeve(c, true);
    const hood = mesh(new THREE.TorusGeometry(radiusAt(0.66) - 0.05, 0.085, 10, 24), c, g, 0, B + 0.67, -0.03); hood.rotation.x = Math.PI / 2 + 0.25;
    front(shade(c, -0.06), 0.3, 0.42, 0.9);
    for (const s of [-1, 1]) mesh(cyl(0.012, 0.012, 0.14, 6), '#f5f0e6', g, s * 0.06, B + 0.56, radiusAt(0.56) + 0.04);
  }
  if (k === 'jacket' || k === 'suit') {
    torso(c, 0.22, 0.65); sleeve(c, true);
    front(k === 'suit' ? '#f5f0e6' : '#ece6da', 0.3, 0.64, 0.5, 0.022);
    for (const s of [-1, 1]) { const p = surface(0.53, s * 0.3, 0.028); const lap = mesh(rbox(0.07, 0.24, 0.025, 0.01), shade(c, -0.08), g, p.x, p.y, p.z); lap.rotation.order = 'YXZ'; lap.rotation.y = s * 0.3; lap.rotation.z = -s * 0.35; }
    if (k === 'suit') { const tie = look.headC !== c && look.head !== 'none' ? look.headC : '#e0263c'; let p = surface(0.48, 0, 0.032); mesh(rbox(0.06, 0.22, 0.02, 0.01), tie, g, p.x, p.y, p.z); p = surface(0.61, 0, 0.03); mesh(rbox(0.07, 0.05, 0.03, 0.01), tie, g, p.x, p.y, p.z); }
    else { const p = surface(0.45, 0.13, 0.03); mesh(cyl(0.006, 0.006, 0.3, 4), '#c9ced8', g, p.x, p.y, p.z); }
  }
  if (k === 'overalls' || k === 'apron') {
    const under = k === 'overalls' ? '#f5f0e6' : '#c9ced8';
    torso(under); sleeve(under, false);
    if (k === 'overalls') torso(c, 0.02, 0.36, 0.03);
    front(c, k === 'apron' ? 0.06 : 0.3, 0.6, 1.2, 0.03);
    for (const s of [-1, 1]) { const p = surface(0.6, s * 0.42, 0.03); mesh(rbox(0.06, 0.16, 0.02, 0.008), c, g, p.x, p.y, p.z).rotation.y = s * 0.42; const q = surface(0.56, s * 0.42, 0.045); mesh(sph(0.022, 8, 6), '#ffd75e', g, q.x, q.y, q.z); }
    if (k === 'apron') mesh(rbox(0.2, 0.1, 0.02, 0.01), shade(c, -0.12), g, 0, B + 0.25, radiusAt(0.25) + 0.045);
  }
  if (k === 'hivis') { torso('#6b7280'); sleeve('#6b7280', true); torso(c, 0.28, 0.62, 0.03); for (const h of [0.36, 0.48]) mesh(lathe(profile(h, h + 0.04, 0.036, 2)), '#e8edf3', g); }
  if (k === 'sweater') { mesh(lathe(profile(0.25, 0.65, 0.018, 18)), stripes(c), g); sleeve(c, true); collar(shade(c, -0.12)); }
  if (k === 'labcoat') { torso(c, 0.02, 0.65, 0.025, 0.07); sleeve(c, true); for (const s of [-1, 1]) { const p = surface(0.55, s * 0.3, 0.035); const lap = mesh(rbox(0.08, 0.2, 0.025, 0.01), shade(c, -0.06), g, p.x, p.y, p.z); lap.rotation.order = 'YXZ'; lap.rotation.y = s * 0.3; lap.rotation.z = -s * 0.3; } const q = surface(0.42, -0.5, 0.035); mesh(rbox(0.1, 0.08, 0.02, 0.01), shade(c, -0.08), g, q.x, q.y, q.z).rotation.y = -0.5; }
  if (k === 'puffer') { torso(c, 0.22, 0.66, 0.05); sleeve(c, true); for (const h of [0.3, 0.42, 0.54]) { const m = mesh(new THREE.TorusGeometry(radiusAt(h) + 0.045, 0.028, 8, 28), shade(c, -0.07), g, 0, B + h, 0); m.rotation.x = Math.PI / 2; } }
}

// ---- hair
function buildHair(look, g) {
  const k = look.hair, c = look.hairC, covered = COVERS.has(look.head);
  if (k === 'none') return;
  const top = (r = 0.37, to = HEAD + 0.2) => { if (!covered) mesh(dome(r, to), c, g, 0, HEAD, 0); };
  // A shell round the back and sides that follows the body down to h0, open at the face.
  const back = (h0) => mesh(lathe(profile(h0, 1.02, 0.028, 16), Math.PI, TAU - 2.2, 28), c, g);
  if (k === 'tuft' && !covered) for (const [x, z, r] of [[-0.06, 0.22, -0.4], [0.04, 0.24, 0.1], [0.12, 0.18, 0.5]]) { const m = mesh(new THREE.ConeGeometry(0.06, 0.18, 8), c, g, x, HEAD + 0.36, z * 0.4); m.rotation.z = -r * 0.6; m.rotation.x = 0.3; }
  if (k === 'bob') { top(); back(0.7); }
  if (k === 'long') { top(); back(0.42); }
  if (k === 'swoop') { top(0.368); if (!covered) { const sw = mesh(sph(0.2, 16, 10), c, g, 0.08, HEAD + 0.3, 0.16); sw.scale.set(1.4, 0.55, 0.9); sw.rotation.z = -0.3; } }
  if (k === 'spiky' && !covered) for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU, m = mesh(new THREE.ConeGeometry(0.07, 0.22, 6), c, g, Math.sin(a) * 0.2, HEAD + 0.3, Math.cos(a) * 0.2); m.rotation.set(Math.cos(a) * 0.6, 0, -Math.sin(a) * 0.6); }
  if (k === 'spiky' && !covered) top(0.362, HEAD + 0.24);
  if (k === 'bun') { top(0.365, HEAD + 0.18); if (!covered) mesh(sph(0.14), c, g, 0, HEAD + 0.42, -0.08); }
  if (k === 'curly' && !covered) { top(0.36, HEAD + 0.22); for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU * 2.4, rr = 0.1 + (i / 16) * 0.22, y = HEAD + 0.35 - (i / 16) * 0.12; mesh(sph(0.1, 10, 8), c, g, Math.sin(a) * rr, y, Math.cos(a) * rr * 0.9 - 0.03); } }
  if (k === 'mohawk' && !covered) for (let i = 0; i < 6; i++) { const a = -0.9 + i * 0.36; mesh(rbox(0.06, 0.18, 0.1, 0.02), c, g, 0, HEAD + Math.cos(a) * 0.38, Math.sin(a) * 0.38).rotation.x = a; }
  if (k === 'pigtails') { top(0.368, HEAD + 0.18); for (const s of [-1, 1]) { mesh(sph(0.13, 12, 10), c, g, s * 0.4, HEAD + 0.02, -0.06); mesh(cyl(0.05, 0.05, 0.05, 8), '#ff5d8f', g, s * 0.33, HEAD + 0.05, -0.05).rotation.z = Math.PI / 2; } }
}

// ---- headwear
function buildHead(look, g, av) {
  const k = look.head, c = look.headC, Y = HEAD + 0.16;
  const at = (geo, col, x, y, z) => mesh(geo, col, g, x, y, z);
  if (k === 'none') return;
  const cap = (r = 0.375) => at(dome(r), c, 0, HEAD, 0);
  const brimFront = (len, rot = 0) => { const b = at(cyl(len, len, 0.025, 20, false), shade(c, -0.05), 0, Y + 0.005, 0); b.geometry = new THREE.CylinderGeometry(len, len, 0.025, 20, 1, false, -Math.PI / 2, Math.PI); b.scale.set(0.9, 1, 1); b.position.z = 0.22; b.rotation.y = rot; if (rot) { b.position.z = -0.22; } b.rotation.x = rot ? -0.15 : 0.15; };
  if (k === 'beanie' || k === 'propeller') { cap(0.38); const band = at(cyl(radiusAt(0.92) + 0.04, radiusAt(0.9) + 0.045, 0.08, 28), shade(c, -0.1), 0, Y + 0.02, 0); band.scale.set(1, 1, 1); if (k === 'beanie') at(sph(0.075), '#f5f0e6', 0, HEAD + 0.4, 0); }
  if (k === 'propeller') { at(cyl(0.015, 0.015, 0.08, 6), '#6b7280', 0, HEAD + 0.42, 0); const p = new THREE.Group(); p.position.set(0, HEAD + 0.46, 0); g.add(p); for (const [s, col] of [[1, '#ff5d5d'], [-1, '#4da3ff']]) mesh(rbox(0.32, 0.015, 0.07, 0.01), col, p, s * 0.16, 0, 0); av.spin.push(p); }
  if (k === 'cap') { cap(); brimFront(0.24); at(sph(0.025), shade(c, -0.15), 0, HEAD + 0.37, 0); }
  if (k === 'backcap') { cap(); brimFront(0.22, Math.PI); }
  if (k === 'hardhat') { at(dome(0.39), c, 0, HEAD, 0); at(cyl(0.46, 0.46, 0.03, 28), c, 0, Y - 0.01, 0.03); const ridge = at(new THREE.TorusGeometry(0.39, 0.03, 6, 20, Math.PI), shade(c, 0.08), 0, HEAD, 0); ridge.rotation.y = Math.PI / 2; }
  if (k === 'chef') { at(cyl(0.3, 0.32, 0.18, 24), c, 0, Y + 0.08, 0); for (const [x, z] of [[0, 0], [0.13, 0.06], [-0.13, 0.05], [0.04, -0.13], [-0.08, -0.1]]) at(sph(0.17, 14, 10), c, x, Y + 0.25, z); }
  if (k === 'crown') { at(cyl(0.27, 0.25, 0.12, 10, true), c, 0, Y + 0.08, 0).material = toon(c, { side: THREE.DoubleSide, emissive: c, emissiveIntensity: 0.15 }); for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; at(new THREE.ConeGeometry(0.05, 0.12, 5), c, Math.sin(a) * 0.26, Y + 0.19, Math.cos(a) * 0.26); at(sph(0.025, 8, 6), ['#ff5d5d', '#4da3ff', '#3ddc97'][i % 3], Math.sin(a) * 0.272, Y + 0.08, Math.cos(a) * 0.272); } }
  if (k === 'wizard') { at(cyl(0.52, 0.52, 0.025, 28), c, 0, Y, 0); const cone = at(new THREE.ConeGeometry(0.3, 0.62, 20), c, 0, Y + 0.31, -0.02); cone.rotation.x = -0.15; at(sph(0.04, 8, 6), '#ffd75e', 0.12, Y + 0.25, 0.22); at(sph(0.03, 8, 6), '#ffd75e', -0.1, Y + 0.4, 0.15); }
  if (k === 'cowboy') { const b = at(cyl(0.58, 0.58, 0.03, 28), c, 0, Y, 0); b.scale.z = 0.82; at(cyl(0.27, 0.31, 0.26, 20), c, 0, Y + 0.13, 0); at(cyl(0.312, 0.312, 0.05, 20), shade(c, -0.2), 0, Y + 0.04, 0); for (const s of [-1, 1]) { const curl = at(new THREE.TorusGeometry(0.06, 0.016, 6, 10, Math.PI), c, s * 0.55, Y + 0.05, 0); curl.rotation.y = Math.PI / 2; } }
  if (k === 'bucket') { at(cyl(0.32, 0.38, 0.2, 24), c, 0, Y + 0.08, 0); at(cyl(0.38, 0.5, 0.06, 24, true), shade(c, -0.06), 0, Y - 0.03, 0).material = toon(shade(c, -0.06), { side: THREE.DoubleSide }); at(cyl(0.32, 0.32, 0.02, 24), c, 0, Y + 0.18, 0); }
  if (k === 'headphones') { const band = at(new THREE.TorusGeometry(0.39, 0.03, 8, 24, Math.PI), '#2e3440', 0, HEAD + 0.03, 0); band.rotation.z = 0; for (const s of [-1, 1]) { const cup = at(cyl(0.11, 0.11, 0.09, 18), c, s * 0.37, HEAD + 0.02, 0); cup.rotation.z = Math.PI / 2; at(cyl(0.07, 0.07, 0.1, 14), '#1b1d24', s * 0.38, HEAD + 0.02, 0).rotation.z = Math.PI / 2; } }
  if (k === 'party') { const p = at(new THREE.ConeGeometry(0.16, 0.4, 16), c, 0.05, Y + 0.32, 0.02); p.rotation.z = -0.18; at(sph(0.06), '#ffd75e', 0.09, Y + 0.53, 0.02); }
  if (k === 'frog') { cap(0.385); for (const s of [-1, 1]) { at(sph(0.1), c, s * 0.15, HEAD + 0.34, 0.1); at(sph(0.07), '#ffffff', s * 0.15, HEAD + 0.36, 0.16); at(sph(0.035), '#1b1524', s * 0.15, HEAD + 0.36, 0.22); } }
  if (k === 'viking') { at(dome(0.385), c, 0, HEAD, 0); at(cyl(radiusAt(0.9) + 0.05, radiusAt(0.9) + 0.05, 0.06, 28), shade(c, -0.15), 0, Y, 0); for (const s of [-1, 1]) { const h = at(new THREE.ConeGeometry(0.07, 0.3, 10), '#f5ecd0', s * 0.38, HEAD + 0.28, 0); h.rotation.z = -s * 0.9; } }
  if (k === 'tophat') { at(cyl(0.42, 0.42, 0.03, 28), c, 0, Y + 0.02, 0); at(cyl(0.25, 0.25, 0.42, 24), c, 0, Y + 0.23, 0); at(cyl(0.255, 0.255, 0.07, 24), '#e0263c', 0, Y + 0.08, 0); }
  if (k === 'bunny') { for (const s of [-1, 1]) { const e = at(sph(0.08, 12, 10), c, s * 0.13, HEAD + 0.55, -0.02); e.scale.set(0.8, 3, 0.5); e.rotation.z = -s * 0.18; const inn = at(sph(0.05, 10, 8), '#ffb8c8', s * 0.13, HEAD + 0.55, 0.02); inn.scale.set(0.7, 2.6, 0.3); inn.rotation.z = -s * 0.18; } }
  if (k === 'catears') { for (const s of [-1, 1]) { const e = at(new THREE.ConeGeometry(0.11, 0.2, 4), c, s * 0.2, HEAD + 0.34, 0); e.rotation.z = -s * 0.45; e.rotation.y = Math.PI / 4; } }
  if (k === 'beret') { const b = at(sph(0.38, 20, 12), c, 0.05, HEAD + 0.25, -0.02); b.scale.set(1.05, 0.32, 1.05); b.rotation.z = -0.2; at(cyl(0.015, 0.02, 0.06, 6), c, 0.03, HEAD + 0.37, 0); }
  if (k === 'halo') { const h = at(new THREE.TorusGeometry(0.24, 0.035, 10, 32), c, 0, HEAD + 0.55, 0); h.rotation.x = Math.PI / 2 - 0.2; h.material = toon(c, { emissive: c, emissiveIntensity: 0.9 }); h.castShadow = false; av.spin.push({ halo: h }); }
  if (k === 'flower') { const f = new THREE.Group(); f.position.copy(surface(0.98, 0.7, 0.03)); f.rotation.y = 0.7; g.add(f); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; mesh(sph(0.055, 10, 8), c, f, Math.cos(a) * 0.07, Math.sin(a) * 0.07, 0).scale.z = 0.4; } mesh(sph(0.045, 10, 8), '#ffd75e', f, 0, 0, 0.02); }
  if (k === 'sprout') { at(cyl(0.012, 0.015, 0.2, 6), '#3a9a4a', 0, HEAD + 0.44, 0); for (const s of [-1, 1]) { const l = at(sph(0.08, 10, 8), c === '#ffffff' ? '#3ddc97' : c, s * 0.08, HEAD + 0.55, 0); l.scale.set(1.2, 0.35, 0.6); l.rotation.z = s * 0.4; } }
}

// ---- eyewear, at the eyes on the surface
function buildEyewear(look, g) {
  const k = look.eyewear, c = look.eyewearC, h = 0.835, ph = 0.36;
  if (k === 'none') return;
  const eye = (s, off = 0.03) => surface(h, s * ph, off);
  const face = (m, s) => { m.rotation.y = s * ph; return m; };
  const bridge = (col) => { const p = surface(h + 0.02, 0, 0.05); const m = mesh(cyl(0.012, 0.012, 0.12, 6), col, g, p.x, p.y, p.z); m.rotation.z = Math.PI / 2; };
  const strap = (col) => { const m = mesh(new THREE.TorusGeometry(radiusAt(h) + 0.012, 0.018, 6, 32), col, g, 0, B + h, 0); m.rotation.x = Math.PI / 2; };
  if (k === 'round' || k === 'square' || k === 'monocle') {
    for (const s of k === 'monocle' ? [1] : [-1, 1]) { const p = eye(s, 0.035); const ring = mesh(new THREE.TorusGeometry(0.085, 0.014, 8, k === 'square' ? 4 : 24), c, g, p.x, p.y, p.z); face(ring, s); if (k === 'square') ring.rotation.z = Math.PI / 4; const lens = mesh(new THREE.CircleGeometry(0.08, k === 'square' ? 4 : 20), new THREE.MeshBasicMaterial({ color: '#cfefff', transparent: true, opacity: 0.25 }), g, p.x, p.y, p.z); face(lens, s); if (k === 'square') lens.rotation.z = Math.PI / 4; }
    if (k === 'monocle') { const p = eye(1, 0.04); mesh(cyl(0.004, 0.004, 0.3, 4), '#ffd75e', g, p.x + 0.06, p.y - 0.16, p.z - 0.02).rotation.z = 0.3; } else bridge(c);
  }
  if (k === 'sun' || k === 'heart' || k === 'star' || k === '3d') {
    for (const s of [-1, 1]) {
      const p = eye(s, 0.035), lensCol = k === '3d' ? (s < 0 ? '#ff3d5a' : '#3d9bff') : '#1b1524';
      let geo;
      if (k === 'heart') geo = new THREE.ExtrudeGeometry(heartShape(0.1), { depth: 0.02, bevelEnabled: false });
      else if (k === 'star') geo = new THREE.ExtrudeGeometry(starShape(0.11), { depth: 0.02, bevelEnabled: false });
      else geo = k === '3d' ? rbox(0.16, 0.11, 0.02, 0.01) : cyl(0.095, 0.095, 0.02, 20);
      const lens = mesh(geo, k === 'sun' ? lensCol : c, g, p.x, p.y, p.z);
        lens.rotation.y = s * ph;
      if (k === 'sun') { lens.rotation.order = 'YXZ'; lens.rotation.set(Math.PI / 2, s * ph, 0); const rim = mesh(new THREE.TorusGeometry(0.095, 0.014, 8, 24), c, g, p.x, p.y, p.z); face(rim, s); }
      if (k === '3d') { const tint = mesh(rbox(0.12, 0.08, 0.025, 0.008), lensCol, g, p.x, p.y, p.z); face(tint, s); }
      if (k === 'heart' || k === 'star') { lens.geometry.center(); const tint = mesh(new THREE.CircleGeometry(0.06, 16), new THREE.MeshBasicMaterial({ color: '#ff9ac0', transparent: true, opacity: 0.6 }), g, p.x, p.y, p.z + 0.012); face(tint, s); }
    }
    bridge(c);
  }
  if (k === 'shades') { const m = mesh(lathe(profile(h - 0.06, h + 0.065, 0.035, 4), 0, 1.25, 16), '#1b1524', g); m.material = toon('#1b1524', { side: THREE.DoubleSide }); const rim = mesh(lathe(profile(h + 0.055, h + 0.08, 0.037, 2), 0, 1.3, 16), c, g); rim.material = toon(c, { side: THREE.DoubleSide }); }
  if (k === 'goggles') { strap(shade(c, -0.2)); for (const s of [-1, 1]) { const p = eye(s, 0.04); const cup = mesh(cyl(0.1, 0.1, 0.08, 20), c, g, p.x, p.y, p.z); cup.rotation.order = 'YXZ'; cup.rotation.set(Math.PI / 2, s * ph, 0); const l = mesh(new THREE.CircleGeometry(0.075, 20), new THREE.MeshBasicMaterial({ color: '#9fe8ff', transparent: true, opacity: 0.7 }), g, p.x * 1.12, p.y, p.z * 1.12); face(l, s); } }
  if (k === 'patch') { strap('#1b1524'); const p = eye(-1, 0.03); face(mesh(new THREE.CircleGeometry(0.1, 20), toon('#1b1524', { side: THREE.DoubleSide }), g, p.x, p.y, p.z), -1); }
}
function heartShape(r) { const s = new THREE.Shape(); s.moveTo(0, -r); s.bezierCurveTo(r * 1.4, -r * 0.1, r * 0.7, r * 1.1, 0, r * 0.45); s.bezierCurveTo(-r * 0.7, r * 1.1, -r * 1.4, -r * 0.1, 0, -r); return s; }
function starShape(r) { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU + Math.PI / 2, rr = i % 2 ? r * 0.45 : r; i ? s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); } return s; }

// ---- masks that stand off the face (the flat ones are drawn on it)
function buildMask(look, g) {
  const k = look.mask, c = look.maskC;
  const at = (geo, col, p) => mesh(geo, col, g, p.x, p.y, p.z);
  if (k === 'gas') { mesh(lathe(profile(0.6, 0.77, 0.03, 6), 0, 1.6, 16), '#2e3440', g); for (const s of [-1, 1]) { const p = surface(0.66, s * 0.55, 0.08); const f = at(cyl(0.07, 0.08, 0.1, 14), c, p); f.rotation.order = 'YXZ'; f.rotation.set(Math.PI / 2, s * 0.55, 0); } at(cyl(0.05, 0.06, 0.08, 12), '#6b7280', surface(0.67, 0, 0.07)).rotation.x = Math.PI / 2; }
  if (k === 'moustache') for (const s of [-1, 1]) { const m = at(sph(0.07, 12, 8), c, surface(0.745, s * 0.12, 0.02)); m.scale.set(1.3, 0.5, 0.6); m.rotation.z = s * 0.3; m.rotation.y = s * 0.12; }
  if (k === 'beard') { for (let i = 0; i < 9; i++) { const a = -1.1 + (i / 8) * 2.2, h = 0.62 - Math.cos(a) * 0.04; at(sph(0.09, 10, 8), c, surface(h, a, 0.01)); } at(sph(0.1, 10, 8), c, surface(0.57, 0, 0.02)); }
  if (k === 'clown') at(sph(0.07, 14, 10), '#ff2d3d', surface(0.77, 0, 0.04));
  if (k === 'ninja') { mesh(lathe(profile(0.57, 0.78, 0.02, 8)), c, g); const tie = at(rbox(0.05, 0.22, 0.05, 0.02), c, surface(0.7, Math.PI, 0.05)); tie.rotation.x = 0.5; }
  if (k === 'snorkel') { const p = surface(0.86, 0.75, 0.05); const t = at(cyl(0.025, 0.025, 0.5, 8), '#ffc145', p); t.position.y += 0.1; const m = at(sph(0.05, 10, 8), '#ffc145', surface(0.7, 0.3, 0.03)); m.scale.set(1.4, 0.8, 0.8); }
}

// ---------------------------------------------------------------- moving

const ease = (a, b, k) => a + (b - a) * k;
// anim: idle | walk | run | sit | wave | dance | cheer | change | pet | sip | sleep | soak
//       | hammer | shake | crank | tilt | tap | pull | drum | carry | aim | twist | think
// opts: speed (for walking), beat (0..1 within a beat, for work), tx (lean for tilt), mood.
function animate(av, dt, o) {
  av.t += dt; const t = av.t, a = o.anim || 'idle';
  const P = av.parts; if (!P) return;
  // Blinking, and the face's mood.
  av.blinkAt -= dt;
  if (av.blinkAt <= 0) { av.blinking = 0.12; av.blinkAt = 2.2 + Math.random() * 3.5; }
  if (av.blinking > 0) av.blinking -= dt;
  av.mood = o.mood || (a === 'sleep' || a === 'soak' ? 'calm' : 'happy');
  if (a === 'sleep') av.blinking = 1;
  paintFace(av);
  for (const s of av.spin) { if (s.halo) s.halo.position.y = HEAD + 0.55 + Math.sin(t * 2) * 0.03; else s.rotation.y += dt * (a === 'walk' || a === 'run' ? 18 : 6); }

  // Targets for this frame; everything eases toward them so changes of move are soft.
  let by = 0, sq = 0, lean = 0, roll = 0, spin = 0, lL = 0, lR = 0, aL = 0.08, aR = 0.08, aLx = 0, aRx = 0, legOut = 0;
  const w = Math.min(1.6, o.speed ?? 1);
  if (a === 'walk' || a === 'run') {
    av.walk += dt * (a === 'run' ? 13 : 9.5) * Math.max(0.6, w);
    const s = Math.sin(av.walk);
    lL = s * 0.75 * w; lR = -s * 0.75 * w; aLx = -s * 0.7 * w; aRx = s * 0.7 * w;
    by = Math.abs(Math.cos(av.walk)) * 0.07 * w; lean = 0.12 * w; roll = s * 0.06;
    sq = -Math.abs(Math.cos(av.walk)) * 0.04;
  } else if (a === 'sit' || a === 'soak') {
    lL = lR = -1.45; by = a === 'soak' ? -0.32 : -0.2; aLx = aRx = -0.5; aL = aR = 0.3; sq = Math.sin(t * 1.6) * 0.015;
    if (a === 'soak') { by += Math.sin(t * 1.2) * 0.02; aL = aR = 0.9; }
  } else if (a === 'sleep') { lL = lR = -1.45; by = -0.2; lean = -0.25; roll = 0.2; sq = Math.sin(t * 1.2) * 0.03; aL = aR = 0.2; }
  else if (a === 'wave') { aR = 2.6 + Math.sin(t * 12) * 0.35; aL = 0.1; sq = Math.sin(t * 6) * 0.02; }
  else if (a === 'dance') { const b = t * 7.5; by = Math.abs(Math.sin(b)) * 0.12; roll = Math.sin(b / 2) * 0.18; aL = 1.2 + Math.sin(b) * 1.2; aR = 1.2 - Math.sin(b) * 1.2; spin = Math.sin(b / 4) * 0.6; lL = Math.sin(b) * 0.3; lR = -lL; sq = -Math.abs(Math.sin(b)) * 0.06; }
  else if (a === 'cheer') { const b = (t * 2.6) % 1; by = Math.sin(b * Math.PI) * 0.35; aL = aR = 2.7 + Math.sin(t * 14) * 0.15; sq = b < 0.15 ? -0.12 : 0.04; legOut = 0.2; }
  else if (a === 'change') { spin = t * 16; by = 0.12 + Math.sin(t * 9) * 0.06; aL = aR = 1.4; sq = Math.sin(t * 18) * 0.08; }
  else if (a === 'pet') { by = -0.12; lean = 0.35; aRx = -1.1 + Math.sin(t * 9) * 0.25; aR = 0.2; lL = 0.3; lR = -0.5; }
  else if (a === 'sip') { const k = (t % 3) < 1.1 ? 1 : 0; aRx = -1.2 * k - 0.4; aR = 0.55 * k + 0.2; lean = -0.06 * k; }
  else if (a === 'think') { aRx = -0.9; aR = 0.65; roll = Math.sin(t * 1.3) * 0.08; }
  else if (a === 'hammer' || a === 'drum') { const b = o.beat ?? (t * 2) % 1, hit = Math.max(0, 1 - b * 5); aRx = -2.4 + hit * 2.2; if (a === 'drum') aLx = -2.4 + Math.max(0, 1 - ((b + 0.5) % 1) * 5) * 2.2; lean = 0.1 + hit * 0.1; sq = hit * 0.08; }
  else if (a === 'shake') { const j = Math.sin(t * 38); aLx = aRx = -1.3; aL = aR = 0.5 + j * 0.2; roll = j * 0.07; by = Math.abs(j) * 0.03; }
  else if (a === 'crank') { const b = t * 9; aRx = -1.2 + Math.sin(b) * 0.6; aR = 0.5 + Math.cos(b) * 0.4; roll = Math.sin(b) * 0.05; }
  else if (a === 'tilt') { const k = Math.max(-1, Math.min(1, o.tx || 0)); roll = -k * 0.32; aLx = aRx = -1.2; lean = 0.08; }
  else if (a === 'tap') { const b = o.beat ?? (t * 2) % 1, hit = Math.max(0, 1 - b * 6); aLx = aRx = -1.25 - hit * 0.3; lean = 0.2; by = -hit * 0.03; }
  else if (a === 'pull') { const b = o.beat ?? (t * 1.5) % 1; aR = 2.6 - Math.min(1, b * 3) * 2.2; aL = 0.2; lean = 0.08; }
  else if (a === 'carry') { aLx = aRx = -1.3; aL = aR = 0.25; lean = -0.06; }
  else if (a === 'aim') { aRx = -1.5; aR = 0.1; lean = 0.05; }
  else if (a === 'twist') { aLx = aRx = -1.2; roll = Math.sin(t * 4) * 0.12; }
  else {
    // Standing about: breathe, and now and then look round.
    sq = Math.sin(t * 2.1) * 0.02; aL = 0.1 + Math.sin(t * 2.1) * 0.04; aR = 0.1 + Math.sin(t * 2.1 + 1) * 0.04;
    const glance = Math.sin(t * 0.43 + av.blinkAt) > 0.6 ? Math.sin(t * 0.9) * 0.45 : 0;
    spin = glance; roll = Math.sin(t * 0.8) * 0.025;
  }

  const k = Math.min(1, dt * 14);
  const B0 = av.body;
  B0.position.y = ease(B0.position.y, by, k);
  B0.scale.y = ease(B0.scale.y, 1 + sq, k); B0.scale.x = B0.scale.z = ease(B0.scale.x, 1 - sq * 0.6, k);
  B0.rotation.x = ease(B0.rotation.x, lean, k); B0.rotation.z = ease(B0.rotation.z, roll, k);
  if (a === 'change') B0.rotation.y = spin; else B0.rotation.y = ease(B0.rotation.y, spin, k);
  P.legL.rotation.x = ease(P.legL.rotation.x, lL, k); P.legR.rotation.x = ease(P.legR.rotation.x, lR, k);
  P.legL.rotation.z = ease(P.legL.rotation.z, -legOut, k); P.legR.rotation.z = ease(P.legR.rotation.z, legOut, k);
  P.armL.rotation.z = ease(P.armL.rotation.z, -aL, k); P.armR.rotation.z = ease(P.armR.rotation.z, aR, k);
  P.armL.rotation.x = ease(P.armL.rotation.x, aLx, k); P.armR.rotation.x = ease(P.armR.rotation.x, aRx, k);
}

export function disposeAvatar(av) { clearParts(av); av.root.parent?.remove(av.root); av.faceTex?.dispose(); }
