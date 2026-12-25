// A player's own character as a flat picture, for games drawn in 2D: rendered once per look
// and mood into a small canvas, then drawn wherever the game used to draw its little person.

import * as THREE from 'three';
import { makeAvatar, disposeAvatar } from './avatar.js';

const PW = 192, PH = 256;
let R = null;
const cache = new Map();

function init() {
  const canvas = document.createElement('canvas'); canvas.width = PW; canvas.height = PH;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#ffffff', '#8a7fa8', 1.9));
  const d = new THREE.DirectionalLight('#fff4e6', 2.0); d.position.set(1.5, 3, 4); scene.add(d);
  // Seen from the front and a little above, framed from the feet to just over the tallest hat.
  const camera = new THREE.OrthographicCamera(-0.75, 0.75, 1.9, -0.1, 0.1, 20);
  camera.position.set(0, 0, 6); camera.lookAt(0, 0, 0);
  R = { renderer, scene, camera, canvas };
}

// A canvas with the character standing on its bottom edge, or null if 3D is not available.
// The picture is PW x PH; the feet are at (PW / 2, PH * 0.95).
export function portrait(look, mood = 'happy') {
  const key = `${JSON.stringify(look)}|${mood}`;
  if (cache.has(key)) return cache.get(key);
  if (R === null) { try { init(); } catch { R = false; } }
  if (!R) return null;
  const av = makeAvatar(look, { shadow: false });
  av.mood = mood; av.blinking = 0;
  av.update(0.016, { anim: 'idle', mood: mood === 'strain' ? 'happy' : mood === 'sad' ? 'sad' : mood === 'shock' ? 'shock' : 'happy' });
  av.root.rotation.y = 0.18;
  R.scene.add(av.root);
  R.renderer.render(R.scene, R.camera);
  const out = document.createElement('canvas'); out.width = PW; out.height = PH;
  out.getContext('2d').drawImage(R.canvas, 0, 0);
  R.scene.remove(av.root); disposeAvatar(av);
  if (cache.size > 200) cache.delete(cache.keys().next().value);
  cache.set(key, out);
  return out;
}
export const PORTRAIT = { w: PW, h: PH };
