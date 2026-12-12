import { distributeForForce } from './clusterPacking';
import type { DatasetSchema, HitchNode, LayoutMode, SortDescriptor } from '../types';

export interface PlotBounds {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  xLabel: string;
  yLabel: string;
}

export function computePlotBounds(
  nodes: HitchNode[],
  schema: DatasetSchema,
  activeSort?: SortDescriptor,
): PlotBounds {
  const yKey = schema.plot.yAttributeKey;

  let yMin = 0;
  let yMax = Math.max(1, ...nodes.map((n) => n.sourceIds.length + n.targetIds.length));
  if (yKey) {
    const yVals = nodes
      .map((n) => n.attributes[yKey])
      .filter((v): v is number => typeof v === 'number');
    if (yVals.length > 0) {
      yMin = Math.min(...yVals);
      yMax = Math.max(...yVals);
    }
  }

  const sortName = activeSort ? activeSort.label.replace(/^\d+\s*·\s*/, '') : 'Order';
  return {
    xMin: 1,
    xMax: Math.max(1, nodes.length),
    yMin,
    yMax,
    xLabel: `Sorted by ${sortName}`,
    yLabel: schema.plot.yLabel,
  };
}

export function applyLayout(
  orderedNodes: HitchNode[],
  mode: LayoutMode,
  width: number,
  height: number,
  schema: DatasetSchema,
): void {
  const count = orderedNodes.length;
  if (count === 0) return;

  const cx = width / 2;
  const cy = height / 2;

  switch (mode) {
    case 'radial': {
      const radius = Math.max(160, Math.min(width, height) * 0.34);
      const step = (Math.PI * 2) / count;
      orderedNodes.forEach((node, i) => {
        const angle = step * i;
        node.targetX = Math.cos(angle) * radius + cx;
        node.targetY = Math.sin(angle) * radius + cy;
        node.targetAngle = angle;
        node.labelAlign = 'RADIAL';
      });
      break;
    }

    case 'horizon': {
      const marginX = 64;
      const usableW = Math.max(200, width - marginX * 2);
      const stepX = count > 1 ? usableW / (count - 1) : 0;
      const lineY = cy + 40;
      orderedNodes.forEach((node, i) => {
        node.targetX = marginX + stepX * i;
        node.targetY = lineY;
        node.targetAngle = -Math.PI / 2;
        node.labelAlign = 'LEFT';
      });
      break;
    }

    case 'grid': {
      const marginX = 48;
      const rightLabelReserve = 128;
      const marginY = 56;
      const usableW = Math.max(240, width - marginX - rightLabelReserve);
      const usableH = Math.max(200, height - marginY * 2);

      const minCellW = count > 200 ? 96 : 118;
      const maxColsByWidth = Math.max(4, Math.floor(usableW / minCellW));
      const idealCols = Math.max(4, Math.ceil(Math.sqrt(count * (usableW / usableH))));
      const minColsForHeight = Math.ceil(count / Math.max(1, Math.floor(usableH / 18)));
      const cols = Math.max(Math.min(maxColsByWidth, idealCols), minColsForHeight);
      const rows = Math.ceil(count / cols);

      const cellW = cols > 1 ? usableW / (cols - 1) : 0;
      const cellH = Math.max(18, usableH / Math.max(1, rows));

      orderedNodes.forEach((node, i) => {
        const col = i % cols;
        const row = Math.floor(i / cols);
        node.targetX = marginX + col * cellW;
        node.targetY = marginY + row * cellH + cellH * 0.5;
        node.targetAngle = 0;
        node.labelAlign = 'LEFT';
      });
      break;
    }

    case 'plot': {
      const marginX = 96;
      const marginY = 80;
      const plotW = Math.max(200, width - marginX * 2);
      const plotH = Math.max(200, height - marginY * 2);

      const bounds = computePlotBounds(orderedNodes, schema);
      const ySpan = Math.max(1, bounds.yMax - bounds.yMin);
      const yKey = schema.plot.yAttributeKey;

      orderedNodes.forEach((node, index) => {
        const normX = count > 1 ? index / (count - 1) : 0.5;
        const rawY =
          yKey && typeof node.attributes[yKey] === 'number'
            ? (node.attributes[yKey] as number)
            : node.sourceIds.length + node.targetIds.length;

        const normY = Math.max(0, Math.min(1, (rawY - bounds.yMin) / ySpan));

        node.targetX = marginX + normX * plotW;
        node.targetY = height - marginY - normY * plotH;
        node.targetAngle = -Math.PI / 6;
        node.labelAlign = 'LEFT';
      });
      break;
    }

    case 'force': {
      distributeForForce(orderedNodes, width, height);
      break;
    }

    case 'geo': {
      const latKey = schema.geo?.latKey ?? 'lat';
      const lonKey = schema.geo?.lonKey ?? 'lon';
      const geoNodes = orderedNodes.filter(
        (n) =>
          typeof n.attributes[latKey] === 'number' &&
          typeof n.attributes[lonKey] === 'number',
      );

      if (geoNodes.length < 2) {
        // Graceful fallback when dataset has no geographic coordinates
        applyLayout(orderedNodes, 'radial', width, height, schema);
        return;
      }

      const lats = geoNodes.map((n) => n.attributes[latKey] as number);
      const lons = geoNodes.map((n) => n.attributes[lonKey] as number);
      const minLat = Math.min(...lats);
      const maxLat = Math.max(...lats);
      const minLon = Math.min(...lons);
      const maxLon = Math.max(...lons);
      const meanLatRad = (((minLat + maxLat) / 2) * Math.PI) / 180;
      const cosLat = Math.cos(meanLatRad) || 1;

      const geoW = Math.max(1e-6, (maxLon - minLon) * cosLat);
      const geoH = Math.max(1e-6, maxLat - minLat);
      const marginX = 116;
      const marginY = 64;
      const availW = Math.max(200, width - marginX * 2);
      const availH = Math.max(200, height - marginY * 2);
      const scale = Math.min(availW / geoW, availH / geoH);

      const drawW = geoW * scale;
      const drawH = geoH * scale;
      const offsetX = (width - drawW) / 2;
      const offsetY = (height - drawH) / 2;

      orderedNodes.forEach((node) => {
        const lat = node.attributes[latKey];
        const lon = node.attributes[lonKey];
        if (typeof lat === 'number' && typeof lon === 'number') {
          node.targetX = offsetX + (lon - minLon) * cosLat * scale;
          node.targetY = offsetY + (maxLat - lat) * scale;
        } else {
          node.targetX = cx;
          node.targetY = cy;
        }
        node.targetAngle = 0;
        node.labelAlign = 'LEFT';
      });
      break;
    }
  }
}
