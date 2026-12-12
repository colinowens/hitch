import type { HitchNode } from '../types';

export interface GeoLabelPlacement {
  node: HitchNode;
  text: string;
  /** Label anchor X in world coordinates */
  lx: number;
  /** Label anchor Y in world coordinates */
  ly: number;
  /** Text alignment relative to (lx, ly) */
  align: 'left' | 'right';
  /** Leader line endpoint near the label */
  lineX: number;
  lineY: number;
}

export function hasGeoCoordinates(
  nodes: HitchNode[],
  latKey = 'lat',
  lonKey = 'lon',
): boolean {
  let count = 0;
  for (const n of nodes) {
    if (
      typeof n.attributes[latKey] === 'number' &&
      typeof n.attributes[lonKey] === 'number'
    ) {
      count++;
      if (count >= 2) return true;
    }
  }
  return false;
}

export function computeGeoLabelPlacements(
  labeledNodes: HitchNode[],
  allNodes: HitchNode[],
  getText: (node: HitchNode) => string,
  fontSize: number,
): GeoLabelPlacement[] {
  if (labeledNodes.length === 0) return [];

  // Compute centroid of all nodes so labels fan outward naturally
  let cx = 0;
  let cy = 0;
  for (const n of allNodes) {
    cx += n.x;
    cy += n.y;
  }
  if (allNodes.length > 0) {
    cx /= allNodes.length;
    cy /= allNodes.length;
  }

  const charW = fontSize * 0.54;
  const boxH = fontSize * 1.25;
  const padX = fontSize * 0.35;
  const padY = fontSize * 0.2;

  interface Box {
    node: HitchNode;
    text: string;
    x: number; // box center X
    y: number; // box center Y
    idealX: number;
    idealY: number;
    w: number;
    h: number;
  }

  const boxes: Box[] = labeledNodes.map((node) => {
    const text = getText(node);
    const w = Math.max(fontSize * 2, text.length * charW + padX * 2);
    const h = boxH + padY * 2;
    const dx = node.x - cx;
    const dy = node.y - cy;
    const dist = Math.hypot(dx, dy) || 1;
    const offsetDist = fontSize * 1.15;
    const idealX = node.x + (dx / dist) * (offsetDist + w * 0.45);
    const idealY = node.y + (dy / dist) * offsetDist;
    return {
      node,
      text,
      x: idealX,
      y: idealY,
      idealX,
      idealY,
      w,
      h,
    };
  });

  // Deterministic iterative AABB overlap resolution
  const iterations = 70;
  for (let iter = 0; iter < iterations; iter++) {
    // 1. Gentle spring pull toward ideal stop-adjacent offset (skip on final 12 passes so overlaps stay resolved)
    if (iter < iterations - 12) {
      for (const box of boxes) {
        box.x += (box.idealX - box.x) * 0.08;
        box.y += (box.idealY - box.y) * 0.08;
      }
    }

    // 2. Keep labels from sitting directly on top of any stop dot
    const stopPad = fontSize * 0.95;
    for (const box of boxes) {
      for (const stop of allNodes) {
        const dx = box.x - stop.x;
        const dy = box.y - stop.y;
        const halfW = box.w * 0.5 + stopPad;
        const halfH = box.h * 0.5 + stopPad;
        if (Math.abs(dx) < halfW && Math.abs(dy) < halfH) {
          const overlapX = halfW - Math.abs(dx);
          const overlapY = halfH - Math.abs(dy);
          if (overlapX < overlapY) {
            box.x += overlapX * 0.65 * (dx >= 0 ? 1 : -1);
          } else {
            box.y += overlapY * 0.65 * (dy >= 0 ? 1 : -1);
          }
        }
      }
    }

    // 3. Label-to-label AABB repulsion
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i];
        const b = boxes[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const overlapX = (a.w + b.w) * 0.5 - Math.abs(dx);
        const overlapY = (a.h + b.h) * 0.5 - Math.abs(dy);

        if (overlapX > 0 && overlapY > 0) {
          if (overlapX < overlapY) {
            const push = overlapX * 0.52 * (dx >= 0 ? 1 : -1);
            a.x -= push;
            b.x += push;
          } else {
            const push = overlapY * 0.55 * (dy >= 0 ? 1 : -1 || -1);
            a.y -= push;
            b.y += push;
          }
        }
      }
    }
  }

  return boxes.map((box) => {
    const isRightOfStop = box.x >= box.node.x;
    const align: 'left' | 'right' = isRightOfStop ? 'left' : 'right';
    const textHalfW = box.w * 0.5 - padX;
    const lx = isRightOfStop ? box.x - textHalfW : box.x + textHalfW;
    const ly = box.y;
    const lineX = isRightOfStop ? lx - 3 : lx + 3;
    const lineY = ly;

    return {
      node: box.node,
      text: box.text,
      lx,
      ly,
      align,
      lineX,
      lineY,
    };
  });
}

function hasLabelOverlap(
  placements: GeoLabelPlacement[],
  fontSize: number,
): boolean {
  const charW = fontSize * 0.54;
  const halfH = fontSize * 0.62;
  for (let i = 0; i < placements.length; i++) {
    const a = placements[i];
    const aW = Math.max(fontSize * 2, a.text.length * charW);
    const aL = a.align === 'left' ? a.lx : a.lx - aW;
    const aR = a.align === 'left' ? a.lx + aW : a.lx;

    for (let j = i + 1; j < placements.length; j++) {
      const b = placements[j];
      const bW = Math.max(fontSize * 2, b.text.length * charW);
      const bL = b.align === 'left' ? b.lx : b.lx - bW;
      const bR = b.align === 'left' ? b.lx + bW : b.lx;

      const overlapX = Math.min(aR, bR) - Math.max(aL, bL);
      const overlapY = Math.min(a.ly + halfH, b.ly + halfH) - Math.max(a.ly - halfH, b.ly - halfH);
      if (overlapX > 0.5 && overlapY > 0.5) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Progressively steps font size down from maxFontSize to minFontSize until
 * placed geo labels fit without overlapping (or reaches the legibility floor).
 */
export function fitGeoLabelPlacements(
  labeledNodes: HitchNode[],
  allNodes: HitchNode[],
  getText: (node: HitchNode) => string,
  maxFontSize: number,
  minFontSize: number,
): { fontSize: number; placements: GeoLabelPlacement[] } {
  const steps = 4;
  let lastPlacements: GeoLabelPlacement[] = [];
  let lastSize = maxFontSize;

  for (let s = 0; s <= steps; s++) {
    const t = steps > 0 ? s / steps : 1;
    const candidate = maxFontSize - (maxFontSize - minFontSize) * t;
    const placements = computeGeoLabelPlacements(labeledNodes, allNodes, getText, candidate);
    lastPlacements = placements;
    lastSize = candidate;
    if (!hasLabelOverlap(placements, candidate)) {
      return { fontSize: candidate, placements };
    }
  }

  return { fontSize: lastSize, placements: lastPlacements };
}
