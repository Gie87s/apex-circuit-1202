// This file defines the racetrack using closed Catmull-Rom splines,
// which are then resampled into evenly spaced points for game use.
// The track layout consists of straights, corners, a chicane, and a hairpin.

import { CAR } from './config.js';

// Nodes determining the base shape of the track.
const CONTROL_POINTS = [
  [300, 900],   // Start/Finish, heading right
  [900, 930],
  [1450, 880],  // Turn 1, right-hand bend
  [1750, 650],
  [1780, 380],
  [1600, 170],  // Hairpin entry
  [1330, 120],
  [1180, 300],  // Sharp left hairpin apex
  [1300, 470],
  [1150, 640],  // Chicane
  [880, 600],
  [760, 420],   // Esses, left-focused
  [520, 460],
  [380, 660],   // Turn onto home straight
];

const NODE_SPACING = 14;      // Distance between track nodes
export const TRACK_WIDTH = 96;

// Get a point on a Catmull-Rom spline segment between p1 and p2.
function getSplinePoint(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  const h1 = 0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
  const h2 = 0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
  return [h1, h2];
}

/** Generates the track path and metadata: {points:[{x,y,dirx,diry,kappa,turn,vlimit}], length}. */
export function buildTrack() {
  const generatedPath = [];
  const numNodes = CONTROL_POINTS.length;
  for (let i = 0; i < numNodes; i++) {
    const p0 = CONTROL_POINTS[(i - 1 + numNodes) % numNodes];
    const p1 = CONTROL_POINTS[i];
    const p2 = CONTROL_POINTS[(i + 1) % numNodes];
    const p3 = CONTROL_POINTS[(i + 2) % numNodes];
    for (let t = 0; t < 1; t += 0.02) {
      generatedPath.push(getSplinePoint(p0, p1, p2, p3, t));
    }
  }

  // Resample points to be uniformly spaced.
  const trackNodes = [];
  let distAccumulator = 0;
  let lastPoint = generatedPath[0];
  trackNodes.push({ x: lastPoint[0], y: lastPoint[1] });

  for (let i = 1; i <= generatedPath.length; i++) {
    const currentPoint = generatedPath[i % generatedPath.length];
    const distanceToNext = Math.hypot(currentPoint[0] - lastPoint[0], currentPoint[1] - lastPoint[1]);
    distAccumulator += distanceToNext;

    while (distAccumulator >= NODE_SPACING) {
      const interpolationFactor = 1 - (distAccumulator - NODE_SPACING) / distanceToNext;
      const newX = lastPoint[0] + (currentPoint[0] - lastPoint[0]) * interpolationFactor;
      const newY = lastPoint[1] + (currentPoint[1] - lastPoint[1]) * interpolationFactor;
      trackNodes.push({ x: newX, y: newY });
      distAccumulator -= NODE_SPACING;
    }
    lastPoint = currentPoint;
  }
  
  if (Math.hypot(trackNodes[trackNodes.length - 1].x - trackNodes[0].x, trackNodes[trackNodes.length - 1].y - trackNodes[0].y) < NODE_SPACING * 0.5) {
    trackNodes.pop();
  }

  // Set the direction vectors for each point.
  const trackCount = trackNodes.length;
  for (let i = 0; i < trackCount; i++) {
    const prevPt = trackNodes[(i - 1 + trackCount) % trackCount];
    const nextPt = trackNodes[(i + 1) % trackCount];
    const diffX = nextPt.x - prevPt.x;
    const diffY = nextPt.y - prevPt.y;
    const distance = Math.hypot(diffX, diffY) || 1;
    const pt = trackNodes[i];
    pt.dirx = diffX / distance;
    pt.diry = diffY / distance;
  }
  
  // Compute turning curvature.
  for (let i = 0; i < trackCount; i++) {
    const pPrevious = trackNodes[(i - 5 + trackCount) % trackCount];
    const pCurrent = trackNodes[i];
    const pNext = trackNodes[(i + 5) % trackCount];
    const angleA = Math.atan2(pCurrent.y - pPrevious.y, pCurrent.x - pPrevious.x);
    const angleB = Math.atan2(pNext.y - pCurrent.y, pNext.x - pCurrent.x);
    const curvatureChange = wrapAngle(angleB - angleA) / (10 * NODE_SPACING);
    pCurrent.kappa = Math.abs(curvatureChange);
    pCurrent.turn = curvatureChange;
  }

  // Smooth the curvature data.
  const smoothWindow = 8;
  const smoothedK = new Float64Array(trackCount);
  const smoothedT = new Float64Array(trackCount);
  
  for (let i = 0; i < trackCount; i++) {
    let accK = 0, accT = 0, samples = 0;
    for (let k = -smoothWindow; k <= smoothWindow; k++) {
      const p = trackNodes[(i + k + trackCount) % trackCount];
      accK += p.kappa;
      accT += p.turn;
      samples++;
    }
    smoothedK[i] = accK / samples;
    smoothedT[i] = accT / samples;
  }
  
  for (let i = 0; i < trackCount; i++) {
    trackNodes[i].kappa = smoothedK[i];
    trackNodes[i].turn = smoothedT[i];
  }

  // Calculate speed limits based on cornering.
  const speedLimits = new Float64Array(trackCount);
  for (let i = 0; i < trackCount; i++) {
    speedLimits[i] = Math.min(CAR.topSpeed, Math.sqrt(CORNER_ACC / Math.max(1e-5, trackNodes[i].kappa)));
  }
  
  // Pass through track to adjust speeds for braking.
  const targetSpeeds = new Float64Array(trackCount);
  for (let pass = 0; pass < 3; pass++) {
    for (let k = trackCount - 1; k >= 0; k--) {
      const i = k % trackCount;
      const j = (i + 1) % trackCount;
      targetSpeeds[i] = Math.min(speedLimits[i], Math.sqrt(targetSpeeds[j] * targetSpeeds[j] + 2 * CAR.brakePower * NODE_SPACING));
    }
  }
  
  for (let i = 0; i < trackCount; i++) {
    trackNodes[i].vlimit = targetSpeeds[i];
  }
  
  return { points: trackNodes, length: trackCount * NODE_SPACING, width: TRACK_WIDTH };
}

