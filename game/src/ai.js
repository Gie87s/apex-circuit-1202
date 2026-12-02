// AI logic for computer-driven cars.
// They follow the racing line, reduce speed at turns, and use rubber-banding mechanics to stay competitive.

import { AI_LEVELS, RUBBER_BAND, RUBBER_BAND_MAX, CAR } from './config.js';
import { cornerSpeed } from './track.js';

/**
 * Calculates steering, throttle, and braking inputs for AI-operated cars.
 * `distFromPlayer` is the signed distance to the human player along the track
 * center (a negative result means the AI is in front).
 */
export function driveAI(vehicle, circuit, skillIdx, distFromPlayer, time) {
  const points = circuit.points;
  const numPoints = points.length;
  const skill = AI_LEVELS[skillIdx % AI_LEVELS.length];

  // Adjust speed relative to player proximity to maintain competitive tension.
  const scaledDist = distFromPlayer / 1000;
  let rubberBandModifier = 0;

  if (distFromPlayer > 0) {
    rubberBandModifier = Math.min(RUBBER_BAND_MAX, scaledDist * RUBBER_BAND);
  } else {
    rubberBandModifier = Math.max(-RUBBER_BAND_MAX, scaledDist * RUBBER_BAND);
  }

  // Determine ideal velocity based on corners, skill level, and rubber-banding.
  const vel = Math.hypot(vehicle.vx, vehicle.vy);
  const targetVel = cornerSpeed(circuit, vehicle.trackIdx) * skill * (1 + rubberBandModifier);

  // Determine steering: look ahead to aim for the inner apex of turns.
  const lookAheadWindow = Math.max(2, Math.round(4 + vel * 0.015));
  const lookAheadIdx = (vehicle.trackIdx + lookAheadWindow) % numPoints;
  const nextPoint = points[lookAheadIdx];

  const sign = Math.sign(nextPoint.turn || 0);
  const offsetApex = -sign * circuit.width * 0.32;
  const aimX = nextPoint.x + (-nextPoint.diry) * offsetApex;
  const aimY = nextPoint.y + (nextPoint.dirx) * offsetApex;

  const targetAngle = Math.atan2(aimY - vehicle.y, aimX - vehicle.x);
  let angleDiff = targetAngle - vehicle.heading;

  // Normalize angle within [-PI, PI].
  while (angleDiff > Math.PI) angleDiff -= 2 * Math.PI;
  while (angleDiff < -Math.PI) angleDiff += 2 * Math.PI;

  // Steering based on angle error and lateral positioning error.
  const closestIdx = findNearestPoint(circuit, vehicle.x, vehicle.y, vehicle.trackIdx);
  const nearest = points[closestIdx];
  const sideDev = (vehicle.x - nearest.x) * (-nearest.diry) + (vehicle.y - nearest.y) * (nearest.dirx);

  const steerCmd = clamp(angleDiff * 4.5 - sideDev / 100, -1, 1);

  // Basic throttle/brake logic.
  const throttle = vel < targetVel ? 1 : 0;
  const brake = vel > targetVel * 1.04 ? 0.85 : 0;

  return { throttle, brake, steer: steerCmd, drift: false };
}

function findNearestPoint(circuit, x, y, startIdx) {
  const points = circuit.points;
  const numPoints = points.length;
  let bestIdx = startIdx;
  let minSqDist = Infinity;

  // Search vicinity of the suggested index.
  for (let i = -25; i <= 25; i++) {
    const idx = (startIdx + i + numPoints) % numPoints;
    const pt = points[idx];
    const sqDist = (pt.x - x) ** 2 + (pt.y - y) ** 2;

    if (sqDist < minSqDist) {
      minSqDist = sqDist;
      bestIdx = idx;
    }
  }

  return bestIdx;
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}
