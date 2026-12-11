import type { AppState, HitchNode } from '../types';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildSvgDocument(state: AppState, orderedNodes: HitchNode[]): string {
  const { width, height, layout, shape, graph } = state;
  const { nodes, edges, schema } = graph;
  const cx = width / 2;
  const cy = height / 2;

  const edgePaths: string[] = [];
  for (const edge of edges) {
    const src = nodes[edge.sourceId];
    const dst = nodes[edge.targetId];
    if (!src || !dst) continue;

    if (layout === 'horizon') {
      const arcMidX = (dst.x + src.x) / 2;
      const span = Math.abs(dst.x - src.x);
      const arcY = dst.y - Math.min(280, span * 0.35);
      edgePaths.push(
        `<path d="M ${dst.x.toFixed(2)} ${dst.y.toFixed(2)} Q ${arcMidX.toFixed(2)} ${arcY.toFixed(2)} ${src.x.toFixed(2)} ${src.y.toFixed(2)}" />`,
      );
    } else if (layout === 'plot') {
      const midX = (dst.x + src.x) / 2;
      edgePaths.push(
        `<path d="M ${dst.x.toFixed(2)} ${dst.y.toFixed(2)} L ${midX.toFixed(2)} ${dst.y.toFixed(2)} L ${midX.toFixed(2)} ${src.y.toFixed(2)} L ${src.x.toFixed(2)} ${src.y.toFixed(2)}" />`,
      );
    } else if (layout === 'grid') {
      const dx = src.x - dst.x;
      const dy = src.y - dst.y;
      const dist = Math.hypot(dx, dy) || 1;
      const bend = Math.min(64, dist * 0.14);
      const ctrlX = (dst.x + src.x) / 2 - (dy / dist) * bend;
      const ctrlY = (dst.y + src.y) / 2 + (dx / dist) * bend;
      edgePaths.push(
        `<path d="M ${dst.x.toFixed(2)} ${dst.y.toFixed(2)} Q ${ctrlX.toFixed(2)} ${ctrlY.toFixed(2)} ${src.x.toFixed(2)} ${src.y.toFixed(2)}" />`,
      );
    } else if (layout === 'force') {
      edgePaths.push(
        `<path d="M ${dst.x.toFixed(2)} ${dst.y.toFixed(2)} L ${src.x.toFixed(2)} ${src.y.toFixed(2)}" />`,
      );
    } else {
      edgePaths.push(
        `<path d="M ${dst.x.toFixed(2)} ${dst.y.toFixed(2)} C ${dst.x.toFixed(2)} ${dst.y.toFixed(2)} ${cx.toFixed(2)} ${cy.toFixed(2)} ${src.x.toFixed(2)} ${src.y.toFixed(2)}" />`,
      );
    }
  }

  const fontSize = nodes.length > 200 ? 7.5 : 10;
  const nodeElements: string[] = [];

  for (const node of orderedNodes) {
    const x = node.x.toFixed(2);
    const y = node.y.toFixed(2);
    const deg = ((node.angle * 180) / Math.PI).toFixed(2);

    if (shape === 'circle') {
      nodeElements.push(`<circle cx="${x}" cy="${y}" r="2.5" fill="rgb(0,60,0)" />`);
    } else if (shape === 'rectangle') {
      nodeElements.push(
        `<rect x="${(node.x - 2.75).toFixed(2)}" y="${(node.y - 2.75).toFixed(2)}" width="5.5" height="5.5" fill="rgb(0,60,0)" />`,
      );
    } else {
      nodeElements.push(
        `<g transform="translate(${x}, ${y})"><rect x="-3.7" y="-3.7" width="3.2" height="6.2" fill="#c31082" /><rect x="0.5" y="-2.2" width="3.2" height="6.2" fill="#c31082" /></g>`,
      );
    }

    const offsetX = layout === 'radial' ? (node.highlight ? 18 : 10) : 8;
    const fill = node.highlight ? 'rgb(220,38,38)' : 'rgba(17,24,39,0.75)';
    const text =
      layout === 'grid'
        ? node.label
        : schema.formatNodeLabel
          ? schema.formatNodeLabel(node)
          : node.label;

    nodeElements.push(
      `<text transform="translate(${x}, ${y}) rotate(${deg})" x="${offsetX}" y="0" dominant-baseline="central" fill="${fill}" font-size="${fontSize}">${escapeXml(text)}</text>`,
    );
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
  <rect width="100%" height="100%" fill="#ffffff" />
  <g fill="none" stroke="rgba(220,38,38,0.18)" stroke-width="0.55">
    ${edgePaths.join('\n    ')}
  </g>
  <g font-family="Garamond, Georgia, serif">
    ${nodeElements.join('\n    ')}
  </g>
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
