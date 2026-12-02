// The screenshot scenes behind ?shot=grid|race|battle|finish. Each plays the
// real race forward from a fresh start with a capable AI driver in the
// player's car, for a fixed number of fixed steps, so the frame is what a
// real race looks like and the same scene always renders the same frame:
// the grid under its countdown lights, the field spread around the lap, a
// close fight late in the race, and the finish table.

import { STEP } from './config.js';
import { createRace, SCREEN_FINISHED } from './race.js';
import { createDriver, driverInput } from './ai.js';
import { createRandom } from './random.js';

const SHOT_SEED = 20261202;

/** Run `seconds` of race steps with the AI driving the player's car. */
function runSeconds(race, driver, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const input = driverInput(driver, race.player, race.cars, race.raceTime, race.playerStanding.progress, race.playerStanding.progress);
    race.step(input);
    race.events.length = 0;
  }
}

/** Set up the named scene and return the race, frozen at the frame to capture. */
export function stageShot(name) {
  const race = createRace(SHOT_SEED);
  const driver = createDriver(1.0, 0.6, createRandom(99));
  if (name === 'grid') {
    race.startRace();
    runSeconds(race, driver, 1.5); // countdown burning, lights lit, field on the grid
    return race;
  }
  race.startRace();
  runSeconds(race, driver, 3.2); // burn the countdown
  if (name === 'race') {
    runSeconds(race, driver, 19);
  } else if (name === 'battle') {
    runSeconds(race, driver, 37);
  } else if (name === 'finish') {
    let guard = 0;
    while (race.screen !== SCREEN_FINISHED && guard < 150) {
      runSeconds(race, driver, 1);
      guard += 1;
    }
  }
  return race;
}
