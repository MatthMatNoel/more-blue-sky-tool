# More Blue Sky — Tools

Collection of small visual tools. Plain HTML/CSS/JS (ES modules), no build step.

Online: https://matthmatnoel.github.io/more-blue-sky-tool/

Works on phones too: preview on top, panels in tabs below (tap the active tab to hide them), long-press the preview to compare, exports open the share sheet.

## Run locally

```bash
python3 -m http.server 5173
```

Open http://localhost:5173. (ES modules need a local server; opening the file directly won't work.)

## Structure

```
index.html            hub listing all tools
shared/
  css/base.css        design tokens, font, buttons
  css/ui.css          tool layout: top bar, panels, stage, param controls
  js/dither/          dithering primitives: matrices, blue noise, error diffusion, tile glyphs, ASCII ramps
  js/ui/              schema-driven param panel, preset list, phone helpers (tabs, long-press, share sheet)
  js/presetStore.js   localStorage presets + JSON import/export
  vendor/opentype/    opentype.js 1.3.4 (MIT)
  fonts/              Absans
  favicon.svg
assets/samples/       test images
tools/
  image/              01 — dithering layers over a photo or animated procedural clouds
  font/               02 — dither / pixelate a font, export OTF
```

Add a new tool: create `tools/<name>/index.html`, link `../../shared/css/base.css` + `ui.css`, describe its params in a `schema.js` (same shape as the others) to get the param panel and presets for free, then add it to the list in `index.html`.

## Tool 01 — Image

Stack dithering layers over a photo, export only the dither as a transparent PNG or a vector SVG (real shapes, strokes and text; one group per layer, touching pixels merged into one outline like Illustrator’s Unite, blend modes and masks kept).

- **Algorithms**: threshold, Bayer, clustered dot, blue noise, white noise, 6 error-diffusion kernels, halftone (6 dot shapes, angle), pattern tiles (geometric / pinwheel / blocks), dashes with fixed / radial / swirl flow, ASCII (charsets or custom chars).
- **Tone source**: `Cloud (whiteness)` = min(R,G,B) — isolates white clouds from blue sky.
- **Procedural clouds** (`Nuages procéduraux` button): GPU fractal noise instead of a photo, same layers on top. Always a seamless loop: the noise lattice repeats after the loop, shifted by the distance drifted, which is why drift is a whole number of cloud sizes.
- **Animation export** (clouds only): the whole loop as a ZIP of transparent, lossless PNG frames, identical to the preview. Import as an image sequence in After Effects, Premiere, DaVinci…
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
| P | play / pause the clouds |
| ↑ ↓ | select layer |
| ⌘Z / ⇧⌘Z | undo / redo |
| ⌘E | export (PNG or SVG) |
| double-click a label | reset param |

### Code map (`tools/image/js`)

- `schema.js` — every layer param (single source of truth: UI, defaults, randomize, preset migration). Add a param here.
- `state.js` — store, undo/redo, session autosave.
- `presets.js` — built-in + user presets, JSON import/export.
- `render/` — tone field + summed-area table, matrices, binary/diffusion, glyphs, layer shapes (`layers.js`) sent to a pen: canvas (`pens.js` → preview / PNG) or SVG (`svg.js` → vector export), cached compositor.
- `clouds/` — cloud params (`schema.js`) and WebGL2 generator (`clouds.js`).
- `export/` — PNG sequence (`pngSequence.js`) and ZIP writer (`zip.js`). No dependency.
- `ui/` — param panel, layer list, preset list.

## Tool 02 — Font

Load a font (TTF, OTF, WOFF — not WOFF2), apply a dither / pixel style, preview any text, download the modified font as `.otf`.

- **How it works**: each glyph is rasterized on a grid (`Grid` = cells per em) anchored on the baseline, so patterns line up from letter to letter. Cells are dithered, then rebuilt as vector shapes (merged rectangles, circles, diamonds, crosses, tiles, or ASCII characters taken from the font itself).
- **Shading**: Solid, Gradient (angle, from → to), Core (dense in the middle of strokes), Edge (dense on the outline).
- **Export**: keeps unicode mapping, advance widths and vertical metrics. Kerning and ligatures are not copied (the preview doesn't apply kerning either, so it matches the export).
- **Presets**: same system as Image (`mbs.font.presets`), JSON import/export.
- Shortcuts: Space (hold) original · O outline · R / Shift+R randomize · ⌘Z undo · ⌘E export.
