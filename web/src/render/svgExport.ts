import { fitGeoLabelPlacements } from '../layout/geoLabels';
import { computePlotBounds } from '../layout/layouts';
import { getHighlightedSet, getSearchMatches, isNodeVisible } from './canvas';
import type { AppState, HitchNode } from '../types';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export interface SvgExportOptions {
  includeInspector?: boolean;
}

export function buildSvgDocument(
  state: AppState,
  orderedNodes: HitchNode[],
  options: SvgExportOptions = {},
): string {
  const { width, height, layout, shape, graph, sortId } = state;
  const { nodes, edges, schema } = graph;
  const cx = width / 2;
  const cy = height / 2;

  const highlighted = getHighlightedSet(state);
  const searchMatches = getSearchMatches(state);
  const focusId = state.selectedId ?? state.hoveredId;

  const axisElements: string[] = [];
  if (layout === 'plot') {
    const marginX = 96;
    const marginY = 80;
    const activeSort = schema.sortKeys.find((s) => s.id === sortId);
    const bounds = computePlotBounds(nodes, schema, activeSort);
    axisElements.push(
      `<polyline points="${marginX},${marginY} ${marginX},${height - marginY} ${width - marginX},${height - marginY}" fill="none" stroke="rgba(0,0,0,0.16)" stroke-width="1" />`,
      `<text x="${marginX}" y="${height - marginY + 24}" fill="rgba(0,0,0,0.5)" font-family="sans-serif" font-size="11">${escapeXml(bounds.xLabel)} (1 – ${bounds.xMax})</text>`,
      `<text x="${marginX}" y="${marginY - 14}" fill="rgba(0,0,0,0.5)" font-family="sans-serif" font-size="11">${escapeXml(bounds.yLabel)} (${bounds.yMin} – ${bounds.yMax})</text>`,
    );
  }

  const edgePaths: string[] = [];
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

    let stroke = edge.color ?? `rgba(220,38,38,${nodes.length > 200 ? 0.14 : 0.22})`;
    let strokeWidth = edge.color ? '1.4' : '0.6';
    let strokeOpacity = edge.color ? '0.78' : '1';
    if (isGeoFilteredEdge) {
      stroke = '#9ca3af';
      strokeWidth = '1.0';
      strokeOpacity = '0.38';
    } else if (focusId !== null && !isFocusedEdge) {
      stroke = edge.color ?? 'rgba(220,38,38,0.045)';
      strokeWidth = '0.45';
      strokeOpacity = edge.color ? '0.14' : '1';
    } else if (isFocusedEdge) {
      stroke =
        edge.color ??
        (edge.targetId === focusId ? 'rgba(220,38,38,0.78)' : 'rgba(15,118,110,0.78)');
      strokeWidth = edge.color ? '2.2' : '1.4';
      strokeOpacity = edge.color ? '0.95' : '1';
    }

    let d = '';
    if (layout === 'horizon') {
      const arcMidX = (dst.x + src.x) / 2;
      const span = Math.abs(dst.x - src.x);
      const arcY = dst.y - Math.min(280, span * 0.35);
      d = `M ${dst.x.toFixed(2)} ${dst.y.toFixed(2)} Q ${arcMidX.toFixed(2)} ${arcY.toFixed(2)} ${src.x.toFixed(2)} ${src.y.toFixed(2)}`;
    } else if (layout === 'plot') {
      const midX = (dst.x + src.x) / 2;
      d = `M ${dst.x.toFixed(2)} ${dst.y.toFixed(2)} L ${midX.toFixed(2)} ${dst.y.toFixed(2)} L ${midX.toFixed(2)} ${src.y.toFixed(2)} L ${src.x.toFixed(2)} ${src.y.toFixed(2)}`;
    } else if (layout === 'grid') {
      const dx = src.x - dst.x;
      const dy = src.y - dst.y;
      const dist = Math.hypot(dx, dy) || 1;
      const bend = Math.min(64, dist * 0.14);
      const ctrlX = (dst.x + src.x) / 2 - (dy / dist) * bend;
      const ctrlY = (dst.y + src.y) / 2 + (dx / dist) * bend;
      d = `M ${dst.x.toFixed(2)} ${dst.y.toFixed(2)} Q ${ctrlX.toFixed(2)} ${ctrlY.toFixed(2)} ${src.x.toFixed(2)} ${src.y.toFixed(2)}`;
    } else if (layout === 'force' || layout === 'geo') {
      d = `M ${dst.x.toFixed(2)} ${dst.y.toFixed(2)} L ${src.x.toFixed(2)} ${src.y.toFixed(2)}`;
    } else {
      d = `M ${dst.x.toFixed(2)} ${dst.y.toFixed(2)} C ${dst.x.toFixed(2)} ${dst.y.toFixed(2)} ${cx.toFixed(2)} ${cy.toFixed(2)} ${src.x.toFixed(2)} ${src.y.toFixed(2)}`;
    }

    edgePaths.push(`<path d="${d}" stroke="${stroke}" stroke-opacity="${strokeOpacity}" stroke-width="${strokeWidth}" />`);
  }

  const fontSize = nodes.length > 200 ? 7.5 : 10;
  const nodeElements: string[] = [];
  const geoLabeledNodes: HitchNode[] = [];

  for (const node of orderedNodes) {
    if (!isNodeVisible(node, state.highlightFilter)) continue;
    const isFocused = node.id === focusId;
    const isNeighbor = highlighted?.has(node.id) ?? false;
    const isSearchHit = searchMatches?.has(node.id) ?? false;
    const isDimmed =
      (highlighted !== null && !isNeighbor) || (searchMatches !== null && !isSearchHit);

    const x = node.x.toFixed(2);
    const y = node.y.toFixed(2);
    const deg = ((node.angle * 180) / Math.PI).toFixed(2);
    const nodeSize = isFocused ? 6.8 : isNeighbor || isSearchHit ? 4.8 : 3.4;

    const glyphOpacity = isDimmed && node.color ? '0.18' : '1';
    const glyphFill = isFocused
      ? '#b91c1c'
      : node.color
        ? node.color
        : isDimmed
          ? 'rgba(0,60,0,0.16)'
          : 'rgb(0,60,0)';

    if (shape === 'circle') {
      nodeElements.push(
        `<circle cx="${x}" cy="${y}" r="${(nodeSize * 0.52).toFixed(2)}" fill="${glyphFill}" fill-opacity="${glyphOpacity}" />`,
      );
    } else if (shape === 'rectangle') {
      const side = nodeSize * 1.15;
      nodeElements.push(
        `<rect x="${(node.x - side / 2).toFixed(2)}" y="${(node.y - side / 2).toFixed(2)}" width="${side.toFixed(2)}" height="${side.toFixed(2)}" fill="${glyphFill}" fill-opacity="${glyphOpacity}" />`,
      );
    } else {
      const scale = isFocused ? 1.5 : isNeighbor || isSearchHit ? 1.2 : 1;
      const w = 2.4 * scale;
      const h = 4.8 * scale;
      const svgFill = isDimmed ? 'rgba(195,16,130,0.2)' : '#c31082';
      nodeElements.push(
        `<g transform="translate(${x}, ${y})"><rect x="${(-w * 1.15).toFixed(2)}" y="${(-h * 0.6).toFixed(2)}" width="${w.toFixed(2)}" height="${h.toFixed(2)}" fill="${svgFill}" /><rect x="${(w * 0.15).toFixed(2)}" y="${(-h * 0.35).toFixed(2)}" width="${w.toFixed(2)}" height="${h.toFixed(2)}" fill="${svgFill}" /></g>`,
      );
    }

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

    const offsetX = layout === 'radial' ? (node.highlight ? 18 : 10) : 8;
    const alpha = isDimmed ? 0.15 : isFocused || isSearchHit ? 1 : 0.78;
    const labelFill = node.highlight
      ? `rgba(220,38,38,${alpha})`
      : `rgba(17,24,39,${alpha})`;
    const text =
      layout === 'grid'
        ? node.label
        : schema.formatNodeLabel
          ? schema.formatNodeLabel(node)
          : node.label;
    const fontWeight = isFocused ? ' font-weight="700"' : '';

    nodeElements.push(
      `<text transform="translate(${x}, ${y}) rotate(${deg})" x="${offsetX}" y="0" dominant-baseline="central" fill="${labelFill}" font-size="${fontSize}"${fontWeight}>${escapeXml(text)}</text>`,
    );
  }

  if (layout === 'geo' && geoLabeledNodes.length > 0) {
    const visibleNodes = nodes.filter((n) => isNodeVisible(n, state.highlightFilter));
    const { fontSize: geoFontSize, placements } = fitGeoLabelPlacements(
      geoLabeledNodes,
      visibleNodes,
      (n) => (schema.formatNodeLabel ? schema.formatNodeLabel(n) : n.label),
      9,
      6.5,
    );
    for (const p of placements) {
      const isFocused = p.node.id === focusId;
      const isNeighbor = highlighted?.has(p.node.id) ?? false;
      const isSearchHit = searchMatches?.has(p.node.id) ?? false;
      const isDimmed =
        (highlighted !== null && !isNeighbor) || (searchMatches !== null && !isSearchHit);
      const alpha = isDimmed ? 0.15 : isFocused || isSearchHit ? 1 : 0.85;
      const labelFill = p.node.highlight
        ? `rgba(17,24,39,${alpha})`
        : `rgba(55,65,81,${alpha})`;
      const anchor = p.align === 'left' ? 'start' : 'end';
      const fontWeight = isFocused ? ' font-weight="700"' : '';

      nodeElements.push(
        `<text x="${p.lx.toFixed(2)}" y="${p.ly.toFixed(2)}" text-anchor="${anchor}" dominant-baseline="central" fill="${labelFill}" font-size="${geoFontSize}"${fontWeight}>${escapeXml(p.text)}</text>`,
      );
    }
  }

  let inspectorSvg = '';
  if (options.includeInspector && focusId !== null && nodes[focusId]) {
    const focus = nodes[focusId];
    const metaText = schema.formatNodeMeta ? schema.formatNodeMeta(focus) : '';
    const inNames = focus.sourceIds.map((id) => nodes[id]?.label).filter(Boolean) as string[];
    const outNames = focus.targetIds.map((id) => nodes[id]?.label).filter(Boolean) as string[];

    const lines: Array<{ text: string; kind: 'title' | 'meta' | 'heading' | 'item' }> = [
      { text: focus.label, kind: 'title' },
    ];
    if (metaText) lines.push({ text: metaText, kind: 'meta' });
    lines.push({
      text: `${schema.sourceRelationLabel.toUpperCase()} (${inNames.length})`,
      kind: 'heading',
    });
    for (const name of inNames) lines.push({ text: name, kind: 'item' });
    lines.push({
      text: `${schema.targetRelationLabel.toUpperCase()} (${outNames.length})`,
      kind: 'heading',
    });
    for (const name of outNames) lines.push({ text: name, kind: 'item' });

    const cardW = 264;
    const padX = 16;
    let cursorY = 26;
    const textEls: string[] = [];

    for (const line of lines) {
      if (line.kind === 'title') {
        textEls.push(
          `<text x="${padX}" y="${cursorY}" font-family="Garamond, Georgia, serif" font-size="18" font-weight="700" fill="#111827">${escapeXml(line.text)}</text>`,
        );
        cursorY += 18;
      } else if (line.kind === 'meta') {
        textEls.push(
          `<text x="${padX}" y="${cursorY}" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif" font-size="11.5" font-weight="600" fill="${focus.highlight ? '#b91c1c' : '#6b7280'}">${escapeXml(line.text)}</text>`,
        );
        cursorY += 20;
      } else if (line.kind === 'heading') {
        cursorY += 6;
        textEls.push(
          `<text x="${padX}" y="${cursorY}" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif" font-size="10.5" font-weight="600" letter-spacing="0.5" fill="#6b7280">${escapeXml(line.text)}</text>`,
        );
        cursorY += 16;
      } else {
        textEls.push(
          `<text x="${padX + 8}" y="${cursorY}" font-family="-apple-system, BlinkMacSystemFont, Inter, sans-serif" font-size="11.5" fill="#111827" text-decoration="underline" text-decoration-color="#e5e7eb">• ${escapeXml(line.text)}</text>`,
        );
        cursorY += 16;
      }
    }

    const cardH = cursorY + 10;
    const cardX = width - cardW - 20;
    const cardY = height - cardH - 20;

    inspectorSvg = `
  <g transform="translate(${cardX}, ${cardY})">
    <rect width="${cardW}" height="${cardH}" rx="10" fill="rgba(255,255,255,0.96)" stroke="#e5e7eb" stroke-width="1" />
    ${textEls.join('\n    ')}
  </g>`;
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
  <rect width="100%" height="100%" fill="#ffffff" />
  ${axisElements.join('\n  ')}
  <g fill="none">
    ${edgePaths.join('\n    ')}
  </g>
  <g font-family="Garamond, Georgia, serif">
    ${nodeElements.join('\n    ')}
  </g>${inspectorSvg}
</svg>
`;
}

export function downloadSvg(svgContent: string, filename = 'hitch-graph.svg'): void {
  const blob = new Blob([svgContent], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
