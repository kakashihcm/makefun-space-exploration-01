// Canvas rendering: parallax starfield, nebulae, planets with terminators and rings,
// the survey ship with its engine trail, and the full-screen star chart.
// Everything is drawn procedurally — no image assets, so the game is one offline folder.

import { PLANET_TYPES, WORLD_RADIUS, makeRng } from './world.js';
import { fuelRange } from './ship.js';

export const VIEW_W = 1280;
export const VIEW_H = 800;

const starLayers = [0.12, 0.3, 0.55].map((parallax, layer) => {
  const rng = makeRng(9000 + layer * 7717);
  const stars = [];
  for (let i = 0; i < 260; i++) {
    stars.push({
      x: rng() * 2400 - 1200, y: rng() * 1600 - 800,
      r: 0.6 + rng() * (layer + 1) * 0.8,
      tw: rng() * Math.PI * 2,
      warm: rng() < 0.22,
    });
  }
  return { parallax, stars };
});

function wrap(value, size) {
  return ((value % size) + size) % size;
}

export function drawStarfield(ctx, camera, time) {
  const sky = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, 120, VIEW_W / 2, VIEW_H / 2, 980);
  sky.addColorStop(0, '#0a1230');
  sky.addColorStop(0.55, '#060b22');
  sky.addColorStop(1, '#02040e');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  for (const layer of starLayers) {
    for (const star of layer.stars) {
      const x = wrap(star.x - camera.x * layer.parallax, 2400) - 560;
      const y = wrap(star.y - camera.y * layer.parallax, 1600) - 400;
      const twinkle = 0.65 + 0.35 * Math.sin(time * 1.7 + star.tw);
      ctx.globalAlpha = twinkle;
      ctx.fillStyle = star.warm ? '#ffe3b3' : '#cfe2ff';
      ctx.beginPath();
      ctx.arc(x, y, star.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function drawNebula(ctx, hazard, camera) {
  const x = hazard.x - camera.x + VIEW_W / 2;
  const y = hazard.y - camera.y + VIEW_H / 2;
  if (x < -hazard.radius * 1.6 || x > VIEW_W + hazard.radius * 1.6) return;
  if (y < -hazard.radius * 1.6 || y > VIEW_H + hazard.radius * 1.6) return;
  const rng = makeRng(hazard.seed);
  for (let i = 0; i < 9; i++) {
    const ox = (rng() - 0.5) * hazard.radius * 1.1;
    const oy = (rng() - 0.5) * hazard.radius * 0.8;
    const r = hazard.radius * (0.34 + rng() * 0.4);
    const cloud = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
    cloud.addColorStop(0, `hsla(${hazard.hue + i * 9}, 85%, 62%, 0.20)`);
    cloud.addColorStop(0.6, `hsla(${hazard.hue + i * 9}, 80%, 48%, 0.10)`);
    cloud.addColorStop(1, 'transparent');
    ctx.fillStyle = cloud;
    ctx.beginPath();
    ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawAsteroidField(ctx, hazard, camera, time) {
  const rng = makeRng(hazard.seed);
  for (let i = 0; i < 90; i++) {
    const angle = rng() * Math.PI * 2;
    const dist = Math.sqrt(rng()) * hazard.radius;
    const x = hazard.x + Math.cos(angle) * dist - camera.x + VIEW_W / 2;
    const y = hazard.y + Math.sin(angle) * dist - camera.y + VIEW_H / 2;
    if (x < -30 || x > VIEW_W + 30 || y < -30 || y > VIEW_H + 30) continue;
    const r = 3 + rng() * 11;
    const spin = rng() * Math.PI * 2 + time * (rng() - 0.5) * 0.25;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(spin);
    ctx.fillStyle = `hsl(${28 + rng() * 18}, ${14 + rng() * 16}%, ${30 + rng() * 22}%)`;
    ctx.beginPath();
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2;
      const rr = r * (0.72 + rng() * 0.45);
      if (k === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

export function drawHazards(ctx, world, camera, time) {
  for (const hazard of world.hazards) {
    if (hazard.kind === 'nebula') drawNebula(ctx, hazard, camera);
  }
  for (const hazard of world.hazards) {
    if (hazard.kind === 'asteroids') drawAsteroidField(ctx, hazard, camera, time);
  }
}

function drawPlanetBody(ctx, body, x, y) {
  const type = PLANET_TYPES[body.type];
  const r = body.radius;
  const rng = makeRng(body.seed);

  // Atmosphere glow.
  const glow = ctx.createRadialGradient(x, y, r * 0.8, x, y, r * 1.55);
  glow.addColorStop(0, `hsla(${type.hue}, 90%, 65%, 0.35)`);
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, r * 1.55, 0, Math.PI * 2);
  ctx.fill();

  // Sphere with a lit limb and a dark terminator.
  const sphere = ctx.createRadialGradient(x - r * 0.45, y - r * 0.45, r * 0.1, x, y, r * 1.15);
  sphere.addColorStop(0, `hsl(${type.hue}, 78%, 76%)`);
  sphere.addColorStop(0.45, `hsl(${type.hue}, 72%, 52%)`);
  sphere.addColorStop(0.8, `hsl(${type.hue}, 70%, 30%)`);
  sphere.addColorStop(1, `hsl(${type.hue}, 65%, 14%)`);
  ctx.fillStyle = sphere;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();

  // Surface detail clipped to the disc: bands for gas giants, continents and craters elsewhere.
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  if (body.type === 'gas') {
    for (let i = 0; i < 7; i++) {
      const bandY = y - r + (i / 7) * r * 2 + rng() * 6;
      ctx.fillStyle = `hsla(${type.hue + (rng() * 36 - 18)}, 80%, ${42 + rng() * 30}%, 0.5)`;
      ctx.fillRect(x - r, bandY, r * 2, r * (0.14 + rng() * 0.16));
    }
    ctx.fillStyle = 'hsla(12, 85%, 58%, 0.75)';
    ctx.beginPath();
    ctx.ellipse(x + r * 0.32, y + r * 0.22, r * 0.3, r * 0.17, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    for (let i = 0; i < 16; i++) {
      const px = x + (rng() - 0.5) * r * 1.7;
      const py = y + (rng() - 0.5) * r * 1.7;
      const pr = r * (0.08 + rng() * 0.3);
      ctx.fillStyle = `hsla(${type.hue + (rng() * 50 - 25)}, 70%, ${34 + rng() * 34}%, 0.55)`;
      ctx.beginPath();
      ctx.ellipse(px, py, pr, pr * (0.5 + rng() * 0.6), rng() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    if (body.type === 'ocean' || body.type === 'ice') {
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.ellipse(x, y - r * 0.92, r * 0.55, r * 0.18, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Night side.
  const night = ctx.createLinearGradient(x - r, y, x + r, y);
  night.addColorStop(0.45, 'rgba(2,4,16,0)');
  night.addColorStop(1, 'rgba(2,4,16,0.78)');
  ctx.fillStyle = night;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();

  if (body.ringed) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.32);
    for (const [scale, alpha, width] of [[1.45, 0.5, 7], [1.68, 0.35, 5], [1.92, 0.22, 4]]) {
      ctx.strokeStyle = `hsla(${type.hue + 20}, 75%, 78%, ${alpha})`;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * scale, r * scale * 0.34, 0, Math.PI * 0.08, Math.PI * 0.92);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, 0, r * scale, r * scale * 0.34, 0, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawStation(ctx, body, x, y, time) {
  const r = body.radius;
  ctx.save();
  ctx.translate(x, y);
  // Docking ring with spokes, slowly rotating.
  ctx.rotate(time * 0.08 + body.seed % 6);
  ctx.strokeStyle = '#9fd8ff';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 3;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = '#e8f6ff';
  ctx.beginPath();
  ctx.arc(x, y, 9, 0, Math.PI * 2);
  ctx.fill();
  const blink = Math.sin(time * 3.2 + body.seed) > 0.2;
  ctx.fillStyle = blink ? '#7dffb0' : '#1d5c3a';
  ctx.beginPath();
  ctx.arc(x, y - r, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y + r, 4, 0, Math.PI * 2);
  ctx.fill();
}

function drawWonder(ctx, body, x, y, time) {
  const r = body.radius;
  const pulse = 0.75 + 0.25 * Math.sin(time * 1.6 + body.wonderIndex);
  const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 2.6 * pulse);
  glow.addColorStop(0, 'rgba(255, 170, 245, 0.5)');
  glow.addColorStop(0.5, 'rgba(190, 90, 255, 0.18)');
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, r * 2.6 * pulse, 0, Math.PI * 2);
  ctx.fill();

  // A crystalline shard cluster turning slowly — no two wonders share a silhouette.
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(time * 0.12 + body.wonderIndex * 0.9);
  const rng = makeRng(body.seed);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + rng() * 0.4;
    const len = r * (0.7 + rng() * 0.9);
    const wdt = r * (0.16 + rng() * 0.14);
    ctx.save();
    ctx.rotate(a);
    const shard = ctx.createLinearGradient(0, 0, len, 0);
    shard.addColorStop(0, 'rgba(255, 214, 250, 0.95)');
    shard.addColorStop(1, 'rgba(150, 70, 230, 0.25)');
    ctx.fillStyle = shard;
    ctx.beginPath();
    ctx.moveTo(0, -wdt);
    ctx.lineTo(len, 0);
    ctx.lineTo(0, wdt);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x, y, 7, 0, Math.PI * 2);
  ctx.fill();
}

function drawBeacon(ctx, body, x, y, time) {
  const beam = ctx.createLinearGradient(x, y - 340, x, y + 340);
  beam.addColorStop(0, 'transparent');
  beam.addColorStop(0.5, 'rgba(255, 230, 150, 0.55)');
  beam.addColorStop(1, 'transparent');
  ctx.fillStyle = beam;
  ctx.fillRect(x - 5, y - 340, 10, 680);
  const glow = ctx.createRadialGradient(x, y, 0, x, y, 130);
  glow.addColorStop(0, 'rgba(255, 240, 190, 0.9)');
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, 130, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(time * 0.4);
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const rr = i % 2 === 0 ? 34 : 13;
    if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawBodyLabel(ctx, body, x, y) {
  const label = body.kind === 'planet'
    ? body.name + ' · ' + PLANET_TYPES[body.type].label
    : body.name;
  ctx.font = '600 13px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  const w = ctx.measureText(label).width + 18;
  ctx.fillStyle = 'rgba(6, 12, 30, 0.72)';
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y + body.radius + 12, w, 22, 11);
  ctx.fill();
  ctx.fillStyle = body.kind === 'wonder' ? '#ffd2f2' : '#dfe9ff';
  ctx.fillText(label, x, y + body.radius + 27);
}

export function drawBodies(ctx, world, camera, time, ship) {
  for (const system of world.systems) {
    const x = system.x - camera.x + VIEW_W / 2;
    const y = system.y - camera.y + VIEW_H / 2;
    if (x < -80 || x > VIEW_W + 80 || y < -80 || y > VIEW_H + 80) continue;
    const glow = ctx.createRadialGradient(x, y, 0, x, y, 54);
    glow.addColorStop(0, `hsla(${system.starHue}, 95%, 78%, 0.85)`);
    glow.addColorStop(0.25, `hsla(${system.starHue}, 90%, 60%, 0.3)`);
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, 54, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff6dd';
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const body of world.bodies) {
    const x = body.x - camera.x + VIEW_W / 2;
    const y = body.y - camera.y + VIEW_H / 2;
    const margin = body.radius * 2.8 + 60;
    if (x < -margin || x > VIEW_W + margin || y < -margin || y > VIEW_H + margin) continue;
    if (body.kind === 'planet') drawPlanetBody(ctx, body, x, y);
    else if (body.kind === 'station') drawStation(ctx, body, x, y, time);
    else if (body.kind === 'wonder') drawWonder(ctx, body, x, y, time);
    else if (body.kind === 'beacon') drawBeacon(ctx, body, x, y, time);
    const near = Math.hypot(body.x - ship.x, body.y - ship.y) < 900;
    if (body.charted || near) drawBodyLabel(ctx, body, x, y);
  }
}

export function drawShip(ctx, ship, camera, time) {
  // Engine trail first, under the hull.
  for (const p of ship.trail) {
    const x = p.x - camera.x + VIEW_W / 2;
    const y = p.y - camera.y + VIEW_H / 2;
    const alpha = Math.max(0, p.life / 0.55);
    ctx.fillStyle = p.boost
      ? `rgba(140, 220, 255, ${alpha * 0.85})`
      : `rgba(255, 176, 84, ${alpha * 0.8})`;
    ctx.beginPath();
    ctx.arc(x, y, 2 + alpha * (p.boost ? 6 : 4), 0, Math.PI * 2);
    ctx.fill();
  }

  const x = ship.x - camera.x + VIEW_W / 2;
  const y = ship.y - camera.y + VIEW_H / 2;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ship.angle);

  if (ship.thrusting) {
    const flame = (ship.boosting ? 44 : 28) + Math.sin(time * 42) * 6;
    const fire = ctx.createLinearGradient(-14, 0, -14 - flame, 0);
    fire.addColorStop(0, ship.boosting ? 'rgba(190,240,255,0.95)' : 'rgba(255,230,160,0.95)');
    fire.addColorStop(0.5, ship.boosting ? 'rgba(90,180,255,0.6)' : 'rgba(255,140,60,0.65)');
    fire.addColorStop(1, 'transparent');
    ctx.fillStyle = fire;
    ctx.beginPath();
    ctx.moveTo(-13, -6);
    ctx.lineTo(-14 - flame, 0);
    ctx.lineTo(-13, 6);
    ctx.closePath();
    ctx.fill();
  }

  // Hull: a swept survey dart with wing pods and a glass canopy.
  const hull = ctx.createLinearGradient(0, -16, 0, 16);
  hull.addColorStop(0, '#f2f7ff');
  hull.addColorStop(0.5, '#a9c4e8');
  hull.addColorStop(1, '#5d7cae');
  ctx.fillStyle = hull;
  ctx.beginPath();
  ctx.moveTo(24, 0);
  ctx.lineTo(2, -7);
  ctx.lineTo(-16, -17);
  ctx.lineTo(-11, -5);
  ctx.lineTo(-15, 0);
  ctx.lineTo(-11, 5);
  ctx.lineTo(-16, 17);
  ctx.lineTo(2, 7);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(20, 40, 80, 0.65)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.fillStyle = '#ffb347';
  ctx.fillRect(-14, -17, 7, 5);
  ctx.fillRect(-14, 12, 7, 5);

  const canopy = ctx.createRadialGradient(9, -3, 1, 7, 0, 10);
  canopy.addColorStop(0, '#d8f4ff');
  canopy.addColorStop(1, '#1d5f9e');
  ctx.fillStyle = canopy;
  ctx.beginPath();
  ctx.ellipse(8, 0, 9, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  const blink = Math.sin(time * 4) > 0;
  ctx.fillStyle = blink ? '#ff6b6b' : '#7a2424';
  ctx.beginPath();
  ctx.arc(-15, -15, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = blink ? '#69ffb4' : '#1d6b45';
  ctx.beginPath();
  ctx.arc(-15, 15, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Velocity vector: drift you can see, so braking is a readable decision.
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > 26) {
    const vx = x + ship.vx * 0.55;
    const vy = y + ship.vy * 0.55;
    ctx.strokeStyle = 'rgba(140, 220, 255, 0.55)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 6]);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(vx, vy);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

export function drawScanPulse(ctx, pulse, camera) {
  if (!pulse) return;
  const x = pulse.x - camera.x + VIEW_W / 2;
  const y = pulse.y - camera.y + VIEW_H / 2;
  const t = pulse.age / pulse.duration;
  ctx.strokeStyle = `rgba(120, 230, 255, ${0.85 * (1 - t)})`;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x, y, pulse.range * t, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = `rgba(120, 230, 255, ${0.4 * (1 - t)})`;
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(x, y, pulse.range * t * 0.92, 0, Math.PI * 2);
  ctx.stroke();
}

// Edge markers for charted wonders and the nearest station: exploration needs a compass.
export function drawEdgeMarkers(ctx, world, ship, camera) {
  const targets = world.wonders.filter((w) => w.charted);
  let nearestStation = null;
  let nearestDist = Infinity;
  for (const body of world.bodies) {
    if (body.kind !== 'station' || !body.charted) continue;
    const d = Math.hypot(body.x - ship.x, body.y - ship.y);
    if (d < nearestDist) { nearestDist = d; nearestStation = body; }
  }
  if (nearestStation && nearestDist > 700) targets.push(nearestStation);

  for (const target of targets) {
    const dx = target.x - ship.x;
    const dy = target.y - ship.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 620) continue;
    const angle = Math.atan2(dy, dx);
    const ex = VIEW_W / 2 + Math.cos(angle) * (VIEW_W / 2 - 64);
    const ey = VIEW_H / 2 + Math.sin(angle) * (VIEW_H / 2 - 84);
    ctx.save();
    ctx.translate(ex, ey);
    ctx.rotate(angle);
    ctx.fillStyle = target.kind === 'wonder' ? '#ffb8ef' : '#7dffb0';
    ctx.beginPath();
    ctx.moveTo(13, 0);
    ctx.lineTo(-8, -8);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-8, 8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.font = '600 11px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(223, 233, 255, 0.9)';
    ctx.fillText(target.name + ' · ' + Math.round(dist), ex, ey + 26);
  }
}

// The star chart: explored systems lit, the rim dark, a fuel-range ring around the ship.
export function drawStarChart(ctx, world, ship, time) {
  ctx.fillStyle = 'rgba(3, 6, 18, 0.94)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const scale = 340 / (WORLD_RADIUS + 900);
  const cx = VIEW_W / 2 - 90;
  const cy = VIEW_H / 2 + 16;
  const px = (wx) => cx + wx * scale;
  const py = (wy) => cy + wy * scale;

  ctx.strokeStyle = 'rgba(120, 170, 255, 0.16)';
  ctx.lineWidth = 1;
  for (const ringR of [1500, 3000, 4500, WORLD_RADIUS]) {
    ctx.beginPath();
    ctx.arc(cx, cy, ringR * scale, 0, Math.PI * 2);
    ctx.stroke();
  }

  for (const hazard of world.hazards) {
    ctx.fillStyle = hazard.kind === 'nebula'
      ? `hsla(${hazard.hue}, 85%, 62%, 0.13)`
      : 'rgba(214, 164, 110, 0.16)';
    ctx.beginPath();
    ctx.arc(px(hazard.x), py(hazard.y), hazard.radius * scale, 0, Math.PI * 2);
    ctx.fill();
  }

  // Route line home, so the way back is always readable.
  ctx.strokeStyle = 'rgba(255, 215, 110, 0.5)';
  ctx.setLineDash([6, 7]);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(px(ship.x), py(ship.y));
  ctx.lineTo(px(0), py(0));
  ctx.stroke();
  ctx.setLineDash([]);

  // Fuel range ring: how far the tanks can still take you.
  ctx.strokeStyle = 'rgba(255, 179, 71, 0.75)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(px(ship.x), py(ship.y), fuelRange(ship) * scale, 0, Math.PI * 2);
  ctx.stroke();

  for (const system of world.systems) {
    const x = px(system.x);
    const y = py(system.y);
    if (system.known) {
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '600 11px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(223, 233, 255, 0.92)';
      ctx.fillText(system.name, x + 8, y + 4);
    } else {
      ctx.fillStyle = 'rgba(150, 180, 230, 0.4)';
      ctx.beginPath();
      ctx.arc(x, y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  for (const body of world.bodies) {
    if (!body.charted) continue;
    const x = px(body.x);
    const y = py(body.y);
    if (body.kind === 'station') {
      ctx.fillStyle = '#7dffb0';
      ctx.fillRect(x - 3.5, y - 3.5, 7, 7);
    } else if (body.kind === 'wonder') {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(time * 0.8);
      ctx.fillStyle = '#ffb8ef';
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const rr = i % 2 === 0 ? 9 : 3.6;
        if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.font = '700 12px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffd2f2';
      ctx.fillText(body.name, x + 12, y + 4);
    } else if (body.kind === 'beacon') {
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath();
      ctx.arc(x, y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '700 12px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('THE BEACON', x + 11, y + 4);
    }
  }

  // Ship marker with heading.
  ctx.save();
  ctx.translate(px(ship.x), py(ship.y));
  ctx.rotate(ship.angle);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(11, 0);
  ctx.lineTo(-8, -6);
  ctx.lineTo(-5, 0);
  ctx.lineTo(-8, 6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.font = '800 24px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('STAR CHART', 36, 106);
  ctx.font = '13px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = '#9db8e8';
  ctx.fillText('Gold ring = fuel range · dashed line = way home · M to return to flight', 36, 130);
  const charted = world.systems.filter((s) => s.known).length;
  ctx.fillText(
    'Systems charted ' + charted + ' / ' + world.systems.length +
    ' · Wonders ' + world.wonders.filter((w) => w.charted).length + ' / 7',
    36, 152,
  );
}
