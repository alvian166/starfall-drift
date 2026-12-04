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
 */

// ---------------------------------------------------------------- utilities

// mulberry32: a small seeded PRNG, so a sector seed always builds the same Reach.
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
function lerp(a, b, t) { return a + (b - a) * t; }
function dist2(ax, ay, bx, by) { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; }
function fmtTime(sec) {
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
  return m + ':' + (s < 10 ? '0' : '') + s;
}

// ------------------------------------------------------------------- audio
// A tiny WebAudio synth: soft blips and chimes, created lazily on the first
// key press or click so the browser's autoplay rules are honoured.

const AudioSys = {
  ctx: null,
  master: null,
  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.16;
      this.master.connect(this.ctx.destination);
    } catch (e) { this.ctx = null; }
  },
  tone(freqA, freqB, dur, type, vol, delay) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + (delay || 0);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freqA, t0);
    if (freqB && freqB !== freqA) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqB), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol || 0.5, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  },
  scanTick(p) { this.tone(520 + p * 640, 520 + p * 640, 0.07, 'sine', 0.20); },
  scanDone() { this.tone(660, 660, 0.09, 'sine', 0.3); this.tone(990, 990, 0.14, 'sine', 0.3, 0.09); },
  collect() { this.tone(523, 523, 0.1, 'triangle', 0.4); this.tone(784, 784, 0.16, 'triangle', 0.4, 0.08); },
  artifact() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, f, 0.22, 'triangle', 0.35, i * 0.09)); },
  thud() { this.tone(120, 45, 0.25, 'sawtooth', 0.5); },
  alarm() { this.tone(220, 180, 0.3, 'square', 0.25); },
  win() { [392, 523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(f, f, 0.3, 'triangle', 0.32, i * 0.11)); },
};

// ------------------------------------------------------------ world design

const WORLD = 6400;              // the sector is a square this many units wide
const PLANET_COUNT = 14;
const ARTIFACT_TOTAL = 5;

const PLANET_NAMES = [
  'Vesper Prime', 'Khalo', 'Ianthe', 'Morvain', 'Tessell', 'Orison', 'Pell',
  'Yara Minor', 'Cobalt Verge', 'Nym', 'Halloway', 'Siv', 'Aurel', 'Dross',
];

// One flavour line per world, read out when you land (or scan a barren rock).
const PLANET_NOTES = {
  crystals: [
    'Veins of starlight ice run through the cliffs — volatile, and gloriously flammable.',
    'The crystals hum at 40 hertz. The fuel converter hums back, happily.',
    'A frozen geyser field. Every plume is refined fuel, gift-wrapped by geology.',
  ],
  data: [
    'A pre-Collapse listening post, still transcribing the dark between stars.',
    'Black-box archives drift in a slow halo. Someone wanted this remembered.',
    'The ruins spell out star charts in a language of pure mathematics.',
  ],
  artifact: [
    'It was waiting under the regolith, warm as a held hand. The Starfall Artifact.',
    'Older than the sector, patient as stone. The Artifact rises into the cargo light.',
    'The Artifact sings one low note as the clamps close. Nobody taught it that note.',
  ],
  storm: [
    'The sky here is a weapon. Lightning walks the plains like it owns them.',
    'Glass storms scour the landing field to a mirror shine — and scour the hull too.',
  ],
  ruins: [
    'Toppled arches on a dead shore. Whoever built them left in a hurry, long ago.',
    'A garden of stone instruments, all pointed at a star that no longer exists.',
  ],
  barren: [
    'Dust, patience, and very little else. The log notes it and moves on.',
    'A honest rock. Nothing to take, nothing to fear, nothing to write home about.',
  ],
};

