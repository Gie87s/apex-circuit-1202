// Deterministic screenshot scenes: ?shot=grid | racing | finish.
// The engine's deterministic nature allows us to simulate the world
// to a specific point in time to create a freeze-frame.

import { makeWorld } from './world.js';
import { driveAI } from './ai.js';
import { stepCar } from './car.js';

const TIME_STEP = 1 / 60;

/**
 * Initializes the game world and fast-forwards to a requested scene.
 * Returns { world, label } or null if the scene is unrecognized.
 */
export function prepareShot(sceneName) {
  if (!['grid', 'racing', 'finish'].includes(sceneName)) return null;

  const world = makeWorld(20261202);
  const { track, cars } = world;

  if (sceneName === 'grid') {
    return { world, label: 'grid' };
  }

  if (sceneName === 'racing') {
    world.state = 'racing';
    world.countdown = 0;
    world.raceTime = 0;

    for (const car of cars) {
      car.lapStart = 0;
    }

    // Simulate forward to populate track marks (tire trails).
    for (let frameIndex = 0; frameIndex < 60 * 26; frameIndex++) {
      const currentTime = frameIndex * TIME_STEP;
      for (let i = 0; i < cars.length; i++) {
        const car = cars[i];
        const leadingCarGap = i === 0 ? 0 : (car.progress - cars[0].progress) * 14;
        const aiInput = driveAI(car, track, Math.max(0, i - 1), leadingCarGap, currentTime);
        advanceCar(world, car, aiInput, TIME_STEP, currentTime);
      }
      world.raceTime = currentTime;
    }
    return { world, label: 'racing' };
  }

  // 'finish' scenario: Mock final standings
  const finishTimes = [27.72, 28.14, 28.93, 29.41];
  world.state = 'finished';
  world.raceTime = 29.41;

  cars.forEach((car, index) => {
    car.finished = true;
    car.lap = 3;
    car.bestLap = 8.6 + index * 0.21;
    car.lastLap = car.bestLap;
    car.finishTime = 0;
  });

  world.order = [1, 0, 2, 3];
  world.order.forEach((carIndex, rank) => {
    cars[carIndex].finishTime = finishTimes[rank];
  });

  return { world, label: 'finish' };
}

// Advances a single car and tracks its trail and lap progression.
function advanceCar(world, car, controls, deltaTime, currentTime) {
  const mark = stepCar(car, world.track, controls, deltaTime, currentTime);
  if (mark) {
    world.skidMarks.push(mark);
  }
  if (world.skidMarks.length > 900) {
    world.skidMarks.splice(0, world.skidMarks.length - 900);
  }

  const totalTrackPoints = world.track.points.length;
  const currentLap = Math.floor(car.progress / totalTrackPoints) - 1;

  if (currentLap > car.lap) {
    car.lap = currentLap;
    car.lastLap = currentTime - car.lapStart;
    car.bestLap = Math.min(car.bestLap, car.lastLap);
    car.lapStart = currentTime;
    if (car.lap >= 3) {
      car.finished = true;
      car.finishTime = currentTime;
    }
  }
}
