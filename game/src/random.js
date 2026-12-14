// Deterministic seeded RNG (mulberry32) so ?seed= runs and screenshot
// scenes are reproducible. No DOM access: loadable from Node tests.
(function attachRandom(root) {
  root.MC = root.MC || {};

  function seedFromText(text) {
    let h = 2166136261 >>> 0;
    const s = String(text);
    for (let i = 0; i < s.length; i += 1) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function makeRng(seed) {
    let state = (seed >>> 0) || 1;
    function next() {
      state = (state + 0x6D2B79F5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    return {
      next,
      range(lo, hi) { return lo + next() * (hi - lo); },
      int(lo, hi) { return lo + Math.floor(next() * (hi - lo + 1)); },
      pick(list) { return list[Math.floor(next() * list.length)]; },
      // Weighted pick over items with a numeric weightOf(item).
      weighted(list, weightOf) {
        let total = 0;
        for (const item of list) total += Math.max(0, weightOf(item));
        let roll = next() * total;
        for (const item of list) {
          roll -= Math.max(0, weightOf(item));
          if (roll <= 0) return item;
        }
        return list[list.length - 1];
      },
    };
  }

  root.MC.seedFromText = seedFromText;
  root.MC.makeRng = makeRng;
}(typeof window !== 'undefined' ? window : globalThis));
