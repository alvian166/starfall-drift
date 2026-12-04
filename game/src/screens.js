'use strict';
/*
 * screens.js — the full-screen overlays: the title screen with its story
 * and controls, the landed report panel that reads out each discovery, the
 * pause card, and the win/lose end screens with the mission record.
 */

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
  let lineY = Y + 122;
  G.landedText.forEach((ln) => {
    // Wrap long lines by hand: split into two if needed, and advance the
    // pen past both halves so the next line never overprints the wrap.
    if (ln.length <= 62) {
      ctx.fillText(ln, X + 36, lineY);
      lineY += 30;
    } else {
      const cut = ln.lastIndexOf(' ', 62);
      ctx.fillText(ln.slice(0, cut), X + 36, lineY);
      ctx.fillText(ln.slice(cut + 1), X + 36, lineY + 24);
      lineY += 54;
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
