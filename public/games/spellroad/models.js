// Spellroad's figures and props, built from simple shapes: mages, monsters, the cart, trees.
// Each figure is a group with a few moving parts (arms, staff, blades) and a `pose` function
// that sets them for the moment.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ELEMENTS } from './world.js';

const TAU = Math.PI * 2;
const col = new THREE.Color();
export const hex = (c) => new THREE.Color(c);
export function tone(c, k) { const o = new THREE.Color(c); return k < 0 ? o.multiplyScalar(1 + k) : o.lerp(new THREE.Color('#ffffff'), k); }

// One coloured piece of a figure, moved into place.
function part(geo, color, pos = [0, 0, 0], rot = [0, 0, 0], scl = 1) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  g.deleteAttribute('uv');
  const s = typeof scl === 'number' ? [scl, scl, scl] : scl;
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...s)));
  col.set(color);
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
export const join = (parts) => { const g = mergeGeometries(parts, false); g.computeVertexNormals(); return g; };
// Shapes that many figures share are built once (building them mid-fight would cost a frame).
const built = new Map();
const once = (key, make) => { let g = built.get(key); if (!g) { g = make(); built.set(key, g); } return g; };

const G = {
  sphere: (r, w = 10, h = 8) => new THREE.SphereGeometry(r, w, h),
  ico: (r, d = 0) => new THREE.IcosahedronGeometry(r, d),
  dode: (r) => new THREE.DodecahedronGeometry(r, 0),
  octa: (r) => new THREE.OctahedronGeometry(r, 0),
  cone: (r, h, n = 8) => new THREE.ConeGeometry(r, h, n),
  cyl: (a, b, h, n = 8) => new THREE.CylinderGeometry(a, b, h, n),
  box: (x, y, z) => new THREE.BoxGeometry(x, y, z),
  torus: (r, t, n = 12) => new THREE.TorusGeometry(r, t, 6, n),
  lathe: (pts, n = 12) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n),
};

export const solid = () => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
const glowMat = (c) => new THREE.MeshBasicMaterial({ color: c });
const mesh = (geo, mat, shadow = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; m.receiveShadow = false; return m; };

let glowTex = null;
export function glowTexture() {
  if (glowTex) return glowTex;
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const c = cv.getContext('2d'), g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(cv);
  return glowTex;
}
export function halo(color, size) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  s.scale.setScalar(size);
  return s;
}

// ---------------------------------------------------------------- the mage

