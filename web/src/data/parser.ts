import type { ComposerNode, InfluenceEdge } from '../types';

interface ParsedEntry {
  name: string;
  birthYear: number;
  deathYear: number | null;
  parents: Set<string>;
}

/**
 * Parses birth/death strings like "(1775-1834)", "(1937-)", "(c1390-1453)",
 * "(1525/6 - 1594)", or "(1643-1704" (missing closing paren in composers.txt).
 */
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

/**
 * Parses composers.txt (tab-separated `parent;dates \t child;dates`).
 * Preserves the original 150-row slice when `maxRows` is provided,
 * or parses the entire dataset when omitted.
 */
export function parseComposersData(
  rawText: string,
  maxRows?: number,
): { nodes: ComposerNode[]; edges: InfluenceEdge[] } {
  const lines = rawText.split(/\r?\n/).filter((line) => line.trim().length > 0);
  const limit = maxRows !== undefined ? Math.min(maxRows, lines.length) : lines.length;

  const byName = new Map<string, ParsedEntry>();
  const orderedNames: string[] = [];

  for (let i = 0; i < limit; i++) {
    const pieces = lines[i].split('\t');
    if (pieces.length < 2) continue;

    const parent = parseComposerField(pieces[0]);
    const child = parseComposerField(pieces[1]);

    let entry = byName.get(child.name);
    if (!entry) {
      entry = {
        name: child.name,
        birthYear: child.birthYear,
        deathYear: child.deathYear,
        parents: new Set<string>(),
      };
      byName.set(child.name, entry);
      orderedNames.push(child.name);
    } else if (entry.birthYear === 0 && child.birthYear !== 0) {
      entry.birthYear = child.birthYear;
      entry.deathYear = child.deathYear;
    }

    if (parent.name.length > 0) {
      entry.parents.add(parent.name);
    }
  }

  const nodes: ComposerNode[] = orderedNames.map((name, index) => {
    const entry = byName.get(name)!;
    return {
      id: index,
      name: entry.name,
      birthYear: entry.birthYear,
      deathYear: entry.deathYear,
      parentNames: Array.from(entry.parents),
      parentIds: [],
      childIds: [],
      x: 0,
      y: 0,
      angle: 0,
      targetX: 0,
      targetY: 0,
      targetAngle: 0,
      labelAlign: 'RADIAL',
    };
  });

  const nameToId = new Map<string, number>();
  for (const node of nodes) {
    nameToId.set(node.name, node.id);
  }

  const edges: InfluenceEdge[] = [];
  for (const node of nodes) {
    for (const parentName of node.parentNames) {
      const parentId = nameToId.get(parentName);
      if (parentId !== undefined) {
        node.parentIds.push(parentId);
        nodes[parentId].childIds.push(node.id);
        edges.push({ sourceId: parentId, targetId: node.id });
      }
    }
  }

  return { nodes, edges };
}
