// The HQ on the big screen: a cut-away building on a street, seen from above with a tilt,
// with everyone in it. Built once from world.js; each frame it follows the hub state
// (sim.js) and the players' looks, then writes names and prompts over the top in 2D.

import * as THREE from 'three';
import { show, hide, onStage, glow, floorTexture } from './gl.js';
import { place } from './assets.js';
import { makeAvatar, toon, disposeAvatar } from './avatar.js';
import { ROOMS, WALLS, TABLE, LOCKERS, STATIONS, SPRING, CAT_BED, HALF_W, HALF_D } from './world.js';
import { animOf, atTable, LEARN_ICON, LEARN_NAME } from './sim.js';
import { poster } from '../../games/posters.js';
import { W, H, clamp } from '../kit.js';

const TAU = Math.PI * 2;
export const SCALE = 1.35;          // characters are drawn a little larger than life, as in PlateUp
let V = null;

function box(w, h, d, color, parent, x, y, z, opts = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof color === 'string' ? toon(color, opts.mat || {}) : color);
  m.position.set(x, y, z); m.castShadow = opts.cast !== false; m.receiveShadow = true; parent.add(m); return m;
}
function cyl(rt, rb, h, color, parent, x, y, z, seg = 24) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), typeof color === 'string' ? toon(color) : color);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
}
function canvasPlane(w, h, pw, ph) {
  const c = document.createElement('canvas'); c.width = pw; c.height = ph;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }));
  return { mesh: m, c, x: c.getContext('2d'), tex };
}

// ---------------------------------------------------------------- building the world

function init() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#231d3d');
  scene.fog = new THREE.Fog('#231d3d', 52, 90);
  const camera = new THREE.PerspectiveCamera(31, W / H, 1, 200);
  camera.position.set(0, 34.5, 21.2); camera.lookAt(0, 0, 1.6);
  const hemi = new THREE.HemisphereLight('#fff6ec', '#7a6f98', 1.45); scene.add(hemi);
  const sun = new THREE.DirectionalLight('#ffe4c4', 2.9);
  sun.position.set(-14, 30, 16); sun.target.position.set(0, 0, 0);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -27, right: 27, top: 22, bottom: -22, near: 5, far: 80 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = 3;
  scene.add(sun, sun.target);

  const world = new THREE.Group(); scene.add(world);
  buildGround(world);
  buildBuilding(world);
  const parts = buildInside(world);

  // Steam over the hot spring, and sparkles: one cloud of glowing points.
  const N = 60, pg = new THREE.BufferGeometry(), pos = new Float32Array(N * 3);
  pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const steam = new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.9, map: glow(), transparent: true, opacity: 0.35, depthWrite: false, color: '#ffffff' }));
  steam.frustumCulled = false; scene.add(steam);

  // Little puffs of dust where people run.
  const D = 120, dg = new THREE.BufferGeometry(), dpos = new Float32Array(D * 3).fill(-99), dsize = new Float32Array(D);
  dg.setAttribute('position', new THREE.BufferAttribute(dpos, 3));
  const dust = new THREE.Points(dg, new THREE.PointsMaterial({ size: 0.55, map: glow(), transparent: true, opacity: 0.55, depthWrite: false, color: '#f3ead8' }));
  dust.frustumCulled = false; scene.add(dust);
  V = { scene, camera, sun, world, parts, steam, dust, dustI: 0, dustLife: new Float32Array(D), avatars: new Map(), animals: new Map(), t: 0, posterAt: 0, posterI: 0, holo: '', tv: '', home: camera.position.clone() };
  buildAnimals();
}

function buildGround(world) {
  // The block the HQ stands on, raised like a model on a table, and the street in front.
  const slab = new THREE.Mesh(new THREE.BoxGeometry(48, 1.2, 38), toon('#3a3456'));
  slab.position.set(0, -0.62, 1.5); slab.receiveShadow = true; world.add(slab);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(48, 38), new THREE.MeshLambertMaterial({ map: floorTexture('concrete') }));
  top.material.map = top.material.map.clone(); top.material.map.repeat.set(12, 9.5); top.material.map.needsUpdate = true;
  top.rotation.x = -Math.PI / 2; top.position.set(0, -0.015, 1.5); top.receiveShadow = true; world.add(top);
  // Grass beds round the building.
  for (const [x, z, w, d] of [[-19.5, -2, 7, 22], [19.5, -2, 7, 22], [0, -12.2, 32, 3.8]]) {
    const g = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshLambertMaterial({ map: floorTexture('grass').clone() }));
    g.material.map.repeat.set(w / 3, d / 3); g.material.map.needsUpdate = true; g.rotation.x = -Math.PI / 2; g.position.set(x, 0.005, z); g.receiveShadow = true; world.add(g);
  }
  // The road.
  const road = new THREE.Mesh(new THREE.PlaneGeometry(48, 6.2), new THREE.MeshLambertMaterial({ map: floorTexture('asphalt').clone() }));
  road.material.map.repeat.set(12, 1.6); road.material.map.needsUpdate = true; road.rotation.x = -Math.PI / 2; road.position.set(0, 0.01, 15.6); road.receiveShadow = true; world.add(road);
  for (let x = -22; x < 23; x += 3.2) box(1.6, 0.02, 0.16, '#f2e6a8', world, x, 0.03, 15.6, { cast: false });
  box(48, 0.18, 0.35, '#bfc6d2', world, 0, 0.09, 12.45, { cast: false });
  // Street lights, trees, parked cars, the neighbours.
  for (const x of [-17, -6.5, 6.5, 17]) place(world, 'city/streetlight.gltf', { x, z: 11.8, s: 2.8, ry: Math.PI });
  for (const x of [-21, -11.5, 11.5, 21]) TREES.push(place(world, 'nature/tree_default.glb', { x, z: 11.2, s: 2.4 }));
  for (const [x, z, s] of [[-20, -6, 2.6], [-18.6, 3, 2.2], [19.8, -7, 2.5], [18.4, 2, 2.3], [-21, -11.5, 2.8], [21.2, -11.8, 2.4], [-9, -12.6, 2.2], [8, -12.8, 2.5], [-2, -13, 2.0], [14, -12.3, 2.1]]) TREES.push(place(world, ['nature/tree_oak.glb', 'nature/tree_fat.glb', 'nature/tree_detailed.glb', 'nature/tree_pineRoundA.glb'][Math.abs(Math.round(x * z)) % 4], { x, z, s, ry: x * 0.7 }));
  for (const [x, z] of [[-17.8, -10.5], [17.4, -1], [-17.4, 6], [16.6, 7.5], [-4, -10.6], [4.8, -10.4]]) place(world, 'nature/plant_bushDetailed.glb', { x, z, s: 2.6 });
  for (const [path, x, ry] of [['city/car_taxi.gltf', -13, Math.PI / 2], ['city/car_hatchback.gltf', -4.4, Math.PI / 2], ['city/car_sedan.gltf', 9, -Math.PI / 2], ['city/car_stationwagon.gltf', 15.5, -Math.PI / 2]]) place(world, path, { x, z: 13.6, ry, s: 3.4 });
  place(world, 'city/building_C_withoutBase.gltf', { x: -21.5, z: -14.5, s: 3.6, ry: 0.0 });
  place(world, 'city/building_F_withoutBase.gltf', { x: 21.5, z: -14.8, s: 3.4 });
  place(world, 'city/firehydrant.gltf', { x: 3.2, z: 11.4, s: 3 });
  place(world, 'city/dumpster.gltf', { x: -17.4, z: -8, s: 3, ry: Math.PI / 2 });
  // Two cars that drive past.
  V_cars = [place(world, 'city/car_police.gltf', { x: -30, z: 17, ry: Math.PI / 2, s: 3.4 }), place(world, 'city/car_sedan.gltf', { x: 30, z: 14.4, ry: -Math.PI / 2, s: 3.4, tint: '#ffb86b' })];
}
let V_cars = [];
const TREES = [];

