// Rival drivers. Each one aims at a point on the centreline ahead of
// its car, offset toward its favourite side of the road, and lifts off
// when the road ahead bends harder than its skill allows.

import { ENGINE } from './config.js';
import { pointAtDistance, TRACK_LENGTH } from './track.js';

const wrapAngle = (a) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};

export function makeBrain(driver, rng) {
  return {
    offset: driver.offset,
    wanderPhase: rng() * Math.PI * 2,
    wanderSpeed: 0.14 + rng() * 0.2,
    caution: 0.86 + rng() * 0.2,
    reaction: 0.9 + rng() * 0.25,
  };
}

export function aiControl(car, brain, located, raceSeconds) {
  const speed = Math.abs(car.speed);
  const lookAhead = 84 + speed * 0.52;
  const wander = Math.sin(raceSeconds * brain.wanderSpeed + brain.wanderPhase) * 13;
  const targetDist = located.dist + lookAhead;
  const target = pointAtDistance(targetDist, brain.offset + wander);

  const toTarget = Math.atan2(target.y - car.y, target.x - car.x);
  const err = wrapAngle(toTarget - car.angle);
  const steer = Math.max(-1, Math.min(1, err * 2.3));

  // Corner speed: sample the sharpest curvature in the next stretch
  // and brake for it early when it beats what the driver dares.
  let worst = 0;
  for (let k = 0; k < 5; k++) {
    const ahead = pointAtDistance(located.dist + 60 + k * 55, 0);
    worst = Math.max(worst, Math.abs(aheadCurve(ahead.index)));
  }
  const cornerTop = Math.min(ENGINE.topSpeed, 118 / Math.max(0.055, worst) * brain.caution);
  const goalTop = ENGINE.topSpeed * car.skill * brain.reaction;

  let throttle = 0;
  let brake = 0;
  const wanted = Math.min(goalTop, cornerTop);
  if (car.speed < wanted - 8) throttle = 1;
  else if (car.speed > wanted + 26) brake = 0.85;
  else throttle = 0.35;

  // A car that ended up facing the scenery just drives out of it.
  if (Math.abs(err) > 2.4 && speed < 60) {
    throttle = 0.7;
  }
  return { steer, throttle, brake, handbrake: false };
}

import { sampleAt } from './track.js';
function aheadCurve(index) {
  return sampleAt(index).curve;
}

export const aiTrackLength = TRACK_LENGTH;
