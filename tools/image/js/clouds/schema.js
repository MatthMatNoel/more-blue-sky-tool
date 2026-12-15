// Procedural cloud params. Same shape as the layer schema → panel, defaults and coercion for free.

import { coerce } from '../schema.js';

const RATIOS = { '3:4': 3 / 4, '1:1': 1, '4:3': 4 / 3, '16:9': 16 / 9, '9:16': 9 / 16 };

export const CLOUD_PARAMS = [
  { key: 'ratio', group: 'Clouds', type: 'enum', label: 'Format', default: '3:4', options: Object.keys(RATIOS) },
  { key: 'cover', group: 'Clouds', type: 'number', label: 'Cover', min: 0, max: 1, step: 0.01, default: 0.5 },
  { key: 'size', group: 'Clouds', type: 'number', label: 'Cloud size', min: 3, max: 60, step: 1, default: 16 },
  { key: 'stretch', group: 'Clouds', type: 'number', label: 'Stretch', min: 0.5, max: 4, step: 0.05, default: 1.3 },
  { key: 'detail', group: 'Clouds', type: 'number', label: 'Detail', min: 0, max: 1, step: 0.01, default: 0.55 },
  { key: 'sharpness', group: 'Clouds', type: 'number', label: 'Sharpness', min: 1, max: 16, step: 0.1, default: 5 },
  { key: 'top', group: 'Clouds', type: 'number', label: 'Top / bottom', min: -1, max: 1, step: 0.01, default: 0.2 },
  { key: 'seed', group: 'Clouds', type: 'number', label: 'Seed', min: 0, max: 9999, step: 1, default: 1 },

  { key: 'duration', group: 'Animation', type: 'number', label: 'Loop (s)', min: 1, max: 30, step: 1, default: 6 },
  { key: 'fps', group: 'Animation', type: 'enum', label: 'Frames / s', default: '24', options: ['8', '12', '15', '24', '30', '60'] },
  { key: 'driftX', group: 'Animation', type: 'number', label: 'Drift X', min: -8, max: 8, step: 1, default: 1 },
  { key: 'driftY', group: 'Animation', type: 'number', label: 'Drift Y', min: -8, max: 8, step: 1, default: 0 },
  { key: 'evolution', group: 'Animation', type: 'number', label: 'Evolution', min: 2, max: 16, step: 1, default: 3 },
];

export const CLOUD_PANEL = {
  params: CLOUD_PARAMS,
  groups: ['Clouds', 'Animation'],
  help: {
    cover: 'Part du ciel couverte par les nuages',
    size: 'Taille d’un nuage, en % du grand côté',
    stretch: 'Étire les nuages à l’horizontale',
    detail: 'Poids du bruit fin : bords déchiquetés',
    sharpness: 'Passage du vide au plein. Bas = dégradés doux, haut = bords nets',
    top: 'Plus de nuages en haut (+) ou en bas (−)',
    duration: 'Durée de la boucle. Elle se referme toujours parfaitement',
    driftX: 'Distance parcourue pendant une boucle, en tailles de nuage',
    driftY: 'Distance parcourue pendant une boucle, en tailles de nuage',
    evolution: 'Nombre de fois où les nuages changent de forme pendant une boucle',
  },
};

/** Any raw object (old session, preset) → valid cloud params. */
export function normalizeClouds(raw) {
  return Object.fromEntries(CLOUD_PARAMS.map((p) => [p.key, coerce(p, raw?.[p.key])]));
}

export const frameCount = (c) => Math.max(1, Math.round(c.duration * c.fps));

/** Pixel size for a long side. Always even: video editors prefer it. */
export function cloudSize(c, long) {
  const r = RATIOS[c.ratio];
  const even = (v) => Math.max(2, Math.round(v / 2) * 2);
  return r >= 1 ? { W: even(long), H: even(long / r) } : { W: even(long * r), H: even(long) };
}
