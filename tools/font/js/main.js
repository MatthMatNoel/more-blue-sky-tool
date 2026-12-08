// Font Dither — bootstrap and wiring.

import { defaults, normalizeParams, randomizeParams, coerce, PANEL_SCHEMA } from './schema.js';
import { processGlyph } from './engine.js';
import { parseFont, fontLabel, buildFont } from './fontio.js';
import { BUILTIN, loadUserPresets, addUserPreset, deleteUserPreset, exportPresetsJSON, importPresetsJSON, presetParams } from './presets.js';
import { createParamPanel } from '../../../shared/js/ui/params.js';
import { renderPresetList } from '../../../shared/js/ui/presetList.js';
import { isMobile, setupMobileTabs, onLongPress, saveFile } from '../../../shared/js/ui/mobile.js';

const SAMPLE_FONT = { name: 'Absans-Regular.woff', url: '../../shared/fonts/Absans-Regular.woff' };
const SESSION_KEY = 'mbs.font.session';
const DEFAULT_TEXT = 'More Blue Sky\nABCDEFGHIJKLM\nNOPQRSTUVWXYZ\nabcdefghijklm\nnopqrstuvwxyz\n0123456789 &?!';

const $ = (id) => document.getElementById(id);
const el = {
  preview: $('preview'), stage: $('stage'), params: $('params'), status: $('status'), toast: $('toast'),
  text: $('text'), fontName: $('font-name'), fontInfo: $('font-info'), exportName: $('export-name'), presetList: $('preset-list'),
};

const session = restoreSession();
const DEFAULT_SIZE = isMobile() ? 40 : 120;
const state = {
  params: normalizeParams(session.params || defaults()),
  text: session.text ?? DEFAULT_TEXT,
  view: { size: DEFAULT_SIZE, leading: 1.1, ink: '#ffffff', bg: '#1257ff', outline: false, compare: false, ...(session.view || {}) },
  font: null,
  fontFile: '',
};

// ── helpers ─────────────────────────────────────────────────────────

function toast(msg) {
  el.toast.textContent = msg;
  el.toast.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => el.toast.classList.remove('show'), 2200);
}

const download = saveFile; // share sheet on phones, normal download elsewhere

function saveSession() {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify({ params: state.params, text: state.text, view: { ...state.view, compare: false } }));
  } catch { /* storage unavailable */ }
}

function restoreSession() {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY)) || {}; } catch { return {}; }
}

// ── history (params only) ───────────────────────────────────────────

const history = { past: [], future: [], pending: null, timer: 0 };

function setParams(next, { coalesce = false } = {}) {
  if (!history.pending) history.pending = JSON.stringify(state.params);
  state.params = normalizeParams(next);
  clearTimeout(history.timer);
  if (coalesce) history.timer = setTimeout(commitHistory, 400); else commitHistory();
  onParamsChanged();
}

function commitHistory() {
  if (history.pending && history.pending !== JSON.stringify(state.params)) {
    history.past.push(history.pending);
    if (history.past.length > 100) history.past.shift();
    history.future = [];
  }
  history.pending = null;
  saveSession();
  updateUndo();
}

function undo() {
  clearTimeout(history.timer); commitHistory();
  if (!history.past.length) return;
  history.future.push(JSON.stringify(state.params));
  state.params = normalizeParams(JSON.parse(history.past.pop()));
  saveSession(); onParamsChanged(); updateUndo();
}

function redo() {
  clearTimeout(history.timer); commitHistory();
  if (!history.future.length) return;
  history.past.push(JSON.stringify(state.params));
  state.params = normalizeParams(JSON.parse(history.future.pop()));
  saveSession(); onParamsChanged(); updateUndo();
}

function updateUndo() {
  $('btn-undo').disabled = !history.past.length && !history.pending;
  $('btn-redo').disabled = !history.future.length;
}

// ── font loading ────────────────────────────────────────────────────

async function loadFontBuffer(buffer, filename) {
  try {
    state.font = parseFont(buffer);
  } catch (err) {
    toast(err.message.startsWith('WOFF2') ? err.message : 'Font illisible : ' + err.message);
    return;
  }
  state.fontFile = filename;
  const { family, style } = fontLabel(state.font);
  el.fontName.textContent = `${family} ${style}`;
  el.exportName.value = `${family} Dither`;
  const f = state.font;
  el.fontInfo.innerHTML = '';
  for (const [k, v] of [['Famille', family], ['Style', style], ['Glyphes', f.glyphs.length], ['Units/em', f.unitsPerEm], ['Fichier', filename]]) {
    const dt = document.createElement('dt'); dt.textContent = k;
    const dd = document.createElement('dd'); dd.textContent = v; dd.title = v;
    el.fontInfo.append(dt, dd);
  }
  glyphCache.clear();
  scheduleRender();
}

async function loadSample() {
  const res = await fetch(SAMPLE_FONT.url);
  if (!res.ok) { toast('Font d’exemple introuvable'); return; }
  await loadFontBuffer(await res.arrayBuffer(), SAMPLE_FONT.name);
}

// ── preview ─────────────────────────────────────────────────────────

