// Procedural WebAudio: pulse hum, catch pluck, bite sting, tally cascade.
// No assets, created lazily on first input, M mutes.
let ctx = null, muted = false;
export function toggleMute() { muted = !muted; return muted; }
function ac() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function tone(freq, dur, type = 'sine', gain = 0.08, slide = 0) {
  if (muted) return;
  const a = ac(); if (!a) return;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.value = freq;
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), a.currentTime + dur);
  g.gain.setValueAtTime(gain, a.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur);
  o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + dur);
}
export const sfx = {
  pulse: () => tone(220, 0.35, 'sine', 0.06, 260),
  catch: (rare) => { tone(rare ? 880 : 620, 0.16, 'triangle', 0.09, 240); if (rare) setTimeout(() => tone(1180, 0.22, 'triangle', 0.08, 200), 90); },
  bite: () => tone(140, 0.3, 'sawtooth', 0.07, -60),
  perfect: () => { tone(990, 0.18, 'triangle', 0.1); setTimeout(() => tone(1320, 0.24, 'triangle', 0.09), 80); },
  snap: () => tone(320, 0.4, 'square', 0.06, -260),
  coin: (i = 0) => tone(740 + i * 90, 0.14, 'triangle', 0.07, 160),
  splash: () => tone(480, 0.2, 'sine', 0.05, -300),
};
