// Vector export: the visible layer stack as one SVG, transparent background.
// Mirrors compositor.js: bottom → top, opacity, blend modes (CSS mix-blend-mode),
// "Hide below" regions and "Erase below" as SVG masks.

import { buildLayer } from './layers.js';
import { SvgPen } from './pens.js';

/**
 * @param {object[]} layers layers[0] = top of the stack
 * @param {{W:number, H:number}} src working image
 * @param {number} scale output size multiplier (width/height attributes; viewBox stays in working px)
 * @returns {string} SVG document
 */
export function renderSVG(layers, src, scale = 1) {
  const { W, H } = src;
  const defs = [];
  let body = '';
  let maskId = 0;

  const addMask = (content) => {
    const id = `m${maskId++}`;
    defs.push(`<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}">${content}</mask>`);
    return id;
  };

  for (let i = layers.length - 1; i >= 0; i--) {
    const l = layers[i];
    if (!l.visible || l.opacity <= 0) continue;

    if (l.region && l.knockout && body) {
      const x = (l.rx / 100) * W, y = (l.ry / 100) * H, w = (l.rw / 100) * W, h = (l.rh / 100) * H;
      const hole = `<rect x="${x}" y="${y}" width="${w}" height="${h}"`;
      const id = addMask(l.regionInvert
        ? `<rect width="${W}" height="${H}" fill="#000"/>${hole} fill="#fff"/>`
        : `<rect width="${W}" height="${H}" fill="#fff"/>${hole} fill="#000"/>`);
      body = `<g mask="url(#${id})">${body}</g>`;
    }

    const pen = new SvgPen();
    buildLayer(pen, l, src, 1);
    const shapes = pen.markup();
    if (!shapes) continue;

    if (l.blend === 'destination-out') {
      if (!body) continue;
      const id = addMask(`<rect width="${W}" height="${H}" fill="#fff"/><g fill="#000" color="#000"${l.opacity < 1 ? ` opacity="${l.opacity}"` : ''}>${shapes}</g>`);
      body = `<g mask="url(#${id})">${body}</g>`;
      continue;
    }

    const attrs = [`fill="${l.color}"`, `color="${l.color}"`];
    if (l.opacity < 1) attrs.push(`opacity="${l.opacity}"`);
    if (l.blend !== 'source-over') attrs.push(`style="mix-blend-mode:${l.blend}"`);
    body += `<g id="${xmlId(l.name, i)}" ${attrs.join(' ')}>${shapes}</g>`;
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${W * scale}" height="${H * scale}" viewBox="0 0 ${W} ${H}">
${defs.length ? `<defs>${defs.join('')}</defs>\n` : ''}${body}
</svg>
`;
}

/** Layer name → valid, unique-ish XML id (shows up as layer name in Illustrator / Figma). */
function xmlId(name, i) {
  const base = name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w-]+/g, '-').replace(/^[^a-zA-Z_]+/, '');
  return `${base || 'layer'}-${i}`;
}
