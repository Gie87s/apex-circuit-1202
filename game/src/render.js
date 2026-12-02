// All drawing: circuit, cars with drift marks, camera, HUD.

import { VIEW_W, VIEW_H, PALETTE, LAPS } from './config.js';
import { STATE_GRID, STATE_FINISHED } from './world.js';

const cameraState = { x: 0, y: 0, initialized: false };

export function resetCamera() {
  cameraState.initialized = false;
}

export function render(context, world, currentTime) {
  const { track, cars } = world;
  const playerCar = cars[0];

  // Camera follows the player with velocity look-ahead.
  const velocityX = playerCar.vx * 0.55;
  const velocityY = playerCar.vy * 0.55;
  const targetX = playerCar.x + velocityX;
  const targetY = playerCar.y + velocityY;

  if (!cameraState.initialized) {
    cameraState.x = targetX;
    cameraState.y = targetY;
    cameraState.initialized = true;
  }
  cameraState.x += (targetX - cameraState.x) * Math.min(1, 5 * (1 / 60));
  cameraState.y += (targetY - cameraState.y) * Math.min(1, 5 * (1 / 60));

  context.fillStyle = PALETTE.bg;
  context.fillRect(0, 0, VIEW_W, VIEW_H);
  context.save();
  context.translate(VIEW_W / 2, VIEW_H / 2);
  context.scale(0.85, 0.85);
  context.translate(-cameraState.x, -cameraState.y);

  renderTrack(context, track, currentTime);
  renderSkidMarks(context, world.skidMarks);
  for (const carIndex of [...world.order].reverse()) {
    renderCar(context, cars[carIndex], currentTime, carIndex === 0);
  }

  context.restore();
  renderDashboard(context, world);
  if (world.state === STATE_GRID) renderStartLights(context, world.countdown);
  if (world.state === STATE_FINISHED) renderRaceResults(context, world);
}

function renderTrack(context, track, time) {
  const trackPoints = track.points;
  const pointCount = trackPoints.length;
  const halfWidth = track.width / 2;

  // Grass plate under everything (big rounded rect around track bbox).
  context.fillStyle = PALETTE.grass;
  context.beginPath();
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const point of trackPoints) {
    minX = Math.min(minX, point.x); minY = Math.min(minY, point.y);
    maxX = Math.max(maxX, point.x); maxY = Math.max(maxY, point.y);
  }
  context.roundRect(minX - 160, minY - 160, maxX - minX + 320, maxY - minY + 320, 60);
  context.fill();

  // Asphalt: thick stroked closed path through the centerline.
  context.strokeStyle = PALETTE.asphalt;
  context.lineWidth = track.width;
  context.lineJoin = 'round';
  context.lineCap = 'round';
  context.beginPath();
  context.moveTo(trackPoints[0].x, trackPoints[0].y);
  for (let i = 1; i < pointCount; i++) {
    context.lineTo(trackPoints[i].x, trackPoints[i].y);
  }
  context.closePath();
  context.stroke();

  // Neon edges.
  for (const [edgeWidth, color] of [[halfWidth * 2, PALETTE.edge], [halfWidth * 2 - 8, PALETTE.edgeInner]]) {
    context.strokeStyle = color;
    context.globalAlpha = 0.85;
    context.lineWidth = 3;
    context.stroke();
    context.globalAlpha = 1;
  }

  // Start/finish line across the track at sample 0.
  const startPoint = trackPoints[0];
  const normalX = -startPoint.diry;
  const normalY = startPoint.dirx;
  context.strokeStyle = PALETTE.startLine;
  context.lineWidth = 10;
  context.setLineDash([14, 10]);
  context.beginPath();
  context.moveTo(startPoint.x - normalX * halfWidth, startPoint.y - normalY * halfWidth);
  context.lineTo(startPoint.x + normalX * halfWidth, startPoint.y + normalY * halfWidth);
  context.stroke();
  context.setLineDash([]);

  // Chevron markers along the inner edge every ~40 samples.
  context.fillStyle = 'rgba(122,86,255,0.5)';
  for (let i = 0; i < pointCount; i += 40) {
    const point = trackPoints[i];
    const nextPoint = trackPoints[(i + 4) % pointCount];
    const midX = (point.x + nextPoint.x) / 2;
    const midY = (point.y + nextPoint.y) / 2;
    const angle = Math.atan2(nextPoint.diry, nextPoint.dirx);
    context.save();
    context.translate(midX - point.dirx * (halfWidth - 14), midY - point.diry * (halfWidth - 14));
    context.rotate(angle);
    context.beginPath();
    context.moveTo(8, 0);
    context.lineTo(-6, 7);
    context.lineTo(-6, -7);
    context.closePath();
    context.fill();
    context.restore();
  }
}

