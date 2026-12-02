// The racing simulation: car management, race phases, timing, and player input handler.

import { LAPS, FIELD_SIZE, PALETTE, CAR } from './config.js';
import { buildTrack } from './track.js';
import { makeCar, stepCar } from './car.js';
import { driveAI } from './ai.js';

export const STATE_GRID = 'grid';
export const STATE_RACING = 'racing';
export const STATE_FINISHED = 'finished';

const INITIAL_PREP_SEC = 3.0; // Seconds until lights turn green

export function makeWorld(seed = 1) {
  const roadNetwork = buildTrack();
  const racers = [];
  const labels = ['YOU', 'VIPER', 'KESTREL', 'NOVA'];
  
  for (let racerIdx = 0; racerIdx < FIELD_SIZE; racerIdx++) {
    const isHuman = racerIdx === 0;
    const skin = isHuman ? PALETTE.carPlayer : PALETTE.cars[(racerIdx - 1) % PALETTE.cars.length];
    racers.push(makeCar(racerIdx, roadNetwork, isHuman, skin, labels[racerIdx]));
  }
  
  return {
    seed,
    track: roadNetwork,
    cars: racers,
    state: STATE_GRID,
    countdown: INITIAL_PREP_SEC,
    raceTime: 0,
    skidMarks: [],
    order: racers.map((_, idx) => idx),
  };
}

export function startRace(gameWorld) {
  gameWorld.state = STATE_RACING;
  gameWorld.raceTime = 0;
  gameWorld.cars.forEach(car => car.lapStart = 0);
}

/** Update the world state by delta time, applying player actions. */
export function tick(gameWorld, userInputs, dt) {
  const { track, cars } = gameWorld;

  if (gameWorld.state === STATE_FINISHED) return;

  if (gameWorld.state === STATE_GRID) {
    gameWorld.countdown -= dt;
    if (gameWorld.countdown <= 0) startRace(gameWorld);
    return;
  }
  
  gameWorld.raceTime += dt;
  const trackLength = track.points.length;

  cars.forEach((racer, index) => {
    
    if (racer.finished) {
      stepCar(racer, track, { throttle: 0, brake: 0.4, steer: 0, drift: false }, dt, gameWorld.raceTime);
      return;
    }
    
    const controlScheme = racer.isPlayer ? userInputs : driveAI(racer, track, Math.max(0, index - 1), calculateSignedLapOffset(racer.progress, cars[0].progress, trackLength) * 14, gameWorld.raceTime);
    
    const maybeSkid = stepCar(racer, track, controlScheme, dt, gameWorld.raceTime);
    if (maybeSkid) {
        gameWorld.skidMarks.push(maybeSkid);
        if (gameWorld.skidMarks.length > 500) {
            gameWorld.skidMarks.splice(0, gameWorld.skidMarks.length - 500);
        }
    }

    if (racer.offTrack) {
      racer.stuckTime = (racer.stuckTime || 0) + dt;
      if (racer.stuckTime > 3.5) {
        const pivot = track.points[racer.trackIdx];
        racer.x = pivot.x; 
        racer.y = pivot.y;
        racer.heading = Math.atan2(pivot.diry, pivot.dirx);
        racer.slip = 0;
        racer.vx = pivot.dirx * 60; 
        racer.vy = pivot.diry * 60;
        racer.stuckTime = 0;
      }
    } else {
      racer.stuckTime = 0;
    }

    const currentLapIndex = Math.floor(racer.progress / trackLength) - 1;
    if (currentLapIndex > racer.lap) {
      racer.lap = currentLapIndex;
      racer.lastLap = gameWorld.raceTime - racer.lapStart;
      racer.bestLap = Math.min(racer.bestLap, racer.lastLap);
      racer.lapStart = gameWorld.raceTime;
      if (racer.lap >= LAPS) {
        racer.finished = true;
        racer.finishTime = gameWorld.raceTime;
      }
    }
  });

  gameWorld.order = rankCars(cars);
  if (cars.every((c) => c.finished)) gameWorld.state = STATE_FINISHED;
}

function calculateSignedLapOffset(progA, progB, trackLen) {
  let difference = progA - progB;
  if (difference < -trackLen / 2) difference += trackLen;
  else if (difference > trackLen / 2) difference -= trackLen;
  return difference;
}

/** Ranks cars: finish time first, then progress. */
export function rankCars(racers) {
  return racers
    .map((_, idx) => idx)
    .sort((a, b) => {
      const racerA = racers[a], racerB = racers[b];
      
      if (racerA.finished && racerB.finished) return racerA.finishTime - racerB.finishTime;
      if (racerA.finished) return -1;
      if (racerB.finished) return 1;
      
      return racerB.progress - racerA.progress;
    });
}

// --- Input Handling ---------------------------------------------------------

export function bindInput(element) {
  const activeKeys = new Set();
  
  const modifyState = (isDown) => (event) => {
    const keyName = event.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(keyName)) {
        event.preventDefault();
    }
    isDown ? activeKeys.add(keyName) : activeKeys.delete(keyName);
  };
  
  element.addEventListener('keydown', modifyState(true));
  element.addEventListener('keyup', modifyState(false));
  
  return {
    read() {
      const isSteeringLeft = activeKeys.has('arrowleft') || activeKeys.has('a');
      const isSteeringRight = activeKeys.has('arrowright') || activeKeys.has('d');
      const isAccelerating = activeKeys.has('arrowup') || activeKeys.has('w');
      const isBraking = activeKeys.has('arrowdown') || activeKeys.has('s');
      const isDrifting = activeKeys.has(' ');
      
      return {
        throttle: isAccelerating ? 1 : 0,
        brake: isBraking ? 1 : 0,
        steer: (isSteeringRight ? 1 : 0) - (isSteeringLeft ? 1 : 0),
        drift: isDrifting,
      };
    },
  };
}
