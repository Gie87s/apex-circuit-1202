// Main settings and environmental constants for the racing simulation.
// Spatial units are in pixels, durations in seconds, and rotations in radians.

// Race constraints
export const LAPS = 3;
export const FIELD_SIZE = 4;

// Physics properties defining vehicle behavior
export const CAR = {
  radius: 12,            // Collision boundary size
  enginePower: 340,      // Forward force
  brakePower: 520,       // Braking force
  reversePower: 120,     // Backward force
  topSpeed: 640,         // Maximum speed limit
  lateralGrip: 10,       // Standard cornering traction
  driftGrip: 2.6,        // Traction factor during drifts
  steerRate: 3.1,        // Steering response speed
  drag: 0.55,            // Air resistance
  offTrackDrag: 1.4,     // Extra drag modifier on non-road surfaces
};

// AI difficulty multipliers
// Higher index corresponds to a more challenging opponent
export const AI_LEVELS = [0.965, 0.935, 0.905];
export const RUBBER_BAND = 0.045;   // Base strength of rubber-banding
export const RUBBER_BAND_MAX = 0.10; // Maximum allowed speed adjustment

// Camera and graphics settings
export const ZOOM = 1.0;
export const CAM_LEAD = 0.55;       // Camera's forward look-ahead
export const TYRE_MARK_MAX = 500;   // Maximum count of skid mark segments

// Theme color constants
export const PALETTE = {
  bg: '#10141c',
  grass: '#18202c',
  asphalt: '#2e3642',
  edge: '#31d6ff',
  edgeInner: '#7a56ff',
  startLine: '#f4f7ff',
  carPlayer: '#ff4d5a',
  cars: ['#ffc93c', '#43e97b', '#c56bff'],
  hud: '#e8f0ff',
  accent: '#31d6ff',
};

// Screen dimensions
export const VIEW_W = 1366;
export const VIEW_H = 900;
