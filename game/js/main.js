// Starward Cartographer: chart the seven wonders, then reach the Beacon.
// Flight, scanning, docking and the survey economy live here; rendering, world
// generation, ship physics, audio and HUD each have their own module.

import { generateGalaxy, nearestBody, hazardAt, PLANET_TYPES } from './world.js';
import { makeShip, updateShip, shipSpeed, UPGRADES, applyUpgrade } from './ship.js';
import {
  VIEW_W, VIEW_H, drawStarfield, drawHazards, drawBodies,
  drawShip, drawScanPulse, drawEdgeMarkers, drawStarChart,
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
  refreshGauges(ship, wondersCharted());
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
  refreshGauges(ship, wondersCharted());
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
  refreshGauges(ship, wondersCharted());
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
    refreshGauges(ship, wondersCharted());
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
  refreshGauges(ship, wondersCharted());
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
// ?shot=cover|chart|wonder|dock&seed=7 — the same code paths a player reaches.
function stageShotScene(name) {
  started = true;
  hideOverlay();
  const gasGiant = world.bodies.find((b) => b.kind === 'planet' && b.type === 'gas' && b.ringed)
    || world.bodies.find((b) => b.kind === 'planet');
  if (name === 'cover') {
    ship.x = gasGiant.x + 310;
    ship.y = gasGiant.y + 185;
    ship.angle = -2.62;
    ship.vx = -96; ship.vy = -58;
    ship.fuel = 78; ship.hull = 92; ship.credits = 214; ship.data = 38;
    keys.thrust = true;
    ship.thrusting = true;
    for (const body of world.bodies) {
      if (body.kind === 'wonder' || body.kind === 'beacon') continue;
      if (Math.hypot(body.x - ship.x, body.y - ship.y) < 1500) chartBody(body, true);
    }
    world.wonders[0].charted = true;
    addLogEntry('wonder', world.wonders[0].name, world.wonders[0].note + ' · +40 data');
    scanPulse = { x: ship.x, y: ship.y, range: ship.scannerRange, age: 0.42, duration: 0.9 };
    seedTrail(ship, 26);
  } else if (name === 'chart') {
    ship.x = 2400; ship.y = -1500; ship.angle = 0.7;
    ship.fuel = 64; ship.credits = 186; ship.data = 52;
    for (const system of world.systems) {
      if (Math.hypot(system.x, system.y) < 3400) system.known = true;
    }
    for (const body of world.bodies) {
      if (Math.hypot(body.x, body.y) < 3400) body.charted = true;
    }
    world.wonders[0].charted = true;
    world.wonders[1].charted = true;
    world.beacon.charted = false;
    mode = 'chart';
    addLogEntry('system', 'Route plotted', 'two wonders charted, the rim still dark');
  } else if (name === 'wonder') {
    const wonder = world.wonders[2];
    ship.x = wonder.x - 300;
    ship.y = wonder.y + 120;
    ship.angle = -0.35;
    ship.vx = 84; ship.vy = -30;
    ship.fuel = 57; ship.hull = 88; ship.credits = 243; ship.data = 96;
    keys.thrust = true;
    ship.thrusting = true;
    chartBody(wonder, true);
    seedTrail(ship, 20);
  } else if (name === 'dock') {
    const station = world.bodies.find((b) => b.kind === 'station');
    ship.x = station.x - 120;
    ship.y = station.y + 40;
    ship.angle = 0.2;
    ship.fuel = 34; ship.hull = 71; ship.credits = 268; ship.data = 0;
    chartBody(gasGiant, true);
    openDock(station);
  }
  refreshGauges(ship, wondersCharted());
}

// A frozen engine trail for staged scenes: particles strung behind the ship.
function seedTrail(ship, count) {
  ship.trail = [];
  for (let i = 0; i < count; i++) {
    const back = 18 + i * 7;
    ship.trail.push({
      x: ship.x - Math.cos(ship.angle) * back + (i % 3 - 1) * 2,
      y: ship.y - Math.sin(ship.angle) * back + (i % 2) * 2 - 1,
      vx: 0, vy: 0,
      life: 0.55 * (1 - i / count),
      boost: false,
    });
  }
}

function beginSurvey() {
  started = true;
  hideOverlay();
  addLogEntry('system', 'Meridian system', 'home port astern, the rim ahead');
  addLogEntry('planet', 'Meridian I', 'ocean world, seas without shores · +14 data');
  ship.data += 14;
  refreshGauges(ship, wondersCharted());
}

refreshGauges(ship, 0);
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
