// Moonlit Cove — screenshot scenes behind ?shot=start|play|deep|end.
// Each scene plays the real game with an autopilot: it charges real casts,
// waits for real bites, strikes, and fights the tension rules (holding,
// easing off on surges, leaning with the pull) until fish are genuinely
// caught, sold and logged. Only the time of day is set, to stage the light.
window.MC = window.MC || {};

MC.shots = (function makeShots() {
  const STEP = 1 / 60;
  const IDLE = { hold: false, pressed: false, released: false, lean: 0, depthDelta: 0 };

  function step(world, input) {
    world.step(STEP, input || IDLE);
    world.events.length = 0;
  }
  function steps(world, seconds, input) {
    const n = Math.round(seconds / STEP);
    for (let i = 0; i < n; i += 1) step(world, input);
  }

  // Charge to roughly `power`, release, and wait for the bite.
  // Returns true once hooked and reeling.
  function castAndHook(world, power, depth) {
    world.setAimDepth(depth);
    step(world, { ...IDLE, pressed: true, hold: true });
    let guard = 0;
    while (world.phase === 'charging' && world.power < power && guard < 240) {
      step(world, { ...IDLE, hold: true });
      guard += 1;
    }
    step(world, { ...IDLE, released: true });
    guard = 0;
    while (guard < 60 * 20) {
      guard += 1;
      if (world.phase === 'bite') {
        step(world, { ...IDLE, pressed: true, hold: true });
        return world.phase === 'reeling';
      }
      if (world.phase === 'idle' || world.screen !== 'play') return false;
      step(world, IDLE);
    }
    return false;
  }

  // Fight the fish the way the hints teach: hold in the green, ease off
  // through surges, lean toward the pull. Stops at `stopProgress` if given
  // (to freeze a mid-fight frame), else plays to caught / lost.
  function fight(world, stopProgress) {
    let guard = 0;
    while (world.phase === 'reeling' && guard < 60 * 40) {
      guard += 1;
      if (stopProgress && world.reel.progress >= stopProgress) return true;
      const r = world.reel;
      const hold = r.tension < (r.surging ? 36 : 66);
      step(world, { ...IDLE, hold, lean: r.pullDir });
    }
    return world.phase === 'caught';
  }

  function catchOne(world, power, depth) {
    for (let attempt = 0; attempt < 4; attempt += 1) {
      if (world.screen !== 'play') return false;
      if (world.phase !== 'idle') steps(world, 3);
      if (!castAndHook(world, power, depth)) continue;
      if (fight(world)) {
        steps(world, 3); // let the catch card clear back to idle
        return true;
      }
      steps(world, 2);
    }
    return false;
  }

  function stage(name, world) {
    world.events.length = 0;

    if (name === 'start') {
      // Cover: title over a dusk cove, line already in the water with a
      // fish circling the hook.
      world.newGame();
      world.hour = 18.35;
      world.setAimDepth(0.55);
      step(world, { ...IDLE, pressed: true, hold: true });
      let guard = 0;
      while (world.phase === 'charging' && world.power < 94 && guard < 240) {
        step(world, { ...IDLE, hold: true });
        guard += 1;
      }
      step(world, { ...IDLE, released: true });
      guard = 0;
      while (world.phase !== 'waiting' && guard < 240) { step(world, IDLE); guard += 1; }
      steps(world, 2.2); // fish closes on the hook
      world.screen = 'title';
      world.toast = '';
      world.toastTimer = 0;
      return;
    }

    if (name === 'play') {
      // Mid-morning, two fish in the basket, third on the line mid-fight.
      world.newGame();
      world.hour = 9.6;
      catchOne(world, 52, 0.4);
      catchOne(world, 72, 0.62);
      world.hour = 10.4;
      if (castAndHook(world, 64, 0.55)) fight(world, 52);
      world.say('Hold to reel — ease off when it surges!', 99);
      return;
    }

    if (name === 'deep') {
      // Golden hour into dusk: sell the morning basket, buy the glow lure,
      // then fight a deep-water fish as the lighthouse lamp comes on.
      world.newGame();
      world.hour = 15.2;
      catchOne(world, 60, 0.5);
      world.hour = 16.1;
      catchOne(world, 80, 0.75);
      world.hour = 16.9;
      catchOne(world, 45, 0.35);
      world.openShop('play');
      world.shopAction(0); // sell the basket
      if (world.money >= 45) world.shopAction(3); // glow lure
      else if (world.money >= 18) world.shopAction(2); // shrimp
      world.closeShop();
      world.hour = 17.7;
      catchOne(world, 58, 0.45);
      world.hour = 18.5;
      let hooked = false;
      for (let attempt = 0; attempt < 5 && !hooked; attempt += 1) {
        world.hour = 18.5;
        if (world.phase !== 'idle') steps(world, 3);
        hooked = castAndHook(world, 88, 0.82);
        if (hooked && world.hookFish &&
            MC.config.RARITY[world.hookFish.species.rarity] &&
            world.hookFish.species.rarity === 'common' && attempt < 3) {
          fight(world); // land it and try for something rarer
          steps(world, 3);
          hooked = false;
        }
      }
      if (hooked) fight(world, 44);
      world.say('Dusk — the deep water wakes up. Something big is on!', 99);
      return;
    }

    if (name === 'end') {
      // Settlement: catch a real basket across the day, then let dusk fall
      // so the log, total and rating are the game's own maths.
      world.newGame();
      const plan = [
        [10.2, 50, 0.38], [12.4, 74, 0.6], [14.6, 88, 0.85],
        [16.8, 62, 0.45], [18.6, 92, 0.8], [19.2, 70, 0.55],
      ];
      for (const [hour, power, depth] of plan) {
        world.hour = hour;
        catchOne(world, power, depth);
        if (world.basket.length >= 5) break;
      }
      world.hour = 19.99;
      if (world.phase !== 'idle') steps(world, 3);
      world.hour = 19.99;
      steps(world, 1.2);
      world.toast = '';
      world.toastTimer = 0;
      return;
    }

    stage('start', world);
  }

  return { stage };
}());
