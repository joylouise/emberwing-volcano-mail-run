// EMBERWING: Volcano Mail Run — tuning constants and stage definitions.
// One place for every number the flight model, course builder and HUD share.

export const PLANE = {
  minSpeed: 52,        // knots; below stallSpeed the wing stops holding her up
  maxSpeed: 168,
  cruiseSpeed: 104,
  stallSpeed: 68,
  maxBank: 1,          // -1 full left .. 1 full right
  bankRate: 3.4,       // how fast the wings roll toward the stick
  bankReturn: 2.2,     // how fast she levels herself hands-off
  lateralRate: 40,     // world units per second at full bank
  maxPitch: 1,
  pitchRate: 3.0,
  climbRate: 31,       // altitude units per second at full pitch
  minAlt: 0,
  maxAlt: 132,
  maxX: 64,            // lateral corridor over the archipelago
  forwardScale: 0.55,  // knots -> course units per second
};

export const COURSE = {
  ringRadius: 16,
  nearMissBand: 10,
  ringScore: 500,
  nearMissScore: 150,
  ringFuel: 7,
  spireHalfWidth: 7.5,
  balloonRadius: 11,
  stripHalfWidth: 16,
  stripLength: 430,
  maxLandingSpeed: 118,
  fuelDrain: 0.82,     // per second at cruise
  boostDrain: 2.6,
  startFuel: 100,
  startHull: 3,
};

// Three legs of the mail run. Palette drives sky/sea/light in render.js;
// wind and ring counts drive difficulty in world.js.
export const STAGES = [
  {
    name: 'Leg 1 — Sunset Archipelago',
    short: 'SUNSET ARCHIPELAGO',
    rings: 6,
    length: 2500,
    wind: 0,
    spires: 5,
    balloons: 3,
    palette: {
      skyTop: '#2b4a8f', skyMid: '#e2703a', skyLow: '#ffc46b',
      seaTop: '#1d6f8e', seaLow: '#0b3550', sun: '#fff3c4', sunY: 0.34,
      island: '#2e7d4f', islandDark: '#1c5233', cloud: 'rgba(255,214,170,0.85)',
      fog: 'rgba(255,170,90,0.16)', night: 0,
    },
  },
  {
    name: 'Leg 2 — Ash Storm',
    short: 'ASH STORM',
    rings: 7,
    length: 2900,
    wind: 9,
    spires: 8,
    balloons: 5,
    palette: {
      skyTop: '#3a2b4d', skyMid: '#8e3b46', skyLow: '#e08a4c',
      seaTop: '#274b63', seaLow: '#101f33', sun: '#ffb37a', sunY: 0.40,
      island: '#3d6b4a', islandDark: '#24402e', cloud: 'rgba(120,90,110,0.9)',
      fog: 'rgba(90,60,80,0.30)', night: 0.35,
    },
  },
  {
    name: 'Leg 3 — Night Lanterns',
    short: 'NIGHT LANTERNS',
    rings: 8,
    length: 3300,
    wind: 5,
    spires: 9,
    balloons: 6,
    palette: {
      skyTop: '#060d2b', skyMid: '#14265c', skyLow: '#3d4a8a',
      seaTop: '#0d2c4a', seaLow: '#04101f', sun: '#f4f0d8', sunY: 0.20,
      island: '#17402e', islandDark: '#0c2719', cloud: 'rgba(70,90,150,0.55)',
      fog: 'rgba(20,30,80,0.25)', night: 1,
    },
  },
];

export const CONTROLS_LINE = '← → / A D  bank      ↑ ↓ / W S  climb · dive      SPACE  boost      P  pause      M  mute      drag to steer';
