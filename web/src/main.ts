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
  type BuiltinDatasetId,
} from './ui/controls';
import type { AppState, HitchGraph, HitchNode } from './types';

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
  state.graph = graph;
  state.sortId = graph.schema.defaultSortId;
  state.highlightFilter = 'both';
  state.hoveredId = null;
  state.selectedId = null;
  state.viewport = { offsetX: 0, offsetY: 0, scale: 1 };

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
  });
  syncSortButtonsForLayout(state.layout, graph.schema, state.sortId);

  renderHighlightButtons(graph.schema, state.highlightFilter, (filter) => {
    state.highlightFilter = filter;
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
  },
  onSortChange: (sortId) => {
    state.sortId = sortId;
    recomputeLayout();
  },
  onShapeChange: (shape) => {
    state.shape = shape;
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

window.addEventListener('resize', resizeCanvas);
resizeCanvas();
loadActiveDataset(true);
