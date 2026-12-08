// Font tool params — single source of truth (UI, defaults, randomize, preset migration).
// To add a param: add one entry to PARAMS. Old presets get its default automatically.

import { CHARSETS } from '../../../shared/js/dither/charsets.js';

export const ALGOS = {
  threshold: { label: 'Pixel', family: 'binary' },
  bayer:     { label: 'Bayer (ordered)', family: 'binary' },
  cluster:   { label: 'Clustered dot', family: 'binary' },
  bluenoise: { label: 'Blue noise', family: 'binary' },
  noise:     { label: 'White noise', family: 'binary' },
  floyd:     { label: 'Floyd–Steinberg', family: 'diffusion' },
  atkinson:  { label: 'Atkinson', family: 'diffusion' },
  jarvis:    { label: 'Jarvis–Judice–Ninke', family: 'diffusion' },
  halftone:  { label: 'Halftone', family: 'halftone' },
  tiles:     { label: 'Pattern tiles', family: 'tiles' },
  ascii:     { label: 'ASCII', family: 'ascii' },
};

const fam = (...f) => (p) => f.includes(ALGOS[p.algo]?.family);
const isPixel = fam('binary', 'diffusion');

export const GROUPS = ['Algorithm', 'Tone', 'Shape'];

export const PARAMS = [
  // ── Algorithm
  { key: 'algo', group: 'Algorithm', type: 'enum', label: 'Type', default: 'threshold', options: Object.keys(ALGOS) },
  { key: 'resolution', group: 'Algorithm', type: 'number', label: 'Grid', min: 4, max: 160, step: 1, default: 28, unit: '/em' },
  { key: 'matrix', group: 'Algorithm', type: 'enum', label: 'Matrix', default: '4', options: ['2', '4', '8', '16'], when: (p) => p.algo === 'bayer' },
  { key: 'diffusion', group: 'Algorithm', type: 'number', label: 'Diffusion', min: 0, max: 1.2, step: 0.01, default: 1, when: fam('diffusion') },
  { key: 'serpentine', group: 'Algorithm', type: 'bool', label: 'Serpentine', default: true, when: fam('diffusion') },
  { key: 'seed', group: 'Algorithm', type: 'number', label: 'Seed', min: 0, max: 9999, step: 1, default: 1, when: (p) => ['noise', 'tiles'].includes(p.algo) },

  // ── Tone: how density is distributed inside each letter
  { key: 'shading', group: 'Tone', type: 'enum', label: 'Shading', default: 'solid', options: ['solid', 'gradient', 'inner', 'edge'],
    optionLabels: { solid: 'Solid', gradient: 'Gradient', inner: 'Core', edge: 'Edge' } },
  { key: 'weight', group: 'Tone', type: 'number', label: 'Weight', min: -0.5, max: 0.5, step: 0.01, default: 0 },
  { key: 'gradAngle', group: 'Tone', type: 'number', label: 'Angle', min: 0, max: 360, step: 1, default: 90, unit: '°', when: (p) => p.shading === 'gradient' },
  { key: 'gradFrom', group: 'Tone', type: 'number', label: 'From', min: 0, max: 1, step: 0.01, default: 1, when: (p) => p.shading === 'gradient' },
  { key: 'gradTo', group: 'Tone', type: 'number', label: 'To', min: 0, max: 1, step: 0.01, default: 0.1, when: (p) => p.shading === 'gradient' },
  { key: 'depth', group: 'Tone', type: 'number', label: 'Depth', min: 0.5, max: 30, step: 0.5, default: 4, unit: 'cells', when: (p) => p.shading === 'inner' || p.shading === 'edge' },
  { key: 'density', group: 'Tone', type: 'number', label: 'Density', min: -1, max: 1, step: 0.01, default: 0, when: (p) => p.shading !== 'solid' },

  // ── Shape
  { key: 'pixelShape', group: 'Shape', type: 'enum', label: 'Pixel', default: 'square', options: ['square', 'circle', 'diamond', 'cross'], when: isPixel },
  { key: 'gap', group: 'Shape', type: 'number', label: 'Gap', min: 0, max: 0.9, step: 0.01, default: 0, when: isPixel },
  { key: 'dotShape', group: 'Shape', type: 'enum', label: 'Dot', default: 'circle', options: ['circle', 'square', 'diamond'], when: fam('halftone') },
  { key: 'sizeMin', group: 'Shape', type: 'number', label: 'Size min', min: 0, max: 1, step: 0.01, default: 0.15, when: fam('halftone') },
  { key: 'sizeMax', group: 'Shape', type: 'number', label: 'Size max', min: 0, max: 1.6, step: 0.01, default: 1.1, when: fam('halftone') },
  { key: 'tileSet', group: 'Shape', type: 'enum', label: 'Tile set', default: 'geometric', options: ['geometric', 'pinwheel', 'blocks', 'mixed'],
    optionLabels: { geometric: 'Geo', pinwheel: 'Pinwheel', blocks: 'Blocks', mixed: 'Mixed' }, when: fam('tiles') },
  { key: 'variation', group: 'Shape', type: 'number', label: 'Variation', min: 0, max: 1, step: 0.01, default: 0.25, when: fam('tiles') },
  { key: 'charset', group: 'Shape', type: 'enum', label: 'Charset', default: 'standard', options: [...Object.keys(CHARSETS), 'custom'], when: fam('ascii') },
  { key: 'chars', group: 'Shape', type: 'text', label: 'Chars', default: ' .oO@', maxLength: 64, when: (p) => p.algo === 'ascii' && p.charset === 'custom' },
  { key: 'charScale', group: 'Shape', type: 'number', label: 'Char size', min: 0.4, max: 2.5, step: 0.01, default: 1.2, when: fam('ascii') },
  { key: 'charDither', group: 'Shape', type: 'bool', label: 'Dither ramp', default: true, when: fam('ascii') },
];

