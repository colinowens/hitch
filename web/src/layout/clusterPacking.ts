import type { HitchNode } from '../types';

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

interface PackedCircle {
  x: number;
  y: number;
  r: number;
}

/**
 * Deterministically packs circles of varying radii without overlap to fill a
 * target aspect ratio (e.g., widescreen viewport), then recenters at (0, 0).
 */
function packCircles(
  radii: number[],
  padding: number,
  aspect = 1,
): { circles: PackedCircle[]; radius: number; width: number; height: number } {
  const n = radii.length;
  if (n === 0) return { circles: [], radius: 0, width: 0, height: 0 };

  // Pack largest circles first for tighter, more balanced clusters
  const indices = radii.map((_, i) => i).sort((a, b) => radii[b] - radii[a]);
  const placed: PackedCircle[] = new Array(n);

  const firstIdx = indices[0];
  placed[firstIdx] = { x: 0, y: 0, r: radii[firstIdx] };

  const numRays = 28;

  for (let step = 1; step < n; step++) {
    const idx = indices[step];
    const r = radii[idx];

    let bestX = 0;
    let bestY = 0;
    let bestScore = Infinity;

    const baseAngle = step * GOLDEN_ANGLE;
    for (let k = 0; k < numRays; k++) {
      const angle = baseAngle + (k * Math.PI * 2) / numRays;
      const ux = Math.cos(angle);
      const uy = Math.sin(angle);

      // Push outward along ray until clear of all previously placed circles
      let dist = 0;
      for (let pass = 0; pass < step + 2; pass++) {
        let pushed = false;
        for (let prev = 0; prev < step; prev++) {
          const p = placed[indices[prev]];
          const minDist = r + p.r + padding;
          const cx = ux * dist;
          const cy = uy * dist;
          const dx = cx - p.x;
          const dy = cy - p.y;
          if (dx * dx + dy * dy < minDist * minDist - 1e-3) {
            const proj = p.x * ux + p.y * uy;
            const perpSq = p.x * p.x + p.y * p.y - proj * proj;
            const exitDist = proj + Math.sqrt(Math.max(0, minDist * minDist - perpSq)) + 0.5;
            if (exitDist > dist) {
              dist = exitDist;
              pushed = true;
            }
          }
        }
        if (!pushed) break;
      }

      const cx = ux * dist;
      const cy = uy * dist;

      // Score by how well this placement stays within the target aspect rectangle
      let minX = cx - r;
      let maxX = cx + r;
      let minY = cy - r;
      let maxY = cy + r;
      for (let prev = 0; prev < step; prev++) {
        const p = placed[indices[prev]];
        minX = Math.min(minX, p.x - p.r);
        maxX = Math.max(maxX, p.x + p.r);
        minY = Math.min(minY, p.y - p.r);
        maxY = Math.max(maxY, p.y + p.r);
      }
      const boxW = maxX - minX;
      const boxH = maxY - minY;
      const boxScore = Math.max(boxW / aspect, boxH) + 0.12 * Math.hypot(cx / aspect, cy);

      if (boxScore < bestScore) {
        bestScore = boxScore;
        bestX = cx;
        bestY = cy;
      }
    }

    placed[idx] = { x: bestX, y: bestY, r };
  }

  // Recenter around bounding box center
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const c of placed) {
    minX = Math.min(minX, c.x - c.r);
    maxX = Math.max(maxX, c.x + c.r);
    minY = Math.min(minY, c.y - c.r);
    maxY = Math.max(maxY, c.y + c.r);
  }
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  let enclosingR = 0;
  for (const c of placed) {
    c.x -= cx;
    c.y -= cy;
    enclosingR = Math.max(enclosingR, Math.hypot(c.x, c.y) + c.r);
  }

  return {
    circles: placed,
    radius: enclosingR,
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
  };
}

/**
 * Deterministic label propagation on an adjacency map.
 */
