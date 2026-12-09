// Image tool — bootstrap and wiring.

import { defaultLayer, normalizeLayer, randomizeLayer, uid, coerce, PANEL_SCHEMA } from './schema.js';
import { createStore } from './state.js';
import { Compositor, renderExport } from './render/compositor.js';
import { renderSVG } from './render/svg.js';
import { clearToneCache } from './render/tone.js';
import { blueNoise } from '../../../shared/js/dither/matrices.js';
import { createParamPanel } from '../../../shared/js/ui/params.js';
import { renderLayerList } from './ui/layerList.js';
import { isMobile, setupMobileTabs, onLongPress, saveFile } from '../../../shared/js/ui/mobile.js';
import { renderPresetList } from '../../../shared/js/ui/presetList.js';
import { BUILTIN, loadUserPresets, addUserPreset, deleteUserPreset, instantiate, exportPresetsJSON, importPresetsJSON } from './presets.js';

const SAMPLES = [
  { name: 'clouds-01', url: '../../assets/samples/clouds-01.jpg' },
  { name: 'clouds-02', url: '../../assets/samples/clouds-02.jpg' },
  { name: 'scan-01', url: '../../assets/samples/scan-01.jpg' },
];
const MAX_CANVAS_SIDE = 16384;
const MAX_CANVAS_AREA = 180e6;

const $ = (id) => document.getElementById(id);
const store = createStore();
const { state } = store;
const compositor = new Compositor();

const el = {
  photo: $('photo'), dither: $('dither'), box: $('canvas-box'), stage: $('stage'),
  layerList: $('layer-list'), presetList: $('preset-list'), params: $('params'),
  layerName: $('layer-name'), status: $('status'), toast: $('toast'),
};

let original = null; // ImageBitmap at full res
let originalName = 'image';
let lastRenderMs = 0;

// ── helpers ─────────────────────────────────────────────────────────

const selected = () => state.layers.find((l) => l.id === state.selectedId) || state.layers[0];

function toast(msg) {
  el.toast.textContent = msg;
  el.toast.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => el.toast.classList.remove('show'), 1800);
}

const download = saveFile; // share sheet on phones, normal download elsewhere

function nextLayerName() {
  const nums = state.layers.map((l) => parseInt(/^Layer (\d+)$/.exec(l.name)?.[1] || 0, 10));
  return 'Layer ' + (Math.max(0, ...nums) + 1);
}

// ── image source ────────────────────────────────────────────────────

async function loadImage(blob, name) {
  try {
    original = await createImageBitmap(blob);
  } catch {
    toast('Image illisible');
    return;
  }
  originalName = name.replace(/\.[^.]+$/, '') || 'image';
  buildSource();
}

async function loadSample(i) {
  const s = SAMPLES[i];
  const res = await fetch(s.url);
  if (!res.ok) { toast('Sample introuvable : ' + s.url); return; }
  await loadImage(await res.blob(), s.name);
}

/** Downscale original to working size → pixel data shared by preview and export. */
function buildSource() {
  if (!original) return;
  const ow = original.width, oh = original.height;
  const long = state.workingSize || Math.max(ow, oh);
  const s = Math.min(1, long / Math.max(ow, oh));
  const W = Math.max(1, Math.round(ow * s)), H = Math.max(1, Math.round(oh * s));
  el.photo.width = W;
  el.photo.height = H;
  const ctx = el.photo.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(original, 0, 0, W, H);
  state.image = { id: uid(), name: originalName, W, H, data: ctx.getImageData(0, 0, W, H).data };
  clearToneCache();
  compositor.clear();
  layoutStage();
  scheduleRender();
}

// ── render ──────────────────────────────────────────────────────────

let raf = 0;
function scheduleRender() {
  if (raf) return;
  raf = requestAnimationFrame(() => {
    raf = 0;
    if (!state.image) return;
    const t0 = performance.now();
    compositor.render(el.dither, state.layers, state.image, 1);
    lastRenderMs = performance.now() - t0;
    updateStatus();
  });
}

function exportSize() {
  const { W, H } = state.image;
  let s = state.exportScale;
  while (s > 1 && (W * s > MAX_CANVAS_SIDE || H * s > MAX_CANVAS_SIDE || W * H * s * s > MAX_CANVAS_AREA)) s /= 2;
  return { s, w: W * s, h: H * s };
}

