// Night Shift: the sums behind the meter. Targets, the bank, stars, and the line that says how
// close the crew came. Pure, so it can be tested without a clock.

export const BASE = 16;                 // points one worker is expected to make in a 16-second shift
export const SHIFTS = [0.55, 0.65, 0.8, 0.9, 1.0, 1.05, 1.1];   // how demanding each main shift is
export const FINALE = 4;                // short shifts at the end
export const STARS = [1, 1.17, 1.35];   // share of par for one, two and three stars

// What a shift asks of a crew of n. `tier` is the quiet difficulty; `half` marks a finale shift
// (half as long, but its points count double, so the target is the same size).
export const target = (n, shift, tier = 1) => Math.round(Math.max(1, n) * BASE * (SHIFTS[shift] ?? 1.1) * tier);

// Par for a whole run: every target met exactly.
export function par(n, tier = 1) {
  let sum = 0;
  for (let i = 0; i < SHIFTS.length + FINALE; i++) sum += target(n, i, tier);
  return sum;
}

// The end of a shift. Points over the target go into the bank; a shortfall is paid from it.
// Returns { hit, saved, bank }: saved is true when only the bank got the crew through.
export function settle(points, goal, bank) {
  if (points >= goal) return { hit: true, saved: false, bank: bank + (points - goal) };
  const need = goal - points;
  return need <= bank ? { hit: true, saved: true, bank: bank - need } : { hit: false, saved: false, bank: 0 };
}

// How a run came out, in words a crew wants to hear: how many stars, how far to the next,
// and what that distance means in shifts.
export function grade(total, n, tier = 1) {
  const p = par(n, tier), stars = STARS.filter((k) => total >= p * k).length;
  const next = stars < 3 ? Math.ceil(p * STARS[stars]) : null, gap = next == null ? 0 : Math.max(1, next - Math.floor(total));
  const shift = target(n, 4, tier), far = gap / shift;
  const names = ['a first star', 'two stars', 'three stars'];
  let line;
  if (stars === 3) line = 'Three stars. A perfect night.';
  else if (far <= 0.35) line = `Only ${gap} short of ${names[stars]}. A couple more clean hits would do it.`;
  else if (far <= 1.2) line = `${gap} short of ${names[stars]}: about one more good shift.`;
  else line = `${gap} short of ${names[stars]}: about ${Math.round(far)} good shifts. You know the jobs now.`;
  return { stars, total: Math.floor(total), par: p, next, gap, line };
}

// The quiet difficulty. `runs` is the stars of past runs, oldest first. Two in a row without a
// star eases the targets; three stars tightens them. Never by much, and never without limit.
export function nextTier(tier, runs) {
  const last = runs[runs.length - 1], prev = runs[runs.length - 2];
  if (last === 0 && prev === 0) return Math.max(0.6, Math.round(tier * 0.9 * 100) / 100);
  if (last === 3) return Math.min(1.5, Math.round(tier * 1.1 * 100) / 100);
  return tier;
}

// How close an action was to the beat it was meant for, in milliseconds (negative: early).
// beat: where the music is now, in beats. every/offset: which beats count (every 2, offset 1 is
// beats 2 and 4). late: how long ago the action really happened, in seconds (network delay and
// the crew's measured timing), so it is judged where it was made, not where it arrived.
export function offBeat(beat, bpm, every = 1, offset = 0, late = 0) {
  const at = beat - (late * bpm) / 60, k = Math.round((at - offset) / every), want = k * every + offset;
  return { ms: ((at - want) * 60000) / bpm, index: k, want };
}
