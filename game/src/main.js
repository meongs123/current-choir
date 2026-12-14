// CURRENT CHOIR main: input + phase machine. Sim lives in sim.js,
// drawing in render.js; this file only decides what happens next.
import { SPECIES, BAITS, UPGRADES, byId, RARITY_COLOR } from './data.js';
import { seedFromUrl } from './rng.js';
import {
  WORLD, createGame, spawnRiver, stepFish, firePulse, gradeBite,
  createFight, stepFight, upgradeValue, upgradeCost, depthOfY, yOfDepth, PACING,
} from './sim.js';
import { drawScene } from './render.js';
import { sfx, toggleMute } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
// 1.5x supersampling: render at 1920x1080, CSS downscales to 1280x720,
// so sprites, rays and labels stay painterly-crisp at judge size.
canvas.width = 1920; canvas.height = 1080;
ctx.scale(1.5, 1.5);
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

const S = {
  game: createGame(seedFromUrl()),
  data: { SPECIES },
  phase: 'idle', fish: [], stringer: [], tally: [], tallyExtra: [], tallyIdx: 0,
  hook: { x: 560, y: WORLD.surfaceY + 26 }, targetDepth: 16,
  pulses: [], popups: [], callouts: [], buttons: [],
  pulseCd: 0, bite: null, biteArmT: 0, biteWarned: false, bitesSeen: 0, fight: null, released: null, showLog: false,
  prompt: '', controls: '', keys: new Set(), mouse: { x: 560, y: 300, down: false },
  castTimer: 0, firstCatchAt: null, muted: false,
};
S.fish = spawnRiver(S.game);

function popup(x, y, textStr, color = '#ffe9b8') {
  S.popups.push({ x, y, text: textStr, color, life: 1.9 });
}
function stringerUsed() { return S.stringer.reduce((a, f) => a + f.sp.slots, 0); }
function stringerCap() { return upgradeValue(S.game, 'stringer'); }

