// Boot: Initializes the canvas, handles the game loop, user input,
// and special screenshot scene modes.

import { VIEW_W, VIEW_H } from './config.js';
import { makeWorld, tick, bindInput, STATE_FINISHED } from './world.js';
import { render, resetCamera } from './render.js';
import { prepareShot } from './shots.js';

const canvas = document.getElementById('game');
const context = canvas.getContext('2d');
const statusDisplay = document.getElementById('status');

/**
 * Sets the canvas dimensions based on device pixel ratio for sharp rendering.
 */
function updateResolution() {
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(VIEW_W * pixelRatio);
  canvas.height = Math.round(VIEW_H * pixelRatio);
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
}

const urlParams = new URLSearchParams(location.search);
const requestedMode = urlParams.get('shot');

if (requestedMode) {
  // Screenshot mode: Renders a deterministic frozen scene without an active loop.
  updateResolution();
  const sceneResult = initializeScreenshotScene(requestedMode);

  if (sceneResult) {
    render(context, sceneResult.world, 0);
    statusDisplay.textContent = `scene ${sceneResult.label}`;
    window.__sceneReady = true;
    window.__world = sceneResult.world; // Hook for debugging
  } else {
    statusDisplay.textContent = 'unknown scene';
  }
} else {
  // Active gameplay mode
  updateResolution();
  window.addEventListener('resize', updateResolution);

  let simulation = makeWorld(Date.now() % 100000);
  const inputHandler = bindInput(window);
  let lastFrameTime = performance.now();

  window.addEventListener('keydown', (event) => {
    if (event.key.toLowerCase() === 'r' && simulation.state === STATE_FINISHED) {
      simulation = makeWorld(Date.now() % 100000);
      resetCamera();
    }
  });

  function processAnimationFrame(currentTime) {
    const deltaTime = Math.min(0.05, (currentTime - lastFrameTime) / 1000);
    lastFrameTime = currentTime;

    tick(simulation, inputHandler.read(), deltaTime);
    render(context, simulation, currentTime / 1000);

    // Update accessibility/status text
    const playerVehicle = simulation.cars[0];
    const displayLap = Math.min(playerVehicle.lap + 1, 3);
    const displayPosition = simulation.order.indexOf(0) + 1;
    const displaySpeed = Math.round(Math.hypot(playerVehicle.vx, playerVehicle.vy) * 0.35);

    statusDisplay.textContent = `Lap ${displayLap} of 3, position ${displayPosition}, ${displaySpeed} km/h`;

    requestAnimationFrame(processAnimationFrame);
  }
  requestAnimationFrame(processAnimationFrame);
}
