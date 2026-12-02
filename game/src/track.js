// The Palm Coast Circuit, built as a sampled centreline.
//
// A loop of control points is smoothed with a Catmull-Rom spline and
// baked into samples every few pixels. Each sample knows its position,
// heading, cumulative distance, curvature and the two kerb edges, which
// is everything physics, AI, lap timing and drawing need later.

import { TRACK_WIDTH } from './config.js';
import { mulberry32, randRange } from './random.js';

// Hand-placed loop: a long beach straight along the south, a climbing
// esses section, a tight harbour hairpin in the north-east and a fast
// downhill sweep back to the start. World units are pixels.
const CONTROL = [
  [420, 1420], [760, 1480], [1150, 1460], [1520, 1380],
  [1780, 1180], [1700, 920], [1880, 700], [2050, 480],
  [1900, 300], [1560, 330], [1330, 520], [1050, 470],
  [820, 300], [520, 330], [330, 560], [430, 830],
  [300, 1080], [330, 1280],
];

const SAMPLE_STEP = 7;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildSamples() {
  const raw = [];
  const n = CONTROL.length;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i + n - 1) % n];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n];
    const p3 = CONTROL[(i + 2) % n];
    for (let t = 0; t < 1; t += 0.05) raw.push(catmullRom(p0, p1, p2, p3, t));
  }
  // Resample at an even spacing so distance along the track is honest.
  const even = [];
  let carry = 0;
  for (let i = 0; i < raw.length; i++) {
    const a = raw[i];
    const b = raw[(i + 1) % raw.length];
    const segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let used = carry;
    while (used < segLen) {
      const f = segLen === 0 ? 0 : used / segLen;
      even.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
      used += SAMPLE_STEP;
    }
    carry = used - segLen;
  }
  const samples = even.map(([x, y], i) => {
    const prev = even[(i + even.length - 1) % even.length];
    const next = even[(i + 1) % even.length];
    const heading = Math.atan2(next[1] - prev[1], next[0] - prev[0]);
    return { x, y, heading, dist: i * SAMPLE_STEP, curve: 0 };
  });
  for (let i = 0; i < samples.length; i++) {
    const a = samples[(i + samples.length - 2) % samples.length].heading;
    const b = samples[(i + 2) % samples.length].heading;
    let d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    samples[i].curve = d / (4 * SAMPLE_STEP);
  }
  return samples;
}

export const SAMPLES = buildSamples();
export const TRACK_LENGTH = SAMPLES.length * SAMPLE_STEP;
export const HALF_WIDTH = TRACK_WIDTH / 2;

// The four timing sectors: crossing them in order is what makes a lap.
export const SECTORS = [0.25, 0.5, 0.75].map((f) => Math.floor(SAMPLES.length * f));

export function sampleAt(index) {
  const n = SAMPLES.length;
  return SAMPLES[((index % n) + n) % n];
}

export function pointAtDistance(dist, lateral = 0) {
  const wrapped = ((dist % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
  const idx = Math.floor(wrapped / SAMPLE_STEP);
  const s = sampleAt(idx);
  const nx = Math.cos(s.heading + Math.PI / 2);
  const ny = Math.sin(s.heading + Math.PI / 2);
  return { x: s.x + nx * lateral, y: s.y + ny * lateral, heading: s.heading, index: idx };
}

// Nearest-centreline lookup: start from a hint index and walk both ways
// until the distance stops improving, then refine against the neighbours.
export function locate(x, y, hint = 0) {
  let best = hint;
  let bestD = Infinity;
  const probe = (i) => {
    const s = sampleAt(i);
    const d = (s.x - x) ** 2 + (s.y - y) ** 2;
    if (d < bestD) { bestD = d; best = sampleAt(i) === s ? i : i; return true; }
    return false;
  };
  probe(hint);
  for (let step = 1; step < SAMPLES.length / 2; step *= 2) {
    probe(hint + step);
    probe(hint - step);
  }
  let improved = true;
  let guard = 0;
  while (improved && guard++ < 64) {
    improved = false;
    if (probe(best + 1)) improved = true;
    if (probe(best - 1)) improved = true;
  }
  const s = sampleAt(best);
  const nx = Math.cos(s.heading + Math.PI / 2);
  const ny = Math.sin(s.heading + Math.PI / 2);
  const lateral = (x - s.x) * nx + (y - s.y) * ny;
  return { index: ((best % SAMPLES.length) + SAMPLES.length) % SAMPLES.length, lateral, dist: s.dist, offTrack: Math.abs(lateral) > HALF_WIDTH };
}

export function startPose(slot) {
  // Two-by-two grid sitting just behind the finish line.
  const back = 60 + Math.floor(slot / 2) * 58;
  const side = slot % 2 === 0 ? -34 : 34;
  return pointAtDistance(TRACK_LENGTH - back, side);
}

// Trackside dressing, placed once with a fixed seed: palm clusters on
// the outside of corners, a grandstand by the start and tyre stacks.
export function buildScenery() {
  const rng = mulberry32(20261203);
  const palms = [];
  for (let i = 0; i < SAMPLES.length; i += 9) {
    if (rng() < 0.42) continue;
    const s = SAMPLES[i];
    const side = rng() < 0.5 ? -1 : 1;
    const off = HALF_WIDTH + randRange(rng, 42, 190);
    palms.push({
      x: s.x + Math.cos(s.heading + Math.PI / 2) * off * side,
      y: s.y + Math.sin(s.heading + Math.PI / 2) * off * side,
      size: randRange(rng, 13, 24),
      lean: randRange(rng, -0.3, 0.3),
    });
  }
  const start = pointAtDistance(40, -(HALF_WIDTH + 95));
  const tyres = [];
  for (const frac of [0.13, 0.38, 0.63, 0.88]) {
    const p = pointAtDistance(TRACK_LENGTH * frac, HALF_WIDTH + 16);
    tyres.push({ x: p.x, y: p.y });
    const q = pointAtDistance(TRACK_LENGTH * frac, -(HALF_WIDTH + 16));
    tyres.push({ x: q.x, y: q.y });
  }
  return { palms, tyres, grandstand: { x: start.x, y: start.y, heading: start.heading } };
}