function startCast() {
  const g = S.game;
  const bait = BAITS.find((b) => b.id === g.bait);
  if (bait.cost > g.coins) { g.bait = 'crumb'; popup(500, 220, 'bait too dear - Crumb rigged', '#ffb59a'); }
  else g.coins -= bait.cost;
  S.fish = spawnRiver(g);
  S.stringer = []; S.tallyExtra = []; S.released = null; S.bite = null; S.fight = null; S.biteArmT = 0; S.biteWarned = false;
  S.hook = { x: 560, y: WORLD.surfaceY + 24 };
  S.targetDepth = Math.min(S.targetDepth, upgradeValue(g, 'line'));
  S.phase = 'descend'; S.castTimer = 0;
  sfx.splash();
}
function beginRise() {
  if (S.phase !== 'descend') return;
  S.phase = 'rise';
  popup(S.hook.x, S.hook.y - 44, 'RISE - sweep the school!', '#8fd0c0');
}
function doPulse() {
  if (S.pulseCd > 0 || (S.phase !== 'descend' && S.phase !== 'rise')) return;
  S.pulseCd = 1.15;
  const r = firePulse(S.game, S.fish, S.hook);
  S.pulses.push({ r: 12, max: r.radius });
  sfx.pulse();
  if (r.herded) popup(S.hook.x, S.hook.y - 52, `current herds ${r.herded} fish`, '#a0f0dc');
  else if (r.scattered) popup(S.hook.x, S.hook.y - 52, `shy fish scatter (${r.scattered})`, '#c9d8e8');
}
function catchFish(f) {
  f.caught = true;
  S.stringer.push(f);
  if (S.firstCatchAt === null) S.firstCatchAt = S.castTimer;
  const rare = f.sp.rarity !== 'common';
  popup(f.x, f.y - 34, `${f.sp.name} +${f.sp.value}c ${f.sp.rarity}`, RARITY_COLOR[f.sp.rarity]);
  sfx.catch(rare);
}
function releaseSmallest() {
  if (S.phase !== 'rise' || !S.stringer.length || S.released) return;
  let idx = 0;
  S.stringer.forEach((f, i) => { if (f.sp.value < S.stringer[idx].sp.value) idx = i; });
  const [f] = S.stringer.splice(idx, 1);
  f.caught = false; f.x = S.hook.x + 30; f.y = S.hook.y + 16; f.vx = 40; f.vy = 10;
  S.released = f;
  popup(f.x, f.y - 40, `released ${f.sp.name} - predator bait! slot freed`, '#ffd76a');
  sfx.splash();
}
function triggerBite(pred) {
  S.bite = { fish: pred, t: 0 };
  S.phase = 'bite';
  sfx.bite();
}
function resolveBite(pressMs) {
  S.bitesSeen++; S.biteArmT = 0; S.biteWarned = false;
  const grade = gradeBite(pressMs);
  const pred = S.bite.fish;
  S.bite = null;
  if (grade === 'perfect' || grade === 'good') {
    S.fight = createFight(S.game.rng, pred.sp);
    S.fight.quality = grade; S.fight.fish = pred;
    S.phase = 'fight';
    popup(pred.x, pred.y - 70, grade === 'perfect' ? 'PERFECT HOOK!' : 'hooked!', '#ffd76a');
    grade === 'perfect' ? sfx.perfect() : sfx.catch(true);
  } else {
    // Fail state with teeth: it steals from the stringer and scatters the school.
    if (S.stringer.length) {
      const stolen = S.stringer.splice(S.stringer.length - 1, 1)[0];
      popup(pred.x, pred.y - 70, `${grade}! ${pred.sp.name} steals your ${stolen.sp.name}`, '#ff9a7a');
    } else popup(pred.x, pred.y - 70, `${grade}! predator scatters the school`, '#ff9a7a');
    for (const f of S.fish) if (!f.caught && f.sp.behavior === 'schooling') { f.vx += (f.x - pred.x) * 0.9; f.spooked = 1.6; }
    pred.vx = -pred.dir * 160; pred.homeY = yOfDepth(38);
    S.released = null;
    S.phase = 'rise';
    sfx.snap();
  }
}
function endFight() {
  const ft = S.fight, pred = ft.fish;
  S.fight = null; S.released = null;
  if (ft.outcome === 'landed') {
    pred.caught = true;
    if (stringerUsed() + pred.sp.slots <= stringerCap()) S.stringer.push(pred);
    else S.tallyExtra.push(pred);
    popup(S.hook.x, S.hook.y - 60, `${pred.sp.name} LANDED +${pred.sp.value}c`, '#ffd76a');
    sfx.perfect();
    S.phase = 'rise';
  } else if (ft.outcome === 'snapped') {
    const lost = S.stringer.splice(0, Math.ceil(S.stringer.length / 2));
    popup(S.hook.x, S.hook.y - 60, `LINE SNAPPED - lost ${lost.length} fish`, '#ff9a7a');
    sfx.snap();
    surface();
  } else {
    popup(S.hook.x, S.hook.y - 60, ft.outcome === 'slipped' ? 'hook slipped - too slack' : 'it escaped deep', '#ffb59a');
    sfx.snap();
    S.phase = 'rise';
  }
}
function surface() {
  S.tally = [...S.stringer, ...S.tallyExtra];
  S.stringer = []; S.tallyExtra = []; S.tallyIdx = 0;
  S.phase = 'tally'; S.bite = null; S.fight = null; S.released = null;
  S.tally.forEach((f, i) => setTimeout(() => sfx.coin(i), i * 110));
}
function tallyAct(action, idx = S.tallyIdx) {
  const f = S.tally[idx];
  if (!f) return;
  const g = S.game;
  g.journal[f.sp.id] = (g.journal[f.sp.id] || 0) + 1;
  if (!g.bestCatch || f.sp.value > g.bestCatch.value) g.bestCatch = f.sp;
  if (action === 'sell') { g.coins += f.sp.value; g.daySold += f.sp.value; sfx.coin(2); }
  if (action === 'keep') { g.aquarium.push(f.sp); g.dayKept++; g.harmony += f.sp.rarity === 'rare' || f.sp.rarity === 'epic' ? 1 : 0; sfx.catch(true); }
  if (action === 'release') { g.harmony += 1; g.dayReleased++; sfx.splash(); }
  S.tally.splice(idx, 1);
  S.tallyIdx = Math.min(S.tallyIdx, Math.max(0, S.tally.length - 1));
  if (!S.tally.length) nextCastSetup();
}
function nextCastSetup() {
  const g = S.game;
  g.castNo++; g.castsLeft--;
  g.tutorialDone = true;
  if (g.castsLeft <= 0) { S.phase = 'dayend'; return; }
  // The river changes: time and weather rotate, habitat is your choice.
  const times = ['dawn', 'dusk', 'night'], weathers = ['calm', 'rain', 'wind'];
  g.time = times[g.castNo % 3];
  if (g.castNo % 2 === 0) g.weather = weathers[(g.castNo / 2 | 0) % 3];
  S.fish = spawnRiver(g);
  S.hook = { x: 560, y: WORLD.surfaceY + 26 };
  S.phase = 'idle';
}
function buyUpgrade(id) {
  const g = S.game, cost = upgradeCost(g, id);
  if (cost === null) { popup(1100, 330, 'already MAX', '#ffb59a'); return; }
  if (g.coins < cost) { popup(1100, 330, `need ${cost}c - sell fish first`, '#ffb59a'); return; }
  g.coins -= cost; g.upgrades[id]++;
  popup(1100, 330, `${UPGRADES.find((u) => u.id === id).name} upgraded!`, '#ffd76a');
  sfx.perfect();
}

