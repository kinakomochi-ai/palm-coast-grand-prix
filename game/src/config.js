// Palm Coast Grand Prix - tuning constants for the whole game.
// Everything the other modules need to agree on lives here so the
// handling, the AI and the HUD all read the same numbers.

export const VIEW_W = 960;
export const VIEW_H = 720;

export const RACE_LAPS = 3;
export const FIELD_SIZE = 4;

export const TRACK_WIDTH = 156;
export const CAR_LENGTH = 44;
export const CAR_WIDTH = 22;

export const ENGINE = {
  accel: 300,          // px per second^2 under full throttle
  brake: 430,          // px per second^2 on the brake pedal
  reverseTop: 130,     // px per second backwards
  topSpeed: 455,       // px per second on tarmac
  offroadTop: 165,     // px per second on grass or sand
  drag: 0.55,          // proportional drag coefficient
  rollDrag: 26,        // constant rolling resistance px per second^2
  steerRate: 2.65,     // radians per second at parking speed
  steerFade: 0.0042,   // how much steering fades per px/s of speed
  grip: 9.5,           // lateral velocity killed per second
  offroadDrag: 1.9,    // extra drag multiplier away from the tarmac
};

export const COUNTDOWN_STEPS = ['3', '2', '1', 'GO'];
export const COUNTDOWN_MS = 780;

export const DRIVERS = [
  { name: 'YOU',  color: '#ffb703', trim: '#9d0208', skill: 1.0,  offset: 0 },
  { name: 'MAIA', color: '#06d6a0', trim: '#073b4c', skill: 0.94, offset: -26 },
  { name: 'REO',  color: '#ef476f', trim: '#5f0f40', skill: 0.97, offset: 24 },
  { name: 'SOL',  color: '#f8f9fa', trim: '#118ab2', skill: 0.91, offset: -6 },
];

// Speedometer conversion: pixels per second to the km/h the HUD shows.
export const kmh = (pxPerSec) => Math.round(Math.abs(pxPerSec) * 0.31);