function detectCommunities(
  itemIds: number[],
  neighbors: Map<number, Array<{ id: number; weight: number }>>,
  passes: number,
): number[][] {
  const label = new Map<number, number>();
  for (const id of itemIds) label.set(id, id);

  for (let pass = 0; pass < passes; pass++) {
    let changed = false;
    for (const id of itemIds) {
      const nbrs = neighbors.get(id);
      if (!nbrs || nbrs.length === 0) continue;

      const scores = new Map<number, number>();
      for (const { id: nbrId, weight } of nbrs) {
        const l = label.get(nbrId)!;
        scores.set(l, (scores.get(l) ?? 0) + weight);
      }

      let bestLabel = label.get(id)!;
      let bestScore = -1;
      for (const [candLabel, score] of scores.entries()) {
        if (score > bestScore || (score === bestScore && candLabel < bestLabel)) {
          bestScore = score;
          bestLabel = candLabel;
        }
      }

      if (bestLabel !== label.get(id)) {
        label.set(id, bestLabel);
        changed = true;
      }
    }
    if (!changed) break;
  }

  const groups = new Map<number, number[]>();
  for (const id of itemIds) {
    const l = label.get(id)!;
    if (!groups.has(l)) groups.set(l, []);
    groups.get(l)!.push(id);
  }
  return Array.from(groups.values());
}

/**
 * Pre-distributes nodes into balanced, aspect-aware community constellations
 * before Force physics begins, reducing initial spring bounce and improving visibility.
 */