function buildBuilding(world) {
  // Floors, one per room.
  for (const r of ROOMS) {
    const w = r.x1 - r.x0, d = r.z1 - r.z0, t = floorTexture(r.floor).clone();
    const per = { wood: 3, tiles: 2.2, mats: 3, grass: 3, checker: 2.4 }[r.floor] || 3;
    t.repeat.set(w / per, d / per); t.needsUpdate = true;
    const f = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshLambertMaterial({ map: t }));
    f.rotation.x = -Math.PI / 2; f.position.set((r.x0 + r.x1) / 2, 0.02, (r.z0 + r.z1) / 2); f.receiveShadow = true; world.add(f);
  }
  // The building's base, a little proud of the ground.
  box(HALF_W * 2 + 0.6, 0.12, HALF_D * 2 + 0.6, '#5a5478', world, 0, -0.065, 0, { cast: false });
  // Walls, with a light top edge so the rooms read from above.
  for (const w of WALLS) {
    const dx = w.x1 - w.x0, dz = w.z1 - w.z0, outer = Math.abs(w.x0) > 14.6 || Math.abs(w.x1) > 14.6 || w.z0 < -8.9 || w.z1 > 8.9;
    box(dx, w.h, dz, outer ? '#a9b7d0' : '#c4cee0', world, (w.x0 + w.x1) / 2, w.h / 2, (w.z0 + w.z1) / 2);
    box(dx + 0.06, 0.07, dz + 0.06, '#eef2f8', world, (w.x0 + w.x1) / 2, w.h + 0.035, (w.z0 + w.z1) / 2, { cast: false });
  }
  // A lit sign over the front door.
  const sign = canvasPlane(4.2, 0.9, 512, 110);
  sign.x.fillStyle = '#2b2250'; sign.x.beginPath(); sign.x.roundRect(4, 4, 504, 102, 30); sign.x.fill();
  sign.x.font = '72px "Lilita One", system-ui'; sign.x.textAlign = 'center'; sign.x.textBaseline = 'middle'; sign.x.fillStyle = '#ffd75e'; sign.x.fillText('TILTYARD HQ', 256, 58);
  sign.tex.needsUpdate = true; sign.mesh.position.set(0, 1.15, 9.4); sign.mesh.rotation.x = -0.5; world.add(sign.mesh);
  for (const x of [-1.6, 1.6]) box(0.4, 0.62, 0.4, '#a9b7d0', world, x, 0.31, 9);
  // A doormat.
  box(2.4, 0.03, 1.2, '#7a4f2c', world, 0, 0.03, 8.2, { cast: false });
}