function updateStatus() {
  if (!state.image) return;
  const { W, H } = state.image;
  const { w, h } = exportSize();
  el.status.textContent = state.exportFormat === 'svg'
    ? `${W}×${H} · ${lastRenderMs.toFixed(0)} ms · export SVG ${W * state.exportScale}×${H * state.exportScale}`
    : `${W}×${H} · ${lastRenderMs.toFixed(0)} ms · export ${w}×${h}`;
}

function exportFile() {
  return state.exportFormat === 'svg' ? exportSVG() : exportPNG();
}

/** Vector export: real shapes, no canvas size limit. Scale only sets the document size. */
async function exportSVG() {
  if (!state.image) return;
  el.status.textContent = 'Export SVG…';
  await new Promise((r) => setTimeout(r, 20));
  const s = state.exportScale;
  const svg = renderSVG(state.layers, state.image, s);
  const blob = new Blob([svg], { type: 'image/svg+xml' });
  const { W, H } = state.image;
  await download(blob, `${state.image.name}-dither-${W * s}x${H * s}.svg`);
  const mb = blob.size / 1048576;
  toast(`SVG exporté · ${mb >= 1 ? mb.toFixed(1) + ' Mo' : Math.ceil(blob.size / 1024) + ' Ko'}${mb > 20 ? ' (lourd : grossis Cell size)' : ''}`);
  updateStatus();
}

async function exportPNG() {
  if (!state.image) return;
  const { s, w, h } = exportSize();
  if (s !== state.exportScale) toast(`Échelle réduite à ×${s} (limite canvas)`);
  el.status.textContent = 'Export…';
  await new Promise((r) => setTimeout(r, 20));
  const canvas = renderExport(state.layers, state.image, s);
  canvas.toBlob((blob) => {
    download(blob, `${state.image.name}-dither-${w}x${h}.png`);
    toast(`PNG exporté · ${w}×${h}`);
    updateStatus();
  }, 'image/png');
}

// ── stage view ──────────────────────────────────────────────────────

function layoutStage() {
  if (!state.image) return;
  const { W, H } = state.image;
  const { zoom, photo, photoOpacity, compare, stageBg } = state.view;
  let dw, dh;
  if (zoom === 'fit') {
    const pad = 48;
    const k = Math.min((el.stage.clientWidth - pad) / W, (el.stage.clientHeight - pad) / H);
    dw = W * k; dh = H * k;
  } else {
    dw = W * +zoom; dh = H * +zoom;
  }
  for (const c of [el.photo, el.dither]) { c.style.width = dw + 'px'; c.style.height = dh + 'px'; }
  el.stage.classList.toggle('zoomed', zoom !== 'fit');
  // Compare always shows the original photo at full opacity, whatever the photo/bg settings
  el.photo.style.visibility = photo || compare ? 'visible' : 'hidden';
  el.photo.style.opacity = compare ? 1 : photoOpacity;
  el.dither.style.visibility = compare ? 'hidden' : 'visible';
  el.box.classList.toggle('checker', stageBg === 'checker');
  el.box.style.backgroundColor = stageBg === 'checker' ? '' : stageBg;

  $('btn-photo').setAttribute('aria-pressed', String(photo));
  $('btn-compare').setAttribute('aria-pressed', String(compare));
  $('photo-opacity').value = photoOpacity;
  segSet('seg-zoom', String(zoom));
  segSet('seg-bg', stageBg);
}

function segSet(id, v) {
  for (const b of $(id).querySelectorAll('button')) b.classList.toggle('on', b.dataset.v === v);
}

// ── layer actions ───────────────────────────────────────────────────

const layerActions = {
  select(id) { state.selectedId = id; refreshLayersUI(); },
  toggle(id) { store.update((s) => { const l = s.layers.find((x) => x.id === id); l.visible = !l.visible; }); },
  duplicate(id) {
    store.update((s) => {
      const i = s.layers.findIndex((x) => x.id === id);
      const copy = normalizeLayer({ ...s.layers[i], id: uid(), name: s.layers[i].name + ' copy' });
      s.layers.splice(i, 0, copy);
      s.selectedId = copy.id;
    });
  },
  remove(id) {
    if (state.layers.length <= 1) { toast('Il faut au moins un calque'); return; }
    store.update((s) => {
      const i = s.layers.findIndex((x) => x.id === id);
      s.layers.splice(i, 1);
      if (s.selectedId === id) s.selectedId = s.layers[Math.min(i, s.layers.length - 1)].id;
    });
  },
  move(from, to) {
    store.update((s) => { const [l] = s.layers.splice(from, 1); s.layers.splice(to, 0, l); });
  },
};

