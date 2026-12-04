'use strict';
/*
 * particles.js — the particle system: engine exhaust sparks, harvest bursts
 * and artifact celebrations. Spawning (called by the flight model and the
 * discovery code), the per-frame drift and fade, and the drawing.
 */

function spawnParticles(x, y, n, col, spread, life) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = (0.3 + Math.random() * 0.7) * spread;
    G.particles.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      life: life * (0.5 + Math.random() * 0.5), maxLife: life,
      col, size: 1 + Math.random() * 2.2,
    });
  }
}

// Particles always drift and fade, whatever state the game is in.
function updateParticles(dt) {
  for (let i = G.particles.length - 1; i >= 0; i--) {
    const pt = G.particles[i];
    pt.life -= dt;
    if (pt.life <= 0) { G.particles.splice(i, 1); continue; }
    pt.x += pt.vx * dt; pt.y += pt.vy * dt;
    pt.vx *= 0.98; pt.vy *= 0.98;
  }
}

function drawParticles() {
  for (const pt of G.particles) {
    const x = pt.x - G.camX, y = pt.y - G.camY;
    if (x < -6 || y < -6 || x > VIEW_W + 6 || y > VIEW_H + 6) continue;
    ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
    ctx.fillStyle = pt.col;
    ctx.beginPath();
    ctx.arc(x, y, pt.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}
