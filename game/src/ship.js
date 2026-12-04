'use strict';
/*
 * ship.js — the Kestrel's flight model: rotation, thrust (which burns fuel
 * and throws a cone of exhaust sparks), braking, honest inertia with no
 * hidden damping, and what happens when the ship meets a planet too fast —
 * scrapes, bounces and hull damage.
 */

function updateShip(dt) {
  const s = G.ship;

  // --- flight model: thrust, rotation, brake, honest inertia
  const rot = 2.9;
  if (keys.KeyA || keys.ArrowLeft) s.angle -= rot * dt;
  if (keys.KeyD || keys.ArrowRight) s.angle += rot * dt;
  G.thrusting = false;
  if ((keys.KeyW || keys.ArrowUp) && G.fuel > 0) {
    const ACC = 165;
    s.vx += Math.cos(s.angle) * ACC * dt;
    s.vy += Math.sin(s.angle) * ACC * dt;
    G.fuel = Math.max(0, G.fuel - 5.2 * dt);
    G.thrusting = true;
    // Exhaust: a cone of sparks behind the ship.
    const bx = s.x - Math.cos(s.angle) * (SHIP_R + 3);
    const by = s.y - Math.sin(s.angle) * (SHIP_R + 3);
    for (let i = 0; i < 2; i++) {
      const jitter = (Math.random() - 0.5) * 0.5;
      const a = s.angle + Math.PI + jitter;
      const sp = 90 + Math.random() * 70;
      G.particles.push({
        x: bx, y: by, vx: Math.cos(a) * sp + s.vx * 0.4, vy: Math.sin(a) * sp + s.vy * 0.4,
        life: 0.34 + Math.random() * 0.2, maxLife: 0.5,
        col: Math.random() < 0.4 ? '#ffd27f' : '#ff9a3c', size: 1.4 + Math.random() * 1.8,
      });
    }
  }
  G.braking = false;
  if ((keys.KeyS || keys.ArrowDown) && G.fuel > 0) {
    const damp = Math.pow(0.12, dt);
    if (Math.hypot(s.vx, s.vy) > 2) {
      s.vx *= damp; s.vy *= damp;
      G.fuel = Math.max(0, G.fuel - 2.4 * dt);
      G.braking = true;
    }
  }
  s.x += s.vx * dt;
  s.y += s.vy * dt;
  s.x = clamp(s.x, SHIP_R, WORLD - SHIP_R);
  s.y = clamp(s.y, SHIP_R, WORLD - SHIP_R);

  // --- planet contact: scrape, bounce, or (handled elsewhere) land
  for (const p of G.world.planets) {
    const d = Math.hypot(s.x - p.x, s.y - p.y);
    const minD = p.r + SHIP_R;
    if (d < minD) {
      const nx = (s.x - p.x) / (d || 1), ny = (s.y - p.y) / (d || 1);
      const vn = s.vx * nx + s.vy * ny;
      const impact = -vn;
      s.x = p.x + nx * minD; s.y = p.y + ny * minD;
      if (vn < 0) { s.vx -= (1.45) * vn * nx; s.vy -= (1.45) * vn * ny; }
      if (impact > 105) {
        const dmg = Math.round((impact - 105) * 0.14);
        if (dmg > 0) {
          G.hull -= dmg;
          G.shake = Math.min(14, 4 + dmg * 0.5);
          addLog('Hard impact on ' + p.name + ' — hull -' + dmg + '.', 'bad');
          AudioSys.thud();
          spawnParticles(s.x, s.y, 18, '#ff7a5c', 90, 0.7);
          if (G.hull <= 0) {
            G.hull = 0;
            G.state = 'lose';
            G.loseReason = 'The Kestrel broke up against ' + p.name + '. The Reach keeps another ship.';
            AudioSys.alarm();
          }
        }
      }
    }
  }
}
