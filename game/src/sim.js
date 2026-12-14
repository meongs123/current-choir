// Pure deterministic simulation: no DOM, no canvas, no Math.random.
// Render reads this state; tests/bot-sim.mjs drives it headlessly.
import { makeRng } from './rng.js';
import { BANDS, SPECIES, byId, UPGRADES } from './data.js';

export const WORLD = { w: 1280, h: 720, surfaceY: 196, bottomY: 692, left: 76, right: 928 };
// Pacing (px/s hook travel). The tutorial cast sinks and rises slower so
// the first catch is earned by herding, not instant; a predator also
// circles longer before its first bite than before later bites.
export const PACING = { descend: 30, rise: 27, tutorialDescend: 18, tutorialRise: 19, biteArmFirst: 1.6, biteArm: 0.7 };
export const depthOfY = (y) => Math.max(0, Math.min(45, ((y - WORLD.surfaceY) / (WORLD.bottomY - WORLD.surfaceY)) * 45));
export const yOfDepth = (m) => WORLD.surfaceY + (m / 45) * (WORLD.bottomY - WORLD.surfaceY);
export const bandAt = (m) => BANDS.find((b) => m >= b.top && m < b.bottom) || BANDS[3];

export function createGame(seed) {
  return {
    seed, rng: makeRng(seed), coins: 40, harmony: 0, castNo: 0, castsLeft: 14,
    time: 'dawn', weather: 'calm', habitat: 'mangrove', bait: 'crumb',
    upgrades: { current: 0, line: 0, stringer: 0 },
    journal: {}, aquarium: [], log: [], daySold: 0, dayKept: 0, dayReleased: 0,
    bestCatch: null, tutorialDone: false,
  };
}
export const upgradeValue = (g, id) => UPGRADES.find((u) => u.id === id).levels[g.upgrades[id]];
export const upgradeCost = (g, id) => {
  const u = UPGRADES.find((x) => x.id === id);
  return g.upgrades[id] >= u.costs.length ? null : u.costs[g.upgrades[id]];
};

function contextWeight(g, sp) {
  let w = 1;
  if (g.time === 'night' && (sp.id === 'koi' || sp.id === 'drum' || sp.id === 'levi')) w *= 1.9;
  if (g.time === 'dawn' && sp.behavior === 'curious') w *= 1.5;
  if (g.time === 'dusk' && sp.behavior === 'greedy') w *= 1.5;
  if (g.weather === 'rain' && sp.behavior === 'bottom') w *= 1.6;
  if (g.weather === 'wind' && sp.behavior === 'schooling') w *= 1.4;
  if (g.habitat === 'kelp' && sp.behavior === 'shy') w *= 1.7;
  if (g.habitat === 'mangrove' && sp.behavior === 'ambusher') w *= 1.6;
  if (sp.rarity === 'legendary') w *= 0.25 + g.harmony * 0.22;
  if (sp.rarity === 'epic') w *= 0.8 + g.harmony * 0.08;
  return w;
}

// One cast's river: schools you herd, singles you tempt, a predator below.
export function spawnRiver(g) {
  const rng = g.rng, fish = [];
  const add = (id, x, y, leader = null) => {
    const sp = byId[id];
    const f = {
      sp, x, y, vx: rng.range(-14, 14), vy: rng.range(-6, 6),
      dir: rng.chance(0.5) ? 1 : -1, phase: rng.range(0, 6.28),
      homeY: y, leader, state: 'wander', herded: 0, caught: false, spooked: 0,
    };
    fish.push(f); return f;
  };
  const school = (id, n, cx, cy, spread) => {
    const lead = add(id, cx, cy);
    for (let i = 1; i < n; i++) add(id, cx + rng.range(-spread, spread), cy + rng.range(-spread * 0.42, spread * 0.42), lead);
    return lead;
  };
  // The Kelp Gate sprat wall: one band-dominant school you must pulse apart.
  school('sprat', 15, rng.range(380, 620), yOfDepth(rng.range(21, 26)), 120);
  school('minnow', 8, rng.range(260, 520), yOfDepth(rng.range(3, 6)), 90);
  school('bream', 7, rng.range(420, 700), yOfDepth(rng.range(11, 15)), 95);
  const singles = ['perch', 'perch', 'goby', 'darter', 'catfish', 'snapper', 'snapper', 'eel', 'koi', 'grouper', 'drum'];
  for (const id of singles) {
    const sp = byId[id];
    if (!rng.chance(Math.min(0.95, 0.62 * contextWeight(g, sp)))) continue;
    const band = BANDS.find((b) => b.id === sp.band);
    add(id, rng.range(150, 880), yOfDepth(rng.range(band.top + 1, band.bottom - 1)));
  }
  // Predators live where you must deliberately pass.
  add('pike', rng.range(560, 860), yOfDepth(rng.range(33, 39)));
  if (rng.chance(0.16 + g.harmony * 0.09)) add('levi', rng.range(300, 700), yOfDepth(rng.range(38, 43)));
  return fish;
}