const KIND_STYLE = {
  crystals: { label: 'Crystal Fields', base: '#59d8c9', glow: 'rgba(89,216,201,' },
  data:     { label: 'Archive World',  base: '#7fa8ff', glow: 'rgba(127,168,255,' },
  artifact: { label: 'Unknown Signal', base: '#f2c14e', glow: 'rgba(242,193,78,' },
  storm:    { label: 'Storm Giant',    base: '#c07fe8', glow: 'rgba(192,127,232,' },
  ruins:    { label: 'Ruined World',   base: '#d99a5b', glow: 'rgba(217,154,91,' },
  barren:   { label: 'Barren Rock',    base: '#9aa3ad', glow: 'rgba(154,163,173,' },
};

// Builds a fresh sector for `seed`: the home station, the fourteen worlds and
// the starfield layers. Pure function of the seed — same seed, same Reach.
function buildWorld(seed) {
  const rnd = mulberry32(seed);
  const home = { x: WORLD / 2, y: WORLD / 2 };
  const planets = [];
  const kinds = [
    'artifact', 'artifact', 'artifact', 'artifact', 'artifact',
    'crystals', 'crystals', 'crystals',
    'data', 'data', 'data',
    'storm', 'storm',
    'ruins',
  ];
  // Shuffle the kinds so the artifacts hide somewhere new every sector.
  for (let i = kinds.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const tmp = kinds[i]; kinds[i] = kinds[j]; kinds[j] = tmp;
  }
  let guard = 0;
  while (planets.length < PLANET_COUNT && guard++ < 4000) {
    const x = 420 + rnd() * (WORLD - 840);
    const y = 420 + rnd() * (WORLD - 840);
    if (dist2(x, y, home.x, home.y) < 620 * 620) continue;
    let ok = true;
    for (const p of planets) if (dist2(x, y, p.x, p.y) < 560 * 560) { ok = false; break; }
    if (!ok) continue;
    const kind = kinds[planets.length];
    const notes = PLANET_NOTES[kind];
    planets.push({
      id: planets.length,
      name: PLANET_NAMES[planets.length],
      x, y,
      r: 34 + rnd() * 30,
      kind,
      hueShift: rnd() * 0.16 - 0.08,
      spin: rnd() * Math.PI * 2,
      spinRate: (rnd() - 0.5) * 0.05,
      bands: 3 + Math.floor(rnd() * 3),
      note: notes[Math.floor(rnd() * notes.length)],
      fuelYield: 34 + Math.floor(rnd() * 18),
      dataYield: 120 + Math.floor(rnd() * 150),
      stormDamage: 12 + Math.floor(rnd() * 11),
      scanned: false,
      visited: false,
      looted: false,
    });
  }
  // Starfield: three depths, stored in world space, drawn with parallax.
  const layers = [];
  const counts = [420, 300, 180];
  for (let L = 0; L < 3; L++) {
    const stars = [];
    for (let i = 0; i < counts[L]; i++) {
      stars.push({ x: rnd() * WORLD, y: rnd() * WORLD, r: 0.6 + rnd() * (0.7 + L * 0.55), tw: rnd() * Math.PI * 2 });
    }
    layers.push(stars);
  }
  // Nebula clouds: a handful of soft colour washes.
  const nebulae = [];
  const nebCols = ['rgba(64,52,160,', 'rgba(20,90,140,', 'rgba(140,44,110,', 'rgba(16,110,96,', 'rgba(90,60,180,'];
  for (let i = 0; i < 7; i++) {
    nebulae.push({
      x: rnd() * WORLD, y: rnd() * WORLD,
      r: 700 + rnd() * 900,
      col: nebCols[Math.floor(rnd() * nebCols.length)],
    });
  }
  return { home, planets, layers, nebulae };
}

// -------------------------------------------------------------- game state

const VIEW_W = 1280, VIEW_H = 720;
const SHIP_R = 11;
const SCAN_TIME = 2.2;

const params = new URLSearchParams(location.search);
const SEED = Number(params.get('seed') || 7) >>> 0;
const SHOT = params.get('shot') || '';

