import { isNodeVisible } from '../render/canvas';
import type {
  AppState,
  DatasetSchema,
  HighlightFilter,
  HitchNode,
  LayoutMode,
  NodeShape,
  SortDescriptor,
} from '../types';

export type BuiltinDatasetId = 'composers' | 'star-wars' | 'mbta' | 'cat-breeds';

export interface ControlCallbacks {
  onBuiltinDatasetChange: (datasetId: BuiltinDatasetId) => void;
  onLayoutChange: (layout: LayoutMode) => void;
  onSortChange: (sortId: string) => void;
  onShapeChange: (shape: NodeShape) => void;
  onDatasetToggle: (fullDataset: boolean) => void;
  onFileLoaded: (filename: string, rawText: string) => void;
  onSearchChange: (query: string) => void;
  onResetView: () => void;
  onExportSvg: () => void;
  onSelectNode: (id: number | null) => void;
  onHoverNode: (id: number | null) => void;
  onViewportChange: () => void;
}

function screenToWorld(
  clientX: number,
  clientY: number,
  canvas: HTMLCanvasElement,
  state: AppState,
): { x: number; y: number } {
  const rect = canvas.getBoundingClientRect();
  const sx = ((clientX - rect.left) / Math.max(1, rect.width)) * state.width;
  const sy = ((clientY - rect.top) / Math.max(1, rect.height)) * state.height;
  return {
    x: (sx - state.viewport.offsetX) / state.viewport.scale,
    y: (sy - state.viewport.offsetY) / state.viewport.scale,
  };
}

function hitTestNode(
  worldX: number,
  worldY: number,
  nodes: HitchNode[],
  scale: number,
  filter: HighlightFilter,
): HitchNode | null {
  const threshold = 10 / scale;
  const thresholdSq = threshold * threshold;
  let closest: HitchNode | null = null;
  let bestDistSq = thresholdSq;

  for (const node of nodes) {
    if (!isNodeVisible(node, filter)) continue;
    const dx = node.x - worldX;
    const dy = node.y - worldY;
    const distSq = dx * dx + dy * dy;
    if (distSq <= bestDistSq) {
      bestDistSq = distSq;
      closest = node;
    }
  }
  return closest;
}

export function renderSortButtons(
  sortKeys: SortDescriptor[],
  activeSortId: string,
  onSortChange: (sortId: string) => void,
): void {
  const container = document.getElementById('sort-group')!;
  container.innerHTML = '<span class="group-label">Sort</span>';

  sortKeys.forEach((sk, idx) => {
    const btn = document.createElement('button');
    btn.dataset.sort = sk.id;
    btn.textContent = sk.label;
    btn.title = `Key ${idx + 1}`;
    btn.classList.toggle('active', sk.id === activeSortId);
    btn.addEventListener('click', () => {
      if (btn.disabled) return;
      container.querySelectorAll('button').forEach((b) => {
        b.classList.toggle('active', b.dataset.sort === sk.id);
      });
      onSortChange(sk.id);
    });
    container.appendChild(btn);
  });
}

export function syncSortButtonsForLayout(
  layout: LayoutMode,
  schema: DatasetSchema,
  activeSortId: string,
): void {
  const container = document.getElementById('sort-group');
  if (!container) return;
  const originId = schema.defaultSortId || schema.sortKeys[0]?.id;
  const isGeo = layout === 'geo';
  container.querySelectorAll<HTMLButtonElement>('button[data-sort]').forEach((btn) => {
    const id = btn.dataset.sort;
    btn.disabled = isGeo && id !== originId;
    btn.classList.toggle('active', id === (isGeo ? originId : activeSortId));
  });
}

