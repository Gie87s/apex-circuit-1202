// Opponent drivers: follow the racing line, brake for corners, rubber-band to the player.

import { AI_LEVELS, RUBBER_BAND, RUBBER_BAND_MAX, CAR } from './config.js';
import { cornerSpeed } from './track.js';

/**
 * Calculates the steering, throttle, and braking inputs for an AI-controlled vehicle.
 * `gapToPlayer` is the signed distance between the AI car and the player,
 * measured along the track centerline (a negative value implies the AI is ahead).
 */
export function driveAI(car, track, level, gapToPlayer, raceTime) {
  const trackPoints = track.points;
  const pointCount = trackPoints.length;
  const driverSkill = AI_LEVELS[level % AI_LEVELS.length];

  // Implement rubber-banding: adjust speed based on proximity to the human player.
  const normalizedGap = gapToPlayer / 1000;
  let rubberBandFactor = 0;

  if (gapToPlayer > 0) {
    rubberBandFactor = Math.min(RUBBER_BAND_MAX, normalizedGap * RUBBER_BAND);
  } else {
    rubberBandFactor = Math.max(-RUBBER_BAND_MAX, normalizedGap * RUBBER_BAND);
  }

  // Determine the target speed based on upcoming track corners, skill, and rubber-banding.
  const currentVelocity = Math.hypot(car.vx, car.vy);
  const targetVelocity = cornerSpeed(track, car.trackIdx) * driverSkill * (1 + rubberBandFactor);

  // Determine the steering target: look ahead and aim for an apex on the inside of the turn.
  const lookAheadDistance = Math.max(2, Math.round(4 + currentVelocity * 0.015));
  const lookAheadPointIndex = (car.trackIdx + lookAheadDistance) % pointCount;
  const lookAheadPoint = trackPoints[lookAheadPointIndex];

  const turnDirection = Math.sign(lookAheadPoint.turn || 0);
  const apexOffset = -turnDirection * track.width * 0.32;
  const targetX = lookAheadPoint.x + (-lookAheadPoint.diry) * apexOffset;
  const targetY = lookAheadPoint.y + (lookAheadPoint.dirx) * apexOffset;

  const targetHeading = Math.atan2(targetY - car.y, targetX - car.x);
  let headingDifference = targetHeading - car.heading;

  // Normalize the heading difference to the [-PI, PI] range.
  while (headingDifference > Math.PI) headingDifference -= 2 * Math.PI;
  while (headingDifference < -Math.PI) headingDifference += 2 * Math.PI;

  // Calculate steering based on heading error and lateral position deviation.
  const closestPointIndex = findClosestTrackPointIndex(track, car.x, car.y, car.trackIdx);
  const closestPoint = trackPoints[closestPointIndex];
  const lateralDeviation = (car.x - closestPoint.x) * (-closestPoint.diry) + (car.y - closestPoint.y) * (closestPoint.dirx);

  const steeringInput = constrain(headingDifference * 4.5 - lateralDeviation / 100, -1, 1);

  // Simple throttle and brake control logic based on the target velocity.
  const throttle = currentVelocity < targetVelocity ? 1 : 0;
  const brake = currentVelocity > targetVelocity * 1.04 ? 0.85 : 0;

  return { throttle, brake, steer: steeringInput, drift: false };
}

function findClosestTrackPointIndex(track, x, y, hintIndex) {
  const trackPoints = track.points;
  const pointCount = trackPoints.length;
  let closestIndex = hintIndex;
  let minDistanceSquared = Infinity;

  // Search a local window around the hint point for efficiency.
  for (let offset = -25; offset <= 25; offset++) {
    const index = (hintIndex + offset + pointCount) % pointCount;
    const point = trackPoints[index];
    const distanceSquared = (point.x - x) ** 2 + (point.y - y) ** 2;

    if (distanceSquared < minDistanceSquared) {
      minDistanceSquared = distanceSquared;
      closestIndex = index;
    }
  }

  return closestIndex;
}

function constrain(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
