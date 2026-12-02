// Represents a racing vehicle, managing state and arcade-style physics.
// The car utilizes slip angle dynamics for handling: the velocity vector lags
// behind the heading based on steering input, which is then corrected by grip.
// High steering input at speed induces slip, creating a drifting mechanic.

import { CAR } from './config.js';
import { onTrack, nearestIndex } from './track.js';

/** Instantiates a new vehicle. slotIndex 0 represents the pole position. */
export function makeCar(slotIndex, track, isPlayer, color, name) {
  const nodes = track.points;
  const numNodes = nodes.length;
  
  // Determine starting position on the grid.
  const row = Math.floor(slotIndex / 2);
  const column = slotIndex % 2 === 0 ? -1 : 1;
  const initialOffset = 46 + row * 62;
  const startNodeIdx = (numNodes - Math.round(initialOffset / 14)) % numNodes;
  
  const startingNode = nodes[startNodeIdx];
  const lateralShift = column * 24;
  
  return {
    x: startingNode.x + (-startingNode.diry) * lateralShift,
    y: startingNode.y + (startingNode.dirx) * lateralShift,
    heading: Math.atan2(startingNode.diry, startingNode.dirx),
    vx: 0, 
    vy: 0,
    slip: 0,
    throttle: 0, 
    brake: 0,
    drifting: false,
    trackIdx: startNodeIdx,
    lap: 0,
    progress: startNodeIdx,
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
 * Updates the vehicle state over a time step (dt).
 * `controls` = {throttle 0..1, brake 0..1, steer -1..1, drift bool}.
 * Returns a skid mark object {x, y, a} during heavy sliding, else null.
 */
export function stepCar(car, track, controls, dt, time) {
  const gasInput = clamp(controls.throttle, 0, 1);
  const stopInput = clamp(controls.brake, 0, 1);
  const steeringInput = clamp(controls.steer, -1, 1);
  
  car.offTrack = !onTrack(track, car.x, car.y, car.trackIdx);

  // Determine current velocity along the car's heading.
  let velocityMag = car.vx * Math.cos(car.heading) + car.vy * Math.sin(car.heading);
  if (Math.abs(velocityMag) < 1) {
    velocityMag = Math.hypot(car.vx, car.vy) * Math.sign(velocityMag || 1);
  }
  
  // Apply physics forces.
  const powerScale = CAR.enginePower * (car.offTrack ? 0.8 : 1);
  const resistanceScale = CAR.drag + (car.offTrack ? CAR.offTrackDrag : 0);
  
  velocityMag += gasInput * powerScale * dt;
  velocityMag -= stopInput * CAR.brakePower * dt * (velocityMag > 0 ? 1 : 0.15);
  velocityMag -= velocityMag * resistanceScale * dt;
  
  // Speed enforcement.
  const maxSpeed = CAR.topSpeed * (car.offTrack ? 0.45 : 1);
  if (velocityMag > maxSpeed) {
    velocityMag += (maxSpeed - velocityMag) * Math.min(1, 4 * dt);
  }
  if (velocityMag < -CAR.reversePower) {
    velocityMag = -CAR.reversePower;
  }
  if (!gasInput && !stopInput && Math.abs(velocityMag) < 4) {
    velocityMag = 0;
  }

  // Manage steering rotation.
  const speedScaling = Math.min(1, Math.abs(velocityMag) / 200);
  const turnRotation = steeringInput * CAR.steerRate * (0.3 + 0.7 * speedScaling) * dt * (velocityMag >= 0 ? 1 : -1);
  car.heading += turnRotation;

  // Slip angle physics.
  car.drifting = controls.drift && Math.abs(velocityMag) > 170;
  const gripFactor = car.drifting ? CAR.driftGrip : CAR.lateralGrip;
  
  car.slip += turnRotation * Math.min(1, Math.abs(velocityMag) / 300) * 0.3;
  car.slip -= car.slip * (1 - Math.exp(-gripFactor * dt));
  car.slip = clamp(car.slip, -0.55, 0.55);

  // Update position based on heading and slip.
  const movementAngle = car.heading + car.slip + (velocityMag < 0 ? Math.PI : 0);
  car.vx = Math.cos(movementAngle) * Math.abs(velocityMag);
  car.vy = Math.sin(movementAngle) * Math.abs(velocityMag);
  
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Update race progress trackers.
  const lastIdx = car.trackIdx;
  car.trackIdx = nearestIndex(track, car.x, car.y, car.trackIdx);
  car.progress = updateTrackProgress(lastIdx, car.trackIdx, car.progress, track.points.length);

  // Generate skid marks under high-load cornering.
  return (Math.abs(car.slip) > 0.22 && Math.abs(velocityMag) > 150)
    ? { x: car.x, y: car.y, a: car.heading }
    : null;
}

/** Increments track progress, accounting for lap completion. */
function updateTrackProgress(previousIdx, currentIdx, currentTotal, nodeCount) {
  let delta = currentIdx - previousIdx;
  if (delta < -nodeCount / 2) delta += nodeCount;
  if (delta > nodeCount / 2) delta -= nodeCount;
  return currentTotal + delta;
}

// Clamps value between [min, max].
function clamp(val, min, max) { 
  return val < min ? min : val > max ? max : val; 
}
