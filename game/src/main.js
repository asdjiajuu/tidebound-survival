// Tidebound — browser wiring: input, game loop, screens, staging, touch controls.
import { CONFIG } from './config.js';
import { createWorld, step, startGame, computeScore } from './world.js';
import { render, drawTitle, drawPause, drawGameOver, drawWin, VIEW_W, VIEW_H } from './render.js';
import { Sfx } from './audio.js';

// Headless / error probe: any uncaught error is recorded into #errors so a
// --dump-dom run can prove the page loaded cleanly.
window.addEventListener('error', (e) => {
  const el = document.getElementById('errors');
  if (el) el.textContent += `ERROR: ${e.message}\n`;
});

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const sfx = new Sfx();

const BEST_KEY = 'tidebound-best-score';
let best = 0;
try { best = parseInt(localStorage.getItem(BEST_KEY) || '0', 10) || 0; } catch { best = 0; }

function saveBest(score) {
  if (score > best) {
    best = score;
    try { localStorage.setItem(BEST_KEY, String(best)); } catch { /* private mode */ }
  }
}

let world = createWorld(20261201);
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

// Staging states for real screenshots (?shot=start|gather|night|win).
function applyShot(name) {
  if (name === 'start') {
    world.status = 'title';
    world.timeOfDay = 25;
  } else if (name === 'gather') {
    startGame(world);
    world.inv.wood = 6;
    world.inv.stone = 2;
    world.inv.coconut = 1;
    const palm = world.palms[0];
    world.player.x = palm.x - 30;
    world.player.y = palm.y + 10;
    world.player.facing = 0;
    palm.hits = 1;
    world.timeOfDay = 30;
  } else if (name === 'night') {
    startGame(world);
    world.timeOfDay = CONFIG.dayLength + 8;
    world.inv.wood = 12;
    world.inv.stone = 6;
    world.inv.fish = 2;
    world.inv.coconut = 2;
    world.player.x = 40;
    world.player.y = 40;
    world.player.torchLit = true;
    world.player.torchFuel = 90;
    world.structures.push({ kind: 'campfire', x: 90, y: 90 });
    world.crabs.push({ x: 220, y: 140, hp: 2, biteCd: 0, pinchT: 0 });
    world.crabs.push({ x: -160, y: 220, hp: 2, biteCd: 0, pinchT: 0 });
    world.player.hp = 82;
    world.player.hunger = 64;
    world.player.thirst = 58;
  } else if (name === 'win') {
    startGame(world);
    world.raft.frame = true;
    world.raft.sail = true;
    world.raft.provisions = true;
    world.win = true;
    world.status = 'win';
    world.stats.daysSurvived = 4;
    world.stats.crabsKilled = 7;
    world.stats.fishCaught = 5;
    world.stats.gathered = 61;
    world.score = computeScore(world);
    world.timeOfDay = 2;
    world.player.x = world.raft.x - 90;
    world.player.y = world.raft.y + 30;
  }
}
if (shot) applyShot(shot);

// ---- Input ----
const keys = {};
const pressed = {}; // edge-triggered actions, consumed each frame
const input = { up: false, down: false, left: false, right: false, gather: false, attack: false, eat: false, craft: null };

const KEYMAP = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
};

window.addEventListener('keydown', (e) => {
  sfx.ensure();
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys[e.code] = true;
  if (KEYMAP[e.code]) return;
  if (e.code === 'KeyE') pressed.gather = true;
  if (e.code === 'Space') pressed.attack = true;
  if (e.code === 'KeyF') pressed.eat = true;
  if (e.code === 'Enter') {
    if (world.status === 'title') { startGame(world); sfx.click(); }
  }
  if (e.code === 'KeyP') {
    if (world.status === 'playing') world.status = 'paused';
    else if (world.status === 'paused') world.status = 'playing';
  }
  if (e.code === 'KeyM') {
    sfx.setMuted(!sfx.muted);
    document.getElementById('mute-label').textContent = sfx.muted ? '🔇' : '🔊';
  }
  if (e.code === 'KeyR') restart();
  if (e.code >= 'Digit1' && e.code <= 'Digit8') pressed.craft = parseInt(e.code.slice(5), 10);
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });

function restart() {
  const seed = (Math.random() * 1e9) | 0;
  world = createWorld(seed);
  if (shot) applyShot(shot);
  else startGame(world);
}

