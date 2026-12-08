// Threshold matrices: Bayer, clustered dot, blue noise (void-and-cluster).

import { mulberry32 } from './util.js';

const bayerCache = {};

/** Bayer matrix n×n (n power of 2), thresholds in (0,1). */
export function bayer(n) {
  if (bayerCache[n]) return bayerCache[n];
  let m = [0];
  let size = 1;
  while (size < n) {
    const next = new Array(size * 2 * size * 2);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const v = m[y * size + x] * 4;
        const s2 = size * 2;
        next[y * s2 + x] = v;
        next[y * s2 + x + size] = v + 2;
        next[(y + size) * s2 + x] = v + 3;
        next[(y + size) * s2 + x + size] = v + 1;
      }
    }
    m = next;
    size *= 2;
  }
  const out = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) out[i] = (m[i] + 0.5) / (n * n);
  return (bayerCache[n] = out);
}

let clusterCache = null;

/** 8×8 clustered-dot matrix (round dots), thresholds in (0,1). */
export function cluster() {
  if (clusterCache) return clusterCache;
  const n = 8;
  const cells = [];
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const f = Math.cos((2 * Math.PI * (x + 0.5)) / n) + Math.cos((2 * Math.PI * (y + 0.5)) / n);
      cells.push({ i: y * n + x, f: f + (x * 0.001 + y * 0.0007) });
    }
  }
  cells.sort((a, b) => b.f - a.f); // center of dot first
  const out = new Float32Array(n * n);
  cells.forEach((c, r) => (out[c.i] = (r + 0.5) / (n * n)));
  return (clusterCache = out);
}

let blueCache = null;
export const BLUE_N = 64;

/** 64×64 blue-noise threshold map via void-and-cluster. Generated once (~50ms). */
export function blueNoise() {
  if (blueCache) return blueCache;
  const N = BLUE_N, S = N * N, sigma = 1.9;
  const K = new Float32Array(S);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const dx = Math.min(x, N - x), dy = Math.min(y, N - y);
      K[y * N + x] = Math.exp(-(dx * dx + dy * dy) / (2 * sigma * sigma));
    }
  }
  const E = new Float32Array(S);
  const bits = new Uint8Array(S);
  const splat = (i, sign) => {
    const px = i % N, py = (i / N) | 0;
    for (let y = 0; y < N; y++) {
      const row = ((py + y) % N) * N;
      const krow = y * N;
      for (let x = 0; x < N; x++) E[row + ((px + x) % N)] += sign * K[krow + x];
    }
  };
  const argBest = (want, pickMax) => {
    let best = -1, bv = pickMax ? -Infinity : Infinity;
    for (let i = 0; i < S; i++) {
      if (bits[i] !== want) continue;
      const v = E[i];
      if (pickMax ? v > bv : v < bv) { bv = v; best = i; }
    }
    return best;
  };

  // initial random pattern (10%)
  const rng = mulberry32(1337);
  const n1 = Math.floor(S * 0.1);
  let placed = 0;
  while (placed < n1) {
    const i = Math.floor(rng() * S);
    if (!bits[i]) { bits[i] = 1; splat(i, 1); placed++; }
  }
  // relax into a well-spaced prototype
  for (let iter = 0; iter < S; iter++) {
    const c = argBest(1, true);
    bits[c] = 0; splat(c, -1);
    const v = argBest(0, false);
    bits[v] = 1; splat(v, 1);
    if (v === c) break;
  }

  const rank = new Int32Array(S);
  const proto = bits.slice();
  const protoE = E.slice();
  // phase 1: remove tightest clusters
  for (let r = n1 - 1; r >= 0; r--) {
    const c = argBest(1, true);
    bits[c] = 0; splat(c, -1);
    rank[c] = r;
  }
  // phase 2+3: fill largest voids
  bits.set(proto); E.set(protoE);
  for (let r = n1; r < S; r++) {
    const v = argBest(0, false);
    bits[v] = 1; splat(v, 1);
    rank[v] = r;
  }
  const out = new Float32Array(S);
  for (let i = 0; i < S; i++) out[i] = (rank[i] + 0.5) / S;
  return (blueCache = out);
}
