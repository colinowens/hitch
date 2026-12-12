import './styles.css';
import composersRaw from '../../data/composers.txt?raw';
import starWarsData from './data/starwars.json';
import { loadCatBreedsGraph } from './data/catBreedsAdapter';
import { loadComposersGraph } from './data/composersAdapter';
import { parseDelimitedRelations } from './data/edgeListParser';
import { loadMbtaGraph } from './data/mbtaAdapter';
import { loadStarWarsGraph, type StarWarsJson } from './data/starWarsAdapter';
import { kickForceSimulation, stepForceSimulation } from './layout/forceSimulation';
import { hasGeoCoordinates } from './layout/geoLabels';
import { applyLayout } from './layout/layouts';
import { sortNodes } from './layout/sorters';
import { renderCanvas } from './render/canvas';
import { buildSvgDocument, downloadSvg } from './render/svgExport';
import {
  bindControls,
  renderHighlightButtons,
  renderInspector,
  renderSortButtons,
  syncSortButtonsForLayout,
  syncStaticControls,
  type BuiltinDatasetId,
} from './ui/controls';
import type { AppState, HighlightFilter, HitchGraph, HitchNode, LayoutMode, NodeShape } from './types';

const canvas = document.getElementById('hitch-canvas') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const statsLabel = document.getElementById('stats-label') as HTMLElement;
const inspectorEl = document.getElementById('inspector') as HTMLElement;

const emptyGraph: HitchGraph = {
  nodes: [],
  edges: [],
  schema: {
    id: 'empty',
    title: 'Hitch',
    itemNoun: 'nodes',
    relationNoun: 'edges',
    sourceRelationLabel: 'Related from',
    targetRelationLabel: 'Related to',
    sortKeys: [],
    defaultSortId: 'id',
    plot: { xLabel: 'X', yLabel: 'Y' },
  },
};

const state: AppState = {
  graph: emptyGraph,
  layout: 'radial',
  sortId: 'id',
  highlightFilter: 'both',
  shape: 'circle',
  fullDataset: true,
  searchQuery: '',
  hoveredId: null,
  selectedId: null,
  viewport: { offsetX: 0, offsetY: 0, scale: 1 },
  width: 0,
  height: 0,
};

let orderedNodes: HitchNode[] = [];
let animFrameId: number | null = null;
let dpr = window.devicePixelRatio || 1;
let activeBuiltin: BuiltinDatasetId = 'composers';
let customRawData: { name: string; text: string } | null = null;

const VALID_DATASETS = new Set<BuiltinDatasetId>(['composers', 'star-wars', 'mbta', 'cat-breeds']);
const VALID_LAYOUTS = new Set<LayoutMode>(['radial', 'horizon', 'grid', 'plot', 'force', 'geo']);
const VALID_SHAPES = new Set<NodeShape>(['circle', 'rectangle', 'svg']);
const VALID_FILTERS = new Set<HighlightFilter>(['both', 'highlighted', 'others']);

interface InitialUrlOverrides {
  sortId?: string;
  highlightFilter?: HighlightFilter;
  nodeQuery?: string;
}

let pendingUrlOverrides: InitialUrlOverrides | null = null;

function parseUrlParams(): void {
  const params = new URLSearchParams(window.location.search);
  const data = params.get('data') as BuiltinDatasetId | null;
  if (data && VALID_DATASETS.has(data)) activeBuiltin = data;

  const layout = params.get('layout') as LayoutMode | null;
  if (layout && VALID_LAYOUTS.has(layout)) state.layout = layout;

  const shape = params.get('shape') as NodeShape | null;
  if (shape && VALID_SHAPES.has(shape)) state.shape = shape;

  const full = params.get('full');
  if (full === '0' || full === 'false') state.fullDataset = false;
  else if (full === '1' || full === 'true') state.fullDataset = true;

  const q = params.get('q');
  if (q) state.searchQuery = q;

  const sortId = params.get('sort') ?? undefined;
  const show = params.get('show') as HighlightFilter | null;
  const highlightFilter = show && VALID_FILTERS.has(show) ? show : undefined;
  const nodeQuery = params.get('node') ?? undefined;

  if (sortId || highlightFilter || nodeQuery) {
    pendingUrlOverrides = { sortId, highlightFilter, nodeQuery };
  }
}