function buildInside(world) {
  const P = {};
  // ---- the lounge
  place(world, 'furniture/rug_oval_B.gltf', { x: TABLE.x, z: TABLE.z, s: 2.1, shadow: false });
  for (const sx of [-1, 1]) {
    place(world, 'furniture/couch_pillows.gltf', { x: sx * 3.2, z: -7.0, s: 0.74 });
    place(world, 'furniture/table_low.gltf', { x: sx * 3.2, z: -5.1, s: 0.55 });
    place(world, 'furniture/lamp_standing.gltf', { x: sx * 5.9, z: -7.9, s: 0.8 });
    place(world, 'furniture/pictureframe_large_A.gltf', { x: sx * 5.4, z: -8.84, s: 0.8, y: 1.4 });
    place(world, 'furniture/armchair_pillows.gltf', { x: sx * 5.55, z: 6.6, s: 0.62, ry: sx * -Math.PI * 0.8 + (sx > 0 ? 0 : 0) });
    place(world, sx < 0 ? 'furniture/cactus_medium_A.gltf' : 'furniture/cactus_medium_B.gltf', { x: sx * 6.3, z: 8.25, s: 0.9 });
    place(world, 'nature/pot_large.glb', { x: sx * 6.3, z: -8.25, s: 2.2 });
    place(world, 'nature/plant_bushDetailed.glb', { x: sx * 6.3, z: -8.25, y: 0.4, s: 2.3 });
    place(world, 'furniture/lamp_table.gltf', { x: sx * 3.6, z: -5.0, y: 0.27, s: 0.36 });
  }
  place(world, 'furniture/book_set.gltf', { x: -2.7, z: -5.1, y: 0.38, s: 0.5 });
  // The TV over the sofas, with a stand.
  place(world, 'furniture/cabinet_medium_decorated.gltf', { x: 0, z: -8.35, s: 0.7 });
  box(3.7, 2.05, 0.12, '#1b1d24', world, 0, 1.38, -8.78);
  const tv = canvasPlane(3.5, 1.9, 700, 380); tv.mesh.position.set(0, 1.38, -8.71); world.add(tv.mesh); P.tv = tv;
  // The game table: a round top with a screen set into it, like a map table.
  cyl(TABLE.r, TABLE.r - 0.06, 0.16, '#8a5a3a', world, TABLE.x, 0.82, TABLE.z, 56);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(TABLE.r, 0.06, 8, 64), toon('#6d4428')); rim.rotation.x = Math.PI / 2; rim.position.set(TABLE.x, 0.9, TABLE.z); rim.castShadow = true; world.add(rim);
  cyl(0.35, 0.6, 0.78, '#6d4428', world, TABLE.x, 0.39, TABLE.z, 20);
  const bezel = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 2.1), toon('#1b1d24')); bezel.rotation.x = -Math.PI / 2; bezel.position.set(TABLE.x, 0.915, TABLE.z); bezel.receiveShadow = true; world.add(bezel);
  const holo = canvasPlane(3.3, 1.9, 920, 530); holo.mesh.rotation.x = -Math.PI / 2; holo.mesh.position.set(TABLE.x, 0.925, TABLE.z); holo.mesh.renderOrder = 1; world.add(holo.mesh);
  // A soft light rising off the screen.
  const beam = new THREE.Mesh(new THREE.BoxGeometry(3.3, 1.2, 1.9, 1, 1, 1), new THREE.MeshBasicMaterial({ color: '#7fe8ff', transparent: true, opacity: 0.1, depthWrite: false, toneMapped: false, side: THREE.BackSide }));
  beam.position.set(TABLE.x, 1.55, TABLE.z); world.add(beam);
  const lens = new THREE.PointLight('#7fe8ff', 3, 6, 1.6); lens.position.set(TABLE.x, 2.2, TABLE.z); world.add(lens);
  P.holo = holo; P.beam = beam; P.lens = lens;
  // The ring round the table where you stand to be counted.
  const ring = new THREE.Mesh(new THREE.RingGeometry(TABLE.ring[0] + 0.15, TABLE.ring[0] + 0.3, 64), new THREE.MeshBasicMaterial({ color: '#ffd75e', transparent: true, opacity: 0.4, toneMapped: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.set(TABLE.x, 0.05, TABLE.z); world.add(ring); P.ring = ring;
  // The jukebox.
  box(0.55, 1.5, 1.1, '#8a3a5a', world, 6.58, 0.75, 1.6);
  const jl = box(0.08, 0.9, 0.8, '#ffd75e', world, 6.28, 0.95, 1.6, { mat: { emissive: '#ffb84a', emissiveIntensity: 0.7 }, cast: false }); P.juke = jl;
  cyl(0.28, 0.28, 0.1, '#ff8fc7', world, 6.58, 1.55, 1.6).rotation.z = Math.PI / 2;

  // ---- the locker room
  P.lockers = LOCKERS.map((L) => {
    const g = new THREE.Group(); g.position.set(L.x, 0, L.z); g.rotation.y = L.ry; world.add(g);
    box(0.82, 1.95, 0.6, '#7d8aa8', g, 0, 0.975, -0.04);
    const hinge = new THREE.Group(); hinge.position.set(-0.38, 0, 0.27); g.add(hinge);
    const door = box(0.76, 1.84, 0.05, '#93a2c2', hinge, 0.38, 0.98, 0);
    for (let i = 0; i < 4; i++) box(0.4, 0.03, 0.02, '#6b7896', hinge, 0.38, 1.6 - i * 0.07, 0.03, { cast: false });
    const plate = box(0.32, 0.12, 0.02, '#eef2f8', hinge, 0.38, 1.25, 0.035, { cast: false });
    box(0.05, 0.2, 0.04, '#d8dde8', hinge, 0.68, 1.0, 0.04);
    // Inside: a shelf and a hanger, seen when the door is open.
    box(0.7, 0.04, 0.5, '#5d6884', g, 0, 1.55, -0.05, { cast: false });
    box(0.5, 0.02, 0.02, '#c9ced8', g, 0, 1.4, 0.0, { cast: false });
    return { g, hinge, door, plate, open: 0, owner: null };
  });
  // The bench and the mirror.
  box(2.5, 0.1, 0.48, '#c9a27a', world, -11, 0.46, -4.7);
  for (const x of [-12.05, -9.95]) box(0.1, 0.42, 0.4, '#6b7280', world, x, 0.21, -4.7);
  box(0.08, 1.8, 1.3, '#c9a27a', world, -14.8, 1.2, -1.6);
  const mirror = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.6), new THREE.MeshStandardMaterial({ color: '#cfe6ff', metalness: 0.6, roughness: 0.1 }));
  mirror.rotation.y = Math.PI / 2; mirror.position.set(-14.75, 1.2, -1.6); world.add(mirror);
  // The combination safe.
  const safe = new THREE.Group(); safe.position.set(-8.3, 0, -6.35); world.add(safe);
  box(1.05, 1.0, 0.8, '#3c4a5c', safe, 0, 0.5, 0); box(0.95, 0.9, 0.04, '#4d5d73', safe, 0, 0.5, 0.41);
  const dial = new THREE.Group(); dial.position.set(0.15, 0.58, 0.45); safe.add(dial);
  const dm = cyl(0.17, 0.17, 0.06, '#d8dde8', dial, 0, 0, 0); dm.rotation.x = Math.PI / 2; box(0.03, 0.12, 0.03, '#e0263c', dial, 0, 0.1, 0.03);
  box(0.06, 0.28, 0.06, '#c9ced8', safe, -0.25, 0.5, 0.46);
  P.dial = dial;

  // ---- training
  const board = new THREE.Group(); board.position.set(-14.82, 1.25, 2.6); board.rotation.y = Math.PI / 2; world.add(board);
  box(2.2, 1.7, 0.08, '#2e3440', board, 0, 0, 0);
  ['#f5f0e6', '#e0263c', '#f5f0e6', '#e0263c'].forEach((col, i) => { const m = new THREE.Mesh(new THREE.CircleGeometry(0.7 - i * 0.17, 32), toon(col)); m.position.z = 0.05 + i * 0.005; board.add(m); });
  const mt = new THREE.Group(); mt.position.set(-9.4, 0, 2.55); world.add(mt);
  box(1.7, 0.8, 0.8, '#8a5a3a', mt, 0, 0.4, 0); box(1.8, 0.08, 0.9, '#c9a27a', mt, 0, 0.82, 0);
  box(1.6, 0.02, 0.7, '#3a7a5a', mt, 0, 0.87, 0, { cast: false });
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.09, 20), new THREE.MeshBasicMaterial({ color: '#111' })); hole.rotation.x = -Math.PI / 2; hole.position.y = 0.885; mt.add(hole);
  const marble = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 12), toon('#ffd75e')); marble.position.y = 0.95; marble.castShadow = true; mt.add(marble);
  P.marble = { g: mt, hole, marble };
  const bag = new THREE.Group(); bag.position.set(-12.6, 2.2, 6.3); world.add(bag);
  box(0.12, 2.3, 0.12, '#6b7280', world, -13.4, 1.15, 6.3); box(0.95, 0.1, 0.12, '#6b7280', world, -12.95, 2.3, 6.3);
  cyl(0.02, 0.02, 0.45, '#2e3440', bag, 0, -0.22, 0, 6);
  cyl(0.3, 0.3, 1.0, '#c0392b', bag, 0, -0.95, 0, 20); cyl(0.31, 0.31, 0.08, '#1b1d24', bag, 0, -0.55, 0, 20);
  P.bag = bag;
  const dart = new THREE.Group(); dart.position.set(-9.2, 0, 6.2); world.add(dart);
  box(0.12, 1.5, 0.12, '#6b7280', dart, 0, 0.75, -0.05);
  const df = new THREE.Group(); df.position.set(0, 1.55, 0.05); dart.add(df);
  ['#1b1d24', '#f5f0e6', '#1b1d24', '#3a9a4a', '#e0263c'].forEach((col, i) => { const m = new THREE.Mesh(new THREE.CircleGeometry(0.5 - i * 0.1, 32), toon(col)); m.position.z = i * 0.004; df.add(m); });
  P.dartboard = { g: df, darts: [] };
  place(world, 'furniture/shelf_B_small_decorated.gltf', { x: -14.3, z: 8.4, s: 0.7, ry: Math.PI / 2 });
  place(world, 'nature/pot_small.glb', { x: -7.6, z: 8.4, s: 2.6 }); place(world, 'nature/plant_flatTall.glb', { x: -7.6, z: 8.4, y: 0.5, s: 2.6 });

  // ---- the garden and its hot spring
  const spring = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshLambertMaterial({ color: '#4fb6d6', emissive: '#1f6f8f', emissiveIntensity: 0.3, transparent: true, opacity: 0.88 }));
  spring.scale.set(SPRING.rx, SPRING.rz, 1); spring.rotation.x = -Math.PI / 2; spring.position.set(SPRING.x, 0.05, SPRING.z); world.add(spring); P.spring = spring;
  const stoneGeo = new THREE.DodecahedronGeometry(0.32, 0);
  for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU, m = new THREE.Mesh(stoneGeo, toon(['#a8a29a', '#968f86', '#b8b2a8'][i % 3])); m.position.set(SPRING.x + Math.cos(a) * (SPRING.rx + 0.18), 0.08, SPRING.z + Math.sin(a) * (SPRING.rz + 0.16)); m.scale.set(1 + (i % 3) * 0.2, 0.55 + (i % 2) * 0.2, 0.9); m.rotation.set(i, i * 2, 0); m.castShadow = true; m.receiveShadow = true; world.add(m); }
  place(world, 'nature/lily_large.glb', { x: SPRING.x - 0.9, z: SPRING.z + 0.4, s: 2.2, y: 0.03 });
  place(world, 'nature/lily_small.glb', { x: SPRING.x + 1.1, z: SPRING.z - 0.5, s: 2.2, y: 0.03 });
  for (const [x, z, k] of [[14.1, -8.1, 'tree_default'], [8.0, -8.0, 'tree_fat'], [14.2, -1.0, 'tree_small']]) TREES.push(place(world, `nature/${k}.glb`, { x, z, s: 2.2 }));
  // The flower bed: flowers that grow as the garden is watered.
  box(2.2, 0.25, 0.7, '#8a5a3a', world, 9.5, 0.125, -8.55); box(2.1, 0.02, 0.6, '#5a3a22', world, 9.5, 0.26, -8.55, { cast: false });
  P.flowers = [];
  for (let i = 0; i < 7; i++) { const g = place(world, ['nature/flower_redA.glb', 'nature/flower_yellowA.glb', 'nature/flower_purpleA.glb'][i % 3], { x: 8.65 + i * 0.28, z: -8.55 + (i % 2 ? 0.15 : -0.12), y: 0.26, s: 2.6 }); P.flowers.push(g); }
  // The watering can.
  const can = new THREE.Group(); can.position.set(9.4, 0, -8.15); world.add(can);
  cyl(0.18, 0.2, 0.34, '#4da3ff', can, 0, 0.47, 0, 16); cyl(0.03, 0.03, 0.4, '#4da3ff', can, 0.25, 0.55, 0, 8).rotation.z = -0.9;
  P.can = can;
  box(0.48, 0.08, 1.6, '#c9a27a', world, 7.62, 0.46, -2.4); box(0.1, 0.5, 1.6, '#c9a27a', world, 7.42, 0.75, -2.4);
  place(world, 'nature/plant_bushLarge.glb', { x: 14.3, z: -4.5, s: 2.6 }); place(world, 'nature/flower_purpleB.glb', { x: 13.8, z: -3.2, s: 2.6 });
  place(world, 'nature/grass_large.glb', { x: 8.3, z: -5.2, s: 2.4 }); place(world, 'nature/mushroom_red.glb', { x: 13.7, z: -6.9, s: 2.4 });

  // ---- the snack bar
  box(3.6, 0.95, 0.65, '#8a5a3a', world, 10.0, 0.475, 1.68); box(3.7, 0.08, 0.75, '#f1e7d6', world, 10.0, 0.99, 1.68);
  box(2.6, 0.95, 0.65, '#6b7280', world, 13.7, 0.475, 0.47); box(2.7, 0.08, 0.72, '#e8edf3', world, 13.7, 0.99, 0.47);
  for (const i of [0, 1, 2]) place(world, 'restaurant/chair_stool.gltf', { x: 8.8 + i * 1.2, z: 2.4, s: 0.8 });
  // The coffee machine.
  const cm = new THREE.Group(); cm.position.set(13.6, 1.03, 0.45); world.add(cm);
  box(0.6, 0.7, 0.45, '#2e3440', cm, 0, 0.35, 0); box(0.5, 0.12, 0.12, '#c9ced8', cm, 0, 0.5, 0.26); box(0.3, 0.12, 0.02, '#3ddc97', cm, 0, 0.6, 0.235, { mat: { emissive: '#3ddc97', emissiveIntensity: 0.6 }, cast: false });
  const cup = cyl(0.08, 0.065, 0.14, '#f5f0e6', cm, 0, 0.08, 0.2, 12); const fill = cyl(0.072, 0.072, 0.01, '#6b3f20', cm, 0, 0.02, 0.2, 12);
  P.coffee = { cup, fill };
  place(world, 'restaurant/fridge_A_decorated.gltf', { x: 14.55, z: 5.4, s: 0.55, ry: -Math.PI / 2 });
  for (const [k, x] of [['jar_A_large', 12.8], ['jar_B_medium', 14.6], ['papertowel', 12.6]]) place(world, `restaurant/${k}.gltf`, { x, z: 0.45, y: 1.03, s: 0.5 });
  place(world, 'restaurant/food_burger.gltf', { x: 9.0, z: 1.65, y: 1.03, s: 0.32 }); place(world, 'restaurant/menu.gltf', { x: 11.2, z: 1.6, y: 1.03, s: 0.6 });
  cyl(0.5, 0.5, 0.06, '#f1e7d6', world, 11.6, 0.82, 7, 24); cyl(0.06, 0.25, 0.8, '#2e3440', world, 11.6, 0.4, 7, 12);
  for (const dx of [-1.3, 1.3]) place(world, 'furniture/chair_A_wood.gltf', { x: 11.6 + dx, z: 7, s: 0.62, ry: dx < 0 ? Math.PI / 2 : -Math.PI / 2 });
  place(world, 'furniture/cactus_small_A.gltf', { x: 11.6, z: 7, y: 0.85, s: 0.5 });
  place(world, 'nature/pot_small.glb', { x: 8, z: 8.4, s: 2.6 }); place(world, 'nature/plant_bush.glb', { x: 8, z: 8.4, y: 0.5, s: 2.4 });
  return P;
}

