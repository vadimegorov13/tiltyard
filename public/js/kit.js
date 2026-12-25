import { playNew } from './sound.js';
// Shared by every game: the stage size, player colours and a few drawing helpers.
// Games draw on a 1600 x 900 stage; the screen scales it to fit.

export const W = 1600;
export const H = 900;

export const COLORS = ['#ff5d5d', '#3ddc97', '#4da3ff', '#ffc145', '#c77dff', '#ff8fc7', '#35e0e0', '#ff9547', '#b6e04a', '#8f9bff', '#f5f0e6', '#d98a5f'];

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const rnd = (lo, hi) => lo + Math.random() * (hi - lo);
export const pick = (list) => list[Math.floor(Math.random() * list.length)];

// Results every game ends with: [{ id, score }] sorted best first.
export function rank(scores) {
  return Object.entries(scores).map(([id, score]) => ({ id, score })).sort((a, b) => b.score - a.score);
}

export function glow(c, color, blur) { c.shadowColor = color; c.shadowBlur = blur; }
export function noGlow(c) { c.shadowBlur = 0; }

export function text(c, str, x, y, { size = 40, color = '#fff', align = 'center', weight = 800, alpha = 1 } = {}) {
  c.save();
  c.globalAlpha *= alpha;
  c.font = `${Math.min(weight, 700)} ${size}px Fredoka, ui-rounded, "SF Pro Rounded", system-ui, sans-serif`;
  c.textAlign = align; c.textBaseline = 'middle';
  c.fillStyle = color;
  c.fillText(str, x, y);
  c.restore();
}

export function disc(c, x, y, r, color) {
  c.beginPath(); c.arc(x, y, Math.max(0, r), 0, Math.PI * 2); c.fillStyle = color; c.fill();
}

export function ring(c, x, y, r, color, width = 4) {
  c.beginPath(); c.arc(x, y, Math.max(0, r), 0, Math.PI * 2); c.strokeStyle = color; c.lineWidth = width; c.stroke();
}

// A fixed field of stars that looks the same on every screen.
export function stars(c, t, count = 90) {
  for (let i = 0; i < count; i++) {
    const x = (i * 7919) % W, y = (i * 104729) % H;
    c.globalAlpha = 0.25 + 0.25 * Math.sin(t * 1.5 + i);
    c.fillStyle = '#fff';
    c.fillRect(x, y, 2 + (i % 3), 2 + (i % 3));
  }
  c.globalAlpha = 1;
}

// "3, 2, 1" before a round. Returns true while the countdown is still running.
export function countdown(c, left) {
  if (left <= 0) return false;
  const n = Math.ceil(left), f = left - Math.floor(left);
  text(c, String(n), W / 2, H / 2, { size: 220 + f * 120, alpha: 0.35 + f * 0.65 });
  return true;
}

// Sparks: tiny particles kept in the game state so that every screen shows them.
export function burst(list, x, y, color, n = 14, speed = 420) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = speed * (0.3 + Math.random() * 0.7);
    list.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.5 + Math.random() * 0.3, c: color });
  }
  if (list.length > 260) list.splice(0, list.length - 260);
}
export function stepSparks(list, dt) {
  for (let i = list.length - 1; i >= 0; i--) {
    const s = list[i];
    s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 0.97; s.vy *= 0.97; s.life -= dt;
    if (s.life <= 0) list.splice(i, 1);
  }
}
export function drawSparks(c, list) {
  for (const s of list) {
    c.globalAlpha = clamp(s.life * 2, 0, 1);
    c.fillStyle = s.c;
    c.fillRect(s.x - 4, s.y - 4, 8, 8);
  }
  c.globalAlpha = 1;
}

// Sound lives in sound.js; games reach it through here.
export { sound, playNew, audio, music } from './sound.js';

// ---- for games: say that something happened (so every screen can make a sound for it) ----
export function sfx(s, k) { s.sid = (s.sid || 0) + 1; (s.sfx || (s.sfx = [])).push({ id: s.sid, k }); if (s.sfx.length > 12) s.sfx.shift(); }
const ears = { run: null, top: 0 };
// Call from render: plays what this screen has not heard yet. `s.run` marks one play-through.
export function hear(s) {
  if (ears.run !== s.run) { ears.run = s.run; ears.top = s.sid || 0; }
  ears.top = playNew(s.sfx, ears.top);
}

