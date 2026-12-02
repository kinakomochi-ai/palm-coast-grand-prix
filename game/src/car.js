// One car's arcade physics: a velocity vector split every step into the
// part along the nose and the part sliding sideways. Grip eats the sideways
// part; a drift (handbrake) lowers the grip so the tail steps out, and the
// sand off the road caps speed and grip until the car is back on asphalt.

import { CAR, STEP } from './config.js';
import { locate } from './track.js';

/** A fresh car standing at a pose, with its track-locating state. */
export function createCar(x, y, angle, colour, name) {
  return {
    x, y, angle,
    vx: 0, vy: 0,
    colour, name,
    trackIndex: -1,
    s: 0,
    lateral: 0,
    onRoad: true,
    drifting: false,
    scrape: 0,
  };
}

/** Speed along the nose, signed (negative when reversing). */
export function forwardSpeed(car) {
  return car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle);
}

/** Total speed in world pixels per second. */
export function speedOf(car) {
  return Math.hypot(car.vx, car.vy);
}

/**
 * Advance one car by one fixed step. `input` is { throttle: -1..1,
 * steer: -1..1, drift: boolean }: throttle 1 is full gas, -1 is brake and
 * then reverse. Returns nothing; read scrape/drifting for effects.
 */
export function stepCar(car, input) {
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  let forward = car.vx * fx + car.vy * fy;
  let sideX = car.vx - forward * fx;
  let sideY = car.vy - forward * fy;

  // Engine, brake and reverse act along the nose.
  if (input.throttle > 0) {
    forward += CAR.accel * input.throttle * STEP * (1 - Math.max(0, forward) / (CAR.maxSpeed * 1.18));
  } else if (input.throttle < 0) {
    if (forward > 12) forward -= CAR.brake * -input.throttle * STEP;
    else forward += CAR.accel * 0.55 * input.throttle * STEP;
  }
  if (forward < -CAR.reverseMax) forward = -CAR.reverseMax;
  if (!car.onRoad && forward > CAR.offroadMaxSpeed) forward = Math.max(CAR.offroadMaxSpeed, forward - 320 * STEP);

  // Drag and rolling resistance.
  forward -= forward * CAR.drag * STEP + Math.sign(forward) * Math.min(Math.abs(forward), CAR.rollingDrag * STEP);

  // Steering: more bite at road speeds, none standing still, wider on a drift.
  const speedFactor = Math.min(1, Math.abs(forward) / 120) * (forward < 0 ? -1 : 1);
  const rate = input.drift ? CAR.driftTurnRate : CAR.turnRate;
  car.angle += input.steer * rate * speedFactor * STEP * (1 - Math.min(0.45, Math.abs(forward) / CAR.maxSpeed * 0.45));

  // Grip eats the sideways slide; a drift (or the sand) lets it live.
  const nfx = Math.cos(car.angle);
  const nfy = Math.sin(car.angle);
  const newForward = forward;
  let newSideX = sideX; let newSideY = sideY;
  const grip = !car.onRoad ? CAR.offroadGrip : (input.drift ? CAR.driftGrip : CAR.grip);
  const keep = Math.exp(-grip * STEP);
  newSideX *= keep; newSideY *= keep;
  car.drifting = input.drift && Math.abs(forward) > 90 && Math.hypot(newSideX, newSideY) > 26;

  car.vx = newForward * nfx + newSideX;
  car.vy = newForward * nfy + newSideY;
  car.x += car.vx * STEP;
  car.y += car.vy * STEP;

  // Keep the car inside the world; the world's rim is a soft scrape, not a wall bounce.
  const margin = 24;
  car.scrape = 0;
  if (car.x < margin) { car.x = margin; car.vx = Math.max(0, car.vx); car.scrape = 1; }
  if (car.y < margin) { car.y = margin; car.vy = Math.max(0, car.vy); car.scrape = 1; }
  if (car.x > 1280 - margin) { car.x = 1280 - margin; car.vx = Math.min(0, car.vx); car.scrape = 1; }
  if (car.y > 720 - margin) { car.y = 720 - margin; car.vy = Math.min(0, car.vy); car.scrape = 1; }

  const found = locate(car.x, car.y, car.trackIndex < 0 ? undefined : car.trackIndex);
  car.trackIndex = found.index;
  car.s = found.s;
  car.lateral = found.lateral;
  car.onRoad = found.onRoad;
  return car;
}

/** Simple circle collision between two cars: they push apart and trade a little speed. */
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const min = 30;
  if (dist === 0 || dist >= min) return false;
  const nx = dx / dist;
  const ny = dy / dist;
  const push = (min - dist) / 2;
  a.x -= nx * push; a.y -= ny * push;
  b.x += nx * push; b.y += ny * push;
  const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (rel < 0) {
    const impulse = -rel * 0.42;
    a.vx -= impulse * nx; a.vy -= impulse * ny;
    b.vx += impulse * nx; b.vy += impulse * ny;
    a.scrape = 1; b.scrape = 1;
  }
  return true;
}
