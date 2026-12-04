'use strict';
/*
 * STARFALL DRIFT — an original space exploration game.
 *
 * Pilot the survey ship Kestrel through the uncharted Vesper Reach. Scan the
 * fourteen worlds scattered across the sector, land where the readings look
 * kind, and bring home the five Starfall Artifacts — if the fuel holds out.
 *
 * Everything is drawn on one canvas: no images, no fonts, no network.
 * Controls: W/A/S/D or arrow keys to fly, hold E (or click SCAN) to scan,
 * L or Enter to land, P to pause, R to restart.
 *
 * main.js — the game loop: each frame it advances the world (planet spin,
 * particles, screen shake), then — while a run is live — the ship, the
 * scanner, the win/lose checks and the camera, and renders. It also holds
 * the deterministic screenshot states used for the entry's screenshots.
 */

function update(dt) {
  G.time += dt;
  for (const p of G.world.planets) p.spin += p.spinRate * dt;
  updateParticles(dt);
  if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 22);
  if (G.state !== 'play') return;

  G.playTime += dt;
  updateShip(dt);
  updateScan(dt);
  checkVoyageEnd();
  followShip(dt);
}

// The voyage ends one of two ways: home with all five artifacts, or adrift.
function checkVoyageEnd() {
  const s = G.ship;
  const h = G.world.home;
  if (G.artifacts >= ARTIFACT_TOTAL && Math.hypot(s.x - h.x, s.y - h.y) < 130) {
    G.state = 'win';
    AudioSys.win();
    addLog('Home again. The vault doors close on five small suns.', 'great');
  }
  if (G.fuel <= 0 && Math.hypot(s.vx, s.vy) < 4 && G.state === 'play') {
    G.state = 'lose';
    G.loseReason = 'Tanks dry, the Kestrel drifts silent in the Reach — a light that never came home.';
    AudioSys.alarm();
  }
}

// The camera follows the ship, clamped to the sector.
function followShip(dt) {
  const s = G.ship;
  G.camX = clamp(lerp(G.camX, s.x - VIEW_W / 2, 1 - Math.pow(0.001, dt)), 0, WORLD - VIEW_W);
  G.camY = clamp(lerp(G.camY, s.y - VIEW_H / 2, 1 - Math.pow(0.001, dt)), 0, WORLD - VIEW_H);
}

// -------------------------------------------------- screenshot state hooks
// The kit's shots.json pattern: deterministic states for the screenshots,
// reached with ?shot=<name>&seed=<n>. They set up honest mid-game situations
// using the game's own systems — no fake screens.