// ---------- input ----------
addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if ([' ', 'arrowup', 'arrowdown', 'tab'].includes(k)) e.preventDefault();
  if (e.repeat) { S.keys.add(k); return; }
  S.keys.add(k);
  const g = S.game;
  if (k === 'm') { S.muted = toggleMute(); return; }
  if (k === 'l' || k === 'tab') { S.showLog = !S.showLog; return; }
  if (S.showLog && k === 'h') { g.habitat = g.habitat === 'mangrove' ? 'kelp' : 'mangrove'; S.fish = spawnRiver(g); return; }
  if (S.phase === 'tally') {
    if (k === '1') tallyAct('sell');
    if (k === '2') tallyAct('keep');
    if (k === '3') tallyAct('release');
    if (k === 'arrowdown' || k === 's') S.tallyIdx = Math.min(S.tally.length - 1, S.tallyIdx + 1);
    if (k === 'arrowup' || k === 'w') S.tallyIdx = Math.max(0, S.tallyIdx - 1);
    return;
  }
  if (k === '7') buyUpgrade('current');
  if (k === '8') buyUpgrade('line');
  if (k === '9') buyUpgrade('stringer');
  if (S.phase === 'idle') {
    if (['1', '2', '3', '4'].includes(k)) g.bait = BAITS[Number(k) - 1].id;
    if (k === 'h') { g.habitat = g.habitat === 'mangrove' ? 'kelp' : 'mangrove'; S.fish = spawnRiver(g); }
    if (k === 'w' || k === 'arrowup') S.targetDepth = Math.max(4, S.targetDepth - 2);
    if (k === 's' || k === 'arrowdown') S.targetDepth = Math.min(upgradeValue(g, 'line'), S.targetDepth + 2);
    if (k === ' ' || k === 'enter') startCast();
  } else if (S.phase === 'descend') {
    if (k === ' ') doPulse();
    if (k === 'enter' || k === 'r') beginRise();
    if (k === 'w' || k === 'arrowup') S.targetDepth = Math.max(4, S.targetDepth - 2);
    if (k === 's' || k === 'arrowdown') S.targetDepth = Math.min(upgradeValue(g, 'line'), S.targetDepth + 2);
  } else if (S.phase === 'rise') {
    if (k === ' ') doPulse();
    if (k === 'x') releaseSmallest();
  } else if (S.phase === 'bite') {
    if (k === ' ') resolveBite(S.bite.t * 1000);
  } else if (S.phase === 'dayend' && k === 'enter') {
    const keep = { upgrades: g.upgrades, aquarium: g.aquarium, journal: g.journal, coins: g.coins, harmony: g.harmony };
    S.game = Object.assign(createGame(g.seed + 1), keep);
    S.fish = spawnRiver(S.game); S.phase = 'idle';
  }
});
addEventListener('keyup', (e) => S.keys.delete(e.key.toLowerCase()));
canvas.addEventListener('pointermove', (e) => {
  const r = canvas.getBoundingClientRect();
  S.mouse.x = (e.clientX - r.left) * (1280 / r.width);
  S.mouse.y = (e.clientY - r.top) * (720 / r.height);
});
canvas.addEventListener('pointerdown', (e) => {
  const r = canvas.getBoundingClientRect();
  const x = (e.clientX - r.left) * (1280 / r.width), y = (e.clientY - r.top) * (720 / r.height);
  S.mouse.down = true;
  for (const b of S.buttons) {
    if (x < b.x || x > b.x + b.w || y < b.y || y > b.y + b.h) continue;
    if (b.id.startsWith('upgrade:')) buyUpgrade(b.id.slice(8));
    else if (b.id.startsWith('bait:') && S.phase === 'idle') S.game.bait = b.id.slice(5);
    else if (b.id.startsWith('tally:')) { const [, act, idx] = b.id.split(':'); tallyAct(act, Number(idx)); }
    else if (b.id.startsWith('habitat:')) { S.game.habitat = b.id.slice(8); S.fish = spawnRiver(S.game); }
    return;
  }
  if (S.phase === 'idle') startCast();
  else if (S.phase === 'bite') resolveBite(S.bite.t * 1000);
  else doPulse();
});
addEventListener('pointerup', () => { S.mouse.down = false; });