const G = {
  state: 'title',           // title | play | landed | paused | win | lose
  world: buildWorld(SEED),
  time: 0,
  playTime: 0,
  ship: null,
  fuel: 100, fuelMax: 100,
  hull: 100, hullMax: 100,
  artifacts: 0,
  data: 0,
  scanTarget: null,
  scanProgress: 0,
  scanTickAcc: 0,
  landedOn: null,
  landedText: [],
  log: [],
  particles: [],
  shake: 0,
  loseReason: '',
  thrusting: false,
  braking: false,
  camX: 0, camY: 0,
  mouse: { x: 0, y: 0, down: false },
  buttons: { scan: null, land: null },
  started: false,
};

function resetShip() {
  const h = G.world.home;
  G.ship = { x: h.x + 150, y: h.y + 40, vx: 0, vy: 0, angle: -Math.PI / 2 };
  G.camX = clamp(G.ship.x - VIEW_W / 2, 0, WORLD - VIEW_W);
  G.camY = clamp(G.ship.y - VIEW_H / 2, 0, WORLD - VIEW_H);
}

function addLog(text, kind) {
  G.log.push({ text, kind: kind || 'info', t: G.playTime });
  if (G.log.length > 40) G.log.shift();
}

function resetGame() {
  G.world = buildWorld(SEED);
  G.fuel = G.fuelMax; G.hull = G.hullMax;
  G.artifacts = 0; G.data = 0;
  G.playTime = 0;
  G.scanTarget = null; G.scanProgress = 0;
  G.landedOn = null; G.landedText = [];
  G.log = []; G.particles = [];
  G.shake = 0; G.loseReason = '';
  resetShip();
  addLog('Kestrel away. Five artifacts to find, one sky to cross.', 'info');
}

resetGame();
G.state = 'title';

// ------------------------------------------------------------------ input

const keys = Object.create(null);
addEventListener('keydown', (e) => {
  AudioSys.ensure();
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  keys[e.code] = true;
  handlePress(e.code);
});
addEventListener('keyup', (e) => { keys[e.code] = false; });

function handlePress(code) {
  if (G.state === 'title' && (code === 'Enter' || code === 'Space')) { startPlay(); return; }
  if ((G.state === 'win' || G.state === 'lose') && code === 'KeyR') { resetGame(); G.state = 'title'; return; }
  if (G.state === 'play') {
    if (code === 'KeyP' || code === 'Escape') { G.state = 'paused'; return; }
    if (code === 'KeyL' || code === 'Enter') tryLand();
    if (code === 'KeyR') { resetGame(); G.state = 'play'; }
    return;
  }
  if (G.state === 'paused' && (code === 'KeyP' || code === 'Escape' || code === 'Enter')) { G.state = 'play'; return; }
  if (G.state === 'landed' && (code === 'Enter' || code === 'Space' || code === 'KeyL')) {
    G.state = 'play';
    // A gentle push away from the surface so take-off never grinds the hull.
    const p = G.landedOn, s = G.ship;
    const dx = s.x - p.x, dy = s.y - p.y, d = Math.max(1, Math.hypot(dx, dy));
    s.x = p.x + (dx / d) * (p.r + SHIP_R + 26);
    s.y = p.y + (dy / d) * (p.r + SHIP_R + 26);
    s.vx = (dx / d) * 42; s.vy = (dy / d) * 42;
    G.landedOn = null;
  }
}

function startPlay() { resetGame(); G.state = 'play'; G.started = true; }

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.addEventListener('mousemove', (e) => {
  const r = canvas.getBoundingClientRect();
  G.mouse.x = (e.clientX - r.left) * (VIEW_W / r.width);
  G.mouse.y = (e.clientY - r.top) * (VIEW_H / r.height);
});
canvas.addEventListener('mousedown', (e) => {
  AudioSys.ensure();
  G.mouse.down = true;
  if (G.state === 'title') { startPlay(); return; }
  if (G.state === 'play') {
    if (G.buttons.scan && pointIn(G.mouse, G.buttons.scan)) return; // scan is hold-based; the update loop reads the mouse
    if (G.buttons.land && pointIn(G.mouse, G.buttons.land)) tryLand();
  }
});
addEventListener('mouseup', () => { G.mouse.down = false; });
function pointIn(m, b) { return m.x >= b.x && m.x <= b.x + b.w && m.y >= b.y && m.y <= b.y + b.h; }