// Current Pulse: a ring from the bait. Curious/greedy/schooling fish turn
// toward the bait, shy fish bolt outward (separating the school), ambushers
// hold, predators notice the commotion and drift toward small fish.
export function firePulse(g, fish, hook) {
  const radius = upgradeValue(g, 'current');
  let herded = 0, scattered = 0;
  for (const f of fish) {
    if (f.caught) continue;
    const dx = hook.x - f.x, dy = hook.y - f.y;
    const d = Math.hypot(dx, dy);
    if (d > radius || d < 1) continue;
    const baitPull = f.sp.baits[g.bait] || 1;
    const p = Math.min(0.96, f.sp.pulse * (0.55 + baitPull * 0.45));
    if (!g.rng.chance(p)) continue;
    const ux = dx / d, uy = dy / d, sp = f.sp.speed;
    if (f.sp.behavior === 'shy') {
      f.vx = -ux * sp * 2.4; f.vy = -uy * sp * 1.6; f.spooked = 1.4; scattered++;
    } else if (f.sp.behavior === 'predator') {
      f.vx = ux * sp * 0.55; f.vy = uy * sp * 0.4; f.state = 'stalk';
    } else if (f.sp.behavior === 'ambusher' || f.sp.behavior === 'bottom') {
      f.vx = ux * sp * 0.8; f.vy = uy * sp * 0.35; f.herded = 2.2; herded++;
    } else {
      f.vx = ux * sp * 1.9; f.vy = uy * sp * 1.5; f.herded = 2.6; herded++;
      if (f.leader) { f.leader.herded = Math.max(f.leader.herded, 2.2); }
    }
    f.dir = f.vx >= 0 ? 1 : -1;
  }
  return { herded, scattered, radius };
}

export function stepFish(g, fish, hook, dt, released) {
  for (const f of fish) {
    if (f.caught) continue;
    const sp = f.sp;
    f.phase += dt * (2 + sp.speed / 28);
    f.herded = Math.max(0, f.herded - dt);
    f.spooked = Math.max(0, f.spooked - dt);
    const dx = hook.x - f.x, dy = hook.y - f.y, d = Math.hypot(dx, dy) || 1;
    let ax = 0, ay = 0;
    const baitPull = sp.baits[g.bait] || 1;
    if (f.herded > 0) { ax += (dx / d) * 90; ay += (dy / d) * 70; }
    else if (sp.behavior === 'schooling' && f.leader && !f.leader.caught) {
      ax += (f.leader.x - f.x) * 0.55; ay += (f.leader.y - f.y) * 0.8;
    } else if (sp.behavior === 'curious' && d < 230) { ax += (dx / d) * 42 * baitPull; ay += (dy / d) * 34 * baitPull; }
    else if (sp.behavior === 'greedy' && d < 320) { ax += (dx / d) * 78 * baitPull; ay += (dy / d) * 58 * baitPull; }
    else if (sp.behavior === 'shy' && d < 150) { ax -= (dx / d) * 130; ay -= (dy / d) * 60; }
    else if (sp.behavior === 'ambusher') {
      if (d < 120) { ax += (dx / d) * 190 * baitPull; ay += (dy / d) * 130 * baitPull; }
      else { ax += (150 - f.x) * 0.12; ay += (f.homeY - f.y) * 0.7; }
    } else if (sp.behavior === 'bottom') { ay += (f.homeY + 26 - f.y) * 0.9; ax += Math.sin(f.phase * 0.4) * 7; }
    else if (sp.behavior === 'predator') {
      const prey = released || nearestSmall(fish, f);
      const tx = prey ? prey.x : hook.x, ty = prey ? prey.y : hook.y;
      const pd = Math.hypot(tx - f.x, ty - f.y) || 1;
      const hunger = released ? 1.5 : (g.bait === 'live' ? 1.05 : 0.42);
      if (pd < 430) { ax += ((tx - f.x) / pd) * 66 * hunger; ay += ((ty - f.y) / pd) * 48 * hunger; }
      else ay += (f.homeY - f.y) * 0.5;
    }
    // Wander + band loyalty keep the river readable, not random soup.
    ax += Math.sin(f.phase * 0.7 + f.homeY) * 10;
    ay += (f.homeY - f.y) * (f.herded > 0 ? 0.06 : 0.34);
    f.vx += ax * dt; f.vy += ay * dt;
    const vmax = sp.speed * (f.spooked > 0 ? 2.6 : f.herded > 0 ? 1.9 : 1.05);
    const v = Math.hypot(f.vx, f.vy);
    if (v > vmax) { f.vx *= vmax / v; f.vy *= vmax / v; }
    f.vx *= 0.985; f.vy *= 0.97;
    f.x += f.vx * dt; f.y += f.vy * dt;
    if (f.x < WORLD.left + 26) { f.x = WORLD.left + 26; f.vx = Math.abs(f.vx); }
    if (f.x > WORLD.right - 26) { f.x = WORLD.right - 26; f.vx = -Math.abs(f.vx); }
    f.y = Math.max(WORLD.surfaceY + 18, Math.min(WORLD.bottomY - 14, f.y));
    if (Math.abs(f.vx) > 4) f.dir = f.vx >= 0 ? 1 : -1;
  }
}
function nearestSmall(fish, pred) {
  let best = null, bd = 1e9;
  for (const f of fish) {
    if (f === pred || f.caught || f.sp.behavior === 'predator' || f.sp.size > 1) continue;
    const d = Math.hypot(f.x - pred.x, f.y - pred.y);
    if (d < bd) { bd = d; best = f; }
  }
  return best;
}

