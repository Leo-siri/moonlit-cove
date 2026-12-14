// Moonlit Cove — the whole game simulation: casting, bites, the tension
// fight on the line, the basket, the shop, and the day clock.
// Pure logic, no DOM: input arrives as plain data each step, so Node tests
// and the screenshot autopilot drive exactly the rules a player plays.
(function attachWorld(root) {
  root.MC = root.MC || {};
  const C = root.MC.config;
  const RARITY_TIER = { common: 0, uncommon: 1, rare: 2, epic: 3, legendary: 4 };

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  function createWorld(seed) {
    const rng = root.MC.makeRng(seed);

    const world = {
      seed,
      screen: 'title',        // title | play | shop | end
      shopFrom: 'play',       // where closing the shop returns to
      paused: false,
      clock: 0,               // animation clock, always ticking
      day: 1,
      hour: C.DAY_START,      // time of day, 6 .. 20
      money: C.START_MONEY,
      totalEarned: 0,
      score: 0,
      basket: [],             // caught, not yet sold
      log: [],                // today's catches (sold or not)
      dayCatchCount: 0,
      dayEarned: 0,          // basket sales today (shop + dusk settlement)
      totalCatchCount: 0,
      baitCounts: { worm: 10, shrimp: 0, glow: 0 },
      baitIndex: 0,
      rodTier: 0,
      shopIndex: 0,
      settlement: null,
      lastCatch: null,

      phase: 'idle',          // idle|charging|casting|waiting|bite|reeling|caught|lost
      phaseTimer: 0,
      power: 0,
      powerDir: 1,
      aimDepth: 0.45,         // 0 surface .. 1 cove floor
      lean: 0,                // rod lean -1..1 (toward the fish's pull = good)
      bobber: { x: 0, y: 0, landX: 0, depthY: 0, castT: 0, fromX: 0, fromY: 0 },
      hookFish: null,         // the fish on (or circling) the hook
      waitTimer: 0,
      biteTimer: 0,
      reel: { progress: 0, tension: 0, slackTimer: 0, surging: false, surgeIn: 3, surgeLeft: 0, pullDir: 1, pullTimer: 2 },
      fish: [],
      particles: [],
      ripples: [],
      toast: '',
      toastTimer: 0,
      events: [],             // sound cues drained by main.js
    };

    // ---------- helpers ----------
    world.say = function say(text, seconds) {
      world.toast = text;
      world.toastTimer = seconds || 3;
    };
    world.emit = function emit(name) { world.events.push(name); };
    world.selectedBait = function selectedBait() { return C.BAITS[world.baitIndex]; };
    world.rod = function rod() { return C.RODS[world.rodTier]; };
    world.basketValue = function basketValue() {
      return world.basket.reduce((sum, f) => sum + f.value, 0);
    };
    world.isNight = function isNight() { return world.hour >= 17.5; };
    world.setAimDepth = function setAimDepth(v) { world.aimDepth = clamp(v, 0.02, 0.98); };

    function depthYFor(depth) { return C.WATER_Y + 46 + depth * 322; }

    function spawnPopulation() {
      world.fish = [];
      for (let i = 0; i < C.FISH_POPULATION; i += 1) {
        const species = rng.weighted(C.SPECIES, (s) => s.spawnWeight);
        world.fish.push({
          species,
          x: rng.range(340, 1220),
          y: depthYFor(clamp(species.depth + rng.range(-0.14, 0.14), 0.05, 0.97)),
          dir: rng.next() < 0.5 ? -1 : 1,
          speed: rng.range(14, 34),
          size: species.size * rng.range(0.7, 1.05),
          phase: rng.range(0, Math.PI * 2),
        });
      }
    }

    function splash(x, y, count, spread) {
      for (let i = 0; i < count; i += 1) {
        world.particles.push({
          x, y,
          vx: rng.range(-spread, spread),
          vy: rng.range(-190, -40),
          life: rng.range(0.35, 0.8),
          r: rng.range(1.6, 3.6),
        });
      }
      world.ripples.push({ x, y: C.WATER_Y, r: 6, life: 1 });
    }

    // ---------- run / day lifecycle ----------
    world.newGame = function newGame() {
      world.day = 1;
      world.money = C.START_MONEY;
      world.totalEarned = 0;
      world.score = 0;
      world.totalCatchCount = 0;
      world.baitCounts = { worm: 10, shrimp: 0, glow: 0 };
      world.baitIndex = 0;
      world.rodTier = 0;
      world.settlement = null;
      world.startDay();
      world.say('Day 1 — hold Space to charge a cast, release to throw.', 5);
    };

    world.startDay = function startDay() {
      world.hour = C.DAY_START;
      world.basket = [];
      world.log = [];
      world.dayCatchCount = 0;
      world.dayEarned = 0;
      world.phase = 'idle';
      world.hookFish = null;
      world.lastCatch = null;
      world.paused = false;
      world.screen = 'play';
      spawnPopulation();
    };

    world.nextDay = function nextDay() {
      world.day += 1;
      world.startDay();
      world.say('Day ' + world.day + ' — the cove is yours until dusk.', 4);
    };

    function ratingFor(earned) {
      if (earned >= 380) return 'S';
      if (earned >= 240) return 'A';
      if (earned >= 140) return 'B';
      if (earned >= 70) return 'C';
      return 'D';
    }

    // Dusk: everything in the basket is sold at the pier, the log is totalled.
    world.settleDay = function settleDay() {
      const basketSale = world.basketValue();
      for (const f of world.basket) f.sold = true;
      world.basket = [];
      world.money += basketSale;
      world.totalEarned += basketSale;
      world.dayEarned += basketSale;
      const earned = world.dayEarned; // the whole day's worth, incl. shop sales
      world.score = world.totalEarned;
      const best = world.log.reduce((top, f) => (!top || f.value > top.value ? f : top), null);
      world.settlement = {
        day: world.day,
        earned,
        count: world.dayCatchCount,
        best,
        rating: ratingFor(earned),
        money: world.money,
      };
      world.phase = 'idle';
      world.hookFish = null;
      world.screen = 'end';
      world.emit('coin');
    };

    // ---------- shop ----------
    world.openShop = function openShop(from) {
      world.shopFrom = from || 'play';
      world.shopIndex = 0;
      world.screen = 'shop';
      world.emit('click');
    };

    world.closeShop = function closeShop() {
      world.emit('click');
      if (world.shopFrom === 'end') world.nextDay();
      else world.screen = 'play';
    };

    // Rows: 0 sell basket, 1..3 baits, 4 rod upgrade, 5 close / next day.
    world.shopAction = function shopAction(index) {
      if (index === 5) { world.closeShop(); return true; }
      if (index === 0) {
        if (world.basket.length === 0) { world.say('Basket is empty — catch something first.', 2.5); return false; }
        const earned = world.basketValue();
        for (const f of world.basket) f.sold = true;
        world.basket = [];
        world.money += earned;
        world.totalEarned += earned;
        world.dayEarned += earned;
        world.score = world.totalEarned;
        world.say('Sold the basket for $' + earned + '.', 3);
        world.emit('coin');
        return true;
      }
      if (index >= 1 && index <= 3) {
        const bait = C.BAITS[index - 1];
        if (bait.reusable && world.baitCounts[bait.id] > 0) {
          world.say('You already own the ' + bait.name + '.', 2.5);
          return false;
        }
        if (world.money < bait.price) {
          world.say('Not enough money for ' + bait.name + ' ($' + bait.price + ').', 2.5);
          world.emit('deny');
          return false;
        }
        world.money -= bait.price;
        world.baitCounts[bait.id] += bait.pack;
        world.baitIndex = index - 1;
        world.say(bait.reusable
          ? bait.name + ' bought — it never runs out.'
          : 'Bought ' + bait.pack + '× ' + bait.name + '.', 3);
        world.emit('buy');
        return true;
      }
      if (index === 4) {
        const next = C.RODS[world.rodTier + 1];
        if (!next) { world.say('The Moonwood Rod is as good as it gets.', 2.5); return false; }
        if (world.money < next.price) {
          world.say(next.name + ' costs $' + next.price + ' — keep fishing.', 2.5);
          world.emit('deny');
          return false;
        }
        world.money -= next.price;
        world.rodTier += 1;
        world.say(next.name + ' equipped. Faster reel, kinder tension.', 3.5);
        world.emit('buy');
        return true;
      }
      return false;
    };

    world.cycleBait = function cycleBait(dir) {
      for (let step = 1; step <= C.BAITS.length; step += 1) {
        const idx = (world.baitIndex + dir * step + C.BAITS.length * 2) % C.BAITS.length;
        if (world.baitCounts[C.BAITS[idx].id] > 0) {
          world.baitIndex = idx;
          world.say('Bait: ' + C.BAITS[idx].name + ' (' +
            (C.BAITS[idx].reusable ? 'reusable' : world.baitCounts[C.BAITS[idx].id] + ' left') + ')', 2);
          world.emit('click');
          return;
        }
      }
      world.say('No bait left — press B for the pier shop.', 3);
    };

    // ---------- fishing ----------
    function ensureBait() {
      if (world.baitCounts[world.selectedBait().id] > 0) return true;
      const owned = C.BAITS.findIndex((b) => world.baitCounts[b.id] > 0);
      if (owned >= 0) { world.baitIndex = owned; return true; }
      if (world.money >= C.BAITS[0].price || world.basket.length > 0) {
        world.say('Out of bait — press B to visit the pier shop.', 3.5);
        return false;
      }
      // Never soft-lock a broke fisher: the pier keeper slips you worms.
      world.baitCounts.worm += 3;
      world.baitIndex = 0;
      world.say('The pier keeper slips you 3 worms. "Pay me back in fish."', 4);
      return true;
    }

    function beginCharge() {
      if (!ensureBait()) return;
      world.phase = 'charging';
      world.power = 0;
      world.powerDir = 1;
    }

    function castLine() {
      const bait = world.selectedBait();
      if (!bait.reusable) world.baitCounts[bait.id] -= 1;
      const b = world.bobber;
      b.landX = 390 + (world.power / 100) * 750;
      b.depthY = depthYFor(world.aimDepth);
      b.fromX = C.ROD_TIP.x;
      b.fromY = C.ROD_TIP.y;
      b.x = b.fromX;
      b.y = b.fromY;
      b.castT = 0;
      world.phase = 'casting';
      world.emit('cast');
    }

    // Which fish finds the hook: depth match, bait quality, cast distance
    // and the hour all tilt the odds toward rarer species.
    function rollHookFish() {
      const bait = world.selectedBait();
      const far = (world.bobber.landX - 390) / 750; // 0 near .. 1 far
      const species = rng.weighted(C.SPECIES, (s) => {
        if (s.nightOnly && !world.isNight() && bait.id !== 'glow') return 0;
        const depthGap = world.aimDepth - s.depth;
        let w = s.spawnWeight * Math.exp(-(depthGap * depthGap) / 0.07);
        w *= 1 + bait.rareBoost * RARITY_TIER[s.rarity] * 0.55;
        w *= 1 + far * RARITY_TIER[s.rarity] * 0.5;
        if (s.nightOnly && world.isNight()) w *= 2.2;
        return w;
      });
      const roll = Math.pow(rng.next(), 1.5); // big fish are rarer
      const weight = species.weight[0] + (species.weight[1] - species.weight[0]) * roll;
      const trophy = roll > 0.86;
      const value = Math.max(1, Math.round(weight * species.pricePerKg * (trophy ? 1.5 : 1)));
      return {
        species, weight, value, trophy,
        x: world.bobber.landX + rng.range(160, 260),
        y: world.bobber.depthY,
        dir: -1,
        size: species.size * (0.75 + roll * 0.55),
        phase: rng.range(0, Math.PI * 2),
      };
    }

    function scheduleBite() {
      const bait = world.selectedBait();
      world.hookFish = rollHookFish();
      world.waitTimer = rng.range(2.4, 6.2) * bait.biteSpeed;
      world.phase = 'waiting';
    }

    function loseFish(reason) {
      world.phase = 'lost';
      world.phaseTimer = 1.6;
      world.say(reason, 3.2);
      world.emit(reason.indexOf('snapped') >= 0 ? 'snap' : 'lost');
      if (world.hookFish) splash(world.hookFish.x, C.WATER_Y, 10, 70);
    }

    function catchFish() {
      const f = world.hookFish;
      const entry = {
        name: f.species.name,
        rarity: f.species.rarity,
        weight: f.weight,
        value: f.value,
        trophy: f.trophy,
        sold: false,
      };
      world.basket.push(entry);
      world.log.push(entry);
      world.dayCatchCount += 1;
      world.totalCatchCount += 1;
      world.lastCatch = entry;
      world.phase = 'caught';
      world.phaseTimer = 2.6;
      splash(C.PIER_X + 60, C.WATER_Y, 22, 110);
      world.emit('catch');
    }

    function stepReeling(dt, input) {
      const r = world.reel;
      const f = world.hookFish;
      const strength = f.species.strength;

      // Surge cycle: the fish periodically thrashes; holding through a
      // surge is how lines snap. The shake is telegraphed in render.
      if (r.surging) {
        r.surgeLeft -= dt;
        if (r.surgeLeft <= 0) { r.surging = false; r.surgeIn = rng.range(2.2, 3.8); }
      } else {
        r.surgeIn -= dt;
        if (r.surgeIn <= 0) { r.surging = true; r.surgeLeft = rng.range(0.7, 1.05); world.emit('surge'); }
      }
      r.pullTimer -= dt;
      if (r.pullTimer <= 0) {
        r.pullDir = rng.next() < 0.5 ? -1 : 1;
        r.pullTimer = rng.range(1.5, 2.7);
      }
      const leaningWith = Math.sign(input.lean || 0) === r.pullDir && input.lean !== 0;
      const leaningAgainst = input.lean !== 0 && !leaningWith;

      if (input.hold) {
        r.progress += dt * (10.4 * world.rod().reelSpeed) / Math.pow(strength, 0.55) * (leaningWith ? 1.15 : 1);
        let gain = 15.5 * strength * world.rod().tensionRate * (r.surging ? 2.15 : 1);
        if (leaningWith) gain -= 6.5;
        if (leaningAgainst) gain += 6;
        r.tension += dt * gain;
      } else {
        r.progress -= dt * 2.4; // the fish takes line back
        r.tension -= dt * 34;
      }
      r.progress = clamp(r.progress, 0, 100);
      r.tension = clamp(r.tension, 0, 105);

      if (r.tension < 6) r.slackTimer += dt;
      else r.slackTimer = Math.max(0, r.slackTimer - dt * 2);

      const t = r.progress / 100;
      f.x = lerp(world.bobber.landX, C.PIER_X + 66, t) + Math.sin(world.clock * 9) * (r.surging ? 9 : 3);
      f.y = lerp(world.bobber.depthY, C.WATER_Y + 30, t);
      f.dir = -1;
      world.bobber.x = f.x;
      world.bobber.y = Math.min(C.WATER_Y, f.y - 14);

      if (r.tension >= 100) { loseFish('The line snapped! Ease off when it surges.'); return; }
      if (r.slackTimer > 2.6) { loseFish('Too much slack — the ' + f.species.name + ' shook the hook.'); return; }
      if (r.progress >= 100) catchFish();
    }

    // ---------- main step ----------
    // input: { hold, pressed, released, lean (-1..1), depthDelta (-1..1) }
    world.step = function step(dt, input) {
      const inp = input || {};
      world.clock += dt;
      if (world.toastTimer > 0) world.toastTimer -= dt;
      world.lean = clamp(inp.lean || 0, -1, 1);
      if (inp.depthDelta) world.setAimDepth(world.aimDepth + inp.depthDelta * dt * 0.55);

      // Ambient life and effects run behind every screen.
      for (const f of world.fish) {
        f.phase += dt * 6;
        f.x += f.dir * f.speed * dt;
        f.y += Math.sin(world.clock * 0.9 + f.phase) * 4 * dt;
        if (f.x < 330) { f.x = 330; f.dir = 1; }
        if (f.x > 1240) { f.x = 1240; f.dir = -1; }
      }
      world.particles = world.particles.filter((p) => {
        p.life -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 520 * dt;
        return p.life > 0 && p.y < C.WATER_Y + 26;
      });
      world.ripples = world.ripples.filter((r) => {
        r.life -= dt * 0.55;
        r.r += dt * 46;
        return r.life > 0;
      });

      if (world.screen !== 'play' || world.paused) return;

      // The day clock; a fight in progress is allowed to finish at dusk.
      world.hour += dt * (C.DAY_END - C.DAY_START) / C.DAY_SECONDS;
      const pastDusk = world.hour >= C.DAY_END;
      if (pastDusk && (world.phase === 'idle' || world.phase === 'charging' ||
          world.phase === 'waiting' || world.phase === 'bite')) {
        world.hour = C.DAY_END;
        world.settleDay();
        return;
      }

      switch (world.phase) {
        case 'idle':
          if (inp.pressed) beginCharge();
          break;

        case 'charging':
          world.power += world.powerDir * dt * 92;
          if (world.power >= 100) { world.power = 100; world.powerDir = -1; }
          if (world.power <= 0) { world.power = 0; world.powerDir = 1; }
          if (inp.released) castLine();
          break;

        case 'casting': {
          const b = world.bobber;
          b.castT += dt / 0.78;
          const t = Math.min(1, b.castT);
          b.x = lerp(b.fromX, b.landX, t);
          b.y = lerp(b.fromY, C.WATER_Y, t) - Math.sin(t * Math.PI) * 130;
          if (t >= 1) {
            b.y = C.WATER_Y;
            splash(b.landX, C.WATER_Y, 12, 60);
            world.emit('splash');
            scheduleBite();
          }
          break;
        }

        case 'waiting': {
          world.waitTimer -= dt;
          const f = world.hookFish;
          if (f) { // the fish circles in toward the hook
            f.phase += dt * 7;
            f.x += (world.bobber.landX - f.x) * Math.min(1, dt * 0.9);
            f.y += (world.bobber.depthY - f.y) * Math.min(1, dt * 0.9);
            f.dir = f.x > world.bobber.landX ? -1 : 1;
          }
          if (inp.pressed) {
            world.phase = 'idle';
            world.hookFish = null;
            world.say('Reeled in empty. Wait for the bobber to dive and the "!"', 3);
            world.emit('lost');
          } else if (world.waitTimer <= 0) {
            world.phase = 'bite';
            world.biteTimer = RARITY_TIER[f.species.rarity] >= 3 ? 0.85 : 1.05;
            splash(world.bobber.landX, C.WATER_Y, 8, 45);
            world.emit('bite');
          }
          break;
        }

        case 'bite':
          world.biteTimer -= dt;
          if (world.hookFish) {
            world.hookFish.x = world.bobber.landX;
            world.hookFish.y = world.bobber.depthY;
          }
          if (inp.pressed) {
            world.phase = 'reeling';
            world.reel = {
              progress: 7, tension: 36, slackTimer: 0,
              surging: false, surgeIn: rng.range(1.6, 2.6), surgeLeft: 0,
              pullDir: rng.next() < 0.5 ? -1 : 1, pullTimer: rng.range(1.4, 2.4),
            };
            splash(world.bobber.landX, C.WATER_Y, 14, 80);
            world.emit('hook');
            world.say('Hooked a ' + world.hookFish.species.name + '! Hold to reel, ease off on surges.', 3.4);
          } else if (world.biteTimer <= 0) {
            loseFish('It spat the hook — strike the moment you see "!"');
          }
          break;

        case 'reeling':
          stepReeling(dt, inp);
          break;

        case 'caught':
        case 'lost':
          world.phaseTimer -= dt;
          if (inp.pressed) world.phaseTimer = Math.min(world.phaseTimer, 0.01);
          if (world.phaseTimer <= 0) {
            world.phase = 'idle';
            world.hookFish = null;
            if (pastDusk) { world.hour = C.DAY_END; world.settleDay(); }
          }
          break;

        default:
          break;
      }
    };

    spawnPopulation();
    return world;
  }

  root.MC.world = { createWorld };
}(typeof window !== 'undefined' ? window : globalThis));