function renderSkidMarks(context, marks) {
  context.fillStyle = 'rgba(10,10,14,0.18)';
  for (const mark of marks) {
    context.save();
    context.translate(mark.x, mark.y);
    context.rotate(mark.a);
    context.fillRect(-8, -6, 16, 12);
    context.restore();
  }
}

function renderCar(context, car, time, isPlayer) {
  context.save();
  context.translate(car.x, car.y);
  context.rotate(car.heading);
  context.scale(2.2, 2.2);
  // Body: distinct silhouette (longer nose, side skirts).
  context.fillStyle = car.color;
  context.beginPath();
  context.moveTo(21, 0);
  context.lineTo(10, -8.5);
  context.lineTo(-13, -9);
  context.lineTo(-18, -5.5);
  context.lineTo(-18, 5.5);
  context.lineTo(-13, 9);
  context.lineTo(10, 8.5);
  context.closePath();
  context.fill();
  // Racing stripe for readability.
  context.fillStyle = 'rgba(255,255,255,0.8)';
  context.fillRect(-16, -1.6, 34, 3.2);
  // Cockpit.
  context.fillStyle = 'rgba(12,14,20,0.9)';
  context.beginPath();
  context.roundRect(-7, -4.5, 11, 9, 3);
  context.fill();
  context.restore();
}

function renderDashboard(context, world) {
  const player = world.cars[0];
  const position = world.order.indexOf(0) + 1;
  const speedKmh = Math.round(Math.hypot(player.vx, player.vy) * 0.35);
  const currentLap = Math.min(player.lap + 1, LAPS);
  const time = player.finished ? player.finishTime : world.raceTime;

  context.fillStyle = 'rgba(10,14,22,0.78)';
  context.roundRect(24, 24, 320, 132, 14);
  context.fill();
  context.strokeStyle = PALETTE.edge;
  context.lineWidth = 1.5;
  context.stroke();

  context.fillStyle = PALETTE.hud;
  context.font = 'bold 30px system-ui, sans-serif';
  context.textBaseline = 'top';
  context.fillText(`LAP ${currentLap}/${LAPS}`, 44, 42);
  context.font = 'bold 26px system-ui, sans-serif';
  context.fillStyle = PALETTE.accent;
  context.fillText(`POS ${position}/${world.cars.length}`, 200, 46);
  context.fillStyle = PALETTE.hud;
  context.font = 'bold 44px system-ui, sans-serif';
  context.fillText(`${speedKmh} km/h`, 44, 82);
  context.font = '16px system-ui, sans-serif';
  context.fillStyle = 'rgba(232,240,255,0.75)';
  context.fillText(`time ${time.toFixed(2)}s  best ${player.bestLap === Infinity ? '--' : player.bestLap.toFixed(2) + 's'}`, 44, 130);

  renderMap(context, world);
}

