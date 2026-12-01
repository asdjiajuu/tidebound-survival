// Tidebound — pure game logic. No DOM, no audio, no Math.random: every random
// draw comes from the world's seeded RNG, so tests can drive it exactly.
// The browser (main.js) owns input, rendering, audio and localStorage.
import { CONFIG, RECIPES } from './config.js';
import { mulberry32, range, pick } from './rng.js';

const TAU = Math.PI * 2;

export function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function cycleLength() {
  return CONFIG.dayLength + CONFIG.nightLength;
}

export function isNight(w) {
  return w.timeOfDay >= CONFIG.dayLength;
}

// Fraction of the day cycle (0 = dawn, dayLength/cycle = dusk).
export function dayFrac(w) {
  return w.timeOfDay / cycleLength();
}

export function createWorld(seed = 1337) {
  const rng = mulberry32(seed);
  const w = {
    seed,
    rng,
    status: 'title', // title | playing | paused | over | win
    time: 0,
    timeOfDay: 20, // mid-morning
    day: 1,
    weather: 'clear', // clear | cloudy | storm
    weatherRolls: 0,
    player: {
      x: 0, y: 60, facing: -Math.PI / 2, moving: false,
      hp: 100, hunger: 100, thirst: 100,
      hasRod: false, torchLit: false, torchFuel: 0,
      inWater: false, deepWater: false,
      swingT: 0, gatherT: 0, hurtT: 0,
    },
    inv: { wood: 0, stone: 0, fibre: 0, coconut: 0, fish: 0, meat: 0 },
    palms: [],
    rocks: [],
    bushes: [],
    groundItems: [], // {kind:'coconut'|'meat', x, y}
    structures: [], // {kind:'campfire'|'catcher'|'shelter', x, y, water?}
    raft: { frame: false, sail: false, provisions: false, x: 0, y: 0 },
    crabs: [],
    sharks: [],
    fishing: { active: false, biteAt: 0, windowEnd: 0, spotX: 0, spotY: 0 },
    crabSpawnT: 8,
    stats: { crabsKilled: 0, fishCaught: 0, gathered: 0, daysSurvived: 0 },
    score: 0,
    win: false,
    messages: [], // {text, t} — newest last, capped
    events: [], // one-frame sound/event flags for main.js: 'chop','pickup',...
  };

  // Island scatter: palms near the beach ring, rocks inland, bushes anywhere.
  const place = (minR, maxR) => {
    const a = rng() * TAU;
    const r = range(rng, minR, maxR);
    return { x: Math.cos(a) * r, y: Math.sin(a) * r };
  };
  for (let i = 0; i < 14; i++) {
    const p = place(CONFIG.islandRadius - 130, CONFIG.islandRadius - 25);
    w.palms.push({ ...p, hits: 3, maxHits: 3, regrowT: 0, sway: rng() * TAU });
  }
  for (let i = 0; i < 10; i++) {
    const p = place(60, CONFIG.islandRadius - 60);
    w.rocks.push({ ...p, hits: 3, maxHits: 3, regrowT: 0, size: range(rng, 16, 26) });
  }
  for (let i = 0; i < 9; i++) {
    const p = place(40, CONFIG.islandRadius - 40);
    w.bushes.push({ ...p, hits: 2, maxHits: 2, regrowT: 0 });
  }
  // A few fallen coconuts to start with.
  for (let i = 0; i < 4; i++) {
    const p = place(80, CONFIG.islandRadius - 60);
    w.groundItems.push({ kind: 'coconut', ...p });
  }
  // Raft building spot: east beach, at the waterline.
  w.raft.x = CONFIG.islandRadius - 10;
  w.raft.y = 40;
  // Two sharks circling in the deep water.
  for (let i = 0; i < 2; i++) {
    w.sharks.push({ angle: rng() * TAU, r: range(rng, 720, 830), biteCd: 0, hunting: false });
  }
  return w;
}

export function say(w, text) {
  w.messages.push({ text, t: w.time });
  if (w.messages.length > 5) w.messages.shift();
}

export function emit(w, ev) {
  w.events.push(ev);
}

export function litFires(w) {
  const fires = [];
  for (const s of w.structures) if (s.kind === 'campfire') fires.push({ x: s.x, y: s.y, r: CONFIG.fireRadius });
  if (w.player.torchLit) fires.push({ x: w.player.x, y: w.player.y, r: CONFIG.torchRadius });
  return fires;
}

