// Custom rendering engine for the racing game: handles track geometry, car visualization, camera projection, and overlays.

import { VIEW_W, VIEW_H, PALETTE, LAPS } from './config.js';
import { STATE_GRID, STATE_FINISHED } from './world.js';

const cameraState = {
  focusX: 0,
  focusY: 0,
  initialized: false
};

export function resetCamera() {
  cameraState.initialized = false;
}

export function render(ctx, world, currentTime) {
  const { track: circuit, cars: fleet } = world;
  const playerCar = fleet[0];

  // Camera tracking using velocity anticipation to smooth out movement
  const anticipationFactor = 0.55;
  const targetX = playerCar.x + (playerCar.vx * anticipationFactor);
  const targetY = playerCar.y + (playerCar.vy * anticipationFactor);

  if (!cameraState.initialized) {
    cameraState.focusX = targetX;
    cameraState.focusY = targetY;
    cameraState.initialized = true;
  }
  
  // Apply exponential smoothing to the camera position based on target coordinates
  const smoothing = 0.08333333333333333;
  cameraState.focusX += (targetX - cameraState.focusX) * smoothing;
  cameraState.focusY += (targetY - cameraState.focusY) * smoothing;

  ctx.fillStyle = PALETTE.bg;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.save();
  ctx.translate(VIEW_W / 2, VIEW_H / 2);
  ctx.scale(0.85, 0.85);
  ctx.translate(-cameraState.focusX, -cameraState.focusY);

  renderTrack(ctx, circuit, currentTime);
  renderSkidMarks(ctx, world.skidMarks);
  
  // Render cars back to front for proper layering
  for (let i = world.order.length - 1; i >= 0; i--) {
    const carIdx = world.order[i];
    renderCar(ctx, fleet[carIdx], currentTime, carIdx === 0);
  }

  ctx.restore();
  
  renderHUD(ctx, world);
  
  if (world.state === STATE_GRID) renderCountdown(ctx, world.countdown);
  if (world.state === STATE_FINISHED) renderResults(ctx, world);
}

