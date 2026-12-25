// Spellroad on the big screen, in three dimensions: the land, everyone on it, the spells,
// and over the top the party's status. Drawn with three.js into its own canvas, which is
// then copied onto the stage so the usual 2D drawing can go over it.

import * as THREE from 'three';
import { WORLD, STOPS, RIVER, SCENERY, ELEMENTS, COUNTER } from './world.js';
import { ENEMIES } from './sim.js';
import { makeMage, poseMage, makeMonster, poseMonster, makeCart, makeStone, makeChest, makeWindmill, makeCamp, sceneryGeometry, solid, halo, glowTexture } from './models.js';
import { W, H, clamp, text, disc, glow, noGlow, playNew } from '../../js/kit.js';

const TAU = Math.PI * 2;
const rnd = (lo, hi) => lo + Math.random() * (hi - lo);
const noise = (x, z) => { const n = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return n - Math.floor(n); };
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
let R = null;

// ---------------------------------------------------------------- building the world, once

function init() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#9fd3f0');
  scene.fog = new THREE.Fog('#9fd3f0', 55, 130);
  const camera = new THREE.PerspectiveCamera(34, W / H, 1, 400);

  const hemi = new THREE.HemisphereLight('#d8ecff', '#4a6a34', 1.25); scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff0d2', 2.6);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera; sc.left = -42; sc.right = 42; sc.top = 42; sc.bottom = -42; sc.near = 1; sc.far = 140;
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);

  // The ground: grass that changes along the road, the dirt road itself, and the river's bed.
  const gw = 330, gd = 120, geo = new THREE.PlaneGeometry(gw, gd, 220, 80).rotateX(-Math.PI / 2);
  geo.translate(107, 0, 0);
  const pos = geo.attributes.position, colors = new Float32Array(pos.count * 3);
  const zones = [new THREE.Color('#6fb04a'), new THREE.Color('#7cba50'), new THREE.Color('#a9aa48'), new THREE.Color('#7b8270')];
  const dirt = new THREE.Color('#b9925e'), sand = new THREE.Color('#d8c48e'), bed = new THREE.Color('#5b7f8a'), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const a = smooth(42, 50, x), b = smooth(124, 132, x), d = smooth(168, 176, x);
    c.copy(zones[0]).lerp(zones[1], a).lerp(zones[2], b).lerp(zones[3], d);
    c.multiplyScalar(0.9 + 0.2 * noise(Math.floor(x / 1.5), Math.floor(z / 1.5)));
    const road = 1 - smooth(2.1 + noise(Math.floor(x), 3) * 0.7, 3.6, Math.abs(z));
    c.lerp(dirt, road * 0.92);
    const river = 1 - smooth(0, 2.2, Math.max(RIVER.x0 - x, x - RIVER.x1));
    if (river > 0) { c.lerp(sand, Math.min(1, river * 1.6)); if (x > RIVER.x0 - 0.3 && x < RIVER.x1 + 0.3) c.lerp(bed, 0.8); pos.setY(i, -1.3 * smooth(0.2, 1, river)); }
    else pos.setY(i, (noise(x, z) - 0.5) * 0.06 + (Math.abs(z) > 15 ? (Math.abs(z) - 15) * 0.12 : 0));
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  ground.receiveShadow = true; scene.add(ground);

  const water = new THREE.Mesh(new THREE.PlaneGeometry(RIVER.x1 - RIVER.x0 + 1.4, gd, 6, 60).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#3f9bd8', transparent: true, opacity: 0.82, emissive: '#1b5f96', emissiveIntensity: 0.35 }));
  water.position.set((RIVER.x0 + RIVER.x1) / 2, -0.38, 0); scene.add(water);

  const prop = solid();
  const add = (geo, x, y, z, ry = 0, s = 1, shadow = true) => { const m = new THREE.Mesh(geo, prop); m.position.set(x, y, z); m.rotation.y = ry; m.scale.setScalar(s); m.castShadow = shadow; m.receiveShadow = true; scene.add(m); return m; };

  // The bridge.
  const plank = new THREE.BoxGeometry(0.62, 0.2, 6.8), rail = new THREE.BoxGeometry(RIVER.x1 - RIVER.x0 + 3, 0.14, 0.14), post = new THREE.BoxGeometry(0.2, 1.1, 0.2);
  const wood = (g, hexc) => { const k = new THREE.Color(hexc), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([k.r, k.g, k.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  wood(plank, '#9a6a3a'); wood(rail, '#7a4f28'); wood(post, '#6b4424');
  for (let x = RIVER.x0 - 1.2; x <= RIVER.x1 + 1.2; x += 0.7) add(plank, x, 0.04 + noise(x, 1) * 0.04, 0, (noise(x, 2) - 0.5) * 0.04);
  for (const z of [-3.3, 3.3]) { add(rail, (RIVER.x0 + RIVER.x1) / 2, 1.0, z); add(rail, (RIVER.x0 + RIVER.x1) / 2, 0.55, z); for (let x = RIVER.x0 - 1.4; x <= RIVER.x1 + 1.5; x += 2.1) add(post, x, 0.55, z); }

  // Trees, rocks and bushes, each kind drawn in one go.
  const dummy = new THREE.Object3D();
  const many = (kind, list, shadow = true) => {
    if (!list.length) return null;
    const m = new THREE.InstancedMesh(sceneryGeometry(kind), prop, list.length);
    list.forEach((o, i) => { dummy.position.set(o.x, o.y0 || 0, o.y); dummy.rotation.set(0, o.rot || 0, 0); dummy.scale.setScalar(o.s || 1); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); if (o.c) m.setColorAt(i, o.c); });
    m.castShadow = shadow; m.receiveShadow = true; scene.add(m);
    return m;
  };
  for (const kind of ['pine', 'oak', 'birch', 'dead', 'rock', 'bush']) many(kind, SCENERY.filter((o) => o.kind === kind));
  const tufts = [], flowers = [], petal = ['#ffffff', '#ffd75e', '#ff8fc7', '#9fd0ff'].map((h) => new THREE.Color(h));
  for (let i = 0; i < 2600; i++) {
    const x = -14 + noise(i, 1) * 244, z = -17 + noise(i, 2) * 34;
    if (Math.abs(z) < 2.9 || (x > RIVER.x0 - 1.5 && x < RIVER.x1 + 1.5)) continue;
    if (x > 172 && noise(i, 5) < 0.6) continue;
    if (noise(i, 3) < 0.84) tufts.push({ x, y: z, rot: noise(i, 4) * 6, s: 0.8 + noise(i, 6) * 0.9 });
    else if (x < 172) flowers.push({ x, y: z, rot: 0, s: 0.9 + noise(i, 6), c: petal[i % 4] });
  }
  many('tuft', tufts, false); many('flower', flowers, false);

  // The hedges that hold the party at each stop until its job is done.
  const gates = STOPS.slice(0, 3).map((st) => {
    const g = new THREE.Group(), list = [];
    for (let z = -15; z <= 15; z += 1.25) list.push({ x: st.gate + (noise(z, st.gate) - 0.5) * 0.8, y: z, rot: noise(z, 7) * 6, s: 0.95 + noise(z, 9) * 0.5 });
    const m = new THREE.InstancedMesh(sceneryGeometry('bramble'), prop, list.length);
    list.forEach((o, i) => { dummy.position.set(o.x, 0, o.y); dummy.rotation.set(0, o.rot, 0); dummy.scale.setScalar(o.s); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); });
    m.castShadow = true; g.add(m); scene.add(g);
    return g;
  });

  const camp = makeCamp(); camp.position.set(2, 0, 0); scene.add(camp);
  const mill = makeWindmill(); mill.position.set(71, 0, -9.5); mill.rotation.y = 0.5; scene.add(mill);
  // Old Cairn's hollow: a ring of old pillars, some fallen.
  const centre = STOPS[3].centre, pillars = [];
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU + 0.2; if (i === 6 || i === 0) continue; pillars.push({ x: centre.x + Math.cos(a) * 13.6, y: centre.y + Math.sin(a) * 11.6, rot: a, s: 0.9 + noise(i, 1) * 0.3, y0: i % 4 === 1 ? -1.7 : 0 }); }
  many('pillar', pillars);

  // Sparks, flames and dust: one cloud of points for all of it.
  const N = 3000, pGeo = new THREE.BufferGeometry();
  const pPos = new Float32Array(N * 3).fill(-999), pCol = new Float32Array(N * 3);
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
  const points = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 0.62, map: glowTexture(), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true }));
  points.frustumCulled = false; scene.add(points);
  const parts = { n: N, next: 0, pos: pPos, col: pCol, vel: new Float32Array(N * 3), life: new Float32Array(N), max: new Float32Array(N), base: new Float32Array(N * 3), grav: new Float32Array(N), geo: pGeo };

  R = {
    renderer, scene, camera, sun, hemi, water, gates, camp, mill, parts,
    heroes: new Map(), enemies: new Map(), shots: new Map(), loot: new Map(), chests: new Map(), zones: new Map(), stones: new Map(),
    cart: null, rings: [], bolts: [], cam: { x: 2, z: 0, d: 30, t: 0 }, run: -1, seenFx: 0, heard: 0, v: new THREE.Vector3(), sky: new THREE.Color('#9fd3f0'),
  };
  return R;
}

