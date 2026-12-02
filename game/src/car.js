// Physics engine for vehicle movement, traction, and race progress.
// Implements a slip-based handling model where vehicle trajectory
// may differ from orientation based on momentum and steering input.

import { CAR } from './config.js';
import { onTrack, nearestIndex } from './track.js';

/** Instantiates a race car. slotIndex 0 represents pole position. */
export function makeCar(slotIndex, track, isPlayer, color, name) {
  const circuitPoints = track.points;
  const circuitNodeCount = circuitPoints.length;
  
  // Calculate starting grid position
  const gridRow = Math.floor(slotIndex / 2);
  const gridSide = (slotIndex % 2 === 0) ? -1 : 1;
  const startDistance = 46 + (gridRow * 62);
  const startIdx = (circuitNodeCount - Math.round(startDistance / 14)) % circuitNodeCount;
  
  const startNode = circuitPoints[startIdx];
  const lateralAdjustment = gridSide * 24;
  
  return {
    x: startNode.x + (-startNode.diry) * lateralAdjustment,
    y: startNode.y + (startNode.dirx) * lateralAdjustment,
    heading: Math.atan2(startNode.diry, startNode.dirx),
    vx: 0, 
    vy: 0,
    slip: 0,
    throttle: 0, 
    brake: 0,
    drifting: false,
    trackIdx: startIdx,
    lap: 0,
    progress: startIdx,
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
 * Updates vehicle dynamics based on driver input and environment.
 * `controls` = {throttle 0..1, brake 0..1, steer -1..1, drift bool}.
 * Returns a skid mark {x, y, a} or null if no marks generated.
 */
export function stepCar(car, track, controls, dt, time) {
  const throttleCmd = constrainValue(controls.throttle, 0, 1);
  const brakeCmd = constrainValue(controls.brake, 0, 1);
  const steerCmd = constrainValue(controls.steer, -1, 1);
  
  car.offTrack = !onTrack(track, car.x, car.y, car.trackIdx);

  // Derive velocity components
  let currentSpeed = car.vx * Math.cos(car.heading) + car.vy * Math.sin(car.heading);
  if (Math.abs(currentSpeed) < 1) {
    currentSpeed = Math.hypot(car.vx, car.vy) * Math.sign(currentSpeed || 1);
  }
  
  // Apply forces
  const propulsionFactor = CAR.enginePower * (car.offTrack ? 0.8 : 1);
  const resistanceFactor = CAR.drag + (car.offTrack ? CAR.offTrackDrag : 0);
  
  currentSpeed += throttleCmd * propulsionFactor * dt;
  currentSpeed -= brakeCmd * CAR.brakePower * dt * (currentSpeed > 0 ? 1 : 0.15);
  currentSpeed -= currentSpeed * resistanceFactor * dt;
  
  // Velocity constraints
  const speedLimit = CAR.topSpeed * (car.offTrack ? 0.45 : 1);
  if (currentSpeed > speedLimit) {
    currentSpeed += (speedLimit - currentSpeed) * Math.min(1, 4 * dt);
  }
  if (currentSpeed < -CAR.reversePower) {
    currentSpeed = -CAR.reversePower;
  }
  
  // Stationary neutral state
  if (!throttleCmd && !brakeCmd && Math.abs(currentSpeed) < 4) {
    currentSpeed = 0;
  }

  // Handle steering
  const speedNormalized = Math.min(1, Math.abs(currentSpeed) / 200);
  const steerAmount = steerCmd * CAR.steerRate * (0.3 + 0.7 * speedNormalized) * dt * (currentSpeed >= 0 ? 1 : -1);
  car.heading += steerAmount;

  // Slip dynamics
  car.drifting = controls.drift && Math.abs(currentSpeed) > 170;
  const gripLevel = car.drifting ? CAR.driftGrip : CAR.lateralGrip;
  
  car.slip += steerAmount * Math.min(1, Math.abs(currentSpeed) / 300) * 0.3;
  car.slip -= car.slip * (1 - Math.exp(-gripLevel * dt));
  car.slip = constrainValue(car.slip, -0.55, 0.55);

  // Positional update
  const movementAngle = car.heading + car.slip + (currentSpeed < 0 ? Math.PI : 0);
  car.vx = Math.cos(movementAngle) * Math.abs(currentSpeed);
  car.vy = Math.sin(movementAngle) * Math.abs(currentSpeed);
  
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Progress monitoring
  const previousTrackIdx = car.trackIdx;
  car.trackIdx = nearestIndex(track, car.x, car.y, car.trackIdx);
  car.progress = calculateCumulativePosition(previousTrackIdx, car.trackIdx, car.progress, track.points.length);

  // Return potential drift visualization if both lateral slip and speed thresholds are exceeded
  return (Math.abs(car.slip) > 0.22 && Math.abs(currentSpeed) > 150)
    ? { x: car.x, y: car.y, a: car.heading }
    : null;
}

/** Updates total track distance traveled, accounting for lap completion. */
function calculateCumulativePosition(prev, current, total, totalNodes) {
  let delta = current - prev;
  if (delta < -totalNodes / 2) delta += totalNodes;
  if (delta > totalNodes / 2) delta -= totalNodes;
  return total + delta;
}

/** Utility for value boundary enforcement. */
function constrainValue(val, min, max) { 
  return val < min ? min : val > max ? max : val; 
}
