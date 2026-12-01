// Tidebound — all art drawn in code on a 2D canvas. No external assets.
import { CONFIG, RECIPES } from './config.js';
import { dist, clamp, isNight, dayFrac, litFires, nearWarmth } from './world.js';

const VIEW_W = 1280;
const VIEW_H = 720;

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function drawPalm(ctx, p, t, damaged) {
  const sway = Math.sin(t * 0.9 + p.sway) * 0.06;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(sway);
  // Trunk
  ctx.strokeStyle = '#8a5a2b';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(6, -22, 10, -42);
  ctx.stroke();
  // Fronds
  ctx.strokeStyle = damaged ? '#5f8f3e' : '#2f7d32';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (i - 2.5) * 0.55;
    ctx.beginPath();
    ctx.moveTo(10, -42);
    ctx.quadraticCurveTo(
      10 + Math.cos(a) * 26, -42 + Math.sin(a) * 26 - 6,
      10 + Math.cos(a) * 44, -42 + Math.sin(a) * 44 + 8,
    );
    ctx.stroke();
  }
  // Coconuts
  if (!damaged) {
    ctx.fillStyle = '#6d4c1f';
    circle(ctx, 4, -38, 4);
    circle(ctx, 14, -36, 4);
  }
  ctx.restore();
}

