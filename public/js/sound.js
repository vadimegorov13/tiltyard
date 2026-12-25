// Sound, made in the browser: no files. A small synthesiser with a few real instruments
// (struck bars, bells, a plucked bass, brass, drums, whooshes), a room to play them in
// (reverb), and a band that loops under the lobby and the games.
//
// sound('coin') plays an effect. music('lobby') starts a loop; music(null) stops it.
// A game lists what happened in its state ({ id, k }); playNew plays what has not been heard.

let ac = null, out = null, room = null, bandOut = null;
export const audio = { muted: false, music: true };

function ctx() {
  if (typeof window === 'undefined') return null;
  if (!ac) {
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; }
    const squash = ac.createDynamicsCompressor();
    squash.threshold.value = -14; squash.ratio.value = 5; squash.attack.value = 0.004; squash.release.value = 0.18;
    out = ac.createGain(); out.gain.value = 0.85;
    out.connect(squash); squash.connect(ac.destination);
    // A small bright room, made from decaying noise.
    room = ac.createConvolver();
    const len = Math.floor(ac.sampleRate * 1.5), buf = ac.createBuffer(2, len, ac.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2.6; }
    room.buffer = buf;
    const wet = ac.createGain(); wet.gain.value = 0.5; room.connect(wet); wet.connect(squash);
    bandOut = ac.createGain(); bandOut.gain.value = 0.3; bandOut.connect(squash);
    const bandWet = ac.createGain(); bandWet.gain.value = 0.25; bandOut.connect(bandWet); bandWet.connect(room);
  }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}

const note = (n) => 440 * 2 ** ((n - 69) / 12);          // MIDI note number to pitch

// The shape every sound has: up fast, then away. `to` is where it goes (effects or the band), `wet` how much room.
function env(vol, t, attack, dur, to, wet = 0.2) {
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + attack + dur);
  g.connect(to || out);
  if (wet > 0) { const s = ac.createGain(); s.gain.value = wet; g.connect(s); s.connect(room); }
  return g;
}

// A plain voice: one wave, optionally sliding in pitch and through a filter.
function tone(t, { f, f2, type = 'sine', dur = 0.2, vol = 0.2, attack = 0.005, cut, cut2, q = 1, wet, to, vib }) {
  const o = ac.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + attack + dur);
  if (vib) { const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = vib[0]; lg.gain.value = vib[1]; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + attack + dur + 0.05); }
  let last = o;
  if (cut) { const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = q; lp.frequency.setValueAtTime(cut, t); if (cut2) lp.frequency.exponentialRampToValueAtTime(cut2, t + attack + dur); o.connect(lp); last = lp; }
  last.connect(env(vol, t, attack, dur, to, wet));
  o.start(t); o.stop(t + attack + dur + 0.05);
}

// One wave bending another: the way to get bars, bells and glass. ratio sets the colour, index how bright.
function fm(t, { f, ratio = 3.5, index = 3, dur = 0.4, vol = 0.2, attack = 0.002, wet = 0.35, to, f2 }) {
  const car = ac.createOscillator(), mod = ac.createOscillator(), depth = ac.createGain();
  car.frequency.setValueAtTime(f, t); if (f2) car.frequency.exponentialRampToValueAtTime(f2, t + dur);
  mod.frequency.value = f * ratio;
  depth.gain.setValueAtTime(f * index, t); depth.gain.exponentialRampToValueAtTime(Math.max(1, f * index * 0.02), t + dur * 0.7);
  mod.connect(depth); depth.connect(car.frequency);
  car.connect(env(vol, t, attack, dur, to, wet));
  car.start(t); mod.start(t); car.stop(t + dur + 0.1); mod.stop(t + dur + 0.1);
}

let noiseBuf = null;
function hiss(t, { dur = 0.2, vol = 0.2, type = 'bandpass', f = 1000, f2, q = 1, attack = 0.003, wet = 0.15, to }) {
  if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const src = ac.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
  const flt = ac.createBiquadFilter(); flt.type = type; flt.Q.value = q;
  flt.frequency.setValueAtTime(f, t); if (f2) flt.frequency.exponentialRampToValueAtTime(f2, t + attack + dur);
  src.connect(flt); flt.connect(env(vol, t, attack, dur, to, wet));
  src.start(t, Math.random()); src.stop(t + attack + dur + 0.05);
}

