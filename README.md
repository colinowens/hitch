# Hitch

**A lightweight, dataset-agnostic visualization engine for relationships in data.**

Every string or number in a column relates to one or more others of the same kind—classical composers and their influences, *Star Wars* and *Andor* characters who know one another, actors, plant lineages, cat breeds, or genomes. **Hitch** separates that simple relational data model from the ordering, spatial projection, and output layers on top of it.

Built with **Vanilla TypeScript + Vite** with **zero runtime dependencies** (`~29 kB` gzipped for JS + CSS), HiDPI Canvas 2D rendering, and instant SVG vector export.

---

## Views & Output Layers

### Radial — Composers & Influences
Center-pulled Bézier curves connecting each node to its influences around a sortable ring, with living composers highlighted in red.

![Radial layout of classical composers and their influences](docs/screenshots/radial-composers.svg)

### Force-Directed — *Star Wars* + *Andor*
An underdamped spring-damper physics simulation with boundary bounce and **label bounding-box repulsion** so character names settle into readable clusters—combining Evelina Gabasova's Episodes I–VII interaction network with *Andor* characters bridged through Mon Mothma and Bail Organa.

![Force-directed layout of Star Wars and Andor characters](docs/screenshots/force-starwars.svg)

### Plot — Sorted Time-Series / Connections
Maps any active sort key along the X-axis against total connections on the Y-axis using 3-segment right-angle orthogonal routing.

![Plot layout with right-angle orthogonal connections](docs/screenshots/plot-composers.svg)

---

## Architecture

Hitch is organized into four independent layers inside `web/src/`:

1. **Data Layer (`types.ts`, `data/edgeListParser.ts`, `data/*Adapter.ts`)**
   - `buildGraphFromRelations()` normalizes any two-column relationship list into `HitchNode` and `HitchEdge` objects.
   - `DatasetSchema` declares domain nouns, sort keys, plot axes, and optional label formatters without leaking domain logic into the renderer.
   - Includes built-in adapters for **Composers** (`data/composers.txt`) and **Star Wars + Andor** (`web/src/data/starwars.json`), plus a **Load TSV/CSV** button for any custom two-column file.

2. **Ordering Layer (`layout/sorters.ts`)**
   - Sorts nodes by explicit attribute keys (birth year, death year, scene count, name) or tacit structural relationships (`degree`, `inDegree`, `outDegree`, original order).

3. **Projection Layer (`layout/layouts.ts`, `layout/forceSimulation.ts`)**
   - Projects the sorted graph into **Radial**, **Horizon**, **Grid**, **Plot**, or **Force** coordinates with eased transitions.

4. **Output Layer (`render/canvas.ts`, `render/svgExport.ts`)**
   - **HiDPI Canvas 2D** for 60fps pan, zoom, search auto-selection, and hover/click chain inspection.
   - **SVG Export** for crisp print and archival vector output, supporting **Circle**, **Rect**, and **SVG** node glyphs.

---

## Running Locally & Deploying to GitHub Pages

```bash
cd web
npm install
npm run dev
```

Open `http://localhost:5173/`.

To build a static bundle for **GitHub Pages** (`base: './'` is preconfigured in `web/vite.config.ts`):

```bash
cd web
npm run build
```

Deploy the generated `web/dist/` directory to GitHub Pages.

---

## Historical Archive

The original Processing sketches and compiled Java output are preserved in [`archive/`](archive/):

- `archive/Hitch.pde`
- `archive/display.pde`
- `archive/loadData.pde`
- `archive/compiled/display.java`
