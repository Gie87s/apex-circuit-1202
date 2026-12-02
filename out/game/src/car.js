// Racing vehicle module, managing physics and state.
// Uses a slip-based handling model where the car's direction can diverge
// from its heading based on speed, steering, and traction.

import { CAR } from './config.js';
import { onTrack, nearestIndex } from './track.js';

/** Creates a vehicle instance. slotIndex 0 is the pole position. */
export function makeCar(slotIndex, track, isPlayer, color, name) {
  const pathNodes = track.points;
  const totalNodes = pathNodes.length;
  
  // Calculate grid starting position.
  const gridRow = Math.floor(slotIndex / 2);
  const gridColumn = slotIndex % 2 === 0 ? -1 : 1;
  const startOffset = 46 + gridRow * 62;
  const startNodeIndex = (totalNodes - Math.round(startOffset / 14)) % totalNodes;
  
  const spawnNode = pathNodes[startNodeIndex];
  const laneOffset = gridColumn * 24;
  
  return {
    x: spawnNode.x + (-spawnNode.diry) * laneOffset,
    y: spawnNode.y + (spawnNode.dirx) * laneOffset,
    heading: Math.atan2(spawnNode.diry, spawnNode.dirx),
    vx: 0, 
    vy: 0,
    slip: 0,
    throttle: 0, 
    brake: 0,
    drifting: false,
    trackIdx: startNodeIndex,
    lap: 0,
    progress: startNodeIndex,
    finished: false,
    finishTime: 0,
    lapStart: 0,
    bestLap: Infinity,
    lastLap: 0,
    color,
    isPlayer,
    name,
    offTrack: false,
  };
}

/**
 * Calculates new vehicle state based on controls and physics.
 * `controls` = {throttle 0..1, brake 0..1, steer -1..1, drift bool}.
 * Returns a skid mark {x, y, a} or null if no marks generated.
 */
export function stepCar(car, track, controls, dt, time) {
  const accelerator = constrain(controls.throttle, 0, 1);
  const braking = constrain(controls.brake, 0, 1);
  const steering = constrain(controls.steer, -1, 1);
  
  car.offTrack = !onTrack(track, car.x, car.y, car.trackIdx);

  // Velocity projection along the car's heading.
  let forwardVelocity = car.vx * Math.cos(car.heading) + car.vy * Math.sin(car.heading);
  if (Math.abs(forwardVelocity) < 1) {
    forwardVelocity = Math.hypot(car.vx, car.vy) * Math.sign(forwardVelocity || 1);
  }
  
  // Apply forces to velocity.
  const engineForce = CAR.enginePower * (car.offTrack ? 0.8 : 1);
  const frictionForce = CAR.drag + (car.offTrack ? CAR.offTrackDrag : 0);
  
  forwardVelocity += accelerator * engineForce * dt;
  forwardVelocity -= braking * CAR.brakePower * dt * (forwardVelocity > 0 ? 1 : 0.15);
  forwardVelocity -= forwardVelocity * frictionForce * dt;
  
  // Enforce speed limits.
  const velocityLimit = CAR.topSpeed * (car.offTrack ? 0.45 : 1);
  if (forwardVelocity > velocityLimit) {
    forwardVelocity += (velocityLimit - forwardVelocity) * Math.min(1, 4 * dt);
  }
  if (forwardVelocity < -CAR.reversePower) {
    forwardVelocity = -CAR.reversePower;
  }
  if (!accelerator && !braking && Math.abs(forwardVelocity) < 4) {
    forwardVelocity = 0;
  }

  // Handle steering rotation based on velocity.
  const velocityFactor = Math.min(1, Math.abs(forwardVelocity) / 200);
  const steeringAngle = steering * CAR.steerRate * (0.3 + 0.7 * velocityFactor) * dt * (forwardVelocity >= 0 ? 1 : -1);
  car.heading += steeringAngle;

  // Slip dynamics.
  car.drifting = controls.drift && Math.abs(forwardVelocity) > 170;
  const traction = car.drifting ? CAR.driftGrip : CAR.lateralGrip;
  
  car.slip += steeringAngle * Math.min(1, Math.abs(forwardVelocity) / 300) * 0.3;
  car.slip -= car.slip * (1 - Math.exp(-traction * dt));
  car.slip = constrain(car.slip, -0.55, 0.55);

  // Update position.
  const travelDirection = car.heading + car.slip + (forwardVelocity < 0 ? Math.PI : 0);
  car.vx = Math.cos(travelDirection) * Math.abs(forwardVelocity);
  car.vy = Math.sin(travelDirection) * Math.abs(forwardVelocity);
  
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Update tracking progress.
  const previousNodeIndex = car.trackIdx;
  car.trackIdx = nearestIndex(track, car.x, car.y, car.trackIdx);
  car.progress = calculateProgress(previousNodeIndex, car.trackIdx, car.progress, track.points.length);

  // Generate skid mark if sliding significantly.
  return (Math.abs(car.slip) > 0.22 && Math.abs(forwardVelocity) > 150)
    ? { x: car.x, y: car.y, a: car.heading }
    : null;
}

/** Increments total track progress, adjusting for lap completion. */
function calculateProgress(previousIdx, currentIdx, currentTotal, nodeCount) {
  let indexDifference = currentIdx - previousIdx;
  if (indexDifference < -nodeCount / 2) indexDifference += nodeCount;
  if (indexDifference > nodeCount / 2) indexDifference -= nodeCount;
  return currentTotal + indexDifference;
}

// Ensures value remains within [min, max] range.
function constrain(val, min, max) { 
  return val < min ? min : val > max ? max : val; 
}