// ---------------------------------------------------------------- effects

function emit(x, y, z, n, o) {
  const p = R.parts, c = new THREE.Color(o.color || '#ffffff');
  for (let k = 0; k < n; k++) {
    const i = p.next; p.next = (p.next + 1) % p.n;
    const a = rnd(0, TAU), sp = (o.speed || 3) * rnd(0.3, 1), dir = o.dir, spread = o.spread ?? 0.4;
    p.pos[i * 3] = x + rnd(-1, 1) * (o.size || 0.2); p.pos[i * 3 + 1] = y + rnd(-1, 1) * (o.size || 0.2); p.pos[i * 3 + 2] = z + rnd(-1, 1) * (o.size || 0.2);
    if (dir != null) { const d = dir + rnd(-spread, spread); p.vel[i * 3] = Math.cos(d) * sp; p.vel[i * 3 + 2] = Math.sin(d) * sp; p.vel[i * 3 + 1] = rnd(-0.6, 1.2) + (o.up || 0); }
    else { p.vel[i * 3] = Math.cos(a) * sp; p.vel[i * 3 + 2] = Math.sin(a) * sp; p.vel[i * 3 + 1] = (o.up || 0) + rnd(0, 1) * (o.lift ?? 1.5); }
    p.life[i] = p.max[i] = (o.life || 0.5) * rnd(0.6, 1.1);
    const j = o.vary ? rnd(1 - o.vary, 1) : 1;
    p.base[i * 3] = c.r * j; p.base[i * 3 + 1] = c.g * j; p.base[i * 3 + 2] = c.b * j;
    p.grav[i] = o.gravity ?? 0;
  }
}

