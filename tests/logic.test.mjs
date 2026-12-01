// Tidebound — logic tests. Pure world module, no DOM.
// Run: node --test tests/logic.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../game/src/config.js';
import {
  createWorld, step, startGame, tryGather, tryAttack, tryEatDrink, tryCraft,
  canCraft, isNight, raftComplete, computeScore, nearWarmth, inFirelight,
  cycleLength, dist,
} from '../game/src/world.js';

function playWorld(seed = 42) {
  const w = createWorld(seed);
  startGame(w);
  return w;
}

function stepFor(w, seconds, input = {}) {
  const n = Math.ceil(seconds / 0.1);
  for (let i = 0; i < n; i++) step(w, input, 0.1);
}

function near(w, x, y) {
  w.player.x = x;
  w.player.y = y;
}

test('determinism: same seed builds the same island and steps identically', () => {
  const a = createWorld(7);
  const b = createWorld(7);
  assert.deepEqual(a.palms, b.palms);
  assert.deepEqual(a.rocks, b.rocks);
  assert.deepEqual(a.bushes, b.bushes);
  startGame(a);
  startGame(b);
  for (let i = 0; i < 60; i++) {
    step(a, { right: true }, 1 / 60);
    step(b, { right: true }, 1 / 60);
  }
  assert.equal(a.player.x, b.player.x);
  assert.equal(a.player.y, b.player.y);
  assert.equal(a.time, b.time);
});

test('movement: walking right moves the player at land speed', () => {
  const w = playWorld();
  const x0 = w.player.x;
  stepFor(w, 1, { right: true });
  assert.ok(Math.abs(w.player.x - (x0 + CONFIG.playerSpeed)) < 1, `x=${w.player.x}`);
  assert.equal(w.player.moving, true);
});

test('movement: swimming is slower than walking', () => {
  const w = playWorld();
  near(w, CONFIG.islandRadius + 40, 0); // in the sea
  const x0 = w.player.x;
  stepFor(w, 1, { right: true });
  const swam = w.player.x - x0;
  assert.ok(swam < CONFIG.playerSpeed * 0.6, `swam ${swam}`);
  assert.ok(swam > 40, `swam ${swam}`);
});

test('palm gathering: 3 chops fell a palm, +6 wood and +1 coconut', () => {
  const w = playWorld();
  const palm = w.palms[0];
  near(w, palm.x - 20, palm.y);
  for (let i = 0; i < 3; i++) {
    w.player.gatherT = 0;
    assert.equal(tryGather(w), true);
  }
  assert.equal(w.inv.wood, 6);
  assert.equal(w.inv.coconut, 1);
  assert.equal(palm.hits, 0);
  assert.ok(palm.regrowT > 0);
});

test('rock gathering gives stone, bush gathering gives fibre', () => {
  const w = playWorld();
  const rock = w.rocks[0];
  near(w, rock.x - 20, rock.y);
  for (let i = 0; i < 3; i++) { w.player.gatherT = 0; tryGather(w); }
  assert.equal(w.inv.stone, 6);
  const bush = w.bushes[0];
  near(w, bush.x - 20, bush.y);
  for (let i = 0; i < 2; i++) { w.player.gatherT = 0; tryGather(w); }
  assert.equal(w.inv.fibre, 2);
});

test('ground coconut pickup', () => {
  const w = playWorld();
  const item = w.groundItems.find((i) => i.kind === 'coconut');
  near(w, item.x, item.y);
  assert.equal(tryGather(w), true);
  assert.equal(w.inv.coconut, 1);
  assert.ok(!w.groundItems.includes(item));
});