function buildAnimals() {
  const cat = new THREE.Group(); V.scene.add(cat);
  const catModel = place(cat, 'animals/cat.glb', { fit: 0.85, skinned: true, onload: (m, gl) => {
    const mixer = new THREE.AnimationMixer(m), acts = {};
    for (const clip of gl.animations) acts[clip.name.split('|').pop()] = mixer.clipAction(clip);
    V.animals.get('cat').mixer = mixer; V.animals.get('cat').acts = acts; V.animals.get('cat').now = null;
  } });
  V.animals.set('cat', { g: cat, model: catModel });
  const capy = new THREE.Group(); V.scene.add(capy);
  const inner = new THREE.Group(); capy.add(inner);
  place(inner, 'animals/capybara.glb', { fit: 1.25, ry: 0 });
  const orange = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), toon('#ff9a2e')); orange.position.set(0, 0.86, 0.38); orange.castShadow = true; inner.add(orange);
  const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), toon('#3a9a4a')); leaf.scale.set(1.4, 0.4, 0.8); leaf.position.set(0.04, 0.98, 0.38); inner.add(leaf);
  V.animals.set('capy', { g: capy, inner, orange: [orange, leaf] });
}

// ---------------------------------------------------------------- following the state

function syncAvatars(players, hub) {
  const seen = new Set();
  for (const p of players) {
    const h = hub.players[p.id]; if (!h) continue;
    seen.add(p.id);
    let e = V.avatars.get(p.id);
    if (!e) {
      const av = makeAvatar(p.look || {});
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.52, 32), new THREE.MeshBasicMaterial({ color: p.color, transparent: true, opacity: 0.85, toneMapped: false }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04;
      const g = new THREE.Group(); g.add(av.root, ring); V.scene.add(g);
      av.root.scale.setScalar(SCALE); ring.scale.setScalar(SCALE);
      const cup = new THREE.Group(); cup.position.set(0.06, -0.4, 0.08); av.parts.armR.add(cup);
      e = { av, ring, g, color: p.color, cup, cupKind: null, born: V.t, step: 0 };
      V.avatars.set(p.id, e);
      g.position.set(h.x, 0, h.z);
    }
    if (p.look && e.av.setLook(p.look)) { e.cup = new THREE.Group(); e.cup.position.set(0.06, -0.4, 0.08); e.av.parts.armR.add(e.cup); e.cupKind = null; }
    if (e.color !== p.color) { e.ring.material.color.set(p.color); e.color = p.color; }
    if (e.cupKind !== (h.holding || null)) {
      e.cup.clear(); e.cupKind = h.holding || null;
      if (h.holding === 'coffee') { cyl(0.07, 0.055, 0.13, '#f5f0e6', e.cup, 0, 0, 0, 12); cyl(0.062, 0.062, 0.01, '#6b3f20', e.cup, 0, 0.06, 0, 12); }
      if (h.holding === 'soda') { cyl(0.055, 0.055, 0.17, '#e0263c', e.cup, 0, 0, 0, 12); }
    }
  }
  for (const [id, e] of V.avatars) if (!seen.has(id)) { disposeAvatar(e.av); V.scene.remove(e.g); V.avatars.delete(id); }
}

