'use strict';
/*
 * state.js — the shared game state: the view constants, the run parameters
 * from the page URL (seed and screenshot hook), the single state object G
 * every other module reads and writes, and the reset functions that start a
 * fresh run.
 */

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
