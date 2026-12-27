# Earth POIs — 3D Map

A single-page web app that plots the Minecraft points of interest from
`2026-02-05-earth.json` in 3D. X and Z are the horizontal coordinates and
**Y is the height**, rendered vertically.

## Features

- 3D markers, labels, and dashed height lines for every POI, on a ground
  grid with coloured X (red), Y (green), and Z (blue) axes
- Drag to rotate, scroll/pinch to zoom, right-drag to pan
- Sidebar listing every POI with its `X · Y · Z` coordinates, height, and
  distance from Home, plus a name filter
- Click a list entry or a 3D marker to fly the camera to that POI
- Height (Y) exaggeration slider (×1–×30, default ×10) — the POIs only span
  Y 62–75 while X/Z span thousands of blocks, so heights would otherwise be
  invisible. "True scale (×1)", "Top view", and "Reset view" are also provided
- Hover tooltips, label / height-line toggles, and a responsive layout
- **Export POIs (JSON)** — downloads the currently displayed POIs as a JSON
  array in the same `{x, y, z, label}` format as `2026-02-05-earth.json`
- **Add a POI** — add a POI (label, X, Y, Z) to the selected server from
  the site itself; it is persisted in the database and included when the
  server's POIs are exported
- **Server selector** — switch between previously uploaded servers (name,
  address, and POI count shown); only the selected server's POIs are displayed
- **Upload a server** — provide a POI JSON file plus a server name, address,
  and description to store a new server in the database. Malformed JSON and
  files not matching the `{x, y, z, label}` schema are rejected. When the
  database is empty the page prompts the user to upload a file

## Project layout

| File | Purpose |
| --- | --- |
| `index.html` | The entire app: markup, styles, and the Three.js scene. No build step. |
| `server.js` | Node.js (stdlib only) server: serves the site and a JSON API backed by a SQLite database (`pois.db`, via the built-in `node:sqlite`). |
| `2026-02-05-earth.json` | Example POI data in the upload/export format; used as a fallback when the database has no servers yet. |
| `README.md` | This file. |
| `Smolfile` | SmolVM environment definition used to run the coding agent; not needed to run the app. |

## Dependencies

There is **nothing to install** for the app itself — no `package.json`, no
build tools, no bundler.

You need only:

1. **A modern web browser** with JavaScript and WebGL enabled
   (recent Chrome, Firefox, Safari, or Edge).
2. **An internet connection** — Three.js `0.160.0` and its `OrbitControls`
   addon are loaded from the jsDelivr CDN via an import map in `index.html`.
   If you want to run fully offline, download those files and point the
   import map at local copies instead.
3. **A static file server** — any one of the following (all use only the
   runtime's standard library / no extra packages):
   - **Python 3** (recommended)
   - **Node.js 18+**, e.g. via `npx serve` (downloads the `serve` package on
     first use), or any other static server such as VS Code's Live Server.

> Serve over HTTP rather than opening `index.html` directly from disk: the
> app fetches `2026-02-05-earth.json` relative to the page. (An embedded
> fallback copy of the data exists so the page still renders from `file://`,
> but a server is the supported way to run it.)

## Running the app

### Option 1 — Node.js server (recommended, persistent)

```bash
node server.js          # http://localhost:8000  (PORT / POI_DB env vars)
```

Servers and their POIs are stored in a SQLite database (`pois.db`) and
served through a small JSON API (`GET /api/servers`, `GET /api/servers/:id`,
`POST /api/servers`, `POST /api/servers/:id/pois`,
`GET /api/servers/:id/export`). The site loads the first stored server on
startup; if the database is empty it shows a prompt to upload a JSON file
instead (falling back to `2026-02-05-earth.json` only when the API itself
is unavailable, e.g. under a plain static server).

### Option 2 — Any static file server

```bash
python3 -m http.server 8000   # or: npx serve .
```

Then open the printed URL. Without `server.js` there is no database — the
page falls back to `2026-02-05-earth.json`.

## Data format

`2026-02-05-earth.json` is a JSON array of POI objects:

```json
[
  { "x": -194, "y": 72, "z": 313, "label": "Home" }
]
```

- `x`, `y`, `z` — integer block coordinates (Y is height).
- `label` — display name shown in the sidebar and as a 3D label.

Upload validation requires those four fields (finite numbers for `x`/`y`/`z`,
non-empty `label`); extra keys are ignored and only the four fields are
stored. The app ignores entries whose coordinates are not finite numbers.

## Contributing

Contributions are welcome — bug fixes, new POIs, and UI/UX improvements.

### Getting set up

1. Fork the repository and clone your fork.
2. Start a local server as described above (Python or Node).
3. Make your change, then verify it in the browser (see "Testing" below).

### Making changes

- **Keep it dependency-free and build-free.** The app is intentionally a
  single `index.html` plus a JSON data file. Prefer plain HTML/CSS/JS and
  the existing Three.js CDN import over adding packages or a build step.
  If you do need a new library, load it from a CDN pinned to an exact
  version, as Three.js already is.
- **Adding or editing POIs:** edit `2026-02-05-earth.json`, and update the
  embedded `FALLBACK` array in `index.html` to match — the fallback is only
  used when the JSON cannot be fetched (e.g. opening the file directly).
- **UI changes:** keep the sidebar/3D layout responsive, and make sure
  markers, labels, and the HUD still read well when zoomed in and out.
- **Don't commit** local server processes, screenshots, or editor files.

### Testing

There is no automated test suite yet. Before submitting, check manually:

1. The page loads with no console errors and all POIs appear in the list
   and in the 3D scene.
2. Dragging rotates, scrolling zooms, and clicking a marker or list entry
   focuses the camera on the right POI.
3. The Y-exaggeration slider, label/height-line toggles, Top view, and
   Reset view all still work.
4. The sidebar range stats (X / Y / Z) match the JSON data.
5. The layout still works in a narrow window (sidebar stacks above the
   3D view).

### Submitting

1. Create a branch for your change, e.g. `git checkout -b add-poi-name`.
2. Commit focused changes with a clear message describing what changed and
   why.
3. Open a pull request against `main`, describing the change and how you
   tested it. Screenshots of the 3D view are appreciated for visual changes.
