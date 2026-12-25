// Night Shift: who does which job this shift. Pure sums, no drawing, no clock.
//
// Fairness is the point. Over a run everyone should look up at the screen, look down at
// their phone, and work in a pair about equally often, and nobody gets the same job twice
// running.

// How many paired jobs a crew of n runs at once: none alone, one from two people, one more per four.
export function pairsFor(n, shift) {
  if (n < 2 || shift < 2) return 0;          // the first two shifts are solo, to learn the verbs
  return Math.max(1, Math.floor(n / 4));
}

const blank = () => ({ last: null, up: 0, down: 0, pair: 0, a: 0, jobs: {} });
const fewest = (list, score, rand) => { let best = [], low = Infinity; for (const x of list) { const v = score(x); if (v < low - 1e-9) { low = v; best = [x]; } else if (Math.abs(v - low) < 1e-9) best.push(x); } return best[Math.floor(rand() * best.length)]; };

// ids: the players, in joining order. catalog: [{ id, look: 'up' | 'down' | 'pair' }].
// history: what each has done so far (changed in place). prefer: jobs to deal first if they fit
// (a retry opens with what the crew did best last time).
// Returns { playerId: { job, role } } where role is 0, or 0 and 1 for the two halves of a pair.
export function deal(ids, shift, history, catalog, rand = Math.random, prefer = []) {
  const out = {}, left = [...ids];
  for (const id of ids) if (!history[id]) history[id] = blank();
  const note = (id, job, look, role) => { const h = history[id]; out[id] = { job, role }; h.last = job; h[look]++; h.jobs[job] = (h.jobs[job] || 0) + 1; if (look === 'pair' && role === 0) h.a++; };
  const take = (id) => left.splice(left.indexOf(id), 1)[0];

  // Pairs first: the two who have paired least, on the pair job they have done least.
  const pairJobs = catalog.filter((j) => j.look === 'pair');
  for (let k = 0; k < pairsFor(ids.length, shift) && left.length >= 2 && pairJobs.length; k++) {
    // Whoever has paired least goes first; anyone who paired last shift goes to the back, so a
    // big crew takes turns and nobody is handed the same paired job twice running.
    const turn = (id) => history[id].pair + (pairJobs.some((j) => j.id === history[id].last) ? 100 : 0);
    const p = take(fewest(left, turn, rand)), q = take(fewest(left, turn, rand));
    const taken = Object.values(out).map((o) => o.job);
    const job = fewest(pairJobs, (j) => (history[p].jobs[j.id] || 0) + (history[q].jobs[j.id] || 0) + (j.id === history[p].last || j.id === history[q].last ? 10 : 0) + (taken.includes(j.id) ? 5 : 0), rand);
    // Whoever has had the first half less takes it.
    const [first, second] = history[p].a <= history[q].a ? [p, q] : [q, p];
    note(first, job.id, 'pair', 0); note(second, job.id, 'pair', 1);
  }

  // Everyone else: the look they have had less of, and within it a job they have done least
  // (never the one they just did), spread so two people rarely share a job in one shift.
  for (const id of [...left]) {
    const h = history[id], taken = Object.values(out).map((o) => o.job);
    const look = h.up < h.down ? 'up' : h.down < h.up ? 'down' : rand() < 0.5 ? 'up' : 'down';
    const pool = catalog.filter((j) => j.look === look);
    const wish = shift === 0 ? prefer.find((j) => pool.some((p) => p.id === j) && !taken.includes(j)) : null;
    const job = wish ? pool.find((p) => p.id === wish) : fewest(pool, (j) => (h.jobs[j.id] || 0) + (j.id === h.last ? 100 : 0) + (taken.includes(j.id) ? 3 : 0), rand);
    note(id, job.id, look, 0);
  }
  return out;
}
