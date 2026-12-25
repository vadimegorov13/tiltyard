// Hiding the network. Readings and game states arrive late and unevenly; these two
// pieces make what is drawn move evenly anyway.
//
//  - Lead: a pointer is drawn a little ahead of its last reading, along its own
//    motion, by as long as the reading took to arrive. (Dead reckoning.)
//  - Timeline: a screen that follows the host draws slightly in the past, sliding
//    between the two states on either side of that moment. (Snapshot interpolation.)

// How far ahead to draw a reading, in seconds: its age, plus the trip from the
// phone, plus a frame for drawing. Capped, so a phone that stops sending stops.
export function leadTime(ageMs, latencyMs) {
  return (Math.min(ageMs, 50) + Math.min(latencyMs || 0, 40) + 17) / 1000;
}

// A value between a and b. Numbers slide, unless both are whole: those are counts
// (scores, lives) and must not show as 2.5. Lists of things with an id are matched
// by id; other lists are taken from b as they are. Everything else comes from b.
export function blend(a, b, t) {
  if (typeof b === 'number') {
    if (typeof a !== 'number' || (Number.isInteger(a) && Number.isInteger(b))) return b;
    return a + (b - a) * t;
  }
  if (b === null || typeof b !== 'object' || a === null || typeof a !== 'object') return b;
  if (Array.isArray(b)) {
    if (!Array.isArray(a) || !b.length || b[0] === null || typeof b[0] !== 'object' || b[0].id === undefined) return b;
    const old = new Map();
    for (const item of a) if (item && item.id !== undefined) old.set(item.id, item);
    return b.map((item) => (old.has(item.id) ? blend(old.get(item.id), item, t) : item));
  }
  const out = {};
  for (const k in b) out[k] = k in a ? blend(a[k], b[k], t) : b[k];
  return out;
}

// States from the host, each stamped with the host's clock, played back evenly.
export class Timeline {
  constructor() { this.reset(); }
  reset() { this.buf = []; this.offsets = []; this.gap = 16.7; this.jitter = 0; this.lastAt = 0; }

  // hostTime: the host's clock when it sent this. now: this screen's clock on arrival.
  push(hostTime, value, now) {
    const newest = this.buf[this.buf.length - 1];
    if (newest && hostTime <= newest.t) return;
    if (newest) {
      const sent = hostTime - newest.t, arrived = now - this.lastAt;
      this.gap += (sent - this.gap) * 0.1;
      this.jitter += (Math.abs(arrived - sent) - this.jitter) * 0.1;
    }
    this.lastAt = now;
    // The two clocks differ by an unknown amount; the quickest recent trip is the best guess at it.
    this.offsets.push(now - hostTime);
    if (this.offsets.length > 120) this.offsets.shift();
    this.buf.push({ t: hostTime, v: value });
    if (this.buf.length > 30) this.buf.shift();
  }

  // How far in the past to draw: enough that the next state has nearly always arrived.
  get delay() { return Math.min(150, Math.max(20, this.gap * 1.5 + this.jitter * 2)); }

  at(now) {
    const n = this.buf.length;
    if (!n) return null;
    const t = now - Math.min(...this.offsets) - this.delay;
    if (t >= this.buf[n - 1].t) return this.buf[n - 1].v;
    for (let i = n - 2; i >= 0; i--) {
      const a = this.buf[i], b = this.buf[i + 1];
      if (t >= a.t) return blend(a.v, b.v, (t - a.t) / (b.t - a.t));
    }
    return this.buf[0].v;
  }
}
