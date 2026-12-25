// Models from public/assets (see CREDITS.md), loaded once and copied wherever they are placed.
// place() returns a group straight away; the model appears in it when it has loaded.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const loader = new GLTFLoader();
const cache = new Map();
export const pending = { n: 0 };

export function load(path) {
  if (!cache.has(path)) {
    pending.n++;
    cache.set(path, new Promise((ok) => loader.load(`/assets/${path}`, (g) => { pending.n--; ok(g); }, undefined, (e) => { pending.n--; console.warn('model missing:', path, e?.message || e); ok(null); })));
  }
  return cache.get(path);
}

// Put a copy of a model in `parent`. opts: x, y, z, ry, s (scale), shadow, tint (a colour to multiply in).
export function place(parent, path, o = {}) {
  const g = new THREE.Group();
  g.position.set(o.x || 0, o.y || 0, o.z || 0); g.rotation.y = o.ry || 0;
  const s = o.s ?? 1; g.scale.set(s, s, s);
  parent.add(g);
  if (path.startsWith('nature/') && o.two == null) o = { ...o, two: true };
  load(path).then((gl) => {
    if (!gl) return;
    const m = o.skinned ? SkeletonUtils.clone(gl.scene) : gl.scene.clone(true);
    m.traverse((k) => {
      if (!k.isMesh) return;
      k.castShadow = o.shadow !== false; k.receiveShadow = true;
      if (o.tint || o.flat || o.two) {
        k.material = k.material.clone();
        if (o.tint) k.material.color = new THREE.Color(o.tint);
        if (o.two) k.material.side = THREE.DoubleSide;
      }
    });
    if (o.fit) {
      // Scale to a wanted length (the longer of width and depth) and stand it on the ground.
      m.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(m, true), size = box.getSize(new THREE.Vector3());
      const k = o.fit / Math.max(size.x, size.z, 1e-6);
      m.scale.multiplyScalar(k); box.setFromObject(m);
      m.position.y -= box.min.y; m.position.x -= (box.min.x + box.max.x) / 2; m.position.z -= (box.min.z + box.max.z) / 2;
    }
    if (o.sy) m.scale.y *= o.sy;
    g.add(m);
    g.userData.model = m; g.userData.gltf = gl;
    o.onload?.(m, gl);
  });
  return g;
}