function moveAvatars(hub, players, dt) {
  for (const p of players) {
    const e = V.avatars.get(p.id), h = hub.players[p.id]; if (!e || !h) continue;
    const a = animOf(hub, h);
    // Glide toward where the host says, so a second screen moves smoothly too.
    const k = Math.min(1, dt * 18);
    e.g.position.x += (h.x - e.g.position.x) * k; e.g.position.z += (h.z - e.g.position.z) * k;
    // Arriving: drop in with a bounce.
    const age = V.t - e.born, pop = age < 0.6 ? 1 + 2.70158 * Math.pow(age / 0.6 - 1, 3) + 1.70158 * Math.pow(age / 0.6 - 1, 2) : 1;
    e.av.root.scale.setScalar(SCALE * Math.max(0.01, pop));
    // Running kicks up a little dust.
    if (a.anim === 'walk' && (a.speed || 0) > 0.7) { e.step -= dt; if (e.step <= 0) { e.step = 0.16; puffAt(e.g.position.x, e.g.position.z); } }
    e.g.position.y += ((a.y || 0) - e.g.position.y) * k;
    const d = Math.atan2(Math.sin(h.ry - e.av.root.rotation.y), Math.cos(h.ry - e.av.root.rotation.y));
    e.av.root.rotation.y += d * Math.min(1, dt * 16);
    e.ring.visible = !h.act || h.act.kind !== 'sit';
    e.ring.material.opacity = 0.55 + 0.35 * Math.sin(V.t * 4 + p.color.length);
    e.av.update(dt, { ...a, mood: h.puff > 0.2 ? 'shock' : undefined, beat: (V.t * 2) % 1 });
  }
}

function moveAnimals(hub, dt) {
  for (const a of hub.animals) {
    const e = V.animals.get(a.id); if (!e) continue;
    const k = Math.min(1, dt * 10);
    e.g.position.x += (a.x - e.g.position.x) * k; e.g.position.z += (a.z - e.g.position.z) * k;
    const d = Math.atan2(Math.sin(a.ry - e.g.rotation.y), Math.cos(a.ry - e.g.rotation.y)); e.g.rotation.y += d * Math.min(1, dt * 8);
    if (a.kind === 'cat') {
      e.mixer?.update(dt);
      const want = a.anim === 'walk' ? (a.follow ? 'Gallop' in (e.acts || {}) ? 'Gallop' : 'Walk' : 'Walk') : a.anim === 'sit' && a.pet > 0 ? 'Yes' : 'Idle';
      if (e.acts && e.now !== want && e.acts[want]) { const next = e.acts[want]; next.reset().fadeIn(0.25).play(); e.acts[e.now]?.fadeOut(0.25); e.now = want; next.timeScale = want === 'Walk' ? 1.4 : 1; }
      e.g.scale.y += ((a.anim === 'sleep' ? 0.7 : 1) - e.g.scale.y) * k;
      e.g.position.y = a.anim === 'sleep' ? 0.12 : 0;
    } else {
      const walk = a.anim === 'walk', soak = a.anim === 'soak';
      e.inner.position.y += ((soak ? -0.42 : 0) - e.inner.position.y) * Math.min(1, dt * 3) + (walk ? Math.abs(Math.sin(V.t * 9)) * 0.025 : 0) - (walk ? 0.0125 : 0);
      e.inner.rotation.z = walk ? Math.sin(V.t * 9) * 0.06 : a.anim === 'happy' ? Math.sin(V.t * 6) * 0.1 : 0;
      e.inner.rotation.x = a.anim === 'happy' ? -0.15 : 0;
      for (const o of e.orange) o.visible = a.orange > 0;
    }
  }
}