function stepParticles(dt) {
  const p = R.parts;
  for (let i = 0; i < p.n; i++) {
    if (p.life[i] <= 0) continue;
    p.life[i] -= dt;
    if (p.life[i] <= 0) { p.pos[i * 3 + 1] = -999; continue; }
    p.vel[i * 3 + 1] -= p.grav[i] * dt;
    p.pos[i * 3] += p.vel[i * 3] * dt; p.pos[i * 3 + 1] += p.vel[i * 3 + 1] * dt; p.pos[i * 3 + 2] += p.vel[i * 3 + 2] * dt;
    const k = Math.min(1, (p.life[i] / p.max[i]) * 1.6);
    p.col[i * 3] = p.base[i * 3] * k; p.col[i * 3 + 1] = p.base[i * 3 + 1] * k; p.col[i * 3 + 2] = p.base[i * 3 + 2] * k;
  }
  p.geo.attributes.position.needsUpdate = true; p.geo.attributes.color.needsUpdate = true;
}

const mix = (els) => ELEMENTS[els[Math.floor(Math.random() * els.length)]]?.color || '#ffffff';

const RING = new THREE.RingGeometry(0.82, 1, 48), SEG = new THREE.BoxGeometry(1, 1, 1);   // shared: made once
function ringFx(x, z, r, color, dur = 0.4) {
  const m = new THREE.Mesh(RING, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, 0.12, z); R.scene.add(m);
  R.rings.push({ m, r, t: 0, dur });
}

// A jagged streak between points: lightning, or the thread that wakes a stone.
function boltFx(pts, color) {
  const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false });
  const white = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false });
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], len = Math.hypot(bx - ax, bz - az), steps = Math.max(2, Math.round(len / 1.1));
    let px = ax, py = 1.3, pz = az;
    for (let k = 1; k <= steps; k++) {
      const f = k / steps, last = k === steps;
      const nx = ax + (bx - ax) * f + (last ? 0 : rnd(-0.45, 0.45)), ny = 1.2 + (last ? 0 : rnd(-0.4, 0.5)), nz = az + (bz - az) * f + (last ? 0 : rnd(-0.45, 0.45));
      const seg = Math.hypot(nx - px, ny - py, nz - pz);
      for (const [m, w] of [[mat, 0.2], [white, 0.07]]) {
        const s = new THREE.Mesh(SEG, m);
        s.scale.set(w, w, seg); s.position.set((px + nx) / 2, (py + ny) / 2, (pz + nz) / 2); s.lookAt(nx, ny, nz); g.add(s);
      }
      px = nx; py = ny; pz = nz;
    }
    emit(bx, 1.1, bz, 10, { color, speed: 5, life: 0.35 });
  }
  R.scene.add(g); R.bolts.push({ g, mats: [mat, white], t: 0, dur: 0.22 });
}

const PUFF = { thornling: '#8fc04a', brute: '#8ea27a', wisp: '#bfefff', cairn: '#b0b4b8' };

function playFx(f) {
  if (f.k === 'cone') {
    for (let i = 0; i < 46; i++) { const el = f.els[i % f.els.length], life = el === 'life'; emit(f.x, 1.15, f.y, 1, { color: ELEMENTS[el].color, dir: f.a, spread: 0.42, speed: f.len * 2.9, life: 0.42, size: 0.15, vary: 0.4, up: life ? 0.8 : 0.2 }); }
  } else if (f.k === 'bolt') boltFx(f.pts, ELEMENTS[f.els.includes('storm') ? 'storm' : f.els[0]].color);
  else if (f.k === 'nova') {
    for (const el of new Set(f.els)) ringFx(f.x, f.y, f.r, ELEMENTS[el].color, 0.45);
    for (let i = 0; i < 40; i++) { const a = (i / 40) * TAU; emit(f.x + Math.cos(a) * 0.5, 0.6, f.y + Math.sin(a) * 0.5, 1, { color: mix(f.els), dir: a, spread: 0.1, speed: f.r * 2.6, life: 0.4, up: 1.5 }); }
  } else if (f.k === 'burst') {
    ringFx(f.x, f.y, f.r, mix(f.els), 0.3);
    emit(f.x, 0.8, f.y, 26, { color: '#c9a56b', speed: 7, life: 0.5, gravity: 14, lift: 6, vary: 0.4 });
    emit(f.x, 0.8, f.y, 22, { color: mix(f.els), speed: f.r * 2.2, life: 0.45, lift: 2 });
  } else if (f.k === 'slam') {
    ringFx(f.x, f.y, f.r, '#ff6a4d', 0.4);
    emit(f.x, 0.3, f.y, 50, { color: '#b9925e', speed: f.r * 2.4, life: 0.6, gravity: 10, lift: 5, vary: 0.5, size: f.r * 0.3 });
  } else if (f.k === 'puff') emit(f.x, 0.8, f.y, f.type === 'cairn' ? 120 : 26, { color: PUFF[f.type] || '#fff', speed: f.type === 'cairn' ? 12 : 5, life: 0.6, gravity: 8, lift: 5, vary: 0.4, size: f.type === 'cairn' ? 1.5 : 0.3 });
  else if (f.k === 'mend') emit(f.x, 0.6, f.y, 14, { color: '#6dff9c', speed: 1.2, life: 0.8, lift: 3.5, size: 0.5 });
  else if (f.k === 'clink') emit(f.x, 1.2, f.y, 8, { color: '#ffffff', speed: 5, life: 0.25 });
  else if (f.k === 'shatter') emit(f.x, 1.2, f.y, 30, { color: '#bfeaff', speed: 7, life: 0.5, gravity: 14, lift: 5 });
  else if (f.k === 'sprout') emit(f.x, 0.2, f.y, 16, { color: '#8a6a42', speed: 3, life: 0.5, gravity: 12, lift: 5, vary: 0.4 });
  else if (f.k === 'bonk') emit(f.x, 1.2, f.y, 8, { color: '#fff3d0', dir: f.a, speed: 6, life: 0.2 });
}

