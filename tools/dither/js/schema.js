import { CHARSETS } from '../../../shared/js/dither/charsets.js';

// Single source of truth for layer parameters.
// UI controls, defaults, randomize and preset migration are all derived from PARAMS.
// To add a parameter: add one entry here. Old presets get its default automatically.

export const ALGOS = {
  // binary, grid based
  threshold: { label: 'Threshold', family: 'binary' },
  bayer:     { label: 'Bayer (ordered)', family: 'binary' },
  cluster:   { label: 'Clustered dot', family: 'binary' },
  bluenoise: { label: 'Blue noise', family: 'binary' },
  noise:     { label: 'White noise', family: 'binary' },
  floyd:     { label: 'Floyd–Steinberg', family: 'diffusion' },
  atkinson:  { label: 'Atkinson', family: 'diffusion' },
  jarvis:    { label: 'Jarvis–Judice–Ninke', family: 'diffusion' },
  stucki:    { label: 'Stucki', family: 'diffusion' },
  burkes:    { label: 'Burkes', family: 'diffusion' },
  sierra:    { label: 'Sierra lite', family: 'diffusion' },
  // shape based
  halftone:  { label: 'Halftone', family: 'halftone' },
  tiles:     { label: 'Pattern tiles', family: 'tiles' },
  dashes:    { label: 'Dashes / flow', family: 'dashes' },
  ascii:     { label: 'ASCII', family: 'ascii' },
};

export { CHARSETS };

const fam = (...f) => (l) => f.includes(ALGOS[l.algo]?.family);
const isPixel = fam('binary', 'diffusion');

export const GROUPS = ['Algorithm', 'Tone', 'Shape', 'Mask', 'Color'];

/**
 * type: number | enum | bool | color
 * random: false to keep value on randomize
 * when(layer): visibility
 */
