// Draw one layer (ink only, transparent background) onto a canvas.

import { ALGOS, CHARSETS } from '../schema.js';
import { bayer } from '../../../../shared/js/dither/matrices.js';
import { getToneField, sampleGrid, boxAvg } from './tone.js';
import { ditherGrid } from '../../../../shared/js/dither/binary.js';
import { makeMask, maskPass } from './mask.js';
import { glyphSet, glyphAt, G } from '../../../../shared/js/dither/glyphs.js';
import { hexToRgb, makeCanvas, mulberry32 } from '../../../../shared/js/dither/util.js';

/**
 * @param {CanvasRenderingContext2D} ctx target, size = src.W*scale × src.H*scale, cleared
 * @param {object} l layer
 * @param {object} src { id, W, H, data }
 * @param {number} scale output scale factor
 */
export function drawLayer(ctx, l, src, scale) {
  const field = getToneField(src, l);
  const family = ALGOS[l.algo].family;
  ctx.save();
  ctx.fillStyle = l.color;
  ctx.strokeStyle = l.color;
  if (family === 'binary' || family === 'diffusion') drawBinary(ctx, l, field, scale);
  else if (family === 'halftone') drawHalftone(ctx, l, field, scale);
  else if (family === 'tiles') drawTiles(ctx, l, field, scale);
  else if (family === 'dashes') drawDashes(ctx, l, field, scale);
  else if (family === 'ascii') drawAscii(ctx, l, field, scale);
  ctx.restore();
}

// ── ascii ────────────────────────────────────────────────────────────

