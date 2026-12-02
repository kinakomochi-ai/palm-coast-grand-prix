// Everything drawn on the canvas: the coast, the circuit ribbon with
// its kerbs and chequered start line, the cars, and all of the HUD.
// The camera follows the player's car with a speed lookahead, except
// in the screenshot scenes which frame their own shots.

import { CAR_LENGTH, CAR_WIDTH, COUNTDOWN_STEPS, kmh, RACE_LAPS, TRACK_WIDTH, VIEW_H, VIEW_W } from './config.js';
import { buildScenery, pointAtDistance, SAMPLES, TRACK_LENGTH } from './track.js';
import { formatMs } from './race.js';

const scenery = buildScenery();

const COL = {
  sea: '#177e9e',
  seaDeep: '#0f5d78',
  sand: '#ecd9a0',
  grass: '#79a85b',
  grassDark: '#679350',
  tarmac: '#3d4148',
  tarmacEdge: '#2c2f36',
  kerbRed: '#d64550',
  kerbWhite: '#f4f1de',
  line: '#f8f9fa',
  hudBg: 'rgba(10, 18, 24, 0.62)',
  hudText: '#f8f9fa',
  accent: '#ffb703',
};

export function makeCamera() {
  return { x: 0, y: 0, follow(car, dt) {
    const look = 0.42;
    const tx = car.x + car.vx * look;
    const ty = car.y + car.vy * look;
    const blend = this.x === 0 && this.y === 0 ? 1 : Math.min(1, dt * 4.2);
    this.x += (tx - this.x) * blend;
    this.y += (ty - this.y) * blend;
  }, frame(x, y) { this.x = x; this.y = y; } };
}

function worldToScreen(cam, x, y) {
  return [x - cam.x + VIEW_W / 2, y - cam.y + VIEW_H / 2];
}

export function drawScene(ctx, race, cam, opts = {}) {
  ctx.fillStyle = COL.grass;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawGround(ctx, cam);
  drawTrack(ctx, cam);
  drawScenery(ctx, cam);
  const sorted = [...race.cars].sort((a, b) => a.y - b.y);
  for (const car of sorted) drawCar(ctx, cam, car);
  if (!opts.noHud) drawHud(ctx, race, opts);
}

function drawGround(ctx, cam) {
  // The sea sits to the south-east: a big soft-edged blob in world
  // space, ringed by the beach the circuit is named after.
  const [sx, sy] = worldToScreen(cam, 2350, 2050);
  const seaGrad = ctx.createRadialGradient(sx, sy, 120, sx, sy, 980);
  seaGrad.addColorStop(0, COL.sea);
  seaGrad.addColorStop(0.82, COL.sea);
  seaGrad.addColorStop(0.9, COL.sand);
  seaGrad.addColorStop(0.94, COL.grass);
  seaGrad.addColorStop(1, COL.grass);
  ctx.fillStyle = seaGrad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Mow stripes on the infield grass for a sense of speed.
  ctx.save();
  ctx.globalAlpha = 0.07;
  ctx.fillStyle = '#ffffff';
  const stripe = 90;
  const offX = (-cam.x % (stripe * 2) + stripe * 2) % (stripe * 2);
  for (let x = offX - stripe * 2; x < VIEW_W; x += stripe * 2) {
    ctx.fillRect(x, 0, stripe, VIEW_H);
  }
  ctx.restore();
}

