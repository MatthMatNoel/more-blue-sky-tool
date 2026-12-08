# More Blue Sky — Tools

Collection of small visual tools. Plain HTML/CSS/JS (ES modules), no build step.

## Run

```bash
python3 -m http.server 5173
```

Open http://localhost:5173. (ES modules need a local server; opening the file directly won't work.)

## Structure

```
index.html            hub listing all tools
shared/
  css/base.css        design tokens, font, buttons — used by every tool
  fonts/              Absans
assets/samples/       test images
tools/
  dither/             01 — dithering layers over a photo
```

Add a new tool: create `tools/<name>/index.html`, link `../../shared/css/base.css`, add it to the list in `index.html`.

## Tool 01 — Dither

Stack dithering layers over a photo, export only the dither as a transparent PNG.

- **Algorithms**: threshold, Bayer, clustered dot, blue noise, white noise, 6 error-diffusion kernels, halftone (6 dot shapes, angle), pattern tiles (geometric / pinwheel / blocks), dashes with fixed / radial / swirl flow, ASCII (charsets or custom chars).
- **Tone source**: `Cloud (whiteness)` = min(R,G,B) — isolates white clouds from blue sky.
- **Masks per layer**: tone range (with dithered softness) and rectangular region. `Hide below` (on by default) clears the layers underneath inside the region.
- **Working resolution**: preview and export use the same grid, so export = preview. Export scale ×1–×8 (nearest neighbour for pixels, vector-sharp for shapes).
- **Presets**: saved in the browser (localStorage), export/import as JSON. Presets go through `normalizeLayer()` on load, so they keep working when params are added or changed — missing values get defaults, unknown ones are ignored.

### Shortcuts

| Key | Action |
| --- | --- |
| Space (hold) | compare with original |
| H | toggle photo |
| R / Shift+R | randomize params / algorithm + params |
| N | new layer |
| ↑ ↓ | select layer |
| ⌘Z / ⇧⌘Z | undo / redo |
| ⌘E | export PNG |
| double-click a label | reset param |

### Code map (`tools/dither/js`)

- `schema.js` — every layer param (single source of truth: UI, defaults, randomize, preset migration). Add a param here.
- `state.js` — store, undo/redo, session autosave.
- `presets.js` — built-in + user presets, JSON import/export.
- `render/` — tone field + summed-area table, matrices, binary/diffusion, glyphs, layer drawing, cached compositor.
- `ui/` — param panel, layer list, preset list.