/** glyph index → { path: Path2D (font units, y up), original: Path2D } for current params */
const glyphCache = new Map();
let cacheKey = '';

function glyphPaths(g) {
  const key = JSON.stringify(state.params);
  if (key !== cacheKey) { glyphCache.clear(); cacheKey = key; }
  let hit = glyphCache.get(g.index);
  if (!hit) {
    const { commands } = processGlyph(state.font, g, state.params);
    hit = { path: toPath2D(commands), original: toPath2D(g.path?.commands || []) };
    glyphCache.set(g.index, hit);
  }
  return hit;
}

function toPath2D(cmds) {
  const p = new Path2D();
  for (const c of cmds) {
    if (c.type === 'M') p.moveTo(c.x, c.y);
    else if (c.type === 'L') p.lineTo(c.x, c.y);
    else if (c.type === 'Q') p.quadraticCurveTo(c.x1, c.y1, c.x, c.y);
    else if (c.type === 'C') p.bezierCurveTo(c.x1, c.y1, c.x2, c.y2, c.x, c.y);
    else if (c.type === 'Z') p.closePath();
  }
  return p;
}

/** Lay out the text and paint it. Kerning is not applied, to match the exported font. */
function paint(canvas, { scale, ink, bg, outline, compare, width }) {
  const f = state.font;
  const { size, leading } = state.view;
  const pad = Math.round(size * 0.25);
  const lines = state.text.split('\n');
  const lineH = size * leading;
  const s = size / f.unitsPerEm;
  const ascent = f.ascender * s;
  const height = Math.ceil(pad * 2 + ascent + (lines.length - 1) * lineH - f.descender * s);

  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (bg && bg !== 'checker') { ctx.fillStyle = bg; ctx.fillRect(0, 0, canvas.width, canvas.height); }

  let unique = new Set();
  lines.forEach((line, li) => {
    let x = pad;
    const baseline = pad + ascent + li * lineH;
    for (const ch of Array.from(line)) {
      const g = f.charToGlyph(ch);
      unique.add(g.index);
      const { path, original } = glyphPaths(g);
      ctx.setTransform(s * scale, 0, 0, -s * scale, x * scale, baseline * scale);
      if (compare) {
        ctx.fillStyle = ink; ctx.fill(original, 'nonzero');
      } else {
        ctx.fillStyle = ink; ctx.fill(path, 'nonzero');
        if (outline) {
          ctx.strokeStyle = ink === '#ff3b6b' ? '#fff' : '#ff3b6b';
          ctx.lineWidth = 1.25 / (s * scale) * scale;
          ctx.stroke(original);
        }
      }
      x += (g.advanceWidth || 0) * s;
    }
  });
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  return { glyphs: unique.size, height };
}

let raf = 0;
function scheduleRender() {
  if (raf) return;
  raf = requestAnimationFrame(() => {
    raf = 0;
    if (!state.font) return;
    const t0 = performance.now();
    const v = state.view;
    const width = el.stage.clientWidth;
    const { glyphs, height } = paint(el.preview, {
      scale: devicePixelRatio || 1, width, ink: v.ink, bg: null, outline: v.outline, compare: v.compare,
    });
    el.preview.style.height = height + 'px';
    el.status.textContent = `${glyphs} glyphes · grille ${state.params.resolution}/em · ${(performance.now() - t0).toFixed(0)} ms`;
  });
}

function applyView() {
  const v = state.view;
  el.stage.classList.toggle('checker', v.bg === 'checker');
  el.stage.style.backgroundColor = v.bg === 'checker' ? '' : v.bg;
  $('size').value = v.size;
  $('leading').value = v.leading;
  $('btn-outline').setAttribute('aria-pressed', String(v.outline));
  $('btn-compare').setAttribute('aria-pressed', String(v.compare));
  for (const [id, val] of [['seg-ink', v.ink], ['seg-bg', v.bg]]) {
    for (const b of $(id).querySelectorAll('button')) b.classList.toggle('on', b.dataset.v === val);
  }
  scheduleRender();
}

function setView(patch) {
  Object.assign(state.view, patch);
  saveSession();
  applyView();
}

// ── export ──────────────────────────────────────────────────────────

async function exportFont() {
  if (!state.font) return;
  const name = el.exportName.value.trim() || 'Dither Font';
  const btn = $('btn-export');
  btn.disabled = true;
  try {
    const buf = await buildFont(state.font, state.params, name, (k) => { el.status.textContent = `Export… ${Math.round(k * 100)}%`; });
    download(new Blob([buf], { type: 'font/otf' }), `${name.replace(/[^\w\- ]+/g, '').replace(/\s+/g, '-')}.otf`);
    toast(`Font exportée · ${state.font.glyphs.length} glyphes`);
  } catch (err) {
    console.error(err);
    toast('Export impossible : ' + err.message);
  } finally {
    btn.disabled = false;
    scheduleRender();
  }
}

function exportPNG() {
  if (!state.font) return;
  const c = document.createElement('canvas');
  paint(c, { scale: 2, width: el.stage.clientWidth, ink: state.view.ink, bg: null, outline: false, compare: false });
  c.toBlob((blob) => download(blob, 'font-dither-preview.png'), 'image/png');
}