function trackPath(ctx, cam, width, offset = 0) {
  ctx.beginPath();
  for (let i = 0; i <= SAMPLES.length; i += 3) {
    const s = SAMPLES[i % SAMPLES.length];
    const nx = Math.cos(s.heading + Math.PI / 2) * offset;
    const ny = Math.sin(s.heading + Math.PI / 2) * offset;
    const [x, y] = worldToScreen(cam, s.x + nx, s.y + ny);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
}

function drawTrack(ctx, cam) {
  // Apron, tarmac, then the two kerb lines and a dashed centre line.
  trackPath(ctx, cam, TRACK_WIDTH + 26);
  ctx.strokeStyle = COL.sand;
  ctx.stroke();
  trackPath(ctx, cam, TRACK_WIDTH);
  ctx.strokeStyle = COL.tarmac;
  ctx.stroke();
  trackPath(ctx, cam, TRACK_WIDTH + 4);
  ctx.strokeStyle = COL.tarmacEdge;
  ctx.globalAlpha = 0.35;
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Kerbs: short alternating segments riding both edges.
  const seg = 26;
  ctx.lineWidth = 9;
  for (let d = 0; d < TRACK_LENGTH; d += seg) {
    const idx = Math.floor(d / 7) % SAMPLES.length;
    const s = SAMPLES[idx];
    for (const side of [-1, 1]) {
      const off = side * (TRACK_WIDTH / 2 + 3);
      const [x, y] = worldToScreen(cam,
        s.x + Math.cos(s.heading + Math.PI / 2) * off,
        s.y + Math.sin(s.heading + Math.PI / 2) * off);
      const [x2, y2] = worldToScreen(cam,
        s.x + Math.cos(s.heading + Math.PI / 2) * off + Math.cos(s.heading) * seg * 0.8,
        s.y + Math.sin(s.heading + Math.PI / 2) * off + Math.sin(s.heading) * seg * 0.8);
      if (x < -60 || x > VIEW_W + 60 || y < -60 || y > VIEW_H + 60) continue;
      ctx.strokeStyle = Math.floor(d / seg) % 2 === 0 ? COL.kerbRed : COL.kerbWhite;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
  }

  // Chequered start/finish band across the road at distance zero.
  const start = pointAtDistance(0, 0);
  const cols = 8;
  const rows = 3;
  const cellW = TRACK_WIDTH / cols;
  const cellL = 13;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const along = (r - rows / 2) * cellL;
      const across = -TRACK_WIDTH / 2 + c * cellW + cellW / 2;
      const wx = start.x + Math.cos(start.heading) * along + Math.cos(start.heading + Math.PI / 2) * across;
      const wy = start.y + Math.sin(start.heading) * along + Math.sin(start.heading + Math.PI / 2) * across;
      const [x, y] = worldToScreen(cam, wx, wy);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(start.heading);
      ctx.fillStyle = (r + c) % 2 === 0 ? '#11151a' : '#f8f9fa';
      ctx.fillRect(-cellL / 2, -cellW / 2, cellL, cellW);
      ctx.restore();
    }
  }
}

function drawScenery(ctx, cam) {
  // Grandstand: a striped block with a roof line, by the start.
  const g = scenery.grandstand;
  const [gx, gy] = worldToScreen(cam, g.x, g.y);
  if (gx > -220 && gx < VIEW_W + 220 && gy > -160 && gy < VIEW_H + 160) {
    ctx.save();
    ctx.translate(gx, gy);
    ctx.rotate(g.heading);
    ctx.fillStyle = '#5d6d7e';
    ctx.fillRect(-95, -34, 190, 68);
    ctx.fillStyle = '#a9c6de';
    for (let r = 0; r < 4; r++) ctx.fillRect(-95, -30 + r * 16, 190, 7);
    ctx.fillStyle = '#22303c';
    ctx.fillRect(-103, -44, 206, 10);
    ctx.restore();
  }
  for (const t of scenery.tyres) {
    const [x, y] = worldToScreen(cam, t.x, t.y);
    if (x < -30 || x > VIEW_W + 30 || y < -30 || y > VIEW_H + 30) continue;
    ctx.fillStyle = '#22252b';
    ctx.beginPath(); ctx.arc(x, y, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = COL.kerbRed;
    ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.fill();
  }
  for (const p of scenery.palms) {
    const [x, y] = worldToScreen(cam, p.x, p.y);
    if (x < -60 || x > VIEW_W + 60 || y < -60 || y > VIEW_H + 60) continue;
    drawPalm(ctx, x, y, p.size, p.lean);
  }
}

function drawPalm(ctx, x, y, size, lean) {
  ctx.strokeStyle = '#7a5230';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + lean * size, y - size * 0.6, x + lean * size * 1.6, y - size);
  ctx.stroke();
  const topX = x + lean * size * 1.6;
  const topY = y - size;
  ctx.strokeStyle = '#2e7d32';
  ctx.lineWidth = 3;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + lean;
    ctx.beginPath();
    ctx.moveTo(topX, topY);
    ctx.quadraticCurveTo(
      topX + Math.cos(a) * size * 0.7, topY + Math.sin(a) * size * 0.4 - 3,
      topX + Math.cos(a) * size * 1.05, topY + Math.sin(a) * size * 0.62 + 4);
    ctx.stroke();
  }
}

