// Handles drawing for circuit, vehicles with trail marks, camera view, and UI overlay.

import { VIEW_W, VIEW_H, PALETTE, LAPS } from './config.js';
import { STATE_GRID, STATE_FINISHED } from './world.js';

const viewViewport = { x: 0, y: 0, active: false };

export function resetCamera() {
  viewViewport.active = false;
}

export function render(context, simulation, time) {
  const { track: circuit, cars: vehicles } = simulation;
  const mainVehicle = vehicles[0];

  // Camera tracking logic with velocity anticipation.
  const lookAheadX = mainVehicle.vx * 0.55;
  const lookAheadY = mainVehicle.vy * 0.55;
  const desiredX = mainVehicle.x + lookAheadX;
  const desiredY = mainVehicle.y + lookAheadY;

  if (!viewViewport.active) {
    viewViewport.x = desiredX;
    viewViewport.y = desiredY;
    viewViewport.active = true;
  }
  viewViewport.x += (desiredX - viewViewport.x) * Math.min(1, 0.08333333333333333); // 5 * (1 / 60)
  viewViewport.y += (desiredY - viewViewport.y) * Math.min(1, 0.08333333333333333);

  context.fillStyle = PALETTE.bg;
  context.fillRect(0, 0, VIEW_W, VIEW_H);
  context.save();
  context.translate(VIEW_W / 2, VIEW_H / 2);
  context.scale(0.85, 0.85);
  context.translate(-viewViewport.x, -viewViewport.y);

  drawCircuit(context, circuit, time);
  drawTireTrails(context, simulation.skidMarks);
  [...simulation.order].reverse().forEach(idx => {
    drawVehicle(context, vehicles[idx], time, idx === 0);
  });

  context.restore();
  drawStatsPanel(context, simulation);
  if (simulation.state === STATE_GRID) drawSignalLights(context, simulation.countdown);
  if (simulation.state === STATE_FINISHED) drawFinalStandings(context, simulation);
}

function drawCircuit(context, circuit, time) {
  const points = circuit.points;
  const totalPoints = points.length;
  const halfTrackWidth = circuit.width / 2;

  // Background grass
  context.fillStyle = PALETTE.grass;
  context.beginPath();
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  points.forEach(p => {
    minX = Math.min(minX, p.x); minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y);
  });
  context.roundRect(minX - 160, minY - 160, maxX - minX + 320, maxY - minY + 320, 60);
  context.fill();

  // Asphalt road
  context.strokeStyle = PALETTE.asphalt;
  context.lineWidth = circuit.width;
  context.lineJoin = 'round';
  context.lineCap = 'round';
  context.beginPath();
  context.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < totalPoints; i++) {
    context.lineTo(points[i].x, points[i].y);
  }
  context.closePath();
  context.stroke();

  // Track edges
  [[halfTrackWidth * 2, PALETTE.edge], [halfTrackWidth * 2 - 8, PALETTE.edgeInner]].forEach(([w, color]) => {
    context.strokeStyle = color;
    context.globalAlpha = 0.85;
    context.lineWidth = 3;
    context.stroke();
    context.globalAlpha = 1;
  });

  // Start line
  const startP = points[0];
  const normalX = -startP.diry;
  const normalY = startP.dirx;
  context.strokeStyle = PALETTE.startLine;
  context.lineWidth = 10;
  context.setLineDash([14, 10]);
  context.beginPath();
  context.moveTo(startP.x - normalX * halfTrackWidth, startP.y - normalY * halfTrackWidth);
  context.lineTo(startP.x + normalX * halfTrackWidth, startP.y + normalY * halfTrackWidth);
  context.stroke();
  context.setLineDash([]);

  // Edge markers
  context.fillStyle = 'rgba(122,86,255,0.5)';
  for (let i = 0; i < totalPoints; i += 40) {
    const p = points[i];
    const nextP = points[(i + 4) % totalPoints];
    const midX = (p.x + nextP.x) / 2;
    const midY = (p.y + nextP.y) / 2;
    const rot = Math.atan2(nextP.diry, nextP.dirx);
    context.save();
    context.translate(midX - p.dirx * (halfTrackWidth - 14), midY - p.diry * (halfTrackWidth - 14));
    context.rotate(rot);
    context.beginPath();
    context.moveTo(8, 0);
    context.lineTo(-6, 7);
    context.lineTo(-6, -7);
    context.closePath();
    context.fill();
    context.restore();
  }
}

function drawTireTrails(context, trails) {
  context.fillStyle = 'rgba(10,10,14,0.18)';
  trails.forEach(t => {
    context.save();
    context.translate(t.x, t.y);
    context.rotate(t.a);
    context.fillRect(-8, -6, 16, 12);
    context.restore();
  });
}

function drawVehicle(context, vehicle, time, isPlayer) {
  context.save();
  context.translate(vehicle.x, vehicle.y);
  context.rotate(vehicle.heading);
  context.scale(2.2, 2.2);
  context.fillStyle = vehicle.color;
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
  context.fillStyle = 'rgba(255,255,255,0.8)';
  context.fillRect(-16, -1.6, 34, 3.2);
  context.fillStyle = 'rgba(12,14,20,0.9)';
  context.beginPath();
  context.roundRect(-7, -4.5, 11, 9, 3);
  context.fill();
  context.restore();
}

