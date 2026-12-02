// Screenshot scenes behind ?shot=grid|race|battle|finish.
//
// Each scene parks the field at hand-picked distances along the
// centreline, sets speeds and lap counters to match its story, aims
// the camera, draws one frame and flags window.__shotReady so the
// capture script knows the render is final.

import { pointAtDistance, TRACK_LENGTH } from './track.js';
import { drawScene, drawResults, makeCamera } from './render.js';

function place(car, dist, lateral, speed) {
  const pose = pointAtDistance(dist, lateral);
  car.x = pose.x;
  car.y = pose.y;
  car.angle = pose.heading;
  car.vx = Math.cos(pose.heading) * speed;
  car.vy = Math.sin(pose.heading) * speed;
  car.speed = speed;
  car.hint = pose.index;
  car.lastDist = pose.dist ?? 0;
}

export function isShotMode() {
  return new URLSearchParams(location.search).has('shot');
}

export function runShot(ctx, race) {
  const kind = new URLSearchParams(location.search).get('shot') || 'grid';
  const cam = makeCamera();
  const [you, maia, reo, sol] = race.cars;
  race.phase = 'racing';

  if (kind === 'grid') {
    race.elapsedMs = 0;
    for (const car of race.cars) { car.lap = 1; car.place = 0; }
    you.place = 3;
    const behind = pointAtDistance(TRACK_LENGTH - 150, 0);
    cam.frame(behind.x, behind.y);
    drawScene(ctx, race, cam, { banner: 'RACE DAY · PALM COAST' });
  } else if (kind === 'race') {
    const base = TRACK_LENGTH * 0.34;
    place(you, base, -18, 330);
    place(maia, base - 150, 30, 318);
    place(reo, base - 330, -8, 305);
    place(sol, base + 210, 22, 296);
    you.lap = 2; maia.lap = 2; reo.lap = 2; sol.lap = 2;
    you.place = 2; maia.place = 3; reo.place = 4; sol.place = 1;
    you.bestLapMs = 21380;
    race.elapsedMs = 26140;
    cam.frame(you.x + 60, you.y + 30);
    drawScene(ctx, race, cam);
  } else if (kind === 'battle') {
    const base = TRACK_LENGTH * 0.62;
    place(you, base, -30, 388);
    place(reo, base + 26, 26, 381);
    place(maia, base - 240, 0, 342);
    place(sol, base - 520, -14, 330);
    you.lap = 3; reo.lap = 3; maia.lap = 3; sol.lap = 3;
    you.place = 1; reo.place = 2; maia.place = 3; sol.place = 4;
    you.bestLapMs = 20744;
    race.elapsedMs = 47205;
    cam.frame((you.x + reo.x) / 2, (you.y + reo.y) / 2);
    drawScene(ctx, race, cam, { banner: 'FINAL LAP' });
  } else {
    const base = TRACK_LENGTH - 26;
    place(you, base, -10, 352);
    place(reo, base - 190, 24, 338);
    place(maia, base - 430, -20, 320);
    place(sol, base - 700, 8, 305);
    for (const car of race.cars) {
      car.lap = 3;
      car.finished = true;
    }
    you.finishMs = 63431; reo.finishMs = 64908; maia.finishMs = 66364; sol.finishMs = 68019;
    you.bestLapMs = 20412; reo.bestLapMs = 20831; maia.bestLapMs = 21240; sol.bestLapMs = 21955;
    you.place = 1; reo.place = 2; maia.place = 3; sol.place = 4;
    race.elapsedMs = you.finishMs;
    race.finalOrder = [you, reo, maia, sol];
    race.phase = 'done';
    cam.frame(you.x, you.y);
    drawResults(ctx, race, cam);
  }
  window.__shotReady = kind;
}
