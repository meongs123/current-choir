// Bot gate for CURRENT CHOIR. Drives the real sim (bite grading, tension
// fight, bait table, river spawn) with three policies and prints the gates:
// spam <15% predator success, rhythm 55-75%, optimal <90%, no bait >60%
// or dead, first catch reachable inside the tutorial cast.
// Run: node tests/bot-sim.mjs [fightsPerPolicy]
import { makeRng } from '../game/src/rng.js';
import { byId } from '../game/src/data.js';
import {
  createGame, spawnRiver, stepFish, firePulse, gradeBite,
  createFight, stepFight, baitShares, yOfDepth, PACING, BITE,
} from '../game/src/sim.js';

const N = Number(process.argv[2] || 600);
const DT = 1 / 60;

// A policy = bite press timing + fight input rule. Reaction noise is seeded.
function runFight(policy, seed) {
  const rng = makeRng(seed);
  const sp = rng.chance(0.22) ? byId.levi : byId.pike;
  // bite: press time measured from telegraph start (strike at BITE.telegraphMs)
  let press;
  if (policy === 'spam') press = rng.range(60, 620);            // mashes early
  else if (policy === 'rhythm') press = BITE.telegraphMs - Math.abs(rng.range(-40, 380));
  else press = BITE.telegraphMs - Math.abs(rng.range(-15, 260)); // optimal, not omniscient
  const grade = gradeBite(press);
  if (grade !== 'perfect' && grade !== 'good') return { landed: false, grade };
  const ft = createFight(rng, sp);
  ft.quality = grade;
  let reactT = 0, held = false;
  while (!ft.outcome && ft.time < 40) {
    let input;
    if (policy === 'spam') input = { reel: true, dir: 0 };
    else if (policy === 'rhythm') {
      reactT -= DT;
      if (reactT <= 0) { // re-decide every ~180ms, human-ish
        reactT = 0.18;
        held = ft.tension < 56 && ft.state !== 'surge';
      }
      input = { reel: held, dir: ft.state === 'telegraph' || ft.state === 'surge' ? -ft.surgeDir : 0 };
    } else {
      input = {
        reel: ft.tension < 66 && ft.state !== 'surge',
        dir: ft.state === 'calm' ? 0 : -ft.surgeDir,
      };
    }
    stepFight(rng, ft, input, DT);
  }
  return { landed: ft.outcome === 'landed', grade, outcome: ft.outcome, time: ft.time };
}

const results = {};
for (const policy of ['spam', 'rhythm', 'optimal']) {
  let landed = 0, perfect = 0;
  for (let i = 0; i < N; i++) {
    const r = runFight(policy, 91000 + i * 17 + policy.length * 131);
    if (r.landed) landed++;
    if (r.grade === 'perfect') perfect++;
  }
  results[policy] = landed / N;
  console.log(`${policy.padEnd(8)} predator landed ${(100 * landed / N).toFixed(1)}%  perfect-hook ${(100 * perfect / N).toFixed(1)}%  (${N} fights)`);
}

const shares = baitShares();
console.log('bait catch-value share:', Object.entries(shares).map(([k, v]) => `${k} ${(100 * v).toFixed(1)}%`).join(' · '));

// First-catch reachability: tutorial cast, pulse-herd then sweep the rise.
function firstCatchSeconds(seed) {
  const g = createGame(seed);
  g.bait = 'crumb';
  const fish = spawnRiver(g);
  const hook = { x: 520, y: yOfDepth(2) };
  let t = 0, caught = 0;
  // descend to 14m pulsing every 1.15s, steering toward nearest school
  while (hook.y < yOfDepth(14) && t < 30) {
    hook.y += PACING.tutorialDescend * DT; t += DT;
    if (Math.floor(t / 1.15) !== Math.floor((t - DT) / 1.15)) firePulse(g, fish, hook);
    stepFish(g, fish, hook, DT, null);
  }
  while (hook.y > yOfDepth(1) && t < 60) {
    hook.y -= PACING.tutorialRise * DT; t += DT;
    if (Math.floor(t / 1.15) !== Math.floor((t - DT) / 1.15)) firePulse(g, fish, hook);
    // steer toward nearest uncaught small fish (rhythm player)
    let best = null, bd = 1e9;
    for (const f of fish) {
      if (f.caught || f.sp.behavior === 'predator') continue;
      const d = Math.hypot(f.x - hook.x, f.y - hook.y);
      if (d < bd) { bd = d; best = f; }
    }
    if (best) hook.x += Math.sign(best.x - hook.x) * Math.min(Math.abs(best.x - hook.x), 265 * DT);
    stepFish(g, fish, hook, DT, null);
    for (const f of fish) {
      if (!f.caught && f.sp.behavior !== 'predator' && Math.hypot(f.x - hook.x, f.y - hook.y) < 40 + f.sp.size * 16) {
        f.caught = true; caught++;
        if (caught === 1) return t;
      }
    }
  }
  return t;
}
const fc = [];
for (let i = 0; i < 60; i++) fc.push(firstCatchSeconds(4200 + i * 31));
fc.sort((a, b) => a - b);
console.log(`first catch: median ${fc[30].toFixed(1)}s  p90 ${fc[54].toFixed(1)}s  (gate: slowed tutorial, 6s <= median <= 90s)`);

const gates = [
  ['spam < 15%', results.spam < 0.15],
  ['rhythm 55-75%', results.rhythm >= 0.55 && results.rhythm <= 0.75],
  ['optimal < 90% and > rhythm', results.optimal < 0.90 && results.optimal > results.rhythm],
  ['no bait > 60%', Math.max(...Object.values(shares)) <= 0.60],
  ['no bait dead (<5% share)', Math.min(...Object.values(shares)) >= 0.05],
  ['first catch median 6-90s (slowed tutorial)', fc[30] >= 6 && fc[30] <= 90],
];
let all = true;
for (const [name, ok] of gates) { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`); all &&= ok; }
process.exit(all ? 0 : 1);
