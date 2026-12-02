// The racing simulation: car management, race phases, timing, and player input handler.

import { LAPS, FIELD_SIZE, PALETTE, CAR } from './config.js';
import { buildTrack } from './track.js';
import { makeCar, stepCar } from './car.js';
import { driveAI } from './ai.js';

export const STATE_GRID = 'grid';
export const STATE_RACING = 'racing';
export const STATE_FINISHED = 'finished';

const DURATION_BEFORE_START = 3.0; // Seconds until lights turn green

export function makeWorld(seed = 1) {
  const circuit = buildTrack();
  const fleet = [];
  const names = ['YOU', 'VIPER', 'KESTREL', 'NOVA'];
  
  for (let i = 0; i < FIELD_SIZE; i++) {
    const isUserControlled = i === 0;
    const color = isUserControlled ? PALETTE.carPlayer : PALETTE.cars[(i - 1) % PALETTE.cars.length];
    fleet.push(makeCar(i, circuit, isUserControlled, color, names[i]));
  }
  
  return {
    seed,
    track: circuit,
    cars: fleet,
    state: STATE_GRID,
    countdown: DURATION_BEFORE_START,
    raceTime: 0,
    skidMarks: [],
    order: fleet.map((_, i) => i),
  };
}

export function startRace(gameWorld) {
  gameWorld.state = STATE_RACING;
  gameWorld.raceTime = 0;
  for (const car of gameWorld.cars) {
    car.lapStart = 0;
  }
}

/** Update the world state by delta time, applying player actions. */
export function tick(gameWorld, userInputs, dt) {
  const { track, cars } = gameWorld;

  if (gameWorld.state === STATE_GRID) {
    gameWorld.countdown -= dt;
    if (gameWorld.countdown <= 0) startRace(gameWorld);
    return;
  }
  
  if (gameWorld.state === STATE_FINISHED) return;

  gameWorld.raceTime += dt;
  const trackSize = track.points.length;

  for (let i = 0; i < cars.length; i++) {
    const car = cars[i];
    
    if (car.finished) {
      // Car is done: decelerate slowly.
      stepCar(car, track, { throttle: 0, brake: 0.4, steer: 0, drift: false }, dt, gameWorld.raceTime);
      continue;
    }
    
    let actions;
    if (car.isPlayer) {
      actions = userInputs;
    } else {
      const playerDist = getGap(car.progress, cars[0].progress, trackSize) * 14;
      actions = driveAI(car, track, Math.max(0, i - 1), playerDist, gameWorld.raceTime);
    }
    
    const skid = stepCar(car, track, actions, dt, gameWorld.raceTime);
    if (skid) gameWorld.skidMarks.push(skid);
    if (gameWorld.skidMarks.length > 500) gameWorld.skidMarks.splice(0, gameWorld.skidMarks.length - 500);

    // If car is off-track too long, reset to track.
    if (car.offTrack) {
      car.stuckTime = (car.stuckTime || 0) + dt;
      if (car.stuckTime > 3.5) {
        const pt = track.points[car.trackIdx];
        car.x = pt.x; car.y = pt.y;
        car.heading = Math.atan2(pt.diry, pt.dirx);
        car.slip = 0;
        car.vx = pt.dirx * 60; car.vy = pt.diry * 60;
        car.stuckTime = 0;
      }
    } else {
      car.stuckTime = 0;
    }

    // Lap tracking.
    const completedLaps = Math.floor(car.progress / trackSize) - 1;
    if (completedLaps > car.lap) {
      car.lap = completedLaps;
      car.lastLap = gameWorld.raceTime - car.lapStart;
      car.bestLap = Math.min(car.bestLap, car.lastLap);
      car.lapStart = gameWorld.raceTime;
      if (car.lap >= LAPS) {
        car.finished = true;
        car.finishTime = gameWorld.raceTime;
      }
    }
  }

  gameWorld.order = rankCars(cars);
  if (cars.every((c) => c.finished)) gameWorld.state = STATE_FINISHED;
}

function getGap(progA, progB, trackLen) {
  // Signed lap distance from B to A.
  let diff = progA - progB;
  if (diff < -trackLen / 2) diff += trackLen;
  if (diff > trackLen / 2) diff -= trackLen;
  return diff;
}

/** Ranks cars: finish time first, then progress. */
export function rankCars(cars) {
  return cars
    .map((_, i) => i)
    .sort((a, b) => {
      const carA = cars[a], carB = cars[b];
      if (carA.finished && carB.finished) return carA.finishTime - carB.finishTime;
      if (carA.finished) return -1;
      if (carB.finished) return 1;
      return carB.progress - carA.progress;
    });
}

// --- Input Handling ---------------------------------------------------------

export function bindInput(element) {
  const pressed = new Set();
  const toggle = (isDown) => (ev) => {
    const key = ev.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) ev.preventDefault();
    if (isDown) pressed.add(key); else pressed.delete(key);
  };
  
  element.addEventListener('keydown', toggle(true));
  element.addEventListener('keyup', toggle(false));
  
  return {
    read() {
      const left = pressed.has('arrowleft') || pressed.has('a');
      const right = pressed.has('arrowright') || pressed.has('d');
      const up = pressed.has('arrowup') || pressed.has('w');
      const down = pressed.has('arrowdown') || pressed.has('s');
      const drift = pressed.has(' ');
      
      return {
        throttle: up ? 1 : 0,
        brake: down ? 1 : 0,
        steer: (right ? 1 : 0) - (left ? 1 : 0),
        drift,
      };
    },
  };
}