// Touch: virtual joystick + action buttons.
const joy = { active: false, id: null, dx: 0, dy: 0 };
const joyBase = document.getElementById('joy-base');
const joyKnob = document.getElementById('joy-knob');
function joyPos(e) {
  const r = joyBase.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  let dx = (e.clientX - cx) / (r.width / 2);
  let dy = (e.clientY - cy) / (r.height / 2);
  const len = Math.hypot(dx, dy);
  if (len > 1) { dx /= len; dy /= len; }
  return { dx, dy };
}
joyBase.addEventListener('pointerdown', (e) => {
  sfx.ensure();
  joy.active = true;
  joy.id = e.pointerId;
  joyBase.setPointerCapture(e.pointerId);
  const p = joyPos(e);
  joy.dx = p.dx; joy.dy = p.dy;
});
joyBase.addEventListener('pointermove', (e) => {
  if (!joy.active || e.pointerId !== joy.id) return;
  const p = joyPos(e);
  joy.dx = p.dx; joy.dy = p.dy;
});
const joyEnd = () => { joy.active = false; joy.dx = 0; joy.dy = 0; };
joyBase.addEventListener('pointerup', joyEnd);
joyBase.addEventListener('pointercancel', joyEnd);

function bindButton(id, action) {
  const el = document.getElementById(id);
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    sfx.ensure();
    if (world.status === 'title' && id === 'btn-start') { startGame(world); return; }
    action();
  });
}
bindButton('btn-gather', () => { pressed.gather = true; });
bindButton('btn-attack', () => { pressed.attack = true; });
bindButton('btn-eat', () => { pressed.eat = true; });
bindButton('btn-start', () => { if (world.status === 'title') startGame(world); });

// Click / tap on canvas starts from the title screen.
canvas.addEventListener('pointerdown', () => {
  sfx.ensure();
  if (world.status === 'title') startGame(world);
});

// ---- Sound event routing ----
const SOUNDS = {
  chop: () => sfx.chop(),
  pickup: () => sfx.pickup(),
  craft: () => sfx.craft(),
  denied: () => sfx.denied(),
  eat: () => sfx.eat(),
  drink: () => sfx.drink(),
  hurt: () => sfx.hurt(),
  swing: () => sfx.swing(),
  crabDie: () => sfx.crabDie(),
  splash: () => sfx.splash(),
  fishBite: () => sfx.fishBite(),
  fishCaught: () => sfx.fishCaught(),
  thunder: () => sfx.thunder(),
  win: () => sfx.win(),
  lose: () => sfx.lose(),
};

// ---- Main loop ----
let last = performance.now();
let wasOver = false;
let wasWin = false;

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;

  // Poll held movement keys.
  input.up = !!(keys.KeyW || keys.ArrowUp) || joy.dy < -0.25;
  input.down = !!(keys.KeyS || keys.ArrowDown) || joy.dy > 0.25;
  input.left = !!(keys.KeyA || keys.ArrowLeft) || joy.dx < -0.25;
  input.right = !!(keys.KeyD || keys.ArrowRight) || joy.dx > 0.25;
  // Joystick magnitude nudges facing even at low deflection.
  if (joy.active && (Math.abs(joy.dx) > 0.25 || Math.abs(joy.dy) > 0.25)) {
    world.player.facing = Math.atan2(joy.dy, joy.dx);
  }
  input.gather = !!pressed.gather;
  input.attack = !!pressed.attack;
  input.eat = !!pressed.eat;
  input.craft = pressed.craft || null;
  pressed.gather = false;
  pressed.attack = false;
  pressed.eat = false;
  pressed.craft = null;

  if (world.status === 'playing') {
    step(world, input, dt);
    for (const ev of world.events) {
      const fn = SOUNDS[ev];
      if (fn) fn();
    }
    world.events.length = 0;
    if (world.status === 'over' && !wasOver) { wasOver = true; saveBest(world.score); }
    if (world.status === 'win' && !wasWin) { wasWin = true; saveBest(world.score); }
  } else {
    // Title screen: keep the world alive behind the overlay.
    world.time += dt;
    world.timeOfDay += dt;
    if (world.timeOfDay >= CONFIG.dayLength + CONFIG.nightLength) world.timeOfDay = 20;
  }

  // Render
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  render(ctx, world);
  if (world.status === 'title') drawTitle(ctx, world, best);
  else if (world.status === 'paused') drawPause(ctx);
  else if (world.status === 'over') drawGameOver(ctx, world, best);
  else if (world.status === 'win') drawWin(ctx, world, best);

  // Joystick knob follows the pointer.
  joyKnob.style.transform = `translate(${joy.dx * 34}px, ${joy.dy * 34}px)`;

  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Keep the canvas crisp on HiDPI without changing game coordinates.
function fit() {
  const scale = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
  canvas.style.width = `${Math.floor(VIEW_W * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW_H * scale)}px`;
}
window.addEventListener('resize', fit);
fit();