// ---------------------------------------------------------------- keeping the scene in step with the state

// For each thing in the state, make its figure the first time it is seen; drop figures whose thing is gone.
function sync(map, list, make, pose) {
  const seen = new Set();
  for (const o of list) {
    seen.add(o.id);
    let g = map.get(o.id);
    if (!g) { g = make(o); map.set(o.id, g); R.scene.add(g); }
    pose(g, o);
  }
  for (const [id, g] of map) if (!seen.has(id)) { R.scene.remove(g); g.traverse((m) => { if (m.material && m.material !== g.userData?.shared) m.material.dispose?.(); }); map.delete(id); }
}

const RARE = ['#d5dbe2', '#4da3ff', '#c77dff'];

function draw3d(s, view, t, dt) {
  const by = Object.fromEntries(view.players.map((p) => [p.id, p]));

  if (R.run !== s.seed) { R.run = s.seed; R.seenFx = s.nid; R.heard = s.nid; for (const k of ['heroes', 'enemies', 'shots', 'loot', 'chests', 'zones', 'stones']) sync(R[k], [], null, null); }
  R.heard = playNew(s.sfx, R.heard);
  for (const f of s.fx) if (f.id > R.seenFx) { playFx(f); R.seenFx = f.id; }

  sync(R.heroes, s.heroes, (h) => makeMage(by[h.id]?.color || '#cccccc'), (g, h) => {
    g.position.x = h.x; g.position.z = h.y; g.rotation.y = -h.face;
    g.visible = !h.dead;
    if (!h.dead) poseMage(g, h, t, view.pov === h.id);
    if (h.haste > 0 && Math.random() < 0.5) emit(h.x, 0.3, h.y, 1, { color: ELEMENTS.storm.color, speed: 1, life: 0.3, lift: 2 });
    if (h.frozen > 0 && Math.random() < 0.2) emit(h.x, 1.2, h.y, 1, { color: '#bfeaff', speed: 1, life: 0.5, lift: 1, size: 0.6 });
  });

  sync(R.enemies, s.enemies, (e) => makeMonster(e.type), (g, e) => {
    g.position.x = e.x; g.position.z = e.y; g.rotation.y = -e.face;
    poseMonster(g, e, t);
    const top = ENEMIES[e.type].r + 0.6;
    if (e.burn > 0 && Math.random() < 0.6) emit(e.x, top * 0.7, e.y, 1, { color: Math.random() < 0.5 ? '#ff7a2d' : '#ffd75e', speed: 0.8, life: 0.5, lift: 4, size: ENEMIES[e.type].r * 0.6 });
    if (e.type === 'wisp' && Math.random() < 0.3) emit(e.x, 1.2, e.y, 1, { color: '#8fdcff', speed: 0.6, life: 0.6, lift: -1.5, size: 0.3 });
  });

  sync(R.shots, s.shots, (b) => {
    const g = new THREE.Group();
    if (b.kind === 'boulder') { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: '#b39468', flatShading: true })); m.castShadow = true; m.scale.setScalar(b.r * 1.5); g.add(m); g.userData.spin = m; const other = (b.els || []).find((e) => e !== 'stone'); if (other) g.add(halo(ELEMENTS[other].color, 3)); }
    else { g.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.3, 0), new THREE.MeshBasicMaterial({ color: '#e6fbff' }))); g.add(halo('#8fdcff', 2.4)); }
    return g;
  }, (g, b) => {
    g.position.set(b.x, 1.1, b.y);
    if (g.userData.spin) { g.userData.spin.rotation.x += dt * 9; g.userData.spin.rotation.z += dt * 6; }
    const c = b.kind === 'boulder' ? ((b.els || []).find((e) => e !== 'stone') ? ELEMENTS[(b.els || []).find((e) => e !== 'stone')].color : '#c9a56b') : '#8fdcff';
    emit(b.x, 1.1, b.y, 1, { color: c, speed: 0.6, life: 0.35, lift: 0.4, size: 0.15 });
  });

  sync(R.zones, s.zones, (z) => {
    const g = new THREE.Group();
    const flat = (r, color, op) => { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false })); m.rotation.x = -Math.PI / 2; return m; };
    g.add(flat(z.r, '#ff3a2a', 0.2));
    g.userData.fill = flat(z.r, '#ff3a2a', 0.34); g.userData.fill.position.y = 0.01; g.add(g.userData.fill);
    const edge = new THREE.Mesh(new THREE.RingGeometry(z.r * 0.96, z.r, 48), new THREE.MeshBasicMaterial({ color: '#ff7a5a', transparent: true, opacity: 0.95, depthWrite: false })); edge.rotation.x = -Math.PI / 2; edge.position.y = 0.02; g.add(edge);
    if (z.rock) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(z.r * 0.5, 0), new THREE.MeshLambertMaterial({ color: '#8a8f93', flatShading: true })); m.castShadow = true; g.userData.rock = m; g.add(m); }
    g.position.set(z.x, 0.07, z.y);
    return g;
  }, (g, z) => {
    const p = clamp(z.t / z.dur, 0, 1);
    g.userData.fill.scale.setScalar(Math.max(0.01, p));
    if (g.userData.rock) { g.userData.rock.position.y = 26 * (1 - p) ** 1.6; g.userData.rock.rotation.x += dt * 4; }
  });

  sync(R.loot, s.loot, (l) => {
    const g = new THREE.Group();
    if (l.kind === 'gold') { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 10), new THREE.MeshLambertMaterial({ color: '#ffd75e', emissive: '#a06a00', emissiveIntensity: 0.6 })); m.rotation.x = Math.PI / 2; m.castShadow = true; g.userData.spin = m; g.add(m); }
    else {
      const c = RARE[l.item.r];
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.3, 0), new THREE.MeshLambertMaterial({ color: c, emissive: c, emissiveIntensity: 0.7, flatShading: true })); m.castShadow = true; g.userData.spin = m; g.add(m);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 7, 6, 1, true), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false })); beam.position.y = 3.5; g.add(beam);
      g.add(halo(c, 2));
    }
    return g;
  }, (g, l) => { g.position.set(l.x, 0.55 + Math.sin(t * 4 + l.id) * 0.12, l.y); g.userData.spin.rotation[l.kind === 'gold' ? 'z' : 'y'] = t * 3 + l.id; });

  sync(R.chests, s.chests, () => makeChest(), (g, ch) => {
    g.position.set(ch.x, 0, ch.y); g.rotation.y = -Math.PI / 2;
    const lid = g.userData.lid; lid.rotation.x += ((ch.open ? -1.9 : 0) - lid.rotation.x) * Math.min(1, dt * 8);
    g.userData.glow.visible = !ch.open; g.userData.glow.scale.setScalar(3 + Math.sin(t * 4) * 0.5);
  });

  sync(R.stones, s.stones || [], (o) => makeStone(o.el), (g, o) => {
    g.position.set(o.x, 0, o.y); g.rotation.y = -0.6;
    const u = g.userData, k = o.lit ? 1 : o.p;
    u.runeMat.color.set(ELEMENTS[o.el].color).multiplyScalar(0.25 + 0.75 * k);
    u.glow.scale.setScalar(1 + k * 5 + (o.lit ? Math.sin(t * 3) * 0.6 : 0)); u.glow.material.opacity = 0.35 + 0.65 * k;
    u.beam.visible = o.lit; u.circle.material.opacity = 0.25 + 0.5 * k; u.circle.rotation.z = t * 0.4;
    if (o.lit && Math.random() < 0.4) emit(o.x, 3.4, o.y, 1, { color: ELEMENTS[o.el].color, speed: 0.8, life: 0.9, lift: 3 });
  });

  if (s.cart) {
    if (!R.cart) { R.cart = makeCart(); R.scene.add(R.cart); }
    const c = s.cart, u = R.cart.userData;
    R.cart.visible = true; R.cart.position.set(c.x, c.moving ? Math.abs(Math.sin(c.roll * 3)) * 0.04 : 0, c.y);
    for (const w of u.wheels) w.rotation.z = -c.roll / 0.5;
    u.mat.emissive.setScalar(c.hurt > 0 ? 0.7 : 0);
    u.light.intensity = 26 + Math.sin(t * 11) * 4; u.glow.scale.setScalar(3.6 + Math.sin(t * 7) * 0.4);
  } else if (R.cart) R.cart.visible = false;

  // Hedges sink into the ground once their stop is done.
  R.gates.forEach((g, i) => {
    const open = s.stop > i || (s.stop === i && s.phase === 'travel');
    const want = open ? 0.02 : 1;
    if (Math.abs(g.scale.y - want) > 0.01) { g.scale.y += (want - g.scale.y) * Math.min(1, dt * 3); if (open && Math.random() < 0.8) emit(STOPS[i].gate, 0.8, rnd(-13, 13), 2, { color: '#7fbf5a', speed: 2, life: 0.7, lift: 3 }); }
    g.visible = g.scale.y > 0.03;
  });

  R.mill.userData.blades.rotation.z = t * 0.7;
  const fl = R.camp.userData; fl.flame.scale.set(1 + Math.sin(t * 17) * 0.15, 1 + Math.sin(t * 13) * 0.25, 1); fl.light.intensity = 22 + Math.sin(t * 15) * 5;
  if (Math.random() < 0.5) emit(1.4, 0.8, 2.2, 1, { color: '#ffb03a', speed: 0.4, life: 0.6, lift: 3, size: 0.12 });
  R.water.material.emissiveIntensity = 0.3 + 0.08 * Math.sin(t * 1.3);
  R.water.position.y = -0.38 + Math.sin(t * 0.9) * 0.03;

  for (let i = R.rings.length - 1; i >= 0; i--) {
    const r = R.rings[i]; r.t += dt; const p = clamp(r.t / r.dur, 0, 1);
    r.m.scale.setScalar(r.r * (0.2 + 0.8 * p)); r.m.material.opacity = 0.9 * (1 - p);
    if (p >= 1) { R.scene.remove(r.m); r.m.material.dispose(); R.rings.splice(i, 1); }
  }
  for (let i = R.bolts.length - 1; i >= 0; i--) {
    const b = R.bolts[i]; b.t += dt; const p = clamp(b.t / b.dur, 0, 1);
    for (const m of b.mats) m.opacity = (1 - p) * (Math.random() < 0.3 ? 0.4 : 1);
    if (p >= 1) { R.scene.remove(b.g); for (const m of b.mats) m.dispose(); R.bolts.splice(i, 1); }
  }
  stepParticles(dt);

  // The camera looks down from the south and keeps the whole party in view; on a player's own screen it stays with them.
  const mine = view.pov && s.heroes.find((h) => h.id === view.pov && !h.dead);
  let focus = mine ? [mine] : s.heroes.filter((h) => !h.dead);
  if (!focus.length) focus = s.heroes.length ? s.heroes : [{ x: 2, y: 0 }];
  const boss = s.enemies.find((e) => e.type === 'cairn');
  if (boss && !mine) focus = [...focus, boss];
  if (s.cart && !mine && s.phase === 'fight') focus = [...focus, s.cart];
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const h of focus) { x0 = Math.min(x0, h.x); x1 = Math.max(x1, h.x); z0 = Math.min(z0, h.y); z1 = Math.max(z1, h.y); }
  const want = mine ? 19 : clamp(15 + Math.max((x1 - x0) * 0.66, (z1 - z0) * 1.2), 20, 56);
  const k = 1 - Math.exp(-dt * 4), cam = R.cam;
  if (cam.t === 0) { cam.x = (x0 + x1) / 2; cam.z = (z0 + z1) / 2; cam.d = want; }
  cam.t = t;
  cam.x += ((x0 + x1) / 2 - cam.x) * k; cam.z += ((z0 + z1) / 2 - cam.z) * k; cam.d += (want - cam.d) * (1 - Math.exp(-dt * 2));
  const sh = s.shake * 0.5;
  R.camera.position.set(cam.x + rnd(-sh, sh), cam.d * 0.74 + rnd(-sh, sh), cam.z + 1 + cam.d * 0.72);
  R.camera.lookAt(cam.x, 0.9, cam.z);
  R.sun.position.set(cam.x - 26, 44, cam.z + 20); R.sun.target.position.set(cam.x, 0, cam.z);

  // The day wears on along the road: bright morning in the meadow, a heavy dusk at the hollow.
  const far = smooth(120, 200, cam.x);
  R.sky.set('#9fd3f0').lerp(new THREE.Color('#d6906a'), far * 0.75);
  R.scene.background.copy(R.sky); R.scene.fog.color.copy(R.sky);
  R.sun.color.set('#fff0d2').lerp(new THREE.Color('#ff9a5a'), far);
  R.sun.intensity = 2.6 - far * 0.9; R.hemi.intensity = 1.25 - far * 0.45;
}

