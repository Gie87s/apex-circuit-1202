// Deterministic screenshot scenes: ?shot=grid | racing | finish.
// The engine's deterministic nature allows us to simulate the world
// to a specific point in time to create a freeze-frame.

import { makeWorld } from './world.js';
import { driveAI } from './ai.js';
import { stepCar } from './car.js';

const TIME_STEP = 0.016666666666666666; // 1 / 60

/**
 * Initializes the game simulation and fast-forwards to a requested scene.
 * Returns { world, label } or null if the scene is unrecognized.
 */
export function prepareShot(mode) {
  if (!['grid', 'racing', 'finish'].includes(mode)) return null;

  const simulation = makeWorld(20261202);
  const { track: circuit, cars: vehicles } = simulation;

  if (mode === 'grid') {
    return { world: simulation, label: 'grid' };
  }

  if (mode === 'racing') {
    simulation.state = 'racing';
    simulation.countdown = 0;
    simulation.raceTime = 0;

    vehicles.forEach(v => {
      v.lapStart = 0;
    });

    // Simulate forward to populate track marks (tire trails).
    for (let frameIndex = 0; frameIndex < 1560; frameIndex++) { // 60 * 26
      const currentTime = frameIndex * TIME_STEP;
      vehicles.forEach((vehicle, idx) => {
        const leadingCarGap = idx === 0 ? 0 : (vehicle.progress - vehicles[0].progress) * 14;
        const aiControls = driveAI(vehicle, circuit, Math.max(0, idx - 1), leadingCarGap, currentTime);
        updateVehicleSimulation(simulation, vehicle, aiControls, TIME_STEP, currentTime);
      });
      simulation.raceTime = currentTime;
    }
    return { world: simulation, label: 'racing' };
  }

  // 'finish' scenario: Mock final standings
  const finishTimes = [27.72, 28.14, 28.93, 29.41];
  simulation.state = 'finished';
  simulation.raceTime = 29.41;

  vehicles.forEach((vehicle, idx) => {
    vehicle.finished = true;
    vehicle.lap = 3;
    vehicle.bestLap = 8.6 + idx * 0.21;
    vehicle.lastLap = vehicle.bestLap;
    vehicle.finishTime = 0;
  });

  simulation.order = [1, 0, 2, 3];
  simulation.order.forEach((vehicleIdx, rank) => {
    vehicles[vehicleIdx].finishTime = finishTimes[rank];
  });

  return { world: simulation, label: 'finish' };
}

// Advances a single vehicle and tracks its trail and lap progression.
function updateVehicleSimulation(simulation, vehicle, controls, deltaTime, currentTime) {
  const mark = stepCar(vehicle, simulation.track, controls, deltaTime, currentTime);
  if (mark) {
    simulation.skidMarks.push(mark);
  }
  if (simulation.skidMarks.length > 900) {
    simulation.skidMarks.splice(0, simulation.skidMarks.length - 900);
  }

  const totalTrackPoints = simulation.track.points.length;
  const currentLap = Math.floor(vehicle.progress / totalTrackPoints) - 1;

  if (currentLap > vehicle.lap) {
    vehicle.lap = currentLap;
    vehicle.lastLap = currentTime - vehicle.lapStart;
    vehicle.bestLap = Math.min(vehicle.bestLap, vehicle.lastLap);
    vehicle.lapStart = currentTime;
    if (vehicle.lap >= 3) {
      vehicle.finished = true;
      vehicle.finishTime = currentTime;
    }
  }
}
