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
function adjustCanvasResolution() {
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(VIEW_W * pixelRatio);
  canvas.height = Math.round(VIEW_H * pixelRatio);
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
}

const urlParams = new URLSearchParams(location.search);
const sceneName = urlParams.get('shot');

if (sceneName) {
  // Screenshot mode: Renders a deterministic frozen scene without an active loop.
  adjustCanvasResolution();
  const screenshotScene = prepareShot(sceneName);

  if (screenshotScene) {
    render(context, screenshotScene.world, 0);
    statusDisplay.textContent = `scene ${screenshotScene.label}`;
    window.__sceneReady = true;
    window.__world = screenshotScene.world; // Hook for debugging
  } else {
    statusDisplay.textContent = 'unknown scene';
  }
} else {
  // Active gameplay mode
  adjustCanvasResolution();
  window.addEventListener('resize', adjustCanvasResolution);

  let gameWorld = makeWorld(Date.now() % 100000);
  const controller = bindInput(window);
  let lastFrameTime = performance.now();

  window.addEventListener('keydown', (event) => {
    if (event.key.toLowerCase() === 'r' && gameWorld.state === STATE_FINISHED) {
      gameWorld = makeWorld(Date.now() % 100000);
      resetCamera();
    }
  });

  function gameLoop(currentTime) {
    const deltaTime = Math.min(0.05, (currentTime - lastFrameTime) / 1000);
    lastFrameTime = currentTime;

    tick(gameWorld, controller.read(), deltaTime);
    render(context, gameWorld, currentTime / 1000);

    // Update accessibility/status text
    const playerCar = gameWorld.cars[0];
    const displayLap = Math.min(playerCar.lap + 1, 3);
    const displayPosition = gameWorld.order.indexOf(0) + 1;
    const displaySpeed = Math.round(Math.hypot(playerCar.vx, playerCar.vy) * 0.35);

    statusDisplay.textContent = `Lap ${displayLap} of 3, position ${displayPosition}, ${displaySpeed} km/h`;

    requestAnimationFrame(gameLoop);
  }
  requestAnimationFrame(gameLoop);
}
