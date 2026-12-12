import { fitGeoLabelPlacements } from '../layout/geoLabels';
import { computePlotBounds } from '../layout/layouts';
import type { AppState, HighlightFilter, HitchNode } from '../types';

export function isNodeVisible(node: HitchNode, filter: HighlightFilter): boolean {
  if (filter === 'highlighted') return node.highlight;
  if (filter === 'others') return !node.highlight;
  return true;
}

const FONT_FAMILY =
  '"AGaramondPro-Bold", "EB Garamond", "Cormorant Garamond", Garamond, Georgia, serif';

export function getHighlightedSet(state: AppState): Set<number> | null {
  const focusId = state.selectedId ?? state.hoveredId;
  if (focusId === null) return null;

  const focusNode = state.graph.nodes[focusId];
  if (!focusNode) return null;

  const set = new Set<number>([focusId]);
  for (const sid of focusNode.sourceIds) set.add(sid);
  for (const tid of focusNode.targetIds) set.add(tid);
  return set;
}

export function getSearchMatches(state: AppState): Set<number> | null {
  const q = state.searchQuery.trim().toLowerCase();
  if (!q) return null;
  const matches = new Set<number>();
  for (const node of state.graph.nodes) {
    if (node.label.toLowerCase().includes(q) || node.key.toLowerCase().includes(q)) {
      matches.add(node.id);
    }
  }
  return matches;
}

function isDarkMode(): boolean {
  const attr = document.documentElement.getAttribute('data-theme');
  if (attr === 'dark') return true;
  if (attr === 'light') return false;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
}

function drawPlotAxes(
  ctx: CanvasRenderingContext2D,
  state: AppState,
  dark: boolean,
): void {
  const { width, height, graph, sortId } = state;
  const marginX = 96;
  const marginY = 80;
  const activeSort = graph.schema.sortKeys.find((s) => s.id === sortId);
  const bounds = computePlotBounds(graph.nodes, graph.schema, activeSort);

  ctx.save();
  ctx.strokeStyle = dark ? 'rgba(255, 255, 255, 0.18)' : 'rgba(0, 0, 0, 0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(marginX, marginY);
  ctx.lineTo(marginX, height - marginY);
  ctx.lineTo(width - marginX, height - marginY);
  ctx.stroke();

  ctx.fillStyle = dark ? 'rgba(255, 255, 255, 0.55)' : 'rgba(0, 0, 0, 0.45)';
  ctx.font = '11px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(
    `${bounds.xLabel} (1 – ${bounds.xMax})`,
    marginX,
    height - marginY + 24,
  );
  ctx.fillText(
    `${bounds.yLabel} (${bounds.yMin} – ${bounds.yMax})`,
    marginX,
    marginY - 14,
  );
  ctx.restore();
}

