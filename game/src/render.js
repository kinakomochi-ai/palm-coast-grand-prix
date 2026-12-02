// Everything the player sees: the circuit from above (grass, sand, kerbs,
// palms, the grandstand by the start straight), the cars with their drift
// smoke and dust, and the race furniture — lap counter, position, speed
// readout, lap times, minimap, countdown lights and the finish table.

import { CAR, FIELD, FONT, PALETTE, RACE, TRACK } from './config.js';
import { createRandom } from './random.js';
import { locate, pointAt, trackLength, trackSamples } from './track.js';
import { forwardSpeed } from './car.js';
import { currentPlaces, playerPlace, SCREEN_COUNTDOWN, SCREEN_FINISHED, SCREEN_RACING, SCREEN_TITLE } from './race.js';

/** Seconds as m:ss.t, or ss.t under a minute. */
export function formatTime(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return m > 0 ? `${m}:${s.toFixed(1).padStart(4, '0')}` : `${s.toFixed(1)}`;
}

// ---- decorations, placed once from a fixed seed so every frame and every screenshot agrees ----

function placeDecorations() {
  const random = createRandom(20261202);
  const palms = [];
  let guard = 0;
  while (palms.length < 34 && guard < 900) {
    guard += 1;
    const x = 36 + random() * (FIELD.width - 72);
    const y = 36 + random() * (FIELD.height - 72);
    if (locate(x, y).distance < TRACK.halfWidth + 40) continue;
    if (x > 440 && x < 850 && y > 630) continue; // the grandstand's ground
    if (palms.some((p) => Math.hypot(p.x - x, p.y - y) < 54)) continue;
    palms.push({ x, y, scale: 0.8 + random() * 0.5, lean: random() * Math.PI * 2 });
  }
  const stacks = [0.07, 0.3, 0.52, 0.79].map((f, i) => {
    const side = i % 2 === 0 ? 1 : -1;
    const p = pointAt(trackLength * f, side * (TRACK.halfWidth + 17));
    return { x: p.x, y: p.y };
  });
  return { palms, stacks };
}

const DECOR = placeDecorations();
const particles = [];

/** Spawn drift smoke, sand dust and scrape sparks behind the cars, then age them. */
function updateParticles(cars, dt) {
  for (const car of cars) {
    const speed = Math.hypot(car.vx, car.vy);
    const backX = car.x - Math.cos(car.angle) * 18;
    const backY = car.y - Math.sin(car.angle) * 18;
    if (car.drifting && particles.length < 420) {
      particles.push({ x: backX, y: backY, vx: -car.vx * 0.12, vy: -car.vy * 0.12, life: 0, max: 0.7, size: 7, kind: 'smoke' });
    } else if (!car.onRoad && speed > 70 && particles.length < 420) {
      particles.push({ x: backX, y: backY, vx: -car.vx * 0.2, vy: -car.vy * 0.2, life: 0, max: 0.5, size: 6, kind: 'dust' });
    } else if (car.scrape && speed > 60 && particles.length < 420) {
      particles.push({ x: car.x, y: car.y, vx: (Math.random() - 0.5) * 90, vy: (Math.random() - 0.5) * 90, life: 0, max: 0.3, size: 3, kind: 'spark' });
    }
  }
  for (let i = particles.length - 1; i >= 0; i -= 1) {
    const p = particles[i];
    p.life += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.life >= p.max) particles.splice(i, 1);
  }
}