export function nearWarmth(w, x, y) {
  for (const f of litFires(w)) if (dist(x, y, f.x, f.y) <= f.r) return true;
  for (const s of w.structures) {
    if (s.kind === 'shelter' && dist(x, y, s.x, s.y) <= CONFIG.shelterRadius) return true;
  }
  return false;
}

export function nearShelter(w, x, y) {
  for (const s of w.structures) {
    if (s.kind === 'shelter' && dist(x, y, s.x, s.y) <= CONFIG.shelterRadius) return true;
  }
  return false;
}

export function inFirelight(w, x, y) {
  for (const f of litFires(w)) if (dist(x, y, f.x, f.y) <= f.r) return true;
  return false;
}

export function nearestCatcher(w) {
  let best = null;
  let bd = Infinity;
  for (const s of w.structures) {
    if (s.kind !== 'catcher') continue;
    const d = dist(w.player.x, w.player.y, s.x, s.y);
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}

export function catcherWater(w) {
  let total = 0;
  for (const s of w.structures) if (s.kind === 'catcher') total += s.water || 0;
  return total;
}

export function raftComplete(w) {
  return w.raft.frame && w.raft.sail && w.raft.provisions;
}

export function computeScore(w) {
  return (
    w.stats.daysSurvived * CONFIG.scorePerDay +
    w.stats.crabsKilled * CONFIG.scorePerCrab +
    w.stats.fishCaught * CONFIG.scorePerFish +
    w.stats.gathered * CONFIG.scorePerGather +
    (w.win ? CONFIG.scoreWinBonus : 0)
  );
}

// ---- gathering -------------------------------------------------------------

function nearestInRange(w, list, maxD) {
  let best = null;
  let bd = Infinity;
  for (const e of list) {
    if (e.hits <= 0) continue;
    const d = dist(w.player.x, w.player.y, e.x, e.y);
    if (d < bd) { bd = d; best = e; }
  }
  return bd <= maxD ? best : null;
}

export function tryGather(w) {
  const p = w.player;
  if (p.gatherT > 0 || w.status !== 'playing') return false;
  p.gatherT = CONFIG.gatherCooldown;

  // Ground items first (instant pickup).
  for (let i = 0; i < w.groundItems.length; i++) {
    const it = w.groundItems[i];
    if (dist(p.x, p.y, it.x, it.y) <= CONFIG.gatherRange) {
      w.groundItems.splice(i, 1);
      if (it.kind === 'coconut') { w.inv.coconut++; say(w, '+1 coconut'); }
      else if (it.kind === 'meat') { w.inv.meat++; say(w, '+1 crab meat'); }
      w.stats.gathered++;
      emit(w, 'pickup');
      return true;
    }
  }
  // Fishing takes priority at the shoreline when the rod is held.
  if (p.hasRod && tryFish(w)) return true;

  const palm = nearestInRange(w, w.palms, CONFIG.gatherRange);
  if (palm) {
    palm.hits--;
    w.inv.wood += 2;
    w.stats.gathered++;
    emit(w, 'chop');
    if (palm.hits <= 0) {
      palm.regrowT = 60;
      w.inv.coconut++;
      say(w, 'Palm felled! +2 wood, +1 coconut');
    } else {
      say(w, '+2 wood');
    }
    return true;
  }
  const rock = nearestInRange(w, w.rocks, CONFIG.gatherRange);
  if (rock) {
    rock.hits--;
    w.inv.stone += 2;
    w.stats.gathered++;
    emit(w, 'chop');
    if (rock.hits <= 0) { rock.regrowT = 75; say(w, 'Rock mined out! +2 stone'); }
    else say(w, '+2 stone');
    return true;
  }
  const bush = nearestInRange(w, w.bushes, CONFIG.gatherRange);
  if (bush) {
    bush.hits--;
    w.inv.fibre++;
    w.stats.gathered++;
    emit(w, 'chop');
    if (bush.hits <= 0) { bush.regrowT = 45; say(w, 'Bush stripped! +1 fibre'); }
    else say(w, '+1 fibre');
    return true;
  }
  return false;
}

// ---- fishing ---------------------------------------------------------------

export function nearShore(w) {
  const d = Math.hypot(w.player.x, w.player.y);
  return d > CONFIG.islandRadius - CONFIG.shoreFishRange && d < CONFIG.shallowRadius + 40;
}

export function tryFish(w) {
  const p = w.player;
  if (!p.hasRod) return false;
  if (w.fishing.active) {
    // Reeling in: only counts inside the bite window.
    if (w.time >= w.fishing.biteAt && w.time <= w.fishing.windowEnd) {
      w.fishing.active = false;
      w.inv.fish++;
      w.stats.fishCaught++;
      say(w, 'Caught a fish! +1 fish');
      emit(w, 'fishCaught');
      return true;
    }
    if (w.time > w.fishing.windowEnd) {
      w.fishing.active = false;
      say(w, 'The fish got away…');
      return true;
    }
    return true; // reeled too early — line stays in
  }
  if (!nearShore(w)) return false;
  w.fishing.active = true;
  w.fishing.announced = false;
  const wait = range(w.rng, CONFIG.fishBiteMin, CONFIG.fishBiteMax);
  w.fishing.biteAt = w.time + wait;
  w.fishing.windowEnd = w.fishing.biteAt + CONFIG.fishBiteWindow;
  w.fishing.spotX = p.x;
  w.fishing.spotY = p.y;
  say(w, 'Line cast… wait for the splash!');
  emit(w, 'splash');
  return true;
}

// ---- combat ----------------------------------------------------------------

export function tryAttack(w) {
  const p = w.player;
  if (p.swingT > 0 || w.status !== 'playing') return false;
  p.swingT = CONFIG.attackCooldown;
  emit(w, 'swing');
  let hitAny = false;
  for (let i = w.crabs.length - 1; i >= 0; i--) {
    const c = w.crabs[i];
    const d = dist(p.x, p.y, c.x, c.y);
    if (d > CONFIG.attackRange) continue;
    let ang = Math.atan2(c.y - p.y, c.x - p.x) - p.facing;
    while (ang > Math.PI) ang -= TAU;
    while (ang < -Math.PI) ang += TAU;
    if (Math.abs(ang) > CONFIG.attackArc / 2 && d > 30) continue;
    c.hp -= 1;
    hitAny = true;
    if (c.hp <= 0) {
      w.crabs.splice(i, 1);
      w.stats.crabsKilled++;
      w.inv.meat++;
      say(w, 'Crab killed! +1 crab meat');
      emit(w, 'crabDie');
    } else {
      emit(w, 'chop');
    }
  }
  return hitAny;
}

// ---- eating / drinking -----------------------------------------------------

export function tryEatDrink(w) {
  const p = w.player;
  if (w.status !== 'playing') return false;
  // Drink first when thirst is the worse need and water is at hand.
  if (p.thirst <= p.hunger) {
    const c = nearestCatcher(w);
    if (c && (c.water || 0) > 0 && p.thirst < 100) {
      c.water--;
      p.thirst = clamp(p.thirst + CONFIG.waterThirst, 0, 100);
      say(w, 'Drank rainwater (+30 thirst)');
      emit(w, 'drink');
      return true;
    }
    if (w.inv.coconut > 0 && p.thirst < 100) {
      w.inv.coconut--;
      p.thirst = clamp(p.thirst + CONFIG.coconutThirst, 0, 100);
      p.hunger = clamp(p.hunger + CONFIG.coconutHunger, 0, 100);
      say(w, 'Ate a coconut (+25 hunger, +12 thirst)');
      emit(w, 'eat');
      return true;
    }
  }
  // Eat the best food available.
  if (p.hunger < 100) {
    if (w.inv.meat > 0) {
      w.inv.meat--;
      p.hunger = clamp(p.hunger + CONFIG.meatHunger, 0, 100);
      say(w, 'Ate crab meat (+30 hunger)');
      emit(w, 'eat');
      return true;
    }
    if (w.inv.fish > 0) {
      w.inv.fish--;
      p.hunger = clamp(p.hunger + CONFIG.fishHunger, 0, 100);
      say(w, 'Ate a fish (+25 hunger)');
      emit(w, 'eat');
      return true;
    }
    if (w.inv.coconut > 0) {
      w.inv.coconut--;
      p.hunger = clamp(p.hunger + CONFIG.coconutHunger, 0, 100);
      p.thirst = clamp(p.thirst + CONFIG.coconutThirst, 0, 100);
      say(w, 'Ate a coconut (+25 hunger, +12 thirst)');
      emit(w, 'eat');
      return true;
    }
  }
  // Thirsty but not hungry: still drink if possible.
  if (p.thirst < 100) {
    const c = nearestCatcher(w);
    if (c && (c.water || 0) > 0) {
      c.water--;
      p.thirst = clamp(p.thirst + CONFIG.waterThirst, 0, 100);
      say(w, 'Drank rainwater (+30 thirst)');
      emit(w, 'drink');
      return true;
    }
    if (w.inv.coconut > 0) {
      w.inv.coconut--;
      p.thirst = clamp(p.thirst + CONFIG.coconutThirst, 0, 100);
      p.hunger = clamp(p.hunger + CONFIG.coconutHunger, 0, 100);
      say(w, 'Ate a coconut (+25 hunger, +12 thirst)');
      emit(w, 'eat');
      return true;
    }
  }
  return false;
}

// ---- crafting --------------------------------------------------------------

export function canCraft(w, key) {
  const r = RECIPES[key];
  if (!r) return { ok: false, reason: 'No such recipe' };
  if (r.kind === 'raft-frame' && w.raft.frame) return { ok: false, reason: 'Raft frame already built' };
  if (r.kind === 'raft-sail' && !w.raft.frame) return { ok: false, reason: 'Build the raft frame first' };
  if (r.kind === 'raft-sail' && w.raft.sail) return { ok: false, reason: 'Sail already rigged' };
  if (r.kind === 'raft-provisions' && !w.raft.sail) return { ok: false, reason: 'Rig the sail first' };
  if (r.kind === 'raft-provisions' && w.raft.provisions) return { ok: false, reason: 'Provisions already loaded' };
  if (r.kind.startsWith('raft-')) {
    if (dist(w.player.x, w.player.y, w.raft.x, w.raft.y) > 140) {
      return { ok: false, reason: 'Go to the raft on the east beach' };
    }
  }
  if (r.kind === 'rod' && w.player.hasRod) return { ok: false, reason: 'You already have a rod' };
  if (r.kind === 'torch' && w.player.torchLit) return { ok: false, reason: 'Torch already lit' };
  for (const [res, n] of Object.entries(r.cost)) {
    if ((w.inv[res] || 0) < n) return { ok: false, reason: `Need ${n} ${res} (have ${w.inv[res] || 0})` };
  }
  return { ok: true };
}

export function tryCraft(w, key) {
  const chk = canCraft(w, key);
  if (!chk.ok) {
    say(w, chk.reason);
    emit(w, 'denied');
    return false;
  }
  const r = RECIPES[key];
  for (const [res, n] of Object.entries(r.cost)) w.inv[res] -= n;
  const p = w.player;
  switch (r.kind) {
    case 'campfire':
      w.structures.push({ kind: 'campfire', x: p.x + Math.cos(p.facing) * 34, y: p.y + Math.sin(p.facing) * 34 });
      say(w, 'Campfire built — warmth and light!');
      break;
    case 'rod':
      p.hasRod = true;
      say(w, 'Fishing rod crafted — fish at the shore (E)');
      break;
    case 'torch':
      p.torchLit = true;
      p.torchFuel = 120;
      say(w, 'Torch lit — crabs and cold stay back');
      break;
    case 'catcher':
      w.structures.push({ kind: 'catcher', x: p.x + Math.cos(p.facing) * 34, y: p.y + Math.sin(p.facing) * 34, water: 0 });
      say(w, 'Rain catcher built — storms will fill it');
      break;
    case 'shelter':
      w.structures.push({ kind: 'shelter', x: p.x + Math.cos(p.facing) * 40, y: p.y + Math.sin(p.facing) * 40 });
      say(w, 'Shelter built — sleep out the cold and storms');
      break;
    case 'raft-frame':
      w.raft.frame = true;
      say(w, 'Raft frame lashed together!');
      break;
    case 'raft-sail':
      w.raft.sail = true;
      say(w, 'Sail rigged from palm fibre!');
      break;
    case 'raft-provisions':
      w.raft.provisions = true;
      say(w, 'Provisions loaded — sail away at dawn!');
      break;
  }
  emit(w, 'craft');
  return true;
}

// ---- weather / day cycle ---------------------------------------------------

export function rollWeather(w) {
  const r = w.rng();
  w.weather = r < 0.6 ? 'clear' : r < 0.85 ? 'cloudy' : 'storm';
  w.weatherRolls++;
  if (w.weather === 'storm') {
    say(w, 'A storm is coming — rain will fill your catcher!');
    emit(w, 'thunder');
  }
}

// ---- main step -------------------------------------------------------------

export function step(w, input, dt) {
  if (w.status !== 'playing') return;
  dt = Math.min(dt, 0.1);
  const p = w.player;
  w.time += dt;
  w.timeOfDay += dt;

  // Dawn: new day begins.
  if (w.timeOfDay >= cycleLength()) {
    w.timeOfDay -= cycleLength();
    w.day++;
    w.stats.daysSurvived = w.day - 1;
    rollWeather(w);
    if (raftComplete(w)) {
      w.win = true;
      w.status = 'win';
      w.score = computeScore(w);
      say(w, 'You sail away at dawn — rescued!');
      emit(w, 'win');
      return;
    }
    say(w, `Day ${w.day} — ${w.weather === 'storm' ? 'stormy seas' : w.weather}`);
  }

  // Cooldowns.
  p.gatherT = Math.max(0, p.gatherT - dt);
  p.swingT = Math.max(0, p.swingT - dt);
  p.hurtT = Math.max(0, p.hurtT - dt);
  if (p.torchLit) {
    p.torchFuel -= dt;
    if (p.torchFuel <= 0) { p.torchLit = false; say(w, 'Your torch burned out'); }
  }

  // Movement.
  let mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  let my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  if (mx !== 0 || my !== 0) {
    const len = Math.hypot(mx, my);
    mx /= len;
    my /= len;
    p.facing = Math.atan2(my, mx);
    p.moving = true;
  } else {
    p.moving = false;
  }
  const dCentre = Math.hypot(p.x, p.y);
  p.inWater = dCentre > CONFIG.islandRadius;
  p.deepWater = dCentre > CONFIG.shallowRadius;
  const speed = p.inWater ? CONFIG.swimSpeed : CONFIG.playerSpeed;
  if (p.moving) {
    p.x += mx * speed * dt;
    p.y += my * speed * dt;
    const d2 = Math.hypot(p.x, p.y);
    if (d2 > CONFIG.worldRadius) {
      p.x *= CONFIG.worldRadius / d2;
      p.y *= CONFIG.worldRadius / d2;
    }
    if (p.inWater && !p.deepWater && w.rng() < dt * 0.2) emit(w, 'splash');
  }

  // Actions (edge-triggered by the caller passing them true for one step).
  if (input.gather) tryGather(w);
  if (input.attack) tryAttack(w);
  if (input.eat) tryEatDrink(w);
  if (input.craft) tryCraft(w, input.craft);

  // Fishing bite timing.
  if (w.fishing.active) {
    if (w.time >= w.fishing.biteAt && w.time <= w.fishing.windowEnd && !w.fishing.announced) {
      w.fishing.announced = true;
      say(w, 'SPLASH! Press E now!');
      emit(w, 'fishBite');
    }
    if (w.time > w.fishing.windowEnd) {
      w.fishing.active = false;
      say(w, 'The fish got away…');
    }
  }

  // Needs.
  p.hunger = clamp(p.hunger - CONFIG.hungerDrain * dt, 0, 100);
  p.thirst = clamp(p.thirst - CONFIG.thirstDrain * dt, 0, 100);
  if (p.hunger <= 0) p.hp -= CONFIG.starveDps * dt;
  if (p.thirst <= 0) p.hp -= CONFIG.dehydrateDps * dt;

  // Night cold / storm chill / rest.
  const warm = nearWarmth(w, p.x, p.y);
  if (isNight(w) && !warm) p.hp -= CONFIG.nightColdDps * dt;
  if (w.weather === 'storm' && !nearShelter(w, p.x, p.y) && !warm) p.hp -= CONFIG.stormChillDps * dt;
  if (warm && p.hunger > 70 && p.hp < 100 && !isNight(w)) {
    p.hp = clamp(p.hp + CONFIG.restHealDps * dt, 0, 100);
  }

  // Storm rain fills catchers.
  if (w.weather === 'storm') {
    for (const s of w.structures) {
      if (s.kind === 'catcher') s.water = clamp((s.water || 0) + CONFIG.catcherRainRate * dt, 0, CONFIG.catcherCapacity);
    }
  }

  // Palm / rock / bush regrowth.
  for (const list of [w.palms, w.rocks, w.bushes]) {
    for (const e of list) {
      if (e.hits <= 0 && e.regrowT > 0) {
        e.regrowT -= dt;
        if (e.regrowT <= 0) e.hits = e.maxHits;
      }
    }
  }

  // Crabs: spawn after dark, hunt the player, fear firelight.
  if (isNight(w)) {
    w.crabSpawnT -= dt;
    const maxCrabs = Math.min(CONFIG.crabMaxBase + w.day, 6);
    if (w.crabSpawnT <= 0 && w.crabs.length < maxCrabs) {
      w.crabSpawnT = range(w.rng, 6, 12);
      const a = w.rng() * TAU;
      const r = range(w.rng, CONFIG.islandRadius - 90, CONFIG.islandRadius - 20);
      const cx = Math.cos(a) * r;
      const cy = Math.sin(a) * r;
      if (dist(cx, cy, p.x, p.y) > 220 && !inFirelight(w, cx, cy)) {
        w.crabs.push({ x: cx, y: cy, hp: CONFIG.crabHp, biteCd: 0, pinchT: 0 });
        say(w, 'Something scuttles in the dark…');
      }
    }
  } else if (w.crabs.length > 0) {
    // Dawn: crabs flee back to the sea.
    w.crabs.length = 0;
    say(w, 'The crabs retreat with the dawn.');
  }
  for (const c of w.crabs) {
    c.biteCd = Math.max(0, c.biteCd - dt);
    const d = dist(c.x, c.y, p.x, p.y);
    const inLight = inFirelight(w, c.x, c.y);
    if (!inLight && d > 24) {
      const sp = CONFIG.crabSpeed * (d > 200 ? 1.25 : 1);
      c.x += ((p.x - c.x) / d) * sp * dt;
      c.y += ((p.y - c.y) / d) * sp * dt;
    }
    if (d <= 26 && c.biteCd <= 0 && p.hurtT <= 0) {
      p.hp -= CONFIG.crabBiteDmg;
      c.biteCd = CONFIG.crabBiteCooldown;
      p.hurtT = 0.6;
      say(w, 'A crab pinches you! (-6 HP)');
      emit(w, 'hurt');
    }
  }

  // Sharks circle the deep; they hunt swimmers.
  for (const s of w.sharks) {
    s.biteCd = Math.max(0, s.biteCd - dt);
    const sx = Math.cos(s.angle) * s.r;
    const sy = Math.sin(s.angle) * s.r;
    const d = dist(sx, sy, p.x, p.y);
    s.hunting = p.deepWater && d < 420;
    if (s.hunting) {
      const sp = CONFIG.sharkSpeed;
      const dx = p.x - sx;
      const dy = p.y - sy;
      const dd = Math.max(1, Math.hypot(dx, dy));
      s.angle = Math.atan2(sy + (dy / dd) * sp * dt, sx + (dx / dd) * sp * dt);
      s.r = clamp(Math.hypot(sx + (dx / dd) * sp * dt, sy + (dy / dd) * sp * dt), 680, 860);
      if (dd <= 34 && s.biteCd <= 0 && p.hurtT <= 0) {
        p.hp -= CONFIG.sharkBiteDmg;
        s.biteCd = CONFIG.sharkBiteCooldown;
        p.hurtT = 0.8;
        say(w, 'A shark bites you! (-10 HP) Get to shore!');
        emit(w, 'hurt');
      }
    } else {
      s.angle += (dt * 14) / s.r; // slow circle
    }
  }

  // Death.
  if (p.hp <= 0) {
    p.hp = 0;
    w.status = 'over';
    w.score = computeScore(w);
    emit(w, 'lose');
  }
}

export function startGame(w) {
  w.status = 'playing';
  w.messages.length = 0;
  say(w, 'Washed ashore… build a raft and sail home!');
  say(w, 'E gathers · SPACE fights · F eats & drinks · 1-8 crafts');
}
