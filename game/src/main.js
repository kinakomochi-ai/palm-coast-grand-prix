// Boot and the main loop. A fixed-step simulation (120 Hz physics,
// decoupled from the display rate) keeps handling identical on every
// machine, and the menu / countdown / racing / results flow is a
// small state machine driven by the race object.

import { VIEW_H, VIEW_W } from './config.js';
import { createRace, PHASES } from './race.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { drawMenu, drawResults, drawScene, makeCamera } from './render.js';
import { isShotMode, runShot } from './shots.js';
import { pointAtDistance, TRACK_LENGTH } from './track.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const audio = createAudio();
const input = createInput(canvas);
const race = createRace(audio);
const cam = makeCamera();

// Park the camera on the grid for the menu backdrop.
const gridView = pointAtDistance(TRACK_LENGTH - 170, 0);
cam.frame(gridView.x, gridView.y);

if (isShotMode()) {
  runShot(ctx, race);
} else {
  let last = performance.now();
  let accumulator = 0;
  const STEP = 1000 / 120;

  function frame(now) {
    requestAnimationFrame(frame);
    let delta = now - last;
    last = now;
    if (delta > 120) delta = 120;
    accumulator += delta;

    let startedAudio = false;
    const anyInput = input.confirm() || input.restart();
    if (anyInput && !startedAudio) { audio.start(); startedAudio = true; }
    if (input.mute()) audio.toggleMute();

    if (race.phase === PHASES.MENU) {
      if (input.confirm()) race.beginCountdown(now);
      drawMenu(ctx, race, cam);
    } else if (race.phase === PHASES.DONE) {
      if (input.restart() || input.confirm()) race.beginCountdown(now);
      drawResults(ctx, race, cam);
    } else {
      if (input.restart()) race.beginCountdown(now);
      while (accumulator >= STEP) {
        race.update(now, STEP / 1000, input.control());
        accumulator -= STEP;
      }
      cam.follow(race.player(), delta / 1000);
      audio.engine(race.player().speed / 455, race.phase === PHASES.RACING);
      drawScene(ctx, race, cam);
    }
    input.endFrame();
  }
  requestAnimationFrame(frame);
}
