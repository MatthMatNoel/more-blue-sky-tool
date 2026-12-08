// Composite visible layers into one transparent canvas. Per-layer cache: only changed layers re-render.

import { drawLayer } from './layers.js';
import { makeCanvas } from '../../../../shared/js/dither/util.js';

const COMPOSITE_ONLY = new Set(['id', 'name', 'visible', 'opacity', 'blend']);

function layerKey(l, src, scale) {
  const parts = [src.id, scale];
  for (const k of Object.keys(l)) if (!COMPOSITE_ONLY.has(k)) parts.push(k + ':' + l[k]);
  return parts.join('|');
}

export class Compositor {
  constructor() {
    this.cache = new Map(); // layer.id → { key, canvas }
  }

  /** Render layer canvases (cached) and composite into `target` (resized to fit). */
  render(target, layers, src, scale = 1) {
    const W = Math.round(src.W * scale), H = Math.round(src.H * scale);
    if (target.width !== W || target.height !== H) { target.width = W; target.height = H; }
    const ctx = target.getContext('2d');
    ctx.clearRect(0, 0, W, H);

    const alive = new Set();
    // layers[0] is the top of the stack → draw bottom first
    for (let i = layers.length - 1; i >= 0; i--) {
      const l = layers[i];
      alive.add(l.id);
      if (!l.visible || l.opacity <= 0) continue;
      const canvas = this.layerCanvas(l, src, scale);
      if (l.region && l.knockout) knockout(ctx, l, W, H);
      ctx.globalAlpha = l.opacity;
      ctx.globalCompositeOperation = l.blend;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(canvas, 0, 0);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    for (const id of this.cache.keys()) if (!alive.has(id)) this.cache.delete(id);
  }

  layerCanvas(l, src, scale) {
    const key = layerKey(l, src, scale);
    const hit = this.cache.get(l.id);
    if (hit && hit.key === key) return hit.canvas;
    const W = Math.round(src.W * scale), H = Math.round(src.H * scale);
    const canvas = hit && hit.canvas.width === W && hit.canvas.height === H ? hit.canvas : makeCanvas(W, H);
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, W, H);
    drawLayer(ctx, l, src, scale);
    this.cache.set(l.id, { key, canvas });
    return canvas;
  }

  clear() {
    this.cache.clear();
  }
}

/** Clear the layers below inside the layer's region (or outside it when inverted). */
function knockout(ctx, l, W, H) {
  const x = (l.rx / 100) * W, y = (l.ry / 100) * H;
  const w = (l.rw / 100) * W, h = (l.rh / 100) * H;
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  if (l.regionInvert) ctx.rect(0, 0, W, H);
  ctx.rect(x, y, w, h);
  ctx.fill('evenodd');
  ctx.restore();
}

/** One-off full render for export (no cache pollution). */
export function renderExport(layers, src, scale) {
  const c = makeCanvas(src.W * scale, src.H * scale);
  new Compositor().render(c, layers, src, scale);
  return c;
}
