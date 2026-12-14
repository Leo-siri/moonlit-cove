[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/Leo-siri/moonlit-cove/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/Leo-siri/moonlit-cove/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

# Moonlit Cove

A quiet day of fishing, from dawn to dusk. Cast from the pier, read the
bobber, fight the fish on line tension, sell your basket at the pier shop,
and be home by dark — unless you're after the moon eels.

Static files, no build step, no network requests: open `game/index.html`
in desktop Chrome (or serve the folder) and play.

## How to play

One fishing day runs 06:00–20:00 (about 4.5 minutes). The light changes
with the hour, and so do the fish.

1. **Cast** — hold **Space** or the **mouse button** to charge power,
   release to throw. Farther casts reach rarer fish.
2. **Set the hook depth** — **↑ / ↓** (or **W / S**, or move the mouse
   over the water) before casting. Shallow water holds minnows and koi;
   the cove floor holds catfish and the Ancient Sturgeon.
3. **Strike** — wait for the bobber to dive and the **"!"** to flash, then
   press **Space** / click immediately. Pressing early reels in empty;
   striking late lets it spit the hook.
4. **Fight** — hold to reel, but watch the **tension bar**: keep the needle
   in the green. When the fish **surges** (it shakes and the bar flashes),
   ease off or the line snaps. Lean **← / →** (or **A / D**, or the mouse)
   toward the fish's pull to calm the tension. Let it go fully slack for
   too long and it shakes free.
5. **Sell and upgrade** — press **B** at the pier shop to sell your basket,
   buy bait (worms, brine shrimp, a reusable glow lure) and better rods.
   Better bait bites faster and tilts the odds toward rare fish; better
   rods reel faster with gentler tension.
6. **Dusk** — at 20:00 the day settles: catch log, total earnings, best
   fish and an angler rating (S/A/B/C/D). Then shop and fish the next day.

Eight species, from the Silver Minnow to the legendary Ancient Sturgeon.
Moon Eels only bite after dark — or early, if you fish a glow lure.
Trophy-sized fish (top of their weight range) pay 1.5×.

### Controls

| Input | Action |
|---|---|
| Space / mouse hold + release | Charge and cast; strike; hold to reel |
| ↑ ↓ / W S / mouse height | Hook depth |
| ← → / A D / mouse side | Lean the rod toward the pull |
| 1 / 2 / 3, Q / E | Choose / cycle bait |
| B | Pier shop (sell, buy, upgrade) |
| ↑ ↓ + Enter, or click | Shop selection |
| P | Pause |
| M | Mute |
| R | Restart (new game) |
| Enter | Confirm / start |

## Structure

```
game/index.html        canvas shell, loads the scripts below
game/src/config.js     tuning data: species, bait, rods, geometry, UI rects
game/src/random.js     seeded RNG (mulberry32) for reproducible runs
game/src/world.js      pure game simulation (no DOM): cast/bite/tension
                       fight, basket, shop, day clock, settlement
game/src/render.js     all Canvas drawing: cove, day/night light, fish,
                       fisher, HUD, title/shop/settlement screens
game/src/input.js      keyboard + mouse (+ touch) → plain input state
game/src/audio.js      WebAudio synth cues, no audio files
game/src/shots.js      ?shot=start|play|deep|end screenshot scenes, played
                       forward by an autopilot through the real rules
game/src/main.js       boot, game loop, click routing
tests/logic.test.js    headless Node tests for the core rules
screenshots/           1-start (cover), 2-play, 3-deep, 4-end
shots.json             screenshot scene queries (?shot=…&seed=1)
```

`?seed=<text>` makes a run reproducible; `?shot=start|play|deep|end`
stages the screenshot scenes. Sound is synthesized in-browser; all art is
drawn on the canvas. Original name, art and sounds.
