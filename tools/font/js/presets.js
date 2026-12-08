// Font presets: built-ins + user presets. Params always go through normalizeParams() on load,
// so presets keep working when params are added or changed.

import { normalizeParams } from './schema.js';
import { createPresetStore } from '../../../shared/js/presetStore.js';

export const BUILTIN = [
  { id: 'f-pixel', name: 'Pixel 16', params: { algo: 'threshold', resolution: 16 } },
  { id: 'f-pixel-fine', name: 'Pixel fin', params: { algo: 'threshold', resolution: 44 } },
  { id: 'f-dots', name: 'Points ronds', params: { algo: 'threshold', resolution: 22, pixelShape: 'circle', gap: 0.08, weight: 0.05 } },
  { id: 'f-bayer-grad', name: 'Bayer dégradé', params: { algo: 'bayer', matrix: '4', resolution: 48, shading: 'gradient', gradAngle: 90, gradFrom: 1, gradTo: 0.12 } },
  { id: 'f-halftone', name: 'Halftone core', params: { algo: 'halftone', resolution: 34, shading: 'inner', depth: 4, sizeMin: 0.2, sizeMax: 1.15 } },
  { id: 'f-blue-edge', name: 'Blue noise edge', params: { algo: 'bluenoise', resolution: 64, shading: 'edge', depth: 4, density: 0.05 } },
  { id: 'f-atkinson', name: 'Atkinson core', params: { algo: 'atkinson', resolution: 56, shading: 'inner', depth: 6 } },
  { id: 'f-tiles', name: 'Tuiles', params: { algo: 'tiles', tileSet: 'geometric', resolution: 18, shading: 'inner', depth: 2.5, variation: 0.3 } },
  { id: 'f-pinwheel', name: 'Pinwheel', params: { algo: 'tiles', tileSet: 'pinwheel', resolution: 14, variation: 0.2 } },
  { id: 'f-ascii', name: 'ASCII', params: { algo: 'ascii', charset: 'standard', resolution: 30, shading: 'inner', depth: 3, charScale: 1.3 } },
  { id: 'f-ascii-01', name: 'ASCII 01', params: { algo: 'ascii', charset: 'binary', resolution: 22, charScale: 1.1 } },
];

const store = createPresetStore({ key: 'mbs.font.presets', app: 'mbs-font', validate: (p) => p.params && typeof p.params === 'object' });

export const loadUserPresets = store.load;
export const deleteUserPreset = store.remove;
export const exportPresetsJSON = store.exportJSON;
export const importPresetsJSON = store.importJSON;
export const addUserPreset = (name, params) => store.add(name, { params: { ...params } });
export const presetParams = (preset) => normalizeParams(preset.params);
