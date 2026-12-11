import type { AttributeValue, DatasetSchema, HitchEdge, HitchGraph, HitchNode } from '../types';

export interface RawRow {
  sourceKey: string;
  targetKey: string;
  sourceAttributes?: Record<string, AttributeValue>;
  targetAttributes?: Record<string, AttributeValue>;
  sourceHighlight?: boolean;
  targetHighlight?: boolean;
  sourceColor?: string;
  targetColor?: string;
  edgeColor?: string;
}

/**
 * Builds a HitchGraph from any list of directed column relationships
 * (where every string or number in a column relates to one or more of the same).
 */
export function buildGraphFromRelations(
  rows: RawRow[],
  schema: DatasetSchema,
): HitchGraph {
  const nodeMap = new Map<string, HitchNode>();
  const orderedKeys: string[] = [];

  const ensureNode = (
    key: string,
    attributes?: Record<string, AttributeValue>,
    highlight?: boolean,
    color?: string,
  ): HitchNode => {
    let node = nodeMap.get(key);
    if (!node) {
      node = {
        id: orderedKeys.length,
        key,
        label: key,
        attributes: attributes ? { ...attributes } : {},
        sourceIds: [],
        targetIds: [],
        highlight: Boolean(highlight),
        color,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        angle: 0,
        targetX: 0,
        targetY: 0,
        targetAngle: 0,
        labelAlign: 'RADIAL',
      };
      nodeMap.set(key, node);
      orderedKeys.push(key);
    } else {
      if (attributes) {
        for (const [k, v] of Object.entries(attributes)) {
          if (node.attributes[k] === undefined || node.attributes[k] === null || node.attributes[k] === 0) {
            node.attributes[k] = v;
          }
        }
      }
      if (highlight !== undefined) {
        node.highlight = node.highlight || highlight;
      }
      if (color && node.color && node.color !== color) {
        // Multi-line transfer station
        node.color = '#111827';
        node.highlight = true;
      } else if (color && !node.color) {
        node.color = color;
      }
    }
    return node;
  };

  const edgeSet = new Set<string>();
  const edges: HitchEdge[] = [];

  for (const row of rows) {
    if (!row.sourceKey || !row.targetKey) continue;
    const src = ensureNode(row.sourceKey, row.sourceAttributes, row.sourceHighlight, row.sourceColor);
    const dst = ensureNode(row.targetKey, row.targetAttributes, row.targetHighlight, row.targetColor);

    const edgeKey = `${src.id}->${dst.id}`;
    if (!edgeSet.has(edgeKey)) {
      edgeSet.add(edgeKey);
      src.targetIds.push(dst.id);
      dst.sourceIds.push(src.id);
      edges.push({ sourceId: src.id, targetId: dst.id, color: row.edgeColor });
    }
  }

  const nodes = orderedKeys.map((k) => nodeMap.get(k)!);
  return { nodes, edges, schema };
}

/**
 * Generic parser for any 2-column TSV or CSV relationship file.
 */
export function parseDelimitedRelations(
  rawText: string,
  title = 'Custom Dataset',
  maxRows?: number,
): HitchGraph {
  const lines = rawText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const limit = maxRows !== undefined ? Math.min(maxRows, lines.length) : lines.length;
  const rows: RawRow[] = [];

  for (let i = 0; i < limit; i++) {
    const line = lines[i];
    const sep = line.includes('\t') ? '\t' : ',';
    const parts = line.split(sep).map((s) => s.trim());
    if (parts.length < 2) continue;
    rows.push({
      sourceKey: parts[0],
      targetKey: parts[1],
    });
  }

  const schema: DatasetSchema = {
    id: 'custom-tsv',
    title,
    itemNoun: 'nodes',
    relationNoun: 'connections',
    sourceRelationLabel: 'Related from',
    targetRelationLabel: 'Related to',
    defaultSortId: 'id',
    sortKeys: [
      { id: 'id', label: '1 · Original Order', kind: 'id', direction: 'asc' },
      { id: 'degree', label: '2 · Total Links', kind: 'degree', direction: 'desc' },
      { id: 'inDegree', label: '3 · Incoming', kind: 'inDegree', direction: 'desc' },
      { id: 'outDegree', label: '4 · Outgoing', kind: 'outDegree', direction: 'desc' },
    ],
    plot: {
      xLabel: 'Index Order',
      yLabel: 'Total Connections',
    },
  };

  return buildGraphFromRelations(rows, schema);
}
