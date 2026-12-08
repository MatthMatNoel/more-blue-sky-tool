// Glyph → raster grid → tone → dither → new vector outline (font units, y up).
// The grid is anchored at the origin/baseline, so every glyph shares the same lattice
// and ordered patterns line up from letter to letter.

import { ALGOS } from './schema.js';
import { CHARSETS } from '../../../shared/js/dither/charsets.js';
import { ditherGrid } from '../../../shared/js/dither/binary.js';
import { bayer } from '../../../shared/js/dither/matrices.js';
import { glyphSet, glyphAt, G } from '../../../shared/js/dither/glyphs.js';
import { mulberry32 } from '../../../shared/js/dither/util.js';

const K = 0.5522847498; // cubic circle constant
const BAYER4 = bayer(4);
const MAX_RASTER_PX = 3e6;

let rasterCanvas = null;
function rasterCtx(w, h) {
  if (!rasterCanvas) rasterCanvas = document.createElement('canvas');
  if (rasterCanvas.width < w) rasterCanvas.width = w;
  if (rasterCanvas.height < h) rasterCanvas.height = h;
  return rasterCanvas.getContext('2d', { willReadFrequently: true });
}

/**
 * Build the dithered outline for one glyph.
 * @returns {{ commands: object[], grid: object|null }}
 */
export function processGlyph(font, glyph, p) {
  const cmds = glyph.path?.commands || [];
  if (!cmds.length) return { commands: [], grid: null };

  const upm = font.unitsPerEm;
  const cell = upm / p.resolution;
  const bb = glyph.getBoundingBox();
  const gx0 = Math.floor(bb.x1 / cell) - 1;
  const gx1 = Math.ceil(bb.x2 / cell) + 1;
  const gy0 = Math.floor(bb.y1 / cell) - 1;
  const gy1 = Math.ceil(bb.y2 / cell) + 1;
  const gw = gx1 - gx0, gh = gy1 - gy0;
  if (gw <= 0 || gh <= 0) return { commands: [], grid: null };

  // ── rasterize with supersampling → coverage per cell
  let ss = 4;
  while (ss > 1 && gw * gh * ss * ss > MAX_RASTER_PX) ss--;
  const W = gw * ss, H = gh * ss;
  const ctx = rasterCtx(W, H);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const tx = (x) => (x / cell - gx0) * ss;
  const ty = (y) => (gy1 - y / cell) * ss;
  ctx.beginPath();
  for (const c of cmds) {
    if (c.type === 'M') ctx.moveTo(tx(c.x), ty(c.y));
    else if (c.type === 'L') ctx.lineTo(tx(c.x), ty(c.y));
    else if (c.type === 'Q') ctx.quadraticCurveTo(tx(c.x1), ty(c.y1), tx(c.x), ty(c.y));
    else if (c.type === 'C') ctx.bezierCurveTo(tx(c.x1), ty(c.y1), tx(c.x2), ty(c.y2), tx(c.x), ty(c.y));
    else if (c.type === 'Z') ctx.closePath();
  }
  ctx.fillStyle = '#000';
  ctx.fill('nonzero');
  const px = ctx.getImageData(0, 0, W, H).data;
  const cov = new Float32Array(gw * gh);
  const norm = 1 / (255 * ss * ss);
  for (let r = 0; r < gh; r++) {
    for (let c = 0; c < gw; c++) {
      let s = 0;
      for (let y = 0; y < ss; y++) {
        let o = ((r * ss + y) * W + c * ss) * 4 + 3;
        for (let x = 0; x < ss; x++, o += 4) s += px[o];
      }
      cov[r * gw + c] = s * norm;
    }
  }

  // ── tone
  const tone = computeTone(cov, gw, gh, p, { font, cell, gx0, gy1 });

  // ── shapes
  const out = [];
  const X0 = (c) => (gx0 + c) * cell;          // left edge of column c
  const Y0 = (r) => (gy1 - 1 - r) * cell;      // bottom edge of row r
  const family = ALGOS[p.algo].family;

  if (family === 'binary' || family === 'diffusion') {
    const on = ditherGrid(p, tone, gw, gh, gx0, 1 - gy1);
    emitPixels(out, on, gw, gh, cell, p, X0, Y0);
  } else if (family === 'halftone') {
    for (let r = 0; r < gh; r++) for (let c = 0; c < gw; c++) {
      const t = tone[r * gw + c];
      if (t < 0.02) continue;
      const s = (p.sizeMin + (p.sizeMax - p.sizeMin) * t) * cell / 2;
      if (s <= 0) continue;
      shape(out, p.dotShape, X0(c) + cell / 2, Y0(r) + cell / 2, s);
    }
  } else if (family === 'tiles') {
    emitTiles(out, tone, gw, gh, cell, p, X0, Y0, gx0, gy1);
  } else if (family === 'ascii') {
    emitAscii(out, tone, gw, gh, cell, p, X0, Y0, font, gx0, gy1);
  }
  return { commands: out, grid: { gx0, gy1, gw, gh, cell } };
}

// ── tone field ──────────────────────────────────────────────────────