function stationLooks(hub) {
  const P = V.parts;
  // Lockers: each belongs to a player; it opens while they change.
  const owners = {};
  for (const [id, h] of Object.entries(hub.players)) owners[h.locker ?? -1] = id;
  // Balls, bags, darts and dials follow whoever is using them.
  const using = (id) => Object.values(hub.players).find((h) => h.act?.kind === 'station' && h.act.id === id)?.act;
  const tilt = using('tilt');
  if (tilt) { P.marble.marble.position.set(tilt.ball.x * 0.75, 0.95 - (tilt.sink > 0 ? 0.08 : 0), tilt.ball.z * 0.3); P.marble.hole.position.set(tilt.hole.x * 0.75, 0.885, tilt.hole.z * 0.3); }
  const bag = using('shake');
  P.bag.rotation.x += (((bag?.swing || 0) * Math.sin(V.t * 9)) * 0.5 - P.bag.rotation.x) * 0.3;
  const tw = using('twist'); if (tw) P.dial.rotation.z = -(tw.val / 100) * TAU;
  const fl = using('flick');
  if (fl && fl.darts.length !== P.dartboard.darts.length) {
    for (const d of P.dartboard.darts) P.dartboard.g.remove(d);
    P.dartboard.darts = fl.darts.map((d) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.2, 6), toon('#ffd75e')); m.rotation.x = Math.PI / 2; m.position.set(d.x * 1.2, d.y * 1.2, 0.1); P.dartboard.g.add(m); return m; });
  }
  const cf = using('coffee'); P.coffee.fill.scale.y = 1; P.coffee.fill.position.y = 0.02 + Math.min(1, cf?.fill || 0) * 0.11; P.coffee.fill.visible = !!cf && cf.fill > 0.02;
  const wa = using('water'); P.can.rotation.z = wa ? -wa.pour * 0.9 : 0; P.can.position.y = wa ? 0.5 : 0;
  const bloom = hub.bloom;
  P.flowers.forEach((f, i) => { const s = 2.6 * clamp(bloom * 1.6 - i * 0.08, 0.15, 1); f.scale.setScalar(f.scale.x + (s - f.scale.x) * 0.05); });
  P.juke.material = toon('#ffd75e', { emissive: hub.party > 0 ? ['#ff5d8f', '#4da3ff', '#3ddc97', '#ffd75e'][Math.floor(V.t * 4) % 4] : '#ffb84a', emissiveIntensity: hub.party > 0 ? 1.2 : 0.6 });
  return owners;
}

function puffAt(x, z) {
  const i = V.dustI; V.dustI = (V.dustI + 1) % V.dustLife.length;
  V.dust.geometry.attributes.position.setXYZ(i, x + (Math.random() - 0.5) * 0.3, 0.12, z + (Math.random() - 0.5) * 0.3); V.dustLife[i] = 0.5;
}
function stepDust(dt) {
  const pos = V.dust.geometry.attributes.position;
  for (let i = 0; i < V.dustLife.length; i++) { if (V.dustLife[i] <= 0) continue; V.dustLife[i] -= dt; pos.setY(i, pos.getY(i) + dt * 0.6); if (V.dustLife[i] <= 0) pos.setXYZ(i, 0, -99, 0); }
  pos.needsUpdate = true;
}

// ---------------------------------------------------------------- screens in the world

function drawHolo(hub, games, players, t) {
  const T = hub.table, h = V.parts.holo, c = h.x, w = h.c.width, hh = h.c.height;
  const n = players.length, at = T.at.length;
  const key = `${T.phase}|${at}|${n}|${JSON.stringify(T.votes)}|${T.pick}|${Math.floor(t * (T.phase === 'spin' ? 10 : T.phase === 'chosen' ? 20 : 2))}`;
  if (key === V.holo) return; V.holo = key;
  c.clearRect(0, 0, w, hh);
  const cyan = '#7fe8ff';
  c.save();
  const bg = c.createLinearGradient(0, 0, 0, hh); bg.addColorStop(0, '#173a5c'); bg.addColorStop(1, '#0d1f36'); c.fillStyle = bg; c.fillRect(0, 0, w, hh);
  c.strokeStyle = 'rgba(127,232,255,.12)'; c.lineWidth = 2; for (let x = 0; x < w; x += 46) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, hh); c.stroke(); } for (let y = 0; y < hh; y += 46) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
  c.strokeStyle = cyan; c.lineWidth = 10; c.strokeRect(5, 5, w - 10, hh - 10);
  c.textAlign = 'center'; c.textBaseline = 'middle';
  const title = (s, y, size = 64, col = '#ffffff') => { c.font = `${size}px "Lilita One", system-ui`; c.fillStyle = col; c.fillText(s, w / 2, y); };
  const byId = (id) => games.find((g) => g.id === id);
  if (T.phase === 'gather') {
    title('PICK A GAME', 100, 92, '#ffd75e');
    title(n ? 'Gather round!' : 'Scan the code to join', 200, 60);
    // A seat for everyone, lit when they are here.
    players.forEach((p, i) => { const x = w / 2 + (i - (n - 1) / 2) * Math.min(100, 800 / Math.max(1, n)), y = 320, on = T.at.includes(p.id); c.globalAlpha = on ? 1 : 0.35; c.fillStyle = p.color; c.beginPath(); c.arc(x, y, 38, 0, TAU); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = on ? 6 : 2; c.stroke(); c.globalAlpha = 1; if (on) { c.fillStyle = '#14122b'; c.font = '40px "Lilita One"'; c.fillText('✓', x, y + 2); } });
    title(n ? `${at} of ${n} here` : '', 450, 58, at === n && n ? '#3ddc97' : cyan);
  } else if (T.phase === 'pick') {
    title('VOTE ON YOUR PHONE', 70, 52, '#ffd75e');
    const tally = {}; for (const id of Object.values(T.votes)) tally[id] = (tally[id] || 0) + 1;
    const list = Object.entries(tally).sort((a, b) => b[1] - a[1]).slice(0, 4);
    if (!list.length) title('Pick a game on your phone', 260, 48);
    list.forEach(([id, k], i) => { const g = byId(id), y = 150 + i * 88; c.fillStyle = 'rgba(127,232,255,.2)'; c.beginPath(); c.roundRect(80, y, w - 160, 72, 20); c.fill(); c.textAlign = 'left'; c.font = '44px "Lilita One"'; c.fillStyle = '#fff'; c.fillText(g?.name || id, 110, y + 38); c.textAlign = 'right'; c.fillStyle = '#ffd75e'; c.fillText('●'.repeat(k), w - 110, y + 38); c.textAlign = 'center'; });
    title(`${Object.keys(T.votes).length} of ${n} voted`, hh - 50, 36, cyan);
  } else if (T.phase === 'spin') {
    const id = T.tied[Math.floor(t * 10) % T.tied.length]; title('TIE! SPINNING…', 80, 56, '#ff8fc7'); title(byId(id)?.name || id, hh / 2 + 20, 96);
  } else if (T.phase === 'chosen') {
    const g = byId(T.pick);
    c.save(); c.beginPath(); c.roundRect(40, 40, w - 80, hh - 80, 30); c.clip(); try { poster(T.pick, c, w, hh, t); } catch { /* no poster */ } c.restore();
    c.fillStyle = 'rgba(10,10,30,.45)'; c.fillRect(40, hh - 190, w - 80, 150);
    title(g?.name || T.pick, hh - 115, 92, '#ffd75e');
  }
  c.restore();
  h.tex.needsUpdate = true;
}