// ---- instruments ----
const bar = (t, n, vol = 0.22, to) => { fm(t, { f: note(n), ratio: 4, index: 2.2, dur: 0.32, vol, to }); tone(t, { f: note(n), dur: 0.2, vol: vol * 0.5, to, wet: 0.1 }); };          // a marimba bar
const bell = (t, n, vol = 0.16, dur = 0.9, to) => fm(t, { f: note(n), ratio: 3.51, index: 4, dur, vol, wet: 0.5, to });
const glass = (t, n, vol = 0.1) => fm(t, { f: note(n), ratio: 7.1, index: 2, dur: 0.5, vol, wet: 0.6 });
const brass = (t, n, dur = 0.25, vol = 0.14, to) => { for (const d of [-7, 7]) tone(t, { f: note(n) * 2 ** (d / 1200), type: 'sawtooth', dur, vol: vol * 0.6, attack: 0.02, cut: 700, cut2: 2600, q: 2, to, wet: 0.3 }); };
const bass = (t, n, dur = 0.22, vol = 0.3, to) => { tone(t, { f: note(n), type: 'triangle', dur, vol, to, wet: 0 }); tone(t, { f: note(n), type: 'sawtooth', dur: dur * 0.6, vol: vol * 0.25, cut: 900, cut2: 200, to, wet: 0 }); };
const kick = (t, vol = 0.5, to) => { tone(t, { f: 150, f2: 42, dur: 0.22, vol, to, wet: 0.02 }); hiss(t, { dur: 0.02, vol: vol * 0.3, type: 'highpass', f: 1500, to, wet: 0 }); };
const snare = (t, vol = 0.25, to) => { hiss(t, { dur: 0.14, vol, type: 'bandpass', f: 2200, q: 0.7, to, wet: 0.25 }); tone(t, { f: 220, f2: 150, dur: 0.08, vol: vol * 0.6, to, wet: 0 }); };
const clap = (t, vol = 0.22, to) => { for (const d of [0, 0.012, 0.026]) hiss(t + d, { dur: 0.09, vol, type: 'bandpass', f: 1500, q: 1.2, to, wet: 0.3 }); };
const hat = (t, vol = 0.07, dur = 0.04, to) => hiss(t, { dur, vol, type: 'highpass', f: 7500, to, wet: 0 });
const whoosh = (t, dur = 0.22, vol = 0.2, f = 400, f2 = 3200) => hiss(t, { dur, vol, f, f2, q: 2.2, attack: dur * 0.4, wet: 0.2 });
const thud = (t, vol = 0.4) => { tone(t, { f: 110, f2: 38, dur: 0.3, vol, wet: 0.15 }); hiss(t, { dur: 0.12, vol: vol * 0.5, type: 'lowpass', f: 600, f2: 120, wet: 0.2 }); };
const run = (t, notes, gap, play) => notes.forEach((n, i) => play(t + i * gap, n));

