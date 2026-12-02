// Vehicle mechanics: handles motion physics, tire grip, and race progress monitoring.
// Operates on a slip-based handling model where the movement vector 
// can diverge from the car's orientation due to momentum and steering.

import { CAR } from './config.js';
import { onTrack, nearestIndex } from './track.js';

/** Instantiates a race car. slotIndex 0 represents pole position. */
export function makeCar(slotIndex, track, isPlayer, color, name) {
  const trackNodes = track.points;
  const numNodes = trackNodes.length;
  
  // Grid placement math.
  const row = Math.floor(slotIndex / 2);
  const side = slotIndex % 2 === 0 ? -1 : 1;
  const offsetDistance = 46 + row * 62;
  const initialIndex = (numNodes - Math.round(offsetDistance / 14)) % numNodes;
  
  const node = trackNodes[initialIndex];
  const sideOffset = side * 24;
  
  return {
    x: node.x + (-node.diry) * sideOffset,
    y: node.y + (node.dirx) * sideOffset,
    heading: Math.atan2(node.diry, node.dirx),
    vx: 0, 
    vy: 0,
    slip: 0,
    throttle: 0, 
    brake: 0,
    drifting: false,
    trackIdx: initialIndex,
    lap: 0,
    progress: initialIndex,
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
  const throttleInput = clamp(controls.throttle, 0, 1);
  const brakeInput = clamp(controls.brake, 0, 1);
  const steerInput = clamp(controls.steer, -1, 1);
  
  car.offTrack = !onTrack(track, car.x, car.y, car.trackIdx);

  // Derive forward speed from velocity vector.
  let speed = car.vx * Math.cos(car.heading) + car.vy * Math.sin(car.heading);
  if (Math.abs(speed) < 1) {
    speed = Math.hypot(car.vx, car.vy) * Math.sign(speed || 1);
  }
  
  // Calculate engine propulsion and drag.
  const engineMagnitude = CAR.enginePower * (car.offTrack ? 0.8 : 1);
  const resistance = CAR.drag + (car.offTrack ? CAR.offTrackDrag : 0);
  
  speed += throttleInput * engineMagnitude * dt;
  speed -= brakeInput * CAR.brakePower * dt * (speed > 0 ? 1 : 0.15);
  speed -= speed * resistance * dt;
  
  // Impose top speed caps.
  const limit = CAR.topSpeed * (car.offTrack ? 0.45 : 1);
  if (speed > limit) {
    speed += (limit - speed) * Math.min(1, 4 * dt);
  }
  if (speed < -CAR.reversePower) {
    speed = -CAR.reversePower;
  }
  // Neutral gear simulation when stationary.
  if (!throttleInput && !brakeInput && Math.abs(speed) < 4) {
    speed = 0;
  }

  // Calculate steering rotation.
  const speedRatio = Math.min(1, Math.abs(speed) / 200);
  const steerRotation = steerInput * CAR.steerRate * (0.3 + 0.7 * speedRatio) * dt * (speed >= 0 ? 1 : -1);
  car.heading += steerRotation;

  // Simulate lateral tire slip.
  car.drifting = controls.drift && Math.abs(speed) > 170;
  const grip = car.drifting ? CAR.driftGrip : CAR.lateralGrip;
  
  car.slip += steerRotation * Math.min(1, Math.abs(speed) / 300) * 0.3;
  car.slip -= car.slip * (1 - Math.exp(-grip * dt));
  car.slip = clamp(car.slip, -0.55, 0.55);

  // Apply final velocity to position.
  const effectiveDirection = car.heading + car.slip + (speed < 0 ? Math.PI : 0);
  car.vx = Math.cos(effectiveDirection) * Math.abs(speed);
  car.vy = Math.sin(effectiveDirection) * Math.abs(speed);
  
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Track progress and lap counting.
  const lastNodeIdx = car.trackIdx;
  car.trackIdx = nearestIndex(track, car.x, car.y, car.trackIdx);
  car.progress = updateRaceProgress(lastNodeIdx, car.trackIdx, car.progress, track.points.length);

  // Generate visual skid mark if car exceeds slip and speed thresholds for drifting.
  return (Math.abs(car.slip) > 0.22 && Math.abs(speed) > 150)
    ? { x: car.x, y: car.y, a: car.heading }
    : null;
}

/** Updates cumulative track distance, handling lap wraps. */
function updateRaceProgress(prev, current, total, totalNodes) {
  let delta = current - prev;
  if (delta < -totalNodes / 2) delta += totalNodes;
  if (delta > totalNodes / 2) delta -= totalNodes;
  return total + delta;
}

/** Clamps a value within specified bounds. */
function clamp(value, low, high) { 
  return value < low ? low : value > high ? high : value; 
}
