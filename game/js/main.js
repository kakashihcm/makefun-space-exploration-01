// Starward Cartographer: chart the seven wonders, then reach the Beacon.
// Flight, scanning, docking and the survey economy live here; rendering, world
// generation, ship physics, audio and HUD each have their own module.

import { generateGalaxy, nearestBody, hazardAt, PLANET_TYPES } from './world.js';
import { makeShip, updateShip, shipSpeed, UPGRADES, applyUpgrade } from './ship.js';
import {
  VIEW_W, VIEW_H, drawStarfield, drawHazards, drawBodies,
  drawShip, drawScanPulse, drawEdgeMarkers, drawLocalChart, drawStarChart,
} from './render.js';
import {
  refreshGauges, addLogEntry, showBanner, hideBanner,
  showDock, hideDock, showOverlay, hideOverlay,
} from './ui.js';
import {
  playScanPing, playDiscoveryChime, playDockClunk, playAlarm, setEngineHum,
} from './audio.js';

const params = new URLSearchParams(location.search);
const SEED = Number(params.get('seed') || 7);
const SHOT = params.get('shot');

const canvas = document.getElementById('view');
const ctx = canvas.getContext('2d');

const world = generateGalaxy(SEED);
const ship = makeShip();
const keys = { thrust: false, brake: false, left: false, right: false, boost: false };

let mode = 'flight'; // flight | chart | docked | over
let dockedAt = null;
let scanPulse = null;
let scanCooldown = 0;
let alarmCooldown = 0;
let elapsed = 0;
let started = false;

function wondersCharted() {
  return world.wonders.filter((w) => w.charted).length;
}

function systemsKnown() {
  return world.systems.filter((s) => s.known).length;
}

function refreshHud() {
  refreshGauges(ship, wondersCharted(), systemsKnown(), world.systems.length);
}

function chartBody(body, viaScan) {
  if (body.charted) return false;
  body.charted = true;
  const system = world.systems[body.systemId];
  if (system && !system.known) {
    system.known = true;
    addLogEntry('system', system.name + ' system', 'entered on the chart');
  }
  if (body.kind === 'planet') {
    const type = PLANET_TYPES[body.type];
    ship.data += type.data;
    addLogEntry('planet', body.name, type.label.toLowerCase() + ', ' + type.blurb + ' · +' + type.data + ' data');
    playDiscoveryChime(false);
  } else if (body.kind === 'station') {
    addLogEntry('station', body.name, 'fuel, repairs and upgrades · press F to dock');
    playDiscoveryChime(false);
  } else if (body.kind === 'wonder') {
    ship.data += 40;
    addLogEntry('wonder', body.name, body.note + ' · +40 data');
    showBanner(
      'WONDER CHARTED · ' + wondersCharted() + ' OF 7',
      body.name,
      body.note + ' · +40 survey data',
    );
    playDiscoveryChime(true);
    if (wondersCharted() === 7) {
      world.beacon.charted = true;
      addLogEntry('beacon', 'The Beacon', 'its light is on the chart now — fly home by it');
    }
  } else if (body.kind === 'beacon') {
    addLogEntry('beacon', 'The Beacon', 'the survey ends where the light begins');
  }
  refreshHud();
  return true;
}

function fireScan() {
  if (scanCooldown > 0 || mode !== 'flight') return;
  const inNebula = hazardAt(world, ship.x, ship.y)?.kind === 'nebula';
  const range = ship.scannerRange * (inNebula ? 0.5 : 1);
  scanPulse = { x: ship.x, y: ship.y, range, age: 0, duration: 0.9 };
  scanCooldown = 2.4;
  playScanPing();
  let found = 0;
  for (const body of world.bodies) {
    if (Math.hypot(body.x - ship.x, body.y - ship.y) < range) {
      if (chartBody(body, true)) found++;
    }
  }
  for (const system of world.systems) {
    if (!system.known && Math.hypot(system.x - ship.x, system.y - ship.y) < range) {
      system.known = true;
      addLogEntry('system', system.name + ' system', 'a new star on the chart');
      found++;
    }
  }
  if (found === 0) addLogEntry('system', 'Scan clear', 'nothing new within ' + Math.round(range) + ' units');
}