// ---------- update ----------
let last = performance.now(), clock = 0;
function update(dt) {
  clock += dt;
  const g = S.game;
  S.pulseCd = Math.max(0, S.pulseCd - dt);
  for (const p of S.pulses) p.r += dt * 340;
  S.pulses = S.pulses.filter((p) => p.r < p.max);
  for (const p of S.popups) { p.y -= dt * 26; p.life -= dt * 0.55; }
  S.popups = S.popups.filter((p) => p.life > 0);

  const steer = (S.keys.has('a') || S.keys.has('arrowleft') ? -1 : 0) + (S.keys.has('d') || S.keys.has('arrowright') ? 1 : 0);
  if (S.phase === 'descend' || S.phase === 'rise' || S.phase === 'fight') {
    if (steer) S.hook.x += steer * 265 * dt;
    else if (S.mouse.down) S.hook.x += Math.sign(S.mouse.x - S.hook.x) * Math.min(Math.abs(S.mouse.x - S.hook.x), 265 * dt);
    S.hook.x = Math.max(120, Math.min(900, S.hook.x));
  }
  if (S.phase === 'descend' || S.phase === 'rise') S.castTimer += dt;

  if (S.phase === 'descend') {
    const ty = yOfDepth(S.targetDepth);
    const sink = g.tutorialDone ? PACING.descend : PACING.tutorialDescend;
    S.hook.y += Math.min(sink * dt, Math.max(0, ty - S.hook.y));
    if (S.hook.y >= ty - 2) beginRise();
  } else if (S.phase === 'rise') {
    S.hook.y -= (g.tutorialDone ? PACING.rise : PACING.tutorialRise) * dt;
    // sweep contact: fish touching the line join the stringer if they fit
    for (const f of S.fish) {
      if (f.caught || f.sp.behavior === 'predator') continue;
      const d = Math.hypot(f.x - S.hook.x, f.y - S.hook.y);
      if (d < 40 + f.sp.size * 16) {
        if (stringerUsed() + f.sp.slots <= stringerCap()) catchFish(f);
        else if (!f.fullWarned) {
          f.fullWarned = true;
          popup(f.x, f.y - 40, `STRINGER FULL - ${f.sp.name} bounces off! [X] release small`, '#ff9a7a');
          f.vx = (f.x - S.hook.x) * 3;
        }
      }
    }
    // predator interrupt: released fish, live bait, or a laden stringer
    const pred = S.fish.find((f) => !f.caught && f.sp.behavior === 'predator');
    if (pred) {
      const lure = S.released ? S.released : S.hook;
      const d = Math.hypot(pred.x - lure.x, pred.y - lure.y);
      const tempted = S.released || g.bait === 'live' || stringerUsed() >= 3;
      // The predator circles first — longest before the very first bite,
      // so a new player reads the danger before the strike window opens.
      if (tempted && d < 150) {
        S.biteArmT += dt;
        if (!S.biteWarned) { S.biteWarned = true; popup(pred.x, pred.y - 56, `${pred.sp.name} is circling...`, '#ffb59a'); }
        if (S.biteArmT >= (S.bitesSeen ? PACING.biteArm : PACING.biteArmFirst)) triggerBite(pred);
      } else { S.biteArmT = Math.max(0, S.biteArmT - dt * 0.6); if (d > 210) S.biteWarned = false; }
    }
    if (S.hook.y <= WORLD.surfaceY + 30) surface();
  } else if (S.phase === 'bite') {
    S.bite.t += dt;
    const pred = S.bite.fish;
    pred.x += (S.hook.x - pred.x) * dt * 2.4;
    pred.y += (S.hook.y - pred.y) * dt * 2.4;
    pred.dir = S.hook.x >= pred.x ? 1 : -1;
    if (S.bite.t > 1.17) resolveBite(null);
  } else if (S.phase === 'fight') {
    const reel = S.keys.has(' ') || S.mouse.down;
    stepFight(g.rng, S.fight, { reel, dir: steer }, dt);
    const pred = S.fight.fish;
    pred.x += ((S.hook.x + Math.sin(clock * 2.2) * 130) - pred.x) * dt * 2;
    pred.y += ((S.hook.y + 46) - pred.y) * dt * 2;
    pred.dir = Math.cos(clock * 2.2) >= 0 ? 1 : -1;
    if (S.fight.outcome) endFight();
  }
  if (S.released) {
    S.released.x += 34 * dt; S.released.y += Math.sin(clock * 3) * 12 * dt;
    S.released.phase += dt * 4;
  }
  stepFish(g, S.fish, S.hook, dt, S.released);

  // prompts: tutorial first cast, then terse phase guidance
  const tut = !g.tutorialDone;
  if (S.phase === 'idle') {
    S.prompt = tut ? 'CAST 1: pick bait [1-4], depth [W/S], SPACE cast - then herd, don\'t wait' : `SPACE cast to ${S.targetDepth}m · bait ${BAITS.find((b) => b.id === g.bait).name}`;
    S.controls = 'W/S depth · H habitat · L journal · 7/8/9 upgrades';
  } else if (S.phase === 'descend') {
    S.prompt = tut ? 'SINKING = SETUP: SPACE pulse herds the school to your bait · A/D steer · W/S depth' : `sinking to ${S.targetDepth}m (${depthOfY(S.hook.y).toFixed(1)}m) - pulse the school together`;
    S.controls = 'SPACE pulse · A/D steer · ENTER rise early';
  } else if (S.phase === 'rise') {
    S.prompt = tut ? 'RISING = HARVEST: steer through fish, watch stringer slots, X releases small fish' : `rising ${depthOfY(S.hook.y).toFixed(1)}m · stringer ${stringerUsed()}/${stringerCap()} · X release small = predator bait`;
    S.controls = 'A/D sweep · SPACE pulse · X release';
  } else if (S.phase === 'bite') {
    S.prompt = 'PREDATOR BITE: SPACE in the gold ring (last 220ms perfect)';
    S.controls = 'SPACE strike';
  } else if (S.phase === 'fight') {
    S.prompt = 'HOLD SPACE reel in SAFE · release + brace opposite on SURGE telegraph';
    S.controls = 'hold SPACE · A/D brace';
  } else if (S.phase === 'tally') {
    S.prompt = 'Decide every fish: 1 sell · 2 keep (aquarium) · 3 release (+harmony)';
    S.controls = 'click or 1/2/3 · shelf upgrades right';
  } else if (S.phase === 'dayend') {
    S.prompt = 'Day done. ENTER fishes tomorrow with your upgrades and aquarium.';
    S.controls = 'ENTER new day';
  }
}
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shot) update(dt);
  else clock += dt;
  drawScene(ctx, S, clock);
  requestAnimationFrame(frame);
}