function renderMap(context, world) {
  const trackPoints = world.track.points;
  const mapBox = { x: VIEW_W - 240, y: 24, w: 216, h: 160 };
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const point of trackPoints) {
    minX = Math.min(minX, point.x); minY = Math.min(minY, point.y);
    maxX = Math.max(maxX, point.x); maxY = Math.max(maxY, point.y);
  }
  const scale = Math.min((mapBox.w - 24) / (maxX - minX), (mapBox.h - 24) / (maxY - minY));
  const mapCoordinates = (point) => [mapBox.x + 12 + (point.x - minX) * scale, mapBox.y + 12 + (point.y - minY) * scale];

  context.fillStyle = 'rgba(10,14,22,0.78)';
  context.roundRect(mapBox.x, mapBox.y, mapBox.w, mapBox.h, 12);
  context.fill();
  context.strokeStyle = 'rgba(49,214,255,0.8)';
  context.lineWidth = 2;
  context.beginPath();
  const [startMapX, startMapY] = mapCoordinates(trackPoints[0]);
  context.moveTo(startMapX, startMapY);
  for (const point of trackPoints) {
    const [px, py] = mapCoordinates(point);
    context.lineTo(px, py);
  }
  context.closePath();
  context.stroke();
  // Start line tick.
  const [sx, sy] = mapCoordinates(trackPoints[0]);
  context.strokeStyle = '#f4f7ff';
  context.beginPath();
  context.moveTo(sx - 4, sy - 4);
  context.lineTo(sx + 4, sy + 4);
  context.stroke();
  // Car dots.
  for (const carIndex of world.order) {
    const car = world.cars[carIndex];
    const [px, py] = mapCoordinates(car);
    context.fillStyle = car.color;
    context.beginPath();
    context.arc(px, py, carIndex === 0 ? 5 : 3.5, 0, Math.PI * 2);
    context.fill();
  }
}

function renderStartLights(context, countdownTime) {
  const lightsCount = Math.ceil(countdownTime);
  const lightsY = 170;
  context.fillStyle = 'rgba(10,14,22,0.72)';
  context.roundRect(VIEW_W / 2 - 150, lightsY - 78, 300, 156, 18);
  context.fill();
  context.strokeStyle = PALETTE.edge;
  context.lineWidth = 1.5;
  context.stroke();
  for (let i = 0; i < 3; i++) {
    const isOn = lightsCount > i;
    context.fillStyle = isOn ? '#ff4d5a' : '#3a2230';
    context.beginPath();
    context.arc(VIEW_W / 2 - 70 + i * 70, lightsY - 34, 26, 0, Math.PI * 2);
    context.fill();
  }
  context.textAlign = 'center';
  if (lightsCount <= 0) {
    context.fillStyle = '#43e97b';
    context.font = 'bold 40px system-ui, sans-serif';
    context.fillText('GO!', VIEW_W / 2, lightsY + 24);
  } else {
    context.fillStyle = '#e8f0ff';
    context.font = 'bold 34px system-ui, sans-serif';
    context.fillText(String(lightsCount), VIEW_W / 2, lightsY + 18);
  }
  context.textAlign = 'left';
}

function renderRaceResults(context, world) {
  context.fillStyle = 'rgba(8,10,16,0.86)';
  context.fillRect(0, 0, VIEW_W, VIEW_H);
  const playerCar = world.cars[0];
  const playerPosition = world.order.indexOf(0) + 1;
  context.textAlign = 'center';
  context.fillStyle = playerPosition === 1 ? '#43e97b' : '#e8f0ff';
  context.font = 'bold 56px system-ui, sans-serif';
  context.fillText(playerPosition === 1 ? 'VICTORY' : `FINISHED P${playerPosition}`, VIEW_W / 2, 200);
  context.font = '20px system-ui, sans-serif';
  context.fillStyle = 'rgba(232,240,255,0.85)';
  context.fillText(`Total ${playerCar.finishTime.toFixed(2)}s   Best lap ${isFinite(playerCar.bestLap) ? playerCar.bestLap.toFixed(2) + 's' : '—'}`, VIEW_W / 2, 260);
  // Standings table.
  context.font = '22px system-ui, sans-serif';
  world.order.forEach((carIndex, rank) => {
    const car = world.cars[carIndex];
    context.fillStyle = car.color;
    context.fillText(`P${rank + 1}  ${car.name}`, VIEW_W / 2 - 120, 330 + rank * 40);
    context.fillStyle = 'rgba(232,240,255,0.85)';
    context.textAlign = 'right';
    context.fillText(`${car.finishTime.toFixed(2)}s`, VIEW_W / 2 + 160, 330 + rank * 40);
    context.textAlign = 'center';
  });
  context.fillStyle = PALETTE.accent;
  context.font = '18px system-ui, sans-serif';
  context.fillText('Press R to race again', VIEW_W / 2, 560);
  context.textAlign = 'left';
}