function drawRock(ctx, r, damaged) {
  ctx.fillStyle = damaged ? '#7d7d7d' : '#9a9a9a';
  ctx.beginPath();
  ctx.ellipse(r.x, r.y, r.size, r.size * 0.75, 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#b5b5b5';
  ctx.beginPath();
  ctx.ellipse(r.x - r.size * 0.25, r.y - r.size * 0.25, r.size * 0.45, r.size * 0.3, 0.3, 0, Math.PI * 2);
  ctx.fill();
}

function drawBush(ctx, b, damaged) {
  ctx.fillStyle = damaged ? '#4a7a35' : '#3d8b40';
  circle(ctx, b.x - 8, b.y, 12);
  circle(ctx, b.x + 8, b.y - 2, 13);
  circle(ctx, b.x, b.y - 10, 12);
  ctx.fillStyle = '#e25b7a';
  circle(ctx, b.x - 6, b.y - 8, 2.5);
  circle(ctx, b.x + 9, b.y - 6, 2.5);
}

function drawCampfire(ctx, s, t) {
  // Stone ring
  ctx.fillStyle = '#8d8d8d';
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    circle(ctx, s.x + Math.cos(a) * 16, s.y + Math.sin(a) * 16, 5);
  }
  // Logs
  ctx.strokeStyle = '#6d4c1f';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(s.x - 10, s.y + 4);
  ctx.lineTo(s.x + 10, s.y - 4);
  ctx.moveTo(s.x + 10, s.y + 4);
  ctx.lineTo(s.x - 10, s.y - 4);
  ctx.stroke();
  // Flame
  const f = 1 + Math.sin(t * 9 + s.x) * 0.15;
  ctx.fillStyle = '#ff9d00';
  ctx.beginPath();
  ctx.ellipse(s.x, s.y - 10, 9 * f, 15 * f, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffe14d';
  ctx.beginPath();
  ctx.ellipse(s.x, s.y - 7, 5 * f, 9 * f, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawCatcher(ctx, s) {
  ctx.fillStyle = '#5d4037';
  ctx.fillRect(s.x - 16, s.y - 12, 32, 22);
  ctx.fillStyle = '#3f51b5';
  const level = (s.water || 0) / CONFIG.catcherCapacity;
  ctx.fillRect(s.x - 13, s.y + 7 - 16 * level, 26, 16 * level);
  ctx.strokeStyle = '#8d6e63';
  ctx.lineWidth = 3;
  ctx.strokeRect(s.x - 16, s.y - 12, 32, 22);
  // Funnel leaves
  ctx.strokeStyle = '#2f7d32';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(s.x - 14, s.y - 12);
  ctx.lineTo(s.x - 26, s.y - 26);
  ctx.moveTo(s.x + 14, s.y - 12);
  ctx.lineTo(s.x + 26, s.y - 26);
  ctx.stroke();
}

function drawShelter(ctx, s) {
  ctx.fillStyle = '#a1887f';
  ctx.beginPath();
  ctx.moveTo(s.x - 34, s.y + 18);
  ctx.lineTo(s.x - 34, s.y - 8);
  ctx.quadraticCurveTo(s.x, s.y - 34, s.x + 34, s.y - 8);
  ctx.lineTo(s.x + 34, s.y + 18);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#3e2723';
  ctx.fillRect(s.x - 10, s.y - 2, 20, 20);
  ctx.strokeStyle = '#6d4c1f';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(s.x - 34, s.y - 8);
  ctx.lineTo(s.x + 34, s.y - 8);
  ctx.stroke();
}

function drawRaft(ctx, w, t) {
  const r = w.raft;
  const bob = Math.sin(t * 1.4) * 2;
  ctx.save();
  ctx.translate(r.x, r.y + bob);
  if (!r.frame) {
    // Building spot marker
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
   ctx.setLineDash([6, 6]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 46, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('RAFT SITE', 0, -54);
    ctx.restore();
    return;
  }
  // Logs
  ctx.fillStyle = '#a67c3d';
  for (let i = -2; i <= 2; i++) {
    ctx.fillRect(-30, i * 11 - 5, 60, 9);
  }
  ctx.strokeStyle = '#6d4c1f';
  ctx.lineWidth = 2;
  ctx.strokeRect(-30, -27, 60, 54);
  if (r.sail) {
    ctx.fillStyle = '#f5f0dc';
    ctx.beginPath();
    ctx.moveTo(0, -26);
    ctx.lineTo(0, -78);
    ctx.lineTo(30, -30);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#6d4c1f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -26);
    ctx.lineTo(0, -80);
    ctx.stroke();
  }
  if (r.provisions) {
    ctx.fillStyle = '#6d4c1f';
    circle(ctx, -18, -14, 6);
    circle(ctx, 16, -12, 6);
    ctx.fillStyle = '#3d8b40';
    circle(ctx, -18, -14, 3);
    circle(ctx, 16, -12, 3);
  }
  ctx.restore();
}

function drawCrab(ctx, c, t) {
  const wig = Math.sin(t * 12 + c.x) * 2;
  ctx.fillStyle = '#d84315';
  ctx.beginPath();
  ctx.ellipse(c.x, c.y, 13, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ff7043';
  circle(ctx, c.x - 12, c.y - 4 + wig, 4);
  circle(ctx, c.x + 12, c.y - 4 - wig, 4);
  ctx.fillStyle = '#222';
  circle(ctx, c.x - 4, c.y - 5, 1.8);
  circle(ctx, c.x + 4, c.y - 5, 1.8);
  // Legs
  ctx.strokeStyle = '#bf360c';
  ctx.lineWidth = 2;
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.moveTo(c.x - 8, c.y + 4);
    ctx.lineTo(c.x - 16, c.y + 8 + i * 4);
    ctx.moveTo(c.x + 8, c.y + 4);
    ctx.lineTo(c.x + 16, c.y + 8 + i * 4);
    ctx.stroke();
  }
}

function drawShark(ctx, s, t) {
  const x = Math.cos(s.angle) * s.r;
  const y = Math.sin(s.angle) * s.r;
  const heading = s.angle + Math.PI / 2;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(heading);
  ctx.fillStyle = '#607d8b';
  ctx.beginPath();
  ctx.ellipse(0, 0, 26, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  // Dorsal fin
  ctx.beginPath();
  ctx.moveTo(-4, -7);
  ctx.lineTo(4, -7);
  ctx.lineTo(0, -18);
  ctx.closePath();
  ctx.fill();
  // Tail
  ctx.beginPath();
  ctx.moveTo(-24, 0);
  ctx.lineTo(-34, -8);
  ctx.lineTo(-34, 8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // Fin ripple when hunting
  if (s.hunting) {
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 34 + Math.sin(t * 6) * 4, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawPlayer(ctx, w, t) {
  const p = w.player;
  const bob = p.moving ? Math.sin(t * 10) * 2 : Math.sin(t * 2) * 0.8;
  ctx.save();
  ctx.translate(p.x, p.y + bob * 0.3);
  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(0, 12, 13, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body: torn white shirt, skin
  ctx.fillStyle = '#e8b98a';
  circle(ctx, 0, 0, 12);
  ctx.fillStyle = '#f5f5f0';
  ctx.beginPath();
  ctx.arc(0, 1, 12, 0, Math.PI);
  ctx.fill();
  // Head
  ctx.fillStyle = '#e8b98a';
  circle(ctx, 0, -16, 9);
  // Hair
  ctx.fillStyle = '#3e2723';
  ctx.beginPath();
  ctx.arc(0, -18, 9, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(-9, -18, 4, 8);
  ctx.fillRect(5, -18, 4, 8);
  // Facing tick (tool direction)
  const fx = Math.cos(p.facing);
  const fy = Math.sin(p.facing);
  ctx.strokeStyle = '#6d4c1f';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(fx * 12, fy * 12);
  ctx.lineTo(fx * 22, fy * 22);
  ctx.stroke();
  // Torch flame
  if (p.torchLit) {
    const fl = 1 + Math.sin(t * 11) * 0.2;
    ctx.fillStyle = '#ff9d00';
    ctx.beginPath();
    ctx.ellipse(fx * 24, fy * 24 - 4, 5 * fl, 8 * fl, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe14d';
    ctx.beginPath();
    ctx.ellipse(fx * 24, fy * 24 - 2, 2.5 * fl, 4.5 * fl, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Swing arc flash
  if (p.swingT > CONFIG.attackCooldown - 0.15) {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 34, p.facing - 0.9, p.facing + 0.9);
    ctx.stroke();
  }
  // Hurt flash
  if (p.hurtT > 0) {
    ctx.strokeStyle = 'rgba(255,0,0,0.7)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 20, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawBar(ctx, x, y, wpx, frac, color, label) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x - 2, y - 2, wpx + 4, 16);
  ctx.fillStyle = '#333';
  ctx.fillRect(x, y, wpx, 12);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, wpx * Math.max(0, Math.min(1, frac)), 12);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 4, y + 6);
}

export function render(ctx, w) {
  const t = w.time;
  const p = w.player;
  // Camera follows the player, clamped so the island stays framed.
  const cx = clamp(p.x - VIEW_W / 2, -CONFIG.worldRadius, CONFIG.worldRadius);
  const cy = clamp(p.y - VIEW_H / 2, -CONFIG.worldRadius, CONFIG.worldRadius);
  ctx.save();
  ctx.translate(-cx, -cy);

  // --- Sea ---
  const seaGrad = ctx.createRadialGradient(0, 0, CONFIG.islandRadius, 0, 0, CONFIG.worldRadius + 200);
  seaGrad.addColorStop(0, '#2fa8a0');
  seaGrad.addColorStop(0.45, '#1b7f9e');
  seaGrad.addColorStop(1, '#0d4f73');
  ctx.fillStyle = seaGrad;
  ctx.fillRect(cx - 40, cy - 40, VIEW_W + 80, VIEW_H + 80);

  // Animated wave rings in the sea.
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 5; i++) {
    const rr = CONFIG.islandRadius + 60 + i * 46 + ((t * 12 + i * 30) % 46);
    ctx.beginPath();
    ctx.arc(0, 0, rr, 0, Math.PI * 2);
    ctx.stroke();
  }

  // --- Island: sand ring + grass interior ---
  ctx.fillStyle = '#ecd28a';
  circle(ctx, 0, 0, CONFIG.islandRadius);
  ctx.fillStyle = '#7fbf5a';
  circle(ctx, 0, 0, CONFIG.islandRadius - 55);
  // Grass tufts
  ctx.fillStyle = '#6aa84f';
  for (let i = 0; i < 40; i++) {
    const a = (i * 2.39996) % (Math.PI * 2);
    const r = 60 + ((i * 97) % (CONFIG.islandRadius - 140));
    const gx = Math.cos(a) * r;
    const gy = Math.sin(a) * r;
    ctx.fillRect(gx, gy, 5, 2);
    ctx.fillRect(gx + 2, gy - 3, 2, 5);
  }
  // Tide line (wet sand)
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, CONFIG.islandRadius - 4 + Math.sin(t * 0.7) * 3, 0, Math.PI * 2);
  ctx.stroke();

  // --- Ground items ---
  for (const it of w.groundItems) {
    if (it.kind === 'coconut') {
      ctx.fillStyle = '#6d4c1f';
      circle(ctx, it.x, it.y, 7);
      ctx.fillStyle = '#8d6e63';
      circle(ctx, it.x - 2, it.y - 2, 2.5);
    } else if (it.kind === 'meat') {
      ctx.fillStyle = '#d84315';
      ctx.beginPath();
      ctx.ellipse(it.x, it.y, 10, 6, 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // --- Structures (sorted with entities by y for a top-down feel) ---
  const drawables = [];
  for (const s of w.structures) drawables.push({ y: s.y, fn: () => {
    if (s.kind === 'campfire') drawCampfire(ctx, s, t);
    else if (s.kind === 'catcher') drawCatcher(ctx, s);
    else if (s.kind === 'shelter') drawShelter(ctx, s);
  } });
  drawables.push({ y: w.raft.y, fn: () => drawRaft(ctx, w, t) });
  for (const palm of w.palms) drawables.push({ y: palm.y, fn: () => drawPalm(ctx, palm, t, palm.hits < palm.maxHits) });
  for (const rock of w.rocks) drawables.push({ y: rock.y, fn: () => drawRock(ctx, rock, rock.hits < rock.maxHits) });
  for (const bush of w.bushes) drawables.push({ y: bush.y, fn: () => drawBush(ctx, bush, bush.hits < bush.maxHits) });
  for (const c of w.crabs) drawables.push({ y: c.y, fn: () => drawCrab(ctx, c, t) });
  drawables.push({ y: p.y, fn: () => drawPlayer(ctx, w, t) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.fn();

  // Sharks (in the sea, drawn above water)
  for (const s of w.sharks) drawShark(ctx, s, t);

  // Fishing line
  if (w.fishing.active) {
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    const fx = p.x + (w.fishing.spotX - p.x) * 0.2;
    const fy = p.y + (w.fishing.spotY - p.y) * 0.2;
    ctx.lineTo(fx, fy);
    ctx.stroke();
    const biting = t >= 0 && w.time >= w.fishing.biteAt && w.time <= w.fishing.windowEnd;
    ctx.fillStyle = biting ? '#ff5252' : '#fff';
    ctx.beginPath();
    ctx.arc(fx, fy, biting ? 6 : 4, 0, Math.PI * 2);
    ctx.fill();
    if (biting) {
      ctx.fillStyle = '#ff5252';
      ctx.font = 'bold 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SPLASH!  E!', fx, fy - 22);
    }
  }

  // --- Night darkness + firelight ---
  const night = isNight(w);
  const frac = dayFrac(w);
  let darkness = 0;
  if (night) {
    const nt = (w.timeOfDay - CONFIG.dayLength) / CONFIG.nightLength;
    darkness = 0.55 * Math.sin(Math.min(1, nt * 3) * Math.PI * 0.5) * (nt > 0.85 ? (1 - nt) / 0.15 : 1);
    darkness = Math.max(0.12, Math.min(0.62, darkness));
  } else if (frac > 0.82) {
    darkness = lerp(0, 0.3, (frac - 0.82) / 0.18); // dusk
  } else if (frac < 0.06) {
    darkness = lerp(0.3, 0, frac / 0.06); // dawn
  }
  if (w.weather === 'cloudy') darkness = Math.max(darkness, 0.12);
  if (w.weather === 'storm') darkness = Math.max(darkness, 0.22);
  if (darkness > 0.01) {
    ctx.fillStyle = `rgba(6,12,38,${darkness})`;
    ctx.fillRect(cx - 40, cy - 40, VIEW_W + 80, VIEW_H + 80);
    // Firelight holes cut back into the dark.
    ctx.globalCompositeOperation = 'lighter';
    for (const f of litFires(w)) {
      const g = ctx.createRadialGradient(f.x, f.y, 10, f.x, f.y, f.r);
      g.addColorStop(0, 'rgba(255,170,60,0.55)');
      g.addColorStop(1, 'rgba(255,170,60,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  // --- Storm: rain + wind streaks ---
  if (w.weather === 'storm') {
    ctx.strokeStyle = 'rgba(180,210,255,0.5)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 60; i++) {
      const rx = cx + ((i * 173 + t * 520) % (VIEW_W + 60)) - 30;
      const ry = cy + ((i * 97 + t * 700) % (VIEW_H + 60)) - 30;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 8, ry + 16);
      ctx.stroke();
    }
  }
  // Clouds drift over the island on cloudy/storm days.
  if (w.weather !== 'clear') {
    ctx.fillStyle = w.weather === 'storm' ? 'rgba(40,50,70,0.35)' : 'rgba(255,255,255,0.25)';
    for (let i = 0; i < 4; i++) {
      const clx = cx + ((i * 331 + t * (w.weather === 'storm' ? 26 : 10)) % (VIEW_W + 300)) - 150;
      const cly = cy + 60 + i * 130;
      ctx.beginPath();
      ctx.ellipse(clx, cly, 120, 26, 0, 0, Math.PI * 2);
      ctx.ellipse(clx + 60, cly + 8, 80, 20, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();

  // --- HUD (screen space) ---
  if (w.status === 'playing' || w.status === 'paused') {
    drawHud(ctx, w);
  }
}

function drawHud(ctx, w) {
  const p = w.player;
  ctx.textBaseline = 'middle';
  // Top-left: vitals
  drawBar(ctx, 18, 18, 180, p.hp / 100, p.hp > 30 ? '#4caf50' : '#e53935', `HP ${Math.ceil(p.hp)}`);
  drawBar(ctx, 18, 40, 180, p.hunger / 100, '#ff9800', `FOOD ${Math.ceil(p.hunger)}`);
  drawBar(ctx, 18, 62, 180, p.thirst / 100, '#29b6f6', `WATER ${Math.ceil(p.thirst)}`);
  // Top-centre: day / time / weather
  const total = CONFIG.dayLength + CONFIG.nightLength;
  const clock = isNight(w) ? 'NIGHT' : 'DAY';
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(VIEW_W / 2 - 150, 12, 300, 30);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 16px sans-serif';
  ctx.textAlign = 'center';
  const weatherIcon = w.weather === 'storm' ? '⛈ STORM' : w.weather === 'cloudy' ? '☁ CLOUDY' : '☀ CLEAR';
  ctx.fillText(`Day ${w.day} · ${clock} ${weatherIcon}`, VIEW_W / 2, 28);
  // Day progress bar
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(VIEW_W / 2 - 150, 46, 300, 6);
  ctx.fillStyle = isNight(w) ? '#3f51b5' : '#ffca28';
  ctx.fillRect(VIEW_W / 2 - 150, 46, 300 * (w.timeOfDay / total), 6);
  // Top-right: inventory
  const inv = w.inv;
  const lines = [
    `🪵 Wood ${inv.wood} · 🪨 Stone ${inv.stone} · 🌿 Fibre ${inv.fibre}`,
    `🥥 Coconut ${inv.coconut} · 🐟 Fish ${inv.fish} · 🦀 Meat ${inv.meat}`,
    `💧 Catcher water ${Math.floor(catcherWaterOf(w))}`,
    p.hasRod ? '🎣 Rod ready' : '🎣 No rod (craft 2)',
    p.torchLit ? `🔥 Torch ${Math.ceil(p.torchFuel)}s` : '🔥 No torch (craft 3)',
  ];
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(VIEW_W - 336, 12, 324, 20 + lines.length * 20);
  ctx.fillStyle = '#fff';
  ctx.font = '14px sans-serif';
  ctx.textAlign = 'left';
  lines.forEach((ln, i) => ctx.fillText(ln, VIEW_W - 326, 28 + i * 20));
  // Raft progress
  const raft = w.raft;
  const stages = [raft.frame ? '✓' : '○', raft.sail ? '✓' : '○', raft.provisions ? '✓' : '○'];
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(VIEW_W - 336, 140, 324, 26);
  ctx.fillStyle = '#ffe082';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText(`⛵ RAFT  Frame ${stages[0]}  Sail ${stages[1]}  Food ${stages[2]}`, VIEW_W - 326, 154);
  // Score
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(18, 88, 180, 26);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText(`SCORE ${computeScoreOf(w)}`, 28, 102);
  // Crafting help (bottom-left)
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.fillRect(18, VIEW_H - 66, 470, 54);
  ctx.fillStyle = '#eee';
  ctx.font = '13px sans-serif';
  ctx.fillText('1 Campfire 5🪵3🪨   2 Rod 3🪵1🪨   3 Torch 2🪵   4 Catcher 4🪵2🪨   5 Shelter 8🪵4🪨', 28, VIEW_H - 50);
  ctx.fillText('6 Raft frame 8🪵   7 Sail 4🪵2🌿   8 Provisions 3🐟3🥥    E gather · SPACE fight · F eat/drink', 28, VIEW_H - 30);
  // Context hint
  const hint = contextHint(w);
  if (hint) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    const tw = ctx.measureText(hint).width;
    ctx.fillRect(VIEW_W / 2 - tw / 2 - 10, VIEW_H - 110, tw + 20, 26);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(hint, VIEW_W / 2, VIEW_H - 97);
  }
  // Messages (bottom-centre, above help)
  ctx.textAlign = 'center';
  ctx.font = '15px sans-serif';
  const recent = w.messages.slice(-3);
  recent.forEach((m, i) => {
    const age = w.time - m.t;
    if (age > 5) return;
    ctx.globalAlpha = age > 4 ? 5 - age : 1;
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = 'rgba(0,0,0,0.8)';
    ctx.lineWidth = 3;
    ctx.strokeText(m.text, VIEW_W / 2, VIEW_H - 140 - (recent.length - 1 - i) * 22);
    ctx.fillText(m.text, VIEW_W / 2, VIEW_H - 140 - (recent.length - 1 - i) * 22);
    ctx.globalAlpha = 1;
  });
  // Warnings
  if (isNight(w) && !nearWarmth(w, p.x, p.y)) {
    ctx.fillStyle = '#ff8a80';
    ctx.font = 'bold 17px sans-serif';
    ctx.fillText('🥶 COLD! Get to firelight, a torch or shelter!', VIEW_W / 2, 84);
  }
  if (w.weather === 'storm' && p.hp < 100) {
    ctx.fillStyle = '#b3e5fc';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText('⛈ Storm — shelter keeps you warm; rain fills the catcher', VIEW_W / 2, 106);
  }
  if (p.deepWater) {
    ctx.fillStyle = '#ff8a80';
    ctx.font = 'bold 17px sans-serif';
    ctx.fillText('🦈 SHARKS! Get back to shore!', VIEW_W / 2, 84);
  }
}

function catcherWaterOf(w) {
  let total = 0;
  for (const s of w.structures) if (s.kind === 'catcher') total += s.water || 0;
  return total;
}

function computeScoreOf(w) {
  // Live score without the win bonus (added at win time).
  return (
    w.stats.daysSurvived * CONFIG.scorePerDay +
    w.stats.crabsKilled * CONFIG.scorePerCrab +
    w.stats.fishCaught * CONFIG.scorePerFish +
    w.stats.gathered * CONFIG.scorePerGather
  );
}

function contextHint(w) {
  const p = w.player;
  if (w.fishing.active) return 'Fishing… wait for the splash, then press E!';
  // Nearest interactable
  let best = null;
  let bd = Infinity;
  const consider = (list, label) => {
    for (const e of list) {
      if (e.hits <= 0) continue;
      const d = dist(p.x, p.y, e.x, e.y);
      if (d < bd) { bd = d; best = label; }
    }
  };
  consider(w.palms, 'Press E to chop the palm');
  consider(w.rocks, 'Press E to mine the rock');
  consider(w.bushes, 'Press E to strip the bush');
  for (const it of w.groundItems) {
    const d = dist(p.x, p.y, it.x, it.y);
    if (d < bd) { bd = d; best = it.kind === 'coconut' ? 'Press E to pick up the coconut' : 'Press E to pick up the crab meat'; }
  }
  if (bd <= CONFIG.gatherRange) return best;
  if (p.hasRod && Math.hypot(p.x, p.y) > CONFIG.islandRadius - CONFIG.shoreFishRange) {
    return 'Press E to cast your line';
  }
  if (dist(p.x, p.y, w.raft.x, w.raft.y) <= 140) {
    if (!w.raft.frame) return 'Press 6 to build the raft frame (8 wood)';
    if (!w.raft.sail) return 'Press 7 to rig the sail (4 wood, 2 fibre)';
    if (!w.raft.provisions) return 'Press 8 to load provisions (3 fish, 3 coconuts)';
    return 'Raft ready — survive until dawn to sail away!';
  }
  return null;
}

// ---- Screens ----------------------------------------------------------------

export function drawTitle(ctx, w, best) {
  ctx.fillStyle = 'rgba(4,20,40,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe082';
  ctx.font = 'bold 84px Georgia, serif';
  ctx.fillText('TIDEBOUND', VIEW_W / 2, 190);
  ctx.fillStyle = '#fff';
  ctx.font = '26px Georgia, serif';
  ctx.fillText('A tropical-island castaway survival', VIEW_W / 2, 240);
  ctx.font = '17px sans-serif';
  ctx.fillStyle = '#e0f2f1';
  const lines = [
    'Washed ashore with nothing. Gather wood, stone, coconuts and fibre.',
    'Fish at the shore, catch the rain, keep a fire burning through the night.',
    'Crabs hunt after dark. Sharks own the deep water.',
    'Build a raft — frame, sail, provisions — and sail away at dawn.',
  ];
  lines.forEach((ln, i) => ctx.fillText(ln, VIEW_W / 2, 300 + i * 28));
  ctx.fillStyle = '#ffe082';
  ctx.font = 'bold 19px sans-serif';
  ctx.fillText('WASD / Arrows move · E gather & fish · SPACE fight · F eat & drink', VIEW_W / 2, 450);
  ctx.fillText('1–8 craft · P pause · M mute · R restart', VIEW_W / 2, 480);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('— Press ENTER or tap to begin —', VIEW_W / 2, 540);
  if (best > 0) {
    ctx.fillStyle = '#b2dfdb';
    ctx.font = '16px sans-serif';
    ctx.fillText(`Best score: ${best}`, VIEW_W / 2, 580);
  }
}

export function drawPause(ctx) {
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 56px Georgia, serif';
  ctx.fillText('PAUSED', VIEW_W / 2, 330);
  ctx.font = '20px sans-serif';
  ctx.fillText('Press P to resume · R to restart', VIEW_W / 2, 380);
}

export function drawGameOver(ctx, w, best) {
  ctx.fillStyle = 'rgba(30,0,0,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff8a80';
  ctx.font = 'bold 64px Georgia, serif';
  ctx.fillText('THE TIDE TOOK YOU', VIEW_W / 2, 280);
  ctx.fillStyle = '#fff';
  ctx.font = '22px sans-serif';
  ctx.fillText(`You survived ${w.stats.daysSurvived} day${w.stats.daysSurvived === 1 ? '' : 's'} · Score ${w.score}`, VIEW_W / 2, 340);
  ctx.fillText(`Best score: ${Math.max(best, w.score)}`, VIEW_W / 2, 376);
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('Press R to try again', VIEW_W / 2, 440);
}

export function drawWin(ctx, w, best) {
  ctx.fillStyle = 'rgba(4,30,40,0.6)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe082';
  ctx.font = 'bold 68px Georgia, serif';
  ctx.fillText('SAILED HOME AT DAWN!', VIEW_W / 2, 270);
  ctx.fillStyle = '#fff';
  ctx.font = '22px sans-serif';
  ctx.fillText(`Days survived: ${w.stats.daysSurvived} · Crabs beaten: ${w.stats.crabsKilled} · Fish caught: ${w.stats.fishCaught}`, VIEW_W / 2, 330);
  ctx.fillText(`Score ${w.score}  (+2000 rescue bonus)`, VIEW_W / 2, 366);
  ctx.fillText(`Best score: ${Math.max(best, w.score)}`, VIEW_W / 2, 402);
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('Press R to play again', VIEW_W / 2, 460);
}

export { VIEW_W, VIEW_H };
