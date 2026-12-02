import { CAR } from './config.js';

// Anchor points defining the fundamental geometry of the circuit.
const TRACK_ANCHORS = [
  [300, 900],   // Start/Finish Line
  [900, 930],
  [1450, 880],  // Corner 1
  [1750, 650],
  [1780, 380],
  [1600, 170],  // Hairpin Entry
  [1330, 120],
  [1180, 300],  // Hairpin Apex
  [1300, 470],
  [1150, 640],  // Chicane Section
  [880, 600],
  [760, 420],   // Esses
  [520, 460],
  [380, 660],   // Approach to Home Straight
];

const NODE_DIST = 14;      // Target spacing for resampled points
export const TRACK_WIDTH = 96;
export const CORNER_ACC = 500; // Lateral acceleration limit

// Calculates a point on a Catmull-Rom spline segment.
function calculateCatmullRomPoint(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  const coeff = 0.5;
  const x = coeff * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
  const y = coeff * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
  return [x, y];
}

// Ensures an angle value remains within the range (-PI, PI].
function normalizeAngle(val) {
  let result = val;
  while (result > Math.PI) result -= 2 * Math.PI;
  while (result <= -Math.PI) result += 2 * Math.PI;
  return result;
}

// Generates the complete track path including metadata like curvature and speed limits.
export function buildTrack() {
  const rawPath = [];
  const anchorCount = TRACK_ANCHORS.length;
  for (let i = 0; i < anchorCount; i++) {
    const p0 = TRACK_ANCHORS[(i - 1 + anchorCount) % anchorCount];
    const p1 = TRACK_ANCHORS[i];
    const p2 = TRACK_ANCHORS[(i + 1) % anchorCount];
    const p3 = TRACK_ANCHORS[(i + 2) % anchorCount];
    for (let t = 0; t < 1; t += 0.02) {
      rawPath.push(calculateCatmullRomPoint(p0, p1, p2, p3, t));
    }
  }

  // Uniformly resample the spline path.
  const trackNodes = [];
  let accumulatedDist = 0;
  let prevRawPoint = rawPath[0];
  trackNodes.push({ x: prevRawPoint[0], y: prevRawPoint[1] });

  for (let i = 1; i <= rawPath.length; i++) {
    const currentRawPoint = rawPath[i % rawPath.length];
    const segmentDist = Math.hypot(currentRawPoint[0] - prevRawPoint[0], currentRawPoint[1] - prevRawPoint[1]);
    accumulatedDist += segmentDist;

    while (accumulatedDist >= NODE_DIST) {
      const ratio = 1 - (accumulatedDist - NODE_DIST) / segmentDist;
      const newX = prevRawPoint[0] + (currentRawPoint[0] - prevRawPoint[0]) * ratio;
      const newY = prevRawPoint[1] + (currentRawPoint[1] - prevRawPoint[1]) * ratio;
      trackNodes.push({ x: newX, y: newY });
      accumulatedDist -= NODE_DIST;
    }
    prevRawPoint = currentRawPoint;
  }
  
  // Remove closing node if redundant.
  if (Math.hypot(trackNodes[trackNodes.length - 1].x - trackNodes[0].x, trackNodes[trackNodes.length - 1].y - trackNodes[0].y) < NODE_DIST * 0.5) {
    trackNodes.pop();
  }

  // Establish direction vectors for each node.
  const totalNodes = trackNodes.length;
  for (let i = 0; i < totalNodes; i++) {
    const nodePrev = trackNodes[(i - 1 + totalNodes) % totalNodes];
    const nodeNext = trackNodes[(i + 1) % totalNodes];
    const dX = nodeNext.x - nodePrev.x;
    const dY = nodeNext.y - nodePrev.y;
    const segmentLen = Math.hypot(dX, dY) || 1;
    const nodeCurrent = trackNodes[i];
    nodeCurrent.dirx = dX / segmentLen;
    nodeCurrent.diry = dY / segmentLen;
  }
  
  // Estimate track curvature based on orientation changes.
  for (let i = 0; i < totalNodes; i++) {
    const nodeA = trackNodes[(i - 5 + totalNodes) % totalNodes];
    const nodeB = trackNodes[i];
    const nodeC = trackNodes[(i + 5) % totalNodes];
    const angleA = Math.atan2(nodeB.y - nodeA.y, nodeB.x - nodeA.x);
    const angleB = Math.atan2(nodeC.y - nodeB.y, nodeC.x - nodeB.x);
    const turnChange = normalizeAngle(angleB - angleA) / (10 * NODE_DIST);
    nodeB.kappa = Math.abs(turnChange);
    nodeB.turn = turnChange;
  }

  // Apply smoothing filter to curvature data.
  const smoothingRadius = 8;
  const smoothKappa = new Float64Array(totalNodes);
  const smoothTurn = new Float64Array(totalNodes);
  
  for (let i = 0; i < totalNodes; i++) {
    let sumK = 0, sumT = 0, count = 0;
    for (let k = -smoothingRadius; k <= smoothingRadius; k++) {
      const node = trackNodes[(i + k + totalNodes) % totalNodes];
      sumK += node.kappa;
      sumT += node.turn;
      count++;
    }
    smoothKappa[i] = sumK / count;
    smoothTurn[i] = sumT / count;
  }
  
  for (let i = 0; i < totalNodes; i++) {
    trackNodes[i].kappa = smoothKappa[i];
    trackNodes[i].turn = smoothTurn[i];
  }

  // Define baseline speed limits based on curvature.
  const baseLimits = new Float64Array(totalNodes);
  for (let i = 0; i < totalNodes; i++) {
    baseLimits[i] = Math.min(CAR.topSpeed, Math.sqrt(CORNER_ACC / Math.max(1e-5, trackNodes[i].kappa)));
  }
  
  // Iteratively propagate braking speeds backwards.
  const finalLimits = new Float64Array(totalNodes);
  for (let iteration = 0; iteration < 3; iteration++) {
    for (let k = totalNodes - 1; k >= 0; k--) {
      const i = k % totalNodes;
      const next = (i + 1) % totalNodes;
      finalLimits[i] = Math.min(baseLimits[i], Math.sqrt(finalLimits[next] * finalLimits[next] + 2 * CAR.brakePower * NODE_DIST));
    }
  }
  
  for (let i = 0; i < totalNodes; i++) {
    trackNodes[i].vlimit = finalLimits[i];
  }
  
  return { points: trackNodes, length: totalNodes * NODE_DIST, width: TRACK_WIDTH };
}

