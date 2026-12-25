// Night Shift's factory floor in 3D: the crew's own characters standing at their machines,
// acting out each job on the beat, running to a new machine at every switch. The machines'
// readouts are drawn in 2D over the top (nightshift.js); this draws what is around and under them.

import * as THREE from 'three';
import { show, floorTexture, glow } from '../../js/hq/gl.js';
import { makeAvatar, toon, disposeAvatar } from '../../js/hq/avatar.js';
import { W, H, clamp } from '../../js/kit.js';

let F = null;
const ray = new THREE.Raycaster(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3(), v2 = new THREE.Vector2(), tmp = new THREE.Vector3();

function init() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#141a2a');
  scene.fog = new THREE.Fog('#141a2a', 30, 60);
  const camera = new THREE.PerspectiveCamera(36, W / H, 0.5, 120);
  camera.position.set(0, 8.5, 19); camera.lookAt(0, 1.4, 0); camera.updateMatrixWorld();
  scene.add(new THREE.HemisphereLight('#c8d8ff', '#3a3048', 1.25));
  const key = new THREE.DirectionalLight('#ffe2b8', 1.9); key.position.set(-8, 20, 12); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -22, right: 22, top: 16, bottom: -16, near: 2, far: 60 }); key.shadow.bias = -0.0004;
  scene.add(key);
  // The floor, with walkways painted on it.
  const tex = floorTexture('concrete').clone(); tex.repeat.set(10, 7); tex.needsUpdate = true;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), new THREE.MeshLambertMaterial({ map: tex, color: '#9aa3b4' })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  for (let x = -26; x < 26; x += 1.2) { const s = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.35), new THREE.MeshBasicMaterial({ color: '#ffd75e' })); s.rotation.x = -Math.PI / 2; s.rotation.z = 0.6; s.position.set(x, 0.01, 7.6); scene.add(s); }
  // The back wall: brick, pipes, windows on the night outside.
  const wall = new THREE.Mesh(new THREE.BoxGeometry(60, 12, 0.5), toon('#4a3a44')); wall.position.set(0, 6, -9); wall.receiveShadow = true; scene.add(wall);
  for (let i = -5; i <= 5; i++) {
    const win = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.2), new THREE.MeshBasicMaterial({ color: '#1d2a52' })); win.position.set(i * 5, 6.5, -8.74); scene.add(win);
    for (let k = 0; k < 3; k++) { const st = new THREE.Mesh(new THREE.CircleGeometry(0.05, 6), new THREE.MeshBasicMaterial({ color: '#ffffff' })); st.position.set(i * 5 + ((k * 37 + i * 13) % 20) / 10 - 1, 6 + ((k * 53 + i * 7) % 26) / 10, -8.72); scene.add(st); }
    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.15, 0.2), toon('#2e3440')); frame.position.set(i * 5, 6.5, -8.7); scene.add(frame);
  }
  for (const [y, col] of [[3.0, '#b0483a'], [3.6, '#4d6d8a'], [9.6, '#6b7280']]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 60, 12), toon(col)); p.rotation.z = Math.PI / 2; p.position.set(0, y, -8.4); p.castShadow = true; scene.add(p); }
  // Hanging lamps that pulse on the beat.
  const lamps = [];
  for (let i = -3; i <= 3; i++) {
    const g = new THREE.Group(); g.position.set(i * 6, 9, -2); scene.add(g);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.7, 0.6, 16, 1, true), toon('#2e3440', { side: THREE.DoubleSide })); g.add(shade);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffe6a8', toneMapped: false })); bulb.position.y = -0.25; g.add(bulb);
    const light = new THREE.PointLight('#ffd9a0', 6, 14, 1.4); light.position.y = -0.6; g.add(light);
    lamps.push({ bulb, light });
  }
  // The conveyor along the front, carrying crates to the dock.
  const belt = new THREE.Mesh(new THREE.BoxGeometry(60, 0.5, 1.6), toon('#2e3440')); belt.position.set(0, 0.25, 9.6); belt.receiveShadow = true; scene.add(belt);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(60, 1.4), new THREE.MeshLambertMaterial({ color: '#1b1d24' })); top.rotation.x = -Math.PI / 2; top.position.set(0, 0.51, 9.6); scene.add(top);
  const crates = [];
  const cGeo = new THREE.BoxGeometry(0.8, 0.7, 0.8);
  for (let i = 0; i < 24; i++) { const m = new THREE.Mesh(cGeo, toon(['#c98f4f', '#b07a3e', '#d9a25e'][i % 3])); m.castShadow = true; m.visible = false; scene.add(m); crates.push({ m, x: -40, live: false }); }
  // Sparks: glowing points that fly off a machine on a good hit.
  const N = 240, pg = new THREE.BufferGeometry(), pos = new Float32Array(N * 3).fill(-99), col = new Float32Array(N * 3);
  pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const sparks = new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.35, map: glow(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  sparks.frustumCulled = false; scene.add(sparks);
  F = { scene, camera, lamps, crates, sparks, sp: { n: N, i: 0, vel: new Float32Array(N * 3), life: new Float32Array(N) }, crew: new Map(), props: new Map(), seen: new Map(), last: null, beltX: 0 };
}

