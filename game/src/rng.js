// Seeded RNG: the whole river is reproducible from one number.
// Simulation never calls Math.random; render-only sparkle may.
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  const next = () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
  return {
    next,
    range: (a, b) => a + next() * (b - a),
    int: (a, b) => a + Math.floor(next() * (b - a + 1)),
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    chance: (p) => next() < p,
    state: () => s,
  };
}
export function seedFromUrl() {
  const q = new URLSearchParams(location.search);
  const raw = q.get('seed');
  if (raw && /^\d+$/.test(raw)) return Number(raw) >>> 0;
  return 20261213;
}