// ---- effects ----
const FX = {
  // around the lobby
  join: (t) => { run(t, [72, 79], 0.09, (w, n) => bar(w, n, 0.24)); hiss(t, { dur: 0.05, vol: 0.12, type: 'highpass', f: 3000 }); },
  leave: (t) => run(t, [72, 65], 0.1, (w, n) => bar(w, n, 0.14)),
  nav: (t) => { bar(t, 84, 0.12); hiss(t, { dur: 0.03, vol: 0.06, type: 'highpass', f: 5000, wet: 0 }); },
  select: (t) => { thud(t, 0.2); run(t + 0.02, [72, 76, 79, 84], 0.045, (w, n) => bell(w, n, 0.1, 0.5)); },
  start: (t) => { whoosh(t, 0.5, 0.2, 200, 5000); kick(t + 0.5, 0.6); run(t + 0.5, [60, 64, 67, 72], 0, (w, n) => brass(w, n, 0.5, 0.14)); clap(t + 0.5); },
  tick: (t) => bar(t, 76, 0.16),
  go: (t) => { run(t, [72, 76, 79], 0, (w, n) => brass(w, n, 0.4, 0.14)); kick(t, 0.5); },
  buzzer: (t) => { for (const f of [110, 116]) tone(t, { f, type: 'sawtooth', dur: 0.5, vol: 0.16, cut: 900 }); },
  switch: (t) => { whoosh(t, 0.25, 0.2, 300, 4200); brass(t, 67, 0.12, 0.15); brass(t + 0.12, 72, 0.3, 0.16); clap(t + 0.12, 0.18); },
  // things games do
  coin: (t) => { bell(t, 88, 0.1, 0.25); bell(t + 0.06, 93, 0.12, 0.5); },
  pick: (t) => run(t, [72, 76, 79, 84], 0.055, (w, n) => bar(w, n, 0.16)),
  pop: (t) => { tone(t, { f: 620, f2: 140, dur: 0.1, vol: 0.28 }); hiss(t, { dur: 0.03, vol: 0.14, type: 'highpass', f: 2500, wet: 0.05 }); },
  hit: (t) => { hiss(t, { dur: 0.07, vol: 0.26, f: 900, q: 0.8 }); tone(t, { f: 170, f2: 60, dur: 0.1, vol: 0.3, wet: 0.05 }); },
  swing: (t) => whoosh(t, 0.16, 0.16, 500, 2800),
  shot: (t) => { whoosh(t, 0.12, 0.14, 900, 3600); bar(t, 67, 0.1); },
  zap: (t) => { for (let i = 0; i < 5; i++) tone(t + i * 0.022, { f: 900 + Math.random() * 2600, type: 'sawtooth', dur: 0.04, vol: 0.09, cut: 5000 }); hiss(t, { dur: 0.18, vol: 0.16, type: 'highpass', f: 4000, wet: 0.4 }); tone(t, { f: 90, f2: 50, dur: 0.2, vol: 0.2 }); },
  flame: (t) => { hiss(t, { dur: 0.42, vol: 0.22, type: 'lowpass', f: 400, f2: 2400, q: 1, attack: 0.08 }); hiss(t, { dur: 0.42, vol: 0.08, f: 3000, q: 4, attack: 0.1 }); },
  frost: (t) => { run(t, [96, 103, 98, 105], 0.035, (w, n) => glass(w, n, 0.07)); hiss(t, { dur: 0.35, vol: 0.1, type: 'highpass', f: 6000, attack: 0.05, wet: 0.5 }); },
  heal: (t) => run(t, [76, 79, 83, 88], 0.07, (w, n) => bell(w, n, 0.09, 0.7)),
  cast: (t) => { whoosh(t, 0.3, 0.16, 300, 4000); bell(t + 0.12, 84, 0.1, 0.8); },
  slam: (t) => { thud(t, 0.6); hiss(t, { dur: 0.5, vol: 0.2, type: 'lowpass', f: 900, f2: 100, wet: 0.5 }); },
  hurt: (t) => { for (const d of [0, 14]) tone(t, { f: 300 * 2 ** (d / 1200), f2: 110, type: 'sawtooth', dur: 0.18, vol: 0.12, cut: 1400, cut2: 400 }); },
  down: (t) => { run(t, [60, 56, 51], 0.14, (w, n) => bar(w, n, 0.2)); tone(t + 0.28, { f: 80, f2: 40, dur: 0.5, vol: 0.3 }); },
  up: (t) => run(t, [67, 72, 76, 79], 0.07, (w, n) => bell(w, n, 0.12, 0.6)),
  level: (t) => { run(t, [60, 64, 67, 72], 0.09, (w, n) => brass(w, n, 0.2, 0.13)); run(t + 0.36, [84, 88, 91], 0.05, (w, n) => bell(w, n, 0.08, 0.9)); },
  chest: (t) => { thud(t, 0.2); run(t + 0.05, [72, 76, 79, 84, 88, 91], 0.05, (w, n) => bell(w, n, 0.09, 0.8)); },
  portal: (t) => { whoosh(t, 0.9, 0.18, 150, 2400); run(t + 0.2, [57, 64, 69, 76], 0.12, (w, n) => bell(w, n, 0.07, 1.2)); },
  roar: (t) => { for (const d of [0, 9]) tone(t, { f: 75 * 2 ** (d / 1200), f2: 52, type: 'sawtooth', dur: 0.8, vol: 0.2, attack: 0.08, cut: 500, cut2: 1400, q: 5, vib: [11, 6] }); hiss(t, { dur: 0.8, vol: 0.14, type: 'lowpass', f: 500, attack: 0.1, wet: 0.5 }); },
  clink: (t) => fm(t, { f: 2100, ratio: 2.76, index: 3, dur: 0.12, vol: 0.12 }),
  splash: (t) => { hiss(t, { dur: 0.35, vol: 0.24, type: 'bandpass', f: 1800, f2: 500, q: 0.6, attack: 0.01, wet: 0.4 }); tone(t, { f: 300, f2: 90, dur: 0.15, vol: 0.2 }); },
  splat: (t) => { hiss(t, { dur: 0.12, vol: 0.24, type: 'lowpass', f: 1400, f2: 300 }); tone(t, { f: 220, f2: 70, dur: 0.12, vol: 0.22 }); },
  meow: (t) => { tone(t, { f: 620, f2: 880, type: 'triangle', dur: 0.12, vol: 0.12 }); tone(t + 0.11, { f: 880, f2: 520, type: 'triangle', dur: 0.32, vol: 0.13, vib: [7, 18] }); },
  boing: (t) => tone(t, { f: 180, f2: 520, type: 'triangle', dur: 0.22, vol: 0.22, vib: [28, 30] }),
  whistle: (t) => { tone(t, { f: 2300, type: 'sine', dur: 0.45, vol: 0.12, vib: [38, 90] }); hiss(t, { dur: 0.45, vol: 0.05, f: 2400, q: 12 }); },
  drum: (t) => { tone(t, { f: 190, f2: 120, dur: 0.18, vol: 0.4, wet: 0.2 }); hiss(t, { dur: 0.03, vol: 0.14, type: 'highpass', f: 2000 }); },
  heave: (t) => { thud(t, 0.3); brass(t, 48, 0.2, 0.1); },
  fuse: (t) => hiss(t, { dur: 0.1, vol: 0.06, type: 'highpass', f: 5000, wet: 0 }),
  boom: (t) => { thud(t, 0.8); hiss(t, { dur: 0.9, vol: 0.35, type: 'lowpass', f: 2400, f2: 80, wet: 0.6 }); tone(t, { f: 60, f2: 28, dur: 0.8, vol: 0.5 }); },
  toss: (t) => { whoosh(t, 0.2, 0.16, 600, 2400); FX.boing(t + 0.02); },
  right: (t) => run(t, [76, 84], 0.08, (w, n) => bell(w, n, 0.13, 0.5)),
  wrong: (t) => { for (const n of [50, 51]) tone(t, { f: note(n), type: 'square', dur: 0.26, vol: 0.09, cut: 800 }); },
  reel: (t) => fm(t, { f: 1500 + Math.random() * 300, ratio: 1.41, index: 2, dur: 0.03, vol: 0.05, wet: 0.05 }),
  bite: (t) => { FX.splash(t); bar(t + 0.03, 88, 0.2); bar(t + 0.13, 88, 0.2); },
  cheer: (t) => { hiss(t, { dur: 1.3, vol: 0.14, f: 1400, q: 0.5, attack: 0.25, wet: 0.5 }); for (let i = 0; i < 6; i++) clap(t + 0.1 + i * 0.12 + Math.random() * 0.05, 0.08); },
  win: (t) => { run(t, [[60, 64, 67], [65, 69, 72], [67, 71, 74], [72, 76, 79, 84]], 0.16, (w, ch) => ch.forEach((n) => brass(w, n, w - t > 0.4 ? 0.9 : 0.14, 0.11))); kick(t, 0.5); kick(t + 0.48, 0.6); clap(t + 0.48); run(t + 0.5, [84, 88, 91, 96], 0.07, (w, n) => bell(w, n, 0.08, 1.2)); FX.cheer(t + 0.5); },
  lose: (t) => run(t, [58, 57, 56, 55], 0.3, (w, n) => tone(w, { f: note(n), f2: note(n - (n === 55 ? 3 : 0.4)), type: 'sawtooth', dur: n === 55 ? 0.9 : 0.26, vol: 0.14, attack: 0.03, cut: 500, cut2: 1300, q: 6, vib: [6, n === 55 ? 9 : 2] })),
};

