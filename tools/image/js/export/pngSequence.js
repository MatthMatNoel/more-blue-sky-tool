// Animation export: transparent PNG frames in a ZIP. Renders the same frames as the preview, one
// by one (not a screen recording), so nothing is dropped whatever the speed of the computer.

import { Compositor } from '../render/compositor.js';
import { clearToneCache } from '../render/tone.js';
import { makeCanvas } from '../../../../shared/js/dither/util.js';
import { Zip } from './zip.js';

/** OffscreenCanvas encodes right away; canvas.toBlob waits for the page to be idle (~1 s per frame). */
async function encodePNG(canvas) {
  if (canvas.convertToBlob) return canvas.convertToBlob({ type: 'image/png' });
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
  if (!blob) throw new Error('Image trop grande : baisse l’échelle');
  return blob;
}

/**
 * @param {object} o
 * @param {(i:number) => object} o.source frame index → image source
 * @param {(done:number) => void} o.onProgress 0..1
 * @param {AbortSignal} o.signal
 * @returns {Promise<Blob>} ZIP file
 */
export async function exportPNGSequence({ layers, source, count, scale, onProgress, signal }) {
  const compositor = new Compositor();
  const canvas = 'OffscreenCanvas' in window ? new OffscreenCanvas(2, 2) : makeCanvas(2, 2);
  const zip = new Zip();
  for (let i = 0; i < count; i++) {
    onProgress(i / count);
    await new Promise((r) => setTimeout(r)); // keeps the page responsive and lets Cancel through
    signal.throwIfAborted();
    clearToneCache();
    compositor.render(canvas, layers, source(i), scale);
    await zip.add(`frames/frame_${String(i + 1).padStart(4, '0')}.png`, await encodePNG(canvas));
  }
  return zip.blob();
}
