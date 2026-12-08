// Grid-based binary dithering: threshold, ordered, noise, error diffusion.

import { bayer, cluster, blueNoise, BLUE_N } from './matrices.js';
import { mulberry32 } from './util.js';

const KERNELS = {
  // [dx, dy, weight], divisor
  floyd: [[[1, 0, 7], [-1, 1, 3], [0, 1, 5], [1, 1, 1]], 16],
  atkinson: [[[1, 0, 1], [2, 0, 1], [-1, 1, 1], [0, 1, 1], [1, 1, 1], [0, 2, 1]], 8],
  jarvis: [[[1, 0, 7], [2, 0, 5], [-2, 1, 3], [-1, 1, 5], [0, 1, 7], [1, 1, 5], [2, 1, 3], [-2, 2, 1], [-1, 2, 3], [0, 2, 5], [1, 2, 3], [2, 2, 1]], 48],
  stucki: [[[1, 0, 8], [2, 0, 4], [-2, 1, 2], [-1, 1, 4], [0, 1, 8], [1, 1, 4], [2, 1, 2], [-2, 2, 1], [-1, 2, 2], [0, 2, 4], [1, 2, 2], [2, 2, 1]], 42],
  burkes: [[[1, 0, 8], [2, 0, 4], [-2, 1, 2], [-1, 1, 4], [0, 1, 8], [1, 1, 4], [2, 1, 2]], 32],
  sierra: [[[1, 0, 2], [-1, 1, 1], [0, 1, 1]], 4],
};

/**
 * @param {Float32Array} g grid tone
 * @param {number} ox, oy global grid offset, so ordered patterns line up across separate grids (font glyphs)
 * @returns {Uint8Array} 1 = ink
 */
export function ditherGrid(l, g, gw, gh, ox = 0, oy = 0) {
  const out = new Uint8Array(gw * gh);
  const algo = l.algo;

  if (KERNELS[algo]) return diffuse(l, g, gw, gh, out);

  let thr;
  switch (algo) {
    case 'threshold':
      for (let i = 0; i < g.length; i++) out[i] = g[i] > 0.5 ? 1 : 0;
      return out;
    case 'bayer': {
      const n = parseInt(l.matrix, 10);
      const m = bayer(n);
      const k = n - 1;
      thr = (x, y) => m[((y + oy) & k) * n + ((x + ox) & k)];
      break;
    }
    case 'cluster': {
      const m = cluster();
      thr = (x, y) => m[((y + oy) & 7) * 8 + ((x + ox) & 7)];
      break;
    }
    case 'bluenoise': {
      const m = blueNoise();
      const k = BLUE_N - 1;
      thr = (x, y) => m[((y + oy) & k) * BLUE_N + ((x + ox) & k)];
      break;
    }
    case 'noise': {
      const rng = mulberry32(l.seed * 7919 + 1);
      thr = () => rng();
      break;
    }
    default:
      thr = () => 0.5;
  }
  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      const i = y * gw + x;
      out[i] = g[i] > thr(x, y) ? 1 : 0;
    }
  }
  return out;
}

function diffuse(l, g, gw, gh, out) {
  const [k, div] = KERNELS[l.algo];
  const buf = Float32Array.from(g);
  const strength = l.diffusion;
  for (let y = 0; y < gh; y++) {
    const rtl = l.serpentine && (y & 1);
    for (let xi = 0; xi < gw; xi++) {
      const x = rtl ? gw - 1 - xi : xi;
      const i = y * gw + x;
      const v = buf[i];
      const o = v > 0.5 ? 1 : 0;
      out[i] = o;
      const err = ((v - o) * strength) / div;
      if (err === 0) continue;
      for (let j = 0; j < k.length; j++) {
        const dx = rtl ? -k[j][0] : k[j][0];
        const nx = x + dx, ny = y + k[j][1];
        if (nx < 0 || nx >= gw || ny >= gh) continue;
        buf[ny * gw + nx] += err * k[j][2];
      }
    }
  }
  return out;
}
