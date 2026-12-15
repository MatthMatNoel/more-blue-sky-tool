// Source image → tone field (Float32, 0..1) + summed-area table for O(1) box averages.

import { clamp01 } from '../../../../shared/js/dither/util.js';

const cache = new Map(); // key → { tone, sat }
const MAX_CACHE = 10;

/**
 * @param {{id:string, W:number, H:number, data:Uint8ClampedArray, dw?:number, dh?:number, step?:number}} src
 *   W×H = working size. Procedural sources may carry fewer pixels: dw×dh, one per `step` working pixels.
 * @param {object} layer
 */
export function getToneField(src, layer) {
  const key = [src.id, layer.source, layer.brightness, layer.contrast, layer.gamma, layer.invert].join('|');
  let hit = cache.get(key);
  if (hit) {
    cache.delete(key);
    cache.set(key, hit); // LRU bump
    return hit;
  }
  const { W, H, dw = W, dh = H, step = 1 } = src;
  const sat = buildSAT(computeTone(src.data, dw * dh, layer), dw, dh);
  hit = { sat, W, H, dw, dh, step };
  cache.set(key, hit);
  if (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value);
  return hit;
}

export function clearToneCache() {
  cache.clear();
}

function computeTone(data, n, l) {
  const out = new Float32Array(n);
  const invG = 1 / l.gamma;
  const c = l.contrast;
  const cf = c >= 0 ? 1 / (1 - c * 0.95) : 1 + c;
  const b = l.brightness;
  const src = l.source;

  for (let i = 0, p = 0; i < n; i++, p += 4) {
    const r = data[p] / 255, g = data[p + 1] / 255, bl = data[p + 2] / 255;
    let t;
    switch (src) {
      case 'cloud': t = Math.min(r, g, bl); break; // white = high, saturated sky = low
      case 'luma': t = 0.2126 * r + 0.7152 * g + 0.0722 * bl; break;
      case 'red': t = r; break;
      case 'green': t = g; break;
      case 'blue': t = bl; break;
      case 'saturation': {
        const mx = Math.max(r, g, bl), mn = Math.min(r, g, bl);
        t = mx === 0 ? 0 : (mx - mn) / mx;
        break;
      }
      default: t = r;
    }
    // transparent source pixels count as no tone
    t *= data[p + 3] / 255;
    t = Math.pow(t, invG);
    t = (t + b - 0.5) * cf + 0.5;
    t = clamp01(t);
    out[i] = l.invert ? 1 - t : t;
  }
  return out;
}

function buildSAT(tone, W, H) {
  const sw = W + 1;
  const sat = new Float64Array(sw * (H + 1));
  for (let y = 0; y < H; y++) {
    let row = 0;
    const o = y * W;
    const s = (y + 1) * sw;
    for (let x = 0; x < W; x++) {
      row += tone[o + x];
      sat[s + x + 1] = sat[s - sw + x + 1] + row;
    }
  }
  return sat;
}

/** Average tone in rect [x0,x1) × [y0,y1) (working pixels), clipped to image. */
export function boxAvg(field, x0, y0, x1, y1) {
  const { sat, dw: W, dh: H, step } = field;
  x0 = Math.max(0, Math.min(W, Math.floor(x0 / step)));
  x1 = Math.max(0, Math.min(W, Math.ceil(x1 / step)));
  y0 = Math.max(0, Math.min(H, Math.floor(y0 / step)));
  y1 = Math.max(0, Math.min(H, Math.ceil(y1 / step)));
  const area = (x1 - x0) * (y1 - y0);
  if (area <= 0) return 0;
  const sw = W + 1;
  return (sat[y1 * sw + x1] - sat[y0 * sw + x1] - sat[y1 * sw + x0] + sat[y0 * sw + x0]) / area;
}

/** Downsample the tone field to a cell grid. */
export function sampleGrid(field, cell) {
  const gw = Math.ceil(field.W / cell);
  const gh = Math.ceil(field.H / cell);
  const g = new Float32Array(gw * gh);
  for (let gy = 0; gy < gh; gy++) {
    for (let gx = 0; gx < gw; gx++) {
      g[gy * gw + gx] = boxAvg(field, gx * cell, gy * cell, (gx + 1) * cell, (gy + 1) * cell);
    }
  }
  return { g, gw, gh };
}
