// Race control: the grid, the countdown, lap and sector validation,
// live positions, timing and the finish. A lap only counts when the
// car has crossed every sector in order before the line, so cutting
// the hairpin across the grass cannot fake a fast lap.

import { COUNTDOWN_MS, COUNTDOWN_STEPS, DRIVERS, FIELD_SIZE, RACE_LAPS } from './config.js';
import { makeCar, stepCar, separateCars } from './car.js';
import { makeBrain, aiControl } from './ai.js';
import { locate, SECTORS, startPose, TRACK_LENGTH } from './track.js';
import { mulberry32 } from './random.js';

export const PHASES = { MENU: 'menu', COUNTDOWN: 'countdown', RACING: 'racing', DONE: 'done' };

export function createRace(audio) {
  const rng = mulberry32(987654321);
  const cars = [];
  const brains = [];
  for (let i = 0; i < FIELD_SIZE; i++) {
    cars.push(makeCar(DRIVERS[i], startPose(i), i === 0));
    brains.push(makeBrain(DRIVERS[i], rng));
  }

  const race = {
    cars,
    phase: PHASES.MENU,
    countdownIndex: -1,
    countdownAt: 0,
    startedAt: 0,
    elapsedMs: 0,
    player,
    standings,
    update,
  };
  const playerCar = cars[0];

  function player() { return playerCar; }

  function reset() {
    for (let i = 0; i < FIELD_SIZE; i++) {
      const fresh = makeCar(DRIVERS[i], startPose(i), i === 0);
      Object.assign(cars[i], fresh);
    }
    race.elapsedMs = 0;
    race.countdownIndex = -1;
  }

  function beginCountdown(now) {
    reset();
    race.phase = PHASES.COUNTDOWN;
    race.countdownIndex = 0;
    race.countdownAt = now;
    audio.countdown(false);
  }

  function update(now, dt, playerControl) {
    if (race.phase === PHASES.COUNTDOWN) {
      if (now - race.countdownAt >= COUNTDOWN_MS) {
        race.countdownIndex += 1;
        race.countdownAt = now;
        if (race.countdownIndex >= COUNTDOWN_STEPS.length) {
          race.phase = PHASES.RACING;
          race.startedAt = now;
          for (const car of cars) car.lapStartedAt = now;
        } else {
          audio.countdown(COUNTDOWN_STEPS[race.countdownIndex] === 'GO');
        }
      }
      return;
    }
    if (race.phase !== PHASES.RACING) return;

    race.elapsedMs = now - race.startedAt;
    const raceSeconds = race.elapsedMs / 1000;

    for (let i = 0; i < cars.length; i++) {
      const car = cars[i];
      if (car.finished) {
        // Finished cars roll to a stop off the racing line.
        stepCar(car, { steer: 0, throttle: 0, brake: 0.4, handbrake: false }, dt, locate(car.x, car.y, car.hint ?? 0));
        continue;
      }
      const located = locate(car.x, car.y, car.hint ?? 0);
      car.hint = located.index;
      const control = car.isPlayer ? playerControl : aiControl(car, brains[i], located, raceSeconds);
      stepCar(car, control, dt, located);
      trackProgress(car, locate(car.x, car.y, located.index), now);
    }
    separateCars(cars);
    rankCars(now);
  }

  function trackProgress(car, located, now) {
    // Unwrap the centreline distance so progress never jumps backwards
    // at the start line; sectors gate the lap itself.
    let delta = located.dist - car.lastDist;
    if (delta < -TRACK_LENGTH / 2) delta += TRACK_LENGTH;
    if (delta > TRACK_LENGTH / 2) delta -= TRACK_LENGTH;
    if (delta > 0) car.progress += delta;
    car.lastDist = located.dist;

    const idx = located.index;
    if (car.sector < SECTORS.length) {
      const target = SECTORS[car.sector];
      const halfWindow = 40;
      let gap = idx - target;
      if (gap < -SECTORS.length) gap += 0; // indices share the sample space
      if (Math.abs(gap) <= halfWindow || (gap > 0 && gap < 200)) car.sector += 1;
      return;
    }
    // All sectors visited: crossing the line (index wraps near 0) ends the lap.
    if (idx < 90 && car.progress > 0) {
      completeLap(car, now);
    }
  }

  function completeLap(car, now) {
    const lapMs = now - car.lapStartedAt;
    car.lastLapMs = lapMs;
    if (!car.bestLapMs || lapMs < car.bestLapMs) car.bestLapMs = lapMs;
    car.lap += 1;
    car.sector = 0;
    car.lapStartedAt = now;
    if (car.isPlayer) audio.lap();
    if (car.lap > RACE_LAPS) {
      car.finished = true;
      car.finishMs = race.elapsedMs;
      if (car.isPlayer) {
        audio.finish();
        race.phase = PHASES.DONE;
      }
    }
  }

  function rankCars(now) {
    const order = [...cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishMs - b.finishMs;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return (b.lap - a.lap) || (b.progress - a.progress);
    });
    order.forEach((car, i) => { car.place = i + 1; });
    race.finalOrder = order;
    void now;
  }

  function standings() {
    return race.finalOrder ?? [...cars].sort((a, b) => a.place - b.place);
  }

  race.beginCountdown = beginCountdown;
  race.reset = reset;
  return race;
}

export function formatMs(ms) {
  if (ms === null || ms === undefined) return '--:--.---';
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const t = Math.floor(ms % 1000);
  return `${m}:${String(s).padStart(2, '0')}.${String(t).padStart(3, '0')}`;
}
