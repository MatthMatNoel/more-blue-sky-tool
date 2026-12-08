// 8×8 one-bit glyph library for the pattern-tile mode.
// Each glyph is a predicate (x, y) → ink. Sets are sorted by ink density automatically.

export const G = 8;

const c = (x, y) => [x - 3.5, y - 3.5]; // centered coords

// pinwheel with blades in each quadrant of size q (q = 4 → one pinwheel per tile)
const pinwheel = (q) => (x, y) => {
  const lx = x % q, ly = y % q, top = (y % (q * 2)) < q, left = (x % (q * 2)) < q;
  const e = q - 1;
  if (top && left) return ly < lx;
  if (top && !left) return lx < e - ly;
  if (!top && !left) return ly > lx;
  return lx > e - ly;
};

const DEFS = {
  empty: () => false,
  dot: (x, y) => { const [u, v] = c(x, y); return Math.abs(u) < 1 && Math.abs(v) < 1; },
  dots4: (x, y) => (x % 4 === 1 || x % 4 === 2) && (y % 4 === 1 || y % 4 === 2),
  corners: (x, y) => { const [u, v] = c(x, y); return Math.abs(u) > 2 && Math.abs(v) > 2; },
  plus: (x, y) => { const [u, v] = c(x, y); return (Math.abs(u) < 1 && Math.abs(v) < 3) || (Math.abs(v) < 1 && Math.abs(u) < 3); },
  xcross: (x, y) => x === y || x === 7 - y,
  frame: (x, y) => { const [u, v] = c(x, y); const m = Math.max(Math.abs(u), Math.abs(v)); return m > 1.6 && m < 3; },
  ring: (x, y) => { const [u, v] = c(x, y); const r = Math.hypot(u, v); return r > 1.9 && r < 3.6; },
  diamond: (x, y) => { const [u, v] = c(x, y); return Math.abs(u) + Math.abs(v) < 3.2; },
  hstripes: (x, y) => y % 4 < 2,
  dstripes: (x, y) => (x + y) % 4 < 2,
  checker: (x, y) => (((x >> 1) + (y >> 1)) & 1) === 0,
  bigsq: (x, y) => { const [u, v] = c(x, y); return Math.max(Math.abs(u), Math.abs(v)) < 2.6; },
  starburst: (x, y) => { const [u, v] = c(x, y); return Math.abs(u) < 1 || Math.abs(v) < 1 || Math.abs(u - v) < 1 || Math.abs(u + v) < 1; },
  invdiamond: (x, y) => { const [u, v] = c(x, y); return Math.abs(u) + Math.abs(v) >= 2.5; },
  invdot: (x, y) => { const [u, v] = c(x, y); return !(Math.abs(u) < 1.5 && Math.abs(v) < 1.5); },
  full: () => true,
  // pinwheel family
  pin: pinwheel(4),
  pinsmall: pinwheel(2),
  tri: (x, y) => y < x,
  check1: (x, y) => ((x + y) & 1) === 0,
  pinframe: (x, y) => pinwheel(4)(x, y) || x === 0 || y === 0,
  // block family
  quarter: (x, y) => x < 4 && y < 4,
  half: (x) => x < 4,
  diag: (x, y) => x + y < 8,
  threeq: (x, y) => !(x >= 4 && y >= 4),
  smallsq: (x, y) => x < 2 && y < 2,
};

const SETS = {
  geometric: ['empty', 'dot', 'dots4', 'corners', 'plus', 'xcross', 'frame', 'ring', 'diamond', 'hstripes', 'dstripes', 'checker', 'bigsq', 'starburst', 'invdiamond', 'invdot', 'full'],
  pinwheel: ['empty', 'pinsmall', 'pin', 'tri', 'check1', 'pinframe', 'checker', 'full'],
  blocks: ['empty', 'smallsq', 'quarter', 'half', 'diag', 'threeq', 'full'],
};
SETS.mixed = [...new Set([...SETS.geometric, ...SETS.pinwheel, ...SETS.blocks])];

// glyphs that look good with random 90° rotations
export const ROTATABLE = new Set(['tri', 'pin', 'pinsmall', 'pinframe', 'quarter', 'half', 'diag', 'threeq', 'smallsq', 'hstripes', 'dstripes']);

const built = {};

/** @returns {{name:string, bits:Uint8Array, density:number, rot:boolean}[]} sorted by density */
export function glyphSet(name) {
  if (built[name]) return built[name];
  const list = (SETS[name] || SETS.geometric).map((n) => {
    const bits = new Uint8Array(G * G);
    let count = 0;
    for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
      const on = DEFS[n](x, y) ? 1 : 0;
      bits[y * G + x] = on;
      count += on;
    }
    return { name: n, bits, density: count / (G * G), rot: ROTATABLE.has(n) };
  });
  list.sort((a, b) => a.density - b.density);
  return (built[name] = list);
}

/** Read glyph pixel with rotation r (0..3). */
export function glyphAt(glyph, x, y, r) {
  let gx = x, gy = y;
  const e = G - 1;
  if (r === 1) { gx = y; gy = e - x; }
  else if (r === 2) { gx = e - x; gy = e - y; }
  else if (r === 3) { gx = e - y; gy = x; }
  return glyph.bits[gy * G + gx];
}
