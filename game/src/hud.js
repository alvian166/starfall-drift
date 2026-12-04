'use strict';
/*
 * hud.js — the flight HUD: the fuel and hull bars, the artifact and data
 * score block, the sector minimap, the Discovery Log panel, and the
 * contextual prompts and buttons that tell the pilot what a world in range
 * offers — scan it, land on it, or beware of it.
 */

function bar(x, y, w, h, frac, colA, colB, label, value) {
  ctx.fillStyle = 'rgba(6,10,24,0.72)';
  ctx.fillRect(x - 6, y - 6, w + 12, h + 24);
  ctx.strokeStyle = 'rgba(120,150,220,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x - 6, y - 6, w + 12, h + 24);
  ctx.fillStyle = 'rgba(10,16,34,0.9)';
  ctx.fillRect(x, y, w, h);
  const grad = ctx.createLinearGradient(x, y, x + w, y);
  grad.addColorStop(0, colA);
  grad.addColorStop(1, colB);
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w * clamp(frac, 0, 1), h);
  ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#dfe9ff';
  ctx.fillText(label, x, y + h + 14);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#9fb4dd';
  ctx.fillText(value, x + w, y + h + 14);
}

function drawHUD() {
  const s = G.ship;
  bar(18, 16, 210, 13, G.fuel / G.fuelMax, '#ffb35c', '#ff7847', 'FUEL', Math.round(G.fuel) + ' / ' + G.fuelMax);
  bar(18, 58, 210, 13, G.hull / G.hullMax, '#7effb2', '#2fbf71', 'HULL', Math.round(G.hull) + ' / ' + G.hullMax);
  // Score block.
  ctx.fillStyle = 'rgba(6,10,24,0.72)';
  ctx.fillRect(12, 100, 222, 64);
  ctx.strokeStyle = 'rgba(120,150,220,0.35)';
  ctx.strokeRect(12, 100, 222, 64);
  ctx.font = '600 15px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f2c14e';
  ctx.fillText('◆ ARTIFACTS  ' + G.artifacts + ' / ' + ARTIFACT_TOTAL, 24, 124);
  ctx.fillStyle = '#9fd8ff';
  ctx.fillText('DATA  ' + G.data, 24, 148);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#dfe9ff';
  ctx.fillText(fmtTime(G.playTime), 222, 148);

  drawMinimap();
  drawLog();
  drawPrompts();
}

