// Dense layered canvas render. No plain geometry on empty blue: roots,
// kelp, rays, rocks, plankton, multi-part fish, boat, stringer, aquarium
// and the always-visible upgrade shelf fill every frame.
import { BANDS, BAITS, UPGRADES, RARITY_COLOR } from './data.js';
import { WORLD, BITE, depthOfY, yOfDepth, upgradeValue, upgradeCost } from './sim.js';

const PALETTES = {
  dawn: { sky: ['#f2c48d', '#e88f6a', '#7a5a7a'], water: ['#3d9291', '#1d5f6b', '#0d3342'], ray: 'rgba(255,214,150,0.16)' },
  dusk: { sky: ['#e8a06a', '#b45a6e', '#4a3a63'], water: ['#2e7f86', '#174e5e', '#0a2a3a'], ray: 'rgba(255,180,120,0.13)' },
  night: { sky: ['#2a3a63', '#1c2a4a', '#101a30'], water: ['#1d5a6e', '#123c4e', '#071e2c'], ray: 'rgba(170,210,255,0.10)' },
};
export const PANEL_X = 944;

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function text(ctx, s, x, y, size, color, align = 'left', weight = 700) {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = color; ctx.fillText(s, x, y);
}


// Original sprite cutouts (generated for this game, white-background
// flood-fill cutout, committed under game/assets/). One detailed sprite
// per species group; hue/brightness variants separate close species.
// The canvas fish below stays as the pre-load fallback.
const SPRITE_FILES = ['fisher', 'sprat', 'bream', 'snapper', 'catfish', 'koi', 'pike', 'levi'];
export const SPRITES = {};
for (const name of SPRITE_FILES) {
  const img = new Image();
  img.src = `assets/${name}.png`;
  SPRITES[name] = img;
}
const SPECIES_SPRITE = {
  sprat: ['sprat', ''], minnow: ['sprat', 'hue-rotate(38deg) brightness(1.18)'],
  darter: ['sprat', 'hue-rotate(64deg) saturate(1.35)'],
  bream: ['bream', ''], perch: ['bream', 'hue-rotate(152deg) saturate(1.35) brightness(1.22)'],
  drum: ['bream', 'hue-rotate(48deg) brightness(0.78)'],
  snapper: ['snapper', ''], grouper: ['snapper', 'hue-rotate(78deg) brightness(0.72) saturate(0.8)'],
  goby: ['catfish', 'sepia(0.65) brightness(0.95)'], catfish: ['catfish', ''],
  eel: ['catfish', 'hue-rotate(56deg) brightness(0.78)'],
  koi: ['koi', 'hue-rotate(72deg) saturate(0.52) brightness(0.92)'], // goldfish orange -> olive river carp
  pike: ['pike', ''], levi: ['levi', ''],
};
function spriteReady(img) { return img && img.complete && img.naturalWidth > 0; }

export function drawFish(ctx, f, t, scaleMul = 1) {
  const [file, filter] = SPECIES_SPRITE[f.sp.id] || ['sprat', ''];
  const img = SPRITES[file];
  if (!spriteReady(img)) return drawFishCanvas(ctx, f, t, scaleMul);
  const W = Math.min(212, 97 * f.sp.size) * scaleMul;
  let H = W * (img.naturalHeight / img.naturalWidth);
  if (f.sp.id === 'eel') H *= 0.66; // long ambusher, squashed sprite reads eel-like
  const wag = Math.sin(f.phase * 3.2) * 0.055;
  ctx.save(); ctx.translate(f.x, f.y);
  // soft shadow under the fish, offset down-right (light from surface)
  const sh = ctx.createRadialGradient(7, H * 0.52, 2, 7, H * 0.52, W * 0.52);
  sh.addColorStop(0, 'rgba(2,18,24,0.34)'); sh.addColorStop(1, 'rgba(2,18,24,0)');
  ctx.fillStyle = sh;
  ctx.beginPath(); ctx.ellipse(7, H * 0.52, W * 0.52, H * 0.3, 0, 0, 6.29); ctx.fill();
  ctx.scale(f.dir, 1);
  ctx.rotate(Math.max(-0.32, Math.min(0.32, f.vy * 0.004)) + wag * 0.6);
  ctx.scale(1 + wag * 0.35, 1);
  if (f.sp.id === 'grouper' || f.sp.id === 'drum') { // dark rim: bass + purple drum read as one cast
    ctx.filter = 'brightness(0.08) saturate(0.3)';
    for (const [ox, oy] of [[-2.4, 0], [2.4, 0], [0, -2.4], [0, 2.4], [-1.7, -1.7], [1.7, -1.7], [-1.7, 1.7], [1.7, 1.7]])
      ctx.drawImage(img, -W / 2 + ox, -H / 2 + oy, W, H);
  }
  if (filter) ctx.filter = filter;
  ctx.drawImage(img, -W / 2, -H / 2, W, H);
  ctx.filter = 'none';
  if (f.herded > 0) { // current-sparkle trail: herding is visible
    ctx.fillStyle = 'rgba(160,240,225,0.95)';
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(-W * (0.52 + i * 0.13), Math.sin(t * 6 + i) * 6, 2.8 - i * 0.45, 0, 6.29); ctx.fill(); }
  }
  ctx.restore();
}