// ---- a little person, in a player's colour: used for players everywhere ----
// When the screen knows the players' own characters (setLooks) and can picture them
// (setBuddyArt), the player's character is drawn instead: the one they dressed in the HQ.
let art = null, looks = new Map();
export function setBuddyArt(fn) { art = fn; }
export function setLooks(players) { looks = new Map(players.filter((p) => p.look).map((p) => [p.color, p.look])); }

// kind (0..5) picks a hat, so people are told apart by more than colour. mood: 'happy' | 'sad' | 'strain' | 'shock'.
export function buddy(c, x, y, s, color, { kind = 0, mood = 'happy', lean = 0, look = 0, squash = 0 } = {}) {
  const own = art && looks.get(color), img = own && art(own, mood);
  if (img) {
    c.save(); c.translate(x, y); c.rotate(lean); c.scale(s * (1 + squash * 0.2), s * (1 - squash * 0.2));
    c.fillStyle = 'rgba(0,0,0,.22)'; c.beginPath(); c.ellipse(0, 2, 30, 8, 0, 0, Math.PI * 2); c.fill();
    const k = 0.46, w = img.width * k, h = img.height * k;
    c.drawImage(img, -w / 2, -h * 0.95 + 2, w, h);
    c.restore();
    return;
  }
  c.save(); c.translate(x, y); c.rotate(lean); c.scale(s * (1 + squash * 0.2), s * (1 - squash * 0.2));
  c.fillStyle = 'rgba(0,0,0,.22)'; c.beginPath(); c.ellipse(0, 2, 30, 8, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#2a2540'; c.beginPath(); c.ellipse(-12, -2, 9, 6, 0, 0, Math.PI * 2); c.fill(); c.beginPath(); c.ellipse(12, -2, 9, 6, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = color; c.beginPath(); c.roundRect(-28, -70, 56, 70, [26, 26, 16, 16]); c.fill();
  c.fillStyle = 'rgba(255,255,255,.22)'; c.beginPath(); c.roundRect(-20, -62, 12, 34, 6); c.fill();
  const ex = look * 4;
  for (const sgn of [-1, 1]) {
    c.fillStyle = '#fff'; c.beginPath(); c.ellipse(sgn * 11, -44, 8, mood === 'shock' ? 10 : 9, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#14122b'; c.beginPath(); c.arc(sgn * 11 + ex, -43, mood === 'shock' ? 3 : 4.2, 0, Math.PI * 2); c.fill();
    if (mood === 'strain') { c.strokeStyle = '#14122b'; c.lineWidth = 3; c.beginPath(); c.moveTo(sgn * 4, -54); c.lineTo(sgn * 18, -58); c.stroke(); }
  }
  c.strokeStyle = '#14122b'; c.lineWidth = 3; c.lineCap = 'round'; c.beginPath();
  if (mood === 'happy') c.arc(0, -30, 9, 0.15, Math.PI - 0.15);
  else if (mood === 'sad') c.arc(0, -20, 9, Math.PI + 0.3, -0.3);
  else if (mood === 'shock') c.ellipse(0, -26, 5, 7, 0, 0, Math.PI * 2);
  else { c.moveTo(-9, -26); c.lineTo(9, -26); }
  c.stroke();
  // hats
  const k = ((kind % 6) + 6) % 6; c.fillStyle = '#14122b';
  if (k === 1) { c.beginPath(); c.moveTo(-22, -68); c.lineTo(0, -104); c.lineTo(22, -68); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(0, -104, 6, 0, Math.PI * 2); c.fill(); }
  else if (k === 2) { c.beginPath(); c.roundRect(-30, -74, 60, 9, 4); c.fill(); c.beginPath(); c.roundRect(-18, -98, 36, 26, 5); c.fill(); }
  else if (k === 3) { c.beginPath(); c.arc(0, -68, 24, Math.PI, 0); c.fill(); c.beginPath(); c.roundRect(-2, -72, 40, 7, 3); c.fill(); }
  else if (k === 4) { c.fillStyle = '#ffd75e'; c.beginPath(); c.moveTo(-22, -68); c.lineTo(-22, -90); c.lineTo(-11, -78); c.lineTo(0, -94); c.lineTo(11, -78); c.lineTo(22, -90); c.lineTo(22, -68); c.fill(); }
  else if (k === 5) { for (const sgn of [-1, 1]) { c.beginPath(); c.ellipse(sgn * 18, -78, 8, 14, sgn * 0.5, 0, Math.PI * 2); c.fill(); } }
  c.restore();
}