function addLayer() {
  const cur = selected();
  // new layer inherits tone + color settings of the selected one → faster to stack variations
  const l = defaultLayer({
    name: nextLayerName(),
    source: cur?.source, contrast: cur?.contrast, brightness: cur?.brightness, gamma: cur?.gamma, color: cur?.color,
  });
  store.update((s) => { s.layers.unshift(l); s.selectedId = l.id; });
}

function setParam(key, value, { coalesce }) {
  const id = selected().id;
  store.update((s) => {
    const i = s.layers.findIndex((x) => x.id === id);
    s.layers[i] = normalizeLayer({ ...s.layers[i], [key]: value });
  }, { coalesce });
}

function randomize(withAlgo) {
  const id = selected().id;
  store.update((s) => {
    const i = s.layers.findIndex((x) => x.id === id);
    s.layers[i] = { ...randomizeLayer(s.layers[i], { algo: withAlgo }), id, name: s.layers[i].name };
  });
}

// ── presets ─────────────────────────────────────────────────────────

const presetActions = {
  apply(p) {
    const layers = instantiate(p);
    store.update((s) => { s.layers = layers; s.selectedId = layers[0].id; });
    toast(`Preset « ${p.name} »`);
  },
  append(p) {
    const layers = instantiate(p);
    store.update((s) => { s.layers = [...layers, ...s.layers]; s.selectedId = layers[0].id; });
    toast(`+ ${layers.length} calque${layers.length > 1 ? 's' : ''} de « ${p.name} »`);
  },
  remove(p) {
    if (!confirm(`Supprimer le preset « ${p.name} » ?`)) return;
    deleteUserPreset(p.id);
    refreshPresets();
  },
};

function refreshPresets() {
  renderPresetList(el.presetList, {
    builtin: BUILTIN,
    user: loadUserPresets(),
    meta: (p) => String(p.layers.length),
    actions: presetActions,
  });
}

// ── UI sync ─────────────────────────────────────────────────────────

const panel = createParamPanel(el.params, PANEL_SCHEMA, setParam, coerce);

function refreshLayersUI() {
  renderLayerList(el.layerList, state.layers, state.selectedId, layerActions);
  const l = selected();
  if (l) {
    panel.sync(l);
    if (document.activeElement !== el.layerName) el.layerName.value = l.name;
  }
  $('btn-undo').disabled = !store.canUndo();
  $('btn-redo').disabled = !store.canRedo();
}

store.subscribe((s, what) => {
  if (what === 'layers') { refreshLayersUI(); scheduleRender(); }
  if (what === 'view') layoutStage();
  if (what === 'global') updateStatus();
});

// ── events ──────────────────────────────────────────────────────────