// A robed figure in the player's colour: pointed hat, shadowed face with bright eyes, staff in hand.
// Faces +x. About 2.2 m to the tip of the hat.
export function makeMage(color) {
  const C = color, dark = tone(C, -0.38), darker = tone(C, -0.6), light = tone(C, 0.45);
  const g = new THREE.Group(), mat = solid();
  const body = mesh(join([
    part(G.lathe([[0, 0], [0.5, 0], [0.52, 0.1], [0.4, 0.5], [0.3, 0.86], [0.27, 1.12], [0, 1.12]], 12), C),
    part(G.torus(0.5, 0.055, 14), dark, [0, 0.07, 0], [Math.PI / 2, 0, 0]),                      // hem
    part(G.torus(0.315, 0.05, 12), '#3a2a1c', [0, 0.74, 0], [Math.PI / 2, 0, 0]),                // belt
    part(G.box(0.07, 0.11, 0.12), '#ffd75e', [0.33, 0.74, 0]),                                   // buckle
    part(G.box(0.05, 0.56, 0.2), dark, [0.33, 0.36, 0], [0, 0, 0.16]),                            // sash down the front
    part(G.sphere(0.4, 10, 6), dark, [0, 1.1, 0], [0, 0, 0], [0.86, 0.5, 1.02]),                  // mantle
    part(G.torus(0.2, 0.075, 10), light, [0.01, 1.22, 0], [Math.PI / 2, 0, 0]),                   // scarf
    part(G.box(0.07, 0.34, 0.15), light, [-0.2, 1.06, 0.12], [0, 0, -0.3]),                        // scarf tail
    part(G.sphere(0.235, 10, 8), '#17131f', [0.02, 1.4, 0]),                                      // the face, in shadow
    part(G.sphere(0.27, 10, 8), darker, [-0.05, 1.42, 0], [0, 0, 0], [1, 1.02, 1.04]),            // hood behind it
    part(G.cyl(0.5, 0.54, 0.05, 12), C, [0, 1.58, 0], [0, 0, 0.08]),                              // hat brim
    part(G.cyl(0.14, 0.3, 0.5, 10), C, [-0.02, 1.83, 0], [0, 0, 0.1]),                            // hat
    part(G.cone(0.145, 0.46, 10), C, [-0.12, 2.24, 0], [0, 0, 0.42]),                             // its bent tip
    part(G.torus(0.3, 0.04, 12), '#ffd75e', [0.0, 1.63, 0], [Math.PI / 2, 0.08, 0]),              // hat band
  ]), mat);
  g.add(body);

  const eyes = new THREE.Group();
  for (const z of [-0.085, 0.085]) { const e = mesh(G.sphere(0.04, 6, 5), glowMat('#fff6c8'), false); e.position.set(0.225, 1.41, z); eyes.add(e); }
  g.add(eyes);

  // Arms hang from the shoulders and swing from there.
  const sleeve = () => join([part(G.cyl(0.085, 0.13, 0.5, 8), C, [0, -0.25, 0]), part(G.sphere(0.075, 6, 5), '#e9c9a6', [0, -0.53, 0])]);
  const armL = mesh(sleeve(), mat); armL.position.set(0.02, 1.08, -0.33); g.add(armL);
  const armR = mesh(sleeve(), mat); armR.position.set(0.02, 1.08, 0.33); g.add(armR);

  const staff = new THREE.Group();
  staff.add(mesh(join([
    part(G.cyl(0.035, 0.045, 1.75, 6), '#6b4a2a', [0, 0.35, 0]),
    part(G.torus(0.13, 0.03, 8), '#8a6236', [0, 1.3, 0], [0, 0.4, 0]),
    part(G.cone(0.05, 0.16, 5), '#8a6236', [0, 1.47, 0]),
  ]), mat));
  const orbMat = glowMat('#ffffff');
  const orb = mesh(G.ico(0.1, 1), orbMat, false); orb.position.y = 1.3; staff.add(orb);
  const orbGlow = halo('#ffffff', 0.9); orbGlow.position.y = 1.3; staff.add(orbGlow);
  staff.position.set(0, -0.5, 0);
  armR.add(staff);

  // Things that come and go: a stone ward, a block of ice, the ring that says who this is.
  const ward = new THREE.Mesh(G.ico(1.0, 1), new THREE.MeshBasicMaterial({ color: ELEMENTS.stone.color, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, wireframe: false }));
  ward.position.y = 1; ward.visible = false; g.add(ward);
  const ice = new THREE.Mesh(G.box(1.1, 2.3, 1.1), new THREE.MeshLambertMaterial({ color: '#bfeaff', transparent: true, opacity: 0.55, flatShading: true, emissive: '#3a7fb0', emissiveIntensity: 0.4 }));
  ice.position.y = 1.15; ice.rotation.y = 0.5; ice.visible = false; g.add(ice);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.78, 28), new THREE.MeshBasicMaterial({ color: C, transparent: true, opacity: 0.85, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04; g.add(ring);

  g.userData = { mat, body, eyes, armL, armR, staff, orb, orbMat, orbGlow, ward, ice, ring };
  return g;
}

// h: the hero's state. t: time. Sets the whole figure for this moment.
export function poseMage(g, h, t, mine) {
  const u = g.userData;
  const downed = h.down > 0, frozen = h.frozen > 0;
  g.visible = true;
  u.ring.scale.setScalar(mine ? 1.25 + 0.08 * Math.sin(t * 5) : 1);
  u.ring.rotation.z = t * 0.6;
  u.ice.visible = frozen; u.ward.visible = h.shield > 0 && !downed;
  if (u.ward.visible) { u.ward.rotation.y = t * 0.8; u.ward.material.opacity = 0.2 + 0.1 * Math.sin(t * 6); }
  u.eyes.visible = !downed;

  const walk = h.moving && !frozen ? Math.sin(h.walk * 11) : 0;
  u.body.position.y = downed ? 0 : Math.abs(walk) * 0.07 + (h.moving ? 0 : Math.sin(t * 2 + h.x) * 0.015);
  u.body.rotation.z = h.moving ? -0.1 : 0;            // lean into the walk
  u.body.rotation.x = walk * 0.05;
  u.eyes.position.y = u.body.position.y;

  // The staff arm: thrust forward for a cast, straight up for a ward, otherwise carried.
  const k = h.cast > 0 ? Math.sin(Math.min(1, h.cast / 0.3) * Math.PI) : 0;
  let ar = 0.25 + walk * 0.35, al = -walk * 0.5, staffTilt = -0.25;
  if (h.cast > 0 && h.castKind === 'self') { ar = Math.PI * 0.98 * k + 0.25 * (1 - k); staffTilt = -0.25 * (1 - k); }
  else if (h.cast > 0) { ar = 1.5 * k + 0.25 * (1 - k); staffTilt = -0.25 - 1.2 * k; al = 0.9 * k; }
  u.armR.rotation.z = ar; u.armL.rotation.z = al;
  u.staff.rotation.z = -ar + staffTilt;          // the staff stays upright in the hand, tipping forward to cast

  // The orb wears the colour of whatever is queued.
  const q = h.q || [];
  const c = q.length ? ELEMENTS[q[q.length - 1]].color : '#fff3d0';
  u.orbMat.color.set(c); u.orbGlow.material.color.set(c);
  u.orbGlow.scale.setScalar(0.7 + q.length * 0.45 + 0.15 * Math.sin(t * 9) + k * 1.4);

  if (downed) { g.rotation.z = Math.PI / 2 * 0.93; g.position.y = 0.3; }
  else { g.rotation.z = 0; g.position.y = 0; }
  const flash = h.hurt > 0.12 ? 0.9 : 0;
  u.mat.emissive.setScalar(flash);
  u.mat.opacity = 1;
}

// ---------------------------------------------------------------- monsters

export function makeMonster(type) {
  const g = new THREE.Group(), mat = solid(), u = { mat, type };
  if (type === 'thornling') {
    const bark = '#6f5a35', leaf = '#6fa03c';
    g.add(u.body = mesh(once('thornling', () => join([
      part(G.ico(0.36, 1), leaf, [0, 0.46, 0], [0, 0, 0], [1.05, 0.92, 1]),
      part(G.sphere(0.24, 8, 6), '#a8cc5a', [0.14, 0.38, 0], [0, 0, 0], [0.8, 0.8, 0.9]),
      ...[-0.5, 0, 0.5].flatMap((z, i) => [part(G.cone(0.07, 0.34, 5), bark, [-0.14 - 0.06 * (i === 1), 0.78 - 0.04 * Math.abs(z) * 2, z * 0.42], [0, 0, 0.5 + 0.2 * (i === 1)])]),
      part(G.cone(0.07, 0.3, 5), bark, [-0.32, 0.56, 0.12], [0, 0, 1.2]), part(G.cone(0.07, 0.3, 5), bark, [-0.32, 0.56, -0.12], [0, 0, 1.2]),
      part(G.cone(0.1, 0.34, 4), '#8fc04a', [0.02, 0.82, 0.27], [0.7, 0, -0.2]), part(G.cone(0.1, 0.34, 4), '#8fc04a', [0.02, 0.82, -0.27], [-0.7, 0, -0.2]),   // leaf ears
      part(G.sphere(0.085, 6, 5), '#ffe14a', [0.3, 0.55, 0.13]), part(G.sphere(0.085, 6, 5), '#ffe14a', [0.3, 0.55, -0.13]),
      part(G.sphere(0.04, 5, 4), '#201505', [0.37, 0.55, 0.13]), part(G.sphere(0.04, 5, 4), '#201505', [0.37, 0.55, -0.13]),
      part(G.box(0.05, 0.03, 0.2), '#201505', [0.33, 0.36, 0]),
      part(G.cyl(0.05, 0.07, 0.22, 5), bark, [0.03, 0.1, 0.16]), part(G.cyl(0.05, 0.07, 0.22, 5), bark, [0.03, 0.1, -0.16]),
    ])), mat));
    const arm = () => once('thornling-arm', () => join([part(G.cyl(0.035, 0.035, 0.36, 5), bark, [0.14, 0, 0], [0, 0, Math.PI / 2]), part(G.cone(0.05, 0.16, 4), '#e8e0c0', [0.38, 0, 0], [0, 0, -Math.PI / 2])]));
    u.armL = mesh(arm(), mat); u.armL.position.set(0.12, 0.42, -0.3); g.add(u.armL);
    u.armR = mesh(arm(), mat); u.armR.position.set(0.12, 0.42, 0.3); g.add(u.armR);
    u.height = 1.0;
  } else if (type === 'brute') {
    const hide = '#5f7a55', moss = '#7da048', rock = '#8a8f93';
    g.add(u.body = mesh(once('brute', () => join([
      part(G.dode(0.92), hide, [0, 1.32, 0], [0.3, 0.2, 0], [1.02, 1.1, 0.96]),
      part(G.sphere(0.62, 8, 6), '#8ea27a', [0.36, 1.12, 0], [0, 0, 0], [0.7, 0.86, 0.9]),             // belly
      part(G.ico(0.4, 0), hide, [0.3, 2.2, 0], [0.2, 0.4, 0]),                                         // head
      part(G.box(0.3, 0.16, 0.5), '#4a6042', [0.5, 2.04, 0]),                                          // jaw
      part(G.cone(0.06, 0.24, 5), '#f1ead0', [0.6, 2.18, 0.17]), part(G.cone(0.06, 0.24, 5), '#f1ead0', [0.6, 2.18, -0.17]),   // tusks
      part(G.sphere(0.06, 5, 4), '#ffb03a', [0.62, 2.32, 0.14]), part(G.sphere(0.06, 5, 4), '#ffb03a', [0.62, 2.32, -0.14]),
      part(G.box(0.1, 0.07, 0.46), '#3d4f37', [0.6, 2.42, 0]),                                         // brow
      part(G.cone(0.34, 0.4, 6), moss, [-0.2, 2.16, 0.5]), part(G.cone(0.3, 0.36, 6), moss, [-0.25, 2.14, -0.5]), part(G.cone(0.26, 0.3, 6), moss, [-0.5, 1.9, 0]),
      part(G.cyl(0.3, 0.36, 0.7, 7), '#4a6042', [0, 0.35, 0.4]), part(G.cyl(0.3, 0.36, 0.7, 7), '#4a6042', [0, 0.35, -0.4]),
    ])), mat));
    const arm = () => once('brute-arm', () => join([part(G.cyl(0.22, 0.28, 1.0, 7), hide, [0, -0.5, 0]), part(G.ico(0.42, 0), rock, [0, -1.15, 0], [0.4, 0.3, 0])]));
    u.armL = mesh(arm(), mat); u.armL.position.set(0.05, 1.9, -1.0); g.add(u.armL);
    u.armR = mesh(arm(), mat); u.armR.position.set(0.05, 1.9, 1.0); g.add(u.armR);
    u.height = 2.8;
  } else if (type === 'wisp') {
    const core = mesh(G.octa(0.3), glowMat('#e6fbff'), false); core.position.y = 1.35; g.add(core);
    const shell = new THREE.Mesh(G.ico(0.46, 0), new THREE.MeshLambertMaterial({ color: '#8fdcff', transparent: true, opacity: 0.5, flatShading: true, emissive: '#2f7fb8', emissiveIntensity: 0.7 }));
    shell.position.y = 1.35; shell.castShadow = true; g.add(shell);
    u.spin = new THREE.Group(); u.spin.position.y = 1.35; g.add(u.spin);
    for (let i = 0; i < 5; i++) { const s = mesh(once('shard', () => part(G.octa(0.16), '#c9f1ff', [0, 0, 0], [0, 0, 0], [0.5, 1.5, 0.5])), mat); const a = (i / 5) * TAU; s.position.set(Math.cos(a) * 0.72, Math.sin(i * 2) * 0.2, Math.sin(a) * 0.72); s.rotation.set(a, a * 2, 0.4); u.spin.add(s); }
    u.glow = halo('#8fdcff', 2.6); u.glow.position.y = 1.35; g.add(u.glow);
    u.core = core; u.shell = shell; u.height = 2.1;
  } else {
    // Old Cairn: a heap of boulders that got up and walked.
    const rock = '#868b8e', dark = '#5d6266', moss = '#6f9442';
    g.add(u.body = mesh(join([
      part(G.ico(1.5, 0), rock, [0, 1.15, 0], [0.3, 0.5, 0.1], [1.2, 0.86, 1.1]),
      part(G.ico(1.25, 0), dark, [0.05, 2.7, 0], [0.9, 0.2, 0.4], [1.05, 1, 1.15]),
      part(G.dode(0.62), rock, [0.35, 4.0, 0], [0.2, 0.3, 0]),
      part(G.box(0.3, 0.2, 0.7), dark, [0.72, 3.78, 0]),
      part(G.sphere(0.8, 7, 5), moss, [-0.5, 3.5, 0.3], [0, 0, 0], [1, 0.3, 1]), part(G.sphere(0.6, 7, 5), moss, [-0.3, 1.9, -1.1], [0, 0, 0], [1, 0.3, 1]), part(G.sphere(0.5, 7, 5), moss, [0.2, 4.55, 0], [0, 0, 0], [1, 0.35, 1]),
      ...[-1, 1].flatMap((sgn) => [                                                                 // antlers of dead wood
        part(G.cyl(0.05, 0.09, 1.1, 5), '#4a3a2a', [0.1, 4.9, sgn * 0.5], [sgn * 0.6, 0, -0.1]),
        part(G.cyl(0.035, 0.05, 0.6, 5), '#4a3a2a', [0.1, 5.25, sgn * 0.95], [sgn * 1.3, 0, 0]),
        part(G.cyl(0.035, 0.05, 0.5, 5), '#4a3a2a', [0.3, 5.1, sgn * 0.6], [sgn * 0.2, 0, -0.8]),
      ]),
      part(G.ico(0.7, 0), dark, [0, 0.45, 0.85], [0.5, 0, 0]), part(G.ico(0.7, 0), dark, [0, 0.45, -0.85], [0.2, 0.7, 0]),
    ]), mat));
    u.runeMat = glowMat('#ff7a2d');
    const runes = new THREE.Group();
    for (const z of [-0.2, 0.2]) { const e = mesh(G.sphere(0.1, 6, 5), u.runeMat, false); e.position.set(0.9, 4.05, z); runes.add(e); }
    for (let i = 0; i < 3; i++) { const r = mesh(G.box(0.06, 0.5 - i * 0.1, 0.12), u.runeMat, false); r.position.set(1.28, 2.9 - i * 0.05, (i - 1) * 0.36); r.rotation.z = -0.2; runes.add(r); }
    g.add(runes);
    const arm = () => join([part(G.ico(0.55, 0), rock, [0, -0.5, 0]), part(G.ico(0.5, 0), dark, [0.1, -1.4, 0], [0.5, 0, 0]), part(G.ico(0.78, 0), rock, [0.2, -2.3, 0], [0.2, 0.6, 0])]);
    u.armL = mesh(arm(), mat); u.armL.position.set(0.1, 3.3, -1.75); g.add(u.armL);
    u.armR = mesh(arm(), mat); u.armR.position.set(0.1, 3.3, 1.75); g.add(u.armR);
    u.ward = new THREE.Mesh(G.ico(3.6, 2), new THREE.MeshBasicMaterial({ color: '#ff7a2d', transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    u.ward.position.y = 2.5; g.add(u.ward);
    u.glow = halo('#ff7a2d', 5); u.glow.position.set(1.2, 2.9, 0); g.add(u.glow);
    u.height = 5.6;
  }
  u.ice = new THREE.Mesh(G.ico(type === 'brute' ? 1.5 : 0.75, 0), new THREE.MeshLambertMaterial({ color: '#bfeaff', transparent: true, opacity: 0.5, flatShading: true, emissive: '#3a7fb0', emissiveIntensity: 0.4 }));
  u.ice.position.y = type === 'brute' ? 1.3 : type === 'wisp' ? 1.35 : 0.5; u.ice.visible = false; g.add(u.ice);
  g.userData = u;
  return g;
}

export function poseMonster(g, e, t) {
  const u = g.userData, still = e.frozen > 0 || e.stun > 0 ? 0 : 1, winding = e.st === 'wind';
  const rise = e.born > 0 ? 1 - e.born / (e.type === 'cairn' ? 1.2 : 0.6) : 1;      // coming up out of the ground
  g.scale.setScalar(0.3 + 0.7 * rise);
  u.ice.visible = e.frozen > 0;
  u.mat.emissive.setScalar(e.hurt > 0 ? 0.9 : 0);
  if (e.burn > 0 && e.hurt <= 0) u.mat.emissive.setRGB(0.35, 0.1, 0);
  const ph = t * 9 + e.id;
  if (e.type === 'thornling') {
    const hop = still * Math.abs(Math.sin(ph)) * 0.22;
    g.position.y = hop - (1 - rise) * 0.6;
    u.body.rotation.z = winding ? 0.5 : -0.12 * still;
    u.armL.rotation.y = 0.5 + Math.sin(ph) * 0.5 * still - (winding ? 1.1 : 0); u.armR.rotation.y = -0.5 - Math.sin(ph) * 0.5 * still + (winding ? 1.1 : 0);
  } else if (e.type === 'brute') {
    const sway = Math.sin(t * 3.4 + e.id) * still;
    g.position.y = -(1 - rise) * 1.6;
    u.body.rotation.x = sway * 0.07;
    const lift = winding ? Math.min(1, 1 - e.tm / 0.9) : 0;
    u.armL.rotation.z = sway * 0.35 + lift * 2.6; u.armR.rotation.z = -sway * 0.35 + lift * 2.6;
    if (e.st === 'rec') { u.armL.rotation.z = u.armR.rotation.z = -0.3; }
  } else if (e.type === 'wisp') {
    g.position.y = Math.sin(t * 2.2 + e.id) * 0.18 * still - (1 - rise);
    u.spin.rotation.y = t * 2.4 * still + e.id; u.spin.rotation.x = Math.sin(t + e.id) * 0.3;
    u.shell.rotation.y = -t; u.core.rotation.y = t * 3;
    u.glow.scale.setScalar(2.4 + (winding ? 2.2 * (1 - e.tm / 0.5) : 0.3 * Math.sin(t * 6)));
  } else {
    const sway = Math.sin(t * 1.8) * still, stagger = e.stagger > 0 && e.ward <= 0;
    g.position.y = -(1 - rise) * 4;
    u.body.rotation.x = sway * 0.03; u.body.rotation.z = stagger ? -0.22 : 0;
    let l = sway * 0.2, r = -sway * 0.2;
    if (winding && e.act === 'slam') l = r = 2.7 * Math.min(1, 1 - e.tm / 1.0);
    else if (winding && e.act === 'volley') r = 2.9;
    else if (winding && e.act === 'summon') { l = 1.3; r = 1.3; }
    else if (e.st === 'dash' || (winding && e.act === 'charge')) { l = r = 1.5; u.body.rotation.z = -0.3; }
    else if (stagger) l = r = -0.25;
    u.armL.rotation.z = l; u.armR.rotation.z = r;
    const wc = ELEMENTS[e.wardEl]?.color || '#ff7a2d';
    u.ward.visible = e.ward > 0;
    u.ward.material.color.set(wc); u.ward.material.opacity = 0.05 + 0.1 * e.ward + 0.03 * Math.sin(t * 5);
    u.ward.rotation.y = t * 0.5; u.ward.scale.setScalar(0.9 + 0.1 * e.ward);
    u.runeMat.color.set(e.ward > 0 ? wc : stagger ? '#555a60' : '#ffd08a');
    u.glow.material.color.set(wc); u.glow.scale.setScalar(e.ward > 0 ? 3 + 0.5 * Math.sin(t * 4) : 1.5);
  }
}

// ---------------------------------------------------------------- props

export function makeCart() {
  const g = new THREE.Group(), mat = solid(), u = { mat, wheels: [] };
  g.add(mesh(join([
    part(G.box(2.5, 0.16, 1.45), '#8a5a2c', [0, 0.72, 0]),
    part(G.box(2.5, 0.5, 0.1), '#a06a34', [0, 1.02, 0.7]), part(G.box(2.5, 0.5, 0.1), '#a06a34', [0, 1.02, -0.7]),
    part(G.box(0.1, 0.5, 1.45), '#a06a34', [-1.2, 1.02, 0]), part(G.box(0.1, 0.5, 1.45), '#a06a34', [1.2, 1.02, 0]),
    part(G.cyl(0.78, 0.78, 2.3, 10, 1), '#f1e7cf', [0, 1.3, 0], [0, 0, Math.PI / 2], [1, 1, 0.9]),      // the canvas cover
    part(G.cyl(0.05, 0.05, 1.7, 5), '#6b4a2a', [1.75, 0.72, 0.3], [0, 0, Math.PI / 2]), part(G.cyl(0.05, 0.05, 1.7, 5), '#6b4a2a', [1.75, 0.72, -0.3], [0, 0, Math.PI / 2]),   // shafts
    part(G.cyl(0.04, 0.04, 1.5, 5), '#3a2a1c', [1.3, 1.95, 0]),                                          // lantern pole
    part(G.box(0.26, 0.06, 0.26), '#3a2a1c', [1.3, 2.72, 0]),
    part(G.sphere(0.5, 7, 5), '#c98a3a', [-0.5, 1.15, 0.2], [0, 0, 0], [1, 0.6, 1]), part(G.box(0.5, 0.4, 0.5), '#7a4a22', [0.5, 1.0, -0.3]),
  ]), mat));
  for (const [x, z] of [[-0.8, 0.8], [0.8, 0.8], [-0.8, -0.8], [0.8, -0.8]]) {
    const w = mesh(join([part(G.cyl(0.5, 0.5, 0.12, 12), '#5c3a1c', [0, 0, 0], [Math.PI / 2, 0, 0]), part(G.box(0.9, 0.08, 0.14), '#8a5a2c'), part(G.box(0.08, 0.9, 0.14), '#8a5a2c'), part(G.cyl(0.1, 0.1, 0.2, 6), '#3a2a1c', [0, 0, 0], [Math.PI / 2, 0, 0])]), mat);
    w.position.set(x, 0.5, z); g.add(w); u.wheels.push(w);
  }
  const lamp = mesh(G.sphere(0.16, 8, 6), glowMat('#ffd98a'), false); lamp.position.set(1.3, 2.5, 0); g.add(lamp);
  u.glow = halo('#ffc86a', 4); u.glow.position.set(1.3, 2.5, 0); g.add(u.glow);
  u.light = new THREE.PointLight('#ffc86a', 30, 14, 1.6); u.light.position.set(1.3, 2.6, 0); g.add(u.light);
  g.userData = u;
  return g;
}

export function makeStone(el) {
  const g = new THREE.Group(), mat = solid(), c = ELEMENTS[el].color;
  g.add(mesh(join([
    part(G.cyl(0.55, 0.8, 3.4, 6), '#8d9296', [0, 1.7, 0], [0, 0.4, 0.04]),
    part(G.cone(0.56, 0.5, 6), '#7b8084', [0.02, 3.6, 0], [0, 0.4, 0]),
    part(G.ico(0.5, 0), '#74797d', [0.7, 0.3, 0.4]), part(G.ico(0.38, 0), '#8d9296', [-0.6, 0.22, -0.5]),
    part(G.sphere(0.5, 6, 4), '#6f9442', [-0.2, 3.3, 0.2], [0, 0, 0], [1, 0.3, 1]),
  ]), mat));
  const u = { mat, runeMat: glowMat(c), el };
  for (let i = 0; i < 4; i++) { const r = mesh(G.box(0.08, 0.34, 0.3 - (i % 2) * 0.12), u.runeMat, false); r.position.set(0.62 - i * 0.02, 0.9 + i * 0.6, (i % 2 ? 0.08 : -0.08)); g.add(r); }
  u.glow = halo(c, 3); u.glow.position.y = 2.2; g.add(u.glow);
  u.beam = new THREE.Mesh(G.cyl(0.35, 0.5, 30, 8, 1), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
  u.beam.position.y = 18; u.beam.visible = false; g.add(u.beam);
  u.circle = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.75, 40), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.5, depthWrite: false }));
  u.circle.rotation.x = -Math.PI / 2; u.circle.position.y = 0.05; g.add(u.circle);
  g.userData = u;
  return g;
}

export function makeChest() {
  const g = new THREE.Group(), mat = solid();
  g.add(mesh(join([part(G.box(1.1, 0.6, 0.8), '#7a4a22', [0, 0.3, 0]), part(G.box(1.14, 0.1, 0.84), '#ffd75e', [0, 0.52, 0]), part(G.box(0.16, 0.26, 0.06), '#ffd75e', [0, 0.42, 0.42])]), mat));
  const lid = mesh(join([part(G.cyl(0.4, 0.4, 1.1, 8, 1, false, 0, Math.PI), '#8f5a2a', [0, 0, 0.4], [0, 0, Math.PI / 2]), part(G.box(1.14, 0.08, 0.1), '#ffd75e', [0, 0.02, 0.78])]), mat);
  lid.position.set(0, 0.6, -0.4); g.add(lid);
  const glow = halo('#ffd75e', 3); glow.position.y = 0.8; g.add(glow);
  g.userData = { lid, glow };
  return g;
}

// Trees and rocks, one geometry per kind, to be drawn many times over.
export function sceneryGeometry(kind) {
  if (kind === 'pine') return join([part(G.cyl(0.16, 0.24, 1.2, 6), '#6b4a2a', [0, 0.6, 0]), part(G.cone(1.25, 1.7, 7), '#2f6b3a', [0, 1.7, 0]), part(G.cone(1.0, 1.5, 7), '#37793f', [0, 2.6, 0], [0, 0.4, 0]), part(G.cone(0.7, 1.3, 7), '#418847', [0, 3.5, 0], [0, 0.8, 0])]);
  if (kind === 'oak') return join([part(G.cyl(0.2, 0.3, 1.5, 6), '#6b4a2a', [0, 0.75, 0]), part(G.ico(1.25, 0), '#5a9a3c', [0, 2.3, 0]), part(G.ico(0.9, 0), '#6bab45', [0.7, 2.9, 0.3], [0.5, 0, 0]), part(G.ico(0.8, 0), '#4f8c36', [-0.6, 2.7, -0.4], [0, 0.6, 0])]);
  if (kind === 'birch') return join([part(G.cyl(0.11, 0.16, 2.4, 6), '#e9e4d6', [0, 1.2, 0]), part(G.box(0.2, 0.06, 0.2), '#3a3a3a', [0, 0.9, 0]), part(G.box(0.19, 0.06, 0.19), '#3a3a3a', [0, 1.6, 0]), part(G.ico(1.0, 0), '#e0a83a', [0, 3.0, 0]), part(G.ico(0.7, 0), '#eebb48', [0.5, 3.5, 0.2], [0.4, 0, 0]), part(G.ico(0.65, 0), '#d08f2e', [-0.4, 2.6, -0.3])]);
  if (kind === 'dead') return join([part(G.cyl(0.12, 0.26, 2.6, 5), '#4d4238', [0, 1.3, 0], [0, 0, 0.08]), part(G.cyl(0.05, 0.1, 1.2, 5), '#4d4238', [0.4, 2.5, 0], [0, 0, -0.8]), part(G.cyl(0.04, 0.08, 1.0, 5), '#4d4238', [-0.35, 2.2, 0.1], [0.2, 0, 0.9]), part(G.cyl(0.03, 0.05, 0.7, 5), '#4d4238', [0.1, 3.0, -0.2], [-0.5, 0, 0.2])]);
  if (kind === 'rock') return join([part(G.ico(0.95, 0), '#8a8f93', [0, 0.45, 0], [0.4, 0.2, 0.1], [1.1, 0.75, 0.95]), part(G.ico(0.5, 0), '#767b7f', [0.8, 0.22, 0.3], [0.2, 0.7, 0]), part(G.sphere(0.45, 6, 4), '#6f9442', [-0.1, 0.95, 0], [0, 0, 0], [1, 0.25, 1])]);
  if (kind === 'bush') return join([part(G.ico(0.6, 0), '#4f8c36', [0, 0.4, 0]), part(G.ico(0.45, 0), '#5a9a3c', [0.45, 0.3, 0.2], [0.5, 0, 0]), part(G.ico(0.4, 0), '#417a30', [-0.4, 0.28, -0.2]), part(G.sphere(0.07, 5, 4), '#e0463c', [0.3, 0.7, 0.3]), part(G.sphere(0.07, 5, 4), '#e0463c', [-0.1, 0.8, -0.2]), part(G.sphere(0.07, 5, 4), '#e0463c', [0.5, 0.5, -0.1])]);
  if (kind === 'bramble') return join([part(G.ico(0.9, 0), '#2c4a2a', [0, 0.7, 0], [0.3, 0.5, 0], [1, 1.25, 1]), part(G.ico(0.6, 0), '#38592f', [0.3, 1.6, 0.2]), ...Array.from({ length: 7 }, (_, i) => part(G.cone(0.09, 0.6, 4), '#6b4a2a', [Math.cos(i * 2.4) * 0.7, 0.6 + (i % 3) * 0.45, Math.sin(i * 2.4) * 0.7], [Math.sin(i * 2.4) * 1.2, 0, -Math.cos(i * 2.4) * 1.2]))]);
  if (kind === 'tuft') return join([part(G.cone(0.07, 0.42, 3), '#5fa33c', [0, 0.2, 0]), part(G.cone(0.06, 0.34, 3), '#74b848', [0.1, 0.17, 0.05], [0, 0, -0.3]), part(G.cone(0.06, 0.3, 3), '#4f9336', [-0.09, 0.15, -0.04], [0, 0, 0.35])]);
  if (kind === 'flower') return join([part(G.cyl(0.015, 0.015, 0.3, 3), '#4f9336', [0, 0.15, 0]), part(G.octa(0.08), '#ffffff', [0, 0.33, 0])]);
  if (kind === 'pillar') return join([part(G.cyl(0.55, 0.62, 3.6, 8), '#9a9d9a', [0, 1.8, 0]), part(G.box(1.5, 0.3, 1.5), '#8a8d8a', [0, 0.15, 0]), part(G.box(1.4, 0.3, 1.4), '#8a8d8a', [0, 3.7, 0]), part(G.sphere(0.5, 6, 4), '#6f9442', [0.2, 3.9, 0.2], [0, 0, 0], [1, 0.3, 1])]);
  return G.box(1, 1, 1);
}

export function makeWindmill() {
  const g = new THREE.Group(), mat = solid();
  g.add(mesh(join([
    part(G.cyl(1.5, 2.3, 6.5, 8), '#efe6d2', [0, 3.25, 0]),
    part(G.cone(1.9, 2.0, 8), '#b0483a', [0, 7.5, 0]),
    part(G.box(0.9, 1.5, 0.2), '#6b4a2a', [0, 0.75, 2.25]), part(G.box(0.7, 0.7, 0.2), '#3a5a78', [0.2, 4.2, 1.82]),
    part(G.cyl(0.14, 0.14, 1.4, 6), '#6b4a2a', [0, 6.0, 1.8], [Math.PI / 2, 0, 0]),
  ]), mat));
  const blades = new THREE.Group();
  for (let i = 0; i < 4; i++) blades.add(mesh(join([part(G.box(0.14, 4.0, 0.08), '#6b4a2a', [0, 2.1, 0]), part(G.box(1.0, 3.0, 0.04), '#f4ecd8', [0.55, 2.5, 0])]).rotateZ((i * Math.PI) / 2), mat));
  blades.position.set(0, 6.0, 2.55); g.add(blades);
  g.userData = { blades };
  return g;
}

export function makeCamp() {
  const g = new THREE.Group(), mat = solid();
  g.add(mesh(join([
    part(G.cone(1.7, 2.3, 4), '#d8c49a', [-2.6, 1.15, -3.2], [0, 0.6, 0]), part(G.box(0.5, 0.9, 0.06), '#3a2a1c', [-1.75, 0.45, -2.6], [0, 0.6 - Math.PI / 4 + 0.78, 0]),
    part(G.cone(1.5, 2.0, 4), '#c9a56b', [-3.4, 1.0, 3.0], [0, 0.2, 0]),
    ...Array.from({ length: 5 }, (_, i) => part(G.cyl(0.09, 0.09, 0.9, 5), '#5c3a1c', [-0.6, 0.1, 2.2], [Math.PI / 2, 0, (i / 5) * Math.PI])),
    ...Array.from({ length: 7 }, (_, i) => part(G.ico(0.17, 0), '#8a8f93', [-0.6 + Math.cos(i * 0.9) * 0.62, 0.08, 2.2 + Math.sin(i * 0.9) * 0.62])),
    part(G.cyl(0.07, 0.07, 1.9, 5), '#6b4a2a', [3.2, 0.95, -3.6]), part(G.box(1.2, 0.34, 0.08), '#a06a34', [3.55, 1.6, -3.6], [0, 0.2, 0]), part(G.cone(0.2, 0.34, 3), '#a06a34', [4.25, 1.6, -3.74], [0, 0.2, -Math.PI / 2]),
    part(G.cyl(0.5, 0.5, 0.5, 8), '#8a5a2c', [-1.6, 0.25, 3.6]), part(G.box(0.7, 0.5, 0.5), '#7a4a22', [1.2, 0.25, 4.0], [0, 0.3, 0]),
  ]), mat));
  const flame = mesh(G.cone(0.3, 0.8, 6), glowMat('#ffb03a'), false); flame.position.set(-0.6, 0.55, 2.2); g.add(flame);
  const light = new THREE.PointLight('#ffa040', 24, 12, 1.6); light.position.set(-0.6, 1.2, 2.2); g.add(light);
  g.userData = { flame, light };
  return g;
}