// ---------- staged demo frames for screenshots (real states, seeded) ----------
function stageShot(n) {
  const g = S.game;
  g.coins = 186; g.harmony = 3; g.castNo = 4; g.castsLeft = 10;
  g.upgrades = { current: 1, line: 1, stringer: 0 };
  g.aquarium = [byId.koi, byId.perch, byId.bream];
  g.journal = { minnow: 6, sprat: 11, perch: 4, bream: 5, snapper: 2, goby: 3, darter: 1, koi: 1 };
  g.daySold = 214; g.dayKept = 3; g.dayReleased = 2;
  const put = (id, x, y, dir = 1, herded = 0) => {
    const f = { sp: byId[id], x, y, vx: 20 * dir, vy: 0, dir, phase: x * 0.01, homeY: y, leader: null, state: 'wander', herded, caught: false, spooked: 0 };
    S.fish.push(f); return f;
  };
  S.fish = [];
  if (n === 1) { // HERD: the hook in 3 seconds — pulse, school, band, stringer
    g.time = 'dusk'; g.weather = 'calm'; g.bait = 'shrimp';
    S.phase = 'rise'; S.hook = { x: 520, y: yOfDepth(24) }; S.targetDepth = 30;
    // sprat wall converging on the bait inside the pulse ring (13 herded)
    for (let i = 0; i < 13; i++) put('sprat', 392 + (i % 5) * 64, yOfDepth(21.5) + Math.floor(i / 5) * 46, i % 5 < 3 ? 1 : -1, 2);
    for (let i = 0; i < 6; i++) put('bream', 268 + i * 60, yOfDepth(13.5) + (i % 2) * 38, 1, 2); // 6 herded
    put('snapper', 452, yOfDepth(26.5), 1, 2); // 20th herded fish
    put('grouper', 792, yOfDepth(29), -1); put('koi', 318, yOfDepth(6), 1);
    put('eel', 188, yOfDepth(15), 1); put('catfish', 724, yOfDepth(32), -1);
    put('drum', 408, yOfDepth(37), 1); put('pike', 806, yOfDepth(35), -1);
    put('minnow', 470, yOfDepth(4), 1); put('minnow', 566, yOfDepth(5.5), -1);
    put('darter', 760, yOfDepth(11), -1); put('perch', 640, yOfDepth(8), -1);
    S.stringer = [put('snapper', 0, -99), put('bream', 0, -99), put('perch', 0, -99), put('sprat', 0, -99)];
    S.stringer.forEach((f) => { f.caught = true; }); // 4/5 slots
    S.pulses = [{ r: 132, max: 150 }]; // Current Pulse lvl 1 radius = 150
    S.popups = [{ x: 372, y: yOfDepth(26.5) - 66, text: 'Greedy Snapper +42c uncommon', color: '#8fd0a8', life: 2 }];
    S.prompt = 'rising 24.0m · stringer 4/5 · SPACE pulse herds · X release small = predator bait';
    S.controls = 'A/D sweep · SPACE pulse · X release';
    S.callouts = [
      { x: 92, y: 252, text: 'PULSE HERDS 20 FISH →', tx: 368, ty: yOfDepth(20.5) },
      { x: 596, y: 300, text: 'KELP GATE 18-30m · hook 24m', tx: 520, ty: yOfDepth(24) - 14 },
      { x: 706, y: 104, text: 'STRINGER 4/5 slots', tx: 990, ty: 132 },
    ];
  } else if (n === 2) { // FIGHT: predator on the line, tension readable
    g.time = 'dusk'; g.weather = 'calm'; g.bait = 'live';
    S.phase = 'fight'; S.hook = { x: 520, y: yOfDepth(24) };
    const pred = put('pike', 648, yOfDepth(27), -1);
    for (let i = 0; i < 13; i++) put('sprat', 300 + (i % 5) * 62, yOfDepth(20) + Math.floor(i / 5) * 44, 1, 2);
    for (let i = 0; i < 6; i++) put('bream', 250 + i * 58, yOfDepth(13) + (i % 2) * 36, 1, 2);
    put('snapper', 430, yOfDepth(26), 1, 2); put('grouper', 790, yOfDepth(29), -1);
    put('koi', 330, yOfDepth(6), 1); put('eel', 180, yOfDepth(15), 1);
    put('catfish', 720, yOfDepth(31), -1); put('drum', 420, yOfDepth(36), 1);
    put('minnow', 480, yOfDepth(4), 1); put('minnow', 560, yOfDepth(5), -1);
    S.stringer = [put('snapper', 0, -99), put('bream', 0, -99), put('perch', 0, -99), put('sprat', 0, -99)];
    S.stringer.forEach((f) => { f.caught = true; });
    S.fight = createFight(g.rng, byId.pike);
    Object.assign(S.fight, { fish: pred, tension: 62, progress: 0.52, need: 1, state: 'telegraph', surgeDir: 1, quality: 'perfect' });
    S.pulses = [{ r: 118, max: 150 }];
    S.popups = [{ x: 648, y: yOfDepth(27) - 80, text: 'Barracuda Pike +170c epic', color: '#c99ae8', life: 2 }];
    S.prompt = 'HOLD SPACE reel in SAFE · release + brace opposite on SURGE telegraph';
    S.controls = 'hold SPACE · A/D brace';
    S.callouts = [
      { x: 92, y: 252, text: 'pulse herds the school', tx: 420, ty: yOfDepth(14) },
      { x: 612, y: 250, text: 'SURGE → release + brace ←', tx: 648, ty: yOfDepth(27) - 26 },
    ];
  } else if (n === 3) { // TALLY decision + aquarium
    g.time = 'dusk'; g.weather = 'rain'; g.bait = 'glow';
    S.phase = 'tally';
    for (let i = 0; i < 8; i++) put('bream', 200 + i * 80, yOfDepth(12) + (i % 2) * 40, 1);
    put('pike', 700, yOfDepth(34), -1); put('koi', 320, yOfDepth(6), 1);
    S.tally = ['pike', 'snapper', 'koi', 'bream', 'sprat'].map((id) => put(id, 0, -99));
    S.tally.forEach((f) => { f.caught = true; });
    S.tallyIdx = 0;
    S.prompt = 'Decide every fish: 1 sell · 2 keep (aquarium) · 3 release (+harmony)';
    S.controls = 'click or 1/2/3 · shelf upgrades right';
    S.callouts = [{ x: 596, y: 618, text: 'kept fish swim in the aquarium →', tx: 1080, ty: 250 }];
  } else { // JOURNAL + MAP + SHOP shelf
    g.time = 'night'; g.weather = 'calm'; g.bait = 'glow'; g.habitat = 'kelp';
    S.phase = 'idle'; S.showLog = true;
    for (let i = 0; i < 10; i++) put('sprat', 240 + i * 62, yOfDepth(23) + (i % 3) * 34, 1);
    put('levi', 620, yOfDepth(40), -1); put('koi', 340, yOfDepth(6), 1);
    S.prompt = 'SPACE cast to 30m · bait Glow Lure';
    S.controls = 'W/S depth · H habitat · L journal · 7/8/9 upgrades';
    S.callouts = [];
  }
}
if (shot) stageShot(Number(shot));
requestAnimationFrame(frame);