export function drawCar(ctx, cam, car) {
  const [x, y] = worldToScreen(cam, car.x, car.y);
  if (x < -70 || x > VIEW_W + 70 || y < -70 || y > VIEW_H + 70) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(car.angle);
  // Soft shadow, then the body, nose, cockpit, wing and wheels.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.fillRect(-CAR_LENGTH / 2 + 3, -CAR_WIDTH / 2 + 4, CAR_LENGTH, CAR_WIDTH);
  ctx.fillStyle = '#15181d';
  for (const [wx, wy] of [[-14, -13], [13, -13], [-14, 9], [13, 9]]) {
    ctx.fillRect(wx, wy, 10, 5);
  }
  ctx.fillStyle = car.color;
  ctx.beginPath();
  ctx.moveTo(-CAR_LENGTH / 2, -CAR_WIDTH / 2 + 3);
  ctx.lineTo(CAR_LENGTH / 2 - 6, -CAR_WIDTH / 2 + 6);
  ctx.lineTo(CAR_LENGTH / 2, 0);
  ctx.lineTo(CAR_LENGTH / 2 - 6, CAR_WIDTH / 2 - 6);
  ctx.lineTo(-CAR_LENGTH / 2, CAR_WIDTH / 2 - 3);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = car.trim;
  ctx.fillRect(-CAR_LENGTH / 2 + 2, -CAR_WIDTH / 2 + 2, 7, CAR_WIDTH - 4); // rear wing
  ctx.fillRect(4, -6, 13, 12);                                             // cockpit
  ctx.fillStyle = '#eaf6ff';
  ctx.beginPath(); ctx.arc(10, 0, 4.4, 0, Math.PI * 2); ctx.fill();      // helmet
  ctx.restore();

  // Name tag for the player so they can always find their car.
  if (car.isPlayer) {
    ctx.fillStyle = 'rgba(10,18,24,0.7)';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const w = ctx.measureText('YOU').width + 12;
    ctx.fillRect(x - w / 2, y - 46, w, 16);
    ctx.fillStyle = COL.accent;
    ctx.fillText('YOU', x, y - 34);
  }
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = COL.hudBg;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
}

