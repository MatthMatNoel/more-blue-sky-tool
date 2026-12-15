// App state + undo/redo history. Subscribers re-render on change.

import { defaultLayer, normalizeLayer } from './schema.js';
import { normalizeClouds } from './clouds/schema.js';

const SESSION_KEY = 'mbs.dither.session'; // old name kept on purpose (see presets.js)
const HISTORY_MAX = 100;

export function createStore() {
  const listeners = new Set();
  const initial = restoreSession() || {
    layers: [defaultLayer({ name: 'Layer 1' })],
    selectedId: null,
  };
  const state = {
    layers: initial.layers,
    selectedId: initial.selectedId || initial.layers[0]?.id || null,
    mode: initial.mode === 'clouds' ? 'clouds' : 'photo', // where the tones come from
    clouds: normalizeClouds(initial.clouds),
    view: { photo: false, photoOpacity: 1, compare: false, zoom: 'fit', stageBg: '#1257ff' },
    workingSize: 1600,
    exportScale: 2,
    exportFormat: 'png', // png | svg | pngseq (clouds only)
    image: null, // { id, name, W, H, data, bitmap }
  };

  let past = [];
  let future = [];
  let pendingSnapshot = null;
  let commitTimer = null;

  const snapshot = () => JSON.stringify({ layers: state.layers, selectedId: state.selectedId, clouds: state.clouds });

  function emit(what) {
    for (const fn of listeners) fn(state, what);
  }

  return {
    state,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    emit,

    /** Mutate layer stack. `coalesce` merges rapid changes (slider drags) into one undo step. */
    update(mutator, { coalesce = false } = {}) {
      if (!pendingSnapshot) pendingSnapshot = snapshot();
      mutator(state);
      clearTimeout(commitTimer);
      if (coalesce) commitTimer = setTimeout(commit, 400);
      else commit();
      emit('layers');
    },

    setView(patch) { Object.assign(state.view, patch); emit('view'); },
    setGlobal(patch) { Object.assign(state, patch); emit('global'); },
    setMode(mode) { state.mode = mode; saveSession(state); emit('mode'); },

    undo() {
      flush();
      if (!past.length) return;
      future.push(snapshot());
      apply(past.pop());
    },
    redo() {
      flush();
      if (!future.length) return;
      past.push(snapshot());
      apply(future.pop());
    },
    canUndo: () => past.length > 0 || !!pendingSnapshot,
    canRedo: () => future.length > 0,
  };

  function commit() {
    if (!pendingSnapshot) return;
    if (pendingSnapshot !== snapshot()) {
      past.push(pendingSnapshot);
      if (past.length > HISTORY_MAX) past.shift();
      future = [];
    }
    pendingSnapshot = null;
    saveSession(state);
  }
  function flush() { clearTimeout(commitTimer); commit(); }
  function apply(json) {
    const s = JSON.parse(json);
    state.layers = s.layers.map(normalizeLayer);
    state.selectedId = s.selectedId;
    state.clouds = normalizeClouds(s.clouds);
    saveSession(state);
    emit('layers');
  }
}

function saveSession(state) {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify({ layers: state.layers, selectedId: state.selectedId, mode: state.mode, clouds: state.clouds }));
  } catch { /* storage unavailable */ }
}

function restoreSession() {
  try {
    const s = JSON.parse(localStorage.getItem(SESSION_KEY));
    if (!s || !Array.isArray(s.layers) || !s.layers.length) return null;
    return { ...s, layers: s.layers.map(normalizeLayer) };
  } catch {
    return null;
  }
}
