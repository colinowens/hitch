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
    const offsetDist = fontSize * 0.9;
    const idealX = node.x + (dx / dist) * (offsetDist + w * 0.42);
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
    // 1. Gentle spring pull toward ideal stop-adjacent offset (skip on final 10 passes so overlaps stay resolved)
    if (iter < iterations - 10) {
      for (const box of boxes) {
        box.x += (box.idealX - box.x) * 0.08;
        box.y += (box.idealY - box.y) * 0.08;
      }
    }

    // 2. Keep labels from sitting directly on top of any stop dot
    const stopPad = fontSize * 0.55;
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
            box.x += overlapX * 0.45 * (dx >= 0 ? 1 : -1);
          } else {
            box.y += overlapY * 0.45 * (dy >= 0 ? 1 : -1);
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
