// One WebGL canvas for everything drawn in 3D on the big screen (the HQ, the line-ups before
// and after a game, Night Shift's factory). It sits under the 2D stage, which is cleared
// wherever the 3D picture should show through.

import * as THREE from 'three';
import { W, H } from '../kit.js';

let gl = null, drawn = false;
export function renderer() {
  if (gl) return gl;
  const r = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
  r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.domElement.className = 'world3d';
  gl = r;
  return r;
}

// Draw a scene for this frame, sized and placed exactly under the stage.
export function show(stage, scene, camera) {
  const r = renderer();
  const w = Math.min(2400, stage.width), h = Math.round(w * (H / W));
  const size = r.getSize(new THREE.Vector2());
  if (size.x !== w || size.y !== h) { r.setPixelRatio(1); r.setSize(w, h, false); }
  r.render(scene, camera);
  drawn = true;
  const dom = r.domElement;
  if (dom.parentNode !== stage.parentNode) stage.parentNode.insertBefore(dom, stage);
  if (dom.style.width !== stage.style.width || dom.style.height !== stage.style.height || dom.style.display !== 'block') { dom.style.width = stage.style.width; dom.style.height = stage.style.height; dom.style.display = 'block'; }
}
export function hide() { if (gl) gl.domElement.style.display = 'none'; }
// Call once a frame after drawing: if nothing used the 3D surface this frame, put it away.
export function endFrame() { if (!drawn) hide(); drawn = false; }

// Where a point in the world lands on the 1600 x 900 stage.
const v = new THREE.Vector3();
export function onStage(camera, x, y, z) {
  v.set(x, y, z).project(camera);
  return { x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H, ok: v.z < 1 };
}

// A small round glow for particles.
let glowTex = null;
export function glow() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,.6)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(c);
  return glowTex;
}

// A floor texture drawn once: tiles, planks, mats, grass or a checkerboard.
const floors = new Map();
export function floorTexture(kind) {
  if (floors.has(kind)) return floors.get(kind);
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  const fill = (col) => { x.fillStyle = col; x.fillRect(0, 0, 256, 256); };
  if (kind === 'wood') {
    fill('#b97a4a');
    for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#b5764a' : '#bf8150'; x.fillRect(0, i * 32, 256, 31); x.fillStyle = '#9a5f36'; x.fillRect(0, i * 32 + 31, 256, 1); const off = (i * 97) % 256; x.fillRect(off, i * 32, 2, 31); x.fillRect((off + 128) % 256, i * 32, 2, 31); }
  } else if (kind === 'tiles') {
    fill('#9fb6c9'); x.fillStyle = '#8aa3b8'; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) if ((i + j) % 2) x.fillRect(i * 32, j * 32, 32, 32);
    x.strokeStyle = 'rgba(255,255,255,.35)'; for (let i = 0; i <= 8; i++) { x.beginPath(); x.moveTo(i * 32, 0); x.lineTo(i * 32, 256); x.moveTo(0, i * 32); x.lineTo(256, i * 32); x.stroke(); }
  } else if (kind === 'mats') {
    fill('#4f8a6a'); x.fillStyle = '#467e60'; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) x.fillRect(i * 64, j * 64, 64, 64);
    x.strokeStyle = 'rgba(0,0,0,.18)'; x.lineWidth = 3; for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(i * 64, 0); x.lineTo(i * 64, 256); x.moveTo(0, i * 64); x.lineTo(256, i * 64); x.stroke(); }
  } else if (kind === 'grass') {
    fill('#6fae4f'); for (let i = 0; i < 900; i++) { x.fillStyle = ['#67a649', '#78b857', '#629f44', '#82c060'][i % 4]; x.fillRect((i * 73) % 256, (i * 151) % 256, 3, 6); }
  } else if (kind === 'checker') {
    fill('#f1e7d6'); x.fillStyle = '#d95b4a'; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) if ((i + j) % 2) x.fillRect(i * 32, j * 32, 32, 32);
  } else if (kind === 'concrete') {
    fill('#7d8590'); for (let i = 0; i < 500; i++) { x.fillStyle = `rgba(0,0,0,${0.03 + (i % 5) * 0.01})`; x.fillRect((i * 89) % 256, (i * 41) % 256, 4, 4); }
    x.strokeStyle = 'rgba(0,0,0,.15)'; x.lineWidth = 2; for (let i = 0; i <= 2; i++) { x.beginPath(); x.moveTo(i * 128, 0); x.lineTo(i * 128, 256); x.moveTo(0, i * 128); x.lineTo(256, i * 128); x.stroke(); }
  } else if (kind === 'asphalt') {
    fill('#3d4048'); for (let i = 0; i < 700; i++) { x.fillStyle = `rgba(255,255,255,${0.02 + (i % 4) * 0.01})`; x.fillRect((i * 67) % 256, (i * 113) % 256, 2, 2); }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  floors.set(kind, t);
  return t;
}
