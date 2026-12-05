// Stellar Drift — entry point, game loop, state machine, scan / dock / events.
// Original code written for the make.fun best-space-exploration-game-20261204-1200 bounty.

import { createWorld, allTargets, SCAN_RANGE, TOTAL_RELICS, MISSION_SECONDS } from './world.js';
import { createShip, updateShip } from './ship.js';
import { createInput } from './input.js';
import { createCamera, render } from './render.js';
import { createUi } from './ui.js';
import { clamp, dist, fmtTime } from './rng.js';
import * as sfx from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const ui = createUi();
const input = createInput(canvas);
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 20261204) >>> 0;

const game = {
  world: null, ship: null, camera: createCamera(),
  view: { w: 1280, h: 720 },
  state: 'title', // title | playing | paused | won | lost
  credits: 0, ore: 0, relics: 0, surveyed: 0,
  totalSurvey: 0, timeLeft: MISSION_SECONDS, elapsed: 0,
  waypoint: null, scan: null, dockTimer: 0, dockTarget: null,
  particles: [], targets: [],
  hitCooldown: 0, starCooldown: 0, flareWarned: false,
  muted: false,
};

function resetGame() {
  game.world = createWorld(seed);
  game.ship = createShip();
  game.targets = allTargets(game.world);
  game.credits = 0; game.ore = 0; game.relics = 0; game.surveyed = 0;
  game.totalSurvey = game.world.bodies.length + 1; // seven worlds + the belt cache
  game.timeLeft = MISSION_SECONDS; game.elapsed = 0;
  game.waypoint = null; game.scan = null; game.dockTimer = 0; game.dockTarget = null;
  game.particles = []; game.hitCooldown = 0; game.starCooldown = 0; game.flareWarned = false;
  game.slingshotCooldown = 0;
  game.camera.x = game.ship.x; game.camera.y = game.ship.y; game.camera.zoom = 0.8;
  ui.clearLog();
  ui.dockPrompt(null);
  ui.update(game);
}

function startGame() {
  resetGame();
  game.state = 'playing';
  ui.hideOverlay();
  sfx.unlockAudio();
  sfx.sfxClick();
  ui.log('Expedition launched. SS Wayfarer leaving the inner lane.', 'info', 0);
  ui.log('Objective: recover 5 relics, or survey all 8 charted sites.', 'info', 0);
  ui.setStatus('Stellar Drift: expedition underway. Fuel 100, 5 relics to recover.');
}

function endGame(win, reason) {
  game.state = win ? 'won' : 'lost';
  sfx.stopThrust();
  if (win) sfx.sfxWin(); else sfx.sfxLose();
  const stats = `<b>Relics</b> ${game.relics} / 5 &nbsp;·&nbsp; <b>Surveyed</b> ${game.surveyed} / ${game.totalSurvey} &nbsp;·&nbsp; <b>Credits</b> ${game.credits} &nbsp;·&nbsp; <b>Ore</b> ${game.ore}<br><b>Time used</b> ${fmtTime(game.elapsed)} &nbsp;·&nbsp; <b>Fuel left</b> ${Math.round(game.ship.fuel)} &nbsp;·&nbsp; <b>Hull</b> ${Math.max(0, Math.round(game.ship.hull))}<br>${reason}`;
  ui.showEnd(win, stats);
  ui.setStatus(win ? 'Stellar Drift: expedition complete.' : `Stellar Drift: expedition lost. ${reason}`);
}

function burst(x, y, color, n, speed) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = (0.3 + Math.random() * 0.7) * speed;
    game.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: 0.5 + Math.random() * 0.5, maxLife: 1, color, size: 1.5 + Math.random() * 2,
    });
  }
}

function startScan(target) {
  if (game.scan) return;
  const ship = game.ship;
  if (dist(ship.x, ship.y, target.x, target.y) > SCAN_RANGE) {
    ui.toast(`${target.name} is out of scan range — fly closer.`);
    return;
  }
  game.scan = { active: true, x: target.x, y: target.y, r: target.r, t: 1.2, duration: 1.2, target };
  sfx.sfxScan();
  ui.log(`Scanning ${target.name}…`, 'info', game.elapsed);
}

function finishScan() {
  const target = game.scan.target;
  game.scan = null;
  if (!target.scanned) {
    target.scanned = true;
    game.credits += 25;
    ui.log(`Survey data from ${target.name} sold for 25 credits.`, 'good', game.elapsed);
  }
  if (!target.surveyed) {
    target.surveyed = true;
    game.surveyed += 1;
  }
  ui.log(`${target.name}: ${target.blurb}`, target.relic && !target.collected ? 'good' : 'info', game.elapsed);
  if (target.relic && !target.collected) {
    ui.toast(`◈ Relic signal confirmed on ${target.name} — dock to recover it.`, 3400);
  }
  checkWin();
}