export function sound(kind, delay = 0) {
  if (audio.muted || !FX[kind]) return;
  const a = ctx(); if (!a) return;
  try { FX[kind](a.currentTime + delay); } catch { /* no sound is not worth an error */ }
}

// Plays the events in list that are newer than the last heard. Returns the newest id heard.
export function playNew(list, heard) {
  let top = heard, n = 0;
  for (const e of list || []) if (e.id > heard) { if (n++ < 5) sound(e.k); top = Math.max(top, e.id); }
  return top;
}

// ---- the band ----
// A tune is a tempo, a loop of chords (two beats each), and what each instrument plays in sixteenths.
const TUNES = {
  lobby: { bpm: 108, chords: [[60, 64, 67, 71], [57, 60, 64, 67], [65, 69, 72, 76], [67, 71, 74, 77]], roots: [36, 33, 41, 43],
    bass: 'x..x..x.x..x.x..', kick: 'x.......x..x....', clap: '....x.......x...', hat: 'x.xxx.xxx.xxx.xx', stab: '..x..x....x..x.x', lead: [0, 2, 3, 2, 1, 3, 2, 1] },
  play: { bpm: 126, chords: [[62, 65, 69], [58, 62, 65], [60, 64, 67], [57, 60, 64]], roots: [38, 34, 36, 33],
    bass: 'x.x.x.xxx.x.x.x.', kick: 'x...x...x...x...', clap: '....x.......x..x', hat: '..x...x...x...x.', stab: '', lead: [] },
  results: { bpm: 96, chords: [[60, 64, 67], [65, 69, 72], [57, 60, 64], [67, 71, 74]], roots: [36, 41, 33, 43],
    bass: 'x.......x.....x.', kick: 'x.......x.......', clap: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', stab: 'x.....x...x.....', lead: [3, 2, 1, 2] },
};
TUNES.shift = { bpm: 120, chords: [[57, 60, 64], [53, 57, 60], [60, 64, 67], [55, 59, 62]], roots: [33, 29, 36, 31],
  bass: 'x..x..x.x..x..x.', kick: 'x...x...x...x...', clap: '....x.......x...', hat: '..x...x...x...x.', stab: 'x.....x...x..x..', lead: [0, 1, 2, 1, 2, 0, 1, 2] };
let band = null;

export function music(name) {
  if (band && band.name === name) return;
  if (band) { clearInterval(band.timer); band = null; }
  const tune = TUNES[name];
  if (!tune || audio.muted || !audio.music) return;
  const a = ctx(); if (!a) return;
  band = { name, step: 0, next: a.currentTime + 0.1 };
  const sixteenth = 60 / tune.bpm / 4;
  band.timer = setInterval(() => {
    if (!band || audio.muted || !audio.music) return;
    // Write the next quarter second of the tune ahead of time, so it never stumbles.
    while (band.next < ac.currentTime + 0.25) {
      const s = band.step % 16, bar16 = Math.floor(band.step / 16), ci = Math.floor(band.step / 8) % tune.chords.length, t = band.next, on = (p) => p[s] === 'x';
      if (on(tune.kick)) kick(t, 0.5, bandOut);
      if (on(tune.clap)) clap(t, 0.16, bandOut);
      if (on(tune.hat)) hat(t, s % 4 === 2 ? 0.07 : 0.04, 0.03, bandOut);
      if (on(tune.bass)) bass(t, tune.roots[ci] + (s === 11 || s === 13 ? 7 : 0), sixteenth * 1.6, 0.34, bandOut);
      if (tune.stab && on(tune.stab)) for (const n of tune.chords[ci]) bar(t, n, 0.07, bandOut);
      if (tune.lead.length && bar16 % 4 >= 2 && s % 2 === 0) { const n = tune.chords[ci][tune.lead[(s / 2) % tune.lead.length] % tune.chords[ci].length] + 12; bell(t, n, 0.05, 0.4, bandOut); }
      band.next += sixteenth * (s % 2 ? 0.9 : 1.1);       // a little swing
      band.step++;
    }
  }, 60);
}

// The band, led by a game's own clock instead of running free. Call it every frame with
// where the game's music is (in beats) and its tempo; the band keeps steady time and only
// jumps to catch up when it has drifted far enough to hear. `layers` (0 to 3) is how full it
// plays: drums alone, then bass, then chords, then a tune on top. follow(null) stops it.
export function follow(name, beat = 0, bpm = 120, layers = 0) {
  if (!name) { if (band && band.led) { clearInterval(band.timer); band = null; } return; }
  const tune = TUNES[name];
  if (!tune || audio.muted || !audio.music) { if (band && band.led) { clearInterval(band.timer); band = null; } return; }
  const a = ctx(); if (!a) return;
  if (!band || !band.led || band.name !== name) {
    if (band) clearInterval(band.timer);
    band = { name, led: true, step: 0, next: 0, bpm, layers, seen: a.currentTime, synced: false };
    band.timer = setInterval(() => {
      if (!band || !band.led) return;
      if (ac.currentTime - band.seen > 0.7) { clearInterval(band.timer); band = null; return; }      // the game stopped calling: fall silent
      const six = 60 / band.bpm / 4;
      while (band.synced && band.next < ac.currentTime + 0.12) {
        const s = ((band.step % 16) + 16) % 16, ci = Math.floor(band.step / 8) % tune.chords.length, t = Math.max(band.next, ac.currentTime), on = (p) => p[s] === 'x', L = band.layers;
        if (on(tune.kick)) { kick(t, s === 0 ? 0.6 : 0.46, bandOut); if (s === 0) tone(t, { f: 55, dur: 0.18, vol: 0.2, to: bandOut, wet: 0 }); }
        if (on(tune.clap)) snare(t, 0.2, bandOut);
        if (on(tune.hat)) hat(t, 0.05, 0.03, bandOut);
        if (L >= 1 && on(tune.bass)) bass(t, tune.roots[((ci % 4) + 4) % 4], six * 1.6, 0.32, bandOut);
        if (L >= 2 && on(tune.stab)) for (const n of tune.chords[((ci % 4) + 4) % 4]) bar(t, n, 0.07, bandOut);
        if (L >= 3 && s % 2 === 0) { const ch = tune.chords[((ci % 4) + 4) % 4]; bell(t, ch[tune.lead[s / 2] % ch.length] + 12, 0.05, 0.35, bandOut); }
        band.next += six; band.step++;
      }
    }, 40);
  }
  band.bpm = bpm; band.layers = layers; band.seen = a.currentTime;
  const six = 60 / bpm / 4, want = beat * 4, have = band.step - (band.next - a.currentTime) / six;
  if (!band.synced || Math.abs(want - have) * six > 0.045) { band.step = Math.ceil(want + 0.03 / six); band.next = a.currentTime + (band.step - want) * six; band.synced = true; }
}

export function setMuted(m) { audio.muted = m; if (m && band) { clearInterval(band.timer); band = null; } }

// For checks: plays every effect once and reports any that fail to build.
export function tryAll() {
  const a = ctx(), bad = [];
  if (!a) return ['no audio'];
  for (const k of Object.keys(FX)) { try { FX[k](a.currentTime + 0.01); } catch (e) { bad.push(`${k}: ${e.message}`); } }
  for (const name of Object.keys(TUNES)) { try { music(name); } catch (e) { bad.push(`music ${name}: ${e.message}`); } }
  try { follow('shift', 3.2, 120, 3); follow('shift', 3.3, 138, 1); follow(null); } catch (e) { bad.push(`follow: ${e.message}`); }
  music(null);
  return bad;
}
export const kinds = () => Object.keys(FX);
