// The Aureline star system: one star, seven charted worlds, an asteroid belt,
// a drifting derelict, and the background starfield. All names are original.

import { mulberry32, range } from './rng.js';

export const WORLD_RADIUS = 2900;
export const SCAN_RANGE = 1050;
export const TOTAL_RELICS = 5;
export const MISSION_SECONDS = 360;

export function createWorld(seed) {
  const rng = mulberry32(seed);

  const star = { name: 'Aureline', x: 0, y: 0, r: 120 };

  // Seven worlds. `kind` drives how each is drawn; `relic`/`ore`/`fuel`/`trade`
  // drive what docking there gives the pilot.
  const bodies = [
    {
      id: 'kestrel', name: 'Kestrel Hollow', kind: 'rock', x: 470, y: -260, r: 46,
      color: '#b0653a', dark: '#6e3a20', ore: 40, relic: false, fuel: false, trade: false,
      blurb: 'A rust-red rock world, pocked with old impact craters. Rich ore veins run just under the dust.',
    },
    {
      id: 'vermilion', name: 'Vermilion Reach', kind: 'desert', x: -640, y: -470, r: 58,
      color: '#d97b2f', dark: '#8a4a16', ore: 25, relic: true, fuel: false, trade: false,
      blurb: 'Dune seas under a thin orange sky. The First Expedition left a beacon — and a relic — in the glass flats.',
    },
    {
      id: 'ashen', name: 'Ashen Quay', kind: 'station', x: -180, y: 640, r: 34,
      color: '#9fb4d8', dark: '#4c5a75', ore: 0, relic: false, fuel: true, trade: false,
      blurb: 'A creaking fuel depot on the inner lane. Dock here to refill the tanks, free of charge, while the window lasts.',
    },
    {
      id: 'tideglass', name: 'Tideglass', kind: 'ocean', x: 900, y: 480, r: 64,
      color: '#3f8fd2', dark: '#1d4e7d', ore: 60, relic: false, fuel: false, trade: false,
      blurb: 'A blue marble world with shallow glass seas. Survey drones report heavy ore nodules on the tidal flats.',
    },
    {
      id: 'lantern', name: 'The Lantern', kind: 'station', x: 1420, y: -760, r: 30,
      color: '#e8c96a', dark: '#8a6d2a', ore: 0, relic: false, fuel: false, trade: true,
      blurb: 'A lone trade beacon blinking on the outer lane. It buys ore at a fair price and pays in credits.',
    },
    {
      id: 'pale', name: 'Pale Ember', kind: 'ice', x: -1180, y: 620, r: 52,
      color: '#cfe8ef', dark: '#6d93a5', ore: 20, relic: true, fuel: false, trade: false,
      blurb: 'A frozen ember of a world, cracked ice over a dark sea. Something metallic glints beneath the shelf ice.',
    },
    {
      id: 'gallowmere', name: 'Gallowmere Deep', kind: 'gas', x: 1560, y: 1330, r: 96,
      color: '#8a6fc0', dark: '#4a3670', ore: 30, relic: true, fuel: false, trade: false,
      blurb: 'A violet gas giant turning slowly in the deep. A relic drifts in its upper clouds, guarded by fierce winds.',
    },
  ];
  for (const b of bodies) {
    b.scanned = false;
    b.surveyed = false; // scanned AND docked, or scanned twice: counts as surveyed
    b.collected = false;
    b.orbit = Math.hypot(b.x, b.y);
  }

  // Asteroid belt between the inner worlds and Gallowmere Deep.
  const asteroids = [];
  for (let i = 0; i < 74; i++) {
    const a = range(rng, 0, Math.PI * 2);
    const r = range(rng, 1640, 1900);
    asteroids.push({
      x: Math.cos(a) * r, y: Math.sin(a) * r,
      r: range(rng, 7, 22), spin: range(rng, -0.4, 0.4), rot: range(rng, 0, Math.PI * 2),
      vx: range(rng, -6, 6), vy: range(rng, -6, 6),
    });
  }
  // A relic cache rock hides inside the belt.
  const cache = {
    id: 'cache', name: 'Belt Cache', kind: 'cache', x: 0, y: -1760, r: 26,
    color: '#7d8aa0', dark: '#454f61', ore: 15, relic: true, fuel: false, trade: false,
    blurb: 'A hollowed rock in the belt, stencilled with the First Expedition mark. A relic sleeps in its hold.',
    scanned: false, surveyed: false, collected: false, orbit: 1760,
  };

  // The derelict arrives as a random event; it starts off-chart.
  const derelict = {
    id: 'derelict', name: 'Derelict "Moth"', kind: 'derelict', x: 0, y: 0, r: 30,
    color: '#a8b0bd', dark: '#565e6b', ore: 0, relic: true, fuel: false, trade: false,
    blurb: 'The lost survey skiff "Moth", drifting cold and dark. Her log core — a relic — is still aboard.',
    scanned: false, surveyed: false, collected: false, orbit: 0, arrived: false,
  };

  // Parallax starfield: three layers of distant stars across a wide field.
  const starfield = [];
  for (let layer = 0; layer < 3; layer++) {
    const count = [260, 150, 80][layer];
    for (let i = 0; i < count; i++) {
      starfield.push({
        x: range(rng, -3200, 3200), y: range(rng, -3200, 3200),
        r: range(rng, 0.5, 1.4 + layer * 0.5), layer,
        tw: range(rng, 0, Math.PI * 2),
      });
    }
  }

  return {
    seed, star, bodies, cache, derelict, asteroids, starfield,
    // Runtime state the game owns:
    flare: { active: false, t: 0 },       // solar flare: thrust costs double
    eventTimer: 42,                        // seconds until the next random event
    eventCount: 0,
  };
}

// All dockable / scannable targets in one list.
export function allTargets(world) {
  const list = [...world.bodies, world.cache];
  if (world.derelict.arrived) list.push(world.derelict);
  return list;
}

export function surveyedCount(world) {
  return allTargets(world).filter((b) => b.surveyed).length;
}

export function totalSurveyTargets(world) {
  return allTargets(world).length;
}