function setupShot(name) {
  const byKind = (k) => G.world.planets.filter((p) => p.kind === k);
  if (name === 'start') { G.state = 'title'; return; }
  if (name === 'play') {
    G.state = 'play'; G.started = true;
    const data1 = byKind('data')[0], crys = byKind('crystals')[0];
    // Two worlds already worked, their finds in the log.
    data1.scanned = true; data1.visited = true; data1.looted = true;
    crys.scanned = true; crys.visited = true; crys.looted = true;
    G.data = 310; G.fuel = 74; G.hull = 88; G.artifacts = 1;
    // Frame an artifact world together with as many other worlds as the
    // view can hold: for each artifact world and each other world, walk the
    // line between them (and a little to either side) and keep the ship
    // position that shows the most worlds whole and clear of the HUD
    // panels (bars top-left, minimap top-right, discovery log right).
    const panels = [
      { x: 0, y: 0, w: 246, h: 176 },
      { x: 1070, y: 10, w: 210, h: 228 },
      { x: 886, y: 226, w: 394, h: 176 },
    ];
    const clearAt = (sx, sy, r) => {
      if (sx - r < 26 || sx + r > VIEW_W - 26 || sy - r < 24 || sy + r > VIEW_H - 26) return false;
      for (const b of panels) {
        if (sx > b.x - r * 0.8 && sx < b.x + b.w + r * 0.8 && sy > b.y - r * 0.8 && sy < b.y + b.h + r * 0.8) return false;
      }
      return true;
    };
    let hero = null, bestPos = null, bestScore = -1, bestDist = Infinity, bestOff = Infinity;
    for (const cand of byKind('artifact')) {
      for (const other of G.world.planets) {
        if (other === cand) continue;
        const dx = other.x - cand.x, dy = other.y - cand.y, L = Math.hypot(dx, dy);
        for (let t = 0.2; t <= 0.81; t += 0.05) {
          for (let off = -300; off <= 300; off += 50) {
            const mx = cand.x + dx * t + (-dy / L) * off, my = cand.y + dy * t + (dx / L) * off;
            if (!clearAt(cand.x - mx + VIEW_W / 2, cand.y - my + VIEW_H / 2, cand.r)) continue;
            if (!clearAt(other.x - mx + VIEW_W / 2, other.y - my + VIEW_H / 2, other.r)) continue;
            let score = 0;
            for (const p of G.world.planets) {
              if (clearAt(p.x - mx + VIEW_W / 2, p.y - my + VIEW_H / 2, p.r)) score++;
            }
            if (score > bestScore ||
                (score === bestScore && L < bestDist) ||
                (score === bestScore && L === bestDist && Math.abs(off) < Math.abs(bestOff))) {
              bestScore = score; bestDist = L; bestOff = off;
              hero = cand; bestPos = { x: mx, y: my };
            }
          }
        }
      }
    }
    const art = hero || byKind('artifact')[0];
    art.scanned = true; // its signature glows gold on the map
    G.log = [];
    addLog('Kestrel away. Five artifacts to find, one sky to cross.', 'info');
    addLog('Scan of ' + crys.name + ': crystal fields confirmed.', 'info');
    addLog(crys.name + ': harvested fuel crystals (fuel +41).', 'good');
    addLog('Scan of ' + data1.name + ': archive world confirmed.', 'info');
    addLog(data1.name + ': archive cache recovered (+190 data).', 'good');
    addLog('Scan of ' + art.name + ': unknown signal — an ARTIFACT signature!', 'great');
    if (bestPos) {
      G.ship.x = bestPos.x; G.ship.y = bestPos.y;
    } else {
      G.ship.x = art.x + 380; G.ship.y = art.y - 160;
    }
    // Poised toward the gold world, engines ready to burn.
    const aim = Math.atan2(art.y - G.ship.y, art.x - G.ship.x);
    G.ship.angle = aim;
    G.ship.vx = 0; G.ship.vy = 0;
    G.camX = clamp(G.ship.x - VIEW_W / 2, 0, WORLD - VIEW_W);
    G.camY = clamp(G.ship.y - VIEW_H / 2, 0, WORLD - VIEW_H);
    G.playTime = 196;
    return;
  }
  if (name === 'scan') {
    G.state = 'play'; G.started = true;
    const storm = byKind('storm')[0];
    // The sweep has just finished on a storm giant: its answer — the hazard
    // warning — is on the name plate, in the log, and in the prompt bar,
    // which now asks the route question: close in and land, or fly on?
    storm.scanned = true;
    G.ship.x = storm.x - storm.r - 118; G.ship.y = storm.y + 26;
    G.ship.vx = -4; G.ship.vy = 2; G.ship.angle = Math.PI + 0.35; // nose away from the giant, drifting clear
    G.fuel = 57; G.hull = 92; G.data = 130; G.artifacts = 1;
    G.log = [];
    addLog('Kestrel away. Five artifacts to find, one sky to cross.', 'info');
    addLog('Long-range ping: a giant world ahead, weather like a war.', 'info');
    addLog('Scan of ' + storm.name + ': storm giant confirmed.', 'bad');
    G.camX = clamp(G.ship.x - VIEW_W / 2, 0, WORLD - VIEW_W);
    G.camY = clamp(G.ship.y - VIEW_H / 2, 0, WORLD - VIEW_H);
    G.playTime = 88;
    return;
  }
  if (name === 'landed') {
    G.started = true;
    const art = byKind('artifact')[0];
    const crys = byKind('crystals')[0];
    // One earlier find is already in the log; this landing secures artifact two.
    crys.scanned = true; crys.visited = true; crys.looted = true;
    G.artifacts = 1; G.data = 240; G.fuel = 66; G.hull = 94; G.playTime = 264;
    G.log = [];
    addLog('Kestrel away. Five artifacts to find, one sky to cross.', 'info');
    addLog(crys.name + ': harvested fuel crystals (fuel +38).', 'good');
    addLog('Scan of ' + art.name + ': unknown signal — an ARTIFACT signature!', 'great');
    art.scanned = true;
    // Set down on the artifact world itself, through the game's own landing.
    G.ship.x = art.x + art.r + SHIP_R + 4; G.ship.y = art.y - 10;
    G.ship.vx = 0; G.ship.vy = 0;
    G.camX = clamp(art.x - VIEW_W / 2, 0, WORLD - VIEW_W);
    G.camY = clamp(art.y - VIEW_H / 2, 0, WORLD - VIEW_H);
    landOn(art);
    return;
  }
  if (name === 'win') {
    G.state = 'win'; G.started = true;
    G.artifacts = 5; G.data = 1240; G.fuel = 23; G.hull = 61; G.playTime = 743;
    for (const p of G.world.planets) { if (p.kind === 'artifact') { p.scanned = true; p.visited = true; p.looted = true; } }
    const names = G.world.planets;
    G.log = [];
    addLog('Kestrel away. Five artifacts to find, one sky to cross.', 'info');
    addLog(names[1].name + ': harvested fuel crystals (fuel +44).', 'good');
    addLog(names[3].name + ': archive cache recovered (+230 data).', 'good');
    addLog('ARTIFACT 1/5 recovered on ' + names[0].name + '.', 'great');
    addLog(names[6].name + ': storm landing! Hull -18.', 'bad');
    addLog('ARTIFACT 3/5 recovered on ' + names[8].name + '.', 'great');
    addLog(names[10].name + ': ruins surveyed (+90 data).', 'good');
    addLog('ARTIFACT 5/5 recovered on ' + names[12].name + '.', 'great');
    addLog('Home again. The vault doors close on five small suns.', 'great');
    return;
  }
}
if (SHOT) setupShot(SHOT);

// A small handle for automated play-testing.
window.__drift = G;

// ------------------------------------------------------------------- loop

let lastTs = 0;
function frame(ts) {
  const dt = Math.min(0.05, lastTs ? (ts - lastTs) / 1000 : 0.016);
  lastTs = ts;
  update(dt);
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