// Bite window: 1050ms telegraph, strike at the end. Press in the last
// 220ms = perfect, last 520ms = good, earlier spooks it, never = stolen.
export const BITE = { telegraphMs: 1050, perfectMs: 220, goodMs: 520 };
export function gradeBite(pressAtMs) {
  if (pressAtMs === null || pressAtMs > BITE.telegraphMs + 120) return 'miss';
  const remain = BITE.telegraphMs - pressAtMs;
  if (remain <= BITE.perfectMs && remain >= -120) return 'perfect';
  if (remain <= BITE.goodMs) return 'good';
  return 'spooked';
}

// Tension fight. Hold to reel (progress, tension climbs), release to slack.
// Surges are telegraphed 600ms ahead with a direction: brace against it
// (move opposite) and let go, or tension spikes. Slack too long and the
// hook slips. >=90 tension for 400ms snaps the line.
export function createFight(rng, sp) {
  return {
    sp, progress: 0, tension: 38, time: 0, state: 'calm', stateT: rng.range(1.1, 1.9),
    surgeDir: 1, dangerT: 0, slackT: 0, strength: rng.range(0.88, 1.38) * (sp.id === 'levi' ? 1.4 : 1),
    need: rng.range(0.98, 1.23), outcome: null, quality: 'good',
  };
}
export function stepFight(rng, ft, input, dt) {
  if (ft.outcome) return ft;
  ft.time += dt; ft.stateT -= dt;
  if (ft.stateT <= 0) {
    if (ft.state === 'calm') { ft.state = 'telegraph'; ft.stateT = 0.6; ft.surgeDir = rng.chance(0.5) ? -1 : 1; }
    else if (ft.state === 'telegraph') { ft.state = 'surge'; ft.stateT = rng.range(0.65, 0.95); }
    else { ft.state = 'calm'; ft.stateT = rng.range(1.0, 1.8) / ft.strength; }
  }
  const surging = ft.state === 'surge';
  if (input.reel) {
    ft.progress += dt * 0.087 * (ft.quality === 'perfect' ? 1.18 : 1);
    ft.tension += dt * (19.5 * ft.strength + (surging ? 44 : 0));
    ft.slackT = 0;
  } else {
    ft.tension -= dt * 23;
    ft.progress -= dt * 0.016;
    if (ft.tension < 16) ft.slackT += dt; else ft.slackT = 0;
  }
  if (surging) {
    if (input.dir === -ft.surgeDir) ft.tension -= dt * 11;       // braced against it
    else if (input.dir === ft.surgeDir) ft.tension += dt * 19;  // dragged with it
    ft.progress -= dt * 0.026 * ft.strength;
  }
  ft.tension = Math.max(0, Math.min(110, ft.tension));
  ft.progress = Math.max(0, ft.progress);
  if (ft.tension >= 88) ft.dangerT += dt; else ft.dangerT = Math.max(0, ft.dangerT - dt * 2);
  if (ft.dangerT >= 0.4) ft.outcome = 'snapped';
  else if (ft.slackT > 1.3 && rng.chance(dt * 0.65)) ft.outcome = 'slipped';
  else if (ft.progress >= ft.need) ft.outcome = 'landed';
  else if (ft.time > 34) ft.outcome = 'escaped';
  return ft;
}

// Expected catch-value share per bait across bands/contexts (bot gate:
// no bait dominant >60%, none dead). Uses the same attraction table.
export function baitShares() {
  const totals = { crumb: 0, shrimp: 0, glow: 0, live: 0 };
  for (const sp of SPECIES) {
    const bandW = { sunlit: 1, roots: 0.95, kelp: 0.85, choir: 0.55 }[sp.band];
    const schoolW = sp.behavior === 'schooling' ? 6 : 1;
    for (const b of Object.keys(totals)) {
      totals[b] += sp.value * bandW * schoolW * (sp.baits[b] || 0) * (0.4 + sp.pulse);
    }
  }
  const sum = Object.values(totals).reduce((a, b) => a + b, 0);
  return Object.fromEntries(Object.entries(totals).map(([k, v]) => [k, v / sum]));
}
