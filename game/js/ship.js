// The survey ship: thrust, drift, fuel burn and the upgrades that stretch a route.
// Physics is deliberately Newtonian-lite: thrust accelerates, nothing stops you but braking,
// so every burn is a decision the fuel gauge remembers.

export function makeShip() {
  return {
    x: 0, y: 40, vx: 0, vy: 0, angle: -Math.PI / 2,
    fuel: 100, fuelMax: 100,
    hull: 100, hullMax: 100,
    credits: 120, data: 0,
    scannerRange: 1150,
    engineLevel: 1,
    thrusting: false, boosting: false, braking: false,
    trail: [],
  };
}

const TURN_RATE = 2.6;        // radians per second
const THRUST = 150;           // units per second^2 at engine level 1
const BOOST_MULTIPLIER = 2.1;
const BRAKE_DAMPING = 1.9;    // velocity decay per second while braking
const FUEL_PER_SECOND = 1.55; // at full thrust, before boost

export function updateShip(ship, keys, dt, inNebula) {
  if (keys.left) ship.angle -= TURN_RATE * dt;
  if (keys.right) ship.angle += TURN_RATE * dt;

  ship.thrusting = Boolean(keys.thrust) && ship.fuel > 0;
  ship.boosting = ship.thrusting && Boolean(keys.boost);
  ship.braking = Boolean(keys.brake);

  if (ship.thrusting) {
    const power = THRUST * (0.85 + ship.engineLevel * 0.3) * (ship.boosting ? BOOST_MULTIPLIER : 1);
    ship.vx += Math.cos(ship.angle) * power * dt;
    ship.vy += Math.sin(ship.angle) * power * dt;
    ship.fuel = Math.max(0, ship.fuel - FUEL_PER_SECOND * (ship.boosting ? 2.6 : 1) * dt);
  }
  if (ship.braking) {
    const keep = Math.exp(-BRAKE_DAMPING * dt);
    ship.vx *= keep;
    ship.vy *= keep;
  }
  if (inNebula) {
    // Nebula gas drags on the hull and halves the scanner's reach.
    const keep = Math.exp(-0.55 * dt);
    ship.vx *= keep;
    ship.vy *= keep;
  }

  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;

  // Engine trail: short-lived particles behind the ship, brighter under boost.
  if (ship.thrusting) {
    ship.trail.push({
      x: ship.x - Math.cos(ship.angle) * 16,
      y: ship.y - Math.sin(ship.angle) * 16,
      vx: -Math.cos(ship.angle) * (ship.boosting ? 190 : 110) + ship.vx * 0.35,
      vy: -Math.sin(ship.angle) * (ship.boosting ? 190 : 110) + ship.vy * 0.35,
      life: 0.55, boost: ship.boosting,
    });
  }
  for (const p of ship.trail) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
  ship.trail = ship.trail.filter((p) => p.life > 0);
}

export function shipSpeed(ship) {
  return Math.hypot(ship.vx, ship.vy);
}

// How far the current fuel can still take the ship, for the chart's range ring.
export function fuelRange(ship) {
  return ship.fuel * 46;
}

export const UPGRADES = [
  { id: 'fuel',    name: 'Refuel',            detail: 'fill the tanks',                 price: 1,  perUnit: true },
  { id: 'repair',  name: 'Hull repair',       detail: 'patch every plate',              price: 1,  perUnit: true },
  { id: 'tank',    name: 'Long-haul tanks',   detail: '+40 fuel capacity',             price: 90 },
  { id: 'scanner', name: 'Deep scanner',      detail: '+450 scan range',               price: 80 },
  { id: 'engine',  name: 'Ion engine Mk II',  detail: 'stronger thrust, same burn',     price: 110 },
];

export function applyUpgrade(ship, id) {
  if (id === 'tank') { ship.fuelMax += 40; ship.fuel += 40; }
  if (id === 'scanner') ship.scannerRange += 450;
  if (id === 'engine') ship.engineLevel += 1;
}
