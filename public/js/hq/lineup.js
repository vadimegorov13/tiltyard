// Everyone on a little lit stage: before a game (each waiting to say they are ready, as in
// Pummel Party) and after it (on the podium, or the whole crew together). Same characters
// as the HQ, same drawing surface; the words go over the top in 2D.

import * as THREE from 'three';
import { show, onStage } from './gl.js';
import { makeAvatar, toon, disposeAvatar } from './avatar.js';
import { W, H, clamp } from '../kit.js';

let L = null;

function init() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#2a1f55');
  const camera = new THREE.PerspectiveCamera(30, W / H, 0.5, 100);
  camera.position.set(0, 3.4, 11.5); camera.lookAt(0, 1.25, 0);
  scene.add(new THREE.HemisphereLight('#fff4ff', '#4a3a7a', 1.5));
  const key = new THREE.SpotLight('#fff1dc', 120, 30, 0.6, 0.55, 1.6); key.position.set(2, 9, 6); key.target.position.set(0, 0, 0); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); scene.add(key, key.target);
  const rim = new THREE.DirectionalLight('#9fb4ff', 1.2); rim.position.set(-6, 5, -6); scene.add(rim);
  // The stage: a round floor, a back wall with stripes of light.
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(9, 9.3, 0.4, 64), toon('#3d2f72')); floor.position.y = -0.2; floor.receiveShadow = true; scene.add(floor);
  const edge = new THREE.Mesh(new THREE.TorusGeometry(9.05, 0.06, 8, 96), new THREE.MeshBasicMaterial({ color: '#ffd75e', toneMapped: false })); edge.rotation.x = Math.PI / 2; edge.position.y = 0.01; scene.add(edge);
  const rays = new THREE.Group(); rays.position.set(0, 2, -6); scene.add(rays);
  for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 30), new THREE.MeshBasicMaterial({ color: i % 2 ? '#3a2c78' : '#33276a', side: THREE.DoubleSide })); m.position.y = 0; m.rotation.z = (i / 14) * Math.PI * 2; m.geometry.translate(0, 15, 0); rays.add(m); }
  const podium = new THREE.Group(); scene.add(podium);
  L = { scene, camera, rays, podium, avs: new Map(), blocks: [], mode: '', last: null };
}

function sync(players) {
  const seen = new Set();
  for (const p of players) {
    seen.add(p.id);
    let e = L.avs.get(p.id);
    if (!e) {
      const av = makeAvatar(p.look || {});
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.54, 32), new THREE.MeshBasicMaterial({ color: p.color, toneMapped: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02;
      const g = new THREE.Group(); g.add(av.root, ring); L.scene.add(g);
      e = { av, ring, g, y: 0 }; L.avs.set(p.id, e);
    }
    if (p.look) e.av.setLook(p.look);
    e.ring.material.color.set(p.color);
  }
  for (const [id, e] of L.avs) if (!seen.has(id)) { disposeAvatar(e.av); L.scene.remove(e.g); L.avs.delete(id); }
}

// o: { mode: 'intro' | 'podium' | 'team', ready: { id: true }, order: [ids best first], stars, t, rt }
// Returns where each player's head is on the stage, for the words that go over it.
export function drawLineup(stage, c, players, o) {
  if (L === null) { try { init(); } catch (e) { L = false; console.warn('No 3D line-up:', e); } }
  if (!L) return {};
  const t = o.t, dt = clamp(t - (L.last ?? t), 0, 0.1); L.last = t;
  sync(players);
  L.rays.rotation.z = t * 0.05;
  // Where everyone stands.
  const n = players.length, spots = {};
  if (o.mode === 'podium') {
    const order = (o.order || []).filter((id) => players.some((p) => p.id === id));
    const heights = [1.3, 0.9, 0.6];
    const key = `podium${order.length}`;
    if (L.mode !== key) {
      L.mode = key; L.podium.clear();
      [1, 0, 2].forEach((rank, col) => { if (!order[rank]) return; const x = (col - 1) * 2.4, h = heights[rank]; const b = new THREE.Mesh(new THREE.BoxGeometry(2.1, h, 1.8), toon(['#ffd75e', '#d5dbe2', '#e0a070'][rank])); b.position.set(x, h / 2, 0); b.castShadow = b.receiveShadow = true; L.podium.add(b); });
    }
    order.forEach((id, rank) => {
      if (rank < 3) { const col = [1, 0, 2][rank], x = (col - 1) * 2.4, rise = clamp((o.rt - 0.3 - (2 - rank) * 0.5) / 0.6, 0, 1); spots[id] = { x, z: 0, y: heights[rank] * (1 - (1 - rise) ** 3), anim: rank === 0 && o.rt > 1.7 ? 'cheer' : rank === 2 && order.length > 2 ? 'idle' : 'wave', mood: rank === 2 && order.length > 2 ? 'sad' : 'happy' }; }
      else { const k = rank - 3, side = k % 2 ? 1 : -1, step = Math.floor(k / 2); spots[id] = { x: side * (4.4 + step * 1.3), z: 1.2 + step * 0.3, y: 0, anim: 'idle', s: 0.8 }; }
    });
  } else {
    if (L.mode !== 'row') { L.mode = 'row'; L.podium.clear(); }
    const gap = Math.min(1.6, 12 / Math.max(1, n));
    players.forEach((p, i) => {
      const ready = o.ready?.[p.id];
      spots[p.id] = { x: (i - (n - 1) / 2) * gap, z: 0, y: 0, anim: o.mode === 'team' ? (o.stars ? 'cheer' : 'idle') : ready ? 'cheer' : 'idle', mood: o.mode === 'team' && !o.stars ? 'sad' : 'happy', s: n > 8 ? 0.85 : 1 };
    });
  }
  const heads = {};
  for (const p of players) {
    const e = L.avs.get(p.id), s = spots[p.id]; if (!e || !s) continue;
    const k = Math.min(1, dt * 8);
    e.g.position.x += (s.x - e.g.position.x) * k; e.g.position.z += (s.z - e.g.position.z) * k; e.g.position.y += (s.y - e.g.position.y) * k;
    const sc = (s.s || 1) * 1.15; e.av.root.scale.setScalar(sc); e.ring.scale.setScalar(sc);
    e.av.root.rotation.y = Math.sin(t * 0.7 + p.id.length) * 0.15;
    e.av.update(dt, { anim: s.anim, mood: s.mood });
    const h = onStage(L.camera, e.g.position.x, e.g.position.y + 1.75 * sc, e.g.position.z);
    const f = onStage(L.camera, e.g.position.x, e.g.position.y, e.g.position.z);
    heads[p.id] = { x: h.x, y: h.y, fy: f.y };
  }
  show(stage, L.scene, L.camera);
  c.clearRect(0, 0, W, H);
  return heads;
}
