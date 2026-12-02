// Palm Coast Grand Prix: boot, the fixed-step loop, and the wiring between
// the race, the renderer, the input and the sound. With ?shot=<scene> in the
// URL it instead stages one deterministic screenshot scene and draws a
// single frame (that is how the entry's screenshots were taken).

import { BEST_KEY, FIELD, STEP } from './config.js';
import { createRace, SCREEN_FINISHED, SCREEN_RACING, SCREEN_TITLE } from './race.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { drawScene } from './render.js';
import { stageShot } from './shots.js';
import { forwardSpeed } from './car.js';
import { CAR } from './config.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = FIELD.width;
canvas.height = FIELD.height;

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');

function loadBestEver() {
  try {
    const raw = window.localStorage.getItem(BEST_KEY);
    const value = raw === null ? null : Number(raw);
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

function saveBestEver(value) {
  try { window.localStorage.setItem(BEST_KEY, String(value)); } catch { /* private mode: the best lap just is not kept */ }
}

if (shotName) {
  const race = stageShot(shotName);
  drawScene(ctx, race, { message: null, messageAlpha: 0, bestEver: race.playerStanding.bestLap }, 0);
  window.__shotReady = shotName;
} else {
  const input = createInput(canvas);
  const audio = createAudio();
  let bestEver = loadBestEver();
  let race = createRace((Date.now() % 90000) + 7);
  let message = null;
  let messageUntil = 0;
  let accumulator = 0;
  let lastStamp = performance.now();

  window.addEventListener('pointerdown', () => audio.unlock(), { once: false });
  window.addEventListener('keydown', () => audio.unlock(), { once: false });

  function showMessage(text, seconds) {
    message = text;
    messageUntil = performance.now() / 1000 + seconds;
  }

  function drainEvents() {
    for (const event of race.events.splice(0)) {
      if (event === 'go') { showMessage('GO!', 0.9); audio.count(true); }
      else if (event.startsWith('count:')) audio.count(false);
      else if (event === 'final-lap') { showMessage('FINAL LAP', 1.6); audio.lap(); }
      else if (event.startsWith('lap:')) { showMessage(`LAP ${event.slice(4)}`, 1.4); audio.lap(); }
      else if (event === 'finish') { showMessage('FINISH!', 1.8); audio.finish(); }
    }
    const best = race.playerStanding.bestLap;
    if (best !== null && (bestEver === null || best < bestEver)) {
      bestEver = best;
      saveBestEver(best);
    }
  }

  function frame(stamp) {
    const dt = Math.min(0.1, (stamp - lastStamp) / 1000);
    lastStamp = stamp;
    accumulator += dt;
    while (accumulator >= STEP) {
      if ((race.screen === SCREEN_TITLE || race.screen === SCREEN_FINISHED) && input.consumeStart()) {
        race = createRace((Date.now() % 90000) + 7);
        race.startRace();
      }
      race.step(input.read(race.player.x));
      accumulator -= STEP;
    }
    drainEvents();
    const now = stamp / 1000;
    const alpha = message === null ? 0 : Math.max(0, Math.min(1, (messageUntil - now) / 0.35));
    drawScene(ctx, race, { message, messageAlpha: alpha, bestEver }, dt);
    const speedNorm = Math.min(1, Math.abs(forwardSpeed(race.player)) / CAR.maxSpeed);
    audio.engine(speedNorm, race.screen === SCREEN_RACING);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