test('gathering with nothing in range does nothing', () => {
  const w = playWorld();
  near(w, 0, 0);
  // Clear everything near the centre just in case.
  w.palms = w.palms.filter((p) => dist(p.x, p.y, 0, 0) > 200);
  w.rocks = w.rocks.filter((p) => dist(p.x, p.y, 0, 0) > 200);
  w.bushes = w.bushes.filter((p) => dist(p.x, p.y, 0, 0) > 200);
  w.groundItems = w.groundItems.filter((p) => dist(p.x, p.y, 0, 0) > 200);
  assert.equal(tryGather(w), false);
  assert.equal(w.inv.wood, 0);
});

test('crafting: campfire costs 5 wood + 3 stone and is refused when poor', () => {
  const w = playWorld();
  assert.equal(tryCraft(w, 1), false);
  assert.equal(w.structures.length, 0);
  assert.equal(canCraft(w, 1).ok, false);
  w.inv.wood = 5;
  w.inv.stone = 3;
  assert.equal(tryCraft(w, 1), true);
  assert.equal(w.inv.wood, 0);
  assert.equal(w.inv.stone, 0);
  assert.equal(w.structures.length, 1);
  assert.equal(w.structures[0].kind, 'campfire');
});

test('crafting: rod then torch, and raft stages must be built in order at the beach', () => {
  const w = playWorld();
  w.inv.wood = 3; w.inv.stone = 1;
  assert.equal(tryCraft(w, 2), true); // rod
  assert.equal(w.player.hasRod, true);
  assert.equal(tryCraft(w, 2), false); // already have one
  assert.equal(canCraft(w, 7).ok, false); // sail before frame
  assert.equal(canCraft(w, 6).ok, false); // frame far from raft site
  near(w, w.raft.x - 40, w.raft.y);
  w.inv.wood = 8;
  assert.equal(tryCraft(w, 6), true);
  assert.equal(w.raft.frame, true);
  w.inv.wood = 4; w.inv.fibre = 2;
  assert.equal(tryCraft(w, 7), true);
  assert.equal(w.raft.sail, true);
  w.inv.fish = 3; w.inv.coconut = 3;
  assert.equal(tryCraft(w, 8), true);
  assert.equal(raftComplete(w), true);
});

test('fishing: cast at the shore, wait for the bite, reel in a fish', () => {
  const w = playWorld();
  w.player.hasRod = true;
  near(w, CONFIG.islandRadius - 10, 0);
  assert.equal(tryGather(w), true); // casts the line
  assert.equal(w.fishing.active, true);
  // Advance until the bite window opens.
  let guard = 0;
  while (w.time < w.fishing.biteAt && guard++ < 100) step(w, {}, 0.1);
  assert.ok(w.time <= w.fishing.windowEnd, 'bite window missed');
  assert.equal(tryGather(w), true); // reel in
  assert.equal(w.inv.fish, 1);
  assert.equal(w.stats.fishCaught, 1);
});

test('fishing: no rod, no cast; fishing far from shore does nothing', () => {
  const w = playWorld();
  near(w, CONFIG.islandRadius - 10, 0);
  assert.equal(tryGather(w), false); // no rod: not a fishing spot, no resource here
  w.player.hasRod = true;
  near(w, 0, 0); // island centre, far from shore
  w.palms = w.palms.filter((p) => dist(p.x, p.y, 0, 0) > 200);
  w.rocks = w.rocks.filter((p) => dist(p.x, p.y, 0, 0) > 200);
  w.bushes = w.bushes.filter((p) => dist(p.x, p.y, 0, 0) > 200);
  w.groundItems = w.groundItems.filter((p) => dist(p.x, p.y, 0, 0) > 200);
  assert.equal(tryGather(w), false);
});

test('eating: coconut restores hunger and thirst', () => {
  const w = playWorld();
  w.player.hunger = 50;
  w.player.thirst = 50;
  w.inv.coconut = 1;
  assert.equal(tryEatDrink(w), true);
  assert.equal(w.inv.coconut, 0);
  assert.equal(w.player.hunger, 75);
  assert.equal(w.player.thirst, 62);
});

