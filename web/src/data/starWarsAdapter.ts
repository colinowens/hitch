import type { DatasetSchema, HitchGraph, HitchNode } from '../types';
import { buildGraphFromRelations, type RawRow } from './edgeListParser';

export interface StarWarsJson {
  nodes: Array<{ name: string; value: number; colour?: string }>;
  links: Array<{ source: number; target: number; value: number }>;
}

interface AndorCharacter {
  name: string;
  scenes: number;
}

const ANDOR_CHARACTERS: AndorCharacter[] = [
  { name: 'CASSIAN ANDOR', scenes: 165 },
  { name: 'LUTHEN RAEL', scenes: 95 },
  { name: 'KLEYA MARKI', scenes: 58 },
  { name: 'DEDRA MEERO', scenes: 88 },
  { name: 'SYRIL KARN', scenes: 74 },
  { name: 'BIX CALEEN', scenes: 66 },
  { name: 'MAARVA ANDOR', scenes: 38 },
  { name: 'BRASSO', scenes: 44 },
  { name: 'B2EMO', scenes: 34 },
  { name: 'VEL SARTHA', scenes: 54 },
  { name: 'CINTA KAZ', scenes: 36 },
  { name: 'KARIS NEMIK', scenes: 22 },
  { name: 'KINO LOY', scenes: 24 },
  { name: 'MAJOR PARTAGAZ', scenes: 42 },
  { name: 'LONNI JUNG', scenes: 30 },
  { name: 'ERSKIN SEMAJ', scenes: 26 },
  { name: 'PERRIN FERTHA', scenes: 28 },
  { name: 'WILMON PAAK', scenes: 32 },
  { name: 'SAW GERRERA', scenes: 48 },
  { name: 'ORSON KRENNIC', scenes: 40 },
  { name: 'K-2SO', scenes: 52 },
  { name: 'GENERAL DRAVEN', scenes: 30 },
];

const ANDOR_LINKS: Array<[string, string]> = [
  // Ferrix & Cassian's circle
  ['CASSIAN ANDOR', 'MAARVA ANDOR'],
  ['CASSIAN ANDOR', 'BIX CALEEN'],
  ['CASSIAN ANDOR', 'BRASSO'],
  ['CASSIAN ANDOR', 'B2EMO'],
  ['CASSIAN ANDOR', 'WILMON PAAK'],
  ['MAARVA ANDOR', 'BRASSO'],
  ['MAARVA ANDOR', 'B2EMO'],
  ['BIX CALEEN', 'BRASSO'],
  ['BIX CALEEN', 'WILMON PAAK'],

  // Luthen's Axis network & Aldhani
  ['LUTHEN RAEL', 'CASSIAN ANDOR'],
  ['LUTHEN RAEL', 'KLEYA MARKI'],
  ['LUTHEN RAEL', 'VEL SARTHA'],
  ['LUTHEN RAEL', 'CINTA KAZ'],
  ['LUTHEN RAEL', 'MON MOTHMA'],
  ['LUTHEN RAEL', 'SAW GERRERA'],
  ['LUTHEN RAEL', 'LONNI JUNG'],
  ['LUTHEN RAEL', 'BIX CALEEN'],
  ['LUTHEN RAEL', 'ERSKIN SEMAJ'],
  ['KLEYA MARKI', 'VEL SARTHA'],
  ['KLEYA MARKI', 'CINTA KAZ'],
  ['KLEYA MARKI', 'MON MOTHMA'],
  ['KLEYA MARKI', 'LONNI JUNG'],
  ['VEL SARTHA', 'CINTA KAZ'],
  ['VEL SARTHA', 'CASSIAN ANDOR'],
  ['VEL SARTHA', 'KARIS NEMIK'],
  ['VEL SARTHA', 'MON MOTHMA'],
  ['CASSIAN ANDOR', 'KARIS NEMIK'],

  // Narkina 5
  ['CASSIAN ANDOR', 'KINO LOY'],

  // Senate & Yavin / Rogue One bridge
  ['MON MOTHMA', 'PERRIN FERTHA'],
  ['MON MOTHMA', 'ERSKIN SEMAJ'],
  ['MON MOTHMA', 'BAIL ORGANA'],
  ['MON MOTHMA', 'CASSIAN ANDOR'],
  ['MON MOTHMA', 'GENERAL DRAVEN'],
  ['BAIL ORGANA', 'ERSKIN SEMAJ'],
  ['BAIL ORGANA', 'GENERAL DRAVEN'],
  ['CASSIAN ANDOR', 'GENERAL DRAVEN'],
  ['CASSIAN ANDOR', 'K-2SO'],
  ['CASSIAN ANDOR', 'SAW GERRERA'],
  ['WILMON PAAK', 'SAW GERRERA'],

  // ISB & Empire
  ['DEDRA MEERO', 'SYRIL KARN'],
  ['DEDRA MEERO', 'MAJOR PARTAGAZ'],
  ['DEDRA MEERO', 'LONNI JUNG'],
  ['DEDRA MEERO', 'ORSON KRENNIC'],
  ['DEDRA MEERO', 'BIX CALEEN'],
  ['DEDRA MEERO', 'CASSIAN ANDOR'],
  ['MAJOR PARTAGAZ', 'LONNI JUNG'],
  ['MAJOR PARTAGAZ', 'ORSON KRENNIC'],
  ['SYRIL KARN', 'CASSIAN ANDOR'],
];

