// Shared by the playground's stations: small sums on sensor readings, and drawing helpers.
import { W, H } from '../../js/kit.js';

export const TAU = Math.PI * 2;
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const mag = (v) => (v ? Math.hypot(v[0], v[1], v[2]) : 0);
export const rnd = (lo, hi) => lo + Math.random() * (hi - lo);
export const wrapDeg = (a) => ((((a + 180) % 360) + 360) % 360) - 180;       // into -180..180
export const f1 = (v) => (v == null || Number.isNaN(v) ? '–' : v.toFixed(1));
export const f0 = (v) => (v == null || Number.isNaN(v) ? '–' : String(Math.round(v)));

// What the phone reads, with safe defaults when a sensor is missing.
export function read(inp) {
  const r = inp.raw || {};
  return { o: r.o || [0, 0, 0], a: r.a || [0, 0, 0], g: r.g || [0, 0, 9.8], r: r.r || [0, 0, 0], h: r.h ?? null, hs: r.hs || '', mic: r.mic ?? null, cam: r.cam || null, t: r.t || [], vib: !!r.vib, has: !!inp.raw && !!r.o };
}

// Is the phone's screen facing the sky (+1), the floor (-1), or sideways (0)? From its orientation angles.
export const faceUp = (o) => Math.cos((o[1] * Math.PI) / 180) * Math.cos((o[2] * Math.PI) / 180);

// Finds single hard pushes in a stream of acceleration. Call every step; returns the push's
// strength once, when it has passed its peak, and 0 otherwise. Keeps its notes in `st`.
export function push(st, v, threshold, dt, gap = 0.3) {
  const m = mag(v);
  st.pCool = Math.max(0, (st.pCool || 0) - dt);
  if (st.pCool > 0) { st.pMax = 0; return 0; }
  if (m > threshold && m >= (st.pMax || 0)) { st.pMax = m; st.pVec = [v[0], v[1], v[2]]; return 0; }
  if (st.pMax && m < st.pMax * 0.7) { const out = st.pMax; st.pMax = 0; st.pCool = gap; return out; }
  return 0;
}

// ---- drawing ----
export function sky(c, top, bottom) { const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, top); g.addColorStop(1, bottom); c.fillStyle = g; c.fillRect(0, 0, W, H); }
export function rr(c, x, y, w, h, r, fill) { c.beginPath(); c.roundRect(x, y, w, h, r); if (fill) { c.fillStyle = fill; c.fill(); } }
export function circle(c, x, y, r, fill, stroke, lw = 4) { c.beginPath(); c.arc(x, y, Math.max(0, r), 0, TAU); if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); } }
export function line(c, x0, y0, x1, y1, color, w = 4) { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.strokeStyle = color; c.lineWidth = w; c.lineCap = 'round'; c.stroke(); }
export function label(c, str, x, y, size = 30, color = '#fff', align = 'center', weight = 800) {
  c.font = `${Math.min(weight, 700)} ${size}px Fredoka, ui-rounded, "SF Pro Rounded", system-ui, sans-serif`; c.textAlign = align; c.textBaseline = 'middle'; c.fillStyle = color; c.fillText(str, x, y);
}
export function hills(c, y, color, amp = 40, k = 0.004, ph = 0) { c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W; x += 20) c.lineTo(x, y + Math.sin(x * k + ph) * amp + Math.sin(x * k * 2.7 + ph * 2) * amp * 0.4); c.lineTo(W, H); c.fillStyle = color; c.fill(); }
export function cloud(c, x, y, s = 1) { c.fillStyle = 'rgba(255,255,255,.9)'; for (const [dx, dy, r] of [[0, 0, 34], [38, 8, 28], [-36, 10, 26], [14, -18, 26]]) { c.beginPath(); c.arc(x + dx * s, y + dy * s, r * s, 0, TAU); c.fill(); } }
// A meter: a track with a fill and an optional mark where the threshold is.
export function meter(c, x, y, w, h, p, color, mark) {
  rr(c, x, y, w, h, h / 2, 'rgba(0,0,0,.45)');
  if (p > 0) rr(c, x, y, Math.max(h, w * clamp(p, 0, 1)), h, h / 2, color);
  if (mark != null) { c.fillStyle = '#fff'; c.fillRect(x + w * clamp(mark, 0, 1) - 2, y - 6, 4, h + 12); }
}