test('drinking: rain catcher water restores thirst', () => {
  const w = playWorld();
  w.player.hunger = 90;
  w.player.thirst = 40;
  w.structures.push({ kind: 'catcher', x: w.player.x + 10, y: w.player.y, water: 2 });
  assert.equal(tryEatDrink(w), true);
  assert.equal(w.player.thirst, 70);
  assert.equal(w.structures[0].water, 1);
});

test('hunger and thirst drain over time', () => {
  const w = playWorld();
  stepFor(w, 10);
  assert.ok(w.player.hunger < 100 && w.player.hunger > 90, `hunger=${w.player.hunger}`);
  assert.ok(w.player.thirst < 100 && w.player.thirst > 90, `thirst=${w.player.thirst}`);
});

test('starvation kills: hunger at zero drains HP to death', () => {
  const w = playWorld();
  w.player.hunger = 0;
  w.player.thirst = 50;
  w.player.hp = 10;
  stepFor(w, 10);
  assert.equal(w.status, 'over');
  assert.equal(w.player.hp, 0);
});

test('dehydration kills: thirst at zero drains HP to death', () => {
  const w = playWorld();
  w.player.hunger = 50;
  w.player.thirst = 0;
  w.player.hp = 10;
  stepFor(w, 10);
  assert.equal(w.status, 'over');
});

test('night: crabs spawn after dark and pinch the player', () => {
  const w = playWorld();
  w.timeOfDay = CONFIG.dayLength + 1;
  // Stay warm by a campfire while waiting for a spawn (no cold damage,
  // and the crab stops at the firelight edge instead of reaching us).
  w.structures.push({ kind: 'campfire', x: w.player.x + 20, y: w.player.y });
  let guard = 0;
  while (w.crabs.length === 0 && guard++ < 600) step(w, {}, 0.1);
  assert.ok(w.crabs.length > 0, 'no crabs spawned at night');
  // Remove the fire, put one crab on the player and let it bite.
  // (Torch lit so the night cold does not muddy the -6 bite.)
  w.structures.length = 0;
  w.player.torchLit = true;
  w.player.torchFuel = 60;
  const hp0 = w.player.hp;
  const c = w.crabs[0];
  c.x = w.player.x + 10;
  c.y = w.player.y;
  c.biteCd = 0;
  w.player.hurtT = 0;
  step(w, {}, 0.1);
  assert.equal(w.player.hp, hp0 - CONFIG.crabBiteDmg);
});

test('firelight protection: a crab inside firelight does not advance', () => {
  const w = playWorld();
  w.timeOfDay = CONFIG.dayLength + 5;
  w.structures.push({ kind: 'campfire', x: w.player.x + 20, y: w.player.y });
  const c = { x: w.player.x + 100, y: w.player.y, hp: 2, biteCd: 0, pinchT: 0 };
  w.crabs.push(c);
  assert.equal(inFirelight(w, c.x, c.y), true);
  assert.equal(nearWarmth(w, w.player.x, w.player.y), true);
  step(w, {}, 0.5);
  assert.equal(c.x, w.player.x + 100);
  assert.equal(c.y, w.player.y);
});

test('night cold: HP falls at night away from warmth, holds by a fire', () => {
  const w = playWorld();
  w.timeOfDay = CONFIG.dayLength + 5;
  w.player.hunger = 100;
  w.player.thirst = 100;
  const hp0 = w.player.hp;
  stepFor(w, 5);
  assert.ok(w.player.hp < hp0, `hp=${w.player.hp}`);
  // Now beside a campfire.
  const w2 = playWorld();
  w2.timeOfDay = CONFIG.dayLength + 5;
  w2.player.hunger = 100;
  w2.player.thirst = 100;
  w2.structures.push({ kind: 'campfire', x: w2.player.x + 20, y: w2.player.y });
  const hp2 = w2.player.hp;
  stepFor(w2, 5);
  assert.equal(w2.player.hp, hp2);
});

