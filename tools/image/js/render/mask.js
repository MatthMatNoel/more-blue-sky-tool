// Layer masks: tone band + rectangular region. Soft edges are resolved with blue noise.

import { smoothstep } from '../../../../shared/js/dither/util.js';
import { blueNoise, BLUE_N } from '../../../../shared/js/dither/matrices.js';

/** Returns fn(t, xNorm, yNorm) → mask value 0..1 */
export function makeMask(l) {
  const lo = l.toneMin, hi = l.toneMax, s = l.maskSoft;
  const fullTone = lo <= 0 && hi >= 1;
  const rx0 = l.rx / 100, ry0 = l.ry / 100;
  const rx1 = rx0 + l.rw / 100, ry1 = ry0 + l.rh / 100;
  const useRegion = l.region;
  const inv = l.regionInvert;

  return function mask(t, xn, yn) {
    if (useRegion) {
      const inside = xn >= rx0 && xn < rx1 && yn >= ry0 && yn < ry1;
      if (inside === inv) return 0;
    }
    if (fullTone) return 1;
    if (s <= 0) return t >= lo && t <= hi ? 1 : 0;
    const a = lo <= 0 ? 1 : smoothstep(lo - s, lo + s, t);
    const b = hi >= 1 ? 1 : 1 - smoothstep(hi - s, hi + s, t);
    return a * b;
  };
}

/** Resolve a fractional mask value into on/off for a grid cell. */
export function maskPass(m, gx, gy) {
  if (m >= 1) return true;
  if (m <= 0) return false;
  const bn = blueNoise();
  return bn[((gy & (BLUE_N - 1)) * BLUE_N) + (gx & (BLUE_N - 1))] < m;
}
