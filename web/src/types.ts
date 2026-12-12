export type LayoutMode = 'radial' | 'horizon' | 'grid' | 'plot' | 'force' | 'geo';

export type HighlightFilter = 'both' | 'highlighted' | 'others';

export type NodeShape = 'circle' | 'rectangle' | 'svg';

export type LabelAlign = 'LEFT' | 'RIGHT' | 'CENTER' | 'RADIAL';

export type AttributeValue = string | number | boolean | null;

export type SortKind = 'id' | 'attribute' | 'degree' | 'inDegree' | 'outDegree';

export interface SortDescriptor {
  id: string;
  label: string;
  kind: SortKind;
  /** Attribute key when kind === 'attribute' */
  attributeKey?: string;
  direction?: 'asc' | 'desc';
  /** Fallback value when attribute is null/missing (e.g. 3000 for living composers) */
  nullFallback?: number | string;
}

export interface PlotConfig {
  xAttributeKey?: string;
  xLabel: string;
  yAttributeKey?: string;
  yLabel: string;
}

export interface DatasetSchema {
  id: string;
  title: string;
  itemNoun: string;
  relationNoun: string;
  sourceRelationLabel: string;
  targetRelationLabel: string;
  sortKeys: SortDescriptor[];
  defaultSortId: string;
  plot: PlotConfig;
  geo?: {
    latKey: string;
    lonKey: string;
  };
  highlightLabel?: string;
  otherLabel?: string;
  formatNodeLabel?: (node: HitchNode) => string;
  formatNodeMeta?: (node: HitchNode) => string;
}

export interface HitchNode {
  id: number;
  key: string;
  label: string;
  attributes: Record<string, AttributeValue>;
  /** Adjacency lists in node IDs */
  sourceIds: number[];
  targetIds: number[];
  /** Dataset-driven visual emphasis flag (e.g. living composer, transfer hub) */
  highlight: boolean;
  /** Optional per-node semantic color (e.g. transit line color) */
  color?: string;
  /** Current animated coordinates */
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  /** Target coordinates computed by active layout */
  targetX: number;
  targetY: number;
  targetAngle: number;
  labelAlign: LabelAlign;
}

export interface HitchEdge {
  sourceId: number;
  targetId: number;
  weight?: number;
  color?: string;
}

export interface HitchGraph {
  nodes: HitchNode[];
  edges: HitchEdge[];
  schema: DatasetSchema;
}

export interface Viewport {
  offsetX: number;
  offsetY: number;
  scale: number;
}

export interface AppState {
  graph: HitchGraph;
  layout: LayoutMode;
  sortId: string;
  highlightFilter: HighlightFilter;
  shape: NodeShape;
  fullDataset: boolean;
  searchQuery: string;
  hoveredId: number | null;
  selectedId: number | null;
  viewport: Viewport;
  width: number;
  height: number;
}