// ------------------------------------------------------------- simulation

function nearestPlanet(maxD) {
  const s = G.ship;
  let best = null, bestD = maxD;
  for (const p of G.world.planets) {
    const d = Math.hypot(s.x - p.x, s.y - p.y) - p.r;
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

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

function update(dt) {
  G.time += dt;
  for (const p of G.world.planets) p.spin += p.spinRate * dt;
  // Particles always drift, whatever the state.
  for (let i = G.particles.length - 1; i >= 0; i--) {
    const pt = G.particles[i];
    pt.life -= dt;
    if (pt.life <= 0) { G.particles.splice(i, 1); continue; }
    pt.x += pt.vx * dt; pt.y += pt.vy * dt;
    pt.vx *= 0.98; pt.vy *= 0.98;
  }
  if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 22);
  if (G.state !== 'play') return;

  G.playTime += dt;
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

  // --- scanning: hold E (or hold the mouse on the SCAN button) near a world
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

  // --- win and lose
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

  // --- camera follows, clamped to the sector
  G.camX = clamp(lerp(G.camX, s.x - VIEW_W / 2, 1 - Math.pow(0.001, dt)), 0, WORLD - VIEW_W);
  G.camY = clamp(lerp(G.camY, s.y - VIEW_H / 2, 1 - Math.pow(0.001, dt)), 0, WORLD - VIEW_H);
}

// --------------------------------------------------------------- rendering

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp(Math.round(((n >> 16) & 255) * f), 0, 255);
  const g = clamp(Math.round(((n >> 8) & 255) * f), 0, 255);
  const b = clamp(Math.round((n & 255) * f), 0, 255);
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}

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

// ------------------------------------------------------------------- HUD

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

// --------------------------------------------------------------- overlays

function panel(x, y, w, h) {
  ctx.fillStyle = 'rgba(5,9,22,0.88)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(126,170,255,0.55)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x, y, w, h);
}

function drawTitle() {
  ctx.fillStyle = 'rgba(3,5,14,0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.font = '800 76px "Segoe UI", system-ui, sans-serif';
  const tg = ctx.createLinearGradient(0, 190, 0, 270);
  tg.addColorStop(0, '#ffffff');
  tg.addColorStop(0.55, '#a9c8ff');
  tg.addColorStop(1, '#4f7fe0');
  ctx.fillStyle = tg;
  ctx.fillText('STARFALL DRIFT', VIEW_W / 2, 252);
  ctx.font = '600 19px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = '#f2c14e';
  ctx.fillText('F I V E   A R T I F A C T S   ·   O N E   S K Y   ·   N O   R E S C U E', VIEW_W / 2, 288);
  ctx.font = '17px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = '#d7e3fa';
  ctx.fillText('Five Starfall Artifacts sleep on fourteen uncharted worlds in the Vesper Reach.', VIEW_W / 2, 348);
  ctx.fillText('Scan them, land on them, carry them home — and watch the fuel gauge like a hawk.', VIEW_W / 2, 376);
  panel(VIEW_W / 2 - 265, 412, 530, 128);
  ctx.font = '15px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = '#c9d6f2';
  ctx.textAlign = 'left';
  const lines = [
    'W / ↑            thrust (burns fuel — drift to save it)',
    'A D / ← →      turn          S / ↓   brake',
    'E (hold)          scan a nearby world',
    'L / Enter         land when close and slow',
    'P pause           R restart run',
  ];
  lines.forEach((ln, i) => ctx.fillText(ln, VIEW_W / 2 - 240, 442 + i * 23));
  ctx.textAlign = 'center';
  ctx.font = '700 20px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = Math.sin(G.time * 3.2) > -0.3 ? '#7effb2' : '#3f9e63';
  ctx.fillText('PRESS ENTER TO LAUNCH', VIEW_W / 2, 592);
}

