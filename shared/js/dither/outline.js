// Trace a 1-bit bitmap into outlines: one closed polygon per region border,
// touching pixels merged ("Unite" in Illustrator). Holes are wound the other
// way, so the result fills correctly with the default nonzero rule.
//
// Edges are directed with ink on their right (screen coords, y down):
// outer borders run clockwise, holes counter-clockwise.

const DX = [1, 0, -1, 0]; // 0 right, 1 down, 2 left, 3 up
const DY = [0, 1, 0, -1];

/**
 * @param {Uint8Array} bits w*h, 1 = ink
 * @returns {number[][]} polygons as flat [x0, y0, x1, y1, …] corner lists (grid units)
 */
export function bitsToOutlines(bits, w, h) {
  const vw = w + 1;
  const outs = new Uint8Array(vw * (h + 1)); // per vertex: bitmask of outgoing edge directions
  const ink = (x, y) => x >= 0 && y >= 0 && x < w && y < h && bits[y * w + x];

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!bits[y * w + x]) continue;
      if (!ink(x, y - 1)) outs[y * vw + x] |= 1;               // top: → from (x, y)
      if (!ink(x + 1, y)) outs[y * vw + x + 1] |= 2;           // right: ↓ from (x+1, y)
      if (!ink(x, y + 1)) outs[(y + 1) * vw + x + 1] |= 4;     // bottom: ← from (x+1, y+1)
      if (!ink(x - 1, y)) outs[(y + 1) * vw + x] |= 8;         // left: ↑ from (x, y+1)
    }
  }

  const polys = [];
  for (let start = 0; start < outs.length; start++) {
    while (outs[start]) {
      let v = start;
      let d = 31 - Math.clz32(outs[start] & -outs[start]); // lowest set bit
      const pts = [];
      let prev = -1;
      do {
        if (d !== prev) pts.push(v % vw, (v / vw) | 0);
        outs[v] &= ~(1 << d);
        prev = d;
        v += DX[d] + DY[d] * vw;
        const m = outs[v];
        if (!m) break;
        // At a diagonal touch (two exits) turn right: keeps the regions apart, like pixel art reads.
        const r = (d + 1) & 3, l = (d + 3) & 3;
        d = m & (1 << r) ? r : m & (1 << d) ? d : l;
      } while (v !== start);
      if (pts.length >= 4) polys.push(pts);
    }
  }
  return polys;
}
