// The race itself: grid, countdown, laps, timing, positions and the finish.
// A lap only counts when the car has physically visited every sector since
// the last crossing of the start line, so cutting across the infield to the
// line wins nothing. Places are decided by finish order, then by distance
// covered, and the player's race ends when the player finishes.

import { PALETTE, RACE, STEP } from './config.js';
import { createCar, stepCar, collideCars } from './car.js';
import { createDriver, driverInput } from './ai.js';
import { createRandom } from './random.js';
import { pointAt, sectorAt, trackLength } from './track.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACING = 'racing';
export const SCREEN_FINISHED = 'finished';

const GRID_SLOTS = [
  { back: 34, side: -21 },
  { back: 34, side: 21 },
  { back: 76, side: -21 },
  { back: 76, side: 21 },
];

/** Per-car race bookkeeping, parallel to race.cars. */
function createStanding(car, index) {
  return {
    car,
    index,
    lap: 1,
    progress: 0,
    lastS: car.s,
    sectorsSeen: 0,
    lapStart: 0,
    lastLap: null,
    bestLap: null,
    finished: false,
    finishTime: null,
    place: null,
  };
}

export function createRace(seed) {
  const random = createRandom(seed);
  const colours = [PALETTE.player, ...PALETTE.rivals];
  const names = ['YOU', ...PALETTE.rivalNames];
  const cars = GRID_SLOTS.map((slot, i) => {
    const pose = pointAt(-slot.back, slot.side);
    return createCar(pose.x, pose.y, pose.angle, colours[i], names[i]);
  });
  // Locate every parked car once so each standing starts from its true arc length.
  for (const car of cars) stepCarIdle(car);
  const race = {
    cars,
    drivers: cars.slice(1).map(() => createDriver(0.9 + random() * 0.14, 0.5 + random() * 0.7, random)),
    standings: [],
    screen: SCREEN_TITLE,
    countdown: RACE.countdownSeconds,
    lastCountShown: 4,
    raceTime: 0,
    finishDelay: 0,
    events: [],
    seed,
  };
  race.standings = cars.map((car, i) => {
    const standing = createStanding(car, i);
    standing.progress = car.s > trackLength / 2 ? car.s - trackLength : car.s;
    standing.lastS = car.s;
    return standing;
  });
  race.player = cars[0];
  race.playerStanding = race.standings[0];
  race.startRace = () => {
    if (race.screen !== SCREEN_TITLE && race.screen !== SCREEN_FINISHED) return;
    race.screen = SCREEN_COUNTDOWN;
    race.countdown = RACE.countdownSeconds;
    race.lastCountShown = 4;
  };
  race.step = (playerInput) => stepRace(race, playerInput);
  return race;
}

/** Fill a parked car's track position without moving it. */
function stepCarIdle(car) {
  const savedX = car.x; const savedY = car.y;
  stepCar(car, { throttle: 0, steer: 0, drift: false });
  car.x = savedX; car.y = savedY; car.vx = 0; car.vy = 0;
}

/** Places as they stand now: finishers by finish time, the rest by distance covered. */
export function currentPlaces(race) {
  return [...race.standings].sort((a, b) => {
    if (a.finished && b.finished) return (a.finishTime ?? 0) - (b.finishTime ?? 0);
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
}

/** The player's current place, 1-based. */
export function playerPlace(race) {
  return currentPlaces(race).indexOf(race.playerStanding) + 1;
}

/** Advance the whole race by one fixed step. */
function stepRace(race, playerInput) {
  if (race.screen === SCREEN_COUNTDOWN) {
    race.countdown -= STEP;
    const shown = Math.max(0, Math.ceil(race.countdown));
    if (shown !== race.lastCountShown && shown >= 1) {
      race.lastCountShown = shown;
      race.events.push(`count:${shown}`);
    }
    if (race.countdown <= 0) {
      race.screen = SCREEN_RACING;
      race.events.push('go');
      for (const standing of race.standings) standing.lapStart = 0;
    }
    return;
  }
  if (race.screen !== SCREEN_RACING && race.screen !== SCREEN_FINISHED) return;

  race.raceTime += STEP;
  const inputs = race.cars.map((car, i) => {
    if (i === 0) {
      return race.screen === SCREEN_FINISHED ? { throttle: 0, steer: 0, drift: false } : playerInput;
    }
    const standing = race.standings[i];
    if (standing.finished) return { throttle: 0.4, steer: 0, drift: false };
    const input = driverInput(race.drivers[i - 1], car, race.cars, race.raceTime, standing.progress, race.playerStanding.progress);
    // The rubber band as a gentle push or drag along the nose.
    if (input.band) {
      const push = input.band * 1500 * STEP;
      car.vx += Math.cos(car.angle) * push;
      car.vy += Math.sin(car.angle) * push;
    }
    return input;
  });

  for (let i = 0; i < race.cars.length; i += 1) stepCar(race.cars[i], inputs[i]);
  for (let i = 0; i < race.cars.length; i += 1) {
    for (let j = i + 1; j < race.cars.length; j += 1) collideCars(race.cars[i], race.cars[j]);
  }
  for (const standing of race.standings) updateStanding(race, standing);

  if (race.screen === SCREEN_RACING && race.playerStanding.finished) {
    race.finishDelay += STEP;
    if (race.finishDelay > 1.1) {
      race.screen = SCREEN_FINISHED;
      race.events.push('podium');
    }
  }
}

/** Lap, sector and finish bookkeeping for one car after it has moved. */
function updateStanding(race, standing) {
  const car = standing.car;
  let delta = car.s - standing.lastS;
  if (delta < -trackLength / 2) delta += trackLength;
  if (delta > trackLength / 2) delta -= trackLength;
  standing.progress += delta;
  standing.lastS = car.s;
  standing.sectorsSeen |= 1 << sectorAt(car.s);
  if (standing.finished) return;

  const lapDone = Math.floor(standing.progress / trackLength);
  const expectedLap = standing.lap; // laps completed so far is lap-1 before crossing
  if (lapDone >= expectedLap && standing.progress >= 0) {
    // A crossing counts only with every sector visited since the last one.
    if (standing.sectorsSeen === (1 << 4) - 1 || standing.lap === 1 && standing.progress < trackLength) {
      const lapTime = race.raceTime - standing.lapStart;
      if (standing.lap >= 1 && standing.progress >= trackLength * 0.5) {
        standing.lastLap = lapTime;
        if (standing.bestLap === null || lapTime < standing.bestLap) standing.bestLap = lapTime;
      }
      standing.lap += 1;
      standing.lapStart = race.raceTime;
      standing.sectorsSeen = 1 << sectorAt(car.s);
      if (standing.index === 0 && standing.lap <= RACE.laps) race.events.push(standing.lap === RACE.laps ? 'final-lap' : `lap:${standing.lap}`);
      if (standing.lap > RACE.laps) {
        standing.finished = true;
        standing.finishTime = race.raceTime;
        standing.place = race.standings.filter((s) => s.finished).length;
        if (standing.index === 0) race.events.push('finish');
      }
    } else {
      standing.sectorsSeen = 1 << sectorAt(car.s);
      standing.lap = lapDone + 1; // resync without crediting a lap time
      standing.lapStart = race.raceTime;
    }
  }
}
