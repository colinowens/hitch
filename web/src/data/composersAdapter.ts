import type { DatasetSchema, HitchGraph, HitchNode } from '../types';
import { buildGraphFromRelations, type RawRow } from './edgeListParser';

function parseDates(rawDateSegment: string): { birthYear: number; deathYear: number | null } {
  const cleaned = rawDateSegment.replace(/[()]/g, '').trim();
  const parts = cleaned.split('-');
  const birthMatch = parts[0]?.match(/\d{4}/);
  const birthYear = birthMatch ? parseInt(birthMatch[0], 10) : 0;

  let deathYear: number | null = null;
  if (parts[1]) {
    const deathMatch = parts[1].match(/\d{4}/);
    if (deathMatch) {
      deathYear = parseInt(deathMatch[0], 10);
    }
  }

  return { birthYear, deathYear };
}

function parseComposerField(field: string): {
  name: string;
  birthYear: number;
  deathYear: number | null;
} {
  const semiIdx = field.indexOf(';');
  if (semiIdx === -1) {
    return { name: field.trim(), birthYear: 0, deathYear: null };
  }
  const name = field.slice(0, semiIdx).trim();
  const datePart = field.slice(semiIdx + 1).trim();
  const { birthYear, deathYear } = parseDates(datePart);
  return { name, birthYear, deathYear };
}

export const COMPOSERS_SCHEMA: DatasetSchema = {
  id: 'composers',
  title: 'Composers',
  itemNoun: 'composers',
  relationNoun: 'influences',
  sourceRelationLabel: 'Influenced by',
  targetRelationLabel: 'Influenced',
  defaultSortId: 'id',
  sortKeys: [
    {
      id: 'birth',
      label: '1 · Birth',
      kind: 'attribute',
      attributeKey: 'birthYear',
      direction: 'asc',
      nullFallback: 0,
    },
    {
      id: 'death',
      label: '2 · Death',
      kind: 'attribute',
      attributeKey: 'deathYear',
      direction: 'asc',
      nullFallback: 3000,
    },
    { id: 'id', label: '3 · Name/ID', kind: 'id', direction: 'asc' },
    { id: 'influence', label: '4 · Connections', kind: 'degree', direction: 'desc' },
  ],
  plot: {
    xAttributeKey: 'birthYear',
    xLabel: 'Birth Year',
    yLabel: 'Total Connections',
  },
  highlightLabel: 'Living',
  otherLabel: 'Historical',
  formatNodeLabel: (node: HitchNode) => {
    const birth = node.attributes.birthYear;
    const prefix = typeof birth === 'number' && birth > 0 ? String(birth) : '????';
    return `${prefix}   ${node.label}`;
  },
  formatNodeMeta: (node: HitchNode) => {
    const birth = node.attributes.birthYear || '?';
    const death = node.attributes.deathYear;
    return death === null ? `${birth} – present` : `${birth} – ${death}`;
  },
};

export function loadComposersGraph(rawText: string, maxRows?: number): HitchGraph {
  const lines = rawText.split(/\r?\n/).filter((line) => line.trim().length > 0);
  const limit = maxRows !== undefined ? Math.min(maxRows, lines.length) : lines.length;

  const rows: RawRow[] = [];
  for (let i = 0; i < limit; i++) {
    const pieces = lines[i].split('\t');
    if (pieces.length < 2) continue;

    const parent = parseComposerField(pieces[0]);
    const child = parseComposerField(pieces[1]);

    rows.push({
      sourceKey: parent.name,
      targetKey: child.name,
      sourceAttributes: {
        birthYear: parent.birthYear,
        deathYear: parent.deathYear,
      },
      targetAttributes: {
        birthYear: child.birthYear,
        deathYear: child.deathYear,
      },
      sourceHighlight: parent.deathYear === null && parent.birthYear > 0,
      targetHighlight: child.deathYear === null && child.birthYear > 0,
    });
  }

  return buildGraphFromRelations(rows, COMPOSERS_SCHEMA);
}
