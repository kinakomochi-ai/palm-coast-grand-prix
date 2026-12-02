// The rival drivers: each steers for a point on the centreline ahead of the
// car, brakes for the bend after it, and lifts when a car is right in front.
// A gentle rubber band (a little more top speed when trailing the player, a
// little less when far ahead) keeps the field close for a whole race without
// ever teleporting anyone.

import { CAR } from './config.js';
import { curvatureAhead, pointAt, trackLength } from './track.js';

/**
 * A driver with a fixed temperament: how deep it aims into corners, how late
 * it brakes and how much its pace wanders over a lap.
 */
export function createDriver(skill, aggression, random) {
  return { skill, aggression, wanderPhase: random() * Math.PI * 2, wanderRate: 0.11 + random() * 0.1 };
}

/**
 * The input a driver gives its car this step. `car` is its car, `others` the
 * other cars (nearest first matters not), `raceTime` seconds since the start
 * and `playerProgress`/`ownProgress` the unwrapped race distances used for
 * the rubber band.
 */
export function driverInput(driver, car, others, raceTime, ownProgress, playerProgress) {
  const speed = Math.hypot(car.vx, car.vy);
  const lookahead = 46 + speed * 0.62;
  const target = pointAt(car.s + lookahead, Math.sin(raceTime * driver.wanderRate + driver.wanderPhase) * 7 * driver.aggression);
  const dx = target.x - car.x;
  const dy = target.y - car.y;
  const targetAngle = Math.atan2(dy, dx);
  let diff = targetAngle - car.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, diff * 2.6));

  // Brake for the bend measured a little further ahead than the aim point.
  const bend = Math.abs(curvatureAhead(car.s, lookahead + 90));
  const bendSpeed = CAR.maxSpeed * driver.skill / (1 + bend * 3.4);
  let throttle = 1;
  if (speed > bendSpeed) throttle = speed > bendSpeed + 55 ? -1 : 0;

  // Lift rather than rear-end a car genuinely ahead in the same lane (a car
  // alongside on the grid must not count, or the whole field deadlocks).
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  for (const other of others) {
    if (other === car) continue;
    const relX = other.x - car.x;
    const relY = other.y - car.y;
    const ahead = relX * fx + relY * fy;
    const side = -relX * fy + relY * fx;
    if (ahead > 6 && ahead < 56 && Math.abs(side) < 24 && throttle > 0) throttle = 0;
  }

  // Rubber band against the player's progress, capped so it never feels rigged.
  const behind = playerProgress - ownProgress;
  const band = Math.max(-0.06, Math.min(0.09, behind / trackLength * 0.09));
  return { throttle, steer, drift: Math.abs(diff) > 0.62 && speed > 190, band };
}