// ---------------------------------------------------------------- the picture

export function render(c, s, view) {
  const t = view.t;
  if (R === null) { try { init(); } catch (e) { R = false; console.warn('Spellroad cannot start 3D drawing:', e); } }
  if (!R) return flat(c, s, view);
  const w = Math.min(1920, c.canvas.width), h = Math.round(w * (H / W));
  const size = R.renderer.getSize(new THREE.Vector2());
  if (size.x !== w || size.y !== h) R.renderer.setSize(w, h, false);
  const dt = clamp(t - (R.last ?? t), 0, 0.1); R.last = t;
  draw3d(s, view, t, dt);
  R.renderer.render(R.scene, R.camera);
  // The 3D picture sits in its own canvas under the stage, which is cleared so it shows through.
  // (Copying it onto the stage every frame would stall the graphics card.)
  const dom = R.renderer.domElement, stage = c.canvas;
  if (dom.parentNode !== stage.parentNode) stage.parentNode.insertBefore(dom, stage);
  if (dom.style.width !== stage.style.width || dom.style.display !== 'block') { dom.style.width = stage.style.width; dom.style.height = stage.style.height; dom.style.display = 'block'; }
  c.clearRect(0, 0, W, H);
  overlay(c, s, view, t);
}

// Called when the game leaves the screen: put the 3D canvas away.
export function unmount() { if (R) R.renderer.domElement.style.display = 'none'; }

