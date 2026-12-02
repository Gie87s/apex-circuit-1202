// The race world: cars, laps, timing, finish order, and the keyboard input state.

import { LAPS, FIELD_SIZE, PALETTE, CAR } from './config.js';
import { buildTrack } from './track.js';
import { makeCar, stepCar } from './car.js';
import { driveAI } from './ai.js';

export const STATE_GRID = 'grid';
export const STATE_RACING = 'racing';
export const STATE_FINISHED = 'finished';

const START_COUNTDOWN_TIME = 3.0; // seconds of red->green lights

export function makeWorld(seed = 1) {
  const raceTrack = buildTrack();
  const raceCars = [];
  const driverLabels = ['YOU', 'VIPER', 'KESTREL', 'NOVA'];
  for (let i = 0; i < FIELD_SIZE; i++) {
    const isHumanPlayer = i === 0;
    const vehicleColor = isHumanPlayer ? PALETTE.carPlayer : PALETTE.cars[(i - 1) % PALETTE.cars.length];
    raceCars.push(makeCar(i, raceTrack, isHumanPlayer, vehicleColor, driverLabels[i]));
  }
  return {
    seed,
    track: raceTrack,
    cars: raceCars,
    state: STATE_GRID,
    countdown: START_COUNTDOWN_TIME,
    raceTime: 0,
    skidMarks: [],
    order: raceCars.map((_, i) => i),
  };
}

export function startRace(world) {
  world.state = STATE_RACING;
  world.raceTime = 0;
  for (const car of world.cars) {
    car.lapStart = 0;
  }
}

/** Advance the world by dt with the player's controls. */
export function tick(world, playerControls, dt) {
  const { track, cars } = world;

  if (world.state === STATE_GRID) {
    world.countdown -= dt;
    if (world.countdown <= 0) startRace(world);
    return;
  }
  if (world.state === STATE_FINISHED) return;

  world.raceTime += dt;
  const trackPointCount = track.points.length;

  for (let i = 0; i < cars.length; i++) {
    const car = cars[i];
    if (car.finished) {
      // Cool-down: keep rolling straight, slowly.
      stepCar(car, track, { throttle: 0, brake: 0.4, steer: 0, drift: false }, dt, world.raceTime);
      continue;
    }
    let vehicleControls;
    if (car.isPlayer) {
      vehicleControls = playerControls;
    } else {
      const distanceToPlayer = calculateGapAlongTrack(car.progress, cars[0].progress, trackPointCount) * 14;
      vehicleControls = driveAI(car, track, Math.max(0, i - 1), distanceToPlayer, world.raceTime);
    }
    const skidMark = stepCar(car, track, vehicleControls, dt, world.raceTime);
    if (skidMark) world.skidMarks.push(skidMark);
    if (world.skidMarks.length > 500) world.skidMarks.splice(0, world.skidMarks.length - 500);

    // Recovery: stuck off the asphalt for too long -> respawn on the racing line.
    if (car.offTrack) {
      car.stuckTime = (car.stuckTime || 0) + dt;
      if (car.stuckTime > 3.5) {
        const trackPoint = track.points[car.trackIdx];
        car.x = trackPoint.x; car.y = trackPoint.y;
        car.heading = Math.atan2(trackPoint.diry, trackPoint.dirx);
        car.slip = 0;
        car.vx = trackPoint.dirx * 60; car.vy = trackPoint.diry * 60;
        car.stuckTime = 0;
      }
    } else car.stuckTime = 0;

    // Laps are counted when progress passes whole multiples of the centreline length.
    const currentLapIndex = Math.floor(car.progress / trackPointCount) - 1;
    if (currentLapIndex > car.lap) {
      car.lap = currentLapIndex;
      car.lastLap = world.raceTime - car.lapStart;
      car.bestLap = Math.min(car.bestLap, car.lastLap);
      car.lapStart = world.raceTime;
      if (car.lap >= LAPS) {
        car.finished = true;
        car.finishTime = world.raceTime;
      }
    }
  }

  world.order = rankCars(cars);
  if (cars.every((c) => c.finished)) world.state = STATE_FINISHED;
}

function calculateGapAlongTrack(a, b, trackLength) {
  // signed distance along the lap from b to a, in centreline samples
  let gap = a - b;
  if (gap < -trackLength / 2) gap += trackLength;
  if (gap > trackLength / 2) gap -= trackLength;
  return gap;
}

/** Cars sorted by race position: finished by time first, then by progress. */
export function rankCars(cars) {
  const indices = cars.map((_, i) => i);
  indices.sort((i, j) => {
    const carA = cars[i], carB = cars[j];
    if (carA.finished && carB.finished) return carA.finishTime - carB.finishTime;
    if (carA.finished) return -1;
    if (carB.finished) return 1;
    return carB.progress - carA.progress;
  });
  return indices;
}

// --- Keyboard input ---------------------------------------------------------

export function bindInput(inputTarget) {
  const activeKeys = new Set();
  const handleKeyEvent = (isKeyDown) => (event) => {
    const keyName = event.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(keyName)) event.preventDefault();
    if (isKeyDown) activeKeys.add(keyName); else activeKeys.delete(keyName);
  };
  inputTarget.addEventListener('keydown', handleKeyEvent(true));
  inputTarget.addEventListener('keyup', handleKeyEvent(false));
  return {
    read() {
      const isMoveLeft = activeKeys.has('arrowleft') || activeKeys.has('a');
      const isMoveRight = activeKeys.has('arrowright') || activeKeys.has('d');
      const isMoveUp = activeKeys.has('arrowup') || activeKeys.has('w');
      const isMoveDown = activeKeys.has('arrowdown') || activeKeys.has('s');
      const isDriftAction = activeKeys.has(' ');
      return {
        throttle: isMoveUp ? 1 : 0,
        brake: isMoveDown ? 1 : 0,
        steer: (isMoveRight ? 1 : 0) - (isMoveLeft ? 1 : 0),
        drift: isDriftAction,
      };
    },
  };
}
