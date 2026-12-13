// CURRENT CHOIR data tables. Every species behaves differently, lives in a
// depth band, and answers the Current Pulse in its own way. Values are the
// sim-true numbers the HUD, popups and tally print.
export const BANDS = [
  { id: 'sunlit', name: 'SUNLIT 0-8m', top: 0, bottom: 8, tint: '#2e7f86' },
  { id: 'roots', name: 'ROOT SHADOW 8-18m', top: 8, bottom: 18, tint: '#1d5f6b' },
  { id: 'kelp', name: 'KELP GATE 18-30m', top: 18, bottom: 30, tint: '#14454f' },
  { id: 'choir', name: 'DEEP CHOIR 30-45m', top: 30, bottom: 45, tint: '#0b2c3a' },
];

// behavior: curious | schooling | shy | ambusher | greedy | bottom | predator
// pulse: chance a pulse ring turns this fish toward the bait (shy flee instead)
// baits: attraction multiplier per bait id
export const SPECIES = [
  { id: 'sprat', name: 'Needle Sprat', behavior: 'schooling', band: 'kelp', size: 0.55, slots: 1, value: 6, rarity: 'common', body: '#c8d6d2', belly: '#eef3ec', fin: '#7fa3a0', mark: 'stripe', speed: 46, pulse: 0.72, baits: { crumb: 1.5, shrimp: 0.8, glow: 0.7, live: 0.4 } },
  { id: 'minnow', name: 'Glass Minnow', behavior: 'curious', band: 'sunlit', size: 0.5, slots: 1, value: 8, rarity: 'common', body: '#a8c8c0', belly: '#e8f2e4', fin: '#6b9a92', mark: 'dot', speed: 40, pulse: 0.82, baits: { crumb: 1.6, shrimp: 0.9, glow: 0.8, live: 0.3 } },
  { id: 'goby', name: 'Mud Goby', behavior: 'bottom', band: 'roots', size: 0.62, slots: 1, value: 11, rarity: 'common', body: '#8a7a5c', belly: '#cbb98f', fin: '#5f5138', mark: 'blotch', speed: 22, pulse: 0.35, baits: { crumb: 0.7, shrimp: 1.5, glow: 0.5, live: 0.6 } },
  { id: 'perch', name: 'Lantern Perch', behavior: 'curious', band: 'sunlit', size: 0.8, slots: 1, value: 16, rarity: 'common', body: '#d9a84e', belly: '#f2ddae', fin: '#a8742c', mark: 'bars', speed: 38, pulse: 0.78, baits: { crumb: 1.2, shrimp: 1.1, glow: 1.0, live: 0.5 } },
  { id: 'darter', name: 'Root Darter', behavior: 'shy', band: 'roots', size: 0.7, slots: 1, value: 22, rarity: 'uncommon', body: '#5d8a6a', belly: '#cfe0bd', fin: '#38604a', mark: 'stripe', speed: 62, pulse: 0.18, baits: { crumb: 0.6, shrimp: 1.2, glow: 1.4, live: 0.7 } },
  { id: 'catfish', name: 'Whisker Catfish', behavior: 'bottom', band: 'kelp', size: 1.15, slots: 2, value: 34, rarity: 'uncommon', body: '#5c6470', belly: '#a9b2ba', fin: '#39404a', mark: 'whisker', speed: 26, pulse: 0.4, baits: { crumb: 0.5, shrimp: 1.6, glow: 0.6, live: 1.0 } },
  { id: 'bream', name: 'Choir Bream', behavior: 'schooling', band: 'roots', size: 0.9, slots: 1, value: 26, rarity: 'uncommon', body: '#7fa8c9', belly: '#dcebf2', fin: '#4a759c', mark: 'scale', speed: 36, pulse: 0.68, baits: { crumb: 1.3, shrimp: 1.0, glow: 1.1, live: 0.4 } },
  { id: 'snapper', name: 'Greedy Snapper', behavior: 'greedy', band: 'kelp', size: 1.0, slots: 1, value: 42, rarity: 'uncommon', body: '#c96a5a', belly: '#f0c9b8', fin: '#94402f', mark: 'bars', speed: 48, pulse: 0.85, baits: { crumb: 0.8, shrimp: 1.4, glow: 0.9, live: 1.2 } },
  { id: 'eel', name: 'Mangrove Eel', behavior: 'ambusher', band: 'roots', size: 1.3, slots: 2, value: 55, rarity: 'rare', body: '#4a6b52', belly: '#9db894', fin: '#2c4634', mark: 'eel', speed: 70, pulse: 0.3, baits: { crumb: 0.3, shrimp: 1.1, glow: 1.3, live: 1.5 } },
  { id: 'koi', name: 'Moon Koi', behavior: 'shy', band: 'sunlit', size: 1.05, slots: 1, value: 68, rarity: 'rare', body: '#e8e2d4', belly: '#faf6ea', fin: '#c9b896', mark: 'patch', speed: 44, pulse: 0.22, baits: { crumb: 1.1, shrimp: 0.7, glow: 1.6, live: 0.3 } },
  { id: 'grouper', name: 'Kelp Grouper', behavior: 'ambusher', band: 'kelp', size: 1.45, slots: 2, value: 84, rarity: 'rare', body: '#6b7a4a', belly: '#c2c79a', fin: '#46522c', mark: 'blotch', speed: 34, pulse: 0.38, baits: { crumb: 0.4, shrimp: 1.3, glow: 0.8, live: 1.4 } },
  { id: 'drum', name: 'Deep Drum', behavior: 'bottom', band: 'choir', size: 1.35, slots: 2, value: 96, rarity: 'rare', body: '#7a6a8a', belly: '#c9bcd6', fin: '#4e4260', mark: 'bars', speed: 30, pulse: 0.45, baits: { crumb: 0.4, shrimp: 1.2, glow: 1.5, live: 1.0 } },
  { id: 'pike', name: 'Barracuda Pike', behavior: 'predator', band: 'choir', size: 1.9, slots: 3, value: 170, rarity: 'epic', body: '#8fa3ad', belly: '#e2ebee', fin: '#546a76', mark: 'teeth', speed: 92, pulse: 0.15, baits: { crumb: 0.1, shrimp: 0.5, glow: 0.7, live: 2.2 } },
  { id: 'levi', name: 'Choir Leviathan', behavior: 'predator', band: 'choir', size: 2.6, slots: 3, value: 360, rarity: 'legendary', body: '#3d5a78', belly: '#a8c4d8', fin: '#22384e', mark: 'glow', speed: 66, pulse: 0.12, baits: { crumb: 0.05, shrimp: 0.3, glow: 1.1, live: 2.6 } },
];
export const byId = Object.fromEntries(SPECIES.map((s) => [s.id, s]));