function drawTv(games, t) {
  if (t - V.posterAt > 5) { V.posterAt = t; V.posterI = (V.posterI + 1) % Math.max(1, games.length); }
  const g = games[V.posterI]; if (!g) return;
  const key = `${g.id}|${Math.floor(t * 8)}`; if (key === V.tv) return; V.tv = key;
  const tv = V.parts.tv, c = tv.x, w = tv.c.width, h = tv.c.height;
  try { poster(g.id, c, w, h, t); } catch { c.fillStyle = '#123'; c.fillRect(0, 0, w, h); }
  c.fillStyle = 'rgba(10,8,26,.6)'; c.fillRect(0, h - 74, w, 74);
  c.font = '46px "Lilita One", system-ui'; c.fillStyle = '#fff'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(g.name, 24, h - 38);
  c.font = '600 22px Fredoka, system-ui'; c.fillStyle = 'rgba(255,255,255,.75)'; c.textAlign = 'right'; c.fillText('NOW SHOWING', w - 20, h - 38);
  tv.tex.needsUpdate = true;
}

// ---------------------------------------------------------------- the picture

export function drawHub(stage, c, hub, snap, t, opts = {}) {
  if (V === null) { try { init(); } catch (e) { V = false; console.warn('The HQ cannot draw in 3D:', e); } }
  if (!V) { c.fillStyle = '#231d3d'; c.fillRect(0, 0, W, H); return; }
  const dt = clamp(t - (V.last ?? t), 0, 0.1); V.last = t; V.t = t;
  const players = snap.players, games = opts.games || [];
  syncAvatars(players, hub);
  // Lockers belong to the players in seat order.
  V.parts.lockers.forEach((L, i) => {
    const p = players.find((q) => (q.idx ?? -1) === i) || null, h = p && hub.players[p.id];
    if (L.owner !== (p?.color || null)) { L.owner = p?.color || null; L.door.material = toon(p ? p.color : '#93a2c2'); }
    const want = h?.act?.kind === 'locker' ? 1.9 : 0; L.open += (want - L.open) * Math.min(1, dt * 6); L.hinge.rotation.y = -L.open;
  });
  moveAvatars(hub, players, dt);
  moveAnimals(hub, dt);
  stationLooks(hub);
  drawHolo(hub, games, players, t);
  drawTv(games, t);
  const T = hub.table;
  V.parts.beam.material.opacity = T.phase === 'gather' ? 0.05 : 0.1 + Math.sin(t * 6) * 0.03;
  V.parts.lens.intensity = T.phase === 'gather' ? 2 : 4 + Math.sin(t * 6);
  V.parts.ring.material.opacity = T.phase === 'gather' ? 0.25 + 0.25 * (0.5 + 0.5 * Math.sin(t * 3)) : 0.7;
  V.parts.ring.material.color.set(T.phase === 'gather' ? '#ffd75e' : '#3ddc97');
  // Steam.
  const pos = V.steam.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) { const k = (t * 0.25 + i / pos.count) % 1, a = i * 2.39; pos.setXYZ(i, SPRING.x + Math.cos(a) * SPRING.rx * 0.7 * ((i * 37) % 10) / 10, 0.2 + k * 2.2, SPRING.z + Math.sin(a) * SPRING.rz * 0.7 * ((i * 53) % 10) / 10); }
  pos.needsUpdate = true; V.steam.material.opacity = 0.25;
  stepDust(dt);
  // The world breathes: trees sway, the spring shimmers, the camera drifts a touch.
  TREES.forEach((tr, i) => { tr.rotation.z = Math.sin(t * 0.9 + i * 1.7) * 0.025; tr.rotation.x = Math.sin(t * 0.7 + i) * 0.015; });
  V.parts.spring.material.emissiveIntensity = 0.28 + Math.sin(t * 1.8) * 0.08;
  // When a game is chosen the camera leans in on the table, then settles back.
  const lean = V.focus ? 1 : T.phase === 'chosen' ? clamp(T.t / 0.8, 0, 1) * (1 - clamp((T.t - 2.3) / 0.5, 0, 1)) : 0;
  V.lean = (V.lean || 0) + (lean - (V.lean || 0)) * Math.min(1, dt * 4);
  const F = V.focus || { x: TABLE.x, z: TABLE.z, d: 15 };
  const hx = V.home.x + Math.sin(t * 0.11) * 0.35, hy = V.home.y + Math.sin(t * 0.07) * 0.2, hz = V.home.z;
  const fx = F.x, fy = F.d * 0.85, fz = F.z + F.d * 0.55, L = V.lean;
  V.camera.position.set(hx + (fx - hx) * L, hy + (fy - hy) * L, hz + (fz - hz) * L);
  V.camera.lookAt(Math.sin(t * 0.11) * 0.2 * (1 - L) + F.x * L, 0, 1.6 * (1 - L) + F.z * L);
  // Cars driving past.
  V_cars.forEach((car, i) => { const sp = 6, len = 70; car.position.x = i ? 35 - ((t * sp + 30) % len) : ((t * sp) % len) - 35; });
  show(stage, V.scene, V.camera);
  c.clearRect(0, 0, W, H);
  overlay(c, hub, snap, t, opts);
}
export function unmountHub() { hide(); }
export const hubCamera = () => V?.camera || null;
// For looking closely at one spot (the preview page uses it): null goes back to the whole HQ.
export function focusHub(x, z, d) { if (V) V.focus = x == null ? null : { x, z, d }; }

// ---------------------------------------------------------------- 2D over the top

function pill(c, x, y, str, bg, fg = '#14122b', size = 20) {
  c.font = `700 ${size}px Fredoka, ui-rounded, system-ui, sans-serif`;
  const w = c.measureText(str).width + size * 1.1, h = size * 1.6;
  c.fillStyle = bg; c.beginPath(); c.roundRect(x - w / 2, y - h / 2, w, h, h / 2); c.fill();
  c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(str, x, y + 1);
  return w;
}