export const PARAMS = [
  // ── Algorithm
  { key: 'algo', group: 'Algorithm', type: 'enum', label: 'Type', default: 'bayer', options: Object.keys(ALGOS), optionLabels: Object.fromEntries(Object.entries(ALGOS).map(([k, v]) => [k, v.label])) },
  { key: 'cell', group: 'Algorithm', type: 'number', label: 'Cell size', min: 1, max: 96, step: 1, default: 6, unit: 'px' },
  { key: 'matrix', group: 'Algorithm', type: 'enum', label: 'Matrix', default: '4', options: ['2', '4', '8', '16'], when: (l) => l.algo === 'bayer' },
  { key: 'diffusion', group: 'Algorithm', type: 'number', label: 'Diffusion', min: 0, max: 1.2, step: 0.01, default: 1, when: fam('diffusion') },
  { key: 'serpentine', group: 'Algorithm', type: 'bool', label: 'Serpentine', default: true, when: fam('diffusion') },
  { key: 'seed', group: 'Algorithm', type: 'number', label: 'Seed', min: 0, max: 9999, step: 1, default: 1, when: (l) => ['noise', 'tiles', 'dashes'].includes(l.algo) },

  // ── Tone
  { key: 'source', group: 'Tone', type: 'enum', label: 'Source', default: 'cloud', options: ['cloud', 'luma', 'red', 'green', 'blue', 'saturation'],
    optionLabels: { cloud: 'Cloud (whiteness)', luma: 'Luminance', red: 'Red', green: 'Green', blue: 'Blue', saturation: 'Saturation' } },
  { key: 'brightness', group: 'Tone', type: 'number', label: 'Brightness', min: -1, max: 1, step: 0.01, default: 0 },
  { key: 'contrast', group: 'Tone', type: 'number', label: 'Contrast', min: -1, max: 1, step: 0.01, default: 0.2 },
  { key: 'gamma', group: 'Tone', type: 'number', label: 'Gamma', min: 0.2, max: 3, step: 0.01, default: 1 },
  { key: 'invert', group: 'Tone', type: 'bool', label: 'Invert', default: false },

  // ── Shape
  { key: 'pixelShape', group: 'Shape', type: 'enum', label: 'Pixel', default: 'square', options: ['square', 'circle', 'diamond', 'cross'], when: isPixel },
  { key: 'gap', group: 'Shape', type: 'number', label: 'Gap', min: 0, max: 0.9, step: 0.01, default: 0, when: isPixel },
  { key: 'dotShape', group: 'Shape', type: 'enum', label: 'Dot', default: 'circle', options: ['circle', 'square', 'diamond', 'line', 'cross', 'ring'], when: fam('halftone') },
  { key: 'angle', group: 'Shape', type: 'number', label: 'Angle', min: 0, max: 180, step: 1, default: 0, unit: '°', when: fam('halftone', 'dashes') },
  { key: 'sizeMin', group: 'Shape', type: 'number', label: 'Size min', min: 0, max: 1, step: 0.01, default: 0, when: fam('halftone') },
  { key: 'sizeMax', group: 'Shape', type: 'number', label: 'Size max', min: 0, max: 1.6, step: 0.01, default: 1.05, when: fam('halftone') },
  { key: 'tileSet', group: 'Shape', type: 'enum', label: 'Tile set', default: 'geometric', options: ['geometric', 'pinwheel', 'blocks', 'mixed'], optionLabels: { geometric: 'Geo', pinwheel: 'Pinwheel', blocks: 'Blocks', mixed: 'Mixed' }, when: fam('tiles') },
  { key: 'variation', group: 'Shape', type: 'number', label: 'Variation', min: 0, max: 1, step: 0.01, default: 0.25, when: fam('tiles') },
  { key: 'gridLines', group: 'Shape', type: 'bool', label: 'Grid lines', default: false, when: fam('tiles') },
  { key: 'flow', group: 'Shape', type: 'enum', label: 'Flow', default: 'fixed', options: ['fixed', 'radial', 'swirl'], when: fam('dashes') },
  { key: 'flowX', group: 'Shape', type: 'number', label: 'Center X', min: 0, max: 100, step: 1, default: 70, unit: '%', when: (l) => l.algo === 'dashes' && l.flow !== 'fixed' },
  { key: 'flowY', group: 'Shape', type: 'number', label: 'Center Y', min: 0, max: 100, step: 1, default: 60, unit: '%', when: (l) => l.algo === 'dashes' && l.flow !== 'fixed' },
  { key: 'dashLength', group: 'Shape', type: 'number', label: 'Length', min: 0, max: 4, step: 0.01, default: 1.6, when: fam('dashes') },
  { key: 'dashWidth', group: 'Shape', type: 'number', label: 'Thickness', min: 0.05, max: 1, step: 0.01, default: 0.45, when: fam('dashes') },
  { key: 'jitter', group: 'Shape', type: 'number', label: 'Jitter', min: 0, max: 1, step: 0.01, default: 0.3, when: fam('dashes') },
  { key: 'charset', group: 'Shape', type: 'enum', label: 'Charset', default: 'standard', options: [...Object.keys(CHARSETS), 'custom'], when: fam('ascii') },
  { key: 'chars', group: 'Shape', type: 'text', label: 'Chars', default: ' .oO@', maxLength: 64, when: (l) => l.algo === 'ascii' && l.charset === 'custom' },
  { key: 'font', group: 'Shape', type: 'enum', label: 'Font', default: 'mono', options: ['mono', 'absans'], optionLabels: { mono: 'Mono', absans: 'Absans' }, when: fam('ascii') },
  { key: 'charScale', group: 'Shape', type: 'number', label: 'Char size', min: 0.4, max: 2, step: 0.01, default: 1.15, when: fam('ascii') },
  { key: 'charDither', group: 'Shape', type: 'bool', label: 'Dither ramp', default: true, when: fam('ascii') },

  // ── Mask
  { key: 'toneMin', group: 'Mask', type: 'number', label: 'Tone min', min: 0, max: 1, step: 0.01, default: 0, random: false },
  { key: 'toneMax', group: 'Mask', type: 'number', label: 'Tone max', min: 0, max: 1, step: 0.01, default: 1, random: false },
  { key: 'maskSoft', group: 'Mask', type: 'number', label: 'Softness', min: 0, max: 0.5, step: 0.01, default: 0, random: false },
  { key: 'region', group: 'Mask', type: 'bool', label: 'Region', default: false, random: false },
  { key: 'rx', group: 'Mask', type: 'number', label: 'X', min: 0, max: 100, step: 1, default: 0, unit: '%', random: false, when: (l) => l.region },
  { key: 'ry', group: 'Mask', type: 'number', label: 'Y', min: 0, max: 100, step: 1, default: 30, unit: '%', random: false, when: (l) => l.region },
  { key: 'rw', group: 'Mask', type: 'number', label: 'Width', min: 0, max: 100, step: 1, default: 100, unit: '%', random: false, when: (l) => l.region },
  { key: 'rh', group: 'Mask', type: 'number', label: 'Height', min: 0, max: 100, step: 1, default: 20, unit: '%', random: false, when: (l) => l.region },
  { key: 'regionInvert', group: 'Mask', type: 'bool', label: 'Invert region', default: false, random: false, when: (l) => l.region },
  { key: 'knockout', group: 'Mask', type: 'bool', label: 'Hide below', default: true, random: false, when: (l) => l.region },

  // ── Color
  { key: 'color', group: 'Color', type: 'color', label: 'Ink', default: '#ffffff', random: false },
  { key: 'opacity', group: 'Color', type: 'number', label: 'Opacity', min: 0, max: 1, step: 0.01, default: 1, random: false },
  { key: 'blend', group: 'Color', type: 'enum', label: 'Blend', default: 'source-over', random: false,
    options: ['source-over', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'difference', 'destination-out'],
    optionLabels: { 'source-over': 'Normal', multiply: 'Multiply', screen: 'Screen', overlay: 'Overlay', darken: 'Darken', lighten: 'Lighten', difference: 'Difference', 'destination-out': 'Erase below' } },
];

