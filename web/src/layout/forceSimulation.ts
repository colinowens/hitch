import type { HitchEdge, HitchNode } from '../types';

export interface ForceConfig {
  repulsion: number;
  springStrength: number;
  restLength: number;
  gravity: number;
  damping: number;
  bounce: number;
  labelRepulsion: number;
}

const DEFAULT_CONFIG: ForceConfig = {
  repulsion: 3800,
  springStrength: 0.014,
  restLength: 145,
  gravity: 0.0052,
  damping: 0.74, // higher viscous damping for smooth settling with minimal spring bounce
  bounce: 0.25,
  labelRepulsion: 0.55,
};

/**
 * Resets velocity when entering Force mode from pre-distributed positions
 * so physics refines visibility smoothly without an initial spring explosion.
 */
export function kickForceSimulation(
  orderedNodes: HitchNode[],
  _width: number,
  _height: number,
): void {
  for (const node of orderedNodes) {
    node.vx = 0;
    node.vy = 0;
    node.targetAngle = 0;
    node.labelAlign = 'LEFT';
  }
}

/**
 * Advances one frame of the force-directed simulation, including bounding-box
 * repulsion for each node's rendered text label.
 * Returns true while nodes still have noticeable kinetic energy.
 */
export function stepForceSimulation(
  nodes: HitchNode[],
  edges: HitchEdge[],
  width: number,
  height: number,
  formatLabel?: (node: HitchNode) => string,
  config: ForceConfig = DEFAULT_CONFIG,
): boolean {
  const n = nodes.length;
  if (n === 0) return false;

  const cx = width / 2;
  const cy = height / 2;
  const repulsionScale = n > 200 ? 0.55 : 1;
  const repulsion = config.repulsion * repulsionScale;

  // Precompute approximate label bounding boxes for visible Force labels:
  // glyph sits at (x, y); label starts at x + 8 and extends right.
  // Apply 1.25 leading top & bottom distance around each visible label.
  const fontSize = n > 200 ? 7.5 : 10;
  const charW = n > 200 ? 4.5 : 5.8;
  const halfH = fontSize * 1.25;
  const leftPad = 10;
  const rightPad = 14;

  const hasLabelBox = new Uint8Array(n);
  const boxLeft = new Float64Array(n);
  const boxRight = new Float64Array(n);
  const boxTop = new Float64Array(n);
  const boxBottom = new Float64Array(n);

  for (let i = 0; i < n; i++) {
    const node = nodes[i];
    const showLabel = n <= 160 || node.highlight;
    hasLabelBox[i] = showLabel ? 1 : 0;
    if (showLabel) {
      const text = formatLabel ? formatLabel(node) : node.label;
      const labelW = Math.min(200, text.length * charW);
      boxLeft[i] = node.x - leftPad;
      boxRight[i] = node.x + 8 + labelW + rightPad;
      boxTop[i] = node.y - halfH;
      boxBottom[i] = node.y + halfH;
    } else {
      boxLeft[i] = node.x - 4;
      boxRight[i] = node.x + 4;
      boxTop[i] = node.y - 4;
      boxBottom[i] = node.y + 4;
    }
  }

  // 1. Pairwise node-center + label-box repulsion
  for (let i = 0; i < n; i++) {
    const a = nodes[i];
    const aL = boxLeft[i];
    const aR = boxRight[i];
    const aT = boxTop[i];
    const aB = boxBottom[i];
    const aCenterX = (aL + aR) * 0.5;
    const aCenterY = (aT + aB) * 0.5;

    for (let j = i + 1; j < n; j++) {
      const b = nodes[j];

      // Radial point repulsion
      let dx = a.x - b.x;
      let dy = a.y - b.y;
      let distSq = dx * dx + dy * dy;
      if (distSq < 1) {
        dx = (Math.random() - 0.5) * 2;
        dy = (Math.random() - 0.5) * 2;
        distSq = dx * dx + dy * dy + 1;
      }

      if (distSq <= 250000) {
        const dist = Math.sqrt(distSq);
        const force = repulsion / (distSq + 64);
        const fx = (dx / dist) * force;
        const fy = (dy / dist) * force;

        a.vx += fx;
        a.vy += fy;
        b.vx -= fx;
        b.vy -= fy;
      }

      // Label bounding-box overlap repulsion (label-vs-label and label-vs-dot)
      if (!hasLabelBox[i] && !hasLabelBox[j]) continue;
      const bL = boxLeft[j];
      const bR = boxRight[j];
      const bT = boxTop[j];
      const bB = boxBottom[j];

      const overlapX = Math.min(aR, bR) - Math.max(aL, bL);
      if (overlapX <= 0) continue;

      const overlapY = Math.min(aB, bB) - Math.max(aT, bT);
      if (overlapY <= 0) continue;

      const bCenterX = (bL + bR) * 0.5;
      const bCenterY = (bT + bB) * 0.5;
      const weightA = hasLabelBox[i] === hasLabelBox[j] ? 0.5 : hasLabelBox[i] ? 0.25 : 0.75;
      const weightB = 1 - weightA;

      // Push apart along the axis of least penetration (with slight vertical preference for wide labels)
      if (overlapY < overlapX * 0.75) {
        const signY = aCenterY >= bCenterY ? 1 : -1;
        const pushY = overlapY * config.labelRepulsion * 2 * signY;
        a.vy += pushY * weightA;
        b.vy -= pushY * weightB;
      } else {
        const signX = aCenterX >= bCenterX ? 1 : -1;
        const pushX = Math.min(18, overlapX) * config.labelRepulsion * 1.4 * signX;
        const signY = aCenterY >= bCenterY ? 1 : -1;
        const pushY = overlapY * config.labelRepulsion * 0.7 * signY;
        a.vx += pushX * weightA;
        a.vy += pushY * weightA;
        b.vx -= pushX * weightB;
        b.vy -= pushY * weightB;
      }
    }
  }

  // 2. Spring attraction along edges
  for (const edge of edges) {
    const src = nodes[edge.sourceId];
    const dst = nodes[edge.targetId];
    if (!src || !dst) continue;

    const dx = dst.x - src.x;
    const dy = dst.y - src.y;
    const dist = Math.hypot(dx, dy) || 1;
    const displacement = dist - config.restLength;
    const force = displacement * config.springStrength;
    const fx = (dx / dist) * force;
    const fy = (dy / dist) * force;

    src.vx += fx;
    src.vy += fy;
    dst.vx -= fx;
    dst.vy -= fy;
  }

  // 3. Center gravity, soft boundary cushion, integration, damping & wall bounce
  const margin = 48;
  const softMargin = 88;
  let totalEnergy = 0;

  for (let i = 0; i < n; i++) {
    const node = nodes[i];
    const labelSpan = Math.max(0, boxRight[i] - node.x);
    const rightLimit = Math.max(margin + 40, width - Math.min(130, margin + labelSpan * 0.45));
    const softRight = Math.max(softMargin + 20, rightLimit - 36);

    node.vx += (cx - node.x) * config.gravity;
    node.vy += (cy - node.y) * config.gravity;

    // Soft inward cushion before hitting the hard wall so outer nodes stay organic
    if (node.x < softMargin) node.vx += (softMargin - node.x) * 0.04;
    else if (node.x > softRight) node.vx -= (node.x - softRight) * 0.04;
    if (node.y < softMargin) node.vy += (softMargin - node.y) * 0.04;
    else if (node.y > height - softMargin) node.vy -= (node.y - (height - softMargin)) * 0.04;

    node.vx *= config.damping;
    node.vy *= config.damping;

    const speed = Math.hypot(node.vx, node.vy);
    if (speed > 12) {
      node.vx = (node.vx / speed) * 12;
      node.vy = (node.vy / speed) * 12;
    }

    node.x += node.vx;
    node.y += node.vy;

    if (node.x < margin) {
      node.x = margin;
      node.vx = Math.abs(node.vx) * config.bounce;
    } else if (node.x > rightLimit) {
      node.x = rightLimit;
      node.vx = -Math.abs(node.vx) * config.bounce;
    }

    if (node.y < margin) {
      node.y = margin;
      node.vy = Math.abs(node.vy) * config.bounce;
    } else if (node.y > height - margin) {
      node.y = height - margin;
      node.vy = -Math.abs(node.vy) * config.bounce;
    }

    node.targetX = node.x;
    node.targetY = node.y;
    node.angle += (0 - node.angle) * 0.2;

    totalEnergy += node.vx * node.vx + node.vy * node.vy;
  }

  return totalEnergy / n > 0.015;
}
