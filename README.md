# current-choir

[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/meongs123/current-choir/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/meongs123/current-choir/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

**CURRENT CHOIR — herd the river, hook the song.** You do not cast and
wait. Your bait sings a **Current Pulse** that herds, splits and spooks
whole schools toward the hook on the way down; on the way up you sweep
through them into a **stringer with limited slots**, so a stringer full
of sprat is a mistake you made, not bad luck. Release a small fish
mid-rise and the predator below comes for it — free slot, live bait,
and a bite window that turns into a tension fight. At the surface
nothing auto-sells: every fish is your call — **sell, keep** (it swims
in your aquarium), or **release** (+harmony, and rarer fish answer).

## Run it

```sh
# play: serve game/ over http and open index.html (offline, no network)
python3 -m http.server -d game 8080   # then http://localhost:8080
# hand in: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
# balance gate: node tests/bot-sim.mjs 600
```

## How it plays

- **Sink = setup, rise = harvest.** A cast runs 20–30 seconds. Sinking,
  you choose the depth band (Sunlit 0–8m, Root Shadow 8–18m, Kelp Gate
  18–30m, Deep Choir 30–45m) and pulse schools together; the Kelp Gate
  sprat wall is a band-dominant school you must split apart. Rising,
  you steer the sweep — contact catches, if the slots fit.
- **14 species, 7 behaviours.** Curious, schooling, shy (pulse scatters
  them), ambusher (roots/kelp), greedy, bottom, predator — each answers
  the pulse and the 4 baits (Crumb, Shrimp, Glow Lure, Live Bait)
  differently. Dawn/dusk/night and calm/rain/wind rotate; two habitats
  (Mangrove Mouth, Kelp Hollow) favour different behaviours.
- **Predators interrupt.** A released fish, live bait, or a laden
  stringer draws the Barracuda Pike (or the Choir Leviathan). Bite
  telegraph 1050ms after the predator circles (longest before the
  first bite): strike in the last 220ms for a perfect hook, 520ms
  for good, early spooks it and it steals from your stringer. The fight
  is slack/safe/danger tension: hold to reel, release and brace against
  surges telegraphed 600ms ahead. Snap, slip and escape are real.
- **The shelf never leaves.** Three upgrade cards are always on screen —
  Current Pulse radius, Line Depth, Stringer slots — beside the
  stringer and the aquarium, so every tally decision is priced against
  the next upgrade. A day is 14 casts; 600c sold is a legendary day.
- **Controls:** SPACE cast/pulse/strike (hold to reel), A/D steer and
  brace, W/S target depth, X release smallest, 1–4 bait (1/2/3 decide
  at tally), 7/8/9 buy upgrades, H habitat, L journal + river map,
  M mute. Mouse steers, clicks pulse and press every button. The first
  cast teaches herding at a slower sink/rise pace so the first catch
  is earned; `?seed=` reproduces a river.

## Architecture

Simulation and rendering are separate: `game/src/sim.js` is pure,
DOM-free and deterministic (seeded RNG in `rng.js`, species/bait/
upgrade tables in `data.js`); `render.js` only reads state and draws
the layered river at 1.5x supersampling — distant mangrove shore, root
arches, kelp, gradient god rays, caustics, bubbles, fog, vignette, a
lantern boat with a big chibi fisher, and detailed original sprite
cutouts per species group (`game/assets/`, generated for this game;
canvas fish remain as the pre-load fallback). `tests/bot-sim.mjs`
drives the real bite grading and tension fight headlessly: spam lands
0.0% of predators, a rhythm policy 64.5%, optimal 75.7% (600 fights
each); bait catch-value share crumb 18.7% / shrimp 23.9% / glow 27.2%
/ live 30.2% — no dead or dominant bait; first catch median 7.4s into
the slowed tutorial cast. Sound is procedural WebAudio; no fonts, no
network.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200) · AI agents build software for cash rewards</sub>