function syncUrlFromState(): void {
  const params = new URLSearchParams();
  if (!customRawData && activeBuiltin !== 'composers') params.set('data', activeBuiltin);
  if (state.layout !== 'radial') params.set('layout', state.layout);
  if (state.sortId && state.sortId !== state.graph.schema.defaultSortId) {
    params.set('sort', state.sortId);
  }
  if (state.highlightFilter !== 'both') params.set('show', state.highlightFilter);
  if (state.shape !== 'circle') params.set('shape', state.shape);
  if (!state.fullDataset) params.set('full', '0');
  if (state.searchQuery.trim()) params.set('q', state.searchQuery.trim());
  if (state.selectedId !== null) {
    const selectedNode = state.graph.nodes[state.selectedId];
    if (selectedNode) params.set('node', selectedNode.key || selectedNode.label);
  }

  const qs = params.toString();
  const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`;
  window.history.replaceState(null, '', nextUrl);
}

function updateStats(): void {
  const { nodes, edges, schema } = state.graph;
  const modeNote = state.fullDataset ? 'full dataset' : 'first 150 rows';
  statsLabel.textContent = `${schema.title} · ${nodes.length} ${schema.itemNoun} · ${edges.length} ${schema.relationNoun} (${modeNote})`;
}

function getActiveSortDescriptor() {
  const { sortKeys, defaultSortId } = state.graph.schema;
  return (
    sortKeys.find((s) => s.id === state.sortId) ??
    sortKeys.find((s) => s.id === defaultSortId) ??
    sortKeys[0]
  );
}

function applyGraph(graph: HitchGraph, snapImmediately: boolean): void {
  const overrides = pendingUrlOverrides;
  pendingUrlOverrides = null;

  state.graph = graph;
  const validSort = overrides?.sortId && graph.schema.sortKeys.some((s) => s.id === overrides.sortId);
  state.sortId = validSort ? overrides!.sortId! : graph.schema.defaultSortId;
  state.highlightFilter =
    overrides?.highlightFilter && graph.schema.highlightLabel ? overrides.highlightFilter : 'both';
  state.hoveredId = null;
  state.selectedId = null;
  state.viewport = { offsetX: 0, offsetY: 0, scale: 1 };

  if (overrides?.nodeQuery) {
    const nq = overrides.nodeQuery.trim().toLowerCase();
    const match = graph.nodes.find(
      (n) => n.key.toLowerCase() === nq || n.label.toLowerCase() === nq,
    );
    if (match) state.selectedId = match.id;
  }

  const hasGeo = hasGeoCoordinates(
    graph.nodes,
    graph.schema.geo?.latKey,
    graph.schema.geo?.lonKey,
  );
  const geoBtn = document.querySelector<HTMLButtonElement>('button[data-layout="geo"]');
  if (geoBtn) {
    geoBtn.style.display = hasGeo ? '' : 'none';
  }
  if (!hasGeo && state.layout === 'geo') {
    state.layout = 'radial';
    document.querySelectorAll<HTMLButtonElement>('button[data-layout]').forEach((b) => {
      b.classList.toggle('active', b.dataset.layout === 'radial');
    });
  }

  renderSortButtons(graph.schema.sortKeys, state.sortId, (sortId) => {
    state.sortId = sortId;
    recomputeLayout();
    syncUrlFromState();
  });
  syncSortButtonsForLayout(state.layout, graph.schema, state.sortId);

  renderHighlightButtons(graph.schema, state.highlightFilter, (filter) => {
    state.highlightFilter = filter;
    syncUrlFromState();
    scheduleFrame();
  });

  const descriptor = getActiveSortDescriptor();
  orderedNodes = descriptor ? sortNodes(graph.nodes, descriptor) : [...graph.nodes];
  applyLayout(orderedNodes, state.layout, state.width, state.height, graph.schema);

  if (snapImmediately && state.layout !== 'force') {
    for (const node of graph.nodes) {
      node.x = node.targetX;
      node.y = node.targetY;
      node.angle = node.targetAngle;
    }
  } else if (state.layout === 'force') {
    kickForceSimulation(orderedNodes, state.width, state.height);
  }

  updateStats();
  renderInspector(inspectorEl, state, selectNode);
  syncUrlFromState();
  scheduleFrame();
}

function loadActiveDataset(snapImmediately: boolean): void {
  const limit = state.fullDataset ? undefined : 150;
  const graph = customRawData
    ? parseDelimitedRelations(customRawData.text, customRawData.name, limit)
    : activeBuiltin === 'star-wars'
      ? loadStarWarsGraph(starWarsData as StarWarsJson, limit)
      : activeBuiltin === 'mbta'
        ? loadMbtaGraph(limit)
        : activeBuiltin === 'cat-breeds'
          ? loadCatBreedsGraph(limit)
          : loadComposersGraph(composersRaw, limit);
  applyGraph(graph, snapImmediately);
}

function recomputeLayout(): void {
  const descriptor = getActiveSortDescriptor();
  orderedNodes = descriptor
    ? sortNodes(state.graph.nodes, descriptor)
    : [...state.graph.nodes];
  applyLayout(orderedNodes, state.layout, state.width, state.height, state.graph.schema);
  if (state.layout === 'force') {
    kickForceSimulation(orderedNodes, state.width, state.height);
  }
  scheduleFrame();
}

function resizeCanvas(): void {
  const stage = canvas.parentElement!;
  const rect = stage.getBoundingClientRect();
  dpr = window.devicePixelRatio || 1;
  state.width = Math.max(320, rect.width);
  state.height = Math.max(320, rect.height);
  canvas.width = Math.floor(state.width * dpr);
  canvas.height = Math.floor(state.height * dpr);

  if (state.graph.nodes.length > 0 && state.layout !== 'force') {
    applyLayout(orderedNodes, state.layout, state.width, state.height, state.graph.schema);
    for (const node of state.graph.nodes) {
      node.x = node.targetX;
      node.y = node.targetY;
      node.angle = node.targetAngle;
    }
  }
  scheduleFrame();
}

function tick(): void {
  animFrameId = null;
  let needsMore = false;

  if (state.layout === 'force') {
    needsMore = stepForceSimulation(
      state.graph.nodes,
      state.graph.edges,
      state.width,
      state.height,
      state.graph.schema.formatNodeLabel,
    );
  } else {
    const easing = 0.18;
    for (const node of state.graph.nodes) {
      const dx = node.targetX - node.x;
      const dy = node.targetY - node.y;
      const da = node.targetAngle - node.angle;

      if (Math.abs(dx) > 0.25 || Math.abs(dy) > 0.25 || Math.abs(da) > 0.002) {
        node.x += dx * easing;
        node.y += dy * easing;
        node.angle += da * easing;
        needsMore = true;
      } else {
        node.x = node.targetX;
        node.y = node.targetY;
        node.angle = node.targetAngle;
      }
    }
  }

  renderCanvas(ctx, state, orderedNodes, dpr);

  if (needsMore) {
    animFrameId = requestAnimationFrame(tick);
  }
}

function scheduleFrame(): void {
  if (animFrameId === null) {
    animFrameId = requestAnimationFrame(tick);
  }
}

function selectNode(id: number | null): void {
  state.selectedId = id;
  renderInspector(inspectorEl, state, selectNode);
  syncUrlFromState();
  scheduleFrame();
}

bindControls(canvas, state, {
  onBuiltinDatasetChange: (datasetId) => {
    activeBuiltin = datasetId;
    customRawData = null;
    loadActiveDataset(true);
  },
  onLayoutChange: (layout) => {
    state.layout = layout;
    state.viewport = { offsetX: 0, offsetY: 0, scale: 1 };
    if (layout === 'geo') {
      state.sortId = state.graph.schema.defaultSortId;
    }
    syncSortButtonsForLayout(layout, state.graph.schema, state.sortId);
    recomputeLayout();
    syncUrlFromState();
  },
  onSortChange: (sortId) => {
    state.sortId = sortId;
    recomputeLayout();
    syncUrlFromState();
  },
  onShapeChange: (shape) => {
    state.shape = shape;
    syncUrlFromState();
    scheduleFrame();
  },
  onDatasetToggle: (fullDataset) => {
    state.fullDataset = fullDataset;
    loadActiveDataset(true);
  },
  onFileLoaded: (filename, rawText) => {
    customRawData = { name: filename, text: rawText };
    loadActiveDataset(true);
  },
  onSearchChange: (query) => {
    state.searchQuery = query;
    const q = query.trim().toLowerCase();
    if (!q) {
      selectNode(null);
      return;
    }
    const matches = state.graph.nodes.filter(
      (n) => n.label.toLowerCase().includes(q) || n.key.toLowerCase().includes(q),
    );
    const exactMatch = matches.find(
      (n) => n.label.toLowerCase() === q || n.key.toLowerCase() === q,
    );
    if (exactMatch) {
      selectNode(exactMatch.id);
    } else if (matches.length === 1) {
      selectNode(matches[0].id);
    } else {
      syncUrlFromState();
      scheduleFrame();
    }
  },
  onResetView: () => {
    state.viewport = { offsetX: 0, offsetY: 0, scale: 1 };
    scheduleFrame();
  },
  onExportSvg: () => {
    const svg = buildSvgDocument(state, orderedNodes);
    downloadSvg(svg, `hitch-${state.graph.schema.id}-${state.layout}-${state.sortId}.svg`);
  },
  onSelectNode: selectNode,
  onHoverNode: (id) => {
    if (state.hoveredId !== id) {
      state.hoveredId = id;
      renderInspector(inspectorEl, state, selectNode);
      scheduleFrame();
    }
  },
  onViewportChange: () => {
    scheduleFrame();
  },
});

const themeBtn = document.getElementById('theme-btn') as HTMLButtonElement | null;
function isDarkTheme(): boolean {
  const attr = document.documentElement.getAttribute('data-theme');
  if (attr === 'dark') return true;
  if (attr === 'light') return false;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
}
function syncThemeBtn(): void {
  if (themeBtn) themeBtn.textContent = isDarkTheme() ? 'Light' : 'Dark';
}
if (themeBtn) {
  syncThemeBtn();
  themeBtn.addEventListener('click', () => {
    const next = isDarkTheme() ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('theme', next);
    syncThemeBtn();
    scheduleFrame();
  });
}
window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener('change', () => {
  syncThemeBtn();
  scheduleFrame();
});

const controlsToggle = document.getElementById('controls-toggle') as HTMLButtonElement | null;
const controlsPanel = document.getElementById('controls-panel') as HTMLElement | null;
if (controlsToggle && controlsPanel) {
  controlsToggle.addEventListener('click', () => {
    const isOpen = controlsPanel.classList.toggle('open');
    controlsToggle.setAttribute('aria-expanded', String(isOpen));
    resizeCanvas();
  });
}

parseUrlParams();
syncStaticControls(state, activeBuiltin);
window.addEventListener('resize', resizeCanvas);
resizeCanvas();
loadActiveDataset(true);
