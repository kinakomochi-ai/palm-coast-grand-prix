// The Palm Coast Circuit: a closed centreline drawn through hand-placed
// control points with a Catmull-Rom spline, baked once into evenly spaced
// samples. Everything that needs the track's shape (physics, AI, lap
// counting, the minimap) reads it from here.
//
// The lap runs clockwise: a long bottom straight past the grandstand, a
// fast climb up the right side, a dipping chicane at the top, a tight
// hairpin on the left, then back down to the start line.

import { TRACK } from './config.js';

/** Control points of the centreline, in lap order. The start/finish line sits on the first segment. */
const CONTROL_POINTS = [
  [330, 578], [620, 602], [948, 580], [1118, 472],
  [1078, 302], [884, 208], [764, 330], [606, 192],
  [388, 152], [196, 258], [206, 428], [238, 540],
];

/** One point on the closed Catmull-Rom spline through the control points, t in [0, 1). */
function splinePoint(t) {
  const n = CONTROL_POINTS.length;
  const scaled = ((t % 1) + 1) % 1 * n;
  const i = Math.floor(scaled);
  const f = scaled - i;
  const p0 = CONTROL_POINTS[(i - 1 + n) % n];
  const p1 = CONTROL_POINTS[i];
  const p2 = CONTROL_POINTS[(i + 1) % n];
  const p3 = CONTROL_POINTS[(i + 2) % n];
  const out = [0, 0];
  for (let axis = 0; axis < 2; axis += 1) {
    const a = p0[axis]; const b = p1[axis]; const c = p2[axis]; const d = p3[axis];
    out[axis] = 0.5 * (2 * b + (-a + c) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (-a + 3 * b - 3 * c + d) * f * f * f);
  }
  return out;
}

/** Bake the spline into samples with cumulative arc length, tangents and edge points. */
function bakeSamples() {
  const raw = [];
  for (let i = 0; i < TRACK.samples; i += 1) raw.push(splinePoint(i / TRACK.samples));
  const samples = [];
  let length = 0;
  for (let i = 0; i < raw.length; i += 1) {
    const prev = raw[(i - 1 + raw.length) % raw.length];
    const next = raw[(i + 1) % raw.length];
    if (i > 0) length += Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]);
    const tx = next[0] - prev[0];
    const ty = next[1] - prev[1];
    const tl = Math.hypot(tx, ty) || 1;
    const tangent = { x: tx / tl, y: ty / tl };
    samples.push({
      x: raw[i][0],
      y: raw[i][1],
      s: length,
      tangent,
      normal: { x: -tangent.y, y: tangent.x },
    });
  }
  const total = length + Math.hypot(raw[0][0] - raw[raw.length - 1][0], raw[0][1] - raw[raw.length - 1][1]);
  return { samples, total };
}

const BAKED = bakeSamples();

export const trackSamples = BAKED.samples;
export const trackLength = BAKED.total;

/** The sample nearest to arc length s (s wraps around the lap). */
export function sampleAt(s) {
  const wrapped = ((s % trackLength) + trackLength) % trackLength;
  let lo = 0;
  let hi = trackSamples.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (trackSamples[mid].s < wrapped) lo = mid + 1; else hi = mid;
  }
  return trackSamples[lo % trackSamples.length];
}

/** A point offset sideways from the centreline at arc length s (offset > 0 is the left edge side). */
export function pointAt(s, offset) {
  const sample = sampleAt(s);
  return { x: sample.x + sample.normal.x * offset, y: sample.y + sample.normal.y * offset, angle: Math.atan2(sample.tangent.y, sample.tangent.x) };
}

/**
 * Where a world point sits relative to the track: the nearest sample's arc
 * length, the signed sideways distance from the centreline (positive to the
 * left of the lap direction) and the straight-line distance to it.
 * Searches a window around `hint` (a sample index) when one is given, which
 * keeps per-step queries cheap and stops a car being matched to a parallel
 * part of the circuit.
 */
export function locate(x, y, hint) {
  const count = trackSamples.length;
  let best = -1;
  let bestDist2 = Infinity;
  const scan = (index) => {
    const sample = trackSamples[index];
    const dx = x - sample.x;
    const dy = y - sample.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestDist2) { bestDist2 = d2; best = index; }
  };
  if (hint === undefined || hint < 0) {
    for (let i = 0; i < count; i += 4) scan(i);
    for (let i = best - 4; i <= best + 4; i += 1) scan(((i % count) + count) % count);
  } else {
    for (let i = hint - 26; i <= hint + 26; i += 1) scan(((i % count) + count) % count);
  }
  const sample = trackSamples[best];
  const relX = x - sample.x;
  const relY = y - sample.y;
  return {
    index: best,
    s: sample.s,
    lateral: relX * sample.normal.x + relY * sample.normal.y,
    distance: Math.sqrt(bestDist2),
    onRoad: Math.abs(relX * sample.normal.x + relY * sample.normal.y) <= TRACK.halfWidth,
  };
}

/** Which of the lap's sectors arc length s falls in (0-based). */
export function sectorAt(s) {
  const wrapped = ((s % trackLength) + trackLength) % trackLength;
  return Math.min(TRACK.sectors - 1, Math.floor(wrapped / trackLength * TRACK.sectors));
}

/** How sharply the centreline turns ahead: the tangent angle change over the next `ahead` pixels. */
export function curvatureAhead(s, ahead) {
  const a = sampleAt(s).tangent;
  const b = sampleAt(s + ahead).tangent;
  const cross = a.x * b.y - a.y * b.x;
  const dot = a.x * b.x + a.y * b.y;
  return Math.atan2(cross, dot);
}