export const PARAM_BY_KEY = Object.fromEntries(PARAMS.map((p) => [p.key, p]));

/** Config for the shared param panel (shared/js/ui/params.js). */
export const PANEL_SCHEMA = {
  params: PARAMS,
  groups: GROUPS,
  closedGroups: ['Mask'],
  algos: ALGOS,
  familyLabels: { binary: 'Ordered / noise', diffusion: 'Error diffusion', halftone: 'Shapes', tiles: 'Shapes', dashes: 'Shapes', ascii: 'Shapes' },
  help: {
    cell: 'Taille d’une cellule en pixels de travail',
    source: 'Canal utilisé pour la densité. Cloud = blancheur, isole les nuages du ciel bleu',
    toneMin: 'Le calque n’apparaît que dans cette plage de tons',
    maskSoft: 'Transition tramée aux bords de la plage',
    region: 'Limite le calque à un rectangle',
    knockout: 'Efface les calques du dessous dans la région',
    charDither: 'Mélange les caractères voisins pour des dégradés plus doux',
    diffusion: 'Quantité d’erreur propagée',
    variation: 'Mélange aléatoire de motifs voisins',
  },
};

export function defaultLayer(overrides = {}) {
  const l = { id: uid(), name: 'Layer', visible: true };
  for (const p of PARAMS) l[p.key] = p.default;
  return normalizeLayer({ ...l, ...overrides });
}

/** Coerce any raw object (old preset, imported JSON) into a valid layer. Unknown keys dropped. */
export function normalizeLayer(raw = {}) {
  const l = {
    id: typeof raw.id === 'string' ? raw.id : uid(),
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.slice(0, 40) : 'Layer',
    visible: raw.visible !== false,
  };
  for (const p of PARAMS) l[p.key] = coerce(p, raw[p.key]);
  return l;
}

export function coerce(p, v) {
  switch (p.type) {
    case 'number': {
      const n = typeof v === 'number' ? v : parseFloat(v);
      if (!Number.isFinite(n)) return p.default;
      return Math.min(p.max, Math.max(p.min, n));
    }
    case 'enum': {
      const s = String(v);
      return p.options.includes(s) ? s : p.default;
    }
    case 'bool':
      return typeof v === 'boolean' ? v : p.default;
    case 'text':
      return typeof v === 'string' && v.length ? v.slice(0, p.maxLength || 64) : p.default;
    case 'color':
      return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : p.default;
  }
  return p.default;
}

export function isVisible(p, layer) {
  return !p.when || p.when(layer);
}

/** Randomize the visible, randomizable params of a layer (keeps color/mask). */
export function randomizeLayer(layer, { algo = false } = {}) {
  const next = { ...layer };
  if (algo) {
    const keys = Object.keys(ALGOS);
    next.algo = keys[Math.floor(Math.random() * keys.length)];
  }
  for (const p of PARAMS) {
    if (p.key === 'algo' || p.random === false || !isVisible(p, next)) continue;
    if (p.type === 'number') {
      let v;
      if (p.key === 'cell') v = Math.round(2 + Math.random() ** 2 * 22);
      else if (p.key === 'gamma') v = 0.5 + Math.random() * 1.5;
      else if (p.key === 'brightness' || p.key === 'contrast') v = (Math.random() - 0.5) * 0.8;
      else v = p.min + Math.random() * (p.max - p.min);
      next[p.key] = coerce(p, Math.round(v / p.step) * p.step);
    } else if (p.type === 'enum') {
      next[p.key] = p.options[Math.floor(Math.random() * p.options.length)];
    } else if (p.type === 'bool' && p.key !== 'invert') {
      next[p.key] = Math.random() < 0.5;
    }
  }
  return normalizeLayer(next);
}

export function uid() {
  return Math.random().toString(36).slice(2, 10);
}