function computeTone(cov, gw, gh, p, { font, cell, gx0, gy1 }) {
  const n = gw * gh;
  const t = new Float32Array(n);
  const w = p.weight;
  if (p.shading === 'solid') {
    for (let i = 0; i < n; i++) t[i] = clamp01(cov[i] + w);
    return t;
  }

  let shade;
  if (p.shading === 'gradient') {
    const a = (p.gradAngle * Math.PI) / 180;
    const ca = Math.cos(a), sa = Math.sin(a);
    const upm = font.unitsPerEm;
    const asc = font.ascender, desc = font.descender;
    shade = (r, c) => {
      const u = ((gx0 + c + 0.5) * cell) / upm;                    // 0..1 across an em
      const v = ((gy1 - 1 - r + 0.5) * cell - desc) / (asc - desc); // 0 at descender, 1 at ascender
      const k = clamp01(0.5 + (u - 0.5) * ca + (v - 0.5) * sa);
      return p.gradFrom + (p.gradTo - p.gradFrom) * k;
    };
  } else {
    const dist = distanceInside(cov, gw, gh, 0.5 - w);
    const d = p.depth;
    shade = p.shading === 'inner'
      ? (r, c) => clamp01(dist[r * gw + c] / d)
      : (r, c) => 1 - clamp01((dist[r * gw + c] - 1) / d);
  }
  for (let r = 0; r < gh; r++) for (let c = 0; c < gw; c++) {
    const i = r * gw + c;
    const inside = clamp01(cov[i] + w);
    t[i] = inside < 0.01 ? 0 : clamp01(inside * clamp01(shade(r, c) + p.density));
  }
  return t;
}

/** Chamfer distance (in cells) from each inside cell to the nearest outside cell. */
function distanceInside(cov, gw, gh, thr) {
  const INF = 1e9;
  const d = new Float32Array(gw * gh);
  for (let i = 0; i < d.length; i++) d[i] = cov[i] > thr ? INF : 0;
  const D1 = 1, D2 = Math.SQRT2;
  for (let r = 0; r < gh; r++) for (let c = 0; c < gw; c++) {
    const i = r * gw + c;
    if (!d[i]) continue;
    let v = d[i];
    if (c > 0) v = Math.min(v, d[i - 1] + D1);
    if (r > 0) {
      v = Math.min(v, d[i - gw] + D1);
      if (c > 0) v = Math.min(v, d[i - gw - 1] + D2);
      if (c < gw - 1) v = Math.min(v, d[i - gw + 1] + D2);
    }
    d[i] = v;
  }
  for (let r = gh - 1; r >= 0; r--) for (let c = gw - 1; c >= 0; c--) {
    const i = r * gw + c;
    if (!d[i]) continue;
    let v = d[i];
    if (c < gw - 1) v = Math.min(v, d[i + 1] + D1);
    if (r < gh - 1) {
      v = Math.min(v, d[i + gw] + D1);
      if (c < gw - 1) v = Math.min(v, d[i + gw + 1] + D2);
      if (c > 0) v = Math.min(v, d[i + gw - 1] + D2);
    }
    d[i] = v;
  }
  return d;
}

// ── emitters (all contours counter-clockwise, y up) ─────────────────

function rect(out, x0, y0, x1, y1) {
  out.push({ type: 'M', x: x0, y: y0 }, { type: 'L', x: x1, y: y0 }, { type: 'L', x: x1, y: y1 }, { type: 'L', x: x0, y: y1 }, { type: 'Z' });
}

function shape(out, kind, cx, cy, h) {
  switch (kind) {
    case 'circle': {
      const k = h * K;
      out.push(
        { type: 'M', x: cx + h, y: cy },
        { type: 'C', x1: cx + h, y1: cy + k, x2: cx + k, y2: cy + h, x: cx, y: cy + h },
        { type: 'C', x1: cx - k, y1: cy + h, x2: cx - h, y2: cy + k, x: cx - h, y: cy },
        { type: 'C', x1: cx - h, y1: cy - k, x2: cx - k, y2: cy - h, x: cx, y: cy - h },
        { type: 'C', x1: cx + k, y1: cy - h, x2: cx + h, y2: cy - k, x: cx + h, y: cy },
        { type: 'Z' },
      );
      break;
    }
    case 'diamond':
      out.push({ type: 'M', x: cx, y: cy - h }, { type: 'L', x: cx + h, y: cy }, { type: 'L', x: cx, y: cy + h }, { type: 'L', x: cx - h, y: cy }, { type: 'Z' });
      break;
    case 'cross': {
      const t = h / 3;
      rect(out, cx - h, cy - t, cx + h, cy + t);
      rect(out, cx - t, cy - h, cx + t, cy - t);
      rect(out, cx - t, cy + t, cx + t, cy + h);
      break;
    }
    default:
      rect(out, cx - h, cy - h, cx + h, cy + h);
  }
}

