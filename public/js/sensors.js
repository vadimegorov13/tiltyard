// Turning a phone's orientation into game input. Pure maths: no browser APIs here.

const RAD = Math.PI / 180;
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)); // into -PI..PI
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Where the phone's top edge points, from the deviceorientation angles (degrees).
// yaw: heading, growing as the phone turns left. pitch: up is positive. Both in radians.
export function pointing(alpha, beta, gamma) {
  const a = alpha * RAD, b = beta * RAD;
  // The device's +Y axis (out of the top edge) in world coordinates.
  const vx = -Math.cos(b) * Math.sin(a);
  const vy = Math.cos(a) * Math.cos(b);
  const vz = Math.sin(b);
  return { yaw: Math.atan2(-vx, vy), pitch: Math.asin(clamp(vz, -1, 1)), roll: (gamma || 0) * RAD };
}

// The One Euro filter: steady when the hand is still, quick when it moves.
export class OneEuro {
  constructor(minCutoff = 3, beta = 14, dCutoff = 2) {
    this.minCutoff = minCutoff; this.beta = beta; this.dCutoff = dCutoff;
    this.x = null; this.dx = 0;
  }
  reset() { this.x = null; this.dx = 0; }
  filter(v, dt) {
    if (this.x === null || !(dt > 0)) { this.x = v; return v; }
    const alpha = (cutoff) => { const r = 2 * Math.PI * cutoff * dt; return r / (r + 1); };
    const dx = (v - this.x) / dt;
    this.dx += alpha(this.dCutoff) * (dx - this.dx);
    this.x += alpha(this.minCutoff + this.beta * Math.abs(this.dx)) * (v - this.x);
    return this.x;
  }
}

// Maps where the phone points onto the screen (0..1 across, 0..1 down).
// "centre" says: this direction is the middle of the screen. Two corners
// (10% in from top-left and bottom-right) measure how wide the screen looks
// from this seat, which makes the pointer land where the phone aims.
export class Pointer {
  constructor() {
    this.yaw0 = 0; this.pitch0 = 0;
    this.spanX = 40 * RAD; this.spanY = 24 * RAD; // how much turning crosses the whole screen
    this.centred = false;
    this.fx = new OneEuro(); this.fy = new OneEuro();
  }
  centre(p) {
    this.yaw0 = p.yaw; this.pitch0 = p.pitch; this.centred = true;
    this.fx.reset(); this.fy.reset();
  }
  // tl and br are pointing() results taken while aiming at the two corner marks.
  corners(tl, br, inset = 0.1) {
    const dx = wrap(tl.yaw - br.yaw), dy = tl.pitch - br.pitch;
    if (dx < 4 * RAD || dy < 2 * RAD) return false; // corners the wrong way round, or too close
    const frac = 1 - 2 * inset;
    this.spanX = dx / frac; this.spanY = dy / frac;
    this.yaw0 = wrap(br.yaw + dx / 2); this.pitch0 = br.pitch + dy / 2;
    this.centred = true;
    this.fx.reset(); this.fy.reset();
    return true;
  }
  raw(p) {
    return {
      x: 0.5 + wrap(this.yaw0 - p.yaw) / this.spanX,
      y: 0.5 - (p.pitch - this.pitch0) / this.spanY,
    };
  }
  // lead (seconds) pushes the pointer ahead along its own motion, to make up for the
  // time the reading takes to reach the screen and be drawn.
  map(p, dt, lead = 0) {
    const r = this.raw(p);
    const x = this.fx.filter(r.x, dt), y = this.fy.filter(r.y, dt);
    return { x: x + this.fx.dx * lead, y: y + this.fy.dx * lead };
  }
}

// Tilt as a joystick: the phone held flat like a tray. -1..1 each way.
export class Tilt {
  constructor(range = 28) { this.range = range; this.b0 = 0; this.g0 = 0; }
  centre(beta, gamma) { this.b0 = beta; this.g0 = gamma; }
  map(beta, gamma) {
    return {
      x: clamp((gamma - this.g0) / this.range, -1, 1),
      y: clamp((beta - this.b0) / this.range, -1, 1),
    };
  }
}

// How hard the phone is being shaken, in m/s², from devicemotion readings.
// Uses acceleration without gravity when the phone gives it; otherwise it
// estimates gravity with a slow average and takes it away.
export class Shake {
  constructor() { this.g = null; this.level = 0; this.raw = 0; }
  feed(acc, accG, dt) {
    let m = 0;
    if (acc && acc.x != null) {
      m = Math.hypot(acc.x, acc.y, acc.z);
    } else if (accG && accG.x != null) {
      if (!this.g) this.g = { x: accG.x, y: accG.y, z: accG.z };
      const k = Math.min(1, dt * 2);
      this.g.x += (accG.x - this.g.x) * k; this.g.y += (accG.y - this.g.y) * k; this.g.z += (accG.z - this.g.z) * k;
      m = Math.hypot(accG.x - this.g.x, accG.y - this.g.y, accG.z - this.g.z);
    }
    this.raw = m;
    // Rise at once, fall over about a fifth of a second.
    this.level = m > this.level ? m : this.level + (m - this.level) * Math.min(1, dt * 6);
    return this.level;
  }
}