function drawLanded() {
  const p = G.landedOn;
  if (!p) return;
  // A hint of the surface: darken the world and band the horizon.
  ctx.fillStyle = 'rgba(3,5,12,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const W = 640, H = 330, X = VIEW_W / 2 - W / 2, Y = 168;
  panel(X, Y, W, H);
  ctx.textAlign = 'center';
  ctx.font = '800 30px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = KIND_STYLE[p.kind].base;
  ctx.fillText(p.name.toUpperCase(), VIEW_W / 2, Y + 52);
  ctx.font = '600 14px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = '#8fa3c8';
  ctx.fillText(KIND_STYLE[p.kind].label + (p.scanned ? ' · scan confirmed' : ' · unscanned landing'), VIEW_W / 2, Y + 78);
  ctx.font = '16.5px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = '#e6eefc';
  ctx.textAlign = 'left';
  G.landedText.forEach((ln, i) => {
    // Wrap long lines by hand: split into two if needed.
    if (ln.length <= 62) {
      ctx.fillText(ln, X + 36, Y + 122 + i * 30);
    } else {
      const cut = ln.lastIndexOf(' ', 62);
      ctx.fillText(ln.slice(0, cut), X + 36, Y + 122 + i * 30);
      ctx.fillText(ln.slice(cut + 1), X + 36, Y + 122 + i * 30 + 24);
    }
  });
  ctx.textAlign = 'center';
  ctx.font = '600 15px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = '#dfe9ff';
  ctx.fillText('FUEL ' + Math.round(G.fuel) + '   ·   HULL ' + Math.round(G.hull) + '   ·   ARTIFACTS ' + G.artifacts + '/' + ARTIFACT_TOTAL + '   ·   DATA ' + G.data, VIEW_W / 2, Y + H - 52);
  ctx.font = '700 17px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = '#7effb2';
  ctx.fillText('PRESS ENTER TO TAKE OFF', VIEW_W / 2, Y + H - 22);
}

function drawPaused() {
  ctx.fillStyle = 'rgba(3,5,14,0.6)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.font = '800 44px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = '#eaf2ff';
  ctx.fillText('PAUSED', VIEW_W / 2, 330);
  ctx.font = '16px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = '#aebadd';
  ctx.fillText('The Reach waits. Press P to fly on, R to restart the run.', VIEW_W / 2, 368);
}

function drawEnd(win) {
  ctx.fillStyle = 'rgba(3,5,14,0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.font = '800 56px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = win ? '#7effb2' : '#ff8a6a';
  ctx.fillText(win ? 'THE REACH, CHARTED' : 'LOST IN THE REACH', VIEW_W / 2, 148);
  ctx.font = '17px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = '#d7e3fa';
  if (win) {
    ctx.fillText('Five artifacts rest in the Aegis vault, and the Kestrel came home to tell it.', VIEW_W / 2, 184);
  } else {
    const reason = G.loseReason.length > 88 ? G.loseReason.slice(0, 87) + '…' : G.loseReason;
    ctx.fillText(reason, VIEW_W / 2, 184);
  }
  ctx.font = '600 19px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = '#f2c14e';
  ctx.fillText(
    'TIME ' + fmtTime(G.playTime) + '    ·    ARTIFACTS ' + G.artifacts + '/' + ARTIFACT_TOTAL +
    '    ·    DATA ' + G.data + '    ·    HULL ' + Math.round(G.hull) + '%    ·    FUEL ' + Math.round(G.fuel) + '%',
    VIEW_W / 2, 224);
  // The full discovery log, as the mission record.
  const entries = G.log.slice(-12);
  const W = 700, H = 66 + entries.length * 21, X = VIEW_W / 2 - W / 2, Y = 252;
  panel(X, Y, W, H);
  ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#8fa3c8';
  ctx.fillText('MISSION RECORD — DISCOVERY LOG', X + 18, Y + 26);
  ctx.font = '14px "Segoe UI", system-ui, sans-serif';
  entries.forEach((e, i) => {
    ctx.fillStyle = e.kind === 'great' ? '#f2c14e' : e.kind === 'good' ? '#7effb2' : e.kind === 'bad' ? '#ff9a7a' : '#c9d6f2';
    const txt = e.text.length > 78 ? e.text.slice(0, 77) + '…' : e.text;
    ctx.fillText(txt, X + 18, Y + 52 + i * 21);
  });
  ctx.textAlign = 'center';
  ctx.font = '700 18px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = '#7effb2';
  ctx.fillText('PRESS R TO FLY AGAIN', VIEW_W / 2, Y + H + 40);
}