export const STAR_WARS_SCHEMA: DatasetSchema = {
  id: 'star-wars',
  title: 'Star Wars + Andor',
  itemNoun: 'characters',
  relationNoun: 'connections',
  sourceRelationLabel: 'Connected with (in)',
  targetRelationLabel: 'Connected with (out)',
  defaultSortId: 'scenes',
  sortKeys: [
    {
      id: 'scenes',
      label: '1 · Scenes',
      kind: 'attribute',
      attributeKey: 'scenes',
      direction: 'desc',
      nullFallback: 0,
    },
    { id: 'degree', label: '2 · Connections', kind: 'degree', direction: 'desc' },
    {
      id: 'name',
      label: '3 · Name',
      kind: 'attribute',
      attributeKey: 'name',
      direction: 'asc',
      nullFallback: '',
    },
    { id: 'id', label: '4 · Order', kind: 'id', direction: 'asc' },
  ],
  plot: {
    xAttributeKey: 'scenes',
    xLabel: 'Scenes Appeared In',
    yLabel: 'Total Connections',
  },
  highlightLabel: '50+ scenes',
  otherLabel: '< 50 scenes',
  formatNodeLabel: (node: HitchNode) => {
    const scenes = node.attributes.scenes;
    const prefix = typeof scenes === 'number' ? String(scenes).padStart(3, ' ') : '  0';
    return `${prefix}   ${node.label}`;
  },
  formatNodeMeta: (node: HitchNode) => {
    const scenes = node.attributes.scenes ?? 0;
    const totalLinks = node.sourceIds.length + node.targetIds.length;
    return `${scenes} scenes · ${totalLinks} connections`;
  },
};

export function loadStarWarsGraph(data: StarWarsJson, maxLinks?: number): HitchGraph {
  const limit = maxLinks !== undefined ? Math.min(maxLinks, data.links.length) : data.links.length;
  const rows: RawRow[] = [];

  for (let i = 0; i < limit; i++) {
    const link = data.links[i];
    const src = data.nodes[link.source];
    const dst = data.nodes[link.target];
    if (!src || !dst) continue;

    rows.push({
      sourceKey: src.name,
      targetKey: dst.name,
      sourceAttributes: {
        name: src.name,
        scenes: src.value,
        colour: src.colour ?? null,
      },
      targetAttributes: {
        name: dst.name,
        scenes: dst.value,
        colour: dst.colour ?? null,
      },
      sourceHighlight: src.value >= 50,
      targetHighlight: dst.value >= 50,
    });
  }

  // Merge Andor characters & canon connections (unless truncated to a small slice)
  if (maxLinks === undefined) {
    const andorMap = new Map<string, AndorCharacter>(
      ANDOR_CHARACTERS.map((c) => [c.name, c]),
    );

    const existingScenes = new Map<string, number>(
      data.nodes.map((n) => [n.name, n.value]),
    );

    for (const [srcName, dstName] of ANDOR_LINKS) {
      const srcMeta = andorMap.get(srcName);
      const dstMeta = andorMap.get(dstName);
      const srcScenes = srcMeta?.scenes ?? existingScenes.get(srcName) ?? 20;
      const dstScenes = dstMeta?.scenes ?? existingScenes.get(dstName) ?? 20;

      rows.push({
        sourceKey: srcName,
        targetKey: dstName,
        sourceAttributes: { name: srcName, scenes: srcScenes },
        targetAttributes: { name: dstName, scenes: dstScenes },
        sourceHighlight: srcScenes >= 50,
        targetHighlight: dstScenes >= 50,
      });
    }
  }

  return buildGraphFromRelations(rows, STAR_WARS_SCHEMA);
}