function nearestDockable() {
  const ship = game.ship;
  let best = null, bestD = Infinity;
  for (const b of game.targets) {
    const d = dist(ship.x, ship.y, b.x, b.y) - b.r;
    if (d < 70 && d < bestD) { best = b; bestD = d; }
  }
  const speed = Math.hypot(ship.vx, ship.vy);
  return best && speed < 110 ? best : null;
}

function tryDock() {
  if (game.ship.docked) { undock(); return; }
  const target = nearestDockable();
  if (!target) { ui.toast('No dock in range — approach a world slowly.'); return; }
  game.ship.docked = target;
  game.dockTarget = target;
  game.dockTimer = 1.6;
  game.ship.vx = 0; game.ship.vy = 0;
  game.ship.x = target.x + (target.r + 26) * Math.cos(game.ship.angle);
  game.ship.y = target.y + (target.r + 26) * Math.sin(game.ship.angle);
  sfx.sfxDock();
  ui.log(`Docked at ${target.name}.`, 'info', game.elapsed);
}

function finishDock() {
  const target = game.dockTarget;
  game.dockTarget = null;
  if (!target) return;
  if (!target.surveyed) { target.surveyed = true; game.surveyed += 1; }
  target.scanned = true;
  let got = [];
  if (target.ore > 0) { game.ore += target.ore; got.push(`${target.ore} ore`); target.ore = 0; }
  if (target.relic && !target.collected) {
    target.collected = true;
    game.relics += 1;
    game.credits += 150;
    got.push('◈ RELIC recovered (+150 cr)');
    sfx.sfxRelic();
    burst(target.x, target.y, '#ffc857', 26, 120);
  } else {
    sfx.sfxCollect();
    burst(target.x, target.y, '#7be495', 16, 90);
  }
  if (target.fuel) {
    game.ship.fuel = 100;
    game.ship.hull = 100;
    got.push('tanks refilled · hull repaired');
  }
  if (target.trade && game.ore > 0) {
    const pay = game.ore * 12;
    game.credits += pay;
    got.push(`sold ${game.ore} ore for ${pay} credits`);
    game.ore = 0;
  }
  ui.log(`${target.name}: ${got.length ? got.join(' · ') : 'nothing left to take'}.`, 'good', game.elapsed);
  undock();
  checkWin();
}

function undock() {
  if (!game.ship.docked) return;
  const target = game.ship.docked;
  game.ship.docked = null;
  const a = Math.atan2(game.ship.y - target.y, game.ship.x - target.x);
  game.ship.x = target.x + (target.r + 34) * Math.cos(a);
  game.ship.y = target.y + (target.r + 34) * Math.sin(a);
  game.ship.vx = Math.cos(a) * 40; game.ship.vy = Math.sin(a) * 40;
}

function checkWin() {
  if (game.state !== 'playing') return;
  if (game.relics >= TOTAL_RELICS) endGame(true, 'All five relics of the First Expedition are aboard.');
  else if (game.surveyed >= game.totalSurvey) endGame(true, 'Every charted site in the Aureline system is surveyed.');
}

function checkLose() {
  if (game.state !== 'playing') return;
  if (game.timeLeft <= 0) endGame(false, 'The six-minute window closed with the work unfinished.');
  else if (game.ship.hull <= 0) endGame(false, 'The Wayfarer broke apart — hull integrity lost.');
  else if (game.ship.driftTime > 8) endGame(false, 'Out of fuel and adrift, the Wayfarer never made it home.');
}

function triggerEvent() {
  const w = game.world;
  w.eventCount += 1;
  const roll = Math.random();
  if (roll < 0.4 && !w.derelict.arrived) {
    // The derelict drifts in.
    const a = Math.random() * Math.PI * 2;
    const r = 1500 + Math.random() * 700;
    w.derelict.x = Math.cos(a) * r;
    w.derelict.y = Math.sin(a) * r;
    w.derelict.arrived = true;
    w.derelict.orbit = r;
    game.targets = allTargets(w);
    ui.log('⚠ Long-range sensors: a derelict skiff, the "Moth", is drifting in the outer system. A relic is aboard.', 'bad', game.elapsed);
    sfx.sfxAlarm();
  } else if (roll < 0.75) {
    w.flare.active = true;
    w.flare.t = 8;
    ui.log('⚠ SOLAR FLARE from Aureline — thrust burns double fuel for the next few seconds.', 'bad', game.elapsed);
    sfx.sfxAlarm();
  } else {
    const cands = game.targets.filter((b) => !b.collected && b.ore >= 0);
    const b = cands[Math.floor(Math.random() * cands.length)];
    if (b) {
      b.ore += 25;
      ui.log(`Prospectors report a fresh ore surge on ${b.name} (+25 ore).`, 'good', game.elapsed);
    }
  }
  w.eventTimer = 40 + Math.random() * 15;
}