function emitPixels(out, on, gw, gh, cell, p, X0, Y0) {
  if (p.pixelShape === 'square' && p.gap === 0) {
    // merge into rectangles → far fewer contours, no hairline seams
    bitsToRects(out, on, gw, gh, (c0, r0, c1, r1) => rect(out, X0(c0), Y0(r1 - 1), X0(c1), Y0(r0 - 1)));
    return;
  }
  const h = (cell * (1 - p.gap)) / 2;
  for (let r = 0; r < gh; r++) for (let c = 0; c < gw; c++) {
    if (on[r * gw + c]) shape(out, p.pixelShape, X0(c) + cell / 2, Y0(r) + cell / 2, h);
  }
}

function emitTiles(out, tone, gw, gh, cell, p, X0, Y0, gx0, gy1) {
  const set = glyphSet(p.tileSet);
  const n = set.length;
  const sub = cell / G;
  const spread = p.variation * n * 0.5;
  const bw = gw * G, bh = gh * G;
  const bits = new Uint8Array(bw * bh);
  for (let r = 0; r < gh; r++) for (let c = 0; c < gw; c++) {
    const t = tone[r * gw + c];
    if (t <= 0.02) continue;
    // seeded per global cell → same tile choice wherever the cell appears
    const rng = mulberry32(((gx0 + c) * 73856093) ^ ((gy1 - r) * 19349663) ^ (p.seed * 83492791));
    let idx = Math.round(t * (n - 1) + (rng() * 2 - 1) * spread);
    idx = Math.max(1, Math.min(n - 1, idx));
    const glyph = set[idx];
    const rot = glyph.rot ? Math.floor(rng() * 4) : 0;
    for (let y = 0; y < G; y++) {
      const row = (r * G + y) * bw + c * G;
      for (let x = 0; x < G; x++) if (glyphAt(glyph, x, y, rot)) bits[row + x] = 1;
    }
  }
  // sub-pixel (col, row) → font units; row 0 is the top of the grid
  const left = X0(0), top = Y0(0) + cell;
  bitsToRects(out, bits, bw, bh, (c0, r0, c1, r1) => rect(out, left + c0 * sub, top - r1 * sub, left + c1 * sub, top - r0 * sub));
}

/**
 * Cover a bitmap with few rectangles: horizontal runs, merged downwards when identical.
 * emit(c0, r0, c1, r1) with exclusive ends, rows top → bottom.
 */
function bitsToRects(out, bits, w, h, emit) {
  let open = new Map(); // "c0,c1" → r0
  for (let r = 0; r <= h; r++) {
    const next = new Map();
    if (r < h) {
      let c = 0;
      while (c < w) {
        if (!bits[r * w + c]) { c++; continue; }
        const s = c;
        while (c < w && bits[r * w + c]) c++;
        const key = s + ',' + c;
        next.set(key, open.has(key) ? open.get(key) : r);
      }
    }
    for (const [key, r0] of open) {
      if (next.has(key)) continue;
      const [c0, c1] = key.split(',').map(Number);
      emit(c0, r0, c1, r);
    }
    open = next;
  }
}

function emitAscii(out, tone, gw, gh, cell, p, X0, Y0, font, gx0, gy1) {
  const ramp = Array.from(p.charset === 'custom' ? p.chars : CHARSETS[p.charset]);
  const n = ramp.length;
  const upm = font.unitsPerEm;
  const k = (cell * p.charScale) / upm;
  const cache = new Map();
  const charInfo = (ch) => {
    if (cache.has(ch)) return cache.get(ch);
    const g = font.charToGlyph(ch);
    let info = null;
    if (g && g.index !== 0 && g.path?.commands?.length) {
      const b = g.getBoundingBox();
      info = { cmds: g.path.commands, cx: (b.x1 + b.x2) / 2, cy: (b.y1 + b.y2) / 2 };
    }
    cache.set(ch, info);
    return info;
  };
  for (let r = 0; r < gh; r++) for (let c = 0; c < gw; c++) {
    const t = tone[r * gw + c];
    if (t <= 0.02) continue;
    const gx = gx0 + c, gy = gy1 - r;
    const off = p.charDither ? BAYER4[(gy & 3) * 4 + (gx & 3)] : 0.5;
    const ch = ramp[Math.max(0, Math.min(n - 1, Math.floor(t * (n - 1) + off)))];
    if (ch === ' ') continue;
    const cx = X0(c) + cell / 2, cy = Y0(r) + cell / 2;
    const info = charInfo(ch);
    if (!info) { shape(out, 'square', cx, cy, (cell / 2) * Math.sqrt(t)); continue; }
    const mx = (x) => cx + (x - info.cx) * k;
    const my = (y) => cy + (y - info.cy) * k;
    for (const m of info.cmds) {
      if (m.type === 'Z') out.push({ type: 'Z' });
      else if (m.type === 'Q') out.push({ type: 'Q', x1: mx(m.x1), y1: my(m.y1), x: mx(m.x), y: my(m.y) });
      else if (m.type === 'C') out.push({ type: 'C', x1: mx(m.x1), y1: my(m.y1), x2: mx(m.x2), y2: my(m.y2), x: mx(m.x), y: my(m.y) });
      else out.push({ type: m.type, x: mx(m.x), y: my(m.y) });
    }
  }
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