export function renderHighlightButtons(
  schema: DatasetSchema,
  activeFilter: HighlightFilter,
  onFilterChange: (filter: HighlightFilter) => void,
): void {
  const container = document.getElementById('highlight-group');
  if (!container) return;

  if (!schema.highlightLabel) {
    container.style.display = 'none';
    container.innerHTML = '';
    return;
  }

  container.style.display = '';
  container.innerHTML = '<span class="group-label">Show</span>';

  const options: Array<{ id: HighlightFilter; label: string }> = [
    { id: 'both', label: 'Both' },
    { id: 'highlighted', label: schema.highlightLabel },
    { id: 'others', label: schema.otherLabel ?? 'Others' },
  ];

  for (const opt of options) {
    const btn = document.createElement('button');
    btn.dataset.highlight = opt.id;
    btn.textContent = opt.label;
    btn.classList.toggle('active', opt.id === activeFilter);
    btn.addEventListener('click', () => {
      container.querySelectorAll('button').forEach((b) => {
        b.classList.toggle('active', b.dataset.highlight === opt.id);
      });
      onFilterChange(opt.id);
    });
    container.appendChild(btn);
  }
}

export function syncStaticControls(state: AppState, datasetId: BuiltinDatasetId): void {
  const datasetSelect = document.getElementById('dataset-select') as HTMLSelectElement | null;
  if (datasetSelect) datasetSelect.value = datasetId;

  document.querySelectorAll<HTMLButtonElement>('button[data-layout]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.layout === state.layout);
  });

  document.querySelectorAll<HTMLButtonElement>('button[data-shape]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.shape === state.shape);
  });

  const fullToggle = document.getElementById('full-dataset-toggle') as HTMLInputElement | null;
  if (fullToggle) fullToggle.checked = state.fullDataset;

  const searchInput = document.getElementById('search-input') as HTMLInputElement | null;
  if (searchInput) searchInput.value = state.searchQuery;
}

export function bindControls(
  canvas: HTMLCanvasElement,
  state: AppState,
  callbacks: ControlCallbacks,
): void {
  const datasetSelect = document.getElementById('dataset-select') as HTMLSelectElement;
  const layoutButtons = document.querySelectorAll<HTMLButtonElement>('button[data-layout]');
  const shapeButtons = document.querySelectorAll<HTMLButtonElement>('button[data-shape]');
  const fullToggle = document.getElementById('full-dataset-toggle') as HTMLInputElement;
  const searchInput = document.getElementById('search-input') as HTMLInputElement;
  const fileInput = document.getElementById('file-input') as HTMLInputElement;
  const loadFileBtn = document.getElementById('load-file-btn') as HTMLButtonElement;
  const resetBtn = document.getElementById('reset-view-btn') as HTMLButtonElement;
  const exportBtn = document.getElementById('export-svg-btn') as HTMLButtonElement;

  datasetSelect.addEventListener('change', () => {
    callbacks.onBuiltinDatasetChange(datasetSelect.value as BuiltinDatasetId);
  });

  const setActive = (buttons: NodeListOf<HTMLButtonElement>, attr: string, value: string) => {
    buttons.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset[attr] === value);
    });
  };

  layoutButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const layout = btn.dataset.layout as LayoutMode;
      setActive(layoutButtons, 'layout', layout);
      callbacks.onLayoutChange(layout);
    });
  });

  shapeButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const shape = btn.dataset.shape as NodeShape;
      setActive(shapeButtons, 'shape', shape);
      callbacks.onShapeChange(shape);
    });
  });

  fullToggle.addEventListener('change', () => {
    callbacks.onDatasetToggle(fullToggle.checked);
  });

  loadFileBtn.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    const text = await file.text();
    callbacks.onFileLoaded(file.name, text);
    fileInput.value = '';
  });

  searchInput.addEventListener('input', () => {
    callbacks.onSearchChange(searchInput.value);
  });

  resetBtn.addEventListener('click', () => {
    callbacks.onResetView();
  });

  exportBtn.addEventListener('click', () => {
    callbacks.onExportSvg();
  });

  window.addEventListener('keydown', (e) => {
    if (document.activeElement === searchInput) {
      if (e.key === 'Escape') {
        searchInput.value = '';
        searchInput.blur();
        callbacks.onSearchChange('');
      }
      return;
    }

    const index = parseInt(e.key, 10) - 1;
    const sortKeys = state.graph.schema.sortKeys;
    if (!Number.isNaN(index) && index >= 0 && index < sortKeys.length) {
      const sortId = sortKeys[index].id;
      if (state.layout === 'geo' && sortId !== state.graph.schema.defaultSortId) {
        return;
      }
      document
        .querySelectorAll<HTMLButtonElement>('#sort-group button')
        .forEach((b) => b.classList.toggle('active', b.dataset.sort === sortId));
      callbacks.onSortChange(sortId);
    } else if (e.key === 'Escape') {
      callbacks.onSelectNode(null);
    }
  });

  let isDragging = false;
  let dragMoved = false;
  let lastX = 0;
  let lastY = 0;

  canvas.addEventListener('pointerdown', (e) => {
    isDragging = true;
    dragMoved = false;
    lastX = e.clientX;
    lastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (isDragging) {
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
        dragMoved = true;
      }
      state.viewport.offsetX += dx;
      state.viewport.offsetY += dy;
      lastX = e.clientX;
      lastY = e.clientY;
      callbacks.onViewportChange();
      return;
    }

    const { x, y } = screenToWorld(e.clientX, e.clientY, canvas, state);
    const hit = hitTestNode(
      x,
      y,
      state.graph.nodes,
      state.viewport.scale,
      state.highlightFilter,
    );
    canvas.style.cursor = hit ? 'pointer' : 'grab';
    callbacks.onHoverNode(hit ? hit.id : null);
  });

  canvas.addEventListener('pointerup', (e) => {
    if (!isDragging) return;
    isDragging = false;
    canvas.releasePointerCapture(e.pointerId);

    if (!dragMoved) {
      const { x, y } = screenToWorld(e.clientX, e.clientY, canvas, state);
      const hit = hitTestNode(
        x,
        y,
        state.graph.nodes,
        state.viewport.scale,
        state.highlightFilter,
      );
      callbacks.onSelectNode(hit ? hit.id : null);
    }
  });

  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;

      const zoomFactor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      const nextScale = Math.min(8, Math.max(0.25, state.viewport.scale * zoomFactor));
      const ratio = nextScale / state.viewport.scale;

      state.viewport.offsetX = mouseX - (mouseX - state.viewport.offsetX) * ratio;
      state.viewport.offsetY = mouseY - (mouseY - state.viewport.offsetY) * ratio;
      state.viewport.scale = nextScale;
      callbacks.onViewportChange();
    },
    { passive: false },
  );

  canvas.addEventListener('dblclick', () => {
    callbacks.onResetView();
  });
}