function update(dt) {
  if (game.state !== 'playing') return;
  const ship = game.ship;
  const w = game.world;

  game.elapsed += dt;
  game.timeLeft = Math.max(0, MISSION_SECONDS - game.elapsed);

  // Flare countdown.
  if (w.flare.active) {
    w.flare.t -= dt;
    if (w.flare.t <= 0) { w.flare.active = false; ui.log('Solar flare has passed. Fuel burn back to normal.', 'info', game.elapsed); }
  }
  // Random events.
  w.eventTimer -= dt;
  if (w.eventTimer <= 0) triggerEvent();

  // Scan progress.
  if (game.scan) {
    game.scan.t -= dt;
    if (dist(ship.x, ship.y, game.scan.target.x, game.scan.target.y) > SCAN_RANGE + 250) {
      game.scan = null;
      ui.log('Scan lost — moved out of range.', 'bad', game.elapsed);
    } else if (game.scan.t <= 0) finishScan();
  }

  // Docked collection.
  if (ship.docked && game.dockTarget) {
    game.dockTimer -= dt;
    if (Math.random() < dt * 12) {
      burst(ship.x, ship.y, '#7be495', 1, 40);
    }
    if (game.dockTimer <= 0) finishDock();
  }

  updateShip(ship, input, dt, w);

  // Thrust exhaust + sound.
  if (ship.thrusting) {
    sfx.startThrust();
    const bx = ship.x - Math.cos(ship.angle) * 12;
    const by = ship.y - Math.sin(ship.angle) * 12;
    game.particles.push({
      x: bx, y: by,
      vx: -Math.cos(ship.angle) * 90 + (Math.random() - 0.5) * 30,
      vy: -Math.sin(ship.angle) * 90 + (Math.random() - 0.5) * 30,
      life: 0.4, maxLife: 0.4, color: Math.random() < 0.5 ? '#ffb347' : '#ff8c42', size: 2,
    });
  } else sfx.stopThrust();

  // Asteroid collisions.
  game.hitCooldown = Math.max(0, game.hitCooldown - dt);
  if (game.hitCooldown <= 0) {
    for (const a of w.asteroids) {
      if (dist(ship.x, ship.y, a.x, a.y) < a.r + 13) {
        const nx = (ship.x - a.x) / Math.max(1, dist(ship.x, ship.y, a.x, a.y));
        const ny = (ship.y - a.y) / Math.max(1, dist(ship.x, ship.y, a.x, a.y));
        const dot = ship.vx * nx + ship.vy * ny;
        ship.vx = (ship.vx - 2 * dot * nx) * 0.6;
        ship.vy = (ship.vy - 2 * dot * ny) * 0.6;
        ship.hull = Math.max(0, ship.hull - 8);
        game.hitCooldown = 0.9;
        sfx.sfxBump();
        burst(ship.x, ship.y, '#ff6b6b', 10, 100);
        ui.log('Hull strike! An asteroid clipped the Wayfarer (−8 hull).', 'bad', game.elapsed);
        break;
      }
    }
  }

  // Star corona.
  game.starCooldown = Math.max(0, game.starCooldown - dt);
  const dStar = dist(ship.x, ship.y, w.star.x, w.star.y);
  if (dStar < w.star.r + 26 && game.starCooldown <= 0) {
    const nx = (ship.x - w.star.x) / Math.max(1, dStar);
    const ny = (ship.y - w.star.y) / Math.max(1, dStar);
    ship.x = w.star.x + nx * (w.star.r + 30);
    ship.y = w.star.y + ny * (w.star.r + 30);
    ship.vx = nx * 120; ship.vy = ny * 120;
    ship.hull = Math.max(0, ship.hull - 12);
    game.starCooldown = 1.2;
    sfx.sfxBump();
    ui.log('Hull scorched by Aureline’s corona (−12 hull). Keep clear of the star.', 'bad', game.elapsed);
  }

  // Gravity slingshot: skimming the star fast flings the ship onward.
  game.slingshotCooldown = Math.max(0, (game.slingshotCooldown || 0) - dt);
  const shipSpeed = Math.hypot(ship.vx, ship.vy);
  if (game.slingshotCooldown <= 0 && dStar < 430 && shipSpeed > 250) {
    game.slingshotCooldown = 10;
    const boost = 1.3;
    ship.vx *= boost; ship.vy *= boost;
    burst(ship.x, ship.y, '#ffd27d', 22, 160);
    sfx.sfxCollect();
    ui.toast('☀ Gravity slingshot! Aureline flings the Wayfarer onward.', 3000);
    ui.log('Gravity slingshot around Aureline — velocity up 30%.', 'good', game.elapsed);
  }

  // Particles.
  for (let i = game.particles.length - 1; i >= 0; i--) {
    const p = game.particles[i];
    p.life -= dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.life <= 0) game.particles.splice(i, 1);
  }

  // Camera follows the ship; wheel zoom.
  const wheel = input.takeWheel();
  if (wheel) game.camera.zoom = clamp(game.camera.zoom * (wheel > 0 ? 0.92 : 1.09), 0.45, 1.6);
  game.camera.x += (ship.x - game.camera.x) * Math.min(1, dt * 4);
  game.camera.y += (ship.y - game.camera.y) * Math.min(1, dt * 4);

  // Dock prompt.
  if (!ship.docked) {
    const near = nearestDockable();
    ui.dockPrompt(near ? `Press E to dock at ${near.name}` : null);
  } else ui.dockPrompt(null);

  // Fuel warning.
  if (ship.fuel < 25 && !game.flareWarned) {
    game.flareWarned = true;
    ui.log('⚠ Fuel below 25%. Ashen Quay refuels for free — plot a course there.', 'bad', game.elapsed);
    sfx.sfxAlarm();
  } else if (ship.fuel >= 25) game.flareWarned = false;

  checkLose();
  ui.update(game);
}