const FONTS = { mono: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace', absans: '"Absans", sans-serif' };
const BAYER4 = bayer(4);

function drawAscii(ctx, l, field, scale) {
  const cell = l.cell;
  const { g, gw, gh } = sampleGrid(field, cell);
  const ramp = Array.from(l.charset === 'custom' ? l.chars : CHARSETS[l.charset]);
  const n = ramp.length;
  const mask = makeMask(l);
  const cs = cell * scale;
  ctx.font = `${Math.max(1, cs * l.charScale)}px ${FONTS[l.font]}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let gy = 0; gy < gh; gy++) {
    for (let gx = 0; gx < gw; gx++) {
      const t = g[gy * gw + gx];
      if (!maskPass(mask(t, (gx + 0.5) * cell / field.W, (gy + 0.5) * cell / field.H), gx, gy)) continue;
      const off = l.charDither ? BAYER4[(gy & 3) * 4 + (gx & 3)] : 0.5;
      const idx = Math.max(0, Math.min(n - 1, Math.floor(t * (n - 1) + off)));
      const ch = ramp[idx];
      if (ch === ' ') continue;
      ctx.fillText(ch, (gx + 0.5) * cs, (gy + 0.5) * cs);
    }
  }
}

// ── binary / diffusion ───────────────────────────────────────────────

function drawBinary(ctx, l, field, scale) {
  const cell = l.cell;
  const { g, gw, gh } = sampleGrid(field, cell);
  const on = ditherGrid(l, g, gw, gh);
  const mask = makeMask(l);
  for (let gy = 0; gy < gh; gy++) {
    for (let gx = 0; gx < gw; gx++) {
      const i = gy * gw + gx;
      if (!on[i]) continue;
      const m = mask(g[i], (gx + 0.5) * cell / field.W, (gy + 0.5) * cell / field.H);
      if (!maskPass(m, gx, gy)) on[i] = 0;
    }
  }

  const cs = cell * scale;
  if (l.pixelShape === 'square' && l.gap === 0) {
    blitBits(ctx, on, gw, gh, l.color, gw * cs, gh * cs);
    return;
  }
  const s = cs * (1 - l.gap);
  const h = s / 2;
  const p = new Path2D();
  for (let gy = 0; gy < gh; gy++) {
    for (let gx = 0; gx < gw; gx++) {
      if (!on[gy * gw + gx]) continue;
      const cx = (gx + 0.5) * cs, cy = (gy + 0.5) * cs;
      switch (l.pixelShape) {
        case 'circle': p.moveTo(cx + h, cy); p.arc(cx, cy, h, 0, Math.PI * 2); break;
        case 'diamond': p.moveTo(cx, cy - h); p.lineTo(cx + h, cy); p.lineTo(cx, cy + h); p.lineTo(cx - h, cy); p.closePath(); break;
        case 'cross': { const t = s / 3; p.rect(cx - h, cy - t / 2, s, t); p.rect(cx - t / 2, cy - h, t, s); break; }
        default: p.rect(cx - h, cy - h, s, s);
      }
    }
  }
  ctx.fill(p, 'nonzero');
}

/** Paint a 1-bit buffer as ink pixels, upscaled with nearest neighbour. */
function blitBits(ctx, bits, w, h, color, dw, dh) {
  const [r, g, b] = hexToRgb(color);
  const img = new ImageData(w, h);
  const d = img.data;
  for (let i = 0, p = 0; i < bits.length; i++, p += 4) {
    if (!bits[i]) continue;
    d[p] = r; d[p + 1] = g; d[p + 2] = b; d[p + 3] = 255;
  }
  const tmp = makeCanvas(w, h);
  tmp.getContext('2d').putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(tmp, 0, 0, dw, dh);
}

// ── rotated lattice helper (halftone + dashes) ───────────────────────

function forLattice(field, cell, angleDeg, fn) {
  const { W, H } = field;
  const a = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(a), sin = Math.sin(a);
  const cx = W / 2, cy = H / 2;
  const n = Math.ceil(Math.hypot(W, H) / 2 / cell) + 1;
  for (let j = -n; j < n; j++) {
    for (let i = -n; i < n; i++) {
      const u = (i + 0.5) * cell, v = (j + 0.5) * cell;
      const x = cx + u * cos - v * sin;
      const y = cy + u * sin + v * cos;
      if (x < -cell || y < -cell || x > W + cell || y > H + cell) continue;
      fn(x, y, i + n, j + n, cos, sin);
    }
  }
}

// ── halftone ─────────────────────────────────────────────────────────

function drawHalftone(ctx, l, field, scale) {
  const cell = l.cell;
  const mask = makeMask(l);
  const p = new Path2D();
  const p2 = new Path2D(); // rings: inner holes
  const half = cell / 2;
  forLattice(field, cell, l.angle, (x, y, gi, gj, cos, sin) => {
    const t = boxAvg(field, x - half, y - half, x + half, y + half);
    if (!maskPass(mask(t, x / field.W, y / field.H), gi, gj)) return;
    const size = l.sizeMin + (l.sizeMax - l.sizeMin) * t;
    if (size <= 0.01) return;
    const r = size * half * scale;
    const X = x * scale, Y = y * scale;
    const poly = (pts) => {
      for (let k = 0; k < pts.length; k++) {
        const px = X + pts[k][0] * cos - pts[k][1] * sin;
        const py = Y + pts[k][0] * sin + pts[k][1] * cos;
        k ? p.lineTo(px, py) : p.moveTo(px, py);
      }
      p.closePath();
    };
    switch (l.dotShape) {
      case 'circle': p.moveTo(X + r, Y); p.arc(X, Y, r, 0, Math.PI * 2); break;
      case 'ring': {
        p.moveTo(X + r, Y); p.arc(X, Y, r, 0, Math.PI * 2);
        p2.moveTo(X + r * 0.55, Y); p2.arc(X, Y, r * 0.55, 0, Math.PI * 2);
        break;
      }
      case 'square': poly([[-r, -r], [r, -r], [r, r], [-r, r]]); break;
      case 'diamond': poly([[0, -r * 1.3], [r * 1.3, 0], [0, r * 1.3], [-r * 1.3, 0]]); break;
      case 'line': { const L = half * scale; poly([[-L, -r], [L, -r], [L, r], [-L, r]]); break; }
      case 'cross': {
        const t2 = Math.max(r * 0.35, 0.5);
        poly([[-r, -t2], [r, -t2], [r, t2], [-r, t2]]);
        poly([[-t2, -r], [t2, -r], [t2, r], [-t2, r]]);
        break;
      }
    }
  });
  ctx.fill(p, 'nonzero');
  if (l.dotShape === 'ring') {
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fill(p2);
  }
}

// ── pattern tiles ────────────────────────────────────────────────────

function drawTiles(ctx, l, field, scale) {
  const cell = l.cell;
  const { g, gw, gh } = sampleGrid(field, cell);
  const set = glyphSet(l.tileSet);
  const n = set.length;
  const rng = mulberry32(l.seed * 104729 + 7);
  const mask = makeMask(l);
  const bw = gw * G, bh = gh * G;
  const bits = new Uint8Array(bw * bh);
  const spread = l.variation * n * 0.5;

  for (let gy = 0; gy < gh; gy++) {
    for (let gx = 0; gx < gw; gx++) {
      const t = g[gy * gw + gx];
      const r1 = rng(), r2 = rng();
      if (!maskPass(mask(t, (gx + 0.5) * cell / field.W, (gy + 0.5) * cell / field.H), gx, gy)) continue;
      let idx = Math.round(t * (n - 1) + (r1 * 2 - 1) * spread);
      idx = Math.max(0, Math.min(n - 1, idx));
      if (t <= 0.02) idx = 0;
      const glyph = set[idx];
      const rot = glyph.rot ? Math.floor(r2 * 4) : 0;
      const ox = gx * G, oy = gy * G;
      for (let y = 0; y < G; y++) {
        const row = (oy + y) * bw + ox;
        for (let x = 0; x < G; x++) if (glyphAt(glyph, x, y, rot)) bits[row + x] = 1;
      }
      if (l.gridLines && idx > 0) {
        for (let k = 0; k < G; k++) { bits[oy * bw + ox + k] = 1; bits[(oy + k) * bw + ox] = 1; }
      }
    }
  }
  const cs = cell * scale;
  blitBits(ctx, bits, bw, bh, l.color, gw * cs, gh * cs);
}

// ── dashes / flow ────────────────────────────────────────────────────

function drawDashes(ctx, l, field, scale) {
  const cell = l.cell;
  const mask = makeMask(l);
  const rng = mulberry32(l.seed * 31337 + 3);
  const half = cell / 2;
  const fx = (l.flowX / 100) * field.W, fy = (l.flowY / 100) * field.H;
  const base = (l.angle * Math.PI) / 180;
  const p = new Path2D();
  forLattice(field, cell, l.flow === 'fixed' ? l.angle : 0, (x, y, gi, gj) => {
    const r1 = rng(), r2 = rng(), r3 = rng(), r4 = rng();
    const jx = x + (r1 - 0.5) * cell * l.jitter;
    const jy = y + (r2 - 0.5) * cell * l.jitter;
    const t = boxAvg(field, jx - half, jy - half, jx + half, jy + half);
    if (t < 0.03) return;
    if (!maskPass(mask(t, jx / field.W, jy / field.H), gi, gj)) return;
    let dir = base;
    if (l.flow === 'radial') dir = Math.atan2(jy - fy, jx - fx) + base;
    else if (l.flow === 'swirl') dir = Math.atan2(jy - fy, jx - fx) + Math.PI / 2 + base;
    dir += (r3 - 0.5) * l.jitter * 0.8;
    const len = l.dashLength * cell * t * (1 - l.jitter * 0.5 * r4) * 0.5;
    const dx = Math.cos(dir) * len * scale, dy = Math.sin(dir) * len * scale;
    const X = jx * scale, Y = jy * scale;
    p.moveTo(X - dx, Y - dy);
    p.lineTo(X + dx + 0.001, Y + dy);
  });
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(0.5, l.dashWidth * cell * scale);
  ctx.stroke(p);
}