function drawFishCanvas(ctx, f, t, scaleMul = 1) {
  const sp = f.sp, L = 54 * sp.size * scaleMul, H = L * 0.42;
  const wag = Math.sin(f.phase * 3.2) * 0.28;
  ctx.save(); ctx.translate(f.x, f.y); ctx.scale(f.dir, 1); ctx.rotate(Math.max(-0.35, Math.min(0.35, f.vy * 0.004)));
  // tail fin, two lobes
  ctx.fillStyle = sp.fin;
  ctx.beginPath();
  ctx.moveTo(-L * 0.42, 0);
  ctx.quadraticCurveTo(-L * 0.72, -H * (0.75 + wag), -L * 0.78, -H * 0.95);
  ctx.quadraticCurveTo(-L * 0.62, -H * 0.1, -L * 0.66, H * 0.25);
  ctx.quadraticCurveTo(-L * 0.7, H * 0.7, -L * 0.76, H * 0.9);
  ctx.quadraticCurveTo(-L * 0.58, H * (0.5 - wag), -L * 0.42, 0);
  ctx.fill();
  // dorsal + pectoral fins
  ctx.beginPath();
  ctx.moveTo(-L * 0.18, -H * 0.42);
  ctx.quadraticCurveTo(L * 0.02, -H * 0.95, L * 0.24, -H * 0.4);
  ctx.quadraticCurveTo(L * 0.02, -H * 0.28, -L * 0.18, -H * 0.42); ctx.fill();
  // body: layered gradient, tapered head
  const grad = ctx.createLinearGradient(0, -H / 2, 0, H / 2);
  grad.addColorStop(0, sp.body); grad.addColorStop(0.55, sp.body); grad.addColorStop(1, sp.belly);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(-L * 0.48, 0);
  ctx.quadraticCurveTo(-L * 0.2, -H * 0.58, L * 0.22, -H * 0.46);
  ctx.quadraticCurveTo(L * 0.52, -H * 0.3, L * 0.56, 0);
  ctx.quadraticCurveTo(L * 0.52, H * 0.34, L * 0.2, H * 0.48);
  ctx.quadraticCurveTo(-L * 0.22, H * 0.56, -L * 0.48, 0);
  ctx.fill();
  ctx.strokeStyle = 'rgba(6,30,36,0.35)'; ctx.lineWidth = 1.2; ctx.stroke();
  // markings
  ctx.save();
  ctx.beginPath(); ctx.ellipse(0, 0, L * 0.52, H * 0.52, 0, 0, 6.29); ctx.clip();
  ctx.fillStyle = 'rgba(8,34,40,0.28)'; ctx.strokeStyle = 'rgba(8,34,40,0.4)';
  if (sp.mark === 'bars') for (let i = -2; i < 3; i++) ctx.fillRect(i * L * 0.17 - 3, -H / 2, 6, H);
  if (sp.mark === 'stripe') { ctx.fillRect(-L / 2, -3, L, 6); ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(-L / 2, 3, L, 3); }
  if (sp.mark === 'blotch' || sp.mark === 'patch') {
    ctx.fillStyle = sp.mark === 'patch' ? 'rgba(201,106,90,0.75)' : 'rgba(20,40,26,0.4)';
    for (const [px, py, pr] of [[-0.25, -0.15, 0.16], [0.05, 0.18, 0.2], [0.3, -0.2, 0.13]]) {
      ctx.beginPath(); ctx.ellipse(px * L, py * H, pr * L, pr * H * 1.4, 0.4, 0, 6.29); ctx.fill();
    }
  }
  if (sp.mark === 'scale') {
    ctx.lineWidth = 1;
    for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) {
      ctx.beginPath(); ctx.arc(-L * 0.35 + i * L * 0.18, -H * 0.25 + j * H * 0.28, L * 0.09, 0.2, 2.9); ctx.stroke();
    }
  }
  if (sp.mark === 'dot' || sp.mark === 'glow') {
    ctx.fillStyle = sp.mark === 'glow' ? 'rgba(140,230,255,0.95)' : 'rgba(255,240,190,0.8)';
    for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.arc(-L * 0.4 + i * L * 0.13, Math.sin(i * 1.7) * H * 0.22, sp.mark === 'glow' ? 3.2 : 2.2, 0, 6.29); ctx.fill(); }
  }
  ctx.restore();
  // gill, pectoral fin, eye, mouth
  ctx.strokeStyle = 'rgba(6,30,36,0.45)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(L * 0.3, 0, H * 0.34, -1.1, 1.1); ctx.stroke();
  ctx.fillStyle = sp.fin;
  ctx.beginPath();
  ctx.moveTo(L * 0.12, H * 0.18);
  ctx.quadraticCurveTo(-L * 0.05, H * (0.62 + wag * 0.4), -L * 0.16, H * 0.55);
  ctx.quadraticCurveTo(-L * 0.02, H * 0.3, L * 0.12, H * 0.18); ctx.fill();
  ctx.fillStyle = '#f4f8f2'; ctx.beginPath(); ctx.arc(L * 0.4, -H * 0.14, Math.max(2.4, L * 0.055), 0, 6.29); ctx.fill();
  ctx.fillStyle = '#10222a'; ctx.beginPath(); ctx.arc(L * 0.42, -H * 0.14, Math.max(1.3, L * 0.03), 0, 6.29); ctx.fill();
  if (sp.mark === 'teeth') {
    ctx.fillStyle = '#f2f6ee';
    for (let i = 0; i < 6; i++) {
      const tx = L * (0.34 + i * 0.04);
      ctx.beginPath(); ctx.moveTo(tx, H * 0.1); ctx.lineTo(tx + 3, H * 0.1); ctx.lineTo(tx + 1.5, H * 0.1 + 6); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(10,30,38,0.7)'; ctx.beginPath(); ctx.moveTo(L * 0.3, H * 0.12); ctx.lineTo(L * 0.57, H * 0.06); ctx.stroke();
  }
  if (sp.mark === 'whisker') {
    ctx.strokeStyle = 'rgba(230,235,225,0.85)'; ctx.lineWidth = 1.4;
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(L * 0.52, s * H * 0.1);
      ctx.quadraticCurveTo(L * 0.78, s * H * 0.3, L * 0.92, s * H * 0.12); ctx.stroke();
    }
  }
  if (f.herded > 0) { // current-sparkle trail: herding is visible
    ctx.fillStyle = 'rgba(160,240,225,0.9)';
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(-L * (0.55 + i * 0.16), Math.sin(t * 6 + i) * 5, 2.4 - i * 0.5, 0, 6.29); ctx.fill(); }
  }
  ctx.restore();
}