function handleClick(click) {
  if (game.state !== 'playing') return;
  const { w, h } = game.view;
  const wx = (click.x - w / 2) / game.camera.zoom + game.camera.x;
  const wy = (click.y - h / 2) / game.camera.zoom + game.camera.y;
  let hit = null, hitD = Infinity;
  for (const b of game.targets) {
    const d = dist(wx, wy, b.x, b.y);
    if (d < b.r + 60 && d < hitD) { hit = b; hitD = d; }
  }
  if (hit) {
    const dShip = dist(game.ship.x, game.ship.y, hit.x, hit.y);
    if (dShip <= SCAN_RANGE) startScan(hit);
    else {
      game.waypoint = { x: hit.x, y: hit.y };
      ui.toast(`${hit.name} is ${Math.round(dShip)} units away — fly within scan range first.`);
      ui.log(`Course set for ${hit.name}.`, 'info', game.elapsed);
    }
  } else {
    const d = Math.hypot(wx, wy);
    const k = d > 2800 ? 2800 / d : 1;
    game.waypoint = { x: wx * k, y: wy * k };
  }
}

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  game.view.w = window.innerWidth;
  game.view.h = window.innerHeight;
  canvas.width = Math.round(game.view.w * dpr);
  canvas.height = Math.round(game.view.h * dpr);
  canvas.style.width = `${game.view.w}px`;
  canvas.style.height = `${game.view.h}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

input.setKeyHandler((code) => {
  sfx.unlockAudio();
  if (code === 'Enter' || code === 'Space') {
    if (game.state === 'title' || game.state === 'won' || game.state === 'lost') startGame();
  } else if (code === 'KeyR') {
    if (game.state === 'won' || game.state === 'lost' || game.state === 'paused') startGame();
  } else if (code === 'KeyE' && game.state === 'playing') tryDock();
  else if (code === 'KeyQ' && game.state === 'playing') {
    let best = null, bestD = Infinity;
    for (const b of game.targets) {
      const d = dist(game.ship.x, game.ship.y, b.x, b.y);
      if (d < bestD) { best = b; bestD = d; }
    }
    if (best) startScan(best);
  } else if (code === 'KeyP' && (game.state === 'playing' || game.state === 'paused')) {
    game.state = game.state === 'playing' ? 'paused' : 'playing';
    ui.toast(game.state === 'paused' ? 'Paused — press P to resume.' : 'Resumed.');
  } else if (code === 'KeyM') {
    game.muted = sfx.toggleMute();
    ui.toast(game.muted ? 'Sound muted.' : 'Sound on.');
  }
});

document.getElementById('start-btn').addEventListener('click', () => {
  if (game.state === 'title' || game.state === 'won' || game.state === 'lost') startGame();
});

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const click = input.takeClick();
  if (click) handleClick(click);
  update(dt);
  render(ctx, game, now / 1000);
  requestAnimationFrame(frame);
}

// ---- Screenshot modes: ?shot=start|play|discovery|end (deterministic staged states) ----
function setupShot(mode) {
  resetGame();
  if (mode === 'start') {
    game.state = 'title';
    ui.showTitle();
    game.camera.x = 200; game.camera.y = -100; game.camera.zoom = 0.7;
    ui.log('Expedition briefing loaded. SS Wayfarer ready on the inner lane.', 'info', 0);
    return;
  }
  game.state = 'playing';
  ui.hideOverlay();
  if (mode === 'play') {
    const ship = game.ship;
    ship.x = 620; ship.y = -180; ship.vx = 190; ship.vy = 60; ship.angle = 0.35;
    ship.fuel = 68; ship.thrusting = true;
    game.camera.x = ship.x; game.camera.y = ship.y; game.camera.zoom = 0.85;
    game.elapsed = 95; game.timeLeft = 265;
    game.credits = 120; game.ore = 35; game.relics = 1;
    const k = game.targets.find((b) => b.id === 'kestrel');
    const v = game.targets.find((b) => b.id === 'vermilion');
    k.scanned = true; k.surveyed = true; k.collected = true;
    v.scanned = true; v.surveyed = true;
    game.surveyed = 2;
    game.waypoint = { x: 900, y: 480 };
    ui.log('Expedition launched. SS Wayfarer leaving the inner lane.', 'info', 0);
    ui.log('Kestrel Hollow: 40 ore recovered · ◈ RELIC recovered (+150 cr)', 'good', 42);
    ui.log('Vermilion Reach: dune seas under a thin orange sky. A relic signal — dock to recover it.', 'good', 71);
    ui.log('Course set for Tideglass.', 'info', 95);
  } else if (mode === 'discovery') {
    const v = game.targets.find((b) => b.id === 'vermilion');
    const ship = game.ship;
    ship.x = v.x - 260; ship.y = v.y - 120; ship.vx = 40; ship.vy = 10; ship.angle = 0.4;
    ship.fuel = 74;
    game.camera.x = v.x - 60; game.camera.y = v.y; game.camera.zoom = 0.85;
    game.elapsed = 132; game.timeLeft = 228;
    game.credits = 145; game.ore = 40; game.relics = 1;
    v.scanned = true; v.surveyed = true;
    game.surveyed = 3;
    game.scan = { active: true, x: v.x, y: v.y, r: v.r, t: 0.7, duration: 1.2, target: v };
    ui.log('Expedition launched. SS Wayfarer leaving the inner lane.', 'info', 0);
    ui.log('Kestrel Hollow: 40 ore recovered · ◈ RELIC recovered (+150 cr)', 'good', 42);
    ui.log('Scanning Vermilion Reach…', 'info', 130);
    ui.log('Vermilion Reach: a relic signal in the glass flats — dock to recover it.', 'good', 132);
    ui.toast('◈ Relic signal confirmed on Vermilion Reach — dock to recover it.', 60000);
  } else if (mode === 'end') {
    game.relics = 5; game.surveyed = 8; game.credits = 1240; game.ore = 55;
    game.elapsed = 318; game.timeLeft = 42;
    game.ship.fuel = 31;
    for (const b of game.targets) { b.scanned = true; b.surveyed = true; }
    ui.log('Expedition launched. SS Wayfarer leaving the inner lane.', 'info', 0);
    ui.log('Gallowmere Deep: ◈ RELIC recovered (+150 cr) — the last one.', 'good', 301);
    ui.log('All five relics aboard. The Aureline system is fully charted.', 'good', 318);
    endGame(true, 'All five relics of the First Expedition are aboard.');
  }
  ui.update(game);
}

// ---- Boot ----
resetGame();
const shot = params.get('shot');
if (shot) setupShot(shot);
else ui.showTitle();

// Test / automation handle (used by the local Playwright verification only).
window.__game = {
  game,
  state: () => game.state,
  start: startGame,
  warp(x, y) {
    game.ship.x = x; game.ship.y = y;
    game.ship.vx = 0; game.ship.vy = 0;
    game.camera.x = x; game.camera.y = y;
  },
  setVel(vx, vy) { game.ship.vx = vx; game.ship.vy = vy; },
  setFuel(v) { game.ship.fuel = v; },
  setTimeLeft(v) { game.timeLeft = v; game.elapsed = MISSION_SECONDS - v; },
};

requestAnimationFrame(frame);
