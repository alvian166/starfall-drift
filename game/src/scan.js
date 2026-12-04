'use strict';
/*
 * scan.js — discovery: finding the nearest world, the hold-to-scan sweep
 * that reveals what a world holds, and landing — where the scan's promise is
 * kept: fuel crystals, archive data, artifacts, storm damage, ruins, or an
 * honestly barren rock. Every outcome is written to the Discovery Log.
 */

function nearestPlanet(maxD) {
  const s = G.ship;
  let best = null, bestD = maxD;
  for (const p of G.world.planets) {
    const d = Math.hypot(s.x - p.x, s.y - p.y) - p.r;
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

function tryLand() {
  const p = nearestPlanet(60);
  if (!p) return;
  const s = G.ship;
  const speed = Math.hypot(s.vx, s.vy);
  if (speed > 55) return;
  landOn(p);
}

function landOn(p) {
  const s = G.ship;
  p.visited = true;
  G.landedOn = p;
  G.state = 'landed';
  s.vx = 0; s.vy = 0;
  const lines = [];
  if (!p.scanned) {
    lines.push('An unscanned descent — the Kestrel lands blind and careful.');
  }
  if (p.looted) {
    lines.push(p.name + ' again. Nothing left here but ' + 'footprints and quiet.');
    G.landedText = lines;
    addLog('Landed on ' + p.name + ' — already surveyed.', 'info');
    return;
  }
  p.looted = true;
  if (p.kind === 'crystals') {
    const got = Math.min(p.fuelYield, G.fuelMax - G.fuel);
    G.fuel += got;
    lines.push(p.note);
    lines.push('Fuel cells topped up: +' + got + ' fuel.');
    addLog(p.name + ': harvested fuel crystals (fuel +' + got + ').', 'good');
    AudioSys.collect();
    spawnParticles(s.x, s.y, 22, '#59d8c9', 60, 0.9);
  } else if (p.kind === 'data') {
    G.data += p.dataYield;
    lines.push(p.note);
    lines.push('Archives recovered: +' + p.dataYield + ' data.');
    addLog(p.name + ': archive cache recovered (+' + p.dataYield + ' data).', 'good');
    AudioSys.collect();
    spawnParticles(s.x, s.y, 22, '#7fa8ff', 60, 0.9);
  } else if (p.kind === 'artifact') {
    G.artifacts += 1;
    G.data += 60;
    lines.push(p.note);
    lines.push('STARFALL ARTIFACT SECURED — ' + G.artifacts + ' of ' + ARTIFACT_TOTAL + '.');
    addLog('ARTIFACT ' + G.artifacts + '/' + ARTIFACT_TOTAL + ' recovered on ' + p.name + '.', 'great');
    AudioSys.artifact();
    spawnParticles(s.x, s.y, 40, '#f2c14e', 90, 1.3);
  } else if (p.kind === 'storm') {
    G.hull -= p.stormDamage;
    G.data += 40;
    lines.push(p.note);
    lines.push('The storm claws the hull on descent: -' + p.stormDamage + ' hull. Survey data +' + 40 + ' for the trouble.');
    addLog(p.name + ': storm landing! Hull -' + p.stormDamage + '.', 'bad');
    AudioSys.thud();
    G.shake = 10;
    spawnParticles(s.x, s.y, 30, '#c07fe8', 110, 0.8);
  } else if (p.kind === 'ruins') {
    G.data += 90;
    lines.push(p.note);
    lines.push('The survey team maps the ruins: +90 data.');
    addLog(p.name + ': ruins surveyed (+90 data).', 'good');
    AudioSys.collect();
  } else {
    lines.push(p.note);
    addLog('Landed on ' + p.name + ' — a barren rock, honestly logged.', 'info');
  }
  G.landedText = lines;
  if (G.hull <= 0) {
    G.hull = 0;
    G.state = 'lose';
    G.loseReason = 'The storm over ' + p.name + ' tore the Kestrel apart on the way down.';
    AudioSys.alarm();
  }
}

function completeScan(p) {
  p.scanned = true;
  const style = KIND_STYLE[p.kind];
  if (p.kind === 'artifact') addLog('Scan of ' + p.name + ': ' + style.label + ' — an ARTIFACT signature!', 'great');
  else addLog('Scan of ' + p.name + ': ' + style.label.toLowerCase() + ' confirmed.', p.kind === 'storm' ? 'bad' : 'info');
  AudioSys.scanDone();
  spawnParticles(p.x, p.y, 16, style.base, 50, 0.7);
}

// Scanning: hold E (or hold the mouse on the SCAN button) near a world and
// the sweep fills; let go and it drains away again.
function updateScan(dt) {
  const near = nearestPlanet(170);
  const wantScan = keys.KeyE || (G.mouse.down && G.buttons.scan && pointIn(G.mouse, G.buttons.scan));
  if (near && !near.scanned && wantScan) {
    if (G.scanTarget !== near) { G.scanTarget = near; G.scanProgress = 0; }
    G.scanProgress += dt / SCAN_TIME;
    G.scanTickAcc += dt;
    if (G.scanTickAcc > 0.22) { G.scanTickAcc = 0; AudioSys.scanTick(G.scanProgress); }
    if (G.scanProgress >= 1) {
      G.scanProgress = 0; G.scanTarget = null;
      completeScan(near);
    }
  } else {
    G.scanTarget = null;
    G.scanProgress = Math.max(0, G.scanProgress - dt * 1.5);
  }
}