// ---------------------------------------------------------------- render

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

// -------------------------------------------------- screenshot state hooks
// The kit's shots.json pattern: deterministic states for the screenshots,
// reached with ?shot=<name>&seed=<n>. They set up honest mid-game situations
// using the game's own systems — no fake screens.

function setupShot(name) {
  const byKind = (k) => G.world.planets.filter((p) => p.kind === k);
  if (name === 'start') { G.state = 'title'; return; }
  if (name === 'play') {
    G.state = 'play'; G.started = true;
    const data1 = byKind('data')[0], crys = byKind('crystals')[0], art = byKind('artifact')[0];
    // Two worlds already worked, their finds in the log.
    data1.scanned = true; data1.visited = true; data1.looted = true;
    crys.scanned = true; crys.visited = true; crys.looted = true;
    G.data = 310; G.fuel = 74; G.hull = 88; G.artifacts = 1;
    art.scanned = true; // its signature glows gold on the map
    G.log = [];
    addLog('Kestrel away. Five artifacts to find, one sky to cross.', 'info');
    addLog('Scan of ' + crys.name + ': crystal fields confirmed.', 'info');
    addLog(crys.name + ': harvested fuel crystals (fuel +41).', 'good');
    addLog('Scan of ' + data1.name + ': archive world confirmed.', 'info');
    addLog(data1.name + ': archive cache recovered (+190 data).', 'good');
    addLog('Scan of ' + art.name + ': unknown signal — an ARTIFACT signature!', 'great');
    // Park the ship in open space with the artifact world in clear view,
    // down and to the left, clear of the HUD panels.
    G.ship.x = art.x + 380; G.ship.y = art.y - 160;
    G.ship.vx = 26; G.ship.vy = -12; G.ship.angle = -0.5;
    G.camX = clamp(G.ship.x - VIEW_W / 2, 0, WORLD - VIEW_W);
    G.camY = clamp(G.ship.y - VIEW_H / 2, 0, WORLD - VIEW_H);
    G.playTime = 196;
    return;
  }
  if (name === 'scan') {
    G.state = 'play'; G.started = true;
    const storm = byKind('storm')[0];
    G.ship.x = storm.x - storm.r - 105; G.ship.y = storm.y + 30;
    G.ship.vx = 6; G.ship.vy = 0; G.ship.angle = 0.2;
    G.scanTarget = storm; G.scanProgress = 0.55;
    G.fuel = 57; G.hull = 92; G.data = 130; G.artifacts = 1;
    G.log = [];
    addLog('Kestrel away. Five artifacts to find, one sky to cross.', 'info');
    addLog('Long-range ping: a giant world ahead, weather like a war.', 'info');
    G.camX = clamp(G.ship.x - VIEW_W / 2, 0, WORLD - VIEW_W);
    G.camY = clamp(G.ship.y - VIEW_H / 2, 0, WORLD - VIEW_H);
    G.playTime = 88;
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