function bindEvents() {
  // image
  $('btn-open').addEventListener('click', () => $('file-input').click());
  $('file-input').addEventListener('change', (e) => {
    const f = e.target.files[0];
    if (f) loadImage(f, f.name);
    e.target.value = '';
  });
  const sel = $('sel-sample');
  sel.add(new Option('Images de test…', ''));
  SAMPLES.forEach((s, i) => sel.add(new Option(s.name, i)));
  sel.addEventListener('change', () => { if (sel.value !== '') loadSample(+sel.value); sel.value = ''; });

  $('sel-working').addEventListener('change', (e) => { state.workingSize = +e.target.value; buildSource(); });
  $('sel-export-scale').addEventListener('change', (e) => store.setGlobal({ exportScale: +e.target.value }));
  $('btn-export').addEventListener('click', exportFile);
  $('sel-export-format').addEventListener('change', (e) => store.setGlobal({ exportFormat: e.target.value }));

  // drag & drop image
  ['dragenter', 'dragover'].forEach((t) => el.stage.addEventListener(t, (e) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    el.stage.classList.add('dragging');
  }));
  ['dragleave', 'drop'].forEach((t) => el.stage.addEventListener(t, () => el.stage.classList.remove('dragging')));
  el.stage.addEventListener('drop', (e) => {
    const f = [...e.dataTransfer.files].find((x) => x.type.startsWith('image/'));
    if (!f) return;
    e.preventDefault();
    loadImage(f, f.name);
  });

  // layers
  $('btn-add-layer').addEventListener('click', addLayer);
  el.layerName.addEventListener('input', () => {
    const id = selected().id;
    store.update((s) => { s.layers.find((x) => x.id === id).name = el.layerName.value.slice(0, 40) || 'Layer'; }, { coalesce: true });
  });
  $('btn-random').addEventListener('click', () => randomize(false));
  $('btn-random-algo').addEventListener('click', () => randomize(true));
  $('btn-undo').addEventListener('click', () => store.undo());
  $('btn-redo').addEventListener('click', () => store.redo());

  // presets
  $('preset-save').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('preset-name').value.trim() || `Preset ${new Date().toLocaleString('fr-FR')}`;
    addUserPreset(name, state.layers);
    $('preset-name').value = '';
    refreshPresets();
    toast(`Preset « ${name} » sauvé`);
  });
  $('btn-preset-export').addEventListener('click', () => {
    download(new Blob([exportPresetsJSON()], { type: 'application/json' }), 'dither-presets.json');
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

  // view
  $('btn-photo').addEventListener('click', () => store.setView({ photo: !state.view.photo }));
  $('photo-opacity').addEventListener('input', (e) => store.setView({ photoOpacity: +e.target.value, photo: true }));
  const compare = $('btn-compare');
  compare.addEventListener('pointerdown', () => store.setView({ compare: true }));
  ['pointerup', 'pointerleave'].forEach((t) => compare.addEventListener(t, () => state.view.compare && store.setView({ compare: false })));
  $('seg-zoom').addEventListener('click', (e) => {
    const v = e.target.closest('button')?.dataset.v;
    if (v) store.setView({ zoom: v === 'fit' ? 'fit' : +v });
  });
  $('seg-bg').addEventListener('click', (e) => {
    const v = e.target.closest('button')?.dataset.v;
    if (v) store.setView({ stageBg: v });
  });
  new ResizeObserver(() => state.view.zoom === 'fit' && layoutStage()).observe(el.stage);

  // keyboard
  window.addEventListener('keydown', (e) => {
    const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) && e.target.type !== 'range';
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? store.redo() : store.undo(); return; }
    if (mod && e.key.toLowerCase() === 'e') { e.preventDefault(); exportFile(); return; }
    if (typing || mod) return;
    if (e.code === 'Space') {
      // preventDefault also stops Space from "clicking" the focused button
      e.preventDefault();
      if (!e.repeat) store.setView({ compare: true });
    }
    else if (e.key === 'h' || e.key === 'H') store.setView({ photo: !state.view.photo });
    else if (e.key === 'r') randomize(false);
    else if (e.key === 'R') randomize(true);
    else if (e.key === 'n') addLayer();
    else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && e.target.type !== 'range') {
      const i = state.layers.findIndex((l) => l.id === state.selectedId);
      const j = Math.max(0, Math.min(state.layers.length - 1, i + (e.key === 'ArrowUp' ? -1 : 1)));
      if (j !== i) { e.preventDefault(); layerActions.select(state.layers[j].id); }
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.code !== 'Space') return;
    if (!/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) || e.target.type === 'range') e.preventDefault();
    if (state.view.compare) store.setView({ compare: false });
  });
}

// ── boot ────────────────────────────────────────────────────────────

bindEvents();
setupMobileTabs(document.querySelector('.layout'), [
  { label: 'Calques · Presets', panel: document.querySelector('.side.left') },
  { label: 'Réglages', panel: document.querySelector('.side.right') },
]);
onLongPress(el.stage, () => store.setView({ compare: true }), () => store.setView({ compare: false }));
if (isMobile()) {
  // lighter working size on phones: faster preview, same look
  state.workingSize = 1200;
  $('sel-working').value = '1200';
}
refreshLayersUI();
refreshPresets();
layoutStage();
blueNoise(); // warm up the generator before the first render
loadSample(0);
// ASCII layers draw with Absans: re-render once the web font is ready
document.fonts.load('16px "Absans"').then(() => { compositor.clear(); scheduleRender(); });
