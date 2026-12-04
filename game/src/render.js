'use strict';
/*
 * render.js — drawing the sector: the parallax starfield and nebulae, the
 * worlds with their atmosphere glow and turning surface bands, Aegis
 * Station's beacon, the Kestrel herself with her engine flame, and the
 * render() that composes a frame and hands over to the HUD and screens.
 */

function drawBackground() {
  ctx.fillStyle = '#050914';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Nebulae drift at half parallax.
  for (const nb of G.world.nebulae) {
    const x = nb.x - G.camX * 0.5 - VIEW_W * 0.25;
    const y = nb.y - G.camY * 0.5 - VIEW_H * 0.25;
    if (x + nb.r < 0 || y + nb.r < 0 || x - nb.r > VIEW_W || y - nb.r > VIEW_H) continue;
    const gr = ctx.createRadialGradient(x, y, 0, x, y, nb.r);
    gr.addColorStop(0, nb.col + '0.20)');
    gr.addColorStop(1, nb.col + '0)');
    ctx.fillStyle = gr;
    ctx.fillRect(x - nb.r, y - nb.r, nb.r * 2, nb.r * 2);
  }
  // Three star layers, each with its own parallax and twinkle.
  const factors = [0.25, 0.5, 0.8];
  for (let L = 0; L < 3; L++) {
    const f = factors[L];
    for (const st of G.world.layers[L]) {
      const x = st.x - G.camX * f;
      const y = st.y - G.camY * f;
      if (x < -4 || y < -4 || x > VIEW_W + 4 || y > VIEW_H + 4) continue;
      const tw = 0.55 + 0.45 * Math.sin(G.time * 1.7 + st.tw);
      ctx.globalAlpha = (0.35 + L * 0.3) * tw;
      ctx.fillStyle = L === 2 ? '#eaf2ff' : '#b9c9e8';
      ctx.beginPath();
      ctx.arc(x, y, st.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function drawPlanet(p) {
  const x = p.x - G.camX, y = p.y - G.camY;
  if (x + p.r + 90 < 0 || y + p.r + 90 < 0 || x - p.r - 90 > VIEW_W || y - p.r - 90 > VIEW_H) return;
  const style = KIND_STYLE[p.kind];
  // Atmosphere glow.
  const glow = ctx.createRadialGradient(x, y, p.r * 0.6, x, y, p.r * 1.9);
  glow.addColorStop(0, style.glow + '0.30)');
  glow.addColorStop(1, style.glow + '0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - p.r * 2, y - p.r * 2, p.r * 4, p.r * 4);
  // Body with a terminator: light from the upper left.
  const body = ctx.createRadialGradient(x - p.r * 0.4, y - p.r * 0.4, p.r * 0.15, x, y, p.r * 1.05);
  body.addColorStop(0, shade(style.base, 1.25));
  body.addColorStop(0.55, style.base);
  body.addColorStop(1, shade(style.base, 0.42));
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(x, y, p.r, 0, Math.PI * 2);
  ctx.fill();
  // Surface bands, clipped to the disc and slowly turning.
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, p.r, 0, Math.PI * 2);
  ctx.clip();
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < p.bands; i++) {
    const yy = y - p.r + ((i + 0.5) / p.bands) * p.r * 2;
    const off = Math.sin(p.spin + i * 1.7) * p.r * 0.22;
    ctx.beginPath();
    ctx.ellipse(x + off, yy, p.r * 0.95, p.r * 0.13, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 0.20;
  ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.ellipse(x + p.r * 0.45, y + p.r * 0.3, p.r * 0.8, p.r * 0.95, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.globalAlpha = 1;
  // Rim.
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(x, y, p.r, 0, Math.PI * 2);
  ctx.stroke();
  // Scan ring while a scan is under way.
  if (G.scanTarget === p && G.scanProgress > 0) {
    ctx.strokeStyle = '#8ef2ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, p.r + 14, -Math.PI / 2, -Math.PI / 2 + G.scanProgress * Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(142,242,255,0.3)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, p.r + 14, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Name plate.
  ctx.font = '600 13px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  const label = p.scanned ? p.name + ' — ' + KIND_STYLE[p.kind].label : p.name;
  ctx.fillStyle = 'rgba(3,6,16,0.55)';
  const w = ctx.measureText(label).width + 16;
  ctx.fillRect(x - w / 2, y + p.r + 10, w, 20);
  ctx.fillStyle = p.scanned ? '#eaf2ff' : '#aebadd';
  ctx.fillText(label, x, y + p.r + 24);
  if (p.looted) {
    ctx.fillStyle = 'rgba(234,242,255,0.75)';
    ctx.font = '11px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('surveyed', x, y + p.r + 44);
  }
}

function drawBeacon() {
  const h = G.world.home;
  const x = h.x - G.camX, y = h.y - G.camY;
  const pulse = 0.5 + 0.5 * Math.sin(G.time * 2.2);
  ctx.save();
  ctx.translate(x, y);
  // Range ring.
  ctx.strokeStyle = 'rgba(126,255,178,' + (0.10 + pulse * 0.08) + ')';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 130, 0, Math.PI * 2);
  ctx.stroke();
  // The station: a ring, spokes and a warm core.
  ctx.rotate(G.time * 0.15);
  ctx.strokeStyle = '#9fd8ff';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, 0, 34, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 3;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 10, Math.sin(a) * 10);
    ctx.lineTo(Math.cos(a) * 34, Math.sin(a) * 34);
    ctx.stroke();
  }
  ctx.rotate(-G.time * 0.15);
  const core = ctx.createRadialGradient(0, 0, 0, 0, 0, 16);
  core.addColorStop(0, '#fff3c4');
  core.addColorStop(1, 'rgba(255,190,80,0.15)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(0, 0, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  if (G.state === 'title') return; // the title screen speaks for itself
  ctx.font = '600 13px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#cfe6ff';
  ctx.fillText('AEGIS STATION — HOME', x, y + 62);
  if (G.artifacts >= ARTIFACT_TOTAL) {
    ctx.fillStyle = '#7effb2';
    ctx.fillText('ALL ARTIFACTS ABOARD — DOCK TO FINISH', x, y + 82);
  }
}

function drawShip() {
  const s = G.ship;
  const x = s.x - G.camX, y = s.y - G.camY;
  ctx.save();
  ctx.translate(x, y);
  // Engine flame first, under the hull.
  if (G.thrusting) {
    const flick = 14 + Math.random() * 10;
    const fg = ctx.createLinearGradient(-SHIP_R, 0, -SHIP_R - flick, 0);
    fg.addColorStop(0, 'rgba(255,220,150,0.95)');
    fg.addColorStop(0.4, 'rgba(255,150,60,0.8)');
    fg.addColorStop(1, 'rgba(255,80,30,0)');
    ctx.fillStyle = fg;
    ctx.save();
    ctx.rotate(s.angle);
    ctx.beginPath();
    ctx.moveTo(-SHIP_R + 2, -4.5);
    ctx.lineTo(-SHIP_R - flick, 0);
    ctx.lineTo(-SHIP_R + 2, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.rotate(s.angle);
  // Hull: a sleek dart with a lit canopy.
  const hg = ctx.createLinearGradient(0, -8, 0, 8);
  hg.addColorStop(0, '#f4f8ff');
  hg.addColorStop(0.5, '#aebfe0');
  hg.addColorStop(1, '#5f7195');
  ctx.fillStyle = hg;
  ctx.beginPath();
  ctx.moveTo(16, 0);
  ctx.lineTo(-6, -5);
  ctx.lineTo(-12, -11);
  ctx.lineTo(-9, 0);
  ctx.lineTo(-12, 11);
  ctx.lineTo(-6, 5);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(10,18,40,0.65)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#8ef2ff';
  ctx.beginPath();
  ctx.arc(5, 0, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  if (G.braking) {
    ctx.fillStyle = 'rgba(142,242,255,0.8)';
    ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BRAKING', x, y - 24);
  }
}

function render() {
  ctx.save();
  if (G.shake > 0) {
    ctx.translate((Math.random() - 0.5) * G.shake, (Math.random() - 0.5) * G.shake);
  }
  drawBackground();
  drawBeacon();
  for (const p of G.world.planets) drawPlanet(p);
  drawParticles();
  if (G.state !== 'title') drawShip();
  ctx.restore();

  if (G.state === 'play' || G.state === 'paused' || G.state === 'landed') drawHUD();
  if (G.state === 'title') drawTitle();
  if (G.state === 'landed') drawLanded();
  if (G.state === 'paused') drawPaused();
  if (G.state === 'win') drawEnd(true);
  if (G.state === 'lose') drawEnd(false);
}
