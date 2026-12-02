// Initialization: Configures the rendering surface, manages the main game loop, handles player input,
// and facilitates specialized screenshot scene modes for content generation.

import { VIEW_W, VIEW_H } from './config.js';
import { makeWorld, tick, bindInput, STATE_FINISHED } from './world.js';
import { render, resetCamera } from './render.js';
import { prepareShot } from './shots.js';

const gameCanvas = document.getElementById('game');
const graphicsContext = gameCanvas.getContext('2d');
const statusElement = document.getElementById('status');

/**
 * Adjusts canvas scaling for high-density displays.
 */
function setResolution() {
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  gameCanvas.width = Math.round(VIEW_W * scale);
  gameCanvas.height = Math.round(VIEW_H * scale);
  gameCanvas.style.width = '100%';
  gameCanvas.style.height = '100%';
  graphicsContext.setTransform(scale, 0, 0, scale, 0, 0);
}

const queryParams = new URLSearchParams(location.search);
const modeRequested = queryParams.get('shot');

if (modeRequested) {
  // Screenshot mode: Renders a static scene for snapshot capture.
  setResolution();
  const shotResult = prepareShot(modeRequested);

  if (shotResult) {
    render(graphicsContext, shotResult.world, 0);
    statusElement.textContent = `scene ${shotResult.label}`;
    window.__sceneReady = true;
    window.__world = shotResult.world; // Debug reference
  } else {
    statusElement.textContent = 'unknown scene';
  }
} else {
  // Main gameplay loop
  setResolution();
  window.addEventListener('resize', setResolution);

  let raceState = makeWorld(Date.now() % 100000);
  const inputState = bindInput(window);
  let previousTimestamp = performance.now();

  window.addEventListener('keydown', (event) => {
    if (event.key.toLowerCase() === 'r' && raceState.state === STATE_FINISHED) {
      raceState = makeWorld(Date.now() % 100000);
      resetCamera();
    }
  });

  function gameLoop(currentTimestamp) {
    const deltaTime = Math.min(0.05, (currentTimestamp - previousTimestamp) / 1000);
    previousTimestamp = currentTimestamp;

    tick(raceState, inputState.read(), deltaTime);
    render(graphicsContext, raceState, currentTimestamp / 1000);

    // Update UI
    const activeVehicle = raceState.cars[0];
    const uiLap = Math.min(activeVehicle.lap + 1, 3);
    const uiPos = raceState.order.indexOf(0) + 1;
    const uiSpeed = Math.round(Math.hypot(activeVehicle.vx, activeVehicle.vy) * 0.35);

    statusElement.textContent = `Lap ${uiLap} of 3, position ${uiPos}, ${uiSpeed} km/h`;

    requestAnimationFrame(gameLoop);
  }
  requestAnimationFrame(gameLoop);
}
