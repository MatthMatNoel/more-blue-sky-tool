// "Pens": the drawing backends for a layer. layers.js describes the shapes once;
// CanvasPen paints them (preview + PNG), SvgPen writes vector markup (SVG export).
//
// Pen API
//   pen.path()                    → path sink: moveTo, lineTo, closePath, rect, circle(cx, cy, r, ccw)
//   pen.fill(path)
//   pen.cutOut(path)              → canvas only: erase path from this layer (ring holes)
//   pen.stroke(path, width)       → round caps
//   pen.bits(bits, w, h, dw, dh)  → 1-bit buffer stretched over (0,0)-(dw,dh)
//   pen.text(items, size, family) → items: [{ ch, x, y }], centered
//   pen.vector                    → true when holes must be built into the path itself

import { hexToRgb, makeCanvas } from '../../../../shared/js/dither/util.js';
import { bitsToOutlines } from '../../../../shared/js/dither/outline.js';

export class CanvasPen {
  constructor(ctx, color) {
    this.ctx = ctx;
    this.color = color;
    this.vector = false;
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
  }

  path() {
    const p = new Path2D();
    p.circle = (cx, cy, r, ccw = false) => { p.moveTo(cx + r, cy); p.arc(cx, cy, r, 0, Math.PI * 2, ccw); };
    return p;
  }

  fill(p) { this.ctx.fill(p, 'nonzero'); }

  cutOut(p) {
    const { ctx } = this;
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fill(p);
    ctx.restore();
  }

  stroke(p, width) {
    this.ctx.lineCap = 'round';
    this.ctx.lineWidth = width;
    this.ctx.stroke(p);
  }

  bits(bits, w, h, dw, dh) {
    const [r, g, b] = hexToRgb(this.color);
    const img = new ImageData(w, h);
    const d = img.data;
    for (let i = 0, p = 0; i < bits.length; i++, p += 4) {
      if (!bits[i]) continue;
      d[p] = r; d[p + 1] = g; d[p + 2] = b; d[p + 3] = 255;
    }
    const tmp = makeCanvas(w, h);
    tmp.getContext('2d').putImageData(img, 0, 0);
    this.ctx.imageSmoothingEnabled = false;
    this.ctx.drawImage(tmp, 0, 0, dw, dh);
  }

  text(items, size, family) {
    const { ctx } = this;
    ctx.font = `${size}px ${family}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const it of items) ctx.fillText(it.ch, it.x, it.y);
  }
}

const n = (v) => Math.round(v * 100) / 100; // 2 decimals keeps files small

/** SVG path data builder with the same API as Path2D (subset). */
class SvgPath {
  constructor() { this.d = []; }
  moveTo(x, y) { this.d.push(`M${n(x)} ${n(y)}`); }
  lineTo(x, y) { this.d.push(`L${n(x)} ${n(y)}`); }
  closePath() { this.d.push('Z'); }
  rect(x, y, w, h) { this.d.push(`M${n(x)} ${n(y)}h${n(w)}v${n(h)}h${n(-w)}Z`); }
  circle(cx, cy, r, ccw = false) {
    const s = ccw ? 0 : 1;
    this.d.push(`M${n(cx + r)} ${n(cy)}A${n(r)} ${n(r)} 0 1 ${s} ${n(cx - r)} ${n(cy)}A${n(r)} ${n(r)} 0 1 ${s} ${n(cx + r)} ${n(cy)}Z`);
  }
  toString() { return this.d.join(''); }
}

let measureCtx = null;
/** Distance from the canvas "middle" baseline down to the alphabetic baseline, for this font. */
function middleToAlphabetic(size, family) {
  measureCtx ||= makeCanvas(1, 1).getContext('2d');
  measureCtx.font = `${size}px ${family}`;
  measureCtx.textBaseline = 'middle';
  const m = measureCtx.measureText('M');
  return m.alphabeticBaseline != null ? -m.alphabeticBaseline : size * 0.3;
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export class SvgPen {
  constructor() {
    this.parts = [];
    this.vector = true;
  }

  path() { return new SvgPath(); }

  fill(p) {
    const d = p.toString();
    if (d) this.parts.push(`<path d="${d}"/>`);
  }

  cutOut() { /* holes are built into the path (pen.vector) */ }

  stroke(p, width) {
    const d = p.toString();
    if (d) this.parts.push(`<path d="${d}" fill="none" stroke="currentColor" stroke-width="${n(width)}" stroke-linecap="round"/>`);
  }

  /** Touching pixels become one outline (like Illustrator's Unite), axis-aligned H/V segments. */
  bits(bits, w, h, dw, dh) {
    const sx = dw / w, sy = dh / h;
    let d = '';
    for (const pts of bitsToOutlines(bits, w, h)) {
      d += `M${n(pts[0] * sx)} ${n(pts[1] * sy)}`;
      for (let k = 2; k < pts.length; k += 2) {
        d += pts[k] !== pts[k - 2] ? `H${n(pts[k] * sx)}` : `V${n(pts[k + 1] * sy)}`;
      }
      d += 'Z';
    }
    if (d) this.parts.push(`<path d="${d}"/>`);
  }

  text(items, size, family) {
    if (!items.length) return;
    // Canvas centers on the em box ("middle"); SVG baselines differ between apps,
    // so place text on the alphabetic baseline with the same offset the canvas uses.
    const dy = middleToAlphabetic(size, family);
    const t = items.map((it) => `<text x="${n(it.x)}" y="${n(it.y + dy)}">${esc(it.ch)}</text>`).join('');
    this.parts.push(`<g font-size="${n(size)}" font-family="${esc(family)}" text-anchor="middle">${t}</g>`);
  }

  markup() { return this.parts.join(''); }
}