// Where a point of the 1600 x 900 stage lands on the factory floor.
function floorAt(sx, sy) {
  v2.set((sx / W) * 2 - 1, -(sy / H) * 2 + 1);
  ray.setFromCamera(v2, F.camera);
  return ray.ray.intersectPlane(ground, hit) ? hit.clone() : new THREE.Vector3();
}
// How many stage pixels one unit is, standing at p.
function pxPerUnit(p) {
  tmp.copy(p).project(F.camera); const a = tmp.y;
  tmp.set(p.x, p.y + 1, p.z).project(F.camera);
  return Math.abs(tmp.y - a) * (H / 2);
}

function spark(x, y, z, color, n = 14) {
  const S = F.sp, pos = F.sparks.geometry.attributes.position, col = F.sparks.geometry.attributes.color, c = new THREE.Color(color);
  for (let k = 0; k < n; k++) {
    const i = S.i; S.i = (S.i + 1) % S.n;
    pos.setXYZ(i, x, y, z); col.setXYZ(i, c.r, c.g, c.b);
    const a = Math.random() * Math.PI * 2, u = 2 + Math.random() * 4;
    S.vel[i * 3] = Math.cos(a) * u; S.vel[i * 3 + 1] = 3 + Math.random() * 5; S.vel[i * 3 + 2] = Math.sin(a) * u * 0.5; S.life[i] = 0.5 + Math.random() * 0.4;
  }
}