export function renderCanvas(
  ctx: CanvasRenderingContext2D,
  state: AppState,
  orderedNodes: HitchNode[],
  dpr: number,
): void {
  const { width, height, viewport, layout, shape, graph } = state;
  const { nodes, edges, schema } = graph;

  const dark = isDarkMode();
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = dark ? '#000000' : '#ffffff';
  ctx.fillRect(0, 0, width, height);

  ctx.translate(viewport.offsetX, viewport.offsetY);
  ctx.scale(viewport.scale, viewport.scale);

  if (layout === 'plot') {
    drawPlotAxes(ctx, state, dark);
  }

  const highlighted = getHighlightedSet(state);
  const searchMatches = getSearchMatches(state);
  const focusId = state.selectedId ?? state.hoveredId;
  const cx = width / 2;
  const cy = height / 2;

  // 1. Edges
  for (const edge of edges) {
    const src = nodes[edge.sourceId];
    const dst = nodes[edge.targetId];
    if (!src || !dst) continue;
    const srcVisible = isNodeVisible(src, state.highlightFilter);
    const dstVisible = isNodeVisible(dst, state.highlightFilter);
    const isGeoFilteredEdge = layout === 'geo' && (!srcVisible || !dstVisible);
    if (!isGeoFilteredEdge && (!srcVisible || !dstVisible)) {
      continue;
    }

    const isFocusedEdge =
      !isGeoFilteredEdge &&
      focusId !== null &&
      (edge.sourceId === focusId || edge.targetId === focusId);

    if (isGeoFilteredEdge) {
      ctx.strokeStyle = dark ? 'rgba(156, 163, 175, 0.28)' : 'rgba(156, 163, 175, 0.38)';
      ctx.globalAlpha = 1;
      ctx.lineWidth = 1.0 / viewport.scale;
    } else if (focusId !== null && !isFocusedEdge) {
      ctx.strokeStyle = edge.color ?? (dark ? 'rgba(255, 59, 48, 0.08)' : 'rgba(220, 38, 38, 0.04)');
      ctx.globalAlpha = edge.color ? 0.14 : 1;
      ctx.lineWidth = 0.4 / viewport.scale;
    } else if (isFocusedEdge) {
      ctx.strokeStyle =
        edge.color ??
        (edge.targetId === focusId
          ? dark ? 'rgba(255, 59, 48, 0.85)' : 'rgba(220, 38, 38, 0.72)'
          : dark ? 'rgba(45, 212, 191, 0.85)' : 'rgba(15, 118, 110, 0.72)');
      ctx.globalAlpha = edge.color ? 0.95 : 1;
      ctx.lineWidth = (edge.color ? 2.2 : 1.35) / viewport.scale;
    } else if (edge.color) {
      ctx.strokeStyle = edge.color;
      ctx.globalAlpha = 0.78;
      ctx.lineWidth = 1.4 / viewport.scale;
    } else {
      ctx.globalAlpha = 1;
      const baseAlpha = nodes.length > 200 ? (dark ? 0.2 : 0.12) : (dark ? 0.3 : 0.22);
      ctx.strokeStyle = dark ? `rgba(255, 59, 48, ${baseAlpha})` : `rgba(220, 38, 38, ${baseAlpha})`;
      ctx.lineWidth = 0.55 / viewport.scale;
    }

    ctx.beginPath();
    ctx.moveTo(dst.x, dst.y);
    if (layout === 'horizon') {
      const arcMidX = (dst.x + src.x) / 2;
      const span = Math.abs(dst.x - src.x);
      const arcY = dst.y - Math.min(280, span * 0.35);
      ctx.quadraticCurveTo(arcMidX, arcY, src.x, src.y);
    } else if (layout === 'plot') {
      const midX = (dst.x + src.x) / 2;
      ctx.lineTo(midX, dst.y);
      ctx.lineTo(midX, src.y);
      ctx.lineTo(src.x, src.y);
    } else if (layout === 'grid') {
      const dx = src.x - dst.x;
      const dy = src.y - dst.y;
      const dist = Math.hypot(dx, dy) || 1;
      const bend = Math.min(64, dist * 0.14);
      const ctrlX = (dst.x + src.x) / 2 - (dy / dist) * bend;
      const ctrlY = (dst.y + src.y) / 2 + (dx / dist) * bend;
      ctx.quadraticCurveTo(ctrlX, ctrlY, src.x, src.y);
    } else if (layout === 'force' || layout === 'geo') {
      ctx.lineTo(src.x, src.y);
    } else {
      ctx.bezierCurveTo(dst.x, dst.y, cx, cy, src.x, src.y);
    }
    ctx.stroke();
  }

  // 2. Nodes & labels (completely agnostic to dataset domain)
  const fontSize = nodes.length > 200 ? 7.5 : 10;
  ctx.font = `${fontSize}px ${FONT_FAMILY}`;
  ctx.textBaseline = 'middle';

  const geoLabeledNodes: HitchNode[] = [];

  const dotScale = viewport.scale > 1 ? 1 / viewport.scale : 1;

  for (const node of orderedNodes) {
    if (!isNodeVisible(node, state.highlightFilter)) continue;
    const isFocused = node.id === focusId;
    const isNeighbor = highlighted?.has(node.id) ?? false;
    const isSearchHit = searchMatches?.has(node.id) ?? false;
    const isDimmed =
      (highlighted !== null && !isNeighbor) || (searchMatches !== null && !isSearchHit);

    const nodeSize = (isFocused ? 6.8 : isNeighbor || isSearchHit ? 4.8 : 3.4) * dotScale;
    ctx.globalAlpha = isDimmed && node.color ? 0.18 : 1;
    ctx.fillStyle = isFocused
      ? (dark ? '#ff3b30' : '#b91c1c')
      : node.color
        ? node.color
        : isDimmed
          ? (dark ? 'rgba(134, 239, 172, 0.22)' : 'rgba(0, 60, 0, 0.16)')
          : (dark ? 'rgb(134, 239, 172)' : 'rgb(0, 60, 0)');

    if (shape === 'circle') {
      ctx.beginPath();
      ctx.arc(node.x, node.y, nodeSize * 0.52, 0, Math.PI * 2);
      ctx.fill();
    } else if (shape === 'rectangle') {
      const side = nodeSize * 1.15;
      ctx.fillRect(node.x - side / 2, node.y - side / 2, side, side);
    } else {
      const scale = (isFocused ? 1.5 : isNeighbor || isSearchHit ? 1.2 : 1) * dotScale;
      const w = 2.4 * scale;
      const h = 4.8 * scale;
      ctx.fillStyle = isDimmed ? 'rgba(195, 16, 130, 0.2)' : '#c31082';
      ctx.fillRect(node.x - w * 1.15, node.y - h * 0.6, w, h);
      ctx.fillRect(node.x + w * 0.15, node.y - h * 0.35, w, h);
    }
    ctx.globalAlpha = 1;

    const showLabel =
      layout === 'radial' ||
      layout === 'horizon' ||
      layout === 'grid' ||
      layout === 'geo' ||
      (layout === 'force' && (nodes.length <= 160 || node.highlight)) ||
      isFocused ||
      isNeighbor ||
      isSearchHit;

    if (!showLabel) continue;

    if (layout === 'geo') {
      geoLabeledNodes.push(node);
      continue;
    }

    ctx.save();
    ctx.translate(node.x, node.y);
    ctx.rotate(node.angle);

    const offsetX = layout === 'radial' ? (node.highlight ? 18 : 10) : 8;
    const alpha = isDimmed ? 0.15 : isFocused || isSearchHit ? 1 : 0.72;
    ctx.fillStyle = node.highlight
      ? (dark ? `rgba(255, 80, 70, ${alpha})` : `rgba(220, 38, 38, ${alpha})`)
      : (dark ? `rgba(243, 244, 246, ${alpha})` : `rgba(17, 24, 39, ${alpha})`);

    const text =
      layout === 'grid'
        ? node.label
        : schema.formatNodeLabel
          ? schema.formatNodeLabel(node)
          : node.label;
    ctx.fillText(text, offsetX, 0);
    ctx.restore();
  }

  if (layout === 'geo' && geoLabeledNodes.length > 0) {
    const maxGeoFont = Math.min(9, 10 / viewport.scale);
    const minGeoFont = Math.min(6.5, 6.5 / Math.max(1, viewport.scale));
    const visibleNodes = nodes.filter((n) => isNodeVisible(n, state.highlightFilter));
    const { fontSize: geoFontSize, placements } = fitGeoLabelPlacements(
      geoLabeledNodes,
      visibleNodes,
      (n) => (schema.formatNodeLabel ? schema.formatNodeLabel(n) : n.label),
      maxGeoFont,
      minGeoFont,
    );

    ctx.save();
    ctx.font = `${geoFontSize}px ${FONT_FAMILY}`;
    for (const p of placements) {
      const isFocused = p.node.id === focusId;
      const isNeighbor = highlighted?.has(p.node.id) ?? false;
      const isSearchHit = searchMatches?.has(p.node.id) ?? false;
      const isDimmed =
        (highlighted !== null && !isNeighbor) || (searchMatches !== null && !isSearchHit);

      const alpha = isDimmed ? 0.15 : isFocused || isSearchHit ? 1 : 0.85;
      ctx.fillStyle = p.node.highlight
        ? (dark ? `rgba(255, 255, 255, ${alpha})` : `rgba(17, 24, 39, ${alpha})`)
        : (dark ? `rgba(156, 163, 175, ${alpha})` : `rgba(55, 65, 81, ${alpha})`);
      ctx.textAlign = p.align;
      ctx.fillText(p.text, p.lx, p.ly);
    }
    ctx.restore();
  }

  ctx.restore();
}