function drawHud(ctx, race, opts) {
  const me = race.player();
  ctx.textAlign = 'left';
  // Lap and race clock, top-left.
  panel(ctx, 16, 16, 208, 84);
  ctx.fillStyle = COL.hudText;
  ctx.font = 'bold 25px system-ui, sans-serif';
  ctx.fillText(`LAP ${Math.min(me.lap, RACE_LAPS)}/${RACE_LAPS}`, 30, 50);
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText(`TIME ${formatMs(race.elapsedMs)}`, 30, 76);
  ctx.fillText(`BEST ${formatMs(me.bestLapMs)}`, 30, 94);

  // Position, top-right.
  panel(ctx, VIEW_W - 150, 16, 134, 58);
  ctx.font = 'bold 27px system-ui, sans-serif';
  ctx.fillStyle = COL.accent;
  ctx.textAlign = 'center';
  ctx.fillText(`P${me.place || 1} / ${race.cars.length}`, VIEW_W - 83, 54);
  ctx.textAlign = 'left';

  // Speedometer, bottom-right: a big number and a thin bar.
  panel(ctx, VIEW_W - 216, VIEW_H - 104, 200, 88);
  ctx.fillStyle = COL.hudText;
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(String(kmh(me.speed)), VIEW_W - 76, VIEW_H - 56);
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('km/h', VIEW_W - 28, VIEW_H - 56);
  const ratio = Math.min(1, Math.abs(me.speed) / 455);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(VIEW_W - 200, VIEW_H - 42, 168, 9);
  ctx.fillStyle = me.offTrack ? COL.kerbRed : COL.accent;
  ctx.fillRect(VIEW_W - 200, VIEW_H - 42, 168 * ratio, 9);
  ctx.textAlign = 'left';
  if (me.offTrack && race.phase === 'racing') {
    ctx.fillStyle = COL.kerbRed;
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText('OFF TRACK', VIEW_W - 200, VIEW_H - 116);
  }

  // Live standings strip, bottom-left.
  const order = race.standings();
  panel(ctx, 16, VIEW_H - 16 - order.length * 21 - 12, 168, order.length * 21 + 12);
  ctx.font = '14px system-ui, sans-serif';
  order.forEach((car, i) => {
    const y = VIEW_H - 24 - (order.length - 1 - i) * 21;
    ctx.fillStyle = car.color;
    ctx.fillRect(26, y - 11, 12, 12);
    ctx.fillStyle = car.isPlayer ? COL.accent : COL.hudText;
    ctx.fillText(`${i + 1}. ${car.name}  L${Math.min(car.lap, RACE_LAPS)}`, 46, y);
  });

  if (race.phase === 'countdown' && race.countdownIndex >= 0) {
    const label = COUNTDOWN_STEPS[race.countdownIndex];
    ctx.font = 'bold 120px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = label === 'GO' ? '#7bf1a8' : COL.hudText;
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = 10;
    ctx.strokeText(label, VIEW_W / 2, VIEW_H / 2 - 60);
    ctx.fillText(label, VIEW_W / 2, VIEW_H / 2 - 60);
    ctx.textAlign = 'left';
  }
  if (opts.banner) {
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = COL.accent;
    ctx.fillText(opts.banner, VIEW_W / 2, 120);
    ctx.textAlign = 'left';
  }
}

export function drawMenu(ctx, race, cam) {
  drawScene(ctx, race, cam, { noHud: true });
  ctx.fillStyle = 'rgba(8, 14, 20, 0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = COL.accent;
  ctx.font = 'bold 58px system-ui, sans-serif';
  ctx.fillText('PALM COAST', VIEW_W / 2, 240);
  ctx.fillText('GRAND PRIX', VIEW_W / 2, 306);
  ctx.fillStyle = COL.hudText;
  ctx.font = '21px system-ui, sans-serif';
  ctx.fillText(`${RACE_LAPS} laps · ${race.cars.length} cars · Palm Coast Circuit`, VIEW_W / 2, 356);
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText('Drive: WASD or arrow keys · Handbrake: Space · Restart: R · Mute: M', VIEW_W / 2, 402);
  panel(ctx, VIEW_W / 2 - 130, 448, 260, 62);
  ctx.fillStyle = COL.accent;
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('CLICK OR PRESS ENTER', VIEW_W / 2, 488);
  ctx.textAlign = 'left';
}

export function drawResults(ctx, race, cam) {
  drawScene(ctx, race, cam, { noHud: true });
  ctx.fillStyle = 'rgba(8, 14, 20, 0.6)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = COL.accent;
  ctx.font = 'bold 46px system-ui, sans-serif';
  ctx.fillText('FINISH', VIEW_W / 2, 170);
  const order = race.standings();
  ctx.font = '22px system-ui, sans-serif';
  order.forEach((car, i) => {
    const y = 240 + i * 52;
    panel(ctx, VIEW_W / 2 - 250, y - 34, 500, 44);
    ctx.fillStyle = car.color;
    ctx.fillRect(VIEW_W / 2 - 236, y - 22, 16, 16);
    ctx.fillStyle = car.isPlayer ? COL.accent : COL.hudText;
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}.  ${car.name}`, VIEW_W / 2 - 208, y);
    ctx.textAlign = 'right';
    ctx.fillText(car.finishMs ? formatMs(car.finishMs) : `best ${formatMs(car.bestLapMs)}`, VIEW_W / 2 + 236, y);
    ctx.textAlign = 'center';
  });
  ctx.fillStyle = COL.hudText;
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText('Press R or click to race again', VIEW_W / 2, 240 + order.length * 52 + 36);
  ctx.textAlign = 'left';
}
