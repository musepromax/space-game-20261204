// Canvas rendering for Stellar Drift: starfield, star, worlds, ship, effects, minimap.

import { clamp } from './rng.js';
import { WORLD_RADIUS, SCAN_RANGE } from './world.js';

export function createCamera() {
  return { x: 0, y: 0, zoom: 0.8 };
}

function w2s(cam, w, h, wx, wy) {
  return [(wx - cam.x) * cam.zoom + w / 2, (wy - cam.y) * cam.zoom + h / 2];
}

function drawLabel(ctx, x, y, text, sub, color) {
  ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillText(text, x + 1, y + 1);
  ctx.fillStyle = color || '#dfe9ff';
  ctx.fillText(text, x, y);
  if (sub) {
    ctx.font = '11px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#ffc857';
    ctx.fillText(sub, x, y + 14);
  }
}

function drawBody(ctx, b, t, cam, w, h) {
  const [sx, sy] = w2s(cam, w, h, b.x, b.y);
  const r = Math.max(3, b.r * cam.zoom);
  if (sx < -r - 80 || sx > w + r + 80 || sy < -r - 80 || sy > h + r + 80) return;

  ctx.save();
  ctx.translate(sx, sy);

  if (b.kind === 'station') {
    // Rotating ring station: hub, spokes, outer ring, blinking dock light.
    ctx.rotate(t * 0.25);
    ctx.strokeStyle = b.color; ctx.lineWidth = Math.max(2, 5 * cam.zoom);
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.moveTo(Math.cos(a) * r * 0.25, Math.sin(a) * r * 0.25);
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.stroke();
    ctx.rotate(-t * 0.25);
    ctx.fillStyle = b.dark;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = (Math.floor(t * 2) % 2 === 0) ? '#7be495' : '#2c7a45';
    ctx.beginPath(); ctx.arc(0, -r * 0.32, Math.max(2, 3 * cam.zoom), 0, Math.PI * 2); ctx.fill();
  } else if (b.kind === 'derelict') {
    ctx.rotate(-0.5 + Math.sin(t * 0.2) * 0.05);
    ctx.fillStyle = b.color;
    ctx.beginPath(); ctx.ellipse(0, 0, r * 1.3, r * 0.45, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = b.dark;
    ctx.beginPath(); ctx.ellipse(-r * 0.5, 0, r * 0.3, r * 0.28, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3a2f22';
    ctx.fillRect(-r * 0.2, -r * 0.1, r * 0.7, r * 0.2);
  } else {
    ctx.fillStyle = b.color;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = b.dark;
    if (b.kind === 'rock' || b.kind === 'cache') {
      const craters = [[-0.3, 0.2, 0.22], [0.35, -0.3, 0.16], [0.1, 0.45, 0.13], [-0.45, -0.35, 0.1]];
      for (const [cx, cy, cr] of craters) {
        ctx.beginPath(); ctx.arc(cx * r, cy * r, cr * r, 0, Math.PI * 2); ctx.fill();
      }
    } else if (b.kind === 'desert') {
      ctx.strokeStyle = b.dark; ctx.lineWidth = Math.max(1.5, 3 * cam.zoom);
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath(); ctx.arc(0, i * r * 0.45, r * 0.85, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
      }
    } else if (b.kind === 'ocean') {
      ctx.strokeStyle = 'rgba(220,240,255,0.55)'; ctx.lineWidth = Math.max(1.5, 2.5 * cam.zoom);
      for (let i = 0; i < 3; i++) {
        ctx.beginPath(); ctx.arc(-r * 0.2 + i * r * 0.2, -r * 0.3 + i * r * 0.25, r * (0.35 + i * 0.08), Math.PI * 0.1, Math.PI * 0.9); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath(); ctx.ellipse(0, -r * 0.82, r * 0.5, r * 0.16, 0, 0, Math.PI * 2); ctx.fill();
    } else if (b.kind === 'ice') {
      ctx.strokeStyle = 'rgba(90,140,170,0.8)'; ctx.lineWidth = Math.max(1, 2 * cam.zoom);
      ctx.beginPath(); ctx.moveTo(-r * 0.7, -r * 0.2); ctx.lineTo(-r * 0.1, r * 0.1); ctx.lineTo(r * 0.5, -r * 0.45); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-r * 0.2, r * 0.6); ctx.lineTo(r * 0.3, r * 0.2); ctx.stroke();
    } else if (b.kind === 'gas') {
      ctx.save();
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.clip();
      ctx.fillStyle = b.dark;
      for (let i = -2; i <= 2; i++) {
        ctx.fillRect(-r, i * r * 0.42 - r * 0.09, r * 2, r * 0.18);
      }
      ctx.fillStyle = '#e8a34c';
      ctx.beginPath(); ctx.ellipse(r * 0.35, r * 0.25, r * 0.22, r * 0.13, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      // Ring, tilted.
      ctx.strokeStyle = 'rgba(200,180,230,0.5)'; ctx.lineWidth = Math.max(1.5, 3 * cam.zoom);
      ctx.beginPath(); ctx.ellipse(0, 0, r * 1.5, r * 0.32, -0.25, 0, Math.PI * 2); ctx.stroke();
    }
  }

  // Scanned marker: a thin ring + status under the name.
  if (b.scanned) {
    ctx.strokeStyle = 'rgba(123,228,149,0.8)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(0, 0, r + 6, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();

  const sub = !b.scanned
    ? '◆ uncharted'
    : b.collected
      ? '✓ cleared'
      : b.relic
        ? '◈ relic aboard'
        : b.fuel ? '⛽ fuel depot' : b.trade ? '$ sells ore' : b.ore > 0 ? `⛏ ore ${b.ore}` : '· surveyed';
  drawLabel(ctx, sx, sy - r - 10, b.name, sub);
}

function drawShip(ctx, ship, t, cam, w, h) {
  const [sx, sy] = w2s(cam, w, h, ship.x, ship.y);
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(ship.angle);
  const s = clamp(cam.zoom, 0.5, 1.6) * 1.2;
  // Engine flame, flickering while thrusting.
  if (ship.thrusting) {
    const fl = 16 + Math.random() * 10;
    ctx.fillStyle = 'rgba(255,180,80,0.9)';
    ctx.beginPath(); ctx.moveTo(-10 * s, -5 * s); ctx.lineTo((-10 - fl) * s, 0); ctx.lineTo(-10 * s, 5 * s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,240,180,0.95)';
    ctx.beginPath(); ctx.moveTo(-10 * s, -2.5 * s); ctx.lineTo((-10 - fl * 0.55) * s, 0); ctx.lineTo(-10 * s, 2.5 * s); ctx.closePath(); ctx.fill();
  }
  // Hull: a swept survey skiff, amber stripe, glass cockpit.
  ctx.fillStyle = '#dfe9ff';
  ctx.beginPath(); ctx.moveTo(16 * s, 0); ctx.lineTo(-10 * s, -9 * s); ctx.lineTo(-6 * s, 0); ctx.lineTo(-10 * s, 9 * s); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffc857';
  ctx.beginPath(); ctx.moveTo(16 * s, 0); ctx.lineTo(4 * s, -3.5 * s); ctx.lineTo(4 * s, 3.5 * s); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#3f8fd2';
  ctx.beginPath(); ctx.arc(6 * s, 0, 3 * s, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // Faint scan-range ring around the ship.
  ctx.strokeStyle = 'rgba(120,180,255,0.10)';
  ctx.setLineDash([4, 10]);
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(sx, sy, SCAN_RANGE * cam.zoom, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
}

function drawMinimap(ctx, game, w, h) {
  const size = 168, pad = 14;
  const x0 = w - size - pad, y0 = h - size - pad;
  const scale = size / 2 / (WORLD_RADIUS + 150);
  const cx = x0 + size / 2, cy = y0 + size / 2;
  ctx.save();
  ctx.fillStyle = 'rgba(8,14,28,0.82)';
  ctx.strokeStyle = 'rgba(120,180,255,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect(x0, y0, size, size, 10); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#8fa3c8';
  ctx.font = '600 10px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('CHART · AURELINE', x0 + 8, y0 + 15);
  // Star.
  ctx.fillStyle = '#ffd27d';
  ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill();
  // Belt ring.
  ctx.strokeStyle = 'rgba(160,170,190,0.35)';
  ctx.beginPath(); ctx.arc(cx, cy, 1770 * scale, 0, Math.PI * 2); ctx.stroke();
  for (const b of game.targets) {
    const bx = cx + b.x * scale, by = cy + b.y * scale;
    ctx.fillStyle = b.scanned ? '#7be495' : b.color;
    ctx.beginPath(); ctx.arc(bx, by, b.kind === 'gas' ? 5 : 3.5, 0, Math.PI * 2); ctx.fill();
    if (b.relic && b.scanned && !b.collected) {
      ctx.strokeStyle = '#ffc857'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(bx, by, 7, 0, Math.PI * 2); ctx.stroke();
    }
  }
  // Ship.
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(cx + game.ship.x * scale, cy + game.ship.y * scale, 3, 0, Math.PI * 2); ctx.fill();
  // Waypoint.
  if (game.waypoint) {
    ctx.strokeStyle = '#ffc857'; ctx.lineWidth = 1.5;
    const wx = cx + game.waypoint.x * scale, wy = cy + game.waypoint.y * scale;
    ctx.beginPath(); ctx.moveTo(wx - 5, wy); ctx.lineTo(wx + 5, wy); ctx.moveTo(wx, wy - 5); ctx.lineTo(wx, wy + 5); ctx.stroke();
  }
  ctx.restore();
}

export function render(ctx, game, t) {
  const { w, h } = game.view;
  const cam = game.camera;
  const ship = game.ship;

  // Deep space background.
  const bg = ctx.createRadialGradient(w / 2, h / 2, 80, w / 2, h / 2, Math.max(w, h) * 0.75);
  bg.addColorStop(0, '#0a1226');
  bg.addColorStop(0.55, '#060a18');
  bg.addColorStop(1, '#03040a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Parallax starfield.
  for (const s of game.world.starfield) {
    const par = [0.25, 0.5, 1][s.layer];
    const sx = ((s.x - cam.x * par) * cam.zoom + w / 2 + w * 4) % w;
    const sy = ((s.y - cam.y * par) * cam.zoom + h / 2 + h * 4) % h;
    const tw = 0.55 + 0.45 * Math.sin(t * 1.5 + s.tw);
    ctx.globalAlpha = tw * (0.5 + s.layer * 0.25);
    ctx.fillStyle = s.layer === 2 ? '#cfe0ff' : '#9fb4d8';
    ctx.beginPath(); ctx.arc(sx, sy, s.r * (0.7 + cam.zoom * 0.4), 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Orbit guides.
  ctx.strokeStyle = 'rgba(120,180,255,0.10)';
  ctx.lineWidth = 1;
  for (const b of game.world.bodies) {
    const [sx, sy] = w2s(cam, w, h, 0, 0);
    ctx.beginPath(); ctx.arc(sx, sy, b.orbit * cam.zoom, 0, Math.PI * 2); ctx.stroke();
  }

  // The star, with glow.
  const [stx, sty] = w2s(cam, w, h, game.world.star.x, game.world.star.y);
  const sr = game.world.star.r * cam.zoom;
  const glow = ctx.createRadialGradient(stx, sty, sr * 0.2, stx, sty, sr * 3.2);
  glow.addColorStop(0, 'rgba(255,190,90,0.55)');
  glow.addColorStop(0.4, 'rgba(255,140,60,0.18)');
  glow.addColorStop(1, 'rgba(255,140,60,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(stx, sty, sr * 3.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd27d';
  ctx.beginPath(); ctx.arc(stx, sty, sr, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath(); ctx.arc(stx, sty, sr * 0.72, 0, Math.PI * 2); ctx.fill();
  drawLabel(ctx, stx, sty - sr - 12, 'Aureline', '★ class-G star');

  // Asteroid belt.
  for (const a of game.world.asteroids) {
    const [ax, ay] = w2s(cam, w, h, a.x, a.y);
    const ar = Math.max(2, a.r * cam.zoom);
    if (ax < -ar || ax > w + ar || ay < -ar || ay > h + ar) continue;
    ctx.save();
    ctx.translate(ax, ay); ctx.rotate(a.rot + t * a.spin * 0.2);
    ctx.fillStyle = '#6d7686';
    ctx.beginPath();
    ctx.moveTo(-ar, -ar * 0.4); ctx.lineTo(-ar * 0.3, -ar); ctx.lineTo(ar * 0.8, -ar * 0.5);
    ctx.lineTo(ar, ar * 0.4); ctx.lineTo(ar * 0.2, ar); ctx.lineTo(-ar * 0.7, ar * 0.6);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  // Worlds, derelict, cache.
  for (const b of game.targets) drawBody(ctx, b, t, cam, w, h);

  // Waypoint line from ship.
  if (game.waypoint && !ship.docked) {
    const [sx, sy] = w2s(cam, w, h, ship.x, ship.y);
    const [wx, wy] = w2s(cam, w, h, game.waypoint.x, game.waypoint.y);
    ctx.strokeStyle = 'rgba(255,200,87,0.45)';
    ctx.setLineDash([6, 8]);
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(wx, wy); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ffc857';
    ctx.beginPath(); ctx.arc(wx, wy, 5, 0, Math.PI * 2); ctx.fill();
  }

  // Scan ring effect: bright expanding rings plus a pulsing dashed ring on the target.
  if (game.scan && game.scan.active) {
    const p = 1 - game.scan.t / game.scan.duration;
    const [sx, sy] = w2s(cam, w, h, game.scan.x, game.scan.y);
    ctx.strokeStyle = `rgba(123,228,149,${0.95 * p})`;
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(sx, sy, (game.scan.r + (1 - p) * 90) * cam.zoom, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = `rgba(123,228,149,${0.6 * p})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(sx, sy, (game.scan.r + (1 - p) * 130) * cam.zoom, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(123,228,149,0.9)';
    ctx.setLineDash([8, 8]);
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(sx, sy, (game.scan.r + 14 + Math.sin(t * 6) * 4) * cam.zoom, t * 0.8, t * 0.8 + Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }

  // Particles.
  for (const p of game.particles) {
    const [px, py] = w2s(cam, w, h, p.x, p.y);
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(px, py, Math.max(1, p.size * cam.zoom), 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  drawShip(ctx, ship, t, cam, w, h);
  drawMinimap(ctx, game, w, h);

  // Solar flare warning wash.
  if (game.world.flare.active) {
    ctx.fillStyle = 'rgba(255,120,60,0.07)';
    ctx.fillRect(0, 0, w, h);
  }
}
