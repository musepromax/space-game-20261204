// The survey ship: thrust, steering, inertia drift, star gravity, fuel and hull.

import { clamp, dist } from './rng.js';
import { WORLD_RADIUS } from './world.js';

export const THRUST = 240;      // px / s^2
export const TURN_RATE = 3.4;   // rad / s
export const MAX_SPEED = 430;
export const FUEL_BURN = 5.5;   // per second of thrust
export const BRAKE = 170;       // px / s^2 against velocity

export function createShip() {
  return {
    x: 430, y: -140, vx: 0, vy: 0, angle: -Math.PI / 2,
    fuel: 100, hull: 100, thrusting: false, docked: null,
    driftTime: 0, // seconds spent with zero fuel while undocked
  };
}

export function updateShip(ship, input, dt, world) {
  ship.thrusting = false;
  if (ship.docked) return;

  const left = input.isDown('KeyA') || input.isDown('ArrowLeft');
  const right = input.isDown('KeyD') || input.isDown('ArrowRight');
  if (left) ship.angle -= TURN_RATE * dt;
  if (right) ship.angle += TURN_RATE * dt;

  const thrust = input.isDown('KeyW') || input.isDown('ArrowUp');
  const burn = world.flare.active ? FUEL_BURN * 2 : FUEL_BURN;
  if (thrust && ship.fuel > 0) {
    ship.vx += Math.cos(ship.angle) * THRUST * dt;
    ship.vy += Math.sin(ship.angle) * THRUST * dt;
    ship.fuel = Math.max(0, ship.fuel - burn * dt);
    ship.thrusting = true;
    ship.driftTime = 0;
  }
  if (input.isDown('KeyS') || input.isDown('ArrowDown')) {
    const sp = Math.hypot(ship.vx, ship.vy);
    if (sp > 1) {
      const k = Math.max(0, 1 - (BRAKE / sp) * dt);
      ship.vx *= k; ship.vy *= k;
    }
  }

  // Gentle pull from the star: a slingshot for pilots who skim close.
  const dStar = dist(ship.x, ship.y, world.star.x, world.star.y);
  if (dStar > world.star.r + 30) {
    const pull = Math.min(95, 5200000 / (dStar * dStar));
    ship.vx += ((world.star.x - ship.x) / dStar) * pull * dt;
    ship.vy += ((world.star.y - ship.y) / dStar) * pull * dt;
  }

  // Soft drag keeps drift controllable without killing the feel of inertia.
  const drag = Math.pow(0.995, dt * 60);
  ship.vx *= drag; ship.vy *= drag;

  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > MAX_SPEED) {
    ship.vx = (ship.vx / speed) * MAX_SPEED;
    ship.vy = (ship.vy / speed) * MAX_SPEED;
  }

  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;

  // Chart edge: the system fades out; bounce the ship back with a nudge.
  const d = Math.hypot(ship.x, ship.y);
  if (d > WORLD_RADIUS) {
    const nx = ship.x / d, ny = ship.y / d;
    ship.x = nx * WORLD_RADIUS; ship.y = ny * WORLD_RADIUS;
    const dot = ship.vx * nx + ship.vy * ny;
    if (dot > 0) { ship.vx -= 2 * dot * nx; ship.vy -= 2 * dot * ny; }
  }

  if (ship.fuel <= 0) ship.driftTime += dt;
}