export function distributeForForce(
  orderedNodes: HitchNode[],
  width: number,
  height: number,
): void {
  const count = orderedNodes.length;
  if (count === 0) return;

  const orderIndex = new Map<number, number>();
  orderedNodes.forEach((n, idx) => orderIndex.set(n.id, idx));

  const nodeById = new Map<number, HitchNode>();
  for (const n of orderedNodes) nodeById.set(n.id, n);

  // Build undirected weighted adjacency for community detection
  const adj = new Map<number, Array<{ id: number; weight: number }>>();
  for (const n of orderedNodes) {
    const map = new Map<number, number>();
    for (const sid of n.sourceIds) {
      if (sid !== n.id && nodeById.has(sid)) map.set(sid, (map.get(sid) ?? 0) + 1);
    }
    for (const tid of n.targetIds) {
      if (tid !== n.id && nodeById.has(tid)) map.set(tid, (map.get(tid) ?? 0) + 1);
    }
    adj.set(
      n.id,
      Array.from(map.entries()).map(([id, weight]) => ({ id, weight })),
    );
  }

  // Level 1: leaf communities
  const rawLeaves = detectCommunities(
    orderedNodes.map((n) => n.id),
    adj,
    12,
  );

  // Split oversized clusters so sub-clusters stay balanced & airy
  const maxLeafSize = 13;
  const leafClusters: number[][] = [];
  for (const group of rawLeaves) {
    if (group.length <= maxLeafSize) {
      leafClusters.push(group);
    } else {
      const sorted = [...group].sort((a, b) => {
        const na = nodeById.get(a)!;
        const nb = nodeById.get(b)!;
        const degDiff =
          nb.sourceIds.length + nb.targetIds.length - (na.sourceIds.length + na.targetIds.length);
        return degDiff !== 0 ? degDiff : (orderIndex.get(a) ?? 0) - (orderIndex.get(b) ?? 0);
      });
      const chunks = Math.ceil(sorted.length / maxLeafSize);
      const chunkSize = Math.ceil(sorted.length / chunks);
      for (let i = 0; i < sorted.length; i += chunkSize) {
        leafClusters.push(sorted.slice(i, i + chunkSize));
      }
    }
  }

  // Map node -> leafCluster index
  const nodeToLeaf = new Map<number, number>();
  leafClusters.forEach((leaf, li) => {
    for (const nid of leaf) nodeToLeaf.set(nid, li);
  });

  // Level 2: macro-clusters ("clusters of clusters")
  const leafAdj = new Map<number, Array<{ id: number; weight: number }>>();
  for (let li = 0; li < leafClusters.length; li++) {
    const weights = new Map<number, number>();
    for (const nid of leafClusters[li]) {
      for (const { id: nbrId, weight } of adj.get(nid) ?? []) {
        const nbrLeaf = nodeToLeaf.get(nbrId);
        if (nbrLeaf !== undefined && nbrLeaf !== li) {
          weights.set(nbrLeaf, (weights.get(nbrLeaf) ?? 0) + weight);
        }
      }
    }
    leafAdj.set(
      li,
      Array.from(weights.entries()).map(([id, weight]) => ({ id, weight })),
    );
  }

  const rawMacros = detectCommunities(
    leafClusters.map((_, li) => li),
    leafAdj,
    8,
  );

  // Split oversized macro-clusters so the graph blooms into balanced constellations
  const maxMacroLeaves = 5;
  const macroGroups: number[][] = [];
  for (const mGroup of rawMacros) {
    if (mGroup.length <= maxMacroLeaves) {
      macroGroups.push(mGroup);
    } else {
      const sorted = [...mGroup].sort((a, b) => leafClusters[b].length - leafClusters[a].length);
      const chunks = Math.ceil(sorted.length / maxMacroLeaves);
      const chunkSize = Math.ceil(sorted.length / chunks);
      for (let i = 0; i < sorted.length; i += chunkSize) {
        macroGroups.push(sorted.slice(i, i + chunkSize));
      }
    }
  }

  // Arrange nodes inside each leaf cluster via golden-angle Vogel spiral
  const nodeSpacing = count > 200 ? 25 : 29;
  const leafLocalPos = new Map<number, Array<{ node: HitchNode; dx: number; dy: number }>>();
  const leafRadii: number[] = new Array(leafClusters.length);

  for (let li = 0; li < leafClusters.length; li++) {
    const leaf = leafClusters[li];
    const sorted = [...leaf].sort((a, b) => {
      const na = nodeById.get(a)!;
      const nb = nodeById.get(b)!;
      const degDiff =
        nb.sourceIds.length + nb.targetIds.length - (na.sourceIds.length + na.targetIds.length);
      return degDiff !== 0 ? degDiff : (orderIndex.get(a) ?? 0) - (orderIndex.get(b) ?? 0);
    });

    const items: Array<{ node: HitchNode; dx: number; dy: number }> = [];
    let maxR = 0;
    sorted.forEach((nid, k) => {
      const r = leaf.length === 1 ? 0 : nodeSpacing * Math.sqrt(k + 0.45);
      const theta = k * GOLDEN_ANGLE;
      const dx = Math.cos(theta) * r;
      const dy = Math.sin(theta) * r;
      items.push({ node: nodeById.get(nid)!, dx, dy });
      maxR = Math.max(maxR, r);
    });

    leafLocalPos.set(li, items);
    leafRadii[li] = maxR + nodeSpacing * 1.25;
  }

  // Pack leaf clusters inside each macro-cluster with generous breathing room
  const macroPacked = macroGroups.map((leafIndices) => {
    const radii = leafIndices.map((li) => leafRadii[li]);
    const packed = packCircles(radii, 48, 1.2);
    return { leafIndices, packed };
  });

  // Pack macro-clusters onto the canvas using viewport aspect ratio
  const marginX = 96;
  const marginY = 56;
  const availW = Math.max(200, width - marginX * 2);
  const availH = Math.max(200, height - marginY * 2);
  const viewportAspect = Math.max(1, Math.min(2.2, availW / availH));

  const macroRadii = macroPacked.map((m) => m.packed.radius);
  const topPacked = packCircles(macroRadii, 72, viewportAspect);

  const scale = Math.min(availW / topPacked.width, availH / topPacked.height, 1.45);
  const cx = width / 2;
  const cy = height / 2;

  macroPacked.forEach((macro, mi) => {
    const macroCircle = topPacked.circles[mi];
    macro.leafIndices.forEach((li, localIdx) => {
      const leafCircle = macro.packed.circles[localIdx];
      const worldLeafX = cx + (macroCircle.x + leafCircle.x) * scale;
      const worldLeafY = cy + (macroCircle.y + leafCircle.y) * scale;

      for (const item of leafLocalPos.get(li) ?? []) {
        const px = worldLeafX + item.dx * scale;
        const py = worldLeafY + item.dy * scale;
        item.node.x = px;
        item.node.y = py;
        item.node.vx = 0;
        item.node.vy = 0;
        item.node.angle = 0;
        item.node.targetX = px;
        item.node.targetY = py;
        item.node.targetAngle = 0;
        item.node.labelAlign = 'LEFT';
      }
    });
  });
}