function drawMinimap() {
  const MW = 188, MH = 188, MX = VIEW_W - MW - 16, MY = 16;
  const k = MW / WORLD;
  ctx.fillStyle = 'rgba(6,10,24,0.78)';
  ctx.fillRect(MX, MY, MW, MH);
  ctx.strokeStyle = 'rgba(120,150,220,0.4)';
  ctx.strokeRect(MX, MY, MW, MH);
  // Viewport.
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.strokeRect(MX + G.camX * k, MY + G.camY * k, VIEW_W * k, VIEW_H * k);
  for (const p of G.world.planets) {
    const x = MX + p.x * k, y = MY + p.y * k;
    if (!p.scanned) ctx.fillStyle = '#5d6a84';
    else if (p.kind === 'artifact' && !p.looted) ctx.fillStyle = '#f2c14e';
    else ctx.fillStyle = KIND_STYLE[p.kind].base;
    ctx.beginPath();
    ctx.arc(x, y, p.scanned ? 3.4 : 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  const h = G.world.home;
  ctx.strokeStyle = '#7effb2';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(MX + h.x * k, MY + h.y * k, 5, 0, Math.PI * 2);
  ctx.stroke();
  const s = G.ship;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(MX + s.x * k, MY + s.y * k, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = '600 10px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#8fa3c8';
  ctx.fillText('SECTOR MAP — VESPER REACH', MX + 2, MY + MH + 14);
}

function drawLog() {
  const LW = 372, LX = VIEW_W - LW - 16, LY = 232;
  const entries = G.log.slice(-7);
  const LH = 30 + entries.length * 19;
  ctx.fillStyle = 'rgba(6,10,24,0.66)';
  ctx.fillRect(LX, LY, LW, LH);
  ctx.strokeStyle = 'rgba(120,150,220,0.3)';
  ctx.strokeRect(LX, LY, LW, LH);
  ctx.font = '700 11px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#8fa3c8';
  ctx.fillText('DISCOVERY LOG', LX + 12, LY + 20);
  ctx.font = '12.5px "Segoe UI", system-ui, sans-serif';
  entries.forEach((e, i) => {
    ctx.fillStyle = e.kind === 'great' ? '#f2c14e' : e.kind === 'good' ? '#7effb2' : e.kind === 'bad' ? '#ff9a7a' : '#c9d6f2';
    const txt = e.text.length > 52 ? e.text.slice(0, 51) + '…' : e.text;
    ctx.fillText(txt, LX + 12, LY + 42 + i * 19);
  });
}

function drawPrompts() {
  const s = G.ship;
  const near = nearestPlanet(170);
  const home = G.world.home;
  const homeD = Math.hypot(s.x - home.x, s.y - home.y);
  let msg = '';
  G.buttons.scan = null; G.buttons.land = null;
  if (G.artifacts >= ARTIFACT_TOTAL) {
    msg = 'All artifacts secured — return to Aegis Station (' + Math.round(homeD) + 'm).';
  } else if (near && !near.scanned) {
    msg = near.name + ' in scan range — hold E to scan.';
    G.buttons.scan = { x: VIEW_W / 2 - 130, y: VIEW_H - 92, w: 120, h: 34 };
  } else if (near && near.scanned) {
    const speed = Math.hypot(s.vx, s.vy);
    const d = Math.hypot(s.x - near.x, s.y - near.y) - near.r;
    if (d < 60 && speed <= 55) {
      msg = near.name + ' — landing window open. Press L to land.';
      G.buttons.land = { x: VIEW_W / 2 + 10, y: VIEW_H - 92, w: 120, h: 34 };
    } else if (d < 60) {
      msg = 'Too fast to land on ' + near.name + ' — brake (S) to under 55 m/s.';
    } else {
      msg = near.name + ' scanned: ' + KIND_STYLE[near.kind].label + '. Close to ' + Math.round(d) + 'm and slow down to land.';
    }
  }
  // Contextual buttons.
  for (const [key, label] of [['scan', '◉ SCAN (E)'], ['land', '▼ LAND (L)']]) {
    const b = G.buttons[key];
    if (!b) continue;
    const active = key === 'scan' && G.scanTarget;
    ctx.fillStyle = active ? 'rgba(38,110,140,0.92)' : 'rgba(10,20,44,0.88)';
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.strokeStyle = '#8ef2ff';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(b.x, b.y, b.w, b.h);
    ctx.fillStyle = '#eaf7ff';
    ctx.font = '600 14px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, b.x + b.w / 2, b.y + 22);
  }
  if (msg) {
    ctx.font = '600 15px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    const w = ctx.measureText(msg).width + 30;
    ctx.fillStyle = 'rgba(4,8,20,0.72)';
    ctx.fillRect(VIEW_W / 2 - w / 2, VIEW_H - 52, w, 30);
    ctx.fillStyle = '#ffe9b0';
    ctx.fillText(msg, VIEW_W / 2, VIEW_H - 32);
  }
  // Low-fuel warning.
  if (G.fuel < 25 && G.state === 'play') {
    ctx.font = '700 13px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = Math.sin(G.time * 6) > 0 ? '#ff8a6a' : '#ffb35c';
    ctx.fillText('⚠ FUEL LOW — FIND CRYSTAL FIELDS', VIEW_W / 2, 34);
  }
  // Controls reminder.
  ctx.font = '12px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(160,180,220,0.8)';
  ctx.fillText('W/↑ thrust · A D/← → turn · S/↓ brake · E scan · L land · P pause', 16, VIEW_H - 14);
}