function overlay(c, hub, snap, t, opts) {
  const cam = V.camera;
  // A soft dark edge, so the eye goes to the middle.
  if (!V.vig) { const g = c.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 1.05); g.addColorStop(0, 'rgba(15,10,35,0)'); g.addColorStop(1, 'rgba(15,10,35,.55)'); V.vig = g; }
  c.fillStyle = V.vig; c.fillRect(0, 0, W, H);
  // Names over heads; what each person could use; their training progress.
  for (const p of snap.players) {
    const h = hub.players[p.id], e = V.avatars.get(p.id); if (!h || !e) continue;
    const head = onStage(cam, e.g.position.x, e.g.position.y + 1.45 * SCALE + 0.45, e.g.position.z);
    if (!head.ok) continue;
    const dim = opts.pov && opts.pov !== p.id;
    c.globalAlpha = dim ? 0.6 : 1;
    pill(c, head.x, head.y, p.name + (p.id === snap.players[0]?.id ? ' ★' : ''), p.color, '#14122b', 19);
    if (!p.live) pill(c, head.x, head.y - 34, 'zzz', 'rgba(20,18,43,.8)', '#fff', 15);
    if (h.near && !h.act && h.still > 0.35) pill(c, head.x, head.y - 36, `${h.near.icon} ${h.near.label}`, 'rgba(20,18,43,.86)', '#fff', 16);
    if (h.act?.kind === 'locker') pill(c, head.x, head.y - 36, '👕 changing…', 'rgba(20,18,43,.86)', '#fff', 16);
    if (h.act?.kind === 'station') {
      const s = STATIONS.find((k) => k.id === h.act.id), goal = { aim: 5, tilt: 3, shake: 10, flick: 3, twist: 3, coffee: 1, soda: 1, water: 4 }[h.act.id];
      pill(c, head.x, head.y - 36, `${s.icon} ${s.verb}${goal ? ` · ${Math.min(h.act.n, goal)}/${goal}` : ''}${h.act.won ? ' ✓' : ''}`, h.act.won ? '#3ddc97' : 'rgba(20,18,43,.86)', h.act.won ? '#14122b' : '#fff', 16);
      if (h.act.id === 'aim') aimRange(c, h.act, p, t);
    }
    c.globalAlpha = 1;
  }
  // Effects: hearts, puffs, confetti, a new skill learned.
  for (const f of hub.fx) {
    const k = f.t / 3;
    if (f.kind === 'pop2d') { c.globalAlpha = 1 - k * 3; c.strokeStyle = '#ffd75e'; c.lineWidth = 6; c.beginPath(); c.arc(f.sx * W, f.sy * H, 40 + f.t * 220, 0, TAU); c.stroke(); c.globalAlpha = 1; continue; }
    const at = onStage(cam, f.x, 1.2 + f.t * 0.8, f.z); if (!at.ok) continue;
    c.globalAlpha = clamp(1.4 - k * 1.6, 0, 1);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    if (f.kind === 'hearts') { c.font = '34px system-ui'; for (let i = 0; i < 3; i++) c.fillText('❤️', at.x + Math.sin(f.t * 4 + i * 2) * 26 + (i - 1) * 22, at.y - f.t * 30 - i * 16); }
    else if (f.kind === 'puff') { if (f.t > 0.7) continue; const q = f.t / 0.7; c.globalAlpha = 1 - q; c.fillStyle = '#fff'; for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; c.beginPath(); c.arc(at.x + Math.cos(a) * (14 + q * 50), at.y + 30 + Math.sin(a) * (6 + q * 18), 12 * (1 - q * 0.7), 0, TAU); c.fill(); } }
    else if (f.kind === 'learned') { c.globalAlpha = clamp(3 - f.t, 0, 1); pill(c, at.x, at.y - 70 - f.t * 10, `${LEARN_ICON[f.k] || '⭐'} ${LEARN_NAME[f.k] || 'Skill'} learned!`, '#ffd75e', '#14122b', 24); }
    else if (f.kind === 'notes' || f.kind === 'sparkle' || f.kind === 'bloom' || f.kind === 'fizz') { c.font = '30px system-ui'; const ch = f.kind === 'notes' ? '🎵' : f.kind === 'bloom' ? '🌸' : f.kind === 'fizz' ? '💦' : '✨'; for (let i = 0; i < 4; i++) c.fillText(ch, at.x + Math.cos(i * 1.7 + f.t * 2) * 50, at.y - f.t * 40 - i * 12); }
    else if (f.kind === 'confetti' || f.kind === 'table') { for (let i = 0; i < 40; i++) { const a = i * 2.4, r = f.t * (160 + (i % 7) * 40); c.fillStyle = ['#ff5d5d', '#ffd75e', '#3ddc97', '#4da3ff', '#c77dff'][i % 5]; c.fillRect(at.x + Math.cos(a) * r, at.y - 60 + Math.sin(a) * r * 0.6 + f.t * f.t * 80, 10, 16); } }
    c.globalAlpha = 1;
  }
  // What the room is waiting for, at the top.
  const T = hub.table, n = snap.players.length, at = T.at.length;
  const line = !n ? 'Scan the code with your phone to join' : T.phase === 'gather' ? (at === n ? 'Everyone is here…' : `Gather round the table to pick a game · ${at}/${n}`) : T.phase === 'pick' ? (opts.mode === 'screen' ? 'Pick a game on the screen' : opts.mode === 'vip' ? `${opts.vipName || 'The VIP'} picks the game` : 'Vote on your phones!') : T.phase === 'spin' ? 'A tie! Spinning…' : 'Get ready!';
  c.globalAlpha = 0.95; pill(c, W / 2, 34, line, T.phase === 'gather' ? 'rgba(20,18,43,.82)' : '#ffd75e', T.phase === 'gather' ? '#fff' : '#14122b', 24); c.globalAlpha = 1;
}

// The aim range: targets for one player, over the whole screen, in their colour.
function aimRange(c, a, p, t) {
  for (const tg of a.targets) {
    const x = tg.x * W, y = tg.y * H, r = tg.r * H * (tg.t < 0.2 ? tg.t / 0.2 : 1) * (tg.t > 2.8 ? (3.2 - tg.t) / 0.4 : 1);
    ['#f5f0e6', p.color, '#f5f0e6', p.color].forEach((col, i) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, Math.max(0, r * (1 - i * 0.24)), 0, TAU); c.fill(); });
    c.strokeStyle = 'rgba(20,18,43,.6)'; c.lineWidth = 3; c.beginPath(); c.arc(x, y, Math.max(0, r), 0, TAU); c.stroke();
  }
  const x = clamp(p.x, -0.02, 1.02) * W, y = clamp(p.y, -0.02, 1.02) * H;
  c.strokeStyle = p.color; c.lineWidth = 5; c.beginPath(); c.arc(x, y, 22 + (a.shot > 0 ? 8 : 0), 0, TAU); c.moveTo(x - 36, y); c.lineTo(x - 12, y); c.moveTo(x + 12, y); c.lineTo(x + 36, y); c.moveTo(x, y - 36); c.lineTo(x, y - 12); c.moveTo(x, y + 12); c.lineTo(x, y + 36); c.stroke();
  c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, 4, 0, TAU); c.fill();
}
