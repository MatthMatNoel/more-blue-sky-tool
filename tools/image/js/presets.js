// Presets: built-ins + user presets in localStorage, JSON import/export.
// A preset stores the layer stack, plus the cloud params when saved from procedural clouds. Every layer goes through normalizeLayer() on load,
// so presets stay valid when params are added, renamed (missing → default) or removed (ignored).

import { normalizeLayer, uid } from './schema.js';
import { normalizeClouds } from './clouds/schema.js';
import { createPresetStore } from '../../../shared/js/presetStore.js';

// Storage keys keep the old "dither" name so presets saved before the rename still load.
const STORE_KEY = 'mbs.dither.presets';
export const PRESET_FORMAT = 1;

export const BUILTIN = [
  {
    // look of the More Blue Sky website
    id: 'b-site-clouds', name: 'Site clouds', builtin: true,
    layers: [{ name: 'Tiles', algo: 'tiles', tileSet: 'geometric', cell: 16, variation: 0.32, source: 'cloud', contrast: 0.2 }],
    clouds: { cover: 0.5, size: 14, stretch: 1, detail: 0.55, sharpness: 6, top: 0.2, driftX: 1, driftY: 0, evolution: 3 },
  },
  {
    id: 'b-sky-pixels', name: 'Sky pixels', builtin: true,
    layers: [{ name: 'Bayer', algo: 'bayer', matrix: '4', cell: 6, source: 'cloud', contrast: 0.35 }],
  },
  {
    id: 'b-halftone', name: 'Halftone sky', builtin: true,
    layers: [{ name: 'Dots', algo: 'halftone', cell: 12, source: 'cloud', contrast: 0.3, sizeMin: 0.08, sizeMax: 1.1, dotShape: 'circle' }],
  },
  {
    id: 'b-fine-coarse', name: 'Fine + coarse band', builtin: true,
    layers: [
      { name: 'Coarse band', algo: 'bayer', matrix: '2', cell: 22, gap: 0.22, source: 'cloud', contrast: 0.2, region: true, knockout: true, rx: 0, ry: 56, rw: 100, rh: 18 },
      { name: 'Fine', algo: 'bluenoise', cell: 3, source: 'cloud', contrast: 0.25 },
    ],
  },
  {
    id: 'b-ascii', name: 'ASCII sky', builtin: true,
    layers: [{ name: 'ASCII', algo: 'ascii', charset: 'standard', cell: 9, charScale: 1.2, font: 'mono', source: 'cloud', contrast: 0.3 }],
  },
  {
    id: 'b-ascii-band', name: 'ASCII band', builtin: true,
    layers: [
      { name: 'ASCII band', algo: 'ascii', charset: 'binary', cell: 14, charScale: 1.1, source: 'cloud', contrast: 0.4, region: true, knockout: true, rx: 0, ry: 38, rw: 100, rh: 16 },
      { name: 'Fine', algo: 'bluenoise', cell: 3, source: 'cloud', contrast: 0.25 },
    ],
  },
  {
    id: 'b-tiles', name: 'Azulejo tiles', builtin: true,
    layers: [{ name: 'Tiles', algo: 'tiles', tileSet: 'geometric', cell: 28, variation: 0.35, source: 'cloud', contrast: 0.4 }],
  },
  {
    id: 'b-pinwheel', name: 'Pinwheel grid', builtin: true,
    layers: [{ name: 'Pinwheel', algo: 'tiles', tileSet: 'pinwheel', cell: 18, gridLines: true, variation: 0.2, source: 'cloud', contrast: 0.5, color: '#1a1aff', invert: true }],
  },
  {
    id: 'b-swirl', name: 'Swirl flow', builtin: true,
    layers: [{ name: 'Swirl', algo: 'dashes', flow: 'swirl', cell: 10, dashLength: 2.2, dashWidth: 0.5, jitter: 0.35, source: 'cloud', contrast: 0.3 }],
  },
  {
    id: 'b-atkinson', name: 'Atkinson soft', builtin: true,
    layers: [{ name: 'Atkinson', algo: 'atkinson', cell: 3, source: 'cloud', contrast: 0.15 }],
  },
  {
    id: 'b-tone-split', name: 'Tone split', builtin: true,
    layers: [
      { name: 'Highlights', algo: 'cluster', cell: 3, source: 'cloud', toneMin: 0.6, maskSoft: 0.08 },
      { name: 'Mids big', algo: 'bayer', matrix: '4', cell: 12, gap: 0.15, source: 'cloud', toneMin: 0.25, toneMax: 0.6, maskSoft: 0.08 },
    ],
  },
];

const store = createPresetStore({ key: STORE_KEY, app: 'mbs-dither', format: PRESET_FORMAT, validate: (p) => Array.isArray(p.layers) });

export const loadUserPresets = store.load;
export const deleteUserPreset = store.remove;
export const exportPresetsJSON = store.exportJSON;
export const importPresetsJSON = store.importJSON;

/** Strip runtime ids; store only meaningful values. */
export function addUserPreset(name, layers, clouds) {
  return store.add(name, { layers: layers.map(({ id, ...rest }) => rest), ...(clouds && { clouds }) });
}

/** Cloud params of a preset on top of the current ones (format and loop length stay when it has none). */
export const presetClouds = (preset, current) => (preset.clouds ? normalizeClouds({ ...current, ...preset.clouds }) : current);

/** Turn any preset into a fresh, valid layer stack (new ids). */
export function instantiate(preset) {
  return preset.layers.map((raw) => normalizeLayer({ ...raw, id: uid() }));
}
