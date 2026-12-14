// Moonlit Cove — static tuning: scene geometry, species, bait, rods, shop.
// Pure data, no DOM access, so the headless logic tests can load it in Node.
(function attachConfig(root) {
  root.MC = root.MC || {};

  root.MC.config = {
    WIDTH: 1280,
    HEIGHT: 800,
    WATER_Y: 372,          // surface line; everything below is the cove cross-section
    PIER_X: 268,           // end of the wooden pier the fisher stands on
    ROD_TIP: { x: 356, y: 234 },
    DAY_START: 6,          // 06:00
    DAY_END: 20,           // 20:00, then the day is settled
    DAY_SECONDS: 270,      // one fishing day lasts 4.5 real minutes
    START_MONEY: 35,
    FISH_POPULATION: 15,

    // Rarity tiers drive colour, shop value and the end-of-day rating.
    RARITY: {
      common:    { label: 'Common',    color: '#b8c7c9' },
      uncommon:  { label: 'Uncommon',  color: '#7fd08c' },
      rare:      { label: 'Rare',      color: '#62b6e8' },
      epic:      { label: 'Epic',      color: '#c792ea' },
      legendary: { label: 'Legendary', color: '#ffcf5c' },
    },

    // depth: preferred depth band 0 (surface) .. 1 (cove floor).
    // strength: how hard it fights on the line (tension gain while reeling).
    // nightOnly species only bite after 17:30 (or with a glow lure).
    SPECIES: [
      { id: 'minnow',   name: 'Silver Minnow',  rarity: 'common',    weight: [0.08, 0.35], pricePerKg: 14,  depth: 0.18, strength: 0.55, size: 26, body: '#c9d6d8', fin: '#8fa8ad', pattern: 'plain',   spawnWeight: 26 },
      { id: 'perch',    name: 'Amber Perch',    rarity: 'common',    weight: [0.3, 1.1],   pricePerKg: 16,  depth: 0.38, strength: 0.8,  size: 38, body: '#e0a458', fin: '#b97a33', pattern: 'stripes', spawnWeight: 22 },
      { id: 'trout',    name: 'Brook Trout',    rarity: 'uncommon',  weight: [0.6, 2.2],   pricePerKg: 26,  depth: 0.45, strength: 1.05, size: 48, body: '#7fae8e', fin: '#4f7d63', pattern: 'spots',   spawnWeight: 16 },
      { id: 'bass',     name: 'Cove Bass',      rarity: 'uncommon',  weight: [0.9, 3.4],   pricePerKg: 30,  depth: 0.55, strength: 1.25, size: 56, body: '#5d8a6a', fin: '#3c5f47', pattern: 'stripe',  spawnWeight: 13 },
      { id: 'catfish',  name: 'Mud Catfish',    rarity: 'rare',      weight: [2.0, 6.5],   pricePerKg: 34,  depth: 0.88, strength: 1.5,  size: 68, body: '#6b6f8e', fin: '#474b66', pattern: 'whiskers',spawnWeight: 8 },
      { id: 'koi',      name: 'Golden Koi',     rarity: 'rare',      weight: [1.2, 3.0],   pricePerKg: 75, depth: 0.3,  strength: 1.35, size: 54, body: '#f2b544', fin: '#d98a2b', pattern: 'patches', spawnWeight: 5 },
      { id: 'eel',      name: 'Moon Eel',       rarity: 'epic',      weight: [1.5, 4.2],   pricePerKg: 95, depth: 0.78, strength: 1.7,  size: 78, body: '#9fb7e8', fin: '#6d8ac4', pattern: 'glow',    spawnWeight: 4, nightOnly: true },
      { id: 'sturgeon', name: 'Ancient Sturgeon', rarity: 'legendary', weight: [4, 9],     pricePerKg: 95, depth: 0.95, strength: 2.1,  size: 96, body: '#8d8577', fin: '#5f594d', pattern: 'plates',  spawnWeight: 2 },
    ],

    BAITS: [
      { id: 'worm',   name: 'Garden Worm',  short: 'Worm',   price: 5,  pack: 5, biteSpeed: 1.0,  rareBoost: 0,    blurb: 'Reliable. Everything nibbles.' },
      { id: 'shrimp', name: 'Brine Shrimp', short: 'Shrimp', price: 18, pack: 3, biteSpeed: 0.72, rareBoost: 0.55, blurb: 'Faster bites, better fish.' },
      { id: 'glow',   name: 'Glow Lure',    short: 'Glow',   price: 45, pack: 1, biteSpeed: 0.85, rareBoost: 0.9,  blurb: 'Reusable. Wakes night fish early.', reusable: true },
    ],

    // Rod tiers: reelSpeed multiplies catch progress, tensionRate scales how
    // fast tension builds, so better rods forgive a heavy hand.
    RODS: [
      { name: 'Bamboo Rod',    price: 0,   reelSpeed: 1.0,  tensionRate: 1.0 },
      { name: 'Willow Rod',    price: 60,  reelSpeed: 1.18, tensionRate: 0.86 },
      { name: 'Carbon Rod',    price: 150, reelSpeed: 1.38, tensionRate: 0.72 },
      { name: 'Moonwood Rod',  price: 320, reelSpeed: 1.62, tensionRate: 0.58 },
    ],

    // Clickable rectangles shared by render.js (drawing) and main.js (hits).
    UI: {
      titleStart: { x: 470, y: 618, w: 340, h: 58 },
      shopRowsY: 252, shopRowH: 62, shopX: 300, shopW: 680,
      shopClose: { x: 470, y: 664, w: 340, h: 52 },
      endShop: { x: 350, y: 668, w: 270, h: 54 },
      endRestart: { x: 660, y: 668, w: 270, h: 54 },
    },
  };
}(typeof window !== 'undefined' ? window : globalThis));