// Keep angle within (-PI, PI].
function wrapAngle(val) {
  while (val > Math.PI) val -= 2 * Math.PI;
  while (val < -Math.PI) val += 2 * Math.PI;
  return val;
}

/** Finds index of centerline node nearest to [x, y]. */
export function nearestIndex(track, x, y, hint = -1) {
  const nodes = track.points;
  const total = nodes.length;
  let best = -1, minSq = Infinity;
  
  if (hint >= 0) {
    for (let k = -20; k <= 20; k++) {
      const i = (hint + k + total) % total;
      const distSq = (nodes[i].x - x) ** 2 + (nodes[i].y - y) ** 2;
      if (distSq < minSq) { minSq = distSq; best = i; }
    }
    if (minSq < (TRACK_WIDTH * 3) ** 2) return best;
  }
  
  minSq = Infinity;
  for (let i = 0; i < total; i++) {
    const distSq = (nodes[i].x - x) ** 2 + (nodes[i].y - y) ** 2;
    if (distSq < minSq) { minSq = distSq; best = i; }
  }
  return best;
}

/** Lateral offset from centerline (positive is right). */
export function lateralOffset(track, i, x, y) {
  const p = track.points[i];
  return (x - p.x) * (-p.diry) + (y - p.y) * (p.dirx);
}

/** Check if [x, y] is on the asphalt. */
export function onTrack(track, x, y, hint = -1) {
  const i = nearestIndex(track, x, y, hint);
  return Math.abs(lateralOffset(track, i, x, y)) <= track.width / 2 + 6;
}

/** Max safe speed at node i. */
export function cornerSpeed(track, i) {
  const p = track.points[i];
  return p.vlimit || Math.min(CAR.topSpeed, Math.sqrt(CORNER_ACC / Math.max(1e-5, p.kappa)));
}

export const CORNER_ACC = 500; // Limit for lateral acceleration