function drawEnvironment(ctx, S, t) {
  const g = S.game, pal = PALETTES[g.time];
  // sky + canopy
  const sky = ctx.createLinearGradient(0, 0, 0, WORLD.surfaceY);
  sky.addColorStop(0, pal.sky[0]); sky.addColorStop(0.6, pal.sky[1]); sky.addColorStop(1, pal.sky[2]);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, WORLD.w, WORLD.surfaceY);
  if (g.time === 'night') {
    ctx.fillStyle = '#f2ead2'; ctx.beginPath(); ctx.arc(150, 52, 22, 0, 6.29); ctx.fill();
    ctx.fillStyle = pal.sky[0]; ctx.beginPath(); ctx.arc(162, 46, 19, 0, 6.29); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i < 40; i++) ctx.fillRect((i * 173) % 930, (i * 37) % 90 + 8, 2, 2);
  } else {
    const sunX = g.time === 'dawn' ? 210 : 760;
    const sg = ctx.createRadialGradient(sunX, 96, 6, sunX, 96, 120);
    sg.addColorStop(0, 'rgba(255,236,180,0.95)'); sg.addColorStop(1, 'rgba(255,180,110,0)');
    ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sunX, 96, 120, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#ffe9b8'; ctx.beginPath(); ctx.arc(sunX, 96, 26, 0, 6.29); ctx.fill();
  }
  // distant mangrove shore: layered silhouettes + mist behind the boat
  for (const [layer, col, base, amp] of [[0, 'rgba(46,84,80,0.5)', WORLD.surfaceY - 26, 34], [1, 'rgba(26,58,56,0.72)', WORLD.surfaceY - 8, 24]]) {
    ctx.fillStyle = col;
    for (let i = 0; i < 15; i++) {
      const x = 30 + i * 64 + layer * 30, top = base - amp - ((i * 37 + layer * 19) % 30);
      ctx.beginPath(); ctx.ellipse(x, top + 16, 52, 26, 0, 0, 6.29); ctx.fill();
      ctx.beginPath(); ctx.ellipse(x - 30, top + 30, 36, 19, 0.3, 0, 6.29); ctx.fill();
      ctx.beginPath(); ctx.ellipse(x + 32, top + 28, 38, 20, -0.3, 0, 6.29); ctx.fill();
      ctx.fillRect(x - 4, top + 24, 8, WORLD.surfaceY - top);
    }
  }
  const mist = ctx.createLinearGradient(0, WORLD.surfaceY - 44, 0, WORLD.surfaceY + 6);
  mist.addColorStop(0, 'rgba(240,246,235,0)'); mist.addColorStop(1, 'rgba(240,246,235,0.34)');
  ctx.fillStyle = mist; ctx.fillRect(0, WORLD.surfaceY - 44, WORLD.w, 50);
  // water body with band tints
  const wat = ctx.createLinearGradient(0, WORLD.surfaceY, 0, WORLD.bottomY);
  wat.addColorStop(0, pal.water[0]); wat.addColorStop(0.45, pal.water[1]); wat.addColorStop(1, pal.water[2]);
  ctx.fillStyle = wat; ctx.fillRect(0, WORLD.surfaceY, WORLD.w, WORLD.bottomY - WORLD.surfaceY);
  const hookBand = BANDS.find((b) => depthOfY(S.hook.y) >= b.top && depthOfY(S.hook.y) < b.bottom);
  for (const b of BANDS) {
    const active = hookBand === b && ['descend', 'rise', 'fight', 'bite'].includes(S.phase);
    ctx.fillStyle = b.tint + (active ? '88' : '4d');
    ctx.fillRect(0, yOfDepth(b.top), WORLD.right + 16, yOfDepth(b.bottom) - yOfDepth(b.top));
    if (active) { // the band you are fishing glows at its seams
      ctx.strokeStyle = 'rgba(255,215,106,0.55)'; ctx.lineWidth = 2.4;
      for (const yy of [yOfDepth(b.top), yOfDepth(b.bottom)]) {
        ctx.beginPath(); ctx.moveTo(70, yy); ctx.lineTo(WORLD.right + 10, yy); ctx.stroke();
      }
    }
    const fog = ctx.createLinearGradient(0, yOfDepth(b.bottom) - 26, 0, yOfDepth(b.bottom) + 10);
    fog.addColorStop(0, 'rgba(190,228,220,0)'); fog.addColorStop(1, 'rgba(190,228,220,0.13)');
    ctx.fillStyle = fog; ctx.fillRect(0, yOfDepth(b.bottom) - 26, WORLD.right + 16, 36);
    ctx.strokeStyle = 'rgba(220,245,235,0.22)'; ctx.setLineDash([7, 7]); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(64, yOfDepth(b.bottom)); ctx.lineTo(WORLD.right + 8, yOfDepth(b.bottom)); ctx.stroke();
    ctx.setLineDash([]);
  }
  // god rays: soft gradient shafts, two layers
  for (let i = 0; i < 7; i++) {
    const x = 130 + i * 132 + Math.sin(t * 0.24 + i * 1.7) * 24;
    const rg = ctx.createLinearGradient(0, WORLD.surfaceY, 0, WORLD.bottomY);
    rg.addColorStop(0, pal.ray); rg.addColorStop(0.65, pal.ray.replace(/0\.\d+\)/, '0.05)')); rg.addColorStop(1, 'rgba(255,240,200,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.moveTo(x, WORLD.surfaceY); ctx.lineTo(x + 58, WORLD.surfaceY);
    ctx.lineTo(x + 168, WORLD.bottomY); ctx.lineTo(x + 44, WORLD.bottomY);
    ctx.closePath(); ctx.fill();
  }
  // caustic speculars: drifting light nets, brighter near the surface
  ctx.lineWidth = 1.7;
  for (let row = 0; row < 9; row++) {
    const y = WORLD.surfaceY + 30 + row * 54, a = 0.20 - row * 0.018;
    ctx.strokeStyle = `rgba(205,246,232,${a})`;
    for (let i = 0; i < 11; i++) {
      const x = 96 + i * 80 + Math.sin(t * 0.7 + row * 2 + i * 1.3) * 16;
      ctx.beginPath(); ctx.arc(x, y + Math.sin(t + i) * 3, 17 + (i % 3) * 6, 0.25, 2.65); ctx.stroke();
    }
  }
  // plankton + bubbles (deterministic positions, animated drift)
  for (let i = 0; i < 130; i++) {
    const x = 70 + ((i * 211) % 850), y = WORLD.surfaceY + 16 + ((i * 97 + t * (4 + (i % 5))) % 520);
    ctx.fillStyle = `rgba(210,245,230,${0.1 + (i % 4) * 0.05})`;
    ctx.beginPath(); ctx.arc(x + Math.sin(t + i) * 4, y, 1 + (i % 3) * 0.6, 0, 6.29); ctx.fill();
  }
  // rising bubbles with specular dot
  for (let i = 0; i < 34; i++) {
    const x = 92 + ((i * 173) % 820) + Math.sin(t * 1.4 + i * 2.1) * 7;
    const y = WORLD.bottomY - ((i * 61 + t * (13 + (i % 4) * 5)) % 470);
    const r = 2 + (i % 4);
    ctx.strokeStyle = 'rgba(215,246,240,0.5)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.arc(x - r * 0.35, y - r * 0.35, 1, 0, 6.29); ctx.fill();
  }
  // distant root arches in the water (mid-ground silhouette layer)
  ctx.strokeStyle = 'rgba(16,44,46,0.55)'; ctx.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const x = 130 + i * 102;
    ctx.lineWidth = 10 - (i % 3) * 2;
    ctx.beginPath(); ctx.moveTo(x, WORLD.surfaceY + 4);
    ctx.quadraticCurveTo(x + 34, WORLD.surfaceY + 150 + (i % 3) * 44, x + 66, WORLD.bottomY - 60 - (i % 4) * 30);
    ctx.stroke();
  }
  // mangrove roots: layered curved trunks both banks
  const rootBank = (baseX, flip) => {
    for (let i = 0; i < 7; i++) {
      const x = baseX + flip * i * 17, sway = Math.sin(t * 0.5 + i) * 2;
      ctx.strokeStyle = i % 2 ? '#3a2c22' : '#4c3a2a'; ctx.lineWidth = 13 - i;
      ctx.beginPath(); ctx.moveTo(x, 40);
      ctx.quadraticCurveTo(x + flip * 26 + sway, 300, x + flip * (44 - i * 4), 560 + i * 16);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(120,160,110,0.5)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x + flip * 8, 200 + i * 30);
      ctx.quadraticCurveTo(x + flip * 30, 330 + i * 26, x + flip * 40, 470 + i * 18); ctx.stroke();
    }
    // canopy leaves
    for (let i = 0; i < 26; i++) {
      const lx = baseX + flip * ((i * 53) % 190), ly = 18 + ((i * 29) % 86);
      ctx.fillStyle = ['#2e5a3a', '#3d7350', '#26492f'][i % 3];
      ctx.beginPath(); ctx.ellipse(lx, ly, 26, 12, flip * (i % 5) * 0.35, 0, 6.29); ctx.fill();
    }
  };
  rootBank(28, 1); rootBank(918, -1);
  // kelp strands from the gate floor
  for (let i = 0; i < 16; i++) {
    const x = 116 + i * 52 + (i % 3) * 11, hgt = 120 + ((i * 67) % 190);
    ctx.strokeStyle = i % 2 ? 'rgba(46,110,74,0.7)' : 'rgba(64,140,90,0.62)'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(x, WORLD.bottomY);
    ctx.quadraticCurveTo(x + Math.sin(t * 0.8 + i) * 20, WORLD.bottomY - hgt * 0.55, x + Math.sin(t * 0.8 + i * 1.3) * 30, WORLD.bottomY - hgt);
    ctx.stroke();
    ctx.fillStyle = 'rgba(90,170,110,0.75)';
    for (let j = 1; j < 4; j++) {
      ctx.beginPath();
      ctx.ellipse(x + Math.sin(t * 0.8 + i + j) * 16, WORLD.bottomY - hgt * j / 4, 13, 5, 0.6, 0, 6.29); ctx.fill();
    }
  }
  // riverbed rocks, shells, sand ripples
  ctx.fillStyle = '#20343a'; ctx.fillRect(0, WORLD.bottomY - 16, WORLD.right + 16, 20);
  for (let i = 0; i < 18; i++) {
    const x = 80 + i * 50, r = 13 + (i * 29) % 20;
    ctx.fillStyle = ['#3c5258', '#2e444c', '#4a5f5a'][i % 3];
    ctx.beginPath(); ctx.ellipse(x, WORLD.bottomY - 8, r, r * 0.55, 0, 3.14, 6.29); ctx.fill();
    ctx.fillStyle = 'rgba(230,220,190,0.5)';
    ctx.beginPath(); ctx.ellipse(x + 16, WORLD.bottomY - 5, 6, 3.4, 0.4, 0, 6.29); ctx.fill();
  }
  // surface waves + weather
  ctx.strokeStyle = 'rgba(240,255,248,0.75)'; ctx.lineWidth = 2.4;
  ctx.beginPath();
  for (let x = 0; x <= WORLD.right + 16; x += 14) {
    const y = WORLD.surfaceY + Math.sin(x * 0.045 + t * 2.2) * 3.4;
    x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  }
  ctx.stroke();
  if (g.weather === 'rain') {
    ctx.strokeStyle = 'rgba(200,230,245,0.55)'; ctx.lineWidth = 1.4;
    for (let i = 0; i < 90; i++) {
      const x = (i * 149 + t * 260) % 940, y = (i * 83 + t * 520) % 150;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 5, y + 15); ctx.stroke();
    }
  }
  if (g.weather === 'wind') {
    ctx.fillStyle = 'rgba(120,180,110,0.85)';
    for (let i = 0; i < 22; i++) {
      const x = (i * 197 + t * 190) % 960, y = 30 + ((i * 61 + t * 40) % 130);
      ctx.beginPath(); ctx.ellipse(x, y, 8, 3.6, t * 2 + i, 0, 6.29); ctx.fill();
    }
  }
  // foreground kelp silhouettes framing both edges (soft, dark, near camera)
  for (const [fx, flip] of [[66, 1], [936, -1]]) {
    for (let i = 0; i < 5; i++) {
      const x = fx + flip * i * 13, hgt = 300 + ((i * 83) % 170);
      ctx.strokeStyle = `rgba(10,38,36,${0.5 - i * 0.06})`; ctx.lineWidth = 13 - i * 1.6;
      ctx.beginPath(); ctx.moveTo(x, WORLD.bottomY);
      ctx.quadraticCurveTo(x + flip * (26 + Math.sin(t * 0.6 + i) * 12), WORLD.bottomY - hgt * 0.55,
        x + flip * (10 + Math.sin(t * 0.6 + i * 1.4) * 18), WORLD.bottomY - hgt);
      ctx.stroke();
      ctx.fillStyle = `rgba(14,48,42,${0.45 - i * 0.05})`;
      for (let j = 1; j < 5; j++) {
        ctx.beginPath();
        ctx.ellipse(x + flip * (14 + Math.sin(t * 0.6 + i + j) * 10), WORLD.bottomY - hgt * j / 5, 24, 8, flip * 0.7, 0, 6.29); ctx.fill();
      }
    }
  }
  // depth ruler + band labels (left, never over the school)
  ctx.fillStyle = 'rgba(6,28,34,0.78)'; rr(ctx, 6, WORLD.surfaceY + 4, 64, WORLD.bottomY - WORLD.surfaceY - 8, 9); ctx.fill();
  ctx.strokeStyle = 'rgba(140,220,200,0.35)'; rr(ctx, 6, WORLD.surfaceY + 4, 64, WORLD.bottomY - WORLD.surfaceY - 8, 9); ctx.stroke();
  for (const b of BANDS) {
    const y = (yOfDepth(b.top) + yOfDepth(b.bottom)) / 2;
    text(ctx, b.name.split(' ')[0], 38, y - 10, 11.5, '#d8f2e4', 'center');
    text(ctx, `${b.top}-${b.bottom}m`, 38, y + 7, 10.5, '#8fd0c0', 'center', 600);
  }
}

