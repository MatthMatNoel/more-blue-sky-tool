// Cover a 1-bit bitmap with few rectangles: horizontal runs, merged downwards when identical.
// Used for vector output (fonts, SVG) so pixel art doesn't become one shape per pixel.

/**
 * @param {Uint8Array} bits w*h, 1 = ink
 * @param {(c0:number, r0:number, c1:number, r1:number) => void} emit exclusive ends, rows top → bottom
 */
export function bitsToRects(bits, w, h, emit) {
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
      const comma = key.indexOf(',');
      emit(+key.slice(0, comma), r0, +key.slice(comma + 1), r);
    }
    open = next;
  }
}