// What each job looks like when someone does it, and what stands beside them.
const ACT = {
  rivets: ['hammer', '#8b93a1'], pump: ['shake', '#8a4f3a'], catch: ['carry', '#c98f4f'], crank: ['crank', '#51586a'], forklift: ['tilt', '#ffb03a'],
  punch: ['tap', '#51486a'], dial: ['twist', '#28343a'], sorter: ['tap', '#6b7280'], levers: ['pull', '#51483a'], conductor: ['drum', '#b0483a'],
};
function prop(job) {
  const g = new THREE.Group(), [, col] = ACT[job] || ['idle', '#6b7280'];
  const add = (geo, c, x, y, z) => { const m = new THREE.Mesh(geo, toon(c)); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
  add(new THREE.BoxGeometry(0.9, 0.8, 0.8), col, 0, 0.4, 0);
  add(new THREE.BoxGeometry(1.0, 0.08, 0.9), '#c9ced8', 0, 0.84, 0);
  if (job === 'pump') add(new THREE.CylinderGeometry(0.35, 0.4, 1.3, 16), '#8a4f3a', 0, 0.65, -0.1);
  if (job === 'crank' || job === 'dial') { const w = add(new THREE.TorusGeometry(0.32, 0.07, 8, 20), '#c9ced8', 0, 1.3, 0); w.userData.spin = true; }
  if (job === 'forklift' || job === 'catch') add(new THREE.BoxGeometry(0.55, 0.5, 0.55), '#c98f4f', 0, 1.13, 0);
  if (job === 'levers') for (const [i, c] of ['#e0463c', '#3ddc97', '#4da3ff'].entries()) { const l = add(new THREE.CylinderGeometry(0.04, 0.04, 0.5, 6), '#c0c6d0', -0.3 + i * 0.3, 1.1, 0.1); l.rotation.x = -0.4; add(new THREE.SphereGeometry(0.08, 10, 8), c, -0.3 + i * 0.3, 1.33, 0.2); }
  if (job === 'conductor') add(new THREE.CylinderGeometry(0.42, 0.36, 0.5, 18), '#f3e3c0', 0, 1.1, 0);
  if (job === 'rivets') add(new THREE.BoxGeometry(0.5, 0.3, 0.4), '#3a4252', 0, 1.03, 0);
  return g;
}

// slots: [{ id (machine id), job, x, y, w (a strip of the stage under the machine's readout), crew: [{ id, look, color, role }], pts }]
// loose: players who are not on a machine; o: { beat, phase, t, combo, layers, tx: { playerId: tilt } }
export function drawFloor(stage, c, slots, loose, o) {
  if (F === null) { try { init(); } catch (e) { F = false; console.warn('Night Shift cannot draw its floor:', e); } }
  if (!F) return false;
  const t = o.t, dt = clamp(t - (F.last ?? t), 0, 0.1); F.last = t;
  const pulse = 1 - (o.beat % 1 + 1) % 1;
  F.lamps.forEach((l, i) => { const on = o.phase === 'shift' ? 0.6 + pulse * 0.6 * (Math.floor(o.beat) % 4 === i % 4 ? 1.6 : 1) : 0.8; l.light.intensity = 4 + on * 4; l.bulb.material.color.setScalar(0.7 + on * 0.3); });
  // Machines: a prop under each readout; it moves when the readout moves.
  const want = new Set();
  for (const s of slots) {
    want.add(s.id);
    let p = F.props.get(s.id);
    if (!p || p.job !== s.job) { if (p) F.scene.remove(p.g); p = { g: prop(s.job), job: s.job }; F.scene.add(p.g); F.props.set(s.id, p); }
    const at = floorAt(s.x, s.y), u = pxPerUnit(at), sc = clamp((s.h * 0.86) / Math.max(1, u) / 1.55, 0.35, 1.8);
    // The machine stands at the right of the strip; the crew in the middle.
    const side = floorAt(s.x + s.w * 0.36, s.y);
    p.g.position.lerp(side, 0.3); p.g.scale.setScalar(sc); p.sc = sc; p.at = floorAt(s.x - s.w * 0.05, s.y);
    p.g.traverse((m) => { if (m.userData.spin) m.rotation.z += dt * 6; });
    // A good hit: sparks, and a crate goes out on the belt.
    const before = F.seen.get(s.id) ?? s.pts;
    if (s.pts > before + 0.5) { spark(side.x, 1.4 * sc, side.z, '#ffd75e', 10); const cr = F.crates.find((k) => !k.live); if (cr) { cr.live = true; cr.x = at.x; cr.m.visible = true; } }
    F.seen.set(s.id, s.pts);
  }
  for (const [id, p] of F.props) if (!want.has(id)) { F.scene.remove(p.g); F.props.delete(id); }
  // The crew: each person at their machine; at a switch they run to the next.
  const placed = new Map();
  for (const s of slots) {
    const p = F.props.get(s.id), n = s.crew.length;
    s.crew.forEach((m, i) => placed.set(m.id, { x: p.at.x + (i - (n - 1) / 2) * 1.5 * p.sc, z: p.at.z + 0.1, sc: p.sc, anim: (ACT[s.job] || ['idle'])[0], role: m.role, job: s.job, look: m.look, color: m.color }));
  }
  // Everyone not on a machine: in a row in front (the briefing, the whistle), or waiting at the side.
  loose.forEach((m, i) => {
    const n = loose.length, at = o.lineup ? floorAt(W / 2 + (i - (n - 1) / 2) * Math.min(150, 1300 / Math.max(1, n)), H * 0.97) : floorAt(W * (0.05 + (i % 2) * 0.05), H * 0.96 - Math.floor(i / 2) * 40);
    placed.set(m.id, { x: at.x, z: at.z, sc: o.lineup ? 1.25 : 0.8, anim: o.phase === 'end' ? 'cheer' : 'idle', look: m.look, color: m.color });
  });
  for (const [id, q] of placed) {
    let e = F.crew.get(id);
    if (!e) { const av = makeAvatar(q.look || {}); const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.52, 28), new THREE.MeshBasicMaterial({ color: q.color, toneMapped: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; const g = new THREE.Group(); g.add(av.root, ring); g.position.set(q.x, 0, q.z); F.scene.add(g); e = { av, g, ring }; F.crew.set(id, e); }
    if (q.look) e.av.setLook(q.look);
    const dx = q.x - e.g.position.x, dz = q.z - e.g.position.z, d = Math.hypot(dx, dz);
    const run = d > 0.25;
    if (run) { const step = Math.min(d, dt * 11); e.g.position.x += (dx / d) * step; e.g.position.z += (dz / d) * step; e.av.root.rotation.y = Math.atan2(dx, dz); }
    else { e.av.root.rotation.y -= e.av.root.rotation.y * Math.min(1, dt * 8); }   // face the room
    const s = q.sc * 1.05; e.av.root.scale.setScalar(s); e.ring.scale.setScalar(s);
    let anim = run ? 'run' : q.anim;
    if (!run && q.job === 'levers' && q.role === 0) anim = 'wave';
    if (!run && q.job === 'conductor' && q.role === 0) anim = 'wave';
    if (o.phase === 'brief') anim = o.beat < 8 ? 'wave' : 'drum';   // hello, then drumming along with the count-in
    if (o.phase === 'end') anim = 'cheer';
    e.av.update(dt, { anim, speed: 1.3, beat: ((o.beat % 1) + 1) % 1, tx: o.tx?.[id] || 0, mood: o.combo >= 18 ? 'happy' : undefined });
  }
  for (const [id, e] of F.crew) if (!placed.has(id)) { disposeAvatar(e.av); F.scene.remove(e.g); F.crew.delete(id); }
  // The belt and its crates.
  for (const cr of F.crates) { if (!cr.live) continue; cr.x += dt * 5; cr.m.position.set(cr.x, 0.88, 9.6); cr.m.rotation.y = cr.x; if (cr.x > 30) { cr.live = false; cr.m.visible = false; } }
  // Sparks fall.
  const pos = F.sparks.geometry.attributes.position, S = F.sp;
  for (let i = 0; i < S.n; i++) { if (S.life[i] <= 0) continue; S.life[i] -= dt; S.vel[i * 3 + 1] -= 14 * dt; pos.setXYZ(i, pos.getX(i) + S.vel[i * 3] * dt, Math.max(0.05, pos.getY(i) + S.vel[i * 3 + 1] * dt), pos.getZ(i) + S.vel[i * 3 + 2] * dt); if (S.life[i] <= 0) pos.setXYZ(i, 0, -99, 0); }
  pos.needsUpdate = true;
  show(stage, F.scene, F.camera);
  c.clearRect(0, 0, W, H);
  return true;
}
