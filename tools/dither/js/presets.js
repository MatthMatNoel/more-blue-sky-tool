// Presets: built-ins + user presets in localStorage, JSON import/export.
// A preset only stores the layer stack. Every layer goes through normalizeLayer() on load,
// so presets stay valid when params are added, renamed (missing → default) or removed (ignored).

import { normalizeLayer, uid } from './schema.js';

const STORE_KEY = 'mbs.dither.presets';
export const PRESET_FORMAT = 1;

export const BUILTIN = [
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

export function loadUserPresets() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) || '[]');
    return Array.isArray(raw) ? raw.filter(validPreset) : [];
  } catch {
    return [];
  }
}

function saveUserPresets(list) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

function validPreset(p) {
  return p && typeof p.name === 'string' && Array.isArray(p.layers);
}

/** Strip runtime ids; store only meaningful values. */
function serializeLayers(layers) {
  return layers.map(({ id, ...rest }) => rest);
}

export function addUserPreset(name, layers) {
  const list = loadUserPresets();
  const existing = list.find((p) => p.name === name);
  const entry = { id: existing?.id || 'u-' + uid(), name, format: PRESET_FORMAT, savedAt: Date.now(), layers: serializeLayers(layers) };
  const next = existing ? list.map((p) => (p.id === existing.id ? entry : p)) : [...list, entry];
  saveUserPresets(next);
  return entry;
}

export function deleteUserPreset(id) {
  saveUserPresets(loadUserPresets().filter((p) => p.id !== id));
}

/** Turn any preset into a fresh, valid layer stack (new ids). */
export function instantiate(preset) {
  return preset.layers.map((raw) => normalizeLayer({ ...raw, id: uid() }));
}

export function exportPresetsJSON() {
  return JSON.stringify({ app: 'mbs-dither', format: PRESET_FORMAT, presets: loadUserPresets() }, null, 2);
}

/** Merge presets from a JSON file. Same name → replaced. Returns count imported. */
export function importPresetsJSON(text) {
  const data = JSON.parse(text);
  const incoming = (Array.isArray(data) ? data : data.presets || [data]).filter(validPreset);
  const list = loadUserPresets();
  for (const p of incoming) {
    const entry = { id: 'u-' + uid(), name: p.name, format: PRESET_FORMAT, savedAt: Date.now(), layers: p.layers };
    const i = list.findIndex((x) => x.name === p.name);
    if (i >= 0) list[i] = entry; else list.push(entry);
  }
  saveUserPresets(list);
  return incoming.length;
}
