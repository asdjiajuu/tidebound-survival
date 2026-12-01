// Tidebound — tropical-island castaway survival. Shared tuning constants.
export const CONFIG = {
  // World geometry (world coords, island centre at 0,0)
  islandRadius: 560, // sand ends here; beyond is sea
  shallowRadius: 670, // wadeable; beyond is deep water
  worldRadius: 880, // hard bound (deep sea)
  // Time
  dayLength: 90, // seconds of daylight
  nightLength: 45, // seconds of night
  // Player
  playerSpeed: 150, // px/s on land
  swimSpeed: 62, // px/s in water
  playerRadius: 14,
  // Needs (per second)
  hungerDrain: 0.32, // ~5 min to empty from full
  thirstDrain: 0.45, // ~3.7 min to empty from full
  starveDps: 2.0, // HP loss while hunger is 0
  dehydrateDps: 2.5, // HP loss while thirst is 0
  nightColdDps: 0.9, // HP loss at night away from warmth
  stormChillDps: 0.5, // HP loss in a storm away from shelter
  restHealDps: 2.5, // HP regen resting by a fire with a full belly
  // Interaction
  gatherRange: 60,
  gatherCooldown: 0.35,
  attackRange: 64,
  attackCooldown: 0.4,
  attackArc: 1.9, // radians of swing cone
  fireRadius: 150, // campfire light / warmth radius
  torchRadius: 95, // lit torch light / warmth radius
  shelterRadius: 125, // shelter warmth radius
  // Fishing
  fishBiteMin: 1.2,
  fishBiteMax: 3.0,
  fishBiteWindow: 1.6,
  shoreFishRange: 70, // must be this close to the waterline to fish
  // Crabs
  crabSpeed: 58,
  crabHp: 2,
  crabBiteDmg: 6,
  crabBiteCooldown: 1.2,
  crabMaxBase: 2,
  // Sharks
  sharkSpeed: 95,
  sharkBiteDmg: 10,
  sharkBiteCooldown: 2.0,
  // Rain catcher
  catcherCapacity: 10, // units of water
  catcherRainRate: 0.4, // water per second in a storm
  // Food / drink values
  coconutHunger: 25,
  coconutThirst: 12,
  fishHunger: 25,
  meatHunger: 30,
  waterThirst: 30,
  // Score
  scorePerDay: 500,
  scorePerCrab: 50,
  scorePerFish: 30,
  scorePerGather: 5,
  scoreWinBonus: 2000,
};

// Crafting recipes. Keys 1-5 are camp items, 6-8 are the three raft stages.
export const RECIPES = {
  1: { name: 'Campfire', cost: { wood: 5, stone: 3 }, kind: 'campfire' },
  2: { name: 'Fishing Rod', cost: { wood: 3, stone: 1 }, kind: 'rod' },
  3: { name: 'Torch', cost: { wood: 2 }, kind: 'torch' },
  4: { name: 'Rain Catcher', cost: { wood: 4, stone: 2 }, kind: 'catcher' },
  5: { name: 'Shelter', cost: { wood: 8, stone: 4 }, kind: 'shelter' },
  6: { name: 'Raft Frame', cost: { wood: 8 }, kind: 'raft-frame' },
  7: { name: 'Raft Sail', cost: { wood: 4, fibre: 2 }, kind: 'raft-sail' },
  8: { name: 'Raft Provisions', cost: { fish: 3, coconut: 3 }, kind: 'raft-provisions' },
};

export const CRAFT_KEYS = [1, 2, 3, 4, 5, 6, 7, 8];
