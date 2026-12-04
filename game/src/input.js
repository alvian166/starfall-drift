'use strict';
/*
 * input.js — keyboard and mouse: the canvas and its 2d context, the held-key
 * table the flight model reads, the press handler that drives the title,
 * pause, landing and restart keys, and the mouse tracking behind the
 * on-screen SCAN and LAND buttons.
 */

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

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