function dockRows() {
  return UPGRADES.map((upgrade) => {
    if (upgrade.id === 'fuel') {
      const missing = Math.ceil(ship.fuelMax - ship.fuel);
      return {
        ...upgrade,
        detail: missing > 0 ? 'fill ' + missing + ' fuel' : 'tanks already full',
        priceLabel: missing > 0 ? missing + ' ◈' : '—',
        affordable: missing > 0 && ship.credits >= missing,
        cost: missing,
      };
    }
    if (upgrade.id === 'repair') {
      const missing = Math.ceil(ship.hullMax - ship.hull);
      return {
        ...upgrade,
        detail: missing > 0 ? 'repair ' + missing + ' hull' : 'hull already sound',
        priceLabel: missing > 0 ? missing + ' ◈' : '—',
        affordable: missing > 0 && ship.credits >= missing,
        cost: missing,
      };
    }
    // A fitted upgrade stays fitted: the row says so instead of selling it twice.
    const fitted =
      (upgrade.id === 'tank' && ship.fuelMax > 100) ||
      (upgrade.id === 'scanner' && ship.scannerRange > 1150) ||
      (upgrade.id === 'engine' && ship.engineLevel > 1);
    if (fitted) {
      return {
        ...upgrade,
        detail: 'fitted · ' + upgrade.detail,
        priceLabel: '✓ fitted',
        affordable: false,
        fitted: true,
        cost: 0,
      };
    }
    return {
      ...upgrade,
      priceLabel: upgrade.price + ' ◈',
      affordable: ship.credits >= upgrade.price,
      cost: upgrade.price,
    };
  });
}

function openDock(body) {
  mode = 'docked';
  dockedAt = body;
  ship.vx = 0;
  ship.vy = 0;
  // Survey data sells itself the moment you dock: exploration pays for the next leg.
  if (ship.data > 0) {
    const payout = Math.floor(ship.data * 1.6);
    ship.credits += payout;
    addLogEntry('station', body.name, 'sold ' + Math.floor(ship.data) + ' survey data for ' + payout + ' credits');
    ship.data = 0;
  }
  playDockClunk();
  showDock(body.name, dockRows());
  refreshHud();
}

function closeDock() {
  mode = 'flight';
  dockedAt = null;
  hideDock();
}

function buyUpgrade(index) {
  const row = dockRows()[index];
  if (!row || !row.affordable) { playAlarm(); return; }
  ship.credits -= row.cost;
  if (row.id === 'fuel') ship.fuel = ship.fuelMax;
  else if (row.id === 'repair') ship.hull = ship.hullMax;
  else applyUpgrade(ship, row.id);
  addLogEntry('station', dockedAt.name, row.name + ' fitted for ' + row.cost + ' credits');
  playDiscoveryChime(false);
  showDock(dockedAt.name, dockRows());
  refreshHud();
}

function tryDock() {
  if (mode === 'docked') { closeDock(); return; }
  if (mode !== 'flight') return;
  const { body, distance } = nearestBody(world, ship.x, ship.y, ['station', 'planet']);
  if (!body || distance > 90) return;
  if (shipSpeed(ship) > 130) {
    addLogEntry('hazard', 'Too fast to dock', 'brake below 130 before approaching ' + body.name);
    playAlarm();
    return;
  }
  chartBody(body, false);
  if (body.kind === 'station') openDock(body);
  else {
    // Landing on a planet: a quiet survey stop that tops up data, not fuel.
    ship.data += 6;
    addLogEntry('planet', body.name, 'surface survey complete · +6 data');
    playDockClunk();
    refreshHud();
  }
}

function endSurvey(won, reason) {
  mode = 'over';
  setEngineHum(false, false);
  const minutes = Math.floor(elapsed / 60);
  const seconds = Math.floor(elapsed % 60);
  showOverlay(
    won ? 'THE ATLAS IS COMPLETE' : 'SURVEY LOST',
    reason + ' Wonders charted: ' + wondersCharted() + ' / 7. Systems known: ' +
      world.systems.filter((s) => s.known).length + ' / ' + world.systems.length +
      '. Time aloft: ' + minutes + 'm ' + seconds + 's. Credits left: ' + Math.floor(ship.credits) + '.',
    'Chart a new galaxy',
    () => location.reload(),
  );
}

function checkEndConditions() {
  const beaconDist = Math.hypot(world.beacon.x - ship.x, world.beacon.y - ship.y);
  if (wondersCharted() === 7 && beaconDist < 170) {
    endSurvey(true, 'You reached the Beacon with all seven wonders in the atlas.');
    return;
  }
  if (ship.hull <= 0) {
    endSurvey(false, 'The hull gave out among the rocks.');
    return;
  }
  if (ship.fuel <= 0 && shipSpeed(ship) < 4) {
    const { distance } = nearestBody(world, ship.x, ship.y, ['station']);
    if (distance > 220) {
      endSurvey(false, 'Tanks dry and drifting, too far from any port. The chart keeps what you found.');
    }
  }
}

