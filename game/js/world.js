// Seeded galaxy generation: star systems, planets, stations, hazards and the seven wonders.
// The same seed always produces the same chart, so routes can be planned and replayed.

import { makeName, makeStationName, wonderName, wonderNote } from './names.js';

export const WORLD_RADIUS = 5200;
export const PLANET_TYPES = {
  ocean:   { label: 'Ocean world',   hue: 205, data: 14, blurb: 'seas without shores' },
  jungle:  { label: 'Jungle world',  hue: 130, data: 16, blurb: 'canopy to the horizon' },
  desert:  { label: 'Desert world',  hue: 36,  data: 10, blurb: 'dunes like frozen waves' },
  ice:     { label: 'Ice world',     hue: 190, data: 12, blurb: 'glaciers singing under pressure' },
  volcanic:{ label: 'Volcanic world',hue: 14,  data: 18, blurb: 'rivers of light at night' },
  crystal: { label: 'Crystal world', hue: 275, data: 22, blurb: 'mountains that refract dawn' },
  gas:     { label: 'Gas giant',     hue: 28,  data: 12, blurb: 'storms older than language' },
  ruins:   { label: 'Ruined world',  hue: 46,  data: 26, blurb: 'cities the atlas forgot' },
};
const TYPE_KEYS = Object.keys(PLANET_TYPES);

// Small fast seeded RNG (mulberry32) so the galaxy is stable across runs.
export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  return function rng() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function scatterPoint(rng, minRadius, maxRadius) {
  const angle = rng() * Math.PI * 2;
  const radius = minRadius + Math.sqrt(rng()) * (maxRadius - minRadius);
  return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
}

function makePlanet(rng, system, index) {
  const type = TYPE_KEYS[Math.floor(rng() * TYPE_KEYS.length)];
  const orbit = 90 + rng() * 190;
  const angle = rng() * Math.PI * 2;
  return {
    kind: 'planet',
    name: system.name + ' ' + ['I', 'II', 'III', 'IV'][index % 4],
    type,
    x: system.x + Math.cos(angle) * orbit,
    y: system.y + Math.sin(angle) * orbit,
    radius: type === 'gas' ? 52 + rng() * 26 : 26 + rng() * 22,
    ringed: type === 'gas' ? rng() < 0.75 : rng() < 0.14,
    seed: Math.floor(rng() * 1e9),
    charted: false,
    systemId: system.id,
  };
}

export function generateGalaxy(seed) {
  const rng = makeRng(seed);
  const systems = [];
  const bodies = [];
  const hazards = [];

  // Home system at the centre, always with a station to refuel at.
  const home = { id: 0, name: 'Meridian', x: 0, y: 0, starHue: 45, known: true };
  systems.push(home);
  bodies.push({
    kind: 'station', name: 'Port Meridian', x: 150, y: -60, radius: 30,
    seed: 7, charted: true, systemId: 0,
  });
  bodies.push({
    kind: 'planet', name: 'Meridian I', type: 'ocean', x: -210, y: 130, radius: 44,
    ringed: false, seed: 11, charted: true, systemId: 0,
  });

  // The wider chart: denser near home, thinning toward the rim so going further feels earned.
  for (let i = 1; i < 86; i++) {
    const p = scatterPoint(rng, 620, WORLD_RADIUS);
    if (systems.some((s) => Math.hypot(s.x - p.x, s.y - p.y) < 430)) { i--; continue; }
    const system = {
      id: i, name: makeName(rng), x: p.x, y: p.y,
      starHue: 18 + rng() * 50, known: false,
    };
    systems.push(system);
    const planetCount = 1 + Math.floor(rng() * 3);
    for (let k = 0; k < planetCount; k++) bodies.push(makePlanet(rng, system, k));
    if (rng() < 0.30) {
      const a = rng() * Math.PI * 2;
      bodies.push({
        kind: 'station', name: makeStationName(rng),
        x: system.x + Math.cos(a) * 150, y: system.y + Math.sin(a) * 150,
        radius: 28, seed: Math.floor(rng() * 1e9), charted: false, systemId: i,
      });
    }
  }

  // Seven wonders, pushed toward the rim so the route out is a real decision.
  const wonders = [];
  for (let w = 0; w < 7; w++) {
    const angle = (w / 7) * Math.PI * 2 + rng() * 0.5;
    const radius = 3300 + rng() * 1600;
    const wonder = {
      kind: 'wonder', name: wonderName(w), note: wonderNote(w), wonderIndex: w,
      x: Math.cos(angle) * radius, y: Math.sin(angle) * radius,
      radius: 58, seed: 1000 + w * 137, charted: false, systemId: -1,
    };
    wonders.push(wonder);
    bodies.push(wonder);
  }

  // The Beacon waits beyond the wonders: the survey ends there.
  const beaconAngle = rng() * Math.PI * 2;
  const beacon = {
    kind: 'beacon', name: 'The Beacon',
    x: Math.cos(beaconAngle) * (WORLD_RADIUS + 700),
    y: Math.sin(beaconAngle) * (WORLD_RADIUS + 700),
    radius: 46, seed: 4242, charted: false, systemId: -1,
  };
  bodies.push(beacon);

  // Hazards: asteroid fields chew the hull, nebulae drag and blind the scanner.
  for (let i = 0; i < 26; i++) {
    const p = scatterPoint(rng, 700, WORLD_RADIUS);
    hazards.push({
      kind: rng() < 0.55 ? 'asteroids' : 'nebula',
      x: p.x, y: p.y, radius: 240 + rng() * 380,
      hue: 210 + rng() * 90, seed: Math.floor(rng() * 1e9),
    });
  }

  return { seed, systems, bodies, hazards, wonders, beacon, home };
}

export function nearestBody(world, x, y, kinds) {
  let best = null;
  let bestDist = Infinity;
  for (const body of world.bodies) {
    if (kinds && !kinds.includes(body.kind)) continue;
    const d = Math.hypot(body.x - x, body.y - y) - body.radius;
    if (d < bestDist) { bestDist = d; best = body; }
  }
  return { body: best, distance: bestDist };
}

export function hazardAt(world, x, y) {
  for (const hazard of world.hazards) {
    if (Math.hypot(hazard.x - x, hazard.y - y) < hazard.radius) return hazard;
  }
  return null;
}
