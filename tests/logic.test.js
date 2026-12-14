// Moonlit Cove — headless logic tests. Loads the pure-logic modules
// (config, random, world) into Node and plays the real rules:
// cast -> bite -> strike -> tension fight -> catch / snap / slack escape,
// basket pricing, shop purchases, dusk settlement, next day, restart.
// Run: node tests/logic.test.js
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');

for (const file of ['config.js', 'random.js', 'world.js']) {
  const code = fs.readFileSync(path.join(__dirname, '..', 'game', 'src', file), 'utf8');
  eval(code); // attaches to globalThis.MC (no window in Node)
}
const MC = globalThis.MC;
const STEP = 1 / 60;
const IDLE = { hold: false, pressed: false, released: false, lean: 0, depthDelta: 0 };

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log('ok -', name);
}
function step(w, input) { w.step(STEP, input || IDLE); w.events.length = 0; }
function steps(w, seconds, input) {
  for (let i = 0; i < Math.round(seconds / STEP); i += 1) step(w, input);
}
function freshWorld(seed) {
  const w = MC.world.createWorld(MC.seedFromText(String(seed || 7)));
  w.newGame();
  return w;
}
// Charge a cast to `power` at `depth`, wait for the bite, strike.
// Returns true when reeling.
function castAndHook(w, power, depth) {
  w.setAimDepth(depth);
  step(w, { ...IDLE, pressed: true, hold: true });
  let guard = 0;
  while (w.phase === 'charging' && w.power < power && guard < 300) {
    step(w, { ...IDLE, hold: true });
    guard += 1;
  }
  assert.strictEqual(w.phase, 'charging', 'still charging before release');
  step(w, { ...IDLE, released: true });
  assert.strictEqual(w.phase, 'casting', 'release casts the line');
  guard = 0;
  while (guard < 60 * 25) {
    guard += 1;
    if (w.phase === 'bite') {
      step(w, { ...IDLE, pressed: true, hold: true });
      return w.phase === 'reeling';
    }
    if (w.phase === 'idle' || w.screen !== 'play') return false;
    step(w);
  }
  return false;
}
// Play the tension rules properly: hold in the green, ease off on surges,
// lean toward the pull.
function fightSmart(w) {
  let guard = 0;
  while (w.phase === 'reeling' && guard < 60 * 45) {
    guard += 1;
    const hold = w.reel.tension < (w.reel.surging ? 36 : 66);
    step(w, { ...IDLE, hold, lean: w.reel.pullDir });
  }
  return w.phase;
}
function catchOne(w, power, depth) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    if (w.phase !== 'idle') steps(w, 3);
    if (!castAndHook(w, power, depth)) continue;
    if (fightSmart(w) === 'caught') { steps(w, 3); return true; }
    steps(w, 2);
  }
  return false;
}

check('cast consumes bait and lands farther with more power', () => {
  const near = freshWorld(11);
  const wormsBefore = near.baitCounts.worm;
  castAndHook(near, 25, 0.4);
  assert.strictEqual(near.baitCounts.worm, wormsBefore - 1);
  const far = freshWorld(11);
  castAndHook(far, 95, 0.4);
  assert.ok(far.bobber.landX > near.bobber.landX + 300,
    `far cast ${far.bobber.landX} should beat near cast ${near.bobber.landX}`);
});

check('bite -> strike -> smart reel catches a counted, priced fish', () => {
  const w = freshWorld(7);
  assert.ok(catchOne(w, 60, 0.5), 'autopilot should land a fish');
  assert.strictEqual(w.dayCatchCount, 1);
  assert.strictEqual(w.basket.length, 1);
  assert.strictEqual(w.log.length, 1);
  const fish = w.basket[0];
  assert.ok(fish.weight > 0 && fish.value >= 1, 'fish has weight and value');
  assert.strictEqual(w.basketValue(), fish.value);
});

check('holding through everything snaps the line', () => {
  const w = freshWorld(21);
  assert.ok(castAndHook(w, 70, 0.6));
  let guard = 0;
  while (w.phase === 'reeling' && guard < 60 * 30) {
    guard += 1;
    step(w, { ...IDLE, hold: true, lean: -w.reel.pullDir }); // worst play
  }
  assert.strictEqual(w.phase, 'lost');
  assert.match(w.toast, /snapped/);
  assert.strictEqual(w.basket.length, 0);
});

check('never reeling lets the fish shake free on slack', () => {
  const w = freshWorld(33);
  assert.ok(castAndHook(w, 55, 0.45));
  let guard = 0;
  while (w.phase === 'reeling' && guard < 60 * 15) { step(w); guard += 1; } // hands off
  assert.strictEqual(w.phase, 'lost');
  assert.match(w.toast, /slack/);
});

check('pressing while waiting reels in empty; ignoring the bite loses it', () => {
  const w = freshWorld(44);
  w.setAimDepth(0.4);
  step(w, { ...IDLE, pressed: true, hold: true });
  steps(w, 0.5, { ...IDLE, hold: true });
  step(w, { ...IDLE, released: true });
  let guard = 0;
  while (w.phase !== 'waiting' && guard < 300) { step(w); guard += 1; }
  assert.strictEqual(w.phase, 'waiting');
  step(w, { ...IDLE, pressed: true });
  assert.strictEqual(w.phase, 'idle');

  const w2 = freshWorld(45);
  w2.setAimDepth(0.4);
  step(w2, { ...IDLE, pressed: true, hold: true });
  steps(w2, 0.5, { ...IDLE, hold: true });
  step(w2, { ...IDLE, released: true });
  guard = 0;
  while (w2.phase !== 'bite' && guard < 60 * 25) { step(w2); guard += 1; }
  assert.strictEqual(w2.phase, 'bite');
  steps(w2, 2); // let the strike window expire
  assert.strictEqual(w2.phase, 'lost');
});