// Where a point in the world lands on the stage.
function onStage(x, y, z) {
  const v = R.v.set(x, y, z).project(R.camera);
  return [(v.x * 0.5 + 0.5) * W, (-v.y * 0.5 + 0.5) * H, v.z < 1];
}

function panel(c, x, y, w, h) { c.fillStyle = 'rgba(14,12,26,.62)'; c.beginPath(); c.roundRect(x, y, w, h, 16); c.fill(); }
function bar(c, x, y, w, h, p, color, back = 'rgba(0,0,0,.6)') {
  c.fillStyle = back; c.beginPath(); c.roundRect(x - 2, y - 2, w + 4, h + 4, (h + 4) / 2); c.fill();
  c.fillStyle = color; c.beginPath(); c.roundRect(x, y, Math.max(h, w * clamp(p, 0, 1)), h, h / 2); c.fill();
}

function overlay(c, s, view, t) {
  const by = Object.fromEntries(view.players.map((p) => [p.id, p]));
  const v = c.createRadialGradient(W / 2, H / 2, H * 0.5, W / 2, H / 2, H);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(10,6,20,.42)');
  c.fillStyle = v; c.fillRect(0, 0, W, H);

  // Above each mage: their name, health, and the elements they have queued, for all to see.
  for (const h of s.heroes) {
    const p = by[h.id], [x, y, ok] = onStage(h.x, h.down ? 1.2 : 2.75, h.y);
    if (!ok || h.dead) continue;
    if (h.down > 0) { text(c, 'HELP!', x, y - 26 - 3 * Math.sin(t * 10), { size: 26, color: '#ff6b6b' }); text(c, `${p?.name || ''} · ${Math.ceil(h.down)}`, x, y, { size: 18, color: p?.color }); bar(c, x - 30, y + 14, 60, 6, h.upP, '#ffe08a'); continue; }
    c.lineWidth = 4; c.strokeStyle = 'rgba(0,0,0,.55)'; c.font = '800 18px ui-rounded, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.strokeText(p?.name || '', x, y - 12);
    text(c, p?.name || '', x, y - 12, { size: 18, color: p?.color || '#fff' });
    bar(c, x - 26, y + 2, 52, 6, h.hp / h.maxHp, h.hp < h.maxHp * 0.3 ? '#ff4d4d' : '#6dff9c');
    if (h.shield > 0) bar(c, x - 26, y + 11, 52, 3, 1, ELEMENTS.stone.color, 'rgba(0,0,0,0)');
    (h.q || []).forEach((el, i) => { glow(c, ELEMENTS[el].color, 10); disc(c, x + (i - (h.q.length - 1) / 2) * 20, y - 34, 7.5, ELEMENTS[el].color); noGlow(c); });
    if (h.frozen > 0) text(c, 'FROZEN', x, y - 34, { size: 16, color: '#bfeaff' });
  }
  for (const e of s.enemies) {
    if (e.type === 'cairn' || e.hp >= e.maxHp) continue;
    const [x, y, ok] = onStage(e.x, ENEMIES[e.type].r * 2 + 0.9, e.y);
    if (ok) bar(c, x - 20, y, 40, 5, e.hp / e.maxHp, '#ff5a4d');
  }
  for (const f of s.texts) {
    const [x, y, ok] = onStage(f.x, 1.6 + (0.9 - f.t) * 2.2, f.y);
    if (!ok) continue;
    c.lineWidth = 4; c.strokeStyle = `rgba(0,0,0,${0.5 * clamp(f.t * 3, 0, 1)})`; c.font = `800 ${f.label.length > 5 ? 20 : 26}px ui-rounded, system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.strokeText(f.label, x, y);
    text(c, f.label, x, y, { size: f.label.length > 5 ? 20 : 26, color: f.c, alpha: clamp(f.t * 3, 0, 1) });
  }
  if (s.cart) { const [x, y, ok] = onStage(s.cart.x, 3.6, s.cart.y); if (ok) { bar(c, x - 44, y, 88, 8, s.cart.hp / s.cart.maxHp, '#ffc86a'); if (!s.cart.moving && s.phase === 'fight') text(c, s.enemies.some((e) => Math.hypot(e.x - s.cart.x, e.y - s.cart.y) < 2.4) ? 'Blocked!' : 'Stand by the cart to move it', x, y - 18, { size: 17, color: '#ffe2a6' }); } }
  if (s.stones) for (const o of s.stones) { const [x, y, ok] = onStage(o.x, 4.6, o.y); if (!ok) continue; text(c, ELEMENTS[o.el].icon, x, y - 12, { size: 30 }); if (!o.lit) bar(c, x - 30, y + 10, 60, 7, o.p, ELEMENTS[o.el].color); else text(c, 'Awake', x, y + 14, { size: 16, color: ELEMENTS[o.el].color }); }

  // Where we are and what the job is.
  const st = STOPS[s.stop], travelling = s.phase === 'travel';
  const goal = s.won ? 'Victory!' : s.lost ? 'Defeated' : travelling ? `Follow the road east to ${STOPS[s.stop + 1].name}` : st.goal;
  panel(c, 24, 22, 400, 86);
  text(c, `STOP ${s.stop + 1} OF 4`, 44, 46, { size: 15, align: 'left', color: '#ffd75e' });
  text(c, st.name, 44, 70, { size: 26, align: 'left' });
  text(c, goal, 44, 94, { size: 16, align: 'left', alpha: 0.85, weight: 600 });
  if (travelling) text(c, '→', W - 90 + 8 * Math.sin(t * 5), H / 2, { size: 90, color: '#ffd75e', alpha: 0.75 });

  panel(c, W - 300, 22, 276, 86);
  text(c, `PARTY LEVEL ${s.level}`, W - 280, 46, { size: 15, align: 'left', color: '#ffd75e' });
  bar(c, W - 280, 58, 236, 8, s.xp / Math.round(30 * s.level ** 1.4), '#ffd75e', 'rgba(255,255,255,.14)');
  text(c, 'EMBERS', W - 280, 90, { size: 14, align: 'left', alpha: 0.7 });
  for (let i = 0; i < 3; i++) {
    const on = i < s.embers, x = W - 196 + i * 30;
    if (on) glow(c, '#ff8a3d', 12);
    c.fillStyle = on ? '#ff8a3d' : 'rgba(255,255,255,.14)';
    c.beginPath(); c.moveTo(x, 80); c.quadraticCurveTo(x + 10, 90, x, 100); c.quadraticCurveTo(x - 10, 90, x, 80); c.fill(); noGlow(c);
  }

  // Old Cairn's health and ward, with what breaks it spelled out.
  const boss = s.enemies.find((e) => e.type === 'cairn');
  if (boss) {
    const w = 620, x = W / 2 - w / 2;
    text(c, 'OLD CAIRN', W / 2, 38, { size: 20, color: '#e9e2d0' });
    bar(c, x, 56, w, 16, boss.hp / boss.maxHp, boss.stagger > 0 && boss.ward <= 0 ? '#ffd75e' : '#c9603a', 'rgba(0,0,0,.7)');
    if (boss.ward > 0) {
      const el = ELEMENTS[boss.wardEl], need = ELEMENTS[COUNTER[boss.wardEl]];
      panel(c, W / 2 - 250, 84, 500, 52);
      text(c, `${el.icon} Ward of ${el.name.toLowerCase()}`, W / 2 - 232, 110, { size: 18, align: 'left', color: el.color });
      bar(c, W / 2 - 60, 104, 120, 10, boss.ward, el.color, 'rgba(255,255,255,.14)');
      text(c, `break it with ${need.icon} ${need.name}`, W / 2 + 232, 110, { size: 18, align: 'right', color: need.color });
    } else text(c, boss.stagger > 0 ? 'The ward is down. Everything you have!' : 'A new ward is forming…', W / 2, 104, { size: 20, color: '#ffe08a' });
  }

  // The road so far.
  const jx = 24, jy = H - 86, jw = 300;
  panel(c, jx, jy, jw + 40, 62);
  c.strokeStyle = 'rgba(255,255,255,.3)'; c.lineWidth = 4; c.beginPath(); c.moveTo(jx + 20, jy + 24); c.lineTo(jx + 20 + jw, jy + 24); c.stroke();
  const at = (x) => jx + 20 + jw * clamp((x - WORLD.x0) / (WORLD.x1 - WORLD.x0), 0, 1);
  STOPS.forEach((o, i) => {
    const x = at(i === 0 ? 20 : i === 1 ? 88 : i === 2 ? 153 : 198), done = i < s.stop || s.won;
    disc(c, x, jy + 24, 9, done ? '#6dff9c' : i === s.stop ? '#ffd75e' : 'rgba(255,255,255,.3)');
    text(c, ['Meadow', 'Bridge', 'Stones', 'Hollow'][i], x, jy + 46, { size: 12, alpha: i === s.stop ? 1 : 0.6 });
  });
  for (const h of s.heroes) if (!h.dead) { disc(c, at(h.x), jy + 24, 5, '#000'); disc(c, at(h.x), jy + 24, 3.6, by[h.id]?.color || '#fff'); }

  // Everyone's health along the bottom.
  const n = s.heroes.length, cw = Math.min(170, (W - 760) / Math.max(1, n)), rx = W / 2 - (cw * n) / 2 + 40;
  s.heroes.forEach((h, i) => {
    const p = by[h.id], x = rx + i * cw, y = H - 62;
    panel(c, x, y, cw - 10, 44);
    disc(c, x + 16, y + 15, 6, p?.color || '#ccc');
    text(c, (p?.name || '').slice(0, 10), x + 28, y + 16, { size: 15, align: 'left', alpha: h.dead ? 0.5 : 1 });
    const bw = cw - 34;
    if (h.dead) text(c, 'fallen', x + cw - 22, y + 16, { size: 12, align: 'right', color: '#aab' });
    else if (h.down > 0) { bar(c, x + 12, y + 29, bw, 7, h.down / 14, '#ff4d4d', 'rgba(255,255,255,.14)'); text(c, 'DOWN', x + cw - 22, y + 16, { size: 12, align: 'right', color: '#ff6b6b' }); }
    else bar(c, x + 12, y + 29, bw, 7, h.hp / h.maxHp, h.hp < h.maxHp * 0.3 ? '#ff4d4d' : '#6dff9c', 'rgba(255,255,255,.14)');
  });

  if (s.stop === 0 && s.t > 3.5 && s.t < 26) {
    const a = clamp(s.t - 3.5, 0, 1) * clamp(26 - s.t, 0, 1);
    c.globalAlpha = a; panel(c, W / 2 - 430, 26, 860, 76); c.globalAlpha = 1;
    text(c, 'Tap up to three elements, then FLICK your phone forward to cast', W / 2, 50, { size: 20, alpha: a, weight: 700 });
    text(c, 'LIFT the phone upright to cast on yourself  ·  mix elements for different spells  ·  SHAKE to get up or break free', W / 2, 80, { size: 15, alpha: a * 0.85, weight: 600 });
  }

  if (s.banner.t > 0) {
    const a = clamp(s.banner.t, 0, 1) * clamp((3.4 - s.banner.t) * 4, 0, 1);
    const bg = c.createLinearGradient(0, H / 2 - 150, 0, H / 2 + 120);
    bg.addColorStop(0, 'rgba(0,0,0,0)'); bg.addColorStop(0.5, `rgba(0,0,0,${0.5 * a})`); bg.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = bg; c.fillRect(0, H / 2 - 150, W, 270);
    glow(c, '#ffd75e', 30); text(c, s.banner.text, W / 2, H / 2 - 36, { size: 84, alpha: a }); noGlow(c);
    text(c, s.banner.sub, W / 2, H / 2 + 36, { size: 30, alpha: a * 0.85, weight: 600 });
  }
}

// If this browser cannot draw in 3D, a plain map so the game can still be played.
function flat(c, s, view) {
  const by = Object.fromEntries(view.players.map((p) => [p.id, p]));
  c.fillStyle = '#5f9c40'; c.fillRect(0, 0, W, H);
  const cx = s.heroes.reduce((a, h) => a + h.x, 0) / Math.max(1, s.heroes.length), k = 26;
  const X = (x) => W / 2 + (x - cx) * k, Y = (y) => H / 2 + y * k;
  c.fillStyle = '#b9925e'; c.fillRect(0, Y(-2.6), W, 5.2 * k);
  c.fillStyle = '#3f9bd8'; c.fillRect(X(RIVER.x0), 0, (RIVER.x1 - RIVER.x0) * k, Y(-3)); c.fillRect(X(RIVER.x0), Y(3), (RIVER.x1 - RIVER.x0) * k, H);
  for (const z of s.zones) disc(c, X(z.x), Y(z.y), z.r * k, 'rgba(255,60,50,.3)');
  for (const e of s.enemies) disc(c, X(e.x), Y(e.y), ENEMIES[e.type].r * k, e.type === 'cairn' ? '#888' : '#7a3');
  for (const h of s.heroes) if (!h.dead) { disc(c, X(h.x), Y(h.y), 0.5 * k, by[h.id]?.color || '#fff'); text(c, by[h.id]?.name || '', X(h.x), Y(h.y) - 22, { size: 16 }); }
  text(c, 'This browser cannot draw the 3D view, so here is a plain map.', W / 2, 40, { size: 22 });
  text(c, `${STOPS[s.stop].name}: ${STOPS[s.stop].goal}`, W / 2, 76, { size: 20 });
}