test('torch keeps the night cold off', () => {
  const w = playWorld();
  w.timeOfDay = CONFIG.dayLength + 5;
  w.player.hunger = 100;
  w.player.thirst = 100;
  w.player.torchLit = true;
  w.player.torchFuel = 60;
  const hp0 = w.player.hp;
  stepFor(w, 5);
  assert.equal(w.player.hp, hp0);
});

test('storm: rain fills the rain catcher', () => {
  const w = playWorld();
  w.weather = 'storm';
  w.structures.push({ kind: 'catcher', x: w.player.x + 20, y: w.player.y, water: 0 });
  stepFor(w, 5);
  assert.ok(w.structures[0].water >= 1.5, `water=${w.structures[0].water}`);
  // No storm, no fill.
  const w2 = playWorld();
  w2.weather = 'clear';
  w2.structures.push({ kind: 'catcher', x: w2.player.x + 20, y: w2.player.y, water: 0 });
  stepFor(w2, 5);
  assert.equal(w2.structures[0].water, 0);
});

test('crab combat: two hits kill a crab and drop meat', () => {
  const w = playWorld();
  const c = { x: w.player.x + 30, y: w.player.y, hp: 2, biteCd: 0, pinchT: 0 };
  w.crabs.push(c);
  w.player.facing = 0; // facing +x, toward the crab
  w.player.swingT = 0;
  assert.equal(tryAttack(w), true);
  assert.equal(w.crabs.length, 1);
  assert.equal(w.crabs[0].hp, 1);
  w.player.swingT = 0;
  assert.equal(tryAttack(w), true);
  assert.equal(w.crabs.length, 0);
  assert.equal(w.stats.crabsKilled, 1);
  assert.equal(w.inv.meat, 1);
});

test('dawn: the day advances and crabs flee', () => {
  const w = playWorld();
  w.timeOfDay = cycleLength() - 0.05;
  w.crabs.push({ x: 100, y: 100, hp: 2, biteCd: 0, pinchT: 0 });
  step(w, {}, 0.2);
  assert.equal(w.day, 2);
  assert.equal(w.stats.daysSurvived, 1);
  assert.equal(w.crabs.length, 0);
  assert.equal(isNight(w), false);
});

test('raft win: a finished raft sails away at dawn with the +2000 bonus', () => {
  const w = playWorld();
  near(w, w.raft.x - 40, w.raft.y);
  w.inv.wood = 12; w.inv.fibre = 2; w.inv.fish = 3; w.inv.coconut = 3;
  assert.equal(tryCraft(w, 6), true);
  assert.equal(tryCraft(w, 7), true);
  assert.equal(tryCraft(w, 8), true);
  assert.equal(raftComplete(w), true);
  w.timeOfDay = cycleLength() - 0.05;
  step(w, {}, 0.2);
  assert.equal(w.status, 'win');
  assert.equal(w.win, true);
  assert.ok(w.score >= CONFIG.scoreWinBonus, `score=${w.score}`);
  assert.equal(w.score, computeScore(w));
});

test('shark: swimming deep draws a bite', () => {
  const w = playWorld();
  near(w, 750, 0); // deep water
  w.sharks[0].angle = 0;
  w.sharks[0].r = 750; // shark right on the player
  const hp0 = w.player.hp;
  step(w, {}, 0.1);
  assert.ok(w.player.hp < hp0, `hp=${w.player.hp}`);
  assert.equal(w.player.deepWater, true);
});

test('score: days, crabs, fish and gathers all count', () => {
  const w = playWorld();
  w.stats.daysSurvived = 2;
  w.stats.crabsKilled = 3;
  w.stats.fishCaught = 4;
  w.stats.gathered = 10;
  const s = computeScore(w);
  assert.equal(s, 2 * 500 + 3 * 50 + 4 * 30 + 10 * 5);
});
