# Hitch

**A lightweight, dataset-agnostic visualization engine for relationships in data.**

Every string or number in a column relates to one or more others of the same kind—classical composers and their influences, *Star Wars* and *Andor* characters who know one another, transit stations along rapid-transit lines, actors, plant lineages, or genomes. **Hitch** separates that simple relational data model from the ordering, spatial projection, and output layers on top of it.

Built with **Vanilla TypeScript + Vite** with **zero runtime dependencies** (`~33 kB` gzipped for JS + CSS), HiDPI Canvas 2D rendering, and instant SVG vector export.

---

## Views & Output Layers

### Geo — MBTA Rapid Transit
A cosine-corrected geographic projection (`cos(meanLat)`) for datasets with latitude and longitude attributes—rendering Boston's Red, Orange, Blue, Green, and Silver lines with official MBTA colors, transfer hubs, and overlap-free station labels.

![Geo layout of the MBTA Rapid Transit network](docs/screenshots/geo-mbta.svg)

### Force-Directed — *Star Wars* + *Andor*
An underdamped spring-damper physics simulation with boundary bounce and **label bounding-box repulsion** so character names settle into readable clusters—combining Evelina Gabasova's Episodes I–VII interaction network with *Andor* characters bridged through Mon Mothma and Bail Organa (shown with **Qui-Gon** selected).

![Force-directed layout of Star Wars and Andor characters with Qui-Gon selected](docs/screenshots/force-starwars-quigon.svg)

### Radial — Composers & Influences
Center-pulled Bézier curves connecting each node to its influences around a sortable ring, with living composers highlighted in red (sorted by **Connections** with **Stravinsky, Igor** selected).

![Radial layout of classical composers and their influences with Stravinsky selected](docs/screenshots/radial-composers-stravinsky.svg)

### Plot — Sorted Time-Series / Connections
Maps any active sort key along the X-axis against total connections on the Y-axis using 3-segment right-angle orthogonal routing (shown sorted by **Scenes** with **C-3PO** selected).

![Plot layout of Star Wars and Andor characters with C-3PO selected](docs/screenshots/plot-starwars.svg)

---

## Architecture

Hitch is organized into four independent layers inside `web/src/`:

1. **Data Layer (`types.ts`, `data/edgeListParser.ts`, `data/*Adapter.ts`)**
   - `buildGraphFromRelations()` normalizes any two-column relationship list into `HitchNode` and `HitchEdge` objects with optional semantic colors and geographic coordinates.
   - `DatasetSchema` declares domain nouns, sort keys, plot axes, geo keys, and optional label formatters without leaking domain logic into the renderer.
   - Includes built-in adapters for **Composers** (`data/composers.txt`), **Star Wars + Andor** (`web/src/data/starwars.json`), and **MBTA Rapid Transit** (`web/src/data/mbtaAdapter.ts`), plus a **Load TSV/CSV** button for any custom two-column file.

2. **Ordering Layer (`layout/sorters.ts`)**
   - Sorts nodes by explicit attribute keys (birth year, death year, scene count, transit line, name) or tacit structural relationships (`degree`, `inDegree`, `outDegree`, original order).

3. **Projection Layer (`layout/layouts.ts`, `layout/forceSimulation.ts`, `layout/geoLabels.ts`)**
   - Projects the sorted graph into **Radial**, **Horizon**, **Grid**, **Plot**, **Force**, or **Geo** coordinates with eased transitions (automatically hiding **Geo** for datasets without coordinates).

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
