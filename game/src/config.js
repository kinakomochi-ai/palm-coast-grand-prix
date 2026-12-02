// Every tuning number and colour for Palm Coast Grand Prix in one place.
// The world is a fixed 1280x720 circuit seen from above; the renderer scales
// it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 120 updates a second at any refresh rate. */
export const STEP = 1 / 120;

export const TRACK = {
  name: 'Palm Coast Circuit',
  /** Half the road's width, in world pixels: the asphalt runs this far either side of the centreline. */
  halfWidth: 47,
  /** How many samples the centreline spline is baked into. */
  samples: 720,
  /** Sectors a car must cross in order for a lap to count (the anti-shortcut rule). */
  sectors: 4,
};

export const CAR = {
  length: 36,
  width: 19,
  accel: 300,
  brake: 460,
  reverseMax: 95,
  maxSpeed: 335,
  drag: 0.55,
  rollingDrag: 26,
  grip: 9.5,
  driftGrip: 2.4,
  turnRate: 3.15,
  driftTurnRate: 4.4,
  /** Past the road's edge the sand caps speed and eats grip. */
  offroadMaxSpeed: 128,
  offroadGrip: 4.2,
  /** Display only: world px/s to the km/h the speed readout shows. */
  kmhPerPixel: 0.62,
};

export const RACE = {
  laps: 3,
  racers: 4,
  countdownSeconds: 3.2,
};

export const PALETTE = {
  grass: '#3f7d3a',
  grassDark: '#356b31',
  sand: '#d9bd7f',
  water: '#2e7f9e',
  asphalt: '#3b4048',
  asphaltEdge: '#2c3037',
  kerbRed: '#d8453a',
  kerbWhite: '#f2efe6',
  lineWhite: '#e8e6da',
  panel: 'rgba(16,20,26,0.78)',
  panelEdge: 'rgba(255,255,255,0.16)',
  text: '#f4f1e6',
  muted: '#b9c0ae',
  accent: '#ffb340',
  player: '#e8442e',
  rivals: ['#2e7fd9', '#f2b21b', '#8b4fd8'],
  rivalNames: ['AZURE', 'SOLAR', 'VIOLET'],
};

export const FONT = '"Avenir Next", "Segoe UI", system-ui, sans-serif';

/** Where the best lap is kept between visits (this browser only). */
export const BEST_KEY = 'palm-coast-gp.best-lap';