function drawParticles(ctx) {
  for (const p of particles) {
    const t = p.life / p.max;
    ctx.globalAlpha = (1 - t) * (p.kind === 'spark' ? 0.9 : 0.34);
    ctx.fillStyle = p.kind === 'smoke' ? '#e8e8e8' : p.kind === 'dust' ? PALETTE.sand : '#ffd34d';
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (p.kind === 'spark' ? 1 : 1 + t * 1.8), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ---- the circuit ----

function centrelinePath(ctx) {
  ctx.beginPath();
  trackSamples.forEach((sample, i) => {
    if (i === 0) ctx.moveTo(sample.x, sample.y); else ctx.lineTo(sample.x, sample.y);
  });
  ctx.closePath();
}

function drawGround(ctx) {
  ctx.fillStyle = PALETTE.grass;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.fillStyle = PALETTE.grassDark;
  for (let x = 0; x < FIELD.width; x += 160) ctx.fillRect(x, 0, 80, FIELD.height);
  // The infield pond, ringed with sand.
  ctx.fillStyle = PALETTE.sand;
  ctx.beginPath(); ctx.ellipse(648, 428, 118, 64, 0.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = PALETTE.water;
  ctx.beginPath(); ctx.ellipse(648, 428, 102, 52, 0.2, 0, Math.PI * 2); ctx.fill();
}

function drawTrack(ctx) {
  // Sand run-off, then kerbs in alternating chunks, then the asphalt itself.
  centrelinePath(ctx);
  ctx.strokeStyle = PALETTE.sand;
  ctx.lineWidth = TRACK.halfWidth * 2 + 30;
  ctx.lineJoin = 'round';
  ctx.stroke();
  const chunk = 15;
  for (let i = 0; i < trackSamples.length; i += chunk) {
    ctx.beginPath();
    for (let j = 0; j <= chunk; j += 1) {
      const sample = trackSamples[(i + j) % trackSamples.length];
      if (j === 0) ctx.moveTo(sample.x, sample.y); else ctx.lineTo(sample.x, sample.y);
    }
    ctx.strokeStyle = Math.floor(i / chunk) % 2 === 0 ? PALETTE.kerbRed : PALETTE.kerbWhite;
    ctx.lineWidth = TRACK.halfWidth * 2 + 9;
    ctx.stroke();
  }
  centrelinePath(ctx);
  ctx.strokeStyle = PALETTE.asphalt;
  ctx.lineWidth = TRACK.halfWidth * 2;
  ctx.stroke();
  // Edge lines and the dashed centre line.
  for (const sideSign of [-1, 1]) {
    ctx.beginPath();
    trackSamples.forEach((sample, i) => {
      const x = sample.x + sample.normal.x * sideSign * (TRACK.halfWidth - 4);
      const y = sample.y + sample.normal.y * sideSign * (TRACK.halfWidth - 4);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.strokeStyle = 'rgba(232,230,218,0.5)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  centrelinePath(ctx);
  ctx.strokeStyle = 'rgba(232,230,218,0.4)';
  ctx.lineWidth = 3;
  ctx.setLineDash([30, 34]);
  ctx.stroke();
  ctx.setLineDash([]);
  drawStartLine(ctx);
  drawGridSlots(ctx);
}

/** The chequered start/finish line across the road at s = 0: crossing it is what a lap means. */
function drawStartLine(ctx) {
  const centre = pointAt(0, 0);
  const across = centre.angle + Math.PI / 2;
  const rows = 2;
  const cols = 10;
  const cellW = TRACK.halfWidth * 2 / cols;
  const cellH = 7;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const along = (r - (rows - 1) / 2) * cellH;
      const side = -TRACK.halfWidth + (c + 0.5) * cellW;
      const p = pointAt(along, side);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(across);
      ctx.fillStyle = (c + r) % 2 === 0 ? '#14161a' : '#f2efe6';
      ctx.fillRect(-cellW / 2, -cellH / 2, cellW, cellH);
      ctx.restore();
    }
  }
}

/** Faint boxes where the grid forms up, behind the line. */
function drawGridSlots(ctx) {
  ctx.strokeStyle = 'rgba(232,230,218,0.35)';
  ctx.lineWidth = 2;
  for (const back of [34, 76]) {
    for (const side of [-21, 21]) {
      const pose = pointAt(-back, side);
      ctx.save();
      ctx.translate(pose.x, pose.y);
      ctx.rotate(pose.angle);
      ctx.strokeRect(-CAR.length / 2 - 3, -CAR.width / 2 - 3, CAR.length + 6, CAR.width + 6);
      ctx.restore();
    }
  }
}

function drawDecorations(ctx) {
  // Grandstand by the start straight: stepped rows, a roof, and a dotted crowd.
  ctx.fillStyle = '#8d9299';
  ctx.fillRect(468, 660, 344, 44);
  ctx.fillStyle = '#6f747b';
  for (let row = 0; row < 4; row += 1) ctx.fillRect(468, 668 + row * 9, 344, 3);
  ctx.fillStyle = '#37414d';
  ctx.fillRect(456, 648, 368, 10);
  const crowd = createRandom(41);
  for (let i = 0; i < 260; i += 1) {
    ctx.fillStyle = ['#e8e6da', '#d8453a', '#2e7fd9', '#f2b21b', '#8b4fd8'][Math.floor(crowd() * 5)];
    ctx.fillRect(474 + crowd() * 332, 662 + crowd() * 38, 3, 3);
  }
  ctx.fillStyle = PALETTE.text;
  ctx.font = `700 15px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('PALM COAST', 640, 644);
  // Tyre stacks on the corner run-offs.
  for (const stack of DECOR.stacks) {
    for (const [ox, oy] of [[0, 0], [13, 4], [5, 12]]) {
      ctx.fillStyle = '#22252b';
      ctx.beginPath(); ctx.arc(stack.x + ox, stack.y + oy, 8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = PALETTE.kerbWhite;
      ctx.beginPath(); ctx.arc(stack.x + ox, stack.y + oy, 3.4, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Palms: a short trunk and six fronds.
  for (const palm of DECOR.palms) {
    ctx.save();
    ctx.translate(palm.x, palm.y);
    ctx.scale(palm.scale, palm.scale);
    ctx.strokeStyle = '#7a5a34';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, 6); ctx.quadraticCurveTo(3, -2, 6, -9); ctx.stroke();
    ctx.strokeStyle = '#2f7a33';
    ctx.lineWidth = 3;
    for (let f = 0; f < 6; f += 1) {
      const a = palm.lean + f * Math.PI / 3;
      ctx.beginPath();
      ctx.moveTo(6, -9);
      ctx.quadraticCurveTo(6 + Math.cos(a) * 13, -9 + Math.sin(a) * 13 - 4, 6 + Math.cos(a) * 21, -9 + Math.sin(a) * 21 + 3);
      ctx.stroke();
    }
    ctx.restore();
  }
}

// ---- cars ----

function drawCar(ctx, car, isPlayer) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Shadow, then wheels, body, stripe, cockpit and nose.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.roundRect(-CAR.length / 2 + 2, -CAR.width / 2 + 3, CAR.length, CAR.width, 6); ctx.fill();
  ctx.fillStyle = '#15171c';
  for (const [wx, wy] of [[-11, -11], [11, -11], [-11, 8], [11, 8]]) ctx.fillRect(wx - 4, wy, 9, 4.4);
  ctx.fillStyle = car.colour;
  ctx.beginPath(); ctx.roundRect(-CAR.length / 2, -CAR.width / 2, CAR.length, CAR.width, 6); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(-CAR.length / 2 + 4, -2.4, CAR.length - 10, 4.8);
  ctx.fillStyle = '#20242c';
  ctx.beginPath(); ctx.roundRect(-3, -6.4, 12, 12.8, 4); ctx.fill();
  ctx.fillStyle = '#9fd8e8';
  ctx.beginPath(); ctx.roundRect(1, -5, 6, 10, 3); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(CAR.length / 2 - 4, -CAR.width / 2, 3, CAR.width);
  if (isPlayer) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(-CAR.length / 2 - 2.5, -CAR.width / 2 - 2.5, CAR.length + 5, CAR.width + 5, 8); ctx.stroke();
  }
  ctx.restore();
  if (isPlayer) {
    // A small chevron over the player's car so it is never lost in the field.
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(car.x, car.y - 30 + Math.sin(performance.now() / 300) * 2);
    ctx.lineTo(car.x - 7, car.y - 40);
    ctx.lineTo(car.x + 7, car.y - 40);
    ctx.closePath(); ctx.fill();
  }
}

// ---- HUD and screens ----

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.panel;
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.fill(); ctx.stroke();
}

function drawHud(ctx, race, bestEver) {
  const standing = race.playerStanding;
  const lapShown = Math.min(RACE.laps, standing.lap);
  panel(ctx, 16, 16, 228, 92);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `600 13px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('LAP', 30, 40);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `800 34px ${FONT}`;
  ctx.fillText(`${lapShown} / ${RACE.laps}`, 30, 76);
  ctx.fillStyle = PALETTE.accent;
  ctx.font = `800 20px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(`POS ${playerPlace(race)}/${RACE.racers}`, 230, 74);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `600 12px ${FONT}`;
  ctx.fillText('POSITION', 230, 40);

  const kmh = Math.round(Math.abs(forwardSpeed(race.player)) * CAR.kmhPerPixel);
  panel(ctx, 1088, 16, 176, 92);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `600 13px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('SPEED', 1102, 40);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `800 40px ${FONT}`;
  ctx.fillText(String(kmh), 1102, 80);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `600 13px ${FONT}`;
  ctx.fillText('km/h', 1102 + ctx.measureText(String(kmh)).width + 34, 80);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(1102, 90, 148, 6);
  ctx.fillStyle = PALETTE.accent;
  ctx.fillRect(1102, 90, 148 * Math.min(1, kmh / (CAR.maxSpeed * CAR.kmhPerPixel)), 6);

  panel(ctx, 16, 612, 262, 92);
  ctx.font = `600 12px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  ctx.textAlign = 'left';
  ctx.fillText('CURRENT', 30, 636);
  ctx.fillText('LAST', 30, 662);
  ctx.fillText('BEST', 30, 688);
  ctx.font = `700 17px ${FONT}`;
  ctx.fillStyle = PALETTE.text;
  ctx.textAlign = 'right';
  const current = race.screen === SCREEN_RACING || race.screen === SCREEN_FINISHED ? race.raceTime - standing.lapStart : 0;
  ctx.fillText(formatTime(current), 264, 636);
  ctx.fillText(formatTime(standing.lastLap), 264, 662);
  ctx.fillStyle = PALETTE.accent;
  ctx.fillText(formatTime(bestEver ?? standing.bestLap), 264, 688);

  // Minimap: the circuit outline with a dot per car.
  panel(ctx, 1032, 596, 232, 108);
  ctx.strokeStyle = 'rgba(244,241,230,0.75)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  trackSamples.forEach((sample, i) => {
    const x = 1044 + sample.x / FIELD.width * 208;
    const y = 606 + sample.y / FIELD.height * 76;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.closePath(); ctx.stroke();
  for (const car of race.cars) {
    ctx.fillStyle = car.colour;
    ctx.beginPath();
    ctx.arc(1044 + car.x / FIELD.width * 208, 606 + car.y / FIELD.height * 76, car === race.player ? 4 : 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `600 10px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('PALM COAST CIRCUIT', 1044, 698);
}

function drawTitle(ctx, race) {
  ctx.fillStyle = 'rgba(10,14,10,0.45)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.accent;
  ctx.font = `800 26px ${FONT}`;
  ctx.fillText('P A L M   C O A S T', 640, 218);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `900 74px ${FONT}`;
  ctx.fillText('GRAND PRIX', 640, 292);
  ctx.font = `600 20px ${FONT}`;
  ctx.fillStyle = PALETTE.text;
  ctx.fillText(`${RACE.laps} laps · ${RACE.racers} cars · one chequered flag`, 640, 340);
  ctx.font = `500 17px ${FONT}`;
  ctx.fillStyle = '#d8dcc9';
  ctx.fillText('Drive with ↑ ↓ ← → or W A S D — brake early for the hairpin, hold SPACE to drift', 640, 396);
  ctx.fillText('Steer with the mouse held down if you prefer. Off the asphalt is sand: it will slow you down.', 640, 424);
  ctx.fillStyle = PALETTE.accent;
  ctx.font = `800 24px ${FONT}`;
  ctx.fillText('CLICK OR PRESS ENTER TO RACE', 640, 492);
  void race;
}

function drawCountdown(ctx, race) {
  const shown = Math.max(1, Math.ceil(race.countdown));
  ctx.textAlign = 'center';
  for (let i = 0; i < 3; i += 1) {
    ctx.beginPath();
    ctx.arc(590 + i * 50, 120, 17, 0, Math.PI * 2);
    ctx.fillStyle = i < 4 - shown ? '#d8453a' : 'rgba(255,255,255,0.18)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.stroke();
  }
  ctx.fillStyle = PALETTE.text;
  ctx.font = `900 92px ${FONT}`;
  ctx.fillText(String(shown), 640, 268);
}

function drawMessage(ctx, ui) {
  if (!ui.message || ui.messageAlpha <= 0) return;
  ctx.globalAlpha = Math.min(1, ui.messageAlpha);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.text;
  ctx.font = `900 64px ${FONT}`;
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 18;
  ctx.fillText(ui.message, 640, 300);
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;
}

function drawFinish(ctx, race) {
  ctx.fillStyle = 'rgba(10,14,10,0.5)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  panel(ctx, 380, 168, 520, 384);
  const place = playerPlace(race);
  const suffix = ['1ST', '2ND', '3RD', '4TH'][place - 1] ?? `${place}TH`;
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.accent;
  ctx.font = `900 44px ${FONT}`;
  ctx.fillText(`FINISH — ${suffix} PLACE`, 640, 232);
  ctx.font = `600 15px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText('chequered flag · final classification', 640, 260);
  const places = currentPlaces(race);
  ctx.font = `600 17px ${FONT}`;
  places.forEach((standing, i) => {
    const y = 306 + i * 44;
    ctx.textAlign = 'left';
    ctx.fillStyle = standing.index === 0 ? PALETTE.accent : PALETTE.text;
    ctx.fillText(`${i + 1}.`, 420, y);
    ctx.fillStyle = standing.car.colour;
    ctx.fillRect(452, y - 13, 16, 10);
    ctx.fillStyle = standing.index === 0 ? PALETTE.accent : PALETTE.text;
    ctx.fillText(standing.car.name, 480, y);
    ctx.textAlign = 'right';
    const detail = standing.finished
      ? `total ${formatTime(standing.finishTime)} · best ${formatTime(standing.bestLap)}`
      : `lap ${Math.min(RACE.laps, standing.lap)} of ${RACE.laps} · best ${formatTime(standing.bestLap)}`;
    ctx.fillText(detail, 860, y);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.text;
  ctx.font = `800 20px ${FONT}`;
  ctx.fillText('CLICK OR PRESS ENTER TO RACE AGAIN', 640, 516);
}

/** Draw one whole frame. `dt` is the frame's real seconds, used only for particles. */
export function drawScene(ctx, race, ui, dt) {
  drawGround(ctx);
  drawTrack(ctx);
  drawDecorations(ctx);
  updateParticles(race.cars, dt);
  drawParticles(ctx);
  for (const car of race.cars) drawCar(ctx, car, car === race.player);
  if (race.screen !== SCREEN_TITLE) drawHud(ctx, race, ui.bestEver);
  if (race.screen === SCREEN_TITLE) drawTitle(ctx, race);
  if (race.screen === SCREEN_COUNTDOWN) drawCountdown(ctx, race);
  if (race.screen === SCREEN_FINISHED) drawFinish(ctx, race);
  drawMessage(ctx, ui);
}
