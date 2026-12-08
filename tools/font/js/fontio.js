// Font loading + export (opentype.js 1.3.4, vendored in shared/vendor).

import opentype from '../../../shared/vendor/opentype/opentype.module.js'; // v1.3.4, MIT
import { processGlyph } from './engine.js';

export { opentype };

/** Let the UI repaint (progress). MessageChannel is not throttled like setTimeout. */
function yieldToBrowser() {
  return new Promise((resolve) => {
    const ch = new MessageChannel();
    ch.port1.onmessage = () => resolve();
    ch.port2.postMessage(0);
  });
}

/** @returns {opentype.Font} */
export function parseFont(buffer) {
  const sig = new Uint8Array(buffer, 0, 4);
  if (String.fromCharCode(...sig) === 'wOF2') {
    throw new Error('WOFF2 non supporté : convertis la font en TTF, OTF ou WOFF.');
  }
  return opentype.parse(buffer);
}

export function fontLabel(font) {
  const n = font.names;
  const pick = (x) => (x && (x.en || Object.values(x)[0])) || '';
  return { family: pick(n.fontFamily) || 'Font', style: pick(n.fontSubfamily) || 'Regular' };
}

/**
 * Rebuild every glyph with the dither params and return an OTF ArrayBuffer.
 * Keeps unicode mapping, advance widths and vertical metrics. Kerning/ligatures are not copied.
 */
export async function buildFont(font, params, familyName, onProgress = () => {}) {
  const { style } = fontLabel(font);
  const glyphs = [];
  const names = new Set();
  const total = font.glyphs.length;
  let lastYield = performance.now();

  for (let i = 0; i < total; i++) {
    const g = font.glyphs.get(i);
    const { commands } = processGlyph(font, g, params);
    const path = new opentype.Path();
    path.commands = commands;
    let name = g.name || (i === 0 ? '.notdef' : `gid${i}`);
    while (names.has(name)) name += '_';
    names.add(name);
    glyphs.push(new opentype.Glyph({
      name,
      unicode: g.unicode,
      unicodes: g.unicodes || (g.unicode !== undefined ? [g.unicode] : []),
      advanceWidth: g.advanceWidth || 0,
      path,
    }));
    if (performance.now() - lastYield > 40) {
      onProgress((i + 1) / total);
      await yieldToBrowser();
      lastYield = performance.now();
    }
  }
  onProgress(1);

  const out = new opentype.Font({
    familyName,
    styleName: style,
    unitsPerEm: font.unitsPerEm,
    ascender: font.ascender,
    descender: font.descender,
    designer: 'More Blue Sky — Font Dither',
    glyphs,
  });
  return out.toArrayBuffer();
}