export const BAITS = [
  { id: 'crumb', name: 'Crumb', desc: 'schools + curious', cost: 0 },
  { id: 'shrimp', name: 'Shrimp', desc: 'bottom + greedy', cost: 4 },
  { id: 'glow', name: 'Glow Lure', desc: 'shy + deep', cost: 7 },
  { id: 'live', name: 'Live Bait', desc: 'predators hunt it', cost: 12 },
];

// The three upgrade cards that never leave the screen.
export const UPGRADES = [
  { id: 'current', name: 'CURRENT PULSE', unit: 'herd radius', levels: [110, 150, 195, 250], costs: [60, 140, 300] },
  { id: 'line', name: 'LINE DEPTH', unit: 'max depth m', levels: [18, 30, 38, 45], costs: [70, 160, 340] },
  { id: 'stringer', name: 'STRINGER', unit: 'slots', levels: [5, 7, 9, 12], costs: [55, 130, 280] },
];

export const TIMES = ['dawn', 'dusk', 'night'];
export const WEATHERS = ['calm', 'rain', 'wind'];
export const HABITATS = [
  { id: 'mangrove', name: 'Mangrove Mouth', note: 'roots hide ambushers' },
  { id: 'kelp', name: 'Kelp Hollow', note: 'kelp gate, shy fish bold' },
];
export const RARITY_COLOR = {
  common: '#cfe3da', uncommon: '#8fd0a8', rare: '#7fb8e8', epic: '#c99ae8', legendary: '#ffd76a',
};