function drawStatsPanel(context, simulation) {
  const player = simulation.cars[0];
  const position = simulation.order.indexOf(0) + 1;
  const velocityKph = Math.round(Math.hypot(player.vx, player.vy) * 0.35);
  const lapCount = Math.min(player.lap + 1, LAPS);
  const raceTimeVal = player.finished ? player.finishTime : simulation.raceTime;

  context.fillStyle = 'rgba(10,14,22,0.78)';
  context.roundRect(24, 24, 320, 132, 14);
  context.fill();
  context.strokeStyle = PALETTE.edge;
  context.lineWidth = 1.5;
  context.stroke();

  context.fillStyle = PALETTE.hud;
  context.font = 'bold 30px system-ui, sans-serif';
  context.textBaseline = 'top';
  context.fillText(`LAP ${lapCount}/${LAPS}`, 44, 42);
  context.font = 'bold 26px system-ui, sans-serif';
  context.fillStyle = PALETTE.accent;
  context.fillText(`POS ${position}/${simulation.cars.length}`, 200, 46);
  context.fillStyle = PALETTE.hud;
  context.font = 'bold 44px system-ui, sans-serif';
  context.fillText(`${velocityKph} km/h`, 44, 82);
  context.font = '16px system-ui, sans-serif';
  context.fillStyle = 'rgba(232,240,255,0.75)';
  const bestLapStr = player.bestLap === Infinity ? '--' : `${player.bestLap.toFixed(2)}s`;
  context.fillText(`time ${raceTimeVal.toFixed(2)}s  best ${bestLapStr}`, 44, 130);

  drawMiniMap(context, simulation);
}

function drawMiniMap(context, simulation) {
  const points = simulation.track.points;
  const mapLayout = { x: VIEW_W - 240, y: 24, w: 216, h: 160 };
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  points.forEach(p => {
    minX = Math.min(minX, p.x); minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y);
  });
  const mapScale = Math.min((mapLayout.w - 24) / (maxX - minX), (mapLayout.h - 24) / (maxY - minY));
  const getMapPos = (p) => [mapLayout.x + 12 + (p.x - minX) * mapScale, mapLayout.y + 12 + (p.y - minY) * mapScale];

  context.fillStyle = 'rgba(10,14,22,0.78)';
  context.roundRect(mapLayout.x, mapLayout.y, mapLayout.w, mapLayout.h, 12);
  context.fill();
  context.strokeStyle = 'rgba(49,214,255,0.8)';
  context.lineWidth = 2;
  context.beginPath();
  const [startMapX, startMapY] = getMapPos(points[0]);
  context.moveTo(startMapX, startMapY);
  points.forEach(p => {
    const [px, py] = getMapPos(p);
    context.lineTo(px, py);
  });
  context.closePath();
  context.stroke();
  const [sx, sy] = getMapPos(points[0]);
  context.strokeStyle = '#f4f7ff';
  context.beginPath();
  context.moveTo(sx - 4, sy - 4);
  context.lineTo(sx + 4, sy + 4);
  context.stroke();
  simulation.order.forEach(idx => {
    const v = simulation.cars[idx];
    const [px, py] = getMapPos(v);
    context.fillStyle = v.color;
    context.beginPath();
    context.arc(px, py, idx === 0 ? 5 : 3.5, 0, Math.PI * 2);
    context.fill();
  });
}

function drawSignalLights(context, remaining) {
  const lightsCount = Math.ceil(remaining);
  const lightsY = 170;
  context.fillStyle = 'rgba(10,14,22,0.72)';
  context.roundRect(VIEW_W / 2 - 150, lightsY - 78, 300, 156, 18);
  context.fill();
  context.strokeStyle = PALETTE.edge;
  context.lineWidth = 1.5;
  context.stroke();
  for (let i = 0; i < 3; i++) {
    const active = lightsCount > i;
    context.fillStyle = active ? '#ff4d5a' : '#3a2230';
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

function drawFinalStandings(context, simulation) {
  context.fillStyle = 'rgba(8,10,16,0.86)';
  context.fillRect(0, 0, VIEW_W, VIEW_H);
  const playerCar = simulation.cars[0];
  const playerPos = simulation.order.indexOf(0) + 1;
  context.textAlign = 'center';
  context.fillStyle = playerPos === 1 ? '#43e97b' : '#e8f0ff';
  context.font = 'bold 56px system-ui, sans-serif';
  context.fillText(playerPos === 1 ? 'VICTORY' : `FINISHED P${playerPos}`, VIEW_W / 2, 200);
  context.font = '20px system-ui, sans-serif';
  context.fillStyle = 'rgba(232,240,255,0.85)';
  const bestStr = isFinite(playerCar.bestLap) ? `${playerCar.bestLap.toFixed(2)}s` : '—';
  context.fillText(`Total ${playerCar.finishTime.toFixed(2)}s   Best lap ${bestStr}`, VIEW_W / 2, 260);
  context.font = '22px system-ui, sans-serif';
  simulation.order.forEach((idx, rank) => {
    const v = simulation.cars[idx];
    context.fillStyle = v.color;
    context.fillText(`P${rank + 1}  ${v.name}`, VIEW_W / 2 - 120, 330 + rank * 40);
    context.fillStyle = 'rgba(232,240,255,0.85)';
    context.textAlign = 'right';
    context.fillText(`${v.finishTime.toFixed(2)}s`, VIEW_W / 2 + 160, 330 + rank * 40);
    context.textAlign = 'center';
  });
  context.fillStyle = PALETTE.accent;
  context.font = '18px system-ui, sans-serif';
  context.fillText('Press R to race again', VIEW_W / 2, 560);
  context.textAlign = 'left';
}