function update(dt) {
  elapsed += dt;
  scanCooldown = Math.max(0, scanCooldown - dt);
  alarmCooldown = Math.max(0, alarmCooldown - dt);
  if (scanPulse) {
    scanPulse.age += dt;
    if (scanPulse.age > scanPulse.duration) scanPulse = null;
  }
  if (mode !== 'flight') return;

  const hazard = hazardAt(world, ship.x, ship.y);
  updateShip(ship, keys, dt, hazard?.kind === 'nebula');
  setEngineHum(ship.thrusting, ship.boosting);

  if (hazard?.kind === 'asteroids' && shipSpeed(ship) > 60) {
    ship.hull = Math.max(0, ship.hull - dt * (shipSpeed(ship) / 26));
    if (alarmCooldown <= 0) {
      addLogEntry('hazard', 'Asteroid field', 'hull scraping — slow down or burn through');
      playAlarm();
      alarmCooldown = 6;
    }
  }
  if (ship.fuel < 22 && alarmCooldown <= 0) {
    addLogEntry('hazard', 'Low fuel', 'the gold ring on the chart is your reach — plan the way home');
    playAlarm();
    alarmCooldown = 14;
  }

  // Flying close charts a body even without a scan.
  for (const body of world.bodies) {
    if (!body.charted && Math.hypot(body.x - ship.x, body.y - ship.y) < body.radius + 240) {
      chartBody(body, false);
    }
  }
  refreshHud();
  checkEndConditions();
}

function draw(time) {
  const camera = { x: ship.x, y: ship.y };
  drawStarfield(ctx, camera, time);
  drawHazards(ctx, world, camera, time);
  drawBodies(ctx, world, camera, time, ship);
  drawScanPulse(ctx, scanPulse, camera);
  drawShip(ctx, ship, camera, time);
  if (mode === 'flight') drawEdgeMarkers(ctx, world, ship, camera);
  if (mode === 'chart') drawStarChart(ctx, world, ship, time);
  else drawLocalChart(ctx, world, ship);
}

let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  if (started && mode !== 'over') update(dt);
  draw(now / 1000);
  requestAnimationFrame(frame);
}

const KEYMAP = {
  KeyW: 'thrust', ArrowUp: 'thrust',
  KeyS: 'brake', ArrowDown: 'brake',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'boost', ShiftRight: 'boost',
};

window.addEventListener('keydown', (event) => {
  if (KEYMAP[event.code]) { keys[KEYMAP[event.code]] = true; event.preventDefault(); }
  if (event.repeat) return;
  if (event.code === 'KeyE' || event.code === 'Space') { fireScan(); event.preventDefault(); }
  if (event.code === 'KeyF') tryDock();
  if (event.code === 'KeyM' || event.code === 'Tab') {
    if (mode === 'flight') mode = 'chart';
    else if (mode === 'chart') mode = 'flight';
    event.preventDefault();
  }
  if (mode === 'docked' && event.code.startsWith('Digit')) {
    buyUpgrade(Number(event.code.slice(5)) - 1);
  }
});
window.addEventListener('keyup', (event) => {
  if (KEYMAP[event.code]) keys[KEYMAP[event.code]] = false;
});

// Screenshot scenes: deterministic staged moments of real gameplay for the dossier.
// ?shot=cover|chart|wonder|dock&seed=7 — mid-survey states a player actually reaches:
// wonders already charted, a full discovery log, credits and data on the gauges.
function chartAround(radius) {
  // Chart the neighbourhood far-to-near, so the log's newest entries are the closest finds.
  const near = world.bodies
    .filter((b) => b.kind !== 'wonder' && b.kind !== 'beacon')
    .map((b) => ({ b, d: Math.hypot(b.x - ship.x, b.y - ship.y) }))
    .filter((e) => e.d < radius)
    .sort((a, b2) => b2.d - a.d);
  for (const e of near) chartBody(e.b, true);
}

function knowAround(radius) {
  for (const system of world.systems) {
    if (Math.hypot(system.x - ship.x, system.y - ship.y) < radius) system.known = true;
  }
}

function knowCorridor(width) {
  // Systems along the route flown from home: the chart remembers the way out.
  const len = Math.hypot(ship.x, ship.y) || 1;
  for (const system of world.systems) {
    const t = Math.max(0, Math.min(1, (system.x * ship.x + system.y * ship.y) / (len * len)));
    const dx = system.x - ship.x * t;
    const dy = system.y - ship.y * t;
    if (Math.hypot(dx, dy) < width) system.known = true;
  }
}

function setShip(x, y, angle, speed, boosting) {
  ship.x = x;
  ship.y = y;
  ship.angle = angle;
  ship.vx = Math.cos(angle) * speed;
  ship.vy = Math.sin(angle) * speed;
  keys.thrust = speed > 0;
  keys.boost = boosting;
  ship.thrusting = speed > 0;
  ship.boosting = boosting && speed > 0;
}