// Identifies the centerline node nearest to the given [x, y] coordinates.
export function nearestIndex(track, x, y, hint = -1) {
  const trackNodes = track.points;
  const total = trackNodes.length;
  let closestIdx = -1, minSqDist = Infinity;
  
  if (hint >= 0) {
    for (let k = -20; k <= 20; k++) {
      const i = (hint + k + total) % total;
      const distSq = (trackNodes[i].x - x) ** 2 + (trackNodes[i].y - y) ** 2;
      if (distSq < minSqDist) { minSqDist = distSq; closestIdx = i; }
    }
    if (minSqDist < (TRACK_WIDTH * 3) ** 2) return closestIdx;
  }
  
  minSqDist = Infinity;
  for (let i = 0; i < total; i++) {
    const distSq = (trackNodes[i].x - x) ** 2 + (trackNodes[i].y - y) ** 2;
    if (distSq < minSqDist) { minSqDist = distSq; closestIdx = i; }
  }
  return closestIdx;
}

// Calculates lateral deviation from the track centerline (positive = right side).
export function lateralOffset(track, i, x, y) {
  const node = track.points[i];
  return (x - node.x) * (-node.diry) + (y - node.y) * (node.dirx);
}

// Verifies if the coordinate [x, y] resides on the track surface.
export function onTrack(track, x, y, hint = -1) {
  const i = nearestIndex(track, x, y, hint);
  return Math.abs(lateralOffset(track, i, x, y)) <= track.width / 2 + 6;
}

// Determines the maximum recommended speed at a given track node.
export function cornerSpeed(track, i) {
  const node = track.points[i];
  return node.vlimit || Math.min(CAR.topSpeed, Math.sqrt(CORNER_ACC / Math.max(1e-5, node.kappa)));
}