// ── presets ─────────────────────────────────────────────────────────

const presetActions = {
  apply(p) { setParams(presetParams(p)); toast(`Preset « ${p.name} »`); },
  remove(p) {
    if (!confirm(`Supprimer le preset « ${p.name} » ?`)) return;
    deleteUserPreset(p.id);
    refreshPresets();
  },
};

function refreshPresets() {
  renderPresetList(el.presetList, { builtin: BUILTIN, user: loadUserPresets(), actions: presetActions });
}

// ── UI ──────────────────────────────────────────────────────────────

const panel = createParamPanel(el.params, PANEL_SCHEMA, (key, value, opts) => setParams({ ...state.params, [key]: value }, opts), coerce);

function onParamsChanged() {
  panel.sync(state.params);
  scheduleRender();
}

function bindEvents() {
  $('btn-open').addEventListener('click', () => $('file-input').click());
  $('file-input').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (f) loadFontBuffer(await f.arrayBuffer(), f.name);
  });

  ['dragenter', 'dragover'].forEach((t) => el.stage.addEventListener(t, (e) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    el.stage.classList.add('dragging');
  }));
  ['dragleave', 'drop'].forEach((t) => el.stage.addEventListener(t, () => el.stage.classList.remove('dragging')));
  el.stage.addEventListener('drop', async (e) => {
    const f = e.dataTransfer.files[0];
    if (!f) return;
    e.preventDefault();
    loadFontBuffer(await f.arrayBuffer(), f.name);
  });

  el.text.value = state.text;
  el.text.addEventListener('input', () => { state.text = el.text.value; saveSession(); scheduleRender(); });

  $('size').addEventListener('input', (e) => setView({ size: +e.target.value }));
  $('leading').addEventListener('input', (e) => setView({ leading: +e.target.value }));
  $('seg-ink').addEventListener('click', (e) => { const v = e.target.closest('button')?.dataset.v; if (v) setView({ ink: v }); });
  $('seg-bg').addEventListener('click', (e) => { const v = e.target.closest('button')?.dataset.v; if (v) setView({ bg: v }); });
  $('btn-outline').addEventListener('click', () => setView({ outline: !state.view.outline }));
  const compare = $('btn-compare');
  compare.addEventListener('pointerdown', () => setView({ compare: true }));
  ['pointerup', 'pointerleave'].forEach((t) => compare.addEventListener(t, () => state.view.compare && setView({ compare: false })));
  new ResizeObserver(scheduleRender).observe(el.stage);

  $('btn-random').addEventListener('click', () => setParams(randomizeParams(state.params)));
  $('btn-random-algo').addEventListener('click', () => setParams(randomizeParams(state.params, { algo: true })));
  $('btn-undo').addEventListener('click', undo);
  $('btn-redo').addEventListener('click', redo);
  $('btn-export').addEventListener('click', exportFont);
  $('btn-png').addEventListener('click', exportPNG);

  $('preset-save').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('preset-name').value.trim() || `Preset ${new Date().toLocaleString('fr-FR')}`;
    addUserPreset(name, state.params);
    $('preset-name').value = '';
    refreshPresets();
    toast(`Preset « ${name} » sauvé`);
  });
  $('btn-preset-export').addEventListener('click', () => {
    download(new Blob([exportPresetsJSON()], { type: 'application/json' }), 'font-presets.json');
  });
  $('btn-preset-import').addEventListener('click', () => $('preset-file').click());
  $('preset-file').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    try {
      const n = importPresetsJSON(await f.text());
      refreshPresets();
      toast(`${n} preset${n > 1 ? 's' : ''} importé${n > 1 ? 's' : ''}`);
    } catch (err) {
      toast(err.message?.startsWith('Presets for') ? 'Ces presets viennent d’un autre tool' : 'JSON invalide');
    }
  });

  window.addEventListener('keydown', (e) => {
    const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) && e.target.type !== 'range';
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    if (mod && e.key.toLowerCase() === 'e') { e.preventDefault(); exportFont(); return; }
    if (typing || mod) return;
    if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) setView({ compare: true }); }
    else if (e.key === 'r') setParams(randomizeParams(state.params));
    else if (e.key === 'R') setParams(randomizeParams(state.params, { algo: true }));
    else if (e.key === 'o' || e.key === 'O') setView({ outline: !state.view.outline });
  });
  window.addEventListener('keyup', (e) => {
    if (e.code !== 'Space') return;
    if (!/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) || e.target.type === 'range') e.preventDefault();
    if (state.view.compare) setView({ compare: false });
  });
}

// ── boot ────────────────────────────────────────────────────────────

bindEvents();
setupMobileTabs(document.querySelector('.layout'), [
  { label: 'Texte · Presets', panel: document.querySelector('.side.left') },
  { label: 'Style', panel: document.querySelector('.side.right') },
]);
onLongPress(el.stage, () => setView({ compare: true }), () => setView({ compare: false }));
panel.sync(state.params);
refreshPresets();
updateUndo();
applyView();
loadSample();
