// Moonlit Cove — boot and game loop: wire world + render + input + audio,
// route clicks (title / shop rows / settlement buttons), and run the clock.
(function boot() {
  const params = new URLSearchParams(window.location.search);
  const seedText = params.get('seed');
  const seed = seedText ? MC.seedFromText(seedText) : (Math.random() * 0xffffffff) >>> 0;
  const world = MC.world.createWorld(seed);
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const status = document.getElementById('status');
  const C = MC.config;

  // Screenshot scenes (?shot=start|play|deep|end) stage a deterministic frame.
  const shot = params.get('shot');
  if (shot) MC.shots.stage(shot, world);

  function announce() {
    status.textContent = 'Day ' + world.day + ', ' + MC.render.formatClock(world.hour) +
      ', money $' + world.money + ', basket ' + world.basket.length + ' fish worth $' +
      world.basketValue() + ', caught today ' + world.dayCatchCount + '.';
  }

  function inRect(x, y, r) {
    return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  }

  function confirm() {
    MC.audio.unlock();
    if (world.screen === 'title') {
      world.newGame();
    } else if (world.screen === 'shop') {
      world.shopAction(world.shopIndex);
    } else if (world.screen === 'end') {
      world.openShop('end');
    }
    announce();
  }

  const input = MC.input.attach(canvas, {
    onAnyKey() { MC.audio.unlock(); },
    onConfirm: confirm,
    onShop() {
      if (world.screen === 'play' && world.phase === 'idle') world.openShop('play');
      else if (world.screen === 'shop') world.closeShop();
      else if (world.screen === 'play') world.say('Finish this cast before visiting the shop.', 2.5);
    },
    onEscape() {
      if (world.screen === 'shop') world.closeShop();
    },
    onPause() {
      if (world.screen === 'play') world.paused = !world.paused;
    },
    onMute() {
      const muted = MC.audio.toggleMute();
      world.say(muted ? 'Sound off.' : 'Sound on.', 1.6);
    },
    onRestart() {
      if (world.screen === 'end' || world.screen === 'play') {
        world.newGame();
        announce();
      }
    },
    onBait(index) {
      if (world.screen !== 'play') return;
      if (world.baitCounts[C.BAITS[index].id] > 0) {
        world.baitIndex = index;
        world.say('Bait: ' + C.BAITS[index].name, 2);
      } else {
        world.say('No ' + C.BAITS[index].name + ' — buy some at the pier shop (B).', 2.5);
      }
    },
    onBaitCycle(dir) {
      if (world.screen === 'play') world.cycleBait(dir);
    },
    onMenuMove(dir) {
      if (world.screen === 'shop') {
        world.shopIndex = (world.shopIndex + dir + 6) % 6;
        MC.audio.play('click');
      }
    },
    onMouseMove() {},
    onClick(x, y) {
      MC.audio.unlock();
      if (world.screen === 'title') {
        if (inRect(x, y, C.UI.titleStart)) { confirm(); return true; }
        confirm();
        return true;
      }
      if (world.screen === 'shop') {
        for (let i = 0; i < 6; i += 1) {
          const row = { x: C.UI.shopX, y: C.UI.shopRowsY + i * C.UI.shopRowH, w: C.UI.shopW, h: C.UI.shopRowH - 8 };
          if (inRect(x, y, row)) {
            world.shopIndex = i;
            world.shopAction(i);
            announce();
            return true;
          }
        }
        return true; // clicks on the shop panel never cast
      }
      if (world.screen === 'end') {
        if (inRect(x, y, C.UI.endShop)) { world.openShop('end'); return true; }
        if (inRect(x, y, C.UI.endRestart)) { world.newGame(); announce(); return true; }
        return true;
      }
      return false; // play screen: the press is a cast / strike / reel
    },
  });

  let last = performance.now();
  let announcedAt = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    // Mouse depth steers the hook while idle/charging; keys nudge it too.
    if (world.screen === 'play' && (world.phase === 'idle' || world.phase === 'charging') &&
        input.mouseDepth !== null && input.depthKeys === 0) {
      world.setAimDepth(input.mouseDepth);
    }
    const lean = input.leanKeys !== 0 ? input.leanKeys
      : (world.phase === 'reeling' ? Math.sign(input.mouseLean) * Math.min(1, Math.abs(input.mouseLean) * 1.6) : 0);

    // On the title screen, Space / click starts the day instead of casting.
    if (world.screen === 'title' && input.pressed) {
      input.pressed = false;
      input.hold = false;
      confirm();
    }

    // Screenshot scenes are frozen at the staged frame.
    if (!shot) world.step(dt, {
      hold: input.hold,
      pressed: input.pressed,
      released: input.released,
      lean,
      depthDelta: input.depthKeys,
    });
    input.pressed = false;
    input.released = false;

    for (const event of world.events) MC.audio.play(event);
    world.events.length = 0;

    MC.render.draw(ctx, world);
    if (now - announcedAt > 4000) {
      announcedAt = now;
      announce();
    }
    requestAnimationFrame(frame);
  }
  announce();
  requestAnimationFrame(frame);
}());
