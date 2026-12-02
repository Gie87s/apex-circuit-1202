// Game configuration parameters for the race.
// Units: pixels for distance, seconds for time, radians for rotation.

export const VIEW_W = 1366;
export const VIEW_H = 900;

// Vehicle handling and performance constants.
export const CAR = {
  enginePower: 340,      // Acceleration force forward
  brakePower: 520,       // Braking force
  reversePower: 120,     // Acceleration force backward
  topSpeed: 640,         // Maximum speed limit
  lateralGrip: 10,       // Side friction (cornering)
  driftGrip: 2.6,        // Friction when sliding
  steerRate: 3.1,        // Turning speed in radians per update
  drag: 0.55,            // Air resistance
  offTrackDrag: 1.4,     // Speed penalty for leaving the road
  radius: 12,            // Collision radius
};

// Race rules and field settings.
export const LAPS = 3;
export const FIELD_SIZE = 4;   // Number of racers on track

// Artificial Intelligence behaviors.
// Scaling factors for AI speed.
export const AI_LEVELS = [0.965, 0.935, 0.905];
export const RUBBER_BAND = 0.045;   // Dynamic speed adjustment based on distance
export const RUBBER_BAND_MAX = 0.10; // Maximum limit for dynamic adjustment

// Camera and display rendering setup.
export const ZOOM = 1.0;
export const CAM_LEAD = 0.55;       // Camera ahead offset based on speed
export const TYRE_MARK_MAX = 500;   // Limit for skid marks displayed

// Theme and color settings for the interface.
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