export const PANEL_SCHEMA = {
  params: PARAMS,
  groups: GROUPS,
  algos: ALGOS,
  familyLabels: { binary: 'Pixel / ordered', diffusion: 'Error diffusion', halftone: 'Shapes', tiles: 'Shapes', ascii: 'Shapes' },
  help: {
    resolution: 'Nombre de cellules par em (hauteur de la font). Plus haut = plus fin',
    weight: 'Épaissit ou amincit les lettres',
    shading: 'Répartition de la densité dans la lettre. Solid = pleine, Core = dense au centre, Edge = dense sur les bords',
    depth: 'Distance en cellules sur laquelle la densité varie',
    density: 'Densité globale',
    charScale: 'Taille des caractères ASCII (pris dans la font elle-même)',
  },
};

export function defaults() {
  return Object.fromEntries(PARAMS.map((p) => [p.key, p.default]));
}

/** Coerce any raw object (old preset, imported JSON) into valid params. Unknown keys dropped. */
export function normalizeParams(raw = {}) {
  const out = {};
  for (const p of PARAMS) out[p.key] = coerce(p, raw[p.key]);
  return out;
}

export function coerce(p, v) {
  switch (p.type) {
    case 'number': {
      const n = typeof v === 'number' ? v : parseFloat(v);
      return Number.isFinite(n) ? Math.min(p.max, Math.max(p.min, n)) : p.default;
    }
    case 'enum': return p.options.includes(String(v)) ? String(v) : p.default;
    case 'bool': return typeof v === 'boolean' ? v : p.default;
    case 'text': return typeof v === 'string' && v.length ? v.slice(0, p.maxLength || 64) : p.default;
    case 'color': return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : p.default;
  }
  return p.default;
}

export function randomizeParams(cur, { algo = false } = {}) {
  const next = { ...cur };
  if (algo) {
    const keys = Object.keys(ALGOS);
    next.algo = keys[Math.floor(Math.random() * keys.length)];
  }
  for (const p of PARAMS) {
    if (p.key === 'algo' || (p.when && !p.when(next))) continue;
    if (p.type === 'number') {
      let v;
      if (p.key === 'resolution') v = 10 + Math.random() ** 1.5 * 50;
      else if (p.key === 'weight') v = (Math.random() - 0.5) * 0.3;
      else if (p.key === 'gap') v = Math.random() * 0.4;
      else v = p.min + Math.random() * (p.max - p.min);
      next[p.key] = coerce(p, Math.round(v / p.step) * p.step);
    } else if (p.type === 'enum') {
      next[p.key] = p.options[Math.floor(Math.random() * p.options.length)];
    } else if (p.type === 'bool') {
      next[p.key] = Math.random() < 0.5;
    }
  }
  return normalizeParams(next);
}