check('selling the basket pays exactly its priced value', () => {
  const w = freshWorld(7);
  assert.ok(catchOne(w, 60, 0.5));
  assert.ok(catchOne(w, 75, 0.65));
  const value = w.basketValue();
  const moneyBefore = w.money;
  w.openShop('play');
  assert.strictEqual(w.shopAction(0), true);
  assert.strictEqual(w.money, moneyBefore + value);
  assert.strictEqual(w.basket.length, 0);
  assert.ok(w.log.every((f) => f.sold));
  assert.strictEqual(w.shopAction(0), false, 'empty basket cannot be sold twice');
  w.closeShop();
  assert.strictEqual(w.screen, 'play');
});

check('shop buys bait and rod upgrades, refuses what you cannot afford', () => {
  const w = freshWorld(9);
  w.openShop('play');
  assert.strictEqual(w.shopAction(4), false, 'rod upgrade unaffordable at start');
  assert.strictEqual(w.rodTier, 0);
  const moneyBefore = w.money;
  assert.strictEqual(w.shopAction(1), true, 'buy worms');
  assert.strictEqual(w.money, moneyBefore - 5);
  assert.strictEqual(w.baitCounts.worm, 15);
  w.money = 500; // simulate a rich day to exercise the upgrade path
  assert.strictEqual(w.shopAction(3), true, 'buy glow lure');
  assert.strictEqual(w.shopAction(3), false, 'glow lure is bought once');
  assert.strictEqual(w.shopAction(4), true, 'buy Willow Rod');
  assert.strictEqual(w.rodTier, 1);
  assert.ok(w.rod().reelSpeed > MC.config.RODS[0].reelSpeed);
  w.closeShop();
  // Glow lure is reusable: casting with it consumes nothing.
  w.baitIndex = 2;
  castAndHook(w, 60, 0.5);
  assert.strictEqual(w.baitCounts.glow, 1);
});

check('night fish do not bite in daylight on worms', () => {
  const w = freshWorld(99);
  w.baitCounts.worm = 99;
  w.hour = 11;
  for (let i = 0; i < 25; i += 1) {
    w.phase = 'idle';
    w.hour = 11;
    w.setAimDepth(0.8);
    step(w, { ...IDLE, pressed: true, hold: true });
    steps(w, 0.9, { ...IDLE, hold: true });
    step(w, { ...IDLE, released: true });
    let guard = 0;
    while (w.phase !== 'waiting' && guard < 300) { step(w); guard += 1; }
    assert.ok(w.hookFish && !w.hookFish.species.nightOnly,
      'moon eel must stay asleep at 11:00');
  }
});

check('dusk settles the day: log total, rating, then shop into day 2', () => {
  const w = freshWorld(7);
  assert.ok(catchOne(w, 60, 0.5));
  assert.ok(catchOne(w, 80, 0.7));
  const value = w.basketValue();
  const moneyBefore = w.money;
  w.hour = 19.99;
  steps(w, 1.5);
  assert.strictEqual(w.screen, 'end');
  assert.strictEqual(w.settlement.earned, value);
  assert.strictEqual(w.settlement.count, 2);
  assert.strictEqual(w.money, moneyBefore + value);
  assert.ok(['S', 'A', 'B', 'C', 'D'].includes(w.settlement.rating));
  assert.ok(w.settlement.best && w.settlement.best.value >= 1);
  // Shop after settlement, then closing starts the next day reset.
  w.openShop('end');
  w.closeShop();
  assert.strictEqual(w.day, 2);
  assert.strictEqual(w.screen, 'play');
  assert.strictEqual(w.hour, MC.config.DAY_START);
  assert.strictEqual(w.basket.length, 0);
  assert.strictEqual(w.log.length, 0);
  assert.strictEqual(w.dayCatchCount, 0);
  assert.strictEqual(w.money, moneyBefore + value, 'wallet persists across days');
});

check('restart resets money, day, gear and counts', () => {
  const w = freshWorld(7);
  assert.ok(catchOne(w, 60, 0.5));
  w.money = 999;
  w.rodTier = 2;
  w.newGame();
  assert.strictEqual(w.day, 1);
  assert.strictEqual(w.money, MC.config.START_MONEY);
  assert.strictEqual(w.rodTier, 0);
  assert.strictEqual(w.totalCatchCount, 0);
  assert.strictEqual(w.basket.length, 0);
  assert.strictEqual(w.screen, 'play');
  assert.strictEqual(w.phase, 'idle');
});

check('a broke, baitless fisher is never soft-locked', () => {
  const w = freshWorld(5);
  w.baitCounts = { worm: 0, shrimp: 0, glow: 0 };
  w.money = 0;
  step(w, { ...IDLE, pressed: true, hold: true });
  assert.strictEqual(w.phase, 'charging', 'keeper worms let the cast proceed');
  assert.ok(w.baitCounts.worm >= 3);
});

console.log('\nAll ' + passed + ' logic tests passed.');
