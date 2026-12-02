// One car: an arcade bicycle-ish model. Velocity is kept in world
// space and split into forward and sideways parts each step so the
// car can drift a little, then grip pulls the sideways part away.

import { ENGINE } from './config.js';

export function makeCar(driver, pose, isPlayer) {
  return {
    name: driver.name,
    color: driver.color,
    trim: driver.trim,
    skill: driver.skill,
    isPlayer,
    x: pose.x,
    y: pose.y,
    angle: pose.heading,
    vx: 0,
    vy: 0,
    steer: 0,
    throttle: 0,
    speed: 0,          // signed forward speed, px per second
    offTrack: false,
    lap: 1,
    sector: 0,         // next timing sector expected, 0..2 then line
    progress: 0,       // unwrapped distance for position ranking
    lastDist: 0,
    lapStartedAt: 0,
    lastLapMs: null,
    bestLapMs: null,
    finished: false,
    finishMs: null,
    place: 0,
  };
}

export function forwardSpeed(car) {
  return car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle);
}

export function stepCar(car, control, dt, surface) {
  const eng = ENGINE;
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  let fwd = car.vx * fx + car.vy * fy;
  let sideX = car.vx - fx * fwd;
  let sideY = car.vy - fy * fwd;

  // Steering: less authority the faster the car already travels.
  const authority = eng.steerRate / (1 + Math.abs(fwd) * eng.steerFade);
  car.steer = control.steer;
  if (Math.abs(fwd) > 4) {
    car.angle += control.steer * authority * dt * Math.sign(fwd);
  }

  // Pedals.
  const topHere = surface.offTrack ? eng.offroadTop : eng.topSpeed;
  if (control.throttle > 0) {
    fwd += eng.accel * control.throttle * dt * (1 - Math.max(0, fwd) / (topHere * 1.12));
  }
  if (control.brake > 0) {
    if (fwd > 12) fwd -= eng.brake * control.brake * dt;
    else fwd = Math.max(-eng.reverseTop, fwd - eng.accel * 0.55 * dt);
  }

  // Resistance: quadratic-ish drag plus rolling resistance.
  const dragHere = eng.drag * (surface.offTrack ? eng.offroadDrag : 1);
  fwd -= fwd * dragHere * dt;
  if (fwd > 0) fwd = Math.max(0, fwd - eng.rollDrag * dt);
  if (fwd < 0) fwd = Math.min(0, fwd + eng.rollDrag * dt);
  if (fwd > topHere) fwd = Math.max(topHere, fwd - 260 * dt);

  // Grip eats sideways velocity; a handbrake lets it survive longer.
  const grip = surface.offTrack ? eng.grip * 0.55 : eng.grip;
  const keep = Math.max(0, 1 - grip * dt * (control.handbrake ? 0.35 : 1));
  sideX *= keep;
  sideY *= keep;

  const nfx = Math.cos(car.angle);
  const nfy = Math.sin(car.angle);
  // Rebuild velocity along the (possibly new) heading.
  const sideAlong = sideX * nfx + sideY * nfy;
  const sidePerpX = sideX - nfx * sideAlong;
  const sidePerpY = sideY - nfy * sideAlong;
  car.vx = nfx * fwd + sidePerpX;
  car.vy = nfy * fwd + sidePerpY;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = fwd;
  car.offTrack = surface.offTrack;
  car.throttle = control.throttle;
}

// Gentle separation so cars do not overlap: push pairs apart along the
// line between them and trade a little speed when they touch.
export function separateCars(cars) {
  const minDist = 30;
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 === 0 || d2 >= minDist * minDist) continue;
      const d = Math.sqrt(d2);
      const push = (minDist - d) / 2;
      const ux = dx / d;
      const uy = dy / d;
      a.x -= ux * push; a.y -= uy * push;
      b.x += ux * push; b.y += uy * push;
      const damp = 0.94;
      a.vx *= damp; a.vy *= damp;
      b.vx *= damp; b.vy *= damp;
    }
  }
}