function drawBoat(ctx, S, t) {
  const bob = Math.sin(t * 1.6) * 3, x = 430, y = WORLD.surfaceY - 14 + bob;
  // soft shadow + broken reflection on the water
  const shg = ctx.createRadialGradient(x, WORLD.surfaceY + 16, 8, x, WORLD.surfaceY + 16, 190);
  shg.addColorStop(0, 'rgba(3,22,28,0.42)'); shg.addColorStop(1, 'rgba(3,22,28,0)');
  ctx.fillStyle = shg;
  ctx.beginPath(); ctx.ellipse(x, WORLD.surfaceY + 16, 190, 24, 0, 0, 6.29); ctx.fill();
  // tight contact shadow right at the waterline: the hull sits IN the water
  const csh = ctx.createRadialGradient(x, WORLD.surfaceY + 9, 6, x, WORLD.surfaceY + 9, 150);
  csh.addColorStop(0, 'rgba(2,16,22,0.62)'); csh.addColorStop(0.75, 'rgba(2,16,22,0.34)'); csh.addColorStop(1, 'rgba(2,16,22,0)');
  ctx.fillStyle = csh;
  ctx.beginPath(); ctx.ellipse(x, WORLD.surfaceY + 9, 152, 15, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = 'rgba(90,58,36,0.17)';
  ctx.beginPath();
  ctx.moveTo(x - 128, WORLD.surfaceY + 8); ctx.lineTo(x + 132, WORLD.surfaceY + 8);
  ctx.lineTo(x + 96, WORLD.surfaceY + 40); ctx.lineTo(x - 92, WORLD.surfaceY + 40);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(230,250,240,0.4)'; ctx.lineWidth = 1.8;
  for (let i = 0; i < 6; i++) {
    const ry = WORLD.surfaceY + 10 + i * 7, rw = 120 - i * 13;
    ctx.beginPath();
    ctx.moveTo(x - rw + Math.sin(t * 2 + i * 2) * 8, ry);
    ctx.quadraticCurveTo(x, ry + 4, x + rw + Math.cos(t * 1.7 + i) * 8, ry);
    ctx.stroke();
  }
  // hull back + deck
  const hull = ctx.createLinearGradient(0, y - 10, 0, y + 36);
  hull.addColorStop(0, '#8a5f3a'); hull.addColorStop(0.5, '#6b4a30'); hull.addColorStop(1, '#4c3420');
  ctx.fillStyle = hull;
  ctx.beginPath();
  ctx.moveTo(x - 140, y - 4); ctx.lineTo(x + 144, y - 4);
  ctx.quadraticCurveTo(x + 128, y + 26, x + 84, y + 38);
  ctx.quadraticCurveTo(x, y + 47, x - 84, y + 38);
  ctx.quadraticCurveTo(x - 128, y + 26, x - 140, y - 4);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#9a6c42'; ctx.fillRect(x - 146, y - 10, 298, 11);
  // crate, bucket (left deck)
  ctx.fillStyle = '#7a5a38'; ctx.fillRect(x - 112, y - 40, 44, 32);
  ctx.strokeStyle = 'rgba(40,24,14,0.7)'; ctx.lineWidth = 2; ctx.strokeRect(x - 112, y - 40, 44, 32);
  ctx.beginPath(); ctx.moveTo(x - 112, y - 40); ctx.lineTo(x - 68, y - 8); ctx.moveTo(x - 68, y - 40); ctx.lineTo(x - 112, y - 8); ctx.stroke();
  ctx.fillStyle = '#5a7a8a';
  ctx.beginPath(); ctx.moveTo(x - 56, y - 30); ctx.lineTo(x - 24, y - 30); ctx.lineTo(x - 28, y - 6); ctx.lineTo(x - 52, y - 6); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(190,230,240,0.85)'; ctx.beginPath(); ctx.ellipse(x - 40, y - 30, 16, 4, 0, 0, 6.29); ctx.fill();
  // lantern string behind the fisher
  ctx.strokeStyle = 'rgba(30,20,14,0.45)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x - 132, y - 78); ctx.quadraticCurveTo(x, y - 44, x + 132, y - 82); ctx.stroke();
  for (let i = 0; i < 7; i++) {
    const lx = x - 112 + i * 38, ly = y - 68 + Math.sin(i / 6 * 3.14) * 15;
    const glow = ctx.createRadialGradient(lx, ly, 2, lx, ly, 19);
    glow.addColorStop(0, 'rgba(255,214,130,0.95)'); glow.addColorStop(1, 'rgba(255,180,90,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(lx, ly, 19, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#e8a84e'; rr(ctx, lx - 5.5, ly - 8, 11, 16, 4); ctx.fill();
    ctx.fillStyle = 'rgba(120,60,20,0.8)'; ctx.fillRect(lx - 5.5, ly - 8, 11, 3);
  }
  ctx.strokeStyle = '#3a2c22'; ctx.lineWidth = 5.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x - 132, y); ctx.lineTo(x - 132, y - 78); ctx.moveTo(x + 132, y); ctx.lineTo(x + 132, y - 82); ctx.stroke();
  // fisher sprite: big chibi, feet tucked behind the hull front
  const img = SPRITES.fisher;
  let rodTip, hand;
  if (spriteReady(img)) {
    const fh = 134, fw = fh * (img.naturalWidth / img.naturalHeight);
    const fx = x - 24, fy = y + 11 - fh + Math.sin(t * 1.6 + 0.4) * 1.6;
    ctx.fillStyle = 'rgba(24,14,8,0.45)'; // contact shadow under the boots
    ctx.beginPath(); ctx.ellipse(fx + fw * 0.46, y + 3, fw * 0.34, 7, 0, 0, 6.29); ctx.fill();
    ctx.drawImage(img, fx, fy, fw, fh);
    rodTip = { x: fx + fw * 0.985, y: fy + fh * 0.025 };
    hand = { x: fx + fw * 0.62, y: fy + fh * 0.62 };
  } else {
    rodTip = { x: x + 150, y: y - 118 }; hand = { x: x + 52, y: y - 44 };
  }
  // hull front overlay: planks, patch, rim — covers the fisher's boots
  ctx.fillStyle = hull;
  ctx.beginPath();
  ctx.moveTo(x - 140, y - 2); ctx.lineTo(x + 144, y - 2);
  ctx.quadraticCurveTo(x + 128, y + 26, x + 84, y + 38);
  ctx.quadraticCurveTo(x, y + 47, x - 84, y + 38);
  ctx.quadraticCurveTo(x - 128, y + 26, x - 140, y - 2);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(40,24,14,0.55)'; ctx.lineWidth = 2;
  for (let i = 1; i < 4; i++) { // planks bow with the hull
    ctx.beginPath(); ctx.moveTo(x - 134 + i * 10, y + i * 9);
    ctx.quadraticCurveTo(x, y + 12 + i * 10, x + 136 - i * 11, y + i * 9); ctx.stroke();
  }
  ctx.fillStyle = '#4c6b5a'; ctx.fillRect(x - 74, y + 8, 38, 19); // patch
  ctx.strokeStyle = 'rgba(30,40,34,0.7)'; ctx.strokeRect(x - 74, y + 8, 38, 19);
  ctx.fillStyle = 'rgba(16,44,48,0.55)'; // wet waterline band where hull meets river
  ctx.beginPath(); ctx.moveTo(x - 118, y + 27);
  ctx.quadraticCurveTo(x, y + 45, x + 120, y + 27);
  ctx.quadraticCurveTo(x, y + 38, x - 118, y + 27); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#a8764a'; ctx.fillRect(x - 146, y - 5, 298, 8); // rim
  ctx.fillStyle = 'rgba(255,226,170,0.5)'; ctx.fillRect(x - 146, y - 5, 298, 2.4);
  return { rodTip, hand };
}

function drawPanel(ctx, S, t) {
  const g = S.game;
  const pg = ctx.createLinearGradient(PANEL_X, 66, PANEL_X + 320, 692);
  pg.addColorStop(0, 'rgba(13,46,54,0.96)'); pg.addColorStop(1, 'rgba(6,26,34,0.96)');
  ctx.fillStyle = pg; rr(ctx, PANEL_X, 58, 320, 634, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(140,220,200,0.4)'; ctx.lineWidth = 1.5; rr(ctx, PANEL_X, 58, 320, 634, 12); ctx.stroke();
  // stringer
  const cap = upgradeValue(g, 'stringer'), used = S.stringer.reduce((a, f) => a + f.sp.slots, 0);
  text(ctx, `STRINGER  ${used}/${cap} slots`, PANEL_X + 16, 82, 17.5, used >= cap ? '#ff9a7a' : '#d8f2e4');
  if (used >= cap) text(ctx, 'FULL - big fish bounce off!', PANEL_X + 16, 108, 12, '#ffb59a');
  let sx = PANEL_X + 16;
  for (let i = 0; i < cap; i++) {
    ctx.strokeStyle = 'rgba(160,220,200,0.4)'; ctx.lineWidth = 1.4;
    rr(ctx, sx, 118, 34, 40, 7); ctx.stroke();
    sx += 39;
    if (sx > PANEL_X + 290) break;
  }
  sx = PANEL_X + 16;
  for (const f of S.stringer) {
    const mini = { ...f, x: sx + 17, y: 138, vx: 10, vy: 0, dir: 1 };
    drawFish(ctx, mini, t, 0.42 / Math.max(0.6, f.sp.size));
    text(ctx, `${f.sp.value}`, sx + 17, 166, 11, RARITY_COLOR[f.sp.rarity], 'center');
    sx += 39 * f.sp.slots;
  }
  if (!S.stringer.length) text(ctx, 'empty - sweep them up on the rise', PANEL_X + 16, 168, 12, '#8fb8ac');
  // aquarium: kept fish visibly swim
  text(ctx, `AQUARIUM  kept ${g.aquarium.length}`, PANEL_X + 16, 190, 15, '#d8f2e4');
  const aq = ctx.createLinearGradient(0, 202, 0, 286);
  aq.addColorStop(0, '#2a7a8a'); aq.addColorStop(1, '#123c4e');
  ctx.fillStyle = aq; rr(ctx, PANEL_X + 14, 202, 292, 84, 9); ctx.fill();
  ctx.strokeStyle = 'rgba(190,240,230,0.6)'; rr(ctx, PANEL_X + 14, 202, 292, 84, 9); ctx.stroke();
  for (let i = 0; i < 9; i++) { // tank kelp + gravel
    ctx.strokeStyle = 'rgba(80,170,110,0.8)'; ctx.lineWidth = 3.4;
    const x = PANEL_X + 34 + i * 32;
    ctx.beginPath(); ctx.moveTo(x, 286);
    ctx.quadraticCurveTo(x + Math.sin(t * 1.3 + i) * 8, 252, x + Math.sin(t * 1.3 + i * 2) * 12, 224 + (i % 3) * 9); ctx.stroke();
  }
  g.aquarium.slice(-7).forEach((sp, i) => {
    const swimX = PANEL_X + 60 + ((t * (14 + i * 3) + i * 97) % 210);
    const flip = Math.floor((t * (14 + i * 3) + i * 97) / 210) % 2 ? -1 : 1;
    drawFish(ctx, { sp, x: flip > 0 ? swimX : PANEL_X + 320 - (swimX - PANEL_X), y: 228 + (i % 3) * 20, vx: 10 * flip, vy: 0, dir: flip, phase: t * 2 + i * 2, herded: 0 }, t, 0.72 / Math.max(0.7, sp.size));
  });
  if (!g.aquarium.length) text(ctx, 'keep a fish at tally - it lives here', PANEL_X + 160, 244, 12.5, '#a8d8cc', 'center');
  // upgrade shelf: 3 cards, always visible
  text(ctx, 'UPGRADE SHELF', PANEL_X + 16, 308, 15, '#ffd76a');
  text(ctx, `${g.coins} coins`, PANEL_X + 304, 308, 15, '#ffd76a', 'right');
  UPGRADES.forEach((u, i) => {
    const y = 322 + i * 82, lvl = g.upgrades[u.id], cost = upgradeCost(g, u.id);
    const afford = cost !== null && g.coins >= cost;
    ctx.fillStyle = afford ? 'rgba(38,84,74,0.95)' : 'rgba(20,48,54,0.95)';
    rr(ctx, PANEL_X + 14, y, 292, 74, 10); ctx.fill();
    ctx.strokeStyle = afford ? '#ffd76a' : 'rgba(140,200,190,0.35)'; ctx.lineWidth = afford ? 2.2 : 1.3;
    rr(ctx, PANEL_X + 14, y, 292, 74, 10); ctx.stroke();
    text(ctx, u.name, PANEL_X + 28, y + 19, 15.5, '#eaf6ee');
    text(ctx, '●'.repeat(lvl) + '○'.repeat(3 - lvl), PANEL_X + 292, y + 19, 14, '#ffd76a', 'right');
    const cur = u.levels[lvl], nxt = lvl < 3 ? u.levels[lvl + 1] : null;
    text(ctx, nxt ? `${u.unit}: ${cur} → ${nxt}` : `${u.unit}: ${cur} MAX`, PANEL_X + 28, y + 42, 13.5, '#a8d8cc');
    text(ctx, cost === null ? 'MAXED' : `buy ${cost}c  [${7 + i}]`, PANEL_X + 292, y + 58, 13.5, afford ? '#ffd76a' : '#7a9a92', 'right');
    S.buttons.push({ id: 'upgrade:' + u.id, x: PANEL_X + 14, y, w: 292, h: 74 });
  });
  // bait row
  text(ctx, 'BAIT', PANEL_X + 16, 580, 14, '#d8f2e4');
  BAITS.forEach((b, i) => {
    const x = PANEL_X + 14 + i * 75, sel = g.bait === b.id;
    ctx.fillStyle = sel ? 'rgba(122,90,38,0.95)' : 'rgba(20,48,54,0.95)';
    rr(ctx, x, 594, 70, 52, 8); ctx.fill();
    ctx.strokeStyle = sel ? '#ffd76a' : 'rgba(140,200,190,0.35)'; rr(ctx, x, 594, 70, 52, 8); ctx.stroke();
    text(ctx, b.name.split(' ')[0], x + 35, 612, 12.5, '#eaf6ee', 'center');
    text(ctx, b.cost ? `${b.cost}c [${i + 1}]` : `free [${i + 1}]`, x + 35, 632, 11, '#a8d8cc', 'center', 600);
    S.buttons.push({ id: 'bait:' + b.id, x, y: 594, w: 70, h: 52 });
  });
  text(ctx, BAITS.find((b) => b.id === g.bait).desc, PANEL_X + 16, 664, 12.5, '#8fb8ac');
  text(ctx, `harmony ${g.harmony}  ·  day sold ${g.daySold}c`, PANEL_X + 304, 664, 12.5, '#bfe6d8', 'right');
}

function drawHud(ctx, S) {
  const g = S.game;
  ctx.fillStyle = 'rgba(6,26,32,0.94)'; ctx.fillRect(0, 0, WORLD.w, 50);
  text(ctx, 'CURRENT CHOIR', 18, 18, 23, '#eaf6ee');
  text(ctx, 'herd the river · hook the song', 18, 39, 11.5, '#8fd0c0', 'left', 600);
  const chips = [
    `${g.coins} coins`, `cast ${g.castNo + 1}/${g.castNo + g.castsLeft}`,
    g.time.toUpperCase(), g.weather.toUpperCase(),
    g.habitat === 'mangrove' ? 'Mangrove Mouth' : 'Kelp Hollow',
    `seed ${g.seed}`,
  ];
  let x = 330;
  for (const c of chips) {
    ctx.font = '700 14px system-ui, sans-serif';
    const w = ctx.measureText(c).width + 24;
    ctx.fillStyle = 'rgba(24,62,70,0.95)'; rr(ctx, x, 9, w, 32, 16); ctx.fill();
    ctx.strokeStyle = 'rgba(140,220,200,0.4)'; rr(ctx, x, 9, w, 32, 16); ctx.stroke();
    text(ctx, c, x + w / 2, 25, 14, '#d8f2e4', 'center');
    x += w + 10;
  }
  // prompt bar
  ctx.fillStyle = 'rgba(6,26,32,0.94)'; ctx.fillRect(0, WORLD.bottomY + 4, WORLD.w, 24);
  text(ctx, S.prompt, 18, WORLD.bottomY + 16, 14.5, '#ffe9b8');
  text(ctx, S.controls, WORLD.w - 16, WORLD.bottomY + 16, 12.5, '#8fb8ac', 'right', 600);
}

export function drawScene(ctx, S, t) {
  S.buttons = [];
  drawEnvironment(ctx, S, t);
  const boat = drawBoat(ctx, S, t);
  // fish sorted big-behind-small, predators last
  const sorted = [...S.fish].filter((f) => !f.caught).sort((a, b) => b.sp.size - a.sp.size);
  for (const f of sorted) drawFish(ctx, f, t, S.fight && f === S.fight.fish ? 1.38 : 1); // hooked predator looms
  if (S.released) drawFish(ctx, S.released, t);
  // line + hook + bait
  const hook = S.hook;
  if (S.phase !== 'tally' && S.phase !== 'dayend') {
    ctx.strokeStyle = S.fight && S.fight.tension > 70 ? '#ff8a6a' : 'rgba(240,248,240,0.9)';
    ctx.lineWidth = S.fight ? 2.6 : 1.8;
    ctx.beginPath(); ctx.moveTo(boat.rodTip.x, boat.rodTip.y);
    ctx.quadraticCurveTo((boat.rodTip.x + hook.x) / 2, (boat.rodTip.y + hook.y) / 2 + 26, hook.x, hook.y);
    ctx.stroke();
    // pulse rings
    for (const p of S.pulses) {
      const pglow = ctx.createRadialGradient(hook.x, hook.y, 4, hook.x, hook.y, p.r);
      pglow.addColorStop(0, 'rgba(140,240,220,0.22)'); pglow.addColorStop(0.85, 'rgba(140,240,220,0.09)'); pglow.addColorStop(1, 'rgba(140,240,220,0)');
      ctx.fillStyle = pglow; ctx.beginPath(); ctx.arc(hook.x, hook.y, p.r, 0, 6.29); ctx.fill();
      ctx.strokeStyle = `rgba(160,248,228,${0.95 - 0.45 * (p.r / p.max)})`; ctx.lineWidth = 4.5;
      ctx.beginPath(); ctx.arc(hook.x, hook.y, p.r, 0, 6.29); ctx.stroke();
      ctx.strokeStyle = `rgba(255,230,170,${0.75 - 0.35 * (p.r / p.max)})`; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(hook.x, hook.y, p.r * 0.78, 0, 6.29); ctx.stroke();
      // chevrons on the ring point INWARD: the school is pulled to the bait
      ctx.strokeStyle = 'rgba(255,215,106,0.95)'; ctx.lineWidth = 4.6; ctx.lineCap = 'round';
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * 6.283 + t * 0.35, cx = hook.x + Math.cos(a) * p.r, cy = hook.y + Math.sin(a) * p.r;
        const ix = -Math.cos(a), iy = -Math.sin(a), px = -iy, py = ix; // inward + perpendicular
        ctx.beginPath();
        ctx.moveTo(cx - ix * 4 + px * 10, cy - iy * 4 + py * 10);
        ctx.lineTo(cx + ix * 13, cy + iy * 13);
        ctx.lineTo(cx - ix * 4 - px * 10, cy - iy * 4 - py * 10);
        ctx.stroke();
      }
    }
    // bait glow + hook
    const bg = ctx.createRadialGradient(hook.x, hook.y, 2, hook.x, hook.y, 30);
    bg.addColorStop(0, 'rgba(255,226,150,0.95)'); bg.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(hook.x, hook.y, 30, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#ffd76a'; ctx.beginPath(); ctx.ellipse(hook.x, hook.y, 7, 5, 0.5, 0, 6.29); ctx.fill();
    ctx.strokeStyle = '#e8f2ee'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(hook.x + 3, hook.y + 8, 7, 3.4, 6.6); ctx.stroke();
    // depth tag on the hook: sim-true, rides the line
    const dm = depthOfY(hook.y).toFixed(1);
    ctx.fillStyle = 'rgba(6,28,34,0.85)'; rr(ctx, hook.x + 16, hook.y - 13, 86, 26, 8); ctx.fill();
    text(ctx, `${dm}m · ${S.phase.toUpperCase()}`, hook.x + 59, hook.y, 12.5, '#bfe6d8', 'center');
    if (S.phase === 'descend') { // target depth marker
      ctx.strokeStyle = 'rgba(255,215,106,0.85)'; ctx.setLineDash([6, 6]); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(70, yOfDepth(S.targetDepth)); ctx.lineTo(WORLD.right, yOfDepth(S.targetDepth)); ctx.stroke();
      ctx.setLineDash([]);
      text(ctx, `target ${S.targetDepth}m`, 76, yOfDepth(S.targetDepth) - 13, 13, '#ffd76a');
    }
  }
  // bite telegraph ring
  if (S.bite) {
    const p = S.bite.t / (BITE.telegraphMs / 1000), pred = S.bite.fish;
    ctx.strokeStyle = p > 0.8 ? '#ffd76a' : '#ff8a6a'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(pred.x, pred.y, 96 * (1 - p) + 34, 0, 6.29); ctx.stroke();
    ctx.fillStyle = 'rgba(80,20,14,0.88)'; rr(ctx, pred.x - 92, pred.y - 104, 184, 34, 9); ctx.fill();
    text(ctx, p > 0.5 ? 'STRIKE IN THE GOLD!' : 'PREDATOR BITING...', pred.x, pred.y - 87, 15, '#ffe9b8', 'center');
  }
  // fight tension bar
  if (S.fight) {
    const ft = S.fight, bx = 150, bw = 648, by = 630;
    ctx.fillStyle = 'rgba(6,28,34,0.92)'; rr(ctx, bx - 16, by - 50, bw + 32, 104, 14); ctx.fill();
    ctx.strokeStyle = 'rgba(255,215,106,0.5)'; ctx.lineWidth = 2; rr(ctx, bx - 16, by - 50, bw + 32, 104, 14); ctx.stroke();
    text(ctx, `FIGHT ${ft.sp.name} · landed ${(ft.progress / ft.need * 100).toFixed(0)}%`, bx, by - 30, 19, '#eaf6ee');
    if (ft.state === 'telegraph') text(ctx, ft.surgeDir > 0 ? 'SURGE →  release + brace ←' : '← SURGE  release + brace →', bx + bw, by - 30, 19, '#ffb59a', 'right');
    if (ft.state === 'surge') text(ctx, 'SURGING!', bx + bw, by - 30, 20, '#ff8a6a', 'right');
    ctx.fillStyle = '#2a6b5e'; rr(ctx, bx, by, bw * 0.25, 30, 7); ctx.fill();
    ctx.fillStyle = '#c9a84e'; ctx.fillRect(bx + bw * 0.25, by, bw * 0.45, 30);
    ctx.fillStyle = '#b44a38'; rr(ctx, bx + bw * 0.7, by, bw * 0.3, 30, 7); ctx.fill();
    text(ctx, 'SLACK', bx + bw * 0.12, by + 15, 14, '#eaf6ee', 'center');
    text(ctx, 'SAFE', bx + bw * 0.47, by + 15, 14, '#2a2410', 'center');
    text(ctx, 'DANGER', bx + bw * 0.85, by + 15, 14, '#ffe9d8', 'center');
    const tx = bx + bw * Math.min(1, ft.tension / 100);
    ctx.fillStyle = '#fff'; ctx.beginPath();
    ctx.moveTo(tx, by - 9); ctx.lineTo(tx - 10, by - 24); ctx.lineTo(tx + 10, by - 24); ctx.closePath(); ctx.fill();
    ctx.fillRect(tx - 2.5, by - 5, 5, 40);
    text(ctx, `tension ${ft.tension.toFixed(0)}%`, bx + bw / 2, by + 44, 16, ft.tension > 70 ? '#ff9a7a' : '#bfe6d8', 'center');
  }
  // popups: instant value / rarity at contact
  for (const p of S.popups) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
    ctx.fillStyle = 'rgba(6,28,34,0.88)';
    ctx.font = '700 14px system-ui, sans-serif';
    const w = ctx.measureText(p.text).width + 22;
    rr(ctx, p.x - w / 2, p.y - 15, w, 30, 9); ctx.fill();
    text(ctx, p.text, p.x, p.y, 14, p.color, 'center');
    ctx.globalAlpha = 1;
  }
  // herding vectors: while a pulse ring is live, herded fish show their
  // pull toward the bait — the hook mechanic, drawn.
  if (S.pulses.length) {
    ctx.strokeStyle = 'rgba(140,240,220,0.55)'; ctx.lineWidth = 2.2; ctx.setLineDash([5, 6]);
    for (const f of S.fish) {
      if (f.caught || f.herded <= 0) continue;
      ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(S.hook.x, S.hook.y); ctx.stroke();
    }
    ctx.setLineDash([]);
  }
  // vignette over the world only (panel/HUD drawn after stay crisp)
  const vg = ctx.createRadialGradient(472, 380, 300, 472, 380, 760);
  vg.addColorStop(0, 'rgba(2,14,20,0)'); vg.addColorStop(1, 'rgba(2,14,20,0.42)');
  ctx.fillStyle = vg; ctx.fillRect(0, 50, PANEL_X - 4, WORLD.bottomY - 46);
  drawPanel(ctx, S, t);
  drawHud(ctx, S);
  if (S.phase === 'tally') drawTally(ctx, S, t);
  if (S.showLog) drawLog(ctx, S, t);
  if (S.phase === 'dayend') drawDayEnd(ctx, S);
  // callout labels (demo frames): short, sim-true, off the fish
  for (const c of S.callouts || []) {
    const fs = c.big ? 25 : 17, hh = c.big ? 52 : 37, pad = c.big ? 18 : 13;
    ctx.font = `800 ${fs}px system-ui, sans-serif`;
    const w = ctx.measureText(c.text).width + pad * 2;
    ctx.fillStyle = 'rgba(2,14,20,0.45)'; rr(ctx, c.x + 3, c.y + 4, w, hh, 10); ctx.fill();
    ctx.fillStyle = 'rgba(8,34,40,0.95)'; rr(ctx, c.x, c.y, w, hh, 10); ctx.fill();
    ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = c.big ? 3.2 : 2.2; rr(ctx, c.x, c.y, w, hh, 10); ctx.stroke();
    text(ctx, c.text, c.x + pad, c.y + hh / 2 + 1, fs, '#ffe9b8', 'left', 800);
    if (c.tx !== undefined) {
      ctx.strokeStyle = 'rgba(255,215,106,0.9)'; ctx.lineWidth = c.big ? 3.2 : 2.4;
      ctx.beginPath(); ctx.moveTo(c.x + w / 2, c.y + hh); ctx.lineTo(c.tx, c.ty); ctx.stroke();
      ctx.fillStyle = '#ffd76a'; ctx.beginPath(); ctx.arc(c.tx, c.ty, 4.4, 0, 6.29); ctx.fill();
    }
  }
}

function drawTally(ctx, S, t) {
  const g = S.game;
  ctx.fillStyle = 'rgba(5,22,28,0.72)'; ctx.fillRect(0, 62, PANEL_X - 8, WORLD.bottomY - 58);
  ctx.fillStyle = 'rgba(9,38,44,0.97)'; rr(ctx, 96, 104, 744, 540, 16); ctx.fill();
  ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 2.2; rr(ctx, 96, 104, 744, 540, 16); ctx.stroke();
  text(ctx, 'SURFACE TALLY - you decide every fish', 128, 140, 24, '#eaf6ee');
  const total = S.tally.reduce((a, f) => a + f.sp.value, 0);
  text(ctx, `${S.tally.length} fish · ${total}c on the stringer · harmony ${g.harmony}`, 128, 168, 15, '#a8d8cc');
  S.tally.forEach((f, i) => {
    const y = 196 + i * 62;
    if (y > 580) return;
    ctx.fillStyle = i === S.tallyIdx ? 'rgba(38,84,74,0.95)' : 'rgba(18,48,54,0.9)';
    rr(ctx, 120, y, 696, 54, 10); ctx.fill();
    drawFish(ctx, { ...f, x: 196, y: y + 27, vx: 10, vy: 0, dir: 1 }, t, 0.9 / Math.max(0.65, f.sp.size));
    text(ctx, f.sp.name, 252, y + 18, 16.5, '#eaf6ee');
    text(ctx, `${f.sp.rarity} · ${f.sp.behavior} · ${f.sp.slots} slot`, 252, y + 39, 12.5, RARITY_COLOR[f.sp.rarity], 'left', 600);
    text(ctx, `${f.sp.value}c`, 470, y + 27, 19, '#ffd76a', 'center');
    const acts = [['sell', 'SELL [1]'], ['keep', 'KEEP [2]'], ['release', 'RELEASE [3]']];
    acts.forEach(([id, label], j) => {
      const x = 512 + j * 102;
      ctx.fillStyle = ['#7a5a26', '#2a6b7a', '#2e6b4a'][j];
      rr(ctx, x, y + 9, 94, 36, 8); ctx.fill();
      text(ctx, label, x + 47, y + 27, 12.5, '#fff', 'center');
      S.buttons.push({ id: `tally:${id}:${i}`, x, y: y + 9, w: 94, h: 36 });
    });
  });
  if (!S.tally.length) text(ctx, 'nothing caught - the choir keeps its song. Cast again.', 468, 320, 17, '#a8d8cc', 'center');
  text(ctx, 'SELL coins · KEEP swims in your aquarium · RELEASE +harmony draws rarer fish', 128, 612, 14, '#8fd0c0');
}

function drawLog(ctx, S, t) {
  const g = S.game;
  ctx.fillStyle = 'rgba(5,22,28,0.78)'; ctx.fillRect(0, 62, PANEL_X - 8, WORLD.bottomY - 58);
  ctx.fillStyle = 'rgba(9,38,44,0.97)'; rr(ctx, 80, 92, 776, 566, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(140,220,200,0.6)'; ctx.lineWidth = 2; rr(ctx, 80, 92, 776, 566, 16); ctx.stroke();
  text(ctx, 'JOURNAL + RIVER MAP', 112, 128, 24, '#eaf6ee');
  text(ctx, `day worth: sold ${g.daySold}c · kept ${g.dayKept} · released ${g.dayReleased} · harmony ${g.harmony}`, 112, 156, 15, '#ffd76a');
  // habitat map: two mouths, bands, weather/time icons as labels
  const mapY = 182;
  for (const [i, hab] of [['mangrove', 'Mangrove Mouth', 'ambushers in roots'], ['kelp', 'Kelp Hollow', 'shy fish bold, sprat wall']].entries()) {
    const x = 112 + i * 372, sel = g.habitat === hab[0];
    ctx.fillStyle = sel ? 'rgba(38,84,74,0.95)' : 'rgba(18,48,54,0.9)';
    rr(ctx, x, mapY, 356, 128, 12); ctx.fill();
    ctx.strokeStyle = sel ? '#ffd76a' : 'rgba(140,200,190,0.4)'; rr(ctx, x, mapY, 356, 128, 12); ctx.stroke();
    // mini river cross-section
    const mg = ctx.createLinearGradient(0, mapY + 44, 0, mapY + 112);
    mg.addColorStop(0, '#3d9291'); mg.addColorStop(1, '#0d3342');
    ctx.fillStyle = mg; rr(ctx, x + 14, mapY + 52, 328, 62, 8); ctx.fill();
    for (let k = 0; k < 8; k++) {
      ctx.strokeStyle = i ? 'rgba(90,190,120,0.9)' : 'rgba(60,44,32,0.9)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(x + 30 + k * 42, mapY + 112);
      ctx.quadraticCurveTo(x + 38 + k * 42, mapY + 78, x + 30 + k * 42 + Math.sin(t + k) * 6, mapY + 52); ctx.stroke();
    }
    text(ctx, hab[1] + (sel ? '  · HERE' : '  [H] travel'), x + 16, mapY + 18, 16.5, '#eaf6ee');
    text(ctx, hab[2], x + 16, mapY + 38, 12, '#a8d8cc', 'left', 600);
    S.buttons.push({ id: 'habitat:' + hab[0], x, y: mapY, w: 356, h: 128 });
  }
  text(ctx, `${g.time} · ${g.weather} - dawn curious, dusk greedy, night rare; rain bottom, wind schools`, 112, 336, 13.5, '#8fd0c0');
  // species journal grid
  const { SPECIES } = S.data;
  SPECIES.forEach((sp, i) => {
    const col = i % 4, row = Math.floor(i / 4);
    const x = 112 + col * 188, y = 356 + row * 72, n = g.journal[sp.id] || 0;
    ctx.fillStyle = n ? 'rgba(24,62,70,0.95)' : 'rgba(14,36,42,0.9)';
    rr(ctx, x, y, 178, 64, 9); ctx.fill();
    if (n) drawFish(ctx, { sp, x: x + 44, y: y + 30, vx: 10, vy: 0, dir: 1, phase: t * 2 + i, herded: 0 }, t, 0.5 / Math.max(0.65, sp.size));
    else text(ctx, '?', x + 44, y + 32, 26, '#4a6b72', 'center');
    text(ctx, n ? sp.name : 'unseen', x + 80, y + 20, 11.5, n ? '#eaf6ee' : '#6b8a92');
    text(ctx, n ? `${sp.behavior} ×${n} · ${sp.value}c` : sp.band + ' band', x + 80, y + 40, 10.5, RARITY_COLOR[sp.rarity], 'left', 600);
  });
  text(ctx, 'TAB / L close · H switch habitat (next cast)', 112, 640, 13.5, '#8fb8ac');
}

function drawDayEnd(ctx, S) {
  const g = S.game;
  ctx.fillStyle = 'rgba(5,22,28,0.8)'; ctx.fillRect(0, 62, PANEL_X - 8, WORLD.bottomY - 58);
  ctx.fillStyle = 'rgba(9,38,44,0.97)'; rr(ctx, 180, 180, 580, 340, 16); ctx.fill();
  ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 2.4; rr(ctx, 180, 180, 580, 340, 16); ctx.stroke();
  text(ctx, 'THE DAY IS WORTH', 470, 232, 26, '#eaf6ee', 'center');
  text(ctx, `${g.daySold} coins sold`, 470, 282, 34, '#ffd76a', 'center');
  text(ctx, `kept ${g.dayKept} in the aquarium · released ${g.dayReleased} · harmony ${g.harmony}`, 470, 326, 16, '#a8d8cc', 'center');
  if (g.bestCatch) text(ctx, `best catch: ${g.bestCatch.name} (${g.bestCatch.value}c)`, 470, 358, 16, '#bfe6d8', 'center');
  text(ctx, g.daySold >= 600 ? 'The choir sings your name tonight.' : '600c makes a legendary day - herd deeper, release smarter.', 470, 400, 15, '#8fd0c0', 'center');
  text(ctx, 'ENTER new day (same seed river, upgrades kept)', 470, 456, 15, '#ffe9b8', 'center');
}