export function renderInspector(
  inspectorEl: HTMLElement,
  state: AppState,
  onSelectNode: (id: number) => void,
): void {
  const focusId = state.selectedId ?? state.hoveredId;
  if (focusId === null) {
    inspectorEl.classList.add('hidden');
    return;
  }

  const { nodes, schema } = state.graph;
  const node = nodes[focusId];
  if (!node) {
    inspectorEl.classList.add('hidden');
    return;
  }

  inspectorEl.classList.remove('hidden');
  inspectorEl.innerHTML = '';

  const title = document.createElement('h2');
  title.textContent = node.label;
  inspectorEl.appendChild(title);

  if (schema.formatNodeMeta) {
    const meta = document.createElement('div');
    meta.className = node.highlight ? 'dates living' : 'dates';
    meta.textContent = schema.formatNodeMeta(node);
    inspectorEl.appendChild(meta);
  }

  const renderLinkList = (heading: string, ids: number[]) => {
    const h3 = document.createElement('h3');
    h3.textContent = `${heading} (${ids.length})`;
    inspectorEl.appendChild(h3);

    if (ids.length === 0) return;
    const ul = document.createElement('ul');
    for (const id of ids) {
      const target = nodes[id];
      if (!target) continue;
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = target.label;
      btn.addEventListener('click', () => onSelectNode(target.id));
      li.appendChild(btn);
      ul.appendChild(li);
    }
    inspectorEl.appendChild(ul);
  };

  renderLinkList(schema.sourceRelationLabel, node.sourceIds);
  renderLinkList(schema.targetRelationLabel, node.targetIds);
}