function renderTrack(ctx, circuit, time) {
  const nodes = circuit.points;
  const nodeCount = nodes.length;
  const halfWidth = circuit.width / 2;

  // Grass surface
  ctx.fillStyle = PALETTE.grass;
  ctx.beginPath();
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const node of nodes) {
    minX = Math.min(minX, node.x); minY = Math.min(minY, node.y);
    maxX = Math.max(maxX, node.x); maxY = Math.max(maxY, node.y);
  }
  ctx.roundRect(minX - 160, minY - 160, maxX - minX + 320, maxY - minY + 320, 60);
  ctx.fill();

  // Asphalt surface
  ctx.strokeStyle = PALETTE.asphalt;
  ctx.lineWidth = circuit.width;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(nodes[0].x, nodes[0].y);
  for (let i = 1; i < nodeCount; i++) {
    ctx.lineTo(nodes[i].x, nodes[i].y);
  }
  ctx.closePath();
  ctx.stroke();

  // Draw track outlines
  const outlineStyles = [[halfWidth * 2, PALETTE.edge], [halfWidth * 2 - 8, PALETTE.edgeInner]];
  for (const [w, color] of outlineStyles) {
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Draw start line
  const startNode = nodes[0];
  const sideX = -startNode.diry;
  const sideY = startNode.dirx;
  ctx.strokeStyle = PALETTE.startLine;
  ctx.lineWidth = 10;
  ctx.setLineDash([14, 10]);
  ctx.beginPath();
  ctx.moveTo(startNode.x - sideX * halfWidth, startNode.y - sideY * halfWidth);
  ctx.lineTo(startNode.x + sideX * halfWidth, startNode.y + sideY * halfWidth);
  ctx.stroke();
  ctx.setLineDash([]);

  // Track edge markers
  ctx.fillStyle = 'rgba(122,86,255,0.5)';
  for (let i = 0; i < nodeCount; i += 40) {
    const node = nodes[i];
    const nextNode = nodes[(i + 4) % nodeCount];
    const avgX = (node.x + nextNode.x) / 2;
    const avgY = (node.y + nextNode.y) / 2;
    const angle = Math.atan2(nextNode.diry, nextNode.dirx);
    
    ctx.save();
    ctx.translate(avgX - node.dirx * (halfWidth - 14), avgY - node.diry * (halfWidth - 14));
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(-6, 7);
    ctx.lineTo(-6, -7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function renderSkidMarks(ctx, marks) {
  ctx.fillStyle = 'rgba(10,10,14,0.18)';
  for (const mark of marks) {
    ctx.save();
    ctx.translate(mark.x, mark.y);
    ctx.rotate(mark.a);
    ctx.fillRect(-8, -6, 16, 12);
    ctx.restore();
  }
}

function renderCar(ctx, car, time, isPlayer) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.heading);
  ctx.scale(2.2, 2.2);
  
  // Body
  ctx.fillStyle = car.color;
  ctx.beginPath();
  ctx.moveTo(21, 0);
  ctx.lineTo(10, -8.5);
  ctx.lineTo(-13, -9);
  ctx.lineTo(-18, -5.5);
  ctx.lineTo(-18, 5.5);
  ctx.lineTo(-13, 9);
  ctx.lineTo(10, 8.5);
  ctx.closePath();
  ctx.fill();
  
  // Windshield
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillRect(-16, -1.6, 34, 3.2);
  
  // Cabin
  ctx.fillStyle = 'rgba(12,14,20,0.9)';
  ctx.beginPath();
  ctx.roundRect(-7, -4.5, 11, 9, 3);
  ctx.fill();
  
  ctx.restore();
}

function renderHUD(ctx, world) {
  const driver = world.cars[0];
  const rank = world.order.indexOf(0) + 1;
  const kph = Math.round(Math.hypot(driver.vx, driver.vy) * 0.35);
  const currentLap = Math.min(driver.lap + 1, LAPS);
  const currentTime = driver.finished ? driver.finishTime : world.raceTime;

  ctx.fillStyle = 'rgba(10,14,22,0.78)';
  ctx.roundRect(24, 24, 320, 132, 14);
  ctx.fill();
  ctx.strokeStyle = PALETTE.edge;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = PALETTE.hud;
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.textBaseline = 'top';
  ctx.fillText(`LAP ${currentLap}/${LAPS}`, 44, 42);
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.accent;
  ctx.fillText(`POS ${rank}/${world.cars.length}`, 200, 46);
  ctx.fillStyle = PALETTE.hud;
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.fillText(`${kph} km/h`, 44, 82);
  
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(232,240,255,0.75)';
  const bestLapText = driver.bestLap === Infinity ? '--' : `${driver.bestLap.toFixed(2)}s`;
  ctx.fillText(`time ${currentTime.toFixed(2)}s  best ${bestLapText}`, 44, 130);

  renderMap(ctx, world);
}

function renderMap(ctx, world) {
  const trackPoints = world.track.points;
  const container = { x: VIEW_W - 240, y: 24, w: 216, h: 160 };
  
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const pt of trackPoints) {
    minX = Math.min(minX, pt.x); minY = Math.min(minY, pt.y);
    maxX = Math.max(maxX, pt.x); maxY = Math.max(maxY, pt.y);
  }
  
  const scale = Math.min((container.w - 24) / (maxX - minX), (container.h - 24) / (maxY - minY));
  const getCoord = (p) => [container.x + 12 + (p.x - minX) * scale, container.y + 12 + (p.y - minY) * scale];

  ctx.fillStyle = 'rgba(10,14,22,0.78)';
  ctx.roundRect(container.x, container.y, container.w, container.h, 12);
  ctx.fill();
  
  ctx.strokeStyle = 'rgba(49,214,255,0.8)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  const [startX, startY] = getCoord(trackPoints[0]);
  ctx.moveTo(startX, startY);
  for (const pt of trackPoints) {
    const [px, py] = getCoord(pt);
    ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();
  
  // Start marker
  ctx.strokeStyle = '#f4f7ff';
  ctx.beginPath();
  ctx.moveTo(startX - 4, startY - 4);
  ctx.lineTo(startX + 4, startY + 4);
  ctx.stroke();
  
  // Vehicles
  for (const idx of world.order) {
    const v = world.cars[idx];
    const [px, py] = getCoord(v);
    ctx.fillStyle = v.color;
    ctx.beginPath();
    ctx.arc(px, py, idx === 0 ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function renderCountdown(ctx, remaining) {
  const lightLimit = Math.ceil(remaining);
  const posY = 170;
  
  ctx.fillStyle = 'rgba(10,14,22,0.72)';
  ctx.roundRect(VIEW_W / 2 - 150, posY - 78, 300, 156, 18);
  ctx.fill();
  ctx.strokeStyle = PALETTE.edge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  
  for (let i = 0; i < 3; i++) {
    const isOn = lightLimit > i;
    ctx.fillStyle = isOn ? '#ff4d5a' : '#3a2230';
    ctx.beginPath();
    ctx.arc(VIEW_W / 2 - 70 + i * 70, posY - 34, 26, 0, Math.PI * 2);
    ctx.fill();
  }
  
  ctx.textAlign = 'center';
  if (lightLimit <= 0) {
    ctx.fillStyle = '#43e97b';
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.fillText('GO!', VIEW_W / 2, posY + 24);
  } else {
    ctx.fillStyle = '#e8f0ff';
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.fillText(String(lightLimit), VIEW_W / 2, posY + 18);
  }
  ctx.textAlign = 'left';
}

function renderResults(ctx, world) {
  ctx.fillStyle = 'rgba(8,10,16,0.86)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  
  const player = world.cars[0];
  const rank = world.order.indexOf(0) + 1;
  
  ctx.textAlign = 'center';
  ctx.fillStyle = rank === 1 ? '#43e97b' : '#e8f0ff';
  ctx.font = 'bold 56px system-ui, sans-serif';
  ctx.fillText(rank === 1 ? 'VICTORY' : `FINISHED P${rank}`, VIEW_W / 2, 200);
  
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(232,240,255,0.85)';
  const bestVal = isFinite(player.bestLap) ? `${player.bestLap.toFixed(2)}s` : '—';
  ctx.fillText(`Total ${player.finishTime.toFixed(2)}s   Best lap ${bestVal}`, VIEW_W / 2, 260);
  
  ctx.font = '22px system-ui, sans-serif';
  for (let i = 0; i < world.order.length; i++) {
    const idx = world.order[i];
    const v = world.cars[idx];
    ctx.fillStyle = v.color;
    ctx.fillText(`P${i + 1}  ${v.name}`, VIEW_W / 2 - 120, 330 + i * 40);
    ctx.fillStyle = 'rgba(232,240,255,0.85)';
    ctx.textAlign = 'right';
    ctx.fillText(`${v.finishTime.toFixed(2)}s`, VIEW_W / 2 + 160, 330 + i * 40);
    ctx.textAlign = 'center';
  }
  
  ctx.fillStyle = PALETTE.accent;
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText('Press R to race again', VIEW_W / 2, 560);
  ctx.textAlign = 'left';
}