function stageShotScene(name) {
  started = true;
  hideOverlay();
  if (name === 'cover') {
    // Boosting north past Port Kelurara: ringed gas giant, volcanic worlds, the
    // Singing Reef already charted below, scan pulse still expanding.
    setShip(2340, 3490, -1.31, 215, true);
    ship.fuel = 72; ship.hull = 94; ship.credits = 326;
    knowCorridor(1500);
    knowAround(2200);
    chartAround(1700);
    chartBody(world.wonders[1], true);
    hideBanner();
    ship.data = 132;
    scanPulse = { x: ship.x, y: ship.y, range: ship.scannerRange, age: 0.3, duration: 0.9 };
    seedTrail(ship, 36, true);
  } else if (name === 'chart') {
    // The atlas mid-survey: two wonders charted, the journey drawn home, and the
    // next wonder past the gold ring — a refuel decision, not a straight line.
    setShip(2280, 3560, -0.6, 0, false);
    ship.fuel = 74; ship.hull = 91; ship.credits = 412;
    for (const system of world.systems) {
      const fromHome = Math.hypot(system.x, system.y);
      const fromShip = Math.hypot(system.x - ship.x, system.y - ship.y);
      if (fromHome < 3900 || fromShip < 1900) system.known = true;
    }
    knowCorridor(1500);
    for (const body of world.bodies) {
      if (body.kind === 'wonder' || body.kind === 'beacon') continue;
      const fromHome = Math.hypot(body.x, body.y);
      const fromShip = Math.hypot(body.x - ship.x, body.y - ship.y);
      if (fromHome < 3600 && fromShip > 750) body.charted = true;
    }
    world.wonders[0].charted = true;
    world.wonders[1].charted = true;
    world.beacon.charted = false;
    chartAround(750);
    ship.data = 88;
    addLogEntry('station', 'Port Kelurara', 'sold 96 survey data for 154 credits');
    addLogEntry('system', 'Route plotted', 'The Hollow Crown next — past the gold ring');
    mode = 'chart';
  } else if (name === 'wonder') {
    // The third wonder lands: banner up, log full, two ringed giants for company.
    setShip(-4120, -2200, 0.47, 235, true);
    ship.fuel = 63; ship.hull = 89; ship.credits = 358;
    world.wonders[0].charted = true;
    world.wonders[1].charted = true;
    knowCorridor(1100);
    knowAround(2400);
    chartAround(1500);
    chartBody(world.wonders[4], true);
    ship.data = 148;
    scanPulse = { x: ship.x, y: ship.y, range: ship.scannerRange, age: 0.55, duration: 0.9 };
    seedTrail(ship, 36, true);
  } else if (name === 'dock') {
    // Docked at Crossing Orilwick after a long leg: data sold, deep scanner fitted,
    // two wonders in the atlas and the tanks honestly low.
    const station = world.bodies
      .filter((b) => b.kind === 'station')
      .sort((a, b) =>
        Math.hypot(a.x - 4364, a.y + 612) - Math.hypot(b.x - 4364, b.y + 612))[0];
    setShip(4260, -540, -0.61, 0, false);
    ship.fuel = 38; ship.hull = 74; ship.credits = 187;
    world.wonders[0].charted = true;
    world.wonders[1].charted = true;
    knowCorridor(1100);
    knowAround(2400);
    chartAround(1600);
    ship.data = 148;
    openDock(station);
    buyUpgrade(3);
  }
  refreshHud();
}

// A frozen engine trail for staged scenes: particles strung behind the ship.
function seedTrail(ship, count, boost) {
  ship.trail = [];
  for (let i = 0; i < count; i++) {
    const back = 20 + i * 8;
    ship.trail.push({
      x: ship.x - Math.cos(ship.angle) * back + (i % 3 - 1) * 2.5,
      y: ship.y - Math.sin(ship.angle) * back + (i % 2) * 2.5 - 1,
      vx: 0, vy: 0,
      life: 0.55 * (1 - i / count),
      boost: Boolean(boost),
    });
  }
}

function beginSurvey() {
  started = true;
  hideOverlay();
  addLogEntry('system', 'Meridian system', 'home port astern, the rim ahead');
  addLogEntry('planet', 'Meridian I', 'ocean world, seas without shores · +14 data');
  ship.data += 14;
  refreshHud();
}

refreshHud();
if (SHOT) {
  // One frozen frame at a fixed time: the screenshot is the staged scene, exactly.
  stageShotScene(SHOT);
  draw(2.4);
} else {
  showOverlay(
    'STARWARD CARTOGRAPHER',
    'You are the surveyor of an uncharted galaxy. Burn fuel to cross it, scan to reveal ' +
    'what the dark is hiding, dock to sell your charts and refit — and mind the way home: ' +
    'the gold ring on your star chart is as far as your tanks can take you. Chart all ' +
    'seven wonders, then reach the Beacon.',
    'Begin the survey',
    beginSurvey,
  );
  requestAnimationFrame(frame);
}
